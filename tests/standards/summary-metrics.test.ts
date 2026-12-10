import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { computeSourcesFingerprint, syncDataChangelog } from "../../src/changelog-sync.ts";
import { DATASET_SCHEMAS } from "../../src/schemas.ts";
import { syncInventoryText } from "../../src/inventory-sync.ts";
import {
  assertKpiColumnsExist,
  CATALOG_SECTIONS,
  collectSummaryMetrics,
  countUzisSources,
  KPI_SOURCE_COLUMNS,
  renderCatalogMarkdown,
  resolvePrimarySourceUrl,
  type SummaryMetrics,
} from "../../src/summary-metrics.ts";
import { EXCEL_SECTIONS, EXCEL_SUPPORT_SHEET_NAMES } from "../../src/xlsx-export.ts";
import { renderVzpDiffMarkdown } from "../../src/vzp-diff.ts";

const ROOT = process.cwd();

test("summary-metrics.json and data/CATALOG.md stay in exact sync with DATASET_SCHEMAS and SHA256SUMS", async () => {
  const live = await collectSummaryMetrics(ROOT);
  assert.equal(live.inventory.datasetsCount, DATASET_SCHEMAS.length);
  assert.equal(
    live.inventory.excelFullSheets,
    DATASET_SCHEMAS.length + EXCEL_SUPPORT_SHEET_NAMES.length
  );
  assert.ok(live.inventory.totalSourceRows >= 60_000_000, "expected >= 60M total scanned rows");
  assert.equal(live.datasets.length, DATASET_SCHEMAS.length);

  // KPIs come from the real tables: every one is filled and equals the cell it quotes.
  for (const [name, value] of Object.entries(live.kpis)) {
    assert.ok(value !== null && Number.isFinite(value), `kpis.${name} is empty in the real data`);
  }
  const table = async (name: string) =>
    (
      JSON.parse(await readFile(path.join(ROOT, "data", "processed", `${name}.json`), "utf8")) as {
        rows: Array<Record<string, unknown>>;
      }
    ).rows;
  const subcodes = await table("t1d-hospitalizations-e10-subcodes");
  const dkaYear = Math.max(...subcodes.map((r) => Number(r.year)));
  const dkaRow = subcodes.find((r) => r.year === dkaYear && r.icd10_code === "E10.1");
  assert.ok(dkaRow, "t1d-hospitalizations-e10-subcodes has no E10.1 row in its newest year");
  assert.equal(live.kpis.dkaLatestCount, dkaRow.total_cases);
  assert.equal(live.latestYears.hospSubcodesLatestYear, dkaYear);
  const clinicRows = await table("t1d-clinics-by-region");
  assert.equal(
    live.kpis.clinicsTotal,
    clinicRows.reduce((sum, r) => sum + Number(r.total_sites), 0)
  );
  assert.equal(
    live.inventory.totalSourceRows,
    Object.values(live.inventory.sourceRowsByCounter).reduce((a, b) => a + b, 0)
  );

  const savedMetrics = JSON.parse(
    await readFile(path.join(ROOT, "data", "processed", "summary-metrics.json"), "utf8")
  ) as SummaryMetrics;
  assert.deepEqual(savedMetrics, live, "run `pnpm sync:docs` to refresh summary-metrics.json");

  const savedCatalog = await readFile(path.join(ROOT, "data", "CATALOG.md"), "utf8");
  const expectedCatalog = renderCatalogMarkdown(live);
  // Normalize Prettier table padding spaces so the comparison verifies exact content regardless of column padding.
  const normTables = (s: string) =>
    s
      .replace(/^\|[-:| ]+\|$/gm, "| --- |")
      .replace(/\s*\|\s*/g, " | ")
      .trim();
  assert.equal(
    normTables(savedCatalog),
    normTables(expectedCatalog),
    "run `pnpm sync:docs` to refresh data/CATALOG.md"
  );
  for (const spec of DATASET_SCHEMAS) {
    assert.ok(savedCatalog.includes(`\`${spec.name}\``), `CATALOG.md missing ${spec.name}`);
    const prefix = spec.excelSheetName.match(/^(\d+)\./)?.[1];
    assert.ok(
      prefix && CATALOG_SECTIONS.some((s) => s.id === prefix),
      `${spec.name} (${spec.excelSheetName}) has no matching CATALOG_SECTIONS entry`
    );
    assert.ok(
      prefix && EXCEL_SECTIONS.some((s) => s.id === prefix),
      `${spec.name} (${spec.excelSheetName}) has no matching EXCEL_SECTIONS entry`
    );
  }
});

