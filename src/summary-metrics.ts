// Single-source-of-truth inventory, coverage years, and headline KPI collector for `t1d-cz-data`.
// Powers `data/processed/summary-metrics.json`, auto-generated `data/CATALOG.md`, and idempotent
// inventory synchronization (`pnpm sync:docs`) so annual rollovers (2026, 2027+) and new datasets
// never require manual edits across 10 documentation and web files.
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { formatTimeRangeEn } from "./llms-txt.ts";
import { DATASET_SCHEMAS, type DatasetSpec } from "./schemas.ts";
import { formatMarkdownTable } from "./text-format.ts";
import { EXCEL_SUPPORT_SHEET_NAMES, OVERVIEW_EXCEL_DATASETS } from "./xlsx-export.ts";

export type CatalogSectionId = "1" | "2" | "3" | "4" | "5" | "6";

export const CATALOG_SECTIONS: ReadonlyArray<{
  readonly id: CatalogSectionId;
  readonly titleCs: string;
  readonly titleEn: string;
}> = [
  {
    id: "1",
    titleCs: "1. Epidemiologie, technologie a demografie (NDR + ČSÚ)",
    titleEn: "1. Epidemiology, Technology & Demographics (NDR + CZSO)",
  },
  {
    id: "2",
    titleCs: "2. Hospitalizace, DKA a ambulantní výkony (NRHOSP + NRHZS)",
    titleEn: "2. Hospitalizations, DKA & Outpatient Procedures (NRHOSP + NRHZS)",
  },
  {
    id: "3",
    titleCs: "3. Zdravotnické prostředky a úhrady 7 pojišťoven (VZP PZT + NR-04-82 / NR-04-30)",
    titleEn: "3. Medical Devices & 7-Insurer Spending (VZP PZT + NR-04-82 / NR-04-30)",
  },
  {
    id: "4",
    titleCs: "4. Inzuliny a záchranný glukagon (NR-04-80)",
    titleEn: "4. Insulins & Rescue Glucagon (NR-04-80)",
  },
  {
    id: "5",
    titleCs: "5. Diabetologická pracoviště, sítě ČDS a preskripce (NRPZS + NR-04-46 / NR-04-68)",
    titleEn: "5. Diabetology Care Sites, ČDS Networks & Prescribing (NRPZS + NR-04-46 / NR-04-68)",
  },
  {
    id: "6",
    titleCs: "6. Výdej léčiv v lékárnách (SÚKL eRecept + DLP)",
    titleEn: "6. Pharmacy Dispensing (SÚKL eRecept + DLP)",
  },
];

export type DatasetCatalogEntry = {
  name: string;
  section: CatalogSectionId;
  excelSheetName: string;
  titleCs: string;
  titleEn: string;
  descriptionEn: string;
  rowCount: number;
  timeRange: string;
  timeRangeEn: string;
  sdcModeCs: string;
  sourceIds: string[];
};

export type SummaryMetrics = {
  generatedAt: string;
  source: string;
  inventory: {
    datasetsCount: number;
    excelOverviewSheets: number;
    excelOverviewKb: number;
    excelFullSheets: number;
    chartsCount: number;
    svgCount: number;
    sha256FilesCount: number;
    /** ÚZIS open data sets read by the pipeline (an archive of the same set is not counted twice). */
    uzisOpenDatasets: number;
    /** Registers those sets come from (NRHZS, NDR, NRHOSP, NRPZS). */
    uzisRegisters: number;
    /** Input rows per source counter of `provenance.json`; `totalSourceRows` is their sum. */
    sourceRowsByCounter: Record<string, number>;
    totalSourceRows: number;
    totalSourceRowsMillionsCs: string;
    totalSourceRowsMillionsEn: string;
  };
  latestYears: {
    ndrFirstYear: number | null;
    ndrLatestYear: number | null;
    hospLatestYear: number | null;
    hospSubcodesLatestYear: number | null;
    insurersLatestYear: number | null;
    devicesLatestYear: number | null;
    csuLatestYear: number | null;
  };
  kpis: {
    youthPatients: number | null;
    youthSensorPct: number | null;
    youthPumpPct: number | null;
    clinicsTotal: number | null;
    clinicsPediatric: number | null;
    insurersTotalBlnCzk: number | null;
    dkaLatestCount: number | null;
  };
  datasets: DatasetCatalogEntry[];
};

