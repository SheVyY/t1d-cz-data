// Thin CLI orchestrator exporting standardized open-data artifacts from data/processed/:
// W3C CSVW, Frictionless v2, Czech NKOD DCAT-AP-CZ, EU HealthDCAT-AP, Apache Parquet, multi-sheet
// Excel workbooks, codebook/codelists, and SHA256SUMS.
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { parquetWriteFile, type BasicType, type ColumnSource } from "hyparquet-writer";
import { renderChecksums } from "../src/checksums.ts";
import { buildCodebookRows, buildCodelistRows } from "../src/codelists.ts";
import { ProvenanceSchema, SourcesCatalogSchema } from "../src/contracts.ts";
import { toCsv } from "../src/csv.ts";
import { pathExists } from "../src/path-exists.ts";
import { listPreventionFundFiles } from "../src/prevention-funds.ts";
import { sha256File } from "../src/safe-fetch.ts";
import {
  buildCsvwMetadata,
  buildDcatApCzCatalog,
  buildDcatApCzDataset,
  buildFrictionlessPackage,
  buildHealthDcatApCatalog,
  buildPublisherAgent,
  DATA_LICENSE_SCOPE_URL,
  DATASET_SCHEMAS,
  datasetLicenseUri,
  mapCatalogSources,
  REPO_URL,
  resolveProvenanceSources,
  type DatasetSpec,
  type FieldSpec,
  type PackageSourceRef,
  type SourceAttribution,
} from "../src/standards.ts";
import { buildExcelCoverageSheet } from "../src/xlsx-coverage-sheet.ts";
import {
  buildExcelCoverSheet,
  buildExcelGlossarySheet,
  orderExcelItems,
  OVERVIEW_EXCEL_DATASETS,
  writeDeterministicWorkbook,
} from "../src/xlsx-export.ts";
import type { RowSheet } from "../src/xlsx-format.ts";
import { buildExcelSheet } from "../src/xlsx-sheet.ts";

const ROOT = process.cwd();
const DATA_DIR = path.join(ROOT, "data");
const OUT_DIR = path.join(DATA_DIR, "processed");
const PARQUET_DIR = path.join(DATA_DIR, "parquet");
const EXCEL_DIR = path.join(DATA_DIR, "excel");
const DCAT_DIR = path.join(DATA_DIR, "dcat");

function toParquetType(f: FieldSpec): BasicType {
  if (f.type === "integer") return "INT32";
  if (f.type === "number") return "DOUBLE";
  if (f.type === "boolean") return "BOOLEAN";
  return "STRING";
}

function writeParquetDataset(
  spec: DatasetSpec,
  rows: Record<string, unknown>[],
  outPath: string,
  meta: { generatedAt: string; sourceUrls: string[] }
) {
  const columnData: ColumnSource[] = spec.fields.map((f) => ({
    name: f.name,
    type: toParquetType(f),
    nullable: f.nullable ?? false,
    data: rows.map((r, rowIdx) => {
      const v = r[f.name];
      if (v === null || v === undefined) {
        if (f.nullable) return null;
        throw new Error(
          `[standards] Nepovolená hodnota null/undefined v povinném sloupci ${spec.name}.${f.name} (řádek ${rowIdx + 1}).`
        );
      }
      if (f.nullable && f.type === "string" && v === "") return null;
      if (f.type === "boolean") return Boolean(v);
      if (f.type === "integer") return Math.trunc(Number(v));
      if (f.type === "number") return Number(v);
      return String(v);
    }),
  }));

  parquetWriteFile({
    filename: outPath,
    columnData,
    createdBy: "t1d-cz-data (hyparquet-writer)",
    kvMetadata: [
      { key: "dataset", value: spec.name },
      { key: "title", value: spec.titleCs },
      { key: "license", value: datasetLicenseUri(spec.sourceIds) },
      { key: "license_scope", value: DATA_LICENSE_SCOPE_URL },
      { key: "methodology", value: `${REPO_URL}/blob/main/METHODOLOGY.md` },
      { key: "methodology_note", value: spec.methodologyNoteCs },
      { key: "sources", value: meta.sourceUrls.join("; ") },
      { key: "generated_at", value: meta.generatedAt },
      { key: "snapshot_date", value: meta.generatedAt.slice(0, 10) },
    ],
  });
}

function latestQuarterEnd(map?: Record<string, number>): string | undefined {
  if (!map) return undefined;
  const y = Object.keys(map)
    .map(Number)
    .filter(Number.isFinite)
    .sort((a, b) => b - a)[0];
  if (!y) return undefined;
  const q = map[String(y)] ?? 4;
  return `${y}-${q === 1 ? "03-31" : q === 2 ? "06-30" : q === 3 ? "09-30" : "12-31"}`;
}