test("KPI source columns exist in the real table schemas, and a renamed column fails loudly", () => {
  assertKpiColumnsExist();
  for (const [tableName, columns] of Object.entries(KPI_SOURCE_COLUMNS)) {
    const spec = DATASET_SCHEMAS.find((s) => s.name === tableName);
    assert.ok(spec, `KPI table ${tableName} is not a published table`);
    for (const column of columns) {
      assert.ok(
        spec.fields.some((f) => f.name === column),
        `KPI column ${tableName}.${column} is not in the schema`
      );
    }
  }
  // Simulate the upstream rename that once left dkaLatestCount empty.
  const renamed = DATASET_SCHEMAS.map((spec) =>
    spec.name === "t1d-hospitalizations-e10-subcodes"
      ? {
          ...spec,
          fields: spec.fields.map((f) =>
            f.name === "total_cases" ? { ...f, name: "cases_total" } : f
          ),
        }
      : spec
  );
  assert.throws(
    () => assertKpiColumnsExist(renamed),
    /t1d-hospitalizations-e10-subcodes\.total_cases/
  );
});

test("countUzisSources counts an archive with its live set and one register per NR prefix", () => {
  assert.deepEqual(
    countUzisSources([
      "uzis-nr-04-82",
      "uzis-nr-04-82-2024",
      "uzis-nr-04-80",
      "uzis-nr-18-01",
      "csu-oby02d",
      "vzp-pzt-poukaz",
    ]),
    { datasets: 3, registers: 2 }
  );
});

test("syncInventoryText is strictly idempotent and handles simulated 2027 dataset/chart expansion cleanly", () => {
  const future2027: SummaryMetrics = {
    generatedAt: "2027-02-01T06:00:00.000Z",
    source: "https://datanzis.uzis.gov.cz/data/NR-18-NDR/NR-18-01/test.csv.gz",
    inventory: {
      datasetsCount: 32,
      excelOverviewSheets: 14,
      excelOverviewKb: 223,
      excelFullSheets: 34,
      chartsCount: 16,
      svgCount: 32,
      sha256FilesCount: 170,
      uzisOpenDatasets: 12,
      uzisRegisters: 4,
      sourceRowsByCounter: { uzisNdrRowsScanned: 17_000_000, uzisHospRowsScanned: 48_400_000 },
      totalSourceRows: 65_400_000,
      totalSourceRowsMillionsCs: "65,40 mil.",
      totalSourceRowsMillionsEn: "65.40M",
    },
    latestYears: {
      ndrFirstYear: 2010,
      ndrLatestYear: 2026,
      hospLatestYear: 2025,
      hospSubcodesLatestYear: 2026,
      insurersLatestYear: 2026,
      devicesLatestYear: 2027,
      csuLatestYear: 2026,
    },
    kpis: {
      youthPatients: 5300,
      youthSensorPct: 99.1,
      youthPumpPct: 58.2,
      clinicsTotal: 820,
      clinicsPediatric: 28,
      insurersTotalBlnCzk: 2.95,
      dkaLatestCount: 940,
    },
    datasets: [],
  };

  const sampleCs =
    "z **60,12 mil. vstupních řádků** ve **29 tabulkách** a **155 kontrolovaných souborech** · " +
    "Kompletní Excel (31 listů) · Všech 14 vektorových grafů · (14 CZ + 14 EN) · (28 SVG + Vega-Lite)";
  const onceCs = syncInventoryText(sampleCs, future2027);
  assert.ok(onceCs.includes("65,40 mil. vstupních řádků"));
  assert.ok(onceCs.includes("32 tabulkách"));
  assert.ok(onceCs.includes("170 kontrolovaných souborech"));
  assert.ok(onceCs.includes("Kompletní Excel (34 listů)"));
  assert.ok(onceCs.includes("16 vektorových grafů"));
  assert.ok(onceCs.includes("(16 CZ + 16 EN)"));
  assert.ok(onceCs.includes("(32 SVG + Vega-Lite)"));
  assert.equal(syncInventoryText(onceCs, future2027), onceCs, "CS sync must be idempotent");

  const sampleEn =
    "from **60.12M source rows** into **29 processed tables** and **155 checksummed output files**. " +
    "Full Excel Workbook (31 sheets) · All 14 vector SVGs · 29 typed Apache Parquet/CSV tables";
  const onceEn = syncInventoryText(sampleEn, future2027);
  assert.ok(onceEn.includes("65.40M source rows"));
  assert.ok(onceEn.includes("32 processed tables"));
  assert.ok(onceEn.includes("170 checksummed output files"));
  assert.ok(onceEn.includes("Full Excel Workbook (34 sheets)"));
  assert.ok(onceEn.includes("16 vector SVGs"));
  assert.ok(onceEn.includes("32 typed Apache Parquet/CSV tables"));
  assert.equal(syncInventoryText(onceEn, future2027), onceEn, "EN sync must be idempotent");
});