/**
 * Columns the headline KPIs read from each published table. `assertKpiColumnsExist` checks them
 * against `DATASET_SCHEMAS`, so a renamed column stops the build instead of publishing `null`
 * (a mistyped name once left `dkaLatestCount` empty).
 */
export const KPI_SOURCE_COLUMNS = {
  "t1d-ndr-trends": ["year", "cohort", "patients", "pct_any_sensor", "pct_pump"],
  "t1d-hospitalizations-e10-subcodes": ["year", "icd10_code", "total_cases"],
  "t1d-devices-by-insurer": ["year", "reimbursement_czk"],
  "t1d-clinics-by-region": ["total_sites", "paediatric_diabetology_sites"],
} as const satisfies Record<string, readonly string[]>;

/** Throws when a KPI source column is missing from the schema of its table. */
export function assertKpiColumnsExist(schemas: readonly DatasetSpec[] = DATASET_SCHEMAS): void {
  for (const [table, columns] of Object.entries(KPI_SOURCE_COLUMNS)) {
    const spec = schemas.find((s) => s.name === table);
    if (!spec) throw new Error(`summary-metrics: tabulka ${table} chybí v DATASET_SCHEMAS.`);
    const known = new Set(spec.fields.map((f) => f.name));
    for (const column of columns) {
      if (!known.has(column)) {
        throw new Error(`summary-metrics: sloupec ${table}.${column} chybí ve schématu.`);
      }
    }
  }
}

type KpiTable = keyof typeof KPI_SOURCE_COLUMNS;

/** Reads one KPI column; the column name is type-checked against `KPI_SOURCE_COLUMNS`. */
function kpi<T extends KpiTable>(
  row: Record<string, unknown>,
  _table: T,
  column: (typeof KPI_SOURCE_COLUMNS)[T][number]
): unknown {
  return row[column];
}

function classifySdcModeCs(spec: DatasetSpec): string {
  if (spec.name === "t1d-clinics-sites") return "Institucionální (GDPR čl. 6/1f)";
  if (spec.name === "t1d-diabetes-types-overview") return "NR-04-77 + NR-05-01 (< 5 SDC)";
  if (spec.name.startsWith("t1d-procedures-") || spec.name === "t1d-patients-by-specialty") {
    return "Agregováno v ÚZIS NR-04 (< 5 SDC)";
  }
  if (spec.name === "t1d-devices-by-insurer" || spec.name === "t1d-insulins-by-insurer")
    return "Agregováno v ÚZIS NR-04 (balení a Kč)";
  if (spec.name.startsWith("vzp-")) return "Katalog VZP (bez os. údajů)";
  // The six pass-through tables are the only ones that republish ÚZIS cells of 1–4.
  if (spec.name.startsWith("t1d-devices-") || spec.name.startsWith("t1d-insulins-")) {
    return "Agregováno v ÚZIS NR-04 (včetně buněk 1–4)";
  }
  if (spec.name === "t1d-cds-networks-by-region") return "Součty pracovišť NRPZS + ČDS";
  if (spec.name.startsWith("t1d-clinics-")) return "Součty pracovišť NRPZS";
  return "Vlastní agregace (< 5 SDC)";
}

function sectionFromSheet(sheetName: string): CatalogSectionId {
  const lead = sheetName.trim().charAt(0);
  if (lead === "1" || lead === "2" || lead === "3" || lead === "4" || lead === "5" || lead === "6")
    return lead;
  return "5";
}

function sortSheetOrder(a: string, b: string): number {
  const parse = (s: string): readonly [number, number] => {
    const m = /^(\d+)\.(\d+)/.exec(s);
    return m ? [Number(m[1]), Number(m[2])] : [99, 99];
  };
  const [a1, a2] = parse(a);
  const [b1, b2] = parse(b);
  return a1 !== b1 ? a1 - b1 : a2 - b2;
}

/** Formats a row count in millions with 2 decimals ("82,83 mil." / "82.83M"). */
export function formatSourceRowsMillions(rows: number, lang: "cs" | "en"): string {
  const m = (rows / 1_000_000).toFixed(2);
  return lang === "cs" ? `${m.replace(".", ",")} mil.` : `${m}M`;
}

/**
 * Input rows per `*RowsScanned` counter of `provenance.json` coverage. Every counter is included
 * (ÚZIS, ČSÚ and any future register), so the report, the docs and `summary-metrics.json` all
 * quote the same total. Each distinct raw file is counted once by the build.
 */
