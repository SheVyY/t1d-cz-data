// Unit tests for Issue #103: lazy row preview, Datasette Lite / DuckDB links,
// 4-language starter snippets, APA 7 / BibTeX citations, and Czech/English synonym search.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import {
  buildDatasetteLiteUrl,
  buildDuckDbQuery,
  buildPreviewJsonUrl,
  buildPreviewsBundleUrl,
  buildStarterSnippets,
  buildTableCitations,
  DUCKDB_SHELL_URL,
  extractPreviewRows,
  formatPreviewCell,
  isSdcSuppressedCell,
  matchesCatalogQuery,
  PREVIEW_ROW_LIMIT,
  renderPreviewContent,
  renderPreviewError,
  tableKeywordsFor,
  type CatalogEntry,
  type CatalogResource,
} from "../../docs/catalog-preview.mjs";
import { FakeNode, installGlobals } from "./fake-dom.ts";

const ROOT = process.cwd();

let restore: () => void = () => {};
beforeEach(() => {
  restore = installGlobals();
});
afterEach(() => restore());

function extractHttpsUrl(snippet: string): URL {
  const match = snippet.match(/https:\/\/[^\s"'),}]+/);
  assert.ok(match, `expected HTTPS URL in snippet: ${snippet}`);
  return new URL(match[0]);
}

const DISTRICT_ENTRY: CatalogEntry = {
  name: "t1d-ndr-by-district",
  section: "1",
  excelSheetName: "1.3 NDR 77 okresů",
  titleCs: "ÚZIS NDR NR-18-01: Okresní přehled adopce CGM a pump (77 okresů LAU-1)",
  titleEn: "UZIS NDR NR-18-01: District-Level (LAU-1) CGM & Pump Adoption with <5 Suppression",
  rowCount: 154,
  timeRange: "2025",
  sdcModeCs: "Vlastní agregace (< 5 SDC)",
  sourceIds: ["uzis-nr-18-01"],
};

const VZP_ENTRY: CatalogEntry = {
  name: "vzp-diabetes-devices",
  section: "3",
  excelSheetName: "3.1 Katalog VZP",
  titleCs: "VZP ČR: Hrazené diabetologické pomůcky (skupina 05)",
  titleEn: "VZP CR: Reimbursed Diabetes Medical Devices (Group 05)",
  rowCount: 465,
  timeRange: "2026",
  sdcModeCs: "Katalog VZP (bez os. údajů)",
  sourceIds: ["vzp-pzt-05"],
};

test("buildDatasetteLiteUrl and buildPreviewJsonUrl validate dataset IDs and construct exact URLs", () => {
  const dsHref = buildDatasetteLiteUrl("t1d-ndr-by-district");
  assert.ok(dsHref);
  const dsUrl = new URL(dsHref);
  assert.equal(dsUrl.protocol, "https:");
  assert.equal(dsUrl.hostname, "lite.datasette.io");
  const csvParam = dsUrl.searchParams.get("csv");
  assert.ok(csvParam, "Datasette Lite link must pre-fill ?csv= parameter");
  const csvUrl = new URL(csvParam);
  assert.equal(csvUrl.protocol, "https:");
  assert.equal(csvUrl.hostname, "data.sjednickou.cz");
  assert.equal(csvUrl.pathname, "/data/processed/t1d-ndr-by-district.csv");

  const duckUrl = new URL(DUCKDB_SHELL_URL);
  assert.equal(duckUrl.protocol, "https:");
  assert.equal(duckUrl.hostname, "shell.duckdb.org");

  assert.equal(
    buildPreviewJsonUrl("t1d-ndr-trends", ".."),
    "../data/processed/t1d-ndr-trends.json"
  );
  assert.equal(
    buildPreviewJsonUrl("t1d-ndr-trends", "../.."),
    "../../data/processed/t1d-ndr-trends.json"
  );
  assert.equal(
    buildPreviewJsonUrl("t1d-ndr-trends", "https://evil.example"),
    "../data/processed/t1d-ndr-trends.json",
    "untrusted rootPrefix must narrow to allowlisted relative root"
  );
  assert.equal(buildPreviewsBundleUrl(".."), "../docs/catalog-previews.json");
  assert.equal(buildPreviewsBundleUrl("../.."), "../../docs/catalog-previews.json");
  assert.equal(buildPreviewsBundleUrl("https://evil.example"), "../docs/catalog-previews.json");

  for (const bad of ["", "../secret", "UPPER", "has space", "a/b"]) {
    assert.equal(buildDatasetteLiteUrl(bad), null, `must reject unsafe ID: ${bad}`);
    assert.equal(buildPreviewJsonUrl(bad, ".."), null, `must reject unsafe ID: ${bad}`);
    assert.equal(buildDuckDbQuery(bad), "", `must reject unsafe ID: ${bad}`);
    assert.deepEqual(buildStarterSnippets(bad), [], `must reject unsafe ID: ${bad}`);
  }
});

test("buildStarterSnippets generates runnable DuckDB SQL, Python, R, and curl snippets", () => {
  const snippets = buildStarterSnippets("t1d-devices-by-insurer");
  assert.deepEqual(
    snippets.map((s) => [s.id, s.label]),
    [
      ["duckdb", "DuckDB SQL"],
      ["python", "Python"],
      ["r", "R"],
      ["curl", "curl"],
    ]
  );

  const [duck, py, rLang, curl] = snippets;
  assert.ok(duck!.code.startsWith("SELECT * FROM read_parquet("));
  assert.ok(duck!.code.endsWith("LIMIT 20;"));
  const duckTarget = extractHttpsUrl(duck!.code);
  assert.equal(duckTarget.hostname, "data.sjednickou.cz");
  assert.equal(duckTarget.pathname, "/data/parquet/t1d-devices-by-insurer.parquet");

  assert.ok(py!.code.includes("import pandas as pd"));
  assert.ok(py!.code.includes("pd.read_parquet("));
  assert.equal(extractHttpsUrl(py!.code).pathname, "/data/parquet/t1d-devices-by-insurer.parquet");

  assert.ok(rLang!.code.includes("library(arrow)"));
  assert.ok(rLang!.code.includes("read_parquet("));
  assert.equal(
    extractHttpsUrl(rLang!.code).pathname,
    "/data/parquet/t1d-devices-by-insurer.parquet"
  );

  assert.ok(curl!.code.startsWith("curl -sL "));
  assert.ok(curl!.code.includes("| head -n 20"));
  const curlTarget = extractHttpsUrl(curl!.code);
  assert.equal(curlTarget.hostname, "data.sjednickou.cz");
  assert.equal(curlTarget.pathname, "/data/processed/t1d-devices-by-insurer.csv");
});

test("buildTableCitations hydrates APA 7 and BibTeX dynamically from provenance metadata without hardcoded dates", () => {
  const accessDate = new Date(2027, 3, 20);
  const cs = buildTableCitations(DISTRICT_ENTRY, {
    isEn: false,
    snapshotDate: "2027-04-15",
    version: "1.2.0",
    accessDate,
  });
  assert.ok(cs.apa.includes("Hozák, S. (2027)."));
  assert.ok(cs.apa.includes("verze 1.2.0, stav dat 2027-04-15"));
  assert.ok(cs.apa.includes("uzis-nr-18-01"));
  assert.equal(extractHttpsUrl(cs.apa).pathname, "/data/processed/t1d-ndr-by-district.csv");
  assert.ok(cs.bibtex.startsWith("@dataset{hozak_t1d_ndr_by_district_2027,"));
  assert.ok(cs.bibtex.includes("date      = {2027-04-15}"));
  assert.ok(cs.bibtex.includes("version   = {1.2.0}"));
  assert.ok(cs.bibtex.includes("urldate   = {2027-04-20}"));
  assert.equal(extractHttpsUrl(cs.bibtex).pathname, "/data/processed/t1d-ndr-by-district.csv");

  const en = buildTableCitations(
    { ...DISTRICT_ENTRY, titleEn: "District {Adoption} Test", sourceIds: [] },
    { isEn: true, snapshotDate: null, version: null, accessDate }
  );
  assert.ok(en.apa.includes("Version 1.0.0, snapshot 2027-04-20"));
  assert.ok(en.apa.includes("[Data set]. Retrieved"));
  assert.ok(en.bibtex.includes("title     = {t1d-cz-data: District Adoption Test}"));
  assert.ok(!en.bibtex.includes("{{Adoption}}"), "BibTeX must strip stray braces from titles");

  const bad = buildTableCitations({ name: "bad/id", titleCs: "x" });
  assert.deepEqual(bad, { apa: "", bibtex: "" });
});

test("extractPreviewRows, isSdcSuppressedCell, and formatPreviewCell preserve < 5 SDC privacy and distinguish empty metadata", () => {
  assert.equal(PREVIEW_ROW_LIMIT, 15);
  const wrapped = extractPreviewRows({ rows: Array.from({ length: 25 }, (_, i) => ({ id: i })) });
  assert.equal(wrapped.totalRows, 25);
  assert.equal(wrapped.rows.length, 15);
  const sliced = extractPreviewRows({ totalRows: 4200, rows: [{ id: 1 }, { id: 2 }] });
  assert.equal(sliced.totalRows, 4200);
  assert.equal(sliced.rows.length, 2);
  assert.equal(extractPreviewRows([{ a: 1 }, { a: 2 }], 1).rows.length, 1);
  assert.deepEqual(extractPreviewRows(null), { totalRows: 0, rows: [] });

  const partialRow = {
    year: 2025,
    district_name: "Benešov",
    suppression_flag: "partial",
    patients: 43,
    with_any_sensor: null,
    pct_any_sensor: null,
  };
  assert.equal(isSdcSuppressedCell(partialRow, "with_any_sensor", DISTRICT_ENTRY), true);
  assert.equal(isSdcSuppressedCell(partialRow, "suppression_flag", DISTRICT_ENTRY), false);
  assert.deepEqual(formatPreviewCell(null, "with_any_sensor", partialRow, DISTRICT_ENTRY, false), {
    text: "skryto (SDC)",
    isSdc: true,
    isEmpty: false,
  });
  assert.deepEqual(formatPreviewCell(null, "pct_any_sensor", partialRow, DISTRICT_ENTRY, true), {
    text: "suppressed (SDC)",
    isSdc: true,
    isEmpty: false,
  });

  // Structural null in an unsuppressed row (suppression_flag = none) stays "-", not suppressed.
  const unsupRow = { suppression_flag: "none", total_czk: null, patients: 0 };
  assert.equal(isSdcSuppressedCell(unsupRow, "total_czk", DISTRICT_ENTRY), false);
  assert.deepEqual(formatPreviewCell(null, "total_czk", unsupRow, DISTRICT_ENTRY, false), {
    text: "-",
    isSdc: false,
    isEmpty: true,
  });
  assert.deepEqual(formatPreviewCell(0, "patients", unsupRow, DISTRICT_ENTRY, false), {
    text: "0",
    isSdc: false,
    isEmpty: false,
  });

  // Implicit SDC table without suppression_flag column marks null metric cells as suppressed.
  const trendsEntry: CatalogEntry = {
    name: "t1d-ndr-trends",
    titleCs: "NDR trendy",
    sdcModeCs: "Vlastní agregace (< 5 SDC)",
  };
  assert.equal(
    isSdcSuppressedCell({ year: 2010, deaths_in_year: null }, "deaths_in_year", trendsEntry),
    true
  );

  // Non-SDC catalog (VZP) renders null optional metadata as "-", never as < 5 SDC.
  assert.equal(
    isSdcSuppressedCell({ vzp_code: "5020261", approval_flag: null }, "approval_flag", VZP_ENTRY),
    false
  );
  assert.deepEqual(formatPreviewCell(null, "approval_flag", {}, VZP_ENTRY, true), {
    text: "-",
    isSdc: false,
    isEmpty: true,
  });

  // Years stay ungrouped; counts format with locale separators; booleans stay explicit.
  assert.equal(formatPreviewCell(2025, "year", partialRow, DISTRICT_ENTRY, true).text, "2025");
  assert.equal(formatPreviewCell(6124, "patients", partialRow, DISTRICT_ENTRY, true).text, "6,124");
  assert.equal(formatPreviewCell(true, "provisional", {}, VZP_ENTRY, true).text, "true");
  assert.equal(formatPreviewCell(false, "provisional", {}, VZP_ENTRY, false).text, "false");
  assert.equal(formatPreviewCell(Number.NaN, "patients", {}, VZP_ENTRY, true).text, "-");
});

test("renderPreviewContent and renderPreviewError render accessible bare-hairline table DOM with SDC disclosure", () => {
  const resource: CatalogResource = {
    name: DISTRICT_ENTRY.name,
    schema: {
      fields: [
        { name: "district_name", type: "string" },
        { name: "patients", type: "integer" },
        { name: "with_any_sensor", type: "integer" },
        { name: "suppression_flag", type: "string" },
      ],
    },
  };
  const rows = [
    { district_name: "Praha", patients: 6124, with_any_sensor: 3961, suppression_flag: "none" },
    { district_name: "Benešov", patients: 43, with_any_sensor: null, suppression_flag: "partial" },
    { district_name: "Beroun", patients: 39, with_any_sensor: 32, suppression_flag: "none" },
  ];

  const csDom = renderPreviewContent({
    entry: DISTRICT_ENTRY,
    payload: { rows },
    resource,
    isEn: false,
    limit: 2,
  }) as FakeNode;
  assert.equal(csDom.querySelector(".catalog-preview-meta")?.textContent, "Zobrazeno 2 z 3 řádků");
  const scroll = csDom.querySelector(".catalog-preview-scroll");
  assert.equal(scroll?.getAttribute("role"), "region");
  assert.equal(scroll?.getAttribute("tabindex"), "0");
  const bodyRows = csDom.querySelector("tbody")!.querySelectorAll("tr");
  assert.equal(bodyRows.length, 2);
  const suppressedCell = bodyRows[1]!.children[2]!;
  assert.equal(suppressedCell.textContent, "skryto (SDC)");
  assert.ok(suppressedCell.className.includes("is-sdc"));
  assert.ok(suppressedCell.getAttribute("title")?.includes("< 5 SDC"));
  assert.ok(
    csDom.querySelector(".catalog-preview-sdc-note")?.textContent.includes("nejde o nulu"),
    "SDC note must clarify suppressed cells are not zero"
  );

  // Without any suppressed cells, the SDC legend note stays omitted.
  const enCleanDom = renderPreviewContent({
    entry: VZP_ENTRY,
    payload: { rows: [{ vzp_code: "5020261", max_copay_czk: 0, approval_flag: null }] },
    isEn: true,
  }) as FakeNode;
  assert.equal(
    enCleanDom.querySelector(".catalog-preview-meta")?.textContent,
    "Showing 1 of 1 rows"
  );
  assert.equal(enCleanDom.querySelector(".catalog-preview-sdc-note"), null);
  assert.equal(enCleanDom.querySelector("tbody")!.querySelectorAll("td")[1]!.textContent, "-");

  // Empty payload and error fallback render calm status messages.
  const emptyDom = renderPreviewContent({
    entry: VZP_ENTRY,
    payload: { rows: [] },
    isEn: true,
  }) as FakeNode;
  assert.equal(
    emptyDom.querySelector(".catalog-preview-status")?.textContent,
    "This table contains no rows."
  );
  const errCs = renderPreviewError(false) as FakeNode;
  assert.equal(errCs.getAttribute("role"), "status");
  assert.ok(errCs.textContent.includes("Náhled se nepodařilo načíst"));
  const errEn = renderPreviewError(true) as FakeNode;
  assert.ok(errEn.textContent.includes("Preview could not be loaded"));
});

test("matchesCatalogQuery resolves Czech inflections, brand synonyms, English clinical terms, and column names across all 48 tables", async () => {
  const [summaryRaw, dpRaw] = await Promise.all([
    readFile(path.join(ROOT, "data", "processed", "summary-metrics.json"), "utf8"),
    readFile(path.join(ROOT, "data", "datapackage.json"), "utf8"),
  ]);
  const datasets = (JSON.parse(summaryRaw) as { datasets: CatalogEntry[] }).datasets;
  const dpMap = new Map(
    ((JSON.parse(dpRaw) as { resources: CatalogResource[] }).resources || []).map((r) => [
      r.name!,
      r,
    ])
  );
  assert.ok(datasets.length >= 48, `expected >= 48 tables, got ${datasets.length}`);

  const search = (q: string) =>
    datasets.filter((d) => matchesCatalogQuery(d, dpMap.get(d.name) || null, q)).map((d) => d.name);

  assert.equal(search("").length, datasets.length);
  assert.equal(search("   ").length, datasets.length);

  // Czech inflections
  for (const q of ["pojišťovny", "pojišťovna", "pojišťoven", "insurer"]) {
    const hits = search(q);
    assert.ok(hits.includes("t1d-devices-by-insurer"), `"${q}" must find t1d-devices-by-insurer`);
    assert.ok(hits.includes("t1d-insulins-by-insurer"), `"${q}" must find t1d-insulins-by-insurer`);
  }
  assert.ok(search("senzory").includes("t1d-ndr-trends"));
  assert.ok(search("pumpy").includes("t1d-ndr-by-district"));
  assert.ok(search("kraje").includes("t1d-ndr-by-region"));
  assert.ok(search("okresy").includes("t1d-ndr-by-district"));
  assert.ok(search("děti").includes("t1d-ndr-pediatric-age-bands"));

  // Brand and drug synonyms
  for (const brand of ["Dexcom", "Libre", "Medtronic", "YpsoPump"]) {
    const hits = search(brand);
    assert.ok(hits.includes("vzp-diabetes-devices"), `"${brand}" must find vzp-diabetes-devices`);
    assert.ok(hits.includes("t1d-devices-quarterly"), `"${brand}" must find t1d-devices-quarterly`);
  }
  assert.ok(search("Fiasp").includes("t1d-insulins-products-by-age"));
  assert.ok(search("Baqsimi").includes("t1d-insulins-products-by-age"));
  assert.ok(search("GlucaGen").includes("sukl-glucagon-dispensing-by-region"));

  // English clinical and domain terms
  for (const [query, expected] of [
    ["ketoacidosis", "t1d-hospitalizations-e10-subcodes"],
    ["DKA", "t1d-hospitalizations-e10-subcodes"],
    ["reimbursement", "vzp-diabetes-devices"],
    ["co-payment", "vzp-diabetes-devices"],
    ["co-pay", "vzp-diabetes-devices"],
    ["co-payments", "vzp-diabetes-devices"],
    ["co payment", "vzp-diabetes-devices"],
    ["pump", "t1d-ndr-trends"],
    ["sensor", "t1d-ndr-trends"],
    ["CGM", "t1d-ndr-by-district"],
    ["clinic", "t1d-clinics-by-district"],
    ["hospitalization", "t1d-hospitalizations-e10"],
    ["pregnancy", "t1d-pregnancy-hospitalizations-o24"],
    ["mortality", "t1d-ndr-mortality-smr"],
    ["pricina smrti", "t1d-deaths-underlying-cause"],
    ["transition", "t1d-ndr-transition"],
    ["glucagon", "sukl-glucagon-dispensing-by-region"],
    ["insulin", "t1d-insulins-e10"],
  ] as const) {
    assert.ok(search(query).includes(expected), `English search "${query}" must find ${expected}`);
  }

  // Column names & multi-token AND queries
  assert.ok(search("annual_uhs_limit_czk").includes("vzp-diabetes-devices"));
  assert.ok(search("hba1c_lab_patients_81449").includes("t1d-diabetes-types-overview"));
  assert.ok(search("okres senzor").includes("t1d-ndr-by-district"));

  // Precision invariants expected by web-audit
  const suklHits = search("sukl");
  assert.deepEqual(
    suklHits.sort(),
    ["sukl-glucagon-dispensing-by-region", "sukl-insulin-dispensing-by-region"],
    "sukl query must stay scoped to the 2 SUKL pharmacy dispensing tables"
  );
  const dkaHits = search("DKA");
  assert.ok(
    dkaHits.length >= 1 && dkaHits.length < 15,
    `DKA hit count out of range: ${dkaHits.length}`
  );
  assert.equal(tableKeywordsFor({ name: "nonexistent", titleCs: "x" }), "");
});

test("pre-built docs/catalog-previews.json covers all 48 tables with exact totalRows and compact size", async () => {
  const { buildCatalogPreviewsBundle, CATALOG_PREVIEW_ROWS } =
    await import("../../src/catalog-previews.ts");
  const raw = await readFile(path.join(ROOT, "docs", "catalog-previews.json"), "utf8");
  assert.ok(
    Buffer.byteLength(raw, "utf8") < 450_000,
    `catalog-previews.json grew too large: ${Buffer.byteLength(raw, "utf8")} bytes`
  );
  const saved = JSON.parse(raw) as {
    generatedAt: string | null;
    limit: number;
    tables: Record<string, { totalRows: number; rows: unknown[] }>;
  };
  const rebuilt = await buildCatalogPreviewsBundle(ROOT, { generatedAt: saved.generatedAt });
  assert.equal(saved.limit, CATALOG_PREVIEW_ROWS);
  assert.deepEqual(saved, rebuilt, "run `pnpm sync:docs` to refresh docs/catalog-previews.json");
  assert.ok(Object.keys(saved.tables).length >= 48);
  for (const [name, entry] of Object.entries(saved.tables)) {
    assert.ok(entry.rows.length <= CATALOG_PREVIEW_ROWS, `${name}: exceeded preview row limit`);
    assert.ok(entry.totalRows >= entry.rows.length, `${name}: totalRows < preview rows`);
  }
});