test("renderVzpDiffMarkdown includes unmapped VYR manufacturer alert section only when unmapped brands exist", () => {
  const emptyDiff = {
    watchedCategories: ["cgm_sensor" as const],
    counts: { previousTotal: 10, currentTotal: 10, added: 0, removed: 0, changed: 0 },
    added: [],
    removed: [],
    changed: [],
  };
  const baseMeta = {
    generatedAt: "2027-01-02T06:00:00.000Z",
    previousUrl: "https://media.vzpstatic.cz/pzt1152p.xlsx",
    currentUrl: "https://media.vzpstatic.cz/pzt1153p.xlsx",
    previousVersion: 1152,
    currentVersion: 1153,
  };
  const cleanMd = renderVzpDiffMarkdown(emptyDiff, { ...baseMeta, unmappedManufacturers: [] });
  assert.ok(!cleanMd.includes("Nové nezařazené kódy výrobců"));

  const alertMd = renderVzpDiffMarkdown(emptyDiff, {
    ...baseMeta,
    unmappedManufacturers: [
      {
        vyr_code: "Z99",
        sample_vzp_code: "5099999",
        sample_name: "SENZOR NEXTGEN",
        distributor: "TEST DISTR",
      },
    ],
  });
  assert.ok(alertMd.includes("Nové nezařazené kódy výrobců (`VYR`)"));
  assert.ok(alertMd.includes("`Z99`"));
});