export function sourceRowsByCounter(coverage: Record<string, unknown>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const key of Object.keys(coverage).sort()) {
    if (!key.endsWith("RowsScanned")) continue;
    const val = Number(coverage[key] ?? 0);
    if (Number.isFinite(val) && val > 0) out[key] = val;
  }
  return out;
}

/** Sum of all input-row counters. */
export function totalSourceRowsFromCoverage(coverage: Record<string, unknown>): number {
  return Object.values(sourceRowsByCounter(coverage)).reduce((sum, v) => sum + v, 0);
}

/**
 * Picks the NR-18-01 URL the build used, else the one in `sources.json`. No hardcoded fallback:
 * a stale literal once pointed at a file ÚZIS no longer serves.
 */
export function resolvePrimarySourceUrl(
  provSources: Record<string, { finalUrl?: string; url?: string }> | undefined,
  catalogSources: ReadonlyArray<{ id: string; url?: string }>
): string {
  const id = "uzis-nr-18-01";
  const url =
    provSources?.[id]?.finalUrl ??
    provSources?.[id]?.url ??
    catalogSources.find((src) => src.id === id)?.url;
  if (!url) throw new Error(`No URL for ${id} in provenance.json or sources.json`);
  return url;
}

/**
 * Counts ÚZIS open data sets and registers from the source ids in `sources.json`
 * (`uzis-nr-04-82` and its archive `uzis-nr-04-82-2024` are one set of register `NR-04`).
 */
export function countUzisSources(sourceIds: readonly string[]): {
  datasets: number;
  registers: number;
} {
  const sets = new Set<string>();
  const registers = new Set<string>();
  for (const id of sourceIds) {
    const m = /^uzis-nr-(\d{2})-(\d{2})/.exec(id);
    if (!m) continue;
    sets.add(`${m[1]}-${m[2]}`);
    registers.add(m[1]!);
  }
  return { datasets: sets.size, registers: registers.size };
}

async function readProcessedRows(
  outDir: string,
  name: string
): Promise<Array<Record<string, unknown>>> {
  const raw = await readFile(path.join(outDir, `${name}.json`), "utf8");
  const parsed = JSON.parse(raw) as { rows?: Array<Record<string, unknown>> };
  return Array.isArray(parsed.rows) ? parsed.rows : [];
}

function minMaxYears(rows: Array<Record<string, unknown>>): [number | null, number | null] {
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (const r of rows) {
    const y = Number(r.year);
    if (Number.isInteger(y) && y >= 1990 && y <= 2100) {
      if (y < min) min = y;
      if (y > max) max = y;
    }
  }
  return Number.isFinite(min) ? [min, max] : [null, null];
}

/** Years covered by tables that publish periods ("2021-2025") instead of single years. */
function minMaxPeriods(rows: Array<Record<string, unknown>>): [number | null, number | null] {
  const years: Array<{ year: number }> = [];
  for (const r of rows) {
    const period = r.window ?? r.start_years ?? r.discharge_years ?? r.death_years;
    const m = /^(\d{4})-(\d{4})$/.exec(typeof period === "string" ? period.trim() : "");
    // People first seen in 2024 and followed for 1 year are looked up in 2025.
    if (m)
      years.push({ year: Number(m[1]) }, { year: Number(m[2]) + Number(r.years_since_start ?? 0) });
  }
  return minMaxYears(years);
}

/**
 * Collects deterministic repository inventory, latest register years, headline KPIs, and
 * schema-driven catalog rows directly from `data/processed/`, `data/SHA256SUMS`, and `visualizations/`.
 */