// Prescribing covers whole months, so its coverage ends on the last day of the latest month.
function latestMonthEnd(map?: Record<string, number>): string | undefined {
  if (!map) return undefined;
  const y = Object.keys(map)
    .map(Number)
    .filter(Number.isFinite)
    .sort((a, b) => b - a)[0];
  const m = y ? map[String(y)] : undefined;
  if (!y || !m) return undefined;
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}

async function main() {
  const allowPartial = process.argv.includes("--allow-partial");
  await mkdir(PARQUET_DIR, { recursive: true });
  await mkdir(EXCEL_DIR, { recursive: true });
  await mkdir(DCAT_DIR, { recursive: true });

  const prov = ProvenanceSchema.parse(
    JSON.parse(await readFile(path.join(OUT_DIR, "provenance.json"), "utf8"))
  );
  const sourcesPath = path.join(ROOT, "sources.json");
  const packageSources: PackageSourceRef[] | undefined = (await pathExists(sourcesPath))
    ? mapCatalogSources(
        SourcesCatalogSchema.parse(JSON.parse(await readFile(sourcesPath, "utf8"))).sources
      )
    : undefined;

  const entries: {
    spec: DatasetSpec;
    csvBytes: number;
    csvSha256: string;
    parquetBytes: number;
    parquetSha256: string;
    jsonBytes: number;
    jsonSha256: string;
    rowCount: number;
    sourceUrls: string[];
    sources: SourceAttribution[];
    minYear?: number;
    maxYear?: number;
    minEffectiveDate?: string;
    maxEffectiveDate?: string;
    minAge?: number;
    maxAge?: number;
    temporalStart?: string;
    temporalEnd?: string;
  }[] = [];

  const excelItems: { spec: DatasetSpec; rowCount: number; sheet: RowSheet }[] = [];
  const coverageSheets: RowSheet[] = []; // empty only in --allow-partial runs without devices

  for (const spec of DATASET_SCHEMAS) {
    const jsonPath = path.join(OUT_DIR, `${spec.name}.json`);
    const csvPath = path.join(OUT_DIR, `${spec.name}.csv`);
    if (!(await pathExists(jsonPath)) || !(await pathExists(csvPath))) {
      if (allowPartial) {
        console.warn(`[standards] Přeskakuji chybějící sadu (--allow-partial): ${spec.name}`);
        continue;
      }
      throw new Error(
        `[standards] Chybí očekávaný soubor pro sadu ${spec.name} (${jsonPath} nebo ${csvPath}). Pro částečný export použijte --allow-partial.`
      );
    }

    const parsed = JSON.parse(await readFile(jsonPath, "utf8")) as {
      rows: Record<string, unknown>[];
    };
    const rows = parsed.rows ?? [];
    const sources = resolveProvenanceSources(spec.sourceIds, prov.sources);
    const sourceUrls = sources.map((s) => s.finalUrl);

    const csvw = buildCsvwMetadata(spec, { generatedAt: prov.generatedAt, sourceUrls });
    await writeFile(
      path.join(OUT_DIR, `${spec.name}.csv-metadata.json`),
      `${JSON.stringify(csvw, null, 2)}\n`
    );

    const parquetPath = path.join(PARQUET_DIR, `${spec.name}.parquet`);
    writeParquetDataset(spec, rows, parquetPath, { generatedAt: prov.generatedAt, sourceUrls });
    const [parquetStat, parquetSha256, csvStat, csvSha256, jsonStat, jsonSha256] =
      await Promise.all([
        stat(parquetPath),
        sha256File(parquetPath),
        stat(csvPath),
        sha256File(csvPath),
        stat(jsonPath),
        sha256File(jsonPath),
      ]);
    excelItems.push({ spec, rowCount: rows.length, sheet: buildExcelSheet(spec, rows) });
    if (spec.name === "vzp-diabetes-devices") coverageSheets.push(buildExcelCoverageSheet(rows));

    const rowYears = rows
      .map((r) => Number(r.year))
      .filter((y) => Number.isInteger(y) && y >= 1990 && y <= 2100);
    const rowAges = rows
      .map((r) => (typeof r.age === "number" ? r.age : Number.NaN))
      .filter((a) => Number.isInteger(a) && a >= 0 && a <= 120);
    const effectiveDates = rows
      .map((r) => (typeof r.effective_date === "string" ? r.effective_date : ""))
      .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
      .sort();

    entries.push({
      spec,
      csvBytes: csvStat.size,
      csvSha256,
      parquetBytes: parquetStat.size,
      parquetSha256,
      jsonBytes: jsonStat.size,
      jsonSha256,
      rowCount: rows.length,
      sourceUrls,
      sources,
      minYear: rowYears.length > 0 ? Math.min(...rowYears) : undefined,
      maxYear: rowYears.length > 0 ? Math.max(...rowYears) : undefined,
      minEffectiveDate: effectiveDates[0],
      maxEffectiveDate: effectiveDates[effectiveDates.length - 1],
      minAge: rowAges.length > 0 ? Math.min(...rowAges) : undefined,
      maxAge: rowAges.length > 0 ? Math.max(...rowAges) : undefined,
    });
  }

  // Frictionless Data Package v2 (canonical CSV tables + verified Parquet/JSON distributions + sources)
  const datapackage = buildFrictionlessPackage(entries, prov.generatedAt, packageSources);
  await writeFile(
    path.join(DATA_DIR, "datapackage.json"),
    `${JSON.stringify(datapackage, null, 2)}\n`
  );

  // NKOD DCAT-AP-CZ 2026-09-23 + EU HealthDCAT-AP (EHDS) Catalogs
  const coverage = prov.coverage as {
    uzisDevicesMaxQuarterByYear?: Record<string, number>;
    uzisInsulinsMaxQuarterByYear?: Record<string, number>;
    uzisInsulinsInsurerMaxMonthByYear?: Record<string, number>;
    uzisPrescribingMonthsByYear?: Record<string, number>;
    suklEreceptMonthsByYear?: Record<string, number>;
  };
  const devicesTemporalEnd = latestQuarterEnd(coverage.uzisDevicesMaxQuarterByYear);
  const insulinsTemporalEnd = latestQuarterEnd(coverage.uzisInsulinsMaxQuarterByYear);
  const insulinsInsurerTemporalEnd = latestMonthEnd(coverage.uzisInsulinsInsurerMaxMonthByYear);
  const prescribingTemporalEnd = latestMonthEnd(coverage.uzisPrescribingMonthsByYear);
  const suklTemporalEnd = latestMonthEnd(coverage.suklEreceptMonthsByYear);
  const isoDateFromSource = (sourceId: string): string | undefined => {
    const raw = prov.sources[sourceId]?.lastModified;
    if (!raw) return undefined;
    const ms = Date.parse(raw);
    return Number.isFinite(ms) ? new Date(ms).toISOString().slice(0, 10) : undefined;
  };

  for (const entry of entries) {
    const snapshotDate =
      entry.spec.name === "vzp-diabetes-devices" ||
      entry.spec.name === "vzp-reimbursement-changelog"
        ? (entry.maxEffectiveDate ?? isoDateFromSource("vzp-pzt-poukaz"))
        : entry.spec.name.startsWith("t1d-clinics-")
          ? isoDateFromSource("uzis-nr-01-06")
          : undefined;
    entry.temporalStart = entry.minYear
      ? `${entry.minYear}-01-01`
      : entry.spec.name === "vzp-reimbursement-changelog"
        ? (entry.minEffectiveDate ?? snapshotDate)
        : snapshotDate;
    entry.temporalEnd =
      entry.spec.name.startsWith("t1d-devices-") && entry.spec.name !== "t1d-devices-by-insurer"
        ? devicesTemporalEnd
        : entry.spec.name === "t1d-insulins-by-insurer"
          ? insulinsInsurerTemporalEnd
          : entry.spec.name.startsWith("t1d-insulins-")
            ? insulinsTemporalEnd
            : entry.spec.name.startsWith("t1d-device-prescribing-")
              ? prescribingTemporalEnd
              : entry.spec.name.startsWith("sukl-")
                ? suklTemporalEnd
                : entry.maxYear
                  ? `${entry.maxYear}-12-31`
                  : snapshotDate;
    const dsDoc = buildDcatApCzDataset(entry, prov.generatedAt);
    await writeFile(
      path.join(DCAT_DIR, `${entry.spec.name}.jsonld`),
      `${JSON.stringify(dsDoc, null, 2)}\n`
    );
  }
  const dcat = buildDcatApCzCatalog(entries, prov.generatedAt);
  await writeFile(path.join(DATA_DIR, "catalog.dcat.jsonld"), `${JSON.stringify(dcat, null, 2)}\n`);
  const publisherAgent = buildPublisherAgent();
  await writeFile(
    path.join(DATA_DIR, "publisher.jsonld"),
    `${JSON.stringify(publisherAgent, null, 2)}\n`
  );
  const healthDcat = buildHealthDcatApCatalog(entries, prov.generatedAt);
  await writeFile(
    path.join(DATA_DIR, "catalog.healthdcat-ap.jsonld"),
    `${JSON.stringify(healthDcat, null, 2)}\n`
  );

  // Thematic multi-sheet Excel workbooks: lightweight reader overview + full workbook, one sheet per table
  const orderedExcelItems = orderExcelItems(excelItems);
  const overviewSet = new Set(OVERVIEW_EXCEL_DATASETS);
  const overviewExcelItems = orderedExcelItems.filter((item) => overviewSet.has(item.spec.name));

  const fullExcelSheets: RowSheet[] = [
    buildExcelCoverSheet(prov.generatedAt, prov.sources, {
      edition: "full",
      tocEntries: orderedExcelItems.map(({ spec, rowCount }) => ({ spec, rowCount })),
    }),
    ...coverageSheets,
    buildExcelGlossarySheet(orderedExcelItems.map((i) => i.spec)),
    ...orderedExcelItems.map((i) => i.sheet),
  ];
  const overviewExcelSheets: RowSheet[] = [
    buildExcelCoverSheet(prov.generatedAt, prov.sources, {
      edition: "overview",
      tocEntries: overviewExcelItems.map(({ spec, rowCount }) => ({ spec, rowCount })),
    }),
    ...coverageSheets,
    buildExcelGlossarySheet(overviewExcelItems.map((i) => i.spec)),
    ...overviewExcelItems.map((i) => i.sheet),
  ];

  const xlsxPath = path.join(EXCEL_DIR, "t1d-cz-data.xlsx");
  const xlsxBytes = await writeDeterministicWorkbook(fullExcelSheets, xlsxPath, prov.generatedAt);
  const overviewXlsxPath = path.join(EXCEL_DIR, "t1d-cz-prehled.xlsx");
  const overviewXlsxBytes = await writeDeterministicWorkbook(
    overviewExcelSheets,
    overviewXlsxPath,
    prov.generatedAt
  );

  await writeFile(
    path.join(OUT_DIR, "codebook.csv"),
    toCsv(
      [
        "dataset",
        "column",
        "type",
        "unit",
        "nullable",
        "missing_value_semantics",
        "primary_key",
        "foreign_key",
        "description_cs",
        "description_en",
        "source_ids",
      ],
      buildCodebookRows(entries.map((e) => e.spec))
    )
  );
  await writeFile(
    path.join(OUT_DIR, "codelists.csv"),
    toCsv(["codelist", "code", "label_cs", "label_en"], buildCodelistRows())
  );

  // Verifiable SHA256SUMS for all published artifacts in data/
  const checksumTargets: string[] = [
    ...((await pathExists(path.join(DATA_DIR, "CATALOG.md"))) ? ["CATALOG.md"] : []),
    ...((await pathExists(path.join(DATA_DIR, "LICENSE.md"))) ? ["LICENSE.md"] : []),
    ...((await pathExists(path.join(DATA_DIR, "README.md"))) ? ["README.md"] : []),
    "datapackage.json",
    "catalog.dcat.jsonld",
    "catalog.healthdcat-ap.jsonld",
    "publisher.jsonld",
    "excel/t1d-cz-data.xlsx",
    "excel/t1d-cz-prehled.xlsx",
    "processed/codebook.csv",
    "processed/codelists.csv",
    "processed/provenance.json",
    ...(await listPreventionFundFiles(DATA_DIR)),
    ...((await pathExists(path.join(OUT_DIR, "summary-metrics.json")))
      ? ["processed/summary-metrics.json"]
      : []),
    ...((await pathExists(path.join(OUT_DIR, "vzp-monthly-diff.json")))
      ? ["processed/vzp-monthly-diff.json"]
      : []),
    ...entries.flatMap((e) => [
      `dcat/${e.spec.name}.jsonld`,
      `processed/${e.spec.name}.csv`,
      `processed/${e.spec.name}.csv-metadata.json`,
      `processed/${e.spec.name}.json`,
      `parquet/${e.spec.name}.parquet`,
    ]),
  ].sort();
  const sums = new Map<string, string>();
  for (const rel of checksumTargets) {
    sums.set(rel, await sha256File(path.join(DATA_DIR, rel)));
  }
  await writeFile(path.join(DATA_DIR, "SHA256SUMS"), renderChecksums(sums));

  console.log(
    `[standards] Vygenerováno pro ${entries.length} datových sad:\n` +
      `  - data/datapackage.json (Frictionless v2)\n` +
      `  - data/catalog.dcat.jsonld (NKOD DCAT-AP-CZ)\n` +
      `  - data/catalog.healthdcat-ap.jsonld (EU HealthDCAT-AP / EHDS)\n` +
      `  - data/processed/*.csv-metadata.json (W3C CSVW) + codebook.csv + codelists.csv\n` +
      `  - data/parquet/*.parquet (${entries.length} souborů)\n` +
      `  - data/excel/t1d-cz-prehled.xlsx (${(overviewXlsxBytes / 1024).toFixed(1)} KB, ${overviewExcelSheets.length} listů, přehled)\n` +
      `  - data/excel/t1d-cz-data.xlsx (${(xlsxBytes / 1024).toFixed(1)} KB, ${fullExcelSheets.length} listů, komplet)\n` +
      `  - data/SHA256SUMS (${sums.size} ověřitelných výstupů)`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