test("syncDataChangelog updates AUTO:LATEST_SNAPSHOT, prepends new fingerprints idempotently, and preserves historical sections", () => {
  const baseMd = [
    "# Datový changelog (`DATA_CHANGELOG.md`)",
    "",
    "<!-- AUTO:LATEST_SNAPSHOT:START -->",
    "old snapshot",
    "<!-- AUTO:LATEST_SNAPSHOT:END -->",
    "",
    "<!-- AUTO:SNAPSHOT_LOG:START -->",
    "| Datum | VZP sk. 05 | Tabulek | Vstupních řádků | Otisk zdrojů | Výstupy |",
    "| --- | --- | ---: | ---: | --- | --- |",
    "| 2026-11-30 | v1152 (+7/-0/~0) | 27 | 58,83 mil. | `v1.0.0` | 13 grafů, 145 SHA256 souborů |",
    "<!-- AUTO:SNAPSHOT_LOG:END -->",
    "",
    "## 2026-11-30: Snímek v1.0 (27 tabulek, 13 grafů)",
    "- Immutable historical bullet.",
  ].join("\n");

  const metrics: SummaryMetrics = {
    generatedAt: "2027-01-02T06:00:00.000Z",
    source: "https://datanzis.uzis.gov.cz/data/NR-18-NDR/NR-18-01/test.csv.gz",
    inventory: {
      datasetsCount: 30,
      excelOverviewSheets: 14,
      excelOverviewKb: 223,
      excelFullSheets: 32,
      chartsCount: 15,
      svgCount: 30,
      sha256FilesCount: 162,
      uzisOpenDatasets: 11,
      uzisRegisters: 4,
      sourceRowsByCounter: { uzisNdrRowsScanned: 62_500_000 },
      totalSourceRows: 62_500_000,
      totalSourceRowsMillionsCs: "62,50 mil.",
      totalSourceRowsMillionsEn: "62.50M",
    },
    latestYears: {
      ndrFirstYear: 2010,
      ndrLatestYear: 2026,
      hospLatestYear: 2025,
      hospSubcodesLatestYear: 2026,
      insurersLatestYear: 2026,
      devicesLatestYear: 2027,
      csuLatestYear: 2026,
    },
    kpis: {
      youthPatients: 5300,
      youthSensorPct: 99.1,
      youthPumpPct: 58.2,
      clinicsTotal: 820,
      clinicsPediatric: 28,
      insurersTotalBlnCzk: 2.95,
      dkaLatestCount: 940,
    },
    datasets: [],
  };
  const prov = {
    generatedAt: metrics.generatedAt,
    sources: { "uzis-nr-18-01": { sha256: "aaaa1111" }, "vzp-pzt-poukaz": { sha256: "bbbb2222" } },
  };
  const vzpDiff = {
    previous: { version: 1152 },
    current: { version: 1153 },
    counts: { added: 2, removed: 0, changed: 1 },
  };

  const fp = computeSourcesFingerprint(prov, 30);
  const once = syncDataChangelog(baseMd, metrics, prov, vzpDiff);
  assert.ok(once.includes("30 tabulek"));
  assert.ok(once.includes("32 listů"));
  assert.ok(once.includes("15 vektorových SVG"));
  assert.ok(once.includes(`\`${fp}\``));
  assert.ok(once.includes("v1153 (+2/-0/~1)"));
  // Historical v1.0.0 text must remain untouched!
  assert.ok(once.includes("## 2026-11-30: Snímek v1.0 (27 tabulek, 13 grafů)"));

  // Re-running with the same source hashes must be 100% idempotent (zero duplicate rows).
  const twice = syncDataChangelog(once, metrics, prov, vzpDiff);
  assert.equal(twice, once, "syncDataChangelog must not duplicate existing fingerprint rows");
});