export async function collectSummaryMetrics(rootDir: string): Promise<SummaryMetrics> {
  assertKpiColumnsExist();
  const outDir = path.join(rootDir, "data", "processed");
  const prov = JSON.parse(await readFile(path.join(outDir, "provenance.json"), "utf8")) as {
    generatedAt: string;
    coverage?: Record<string, unknown>;
    sources?: Record<string, { finalUrl?: string; url?: string }>;
  };
  const shaLines = (await readFile(path.join(rootDir, "data", "SHA256SUMS"), "utf8"))
    .trim()
    .split("\n")
    .filter(Boolean).length;
  const vlFiles = (await readdir(path.join(rootDir, "visualizations"))).filter((f) =>
    f.endsWith(".vl.json")
  );
  const excelOverviewBytes = (
    await stat(path.join(rootDir, "data", "excel", "t1d-cz-prehled.xlsx"))
  ).size;
  const excelOverviewKb = Math.round(excelOverviewBytes / 1024);

  const rowsByCounter = sourceRowsByCounter((prov.coverage ?? {}) as Record<string, unknown>);
  const totalSourceRows = Object.values(rowsByCounter).reduce((sum, v) => sum + v, 0);
  const catalog = JSON.parse(await readFile(path.join(rootDir, "sources.json"), "utf8")) as {
    sources: Array<{ id: string; url?: string }>;
  };
  const uzisSources = countUzisSources(catalog.sources.map((src) => src.id));

  const rowsByDataset = new Map<string, Array<Record<string, unknown>>>();
  const datasets: DatasetCatalogEntry[] = [];

  for (const spec of DATASET_SCHEMAS) {
    const rows = await readProcessedRows(outDir, spec.name);
    rowsByDataset.set(spec.name, rows);
    const [yMin, yMax] = minMaxYears(rows);
    let timeRange = "aktuální stav";
    if (yMin !== null && yMax !== null) {
      timeRange = yMin === yMax ? `${yMax}` : `${yMin}–${yMax}`;
    } else if (spec.name === "vzp-reimbursement-changelog") {
      timeRange = "kumulativně (měsíčně)";
    } else if (spec.name === "vzp-diabetes-devices") {
      timeRange = "měsíčně (aktuální)";
    } else {
      const [from, to] = minMaxPeriods(rows);
      if (from !== null) timeRange = `${from}–${to}`;
    }
    datasets.push({
      name: spec.name,
      section: sectionFromSheet(spec.excelSheetName),
      excelSheetName: spec.excelSheetName,
      titleCs: spec.titleCs,
      titleEn: spec.titleEn,
      descriptionEn: spec.descriptionEn,
      rowCount: rows.length,
      timeRange,
      timeRangeEn: formatTimeRangeEn(timeRange),
      sdcModeCs: classifySdcModeCs(spec),
      sourceIds: [...spec.sourceIds],
    });
  }
  datasets.sort((a, b) => sortSheetOrder(a.excelSheetName, b.excelSheetName));

  const NDR = "t1d-ndr-trends";
  const SUBCODES = "t1d-hospitalizations-e10-subcodes";
  const INSURERS = "t1d-devices-by-insurer";
  const CLINICS = "t1d-clinics-by-region";
  const ndrRows = rowsByDataset.get(NDR) ?? [];
  const [ndrFirstYear, ndrLatestYear] = minMaxYears(ndrRows);
  const latestYouth = ndrRows.find(
    (r) =>
      Number(kpi(r, NDR, "year")) === ndrLatestYear &&
      kpi(r, NDR, "cohort") === "youth_0_19_insulin_only"
  );
  const [, hospLatestYear] = minMaxYears(rowsByDataset.get("t1d-hospitalizations-e10") ?? []);
  const subcodeRows = rowsByDataset.get(SUBCODES) ?? [];
  const [, hospSubcodesLatestYear] = minMaxYears(subcodeRows);
  const dkaLatest = subcodeRows.find(
    (r) =>
      Number(kpi(r, SUBCODES, "year")) === hospSubcodesLatestYear &&
      kpi(r, SUBCODES, "icd10_code") === "E10.1"
  );
  const insurerRows = rowsByDataset.get(INSURERS) ?? [];
  const [, insurersLatestYear] = minMaxYears(insurerRows);
  const insurersTotalCzk = insurerRows
    .filter((r) => Number(kpi(r, INSURERS, "year")) === insurersLatestYear)
    .reduce((acc, r) => acc + Number(kpi(r, INSURERS, "reimbursement_czk") ?? 0), 0);
  const [, devicesLatestYear] = minMaxYears(rowsByDataset.get("t1d-devices-e10") ?? []);
  const [, csuLatestYear] = minMaxYears(rowsByDataset.get("t1d-regional-rates-esp2013") ?? []);

  const clinicRegionRows = rowsByDataset.get(CLINICS) ?? [];
  const clinicsTotal = clinicRegionRows.reduce(
    (acc, r) => acc + Number(kpi(r, CLINICS, "total_sites") ?? 0),
    0
  );
  const clinicsPediatric = clinicRegionRows.reduce(
    (acc, r) => acc + Number(kpi(r, CLINICS, "paediatric_diabetology_sites") ?? 0),
    0
  );

  const primarySourceUrl = resolvePrimarySourceUrl(prov.sources, catalog.sources);

  return {
    generatedAt: prov.generatedAt,
    source: primarySourceUrl,
    inventory: {
      datasetsCount: DATASET_SCHEMAS.length,
      excelOverviewSheets: OVERVIEW_EXCEL_DATASETS.length + EXCEL_SUPPORT_SHEET_NAMES.length,
      excelOverviewKb,
      excelFullSheets: DATASET_SCHEMAS.length + EXCEL_SUPPORT_SHEET_NAMES.length,
      chartsCount: vlFiles.length,
      svgCount: vlFiles.length * 2,
      sha256FilesCount: shaLines,
      uzisOpenDatasets: uzisSources.datasets,
      uzisRegisters: uzisSources.registers,
      sourceRowsByCounter: rowsByCounter,
      totalSourceRows,
      totalSourceRowsMillionsCs: formatSourceRowsMillions(totalSourceRows, "cs"),
      totalSourceRowsMillionsEn: formatSourceRowsMillions(totalSourceRows, "en"),
    },
    latestYears: {
      ndrFirstYear,
      ndrLatestYear,
      hospLatestYear,
      hospSubcodesLatestYear,
      insurersLatestYear,
      devicesLatestYear,
      csuLatestYear,
    },
    kpis: {
      youthPatients: latestYouth ? Number(kpi(latestYouth, NDR, "patients")) : null,
      youthSensorPct: latestYouth ? Number(kpi(latestYouth, NDR, "pct_any_sensor")) : null,
      youthPumpPct: latestYouth ? Number(kpi(latestYouth, NDR, "pct_pump")) : null,
      clinicsTotal: clinicsTotal > 0 ? clinicsTotal : null,
      clinicsPediatric: clinicsPediatric > 0 ? clinicsPediatric : null,
      insurersTotalBlnCzk:
        insurersTotalCzk > 0 ? Math.round((insurersTotalCzk / 1e9) * 100) / 100 : null,
      dkaLatestCount: dkaLatest ? Number(kpi(dkaLatest, SUBCODES, "total_cases")) : null,
    },
    datasets,
  };
}