test("syncDataChangelog sorts the log newest first and rewrites the current fingerprint row from summary-metrics", () => {
  const prov = {
    generatedAt: "2026-12-01T06:05:59.000Z",
    sources: { "uzis-nr-18-01": { sha256: "aaaa1111" } },
  };
  const fp = computeSourcesFingerprint(prov, 33);
  // The log as it once stood: rows out of date order, and the row of the current fingerprint
  // still carrying a row total that counted one file twice.
  const staleMd = [
    "<!-- AUTO:LATEST_SNAPSHOT:START -->",
    "old",
    "<!-- AUTO:LATEST_SNAPSHOT:END -->",
    "<!-- AUTO:SNAPSHOT_LOG:START -->",
    "| Datum | VZP sk. 05 | Tabulek | Vstupních řádků | Otisk zdrojů | Výstupy |",
    "| --- | --- | ---: | ---: | --- | --- |",
    `| 2026-12-01 | v1152 (+7/-0/~0) | 33 | 93,04 mil. | \`${fp}\` | 16 grafů, 177 SHA256 souborů |`,
    "| 2026-12-02 | v1152 (+7/-0/~0) | 33 | 82,83 mil. | `ebc36ce0` | 15 grafů, 177 SHA256 souborů |",
    "| 2026-12-01 | v1152 (+7/-0/~0) | 31 | 72,63 mil. | `513adf5a` | 15 grafů, 167 SHA256 souborů |",
    "| 2026-11-30 | v1152 (+7/-0/~0) | 27 | 58,83 mil. | `v1.0.0` | 13 grafů, 145 SHA256 souborů |",
    "<!-- AUTO:SNAPSHOT_LOG:END -->",
  ].join("\n");
  const metrics = {
    generatedAt: prov.generatedAt,
    source: "https://datanzis.uzis.gov.cz/data/NR-18-NDR/NR-18-01/test.csv.gz",
    inventory: {
      datasetsCount: 33,
      excelOverviewSheets: 14,
      excelOverviewKb: 223,
      excelFullSheets: 35,
      chartsCount: 16,
      svgCount: 32,
      sha256FilesCount: 177,
      uzisOpenDatasets: 11,
      uzisRegisters: 4,
      sourceRowsByCounter: { uzisNdrRowsScanned: 82_834_380 },
      totalSourceRows: 82_834_380,
      totalSourceRowsMillionsCs: "82,83 mil.",
      totalSourceRowsMillionsEn: "82.83M",
    },
    latestYears: {
      ndrFirstYear: 2010,
      ndrLatestYear: 2025,
      hospLatestYear: 2024,
      hospSubcodesLatestYear: 2025,
      insurersLatestYear: 2025,
      devicesLatestYear: 2026,
      csuLatestYear: 2025,
    },
    kpis: {
      youthPatients: 5193,
      youthSensorPct: 98.63,
      youthPumpPct: 55.71,
      clinicsTotal: 814,
      clinicsPediatric: 28,
      insurersTotalBlnCzk: 2.68,
      dkaLatestCount: 971,
    },
    datasets: [],
  } satisfies SummaryMetrics;
  const vzpDiff = {
    previous: { version: 1151 },
    current: { version: 1152 },
    counts: { added: 7, removed: 0, changed: 0 },
  };
  const out = syncDataChangelog(staleMd, metrics, prov, vzpDiff);
  const rows = out
    .split("\n")
    .filter((l) => /^\| \d{4}-/.test(l))
    .map((l) => l.split("|").map((c) => c.trim()));
  assert.deepEqual(
    rows.map((r) => r[1]),
    ["2026-12-02", "2026-12-01", "2026-12-01", "2026-11-30"],
    "log rows are ordered newest date first"
  );
  const current = rows.filter((r) => r[5] === `\`${fp}\``);
  assert.equal(current.length, 1, "one row per fingerprint");
  assert.equal(
    current[0]![4],
    "82,83 mil.",
    "current row takes the row total from summary-metrics"
  );
  assert.ok(!out.includes("93,04"), "the stale total is gone");
  assert.equal(rows[1]![5], `\`${fp}\``, "the current row leads the rows of its date");
  assert.ok(out.includes("| `ebc36ce0`"), "older fingerprints stay as written");
  assert.equal(syncDataChangelog(out, metrics, prov, vzpDiff), out, "second run changes nothing");
});

test("the primary source URL comes from provenance, then sources.json, never a literal", () => {
  const catalog = [{ id: "uzis-nr-18-01", url: "https://example.test/catalog.csv.gz" }];
  assert.equal(
    resolvePrimarySourceUrl(
      { "uzis-nr-18-01": { finalUrl: "https://example.test/final.csv.gz" } },
      catalog
    ),
    "https://example.test/final.csv.gz"
  );
  assert.equal(resolvePrimarySourceUrl(undefined, catalog), "https://example.test/catalog.csv.gz");
  assert.throws(() => resolvePrimarySourceUrl({}, []), /uzis-nr-18-01/);
});