/**
 * Renders the auto-generated thematic dataset index `data/CATALOG.md` grouped into 6 sections
 * matching the Excel workbook TOC (`1.x` through `6.x`) with row counts, SDC mode, and direct links.
 */
export function renderCatalogMarkdown(metrics: SummaryMetrics): string {
  const lines: string[] = [
    `# Katalog všech ${metrics.inventory.datasetsCount} datových sad (\`data/CATALOG.md\`)`,
    "",
    `Automaticky generovaný rozcestník všech zpracovaných tabulek v \`t1d-cz-data\` (celkem **${metrics.inventory.datasetsCount} tabulek**, **${metrics.inventory.excelFullSheets} listů** v kompletním Excelu, **${metrics.inventory.sha256FilesCount} souborů** v \`SHA256SUMS\`, ze **${metrics.inventory.totalSourceRowsMillionsCs}** vstupních řádků). Neupravujte ručně; obnovuje se příkazem \`pnpm sync:docs\`.`,
    "",
    `- **Pro Excel bez programování:** [\`excel/t1d-cz-prehled.xlsx\`](./excel/t1d-cz-prehled.xlsx) (${metrics.inventory.excelOverviewSheets} listů) · [\`excel/t1d-cz-data.xlsx\`](./excel/t1d-cz-data.xlsx) (${metrics.inventory.excelFullSheets} listů)`,
    "- **Popisy všech sloupců a číselníků:** [`processed/codebook.csv`](./processed/codebook.csv) · [`processed/codelists.csv`](./processed/codelists.csv) · [`processed/summary-metrics.json`](./processed/summary-metrics.json)",
    "",
  ];

  for (const sec of CATALOG_SECTIONS) {
    const items = metrics.datasets.filter((d) => d.section === sec.id);
    if (items.length === 0) continue;
    lines.push(`## ${sec.titleCs}`, "");
    const tableRows = items.map((d) => [
      `\`${d.excelSheetName}\``,
      `\`${d.name}\``,
      d.timeRange,
      d.rowCount.toLocaleString("cs-CZ"),
      d.sdcModeCs,
      `[CSV](./processed/${d.name}.csv) · [Parquet](./parquet/${d.name}.parquet) · [CSVW](./processed/${d.name}.csv-metadata.json)`,
    ]);
    lines.push(
      ...formatMarkdownTable(
        ["List", "Tabulka", "Období", "Řádky", "Ochrana / režim", "Stáhnout"],
        ["left", "left", "left", "right", "left", "left"],
        tableRows
      )
    );
    lines.push("");
  }

  return `${lines.join("\n")}`;
}
