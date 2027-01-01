// Cross-table invariants, row-level Frictionless foreignKeys integrity, DIA DCAT-AP-CZ 2026-09-23
// validation, multi-workbook Excel roundtrip, SVG freshness, and published metadata parity.
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import readXlsxFile from "read-excel-file/node";
import { splitCsvLine } from "../../src/csv.ts";
import { DATASET_SCHEMAS } from "../../src/schemas.ts";
import {
  DCAT_CATALOG_CONTEXT,
  DCAT_DATASET_CONTEXT,
  OPEN_DATA_LEGISLATION_ELI,
} from "../../src/standards.ts";
import { CC_BY_UZIS_META } from "../../src/standards-dcat-parts.ts";
import {
  EXCEL_GLOSSARY_SHEET_NAME,
  EXCEL_SUPPORT_SHEET_NAMES,
  orderExcelItems,
  OVERVIEW_EXCEL_DATASETS,
} from "../../src/xlsx-export.ts";
import { EXCEL_DATA_HEADER_ROWS } from "../../src/xlsx-sheet.ts";

const ROOT = process.cwd();
const DATA_DIR = path.join(ROOT, "data");
const OUT_DIR = path.join(DATA_DIR, "processed");

async function readCsvObjects(csvPath: string): Promise<Record<string, string>[]> {
  const lines = (await readFile(csvPath, "utf8")).split(/\r?\n/).filter((l) => l.length > 0);
  const headers = splitCsvLine(lines[0] ?? "", ",");
  return lines.slice(1).map((line) => {
    const cells = splitCsvLine(line, ",");
    const obj: Record<string, string> = {};
    for (let i = 0; i < headers.length; i++) obj[headers[i]!] = cells[i] ?? "";
    return obj;
  });
}

test("Frictionless foreignKeys hold 100% row-by-row and DCAT-AP-CZ 2026-09-23 JSON-LD is complete", async () => {
  const pkg = JSON.parse(await readFile(path.join(DATA_DIR, "datapackage.json"), "utf8")) as {
    resources: Array<{
      name: string;
      path: string;
      schema: {
        foreignKeys?: Array<{
          fields: string[];
          reference: { resource: string; fields: string[] };
        }>;
      };
    }>;
  };

  const cache = new Map<string, Record<string, string>[]>();
  const getRows = async (resourceName: string): Promise<Record<string, string>[]> => {
    if (!cache.has(resourceName)) {
      const res = pkg.resources.find((r) => r.name === resourceName);
      assert.ok(res, `resource '${resourceName}' missing in datapackage.json`);
      cache.set(resourceName, await readCsvObjects(path.join(DATA_DIR, res.path)));
    }
    return cache.get(resourceName)!;
  };

  let fkCount = 0;
  for (const res of pkg.resources) {
    for (const fk of res.schema.foreignKeys ?? []) {
      fkCount += 1;
      const childRows = await getRows(res.name);
      const parentRows = await getRows(fk.reference.resource);
      const parentKeys = new Set(
        parentRows.map((row) => fk.reference.fields.map((f) => row[f] ?? "").join("|"))
      );
      for (const [idx, row] of childRows.entries()) {
        const key = fk.fields.map((f) => row[f] ?? "").join("|");
        assert.ok(
          parentKeys.has(key),
          `FK violation in ${res.name} row ${idx + 2}: (${fk.fields.join(",")})=(${key}) missing in ${fk.reference.resource}`
        );
      }
    }
  }
  assert.ok(fkCount >= 4, `expected >= 4 verified foreignKeys, got ${fkCount}`);

  // Validate DIA OFN DCAT-AP-CZ 2026-09-23 root catalog and every per-dataset JSON-LD file.
  const catalog = JSON.parse(
    await readFile(path.join(DATA_DIR, "catalog.dcat.jsonld"), "utf8")
  ) as {
    "@context": string;
    iri: string;
    typ: string;
    poskytovatel: string;
    přístupový_bod: string;
    kontaktní_bod: { typ: string; jméno: { cs: string; en: string }; "e-mail": string };
    datová_sada: string[];
  };
  assert.equal(catalog["@context"], DCAT_CATALOG_CONTEXT);
  assert.equal(catalog.typ, "Katalog");
  assert.equal(catalog.iri, "https://data.sjednickou.cz/data/catalog.dcat.jsonld");
  assert.equal(catalog["přístupový_bod"], catalog.iri);
  assert.equal(new URL(catalog["přístupový_bod"]).protocol, "https:");
  assert.equal(catalog.kontaktní_bod.typ, "Organizace");
  assert.ok(catalog.kontaktní_bod.jméno.cs && catalog.kontaktní_bod.jméno.en);
  assert.equal(catalog.kontaktní_bod["e-mail"], "mailto:data@sjednickou.cz");
  assert.equal(catalog.poskytovatel, "https://data.sjednickou.cz/data/publisher.jsonld#agent");
  assert.equal(catalog.datová_sada.length, DATASET_SCHEMAS.length);
  const catalogDatasetIris = new Set(catalog.datová_sada);
  const catalogText = JSON.stringify(catalog);
  assert.ok(
    catalogText.includes(`(${DATASET_SCHEMAS.length - 1} agregovaných/katalogových sad`),
    "catalog description must state the real number of aggregated tables"
  );

  const sourcesCatalog = JSON.parse(await readFile(path.join(ROOT, "sources.json"), "utf8")) as {
    sources: Array<{ id: string; license: string }>;
  };
  const ccByUzisIds = new Set(
    sourcesCatalog.sources
      .filter((s) => s.id.startsWith("uzis-") && s.license.includes("CC BY"))
      .map((s) => s.id)
  );
  assert.ok(ccByUzisIds.size >= 6, `expected >= 6 CC BY UZIS sources, got ${ccByUzisIds.size}`);
  for (const id of ccByUzisIds) {
    assert.ok(
      id in CC_BY_UZIS_META,
      `sources.json CC BY 4.0 source ${id} must be registered in CC_BY_UZIS_META`
    );
  }

  // The end of each coverage follows the newest month the registers hold, so new data never stop here.
  const { coverage: cover } = JSON.parse(
    await readFile(path.join(DATA_DIR, "processed", "provenance.json"), "utf8")
  ) as {
    coverage: Record<
      | "uzisDevicesMaxQuarterByYear"
      | "uzisDevicesInsurerMaxMonthByYear"
      | "uzisInsulinsInsurerMaxMonthByYear"
      | "uzisPrescribingMonthsByYear",
      Record<string, number>
    >;
  };
  const monthEnd = (monthByYear: Record<string, number>) => {
    const year = Math.max(...Object.keys(monthByYear).map(Number));
    // Day 0 of the next month is the last day of this one.
    return new Date(Date.UTC(year, monthByYear[year]!, 0)).toISOString().slice(0, 10);
  };
  const quarterEnd = monthEnd(
    Object.fromEntries(
      Object.entries(cover.uzisDevicesMaxQuarterByYear).map(([year, q]) => [year, q * 3])
    )
  );

  for (const spec of DATASET_SCHEMAS) {
    const ds = JSON.parse(
      await readFile(path.join(DATA_DIR, "dcat", `${spec.name}.jsonld`), "utf8")
    ) as {
      "@context": string;
      iri: string;
      typ: string;
      název: { cs: string; en: string };
      poskytovatel: string;
      prvek_rúian: string[];
      časové_pokrytí: { začátek: string; konec: string };
      periodicita_aktualizace: string;
      vstupní_stránka: string;
      právní_předpis: string[];
      distribuce: Array<{
        typ: string;
        přístupové_url: string;
        soubor_ke_stažení: string;
        formát: string;
        typ_média: string;
        právní_předpis: string[];
        podmínky_užití: { osobní_údaje: string; databáze_jako_autorské_dílo: string };
      }>;
    };
    assert.equal(ds["@context"], DCAT_DATASET_CONTEXT, `${spec.name}.jsonld @context mismatch`);
    assert.equal(ds.typ, "Datová sada");
    assert.ok(catalogDatasetIris.has(ds.iri), `${spec.name}.jsonld iri missing from catalog`);
    assert.ok(
      Array.isArray(ds.právní_předpis) &&
        ds.právní_předpis.some((iri) => iri === OPEN_DATA_LEGISLATION_ELI),
      `${spec.name}.jsonld missing mandatory 2026-09-23 právní_předpis`
    );
    assert.equal(
      ds.vstupní_stránka,
      `https://data.sjednickou.cz/docs/metodika.html?tabulka=${spec.name}`,
      `${spec.name}.jsonld vstupní_stránka mismatch`
    );
    assert.ok(ds.název.cs && ds.název.en, `${spec.name}.jsonld missing cs/en title`);
    assert.ok(ds.prvek_rúian.length >= 1, `${spec.name}.jsonld missing prvek_rúian`);
    assert.match(ds.časové_pokrytí.začátek, /^\d{4}-\d{2}-\d{2}$/);
    if (spec.name === "t1d-hospitalizations-by-region") {
      assert.equal(ds.časové_pokrytí.začátek, "2010-01-01");
    }
    if (spec.name === "t1d-hospitalizations-by-age") {
      assert.equal(ds.časové_pokrytí.začátek, "2015-01-01");
    }
    if (spec.name === "t1d-devices-by-insurer") {
      assert.match(ds.periodicita_aktualizace, /ANNUAL$/);
      assert.equal(ds.časové_pokrytí.konec, monthEnd(cover.uzisDevicesInsurerMaxMonthByYear));
    } else if (spec.name.startsWith("t1d-devices-")) {
      assert.match(ds.periodicita_aktualizace, /QUARTERLY$/);
      assert.equal(ds.časové_pokrytí.konec, quarterEnd);
    }
    if (spec.name === "t1d-insulins-by-insurer") {
      assert.match(ds.periodicita_aktualizace, /ANNUAL$/);
      assert.equal(ds.časové_pokrytí.začátek, "2021-01-01");
      assert.equal(ds.časové_pokrytí.konec, monthEnd(cover.uzisInsulinsInsurerMaxMonthByYear));
    }
    if (spec.name.startsWith("t1d-device-prescribing-")) {
      // A year still in progress must not claim December. These tables come from another register
      // than the device tables above, so their newest month is their own.
      assert.equal(ds.časové_pokrytí.konec, monthEnd(cover.uzisPrescribingMonthsByYear));
    }
    assert.equal(ds.distribuce.length, 3, `${spec.name}.jsonld should expose CSV, Parquet, JSON`);
    for (const dist of ds.distribuce) {
      assert.equal(dist.typ, "Distribuce");
      assert.ok(
        Array.isArray(dist.právní_předpis) &&
          dist.právní_předpis.some((iri) => iri === OPEN_DATA_LEGISLATION_ELI),
        `${spec.name}.jsonld distribution missing mandatory 2026-09-23 právní_předpis`
      );
      assert.equal(new URL(dist.přístupové_url).protocol, "https:");
      assert.equal(new URL(dist.soubor_ke_stažení).protocol, "https:");
      assert.match(
        dist.formát,
        /^http:\/\/publications\.europa\.eu\/resource\/authority\/file-type\//
      );
      assert.match(dist.typ_média, /^http:\/\/www\.iana\.org\/assignments\/media-types\//);
      const expectedPersonal =
        spec.name === "t1d-clinics-sites"
          ? "https://data.gov.cz/podmínky-užití/obsahuje-osobní-údaje/"
          : "https://data.gov.cz/podmínky-užití/neobsahuje-osobní-údaje/";
      assert.equal(
        dist.podmínky_užití.osobní_údaje,
        expectedPersonal,
        `${spec.name}.jsonld osobní_údaje mismatch`
      );
      if (spec.sourceIds.some((id) => ccByUzisIds.has(id))) {
        assert.equal(
          dist.podmínky_užití.databáze_jako_autorské_dílo,
          "https://creativecommons.org/licenses/by/4.0/",
          `${spec.name}.jsonld must place CC BY 4.0 under databáze_jako_autorské_dílo per DIA/NKOD`
        );
      } else {
        assert.match(
          dist.podmínky_užití.databáze_jako_autorské_dílo,
          /není-autorskoprávně-chráněnou-databází/
        );
      }
    }
  }
});

test("cross-table invariants and both Excel workbooks (.xlsx) roundtrip hold", async () => {
  // 1. Hospitalizations by 5-year age band must sum exactly to annual national totals (2015-2024).
  const hospYears = JSON.parse(
    await readFile(path.join(OUT_DIR, "t1d-hospitalizations-e10.json"), "utf8")
  ) as {
    rows: Array<{
      year: number;
      total_cases: number;
      urgent_cases: number;
      planned_cases: number;
      other_admission_cases: number;
    }>;
  };
  const hospAge = JSON.parse(
    await readFile(path.join(OUT_DIR, "t1d-hospitalizations-by-age.json"), "utf8")
  ) as {
    rows: Array<{
      year: number;
      total_cases: number;
      urgent_cases: number;
      planned_cases: number;
      other_admission_cases: number;
    }>;
  };
  const ageSumsByYear = new Map<
    number,
    { total: number; urgent: number; planned: number; other: number }
  >();
  for (const r of hospAge.rows) {
    const acc = ageSumsByYear.get(r.year) ?? { total: 0, urgent: 0, planned: 0, other: 0 };
    acc.total += r.total_cases;
    acc.urgent += r.urgent_cases;
    acc.planned += r.planned_cases;
    acc.other += r.other_admission_cases;
    ageSumsByYear.set(r.year, acc);
  }
  for (const [year, sum] of ageSumsByYear) {
    const nat = hospYears.rows.find((r) => r.year === year);
    assert.ok(nat, `year ${year} missing in t1d-hospitalizations-e10`);
    assert.equal(sum.total, nat.total_cases, `hosp ${year} total_cases mismatch`);
    assert.equal(sum.urgent, nat.urgent_cases, `hosp ${year} urgent_cases mismatch`);
    assert.equal(sum.planned, nat.planned_cases, `hosp ${year} planned_cases mismatch`);
    assert.equal(
      sum.other,
      nat.other_admission_cases,
      `hosp ${year} other_admission_cases mismatch`
    );
  }

  // 2. NDR regional totals (14 regions + CZ099) must match national t1d-ndr-trends whenever unsuppressed.
  const ndrTrends = JSON.parse(
    await readFile(path.join(OUT_DIR, "t1d-ndr-trends.json"), "utf8")
  ) as {
    rows: Array<{ year: number; cohort: string; patients: number }>;
  };
  const ndrRegions = JSON.parse(
    await readFile(path.join(OUT_DIR, "t1d-ndr-by-region.json"), "utf8")
  ) as {
    rows: Array<{ year: number; cohort: string; patients: number | null }>;
  };
  const regBySlice = new Map<string, Array<{ patients: number | null }>>();
  for (const r of ndrRegions.rows) {
    const k = `${r.year}|${r.cohort}`;
    const list = regBySlice.get(k) ?? [];
    list.push(r);
    regBySlice.set(k, list);
  }
  let verifiedSlices = 0;
  for (const [k, list] of regBySlice) {
    if (list.some((r) => r.patients === null)) continue;
    const [yStr, cohort] = k.split("|");
    const nat = ndrTrends.rows.find((r) => r.year === Number(yStr) && r.cohort === cohort);
    assert.ok(nat, `missing national NDR slice ${k}`);
    const regSum = list.reduce((s, r) => s + (r.patients ?? 0), 0);
    assert.equal(regSum, nat.patients, `NDR regional sum mismatch for ${k}`);
    verifiedSlices += 1;
  }
  assert.ok(verifiedSlices >= 30, `expected >= 30 unsuppressed NDR slices, got ${verifiedSlices}`);

  // 3. Clinics inclusion-exclusion invariant: adult + paediatric - both === total_sites on every region.
  const clinics = JSON.parse(
    await readFile(path.join(OUT_DIR, "t1d-clinics-by-region.json"), "utf8")
  ) as {
    totalSites: number;
    adultSites?: number;
    paediatricSites: number;
    bothSites?: number;
    rows: Array<{
      region_code: string;
      total_sites: number;
      adult_diabetology_sites: number;
      paediatric_diabetology_sites: number;
      both_diabetology_sites: number;
    }>;
  };
  let totalCheck = 0;
  let paedCheck = 0;
  for (const r of clinics.rows) {
    assert.equal(
      r.adult_diabetology_sites + r.paediatric_diabetology_sites - r.both_diabetology_sites,
      r.total_sites,
      `clinic inclusion-exclusion mismatch in ${r.region_code}`
    );
    totalCheck += r.total_sites;
    paedCheck += r.paediatric_diabetology_sites;
  }
  assert.equal(totalCheck, clinics.totalSites);
  assert.equal(paedCheck, clinics.paediatricSites);

  // 4. Both Excel workbooks (.xlsx) must match canonical sheet ordering, row counts, and leading zeros.
  const xlsxPath = path.join(DATA_DIR, "excel", "t1d-cz-data.xlsx");
  const fullWorkbook = await readXlsxFile(xlsxPath);
  const expectedFullOrder = [
    ...EXCEL_SUPPORT_SHEET_NAMES,
    ...orderExcelItems(DATASET_SCHEMAS.map((spec) => ({ spec }))).map((x) => x.spec.excelSheetName),
  ];
  assert.deepEqual(
    fullWorkbook.map((s) => s.sheet),
    expectedFullOrder,
    "t1d-cz-data.xlsx sheet order must follow cover + coverage + glossary + thematic 1.1..5.3 ordering"
  );
  const coverSheet = fullWorkbook[0]!.data;
  assert.ok(coverSheet.length >= 25, "Excel cover sheet 'Obsah a metodika' is unexpectedly short");
  const glossarySheet = fullWorkbook.find((x) => x.sheet === EXCEL_GLOSSARY_SHEET_NAME)!.data;
  const totalSchemaFields = DATASET_SCHEMAS.reduce((acc, s) => acc + s.fields.length, 0);
  assert.ok(
    glossarySheet.length >= totalSchemaFields + 10,
    "Excel glossary sheet 'Slovníček sloupců' must document every column plus codelists"
  );
  for (const spec of DATASET_SCHEMAS) {
    const sheetRows = fullWorkbook.find((s) => s.sheet === spec.excelSheetName)!.data;
    const csvLines = (await readFile(path.join(OUT_DIR, `${spec.name}.csv`), "utf8"))
      .trim()
      .split(/\r?\n/);
    // Data sheets carry title, source line, machine names and Czech header above the CSV rows.
    assert.equal(
      sheetRows.length,
      csvLines.length - 1 + EXCEL_DATA_HEADER_ROWS,
      `Excel sheet '${spec.excelSheetName}' row count (${sheetRows.length}) != ${spec.name}.csv (${csvLines.length})`
    );
    if (spec.name === "vzp-diabetes-devices") {
      const zeroPrefixedVzp = sheetRows
        .slice(EXCEL_DATA_HEADER_ROWS)
        .map((r) => String(r[0] ?? ""))
        .filter((code) => /^0\d{6}$/.test(code));
      assert.ok(
        zeroPrefixedVzp.length > 0,
        "Excel VZP sheet must preserve leading zeros on 7-digit vzp_code strings"
      );
    }
    if (spec.name === "t1d-procedures-e10") {
      const zeroPrefixedProc = sheetRows
        .slice(EXCEL_DATA_HEADER_ROWS)
        .map((r) => String(r[1] ?? ""))
        .filter((code) => code === "06130" || code === "06131");
      assert.ok(
        zeroPrefixedProc.length >= 2,
        "Excel procedures sheet must preserve leading zeros on 06130/06131"
      );
    }
  }

  // Lightweight overview workbook (`t1d-cz-prehled.xlsx`) must match its curated datasets.
  const overviewXlsxPath = path.join(DATA_DIR, "excel", "t1d-cz-prehled.xlsx");
  const overviewWorkbook = await readXlsxFile(overviewXlsxPath);
  const overviewSet = new Set(OVERVIEW_EXCEL_DATASETS);
  const expectedOverviewOrder = [
    ...EXCEL_SUPPORT_SHEET_NAMES,
    ...orderExcelItems(
      DATASET_SCHEMAS.filter((spec) => overviewSet.has(spec.name)).map((spec) => ({ spec }))
    ).map((x) => x.spec.excelSheetName),
  ];
  assert.deepEqual(
    overviewWorkbook.map((s) => s.sheet),
    expectedOverviewOrder,
    "t1d-cz-prehled.xlsx sheet order mismatch"
  );
  for (const name of OVERVIEW_EXCEL_DATASETS) {
    const spec = DATASET_SCHEMAS.find((s) => s.name === name)!;
    const sheetRows = overviewWorkbook.find((s) => s.sheet === spec.excelSheetName)!.data;
    const fullRows = fullWorkbook.find((s) => s.sheet === spec.excelSheetName)!.data;
    assert.equal(
      sheetRows.length,
      fullRows.length,
      `Overview Excel sheet '${spec.excelSheetName}' row count diverged from full workbook`
    );
  }
});

test("rendered SVGs, Excel/SHA256SUMS inventory counts, overview report sections, and governance docs stay in sync", async () => {
  const [
    readmeCs,
    readmeEn,
    docsHtml,
    overviewMd,
    dataChangelog,
    contributingMd,
    dataCardMd,
    changelogMd,
  ] = await Promise.all([
    readFile(path.join(ROOT, "README.md"), "utf8"),
    readFile(path.join(ROOT, "README.en.md"), "utf8"),
    readFile(path.join(ROOT, "docs", "index.html"), "utf8"),
    readFile(path.join(ROOT, "reports", "cz-t1d-overview.md"), "utf8"),
    readFile(path.join(ROOT, "DATA_CHANGELOG.md"), "utf8"),
    readFile(path.join(ROOT, "CONTRIBUTING.md"), "utf8"),
    readFile(path.join(ROOT, "DATA_CARD.md"), "utf8"),
    readFile(path.join(ROOT, "CHANGELOG.md"), "utf8"),
  ]);

  // Inventory count parity across READMEs, docs/index.html, and DATA_CHANGELOG.md (#118).
  const expectedSheets = DATASET_SCHEMAS.length + EXCEL_SUPPORT_SHEET_NAMES.length;
  const shaLines = (await readFile(path.join(DATA_DIR, "SHA256SUMS"), "utf8"))
    .trim()
    .split(/\r?\n/).length;
  assert.ok(readmeCs.includes(`${expectedSheets} listů`), "README.md Excel sheet count drift");
  assert.ok(readmeEn.includes(`${expectedSheets} sheets`), "README.en.md Excel sheet count drift");
  assert.ok(
    docsHtml.includes(`${expectedSheets} listů`),
    "docs/index.html Excel sheet count drift"
  );
  assert.ok(
    !docsHtml.includes(`${expectedSheets} listů + Metodika`),
    "docs/index.html SVG falsely adds + Metodika on top of total sheets"
  );
  assert.ok(readmeCs.includes(`${shaLines} souborů`), "README.md SHA256SUMS file count drift");
  assert.ok(readmeEn.includes(`${shaLines} files`), "README.en.md SHA256SUMS file count drift");
  const vlFiles = (await readdir(path.join(ROOT, "visualizations")))
    .filter((f) => f.endsWith(".vl.json"))
    .sort();
  // DATA_CHANGELOG.md keeps an automated top snapshot block (updated by pnpm sync:docs) while
  // preserving immutable historical milestone sections; CHANGELOG.md follows Keep a Changelog.
  const autoBlockMatch =
    /<!-- AUTO:LATEST_SNAPSHOT:START -->([\s\S]*?)<!-- AUTO:LATEST_SNAPSHOT:END -->/.exec(
      dataChangelog
    );
  assert.ok(autoBlockMatch, "DATA_CHANGELOG.md missing AUTO:LATEST_SNAPSHOT block");
  const autoBlock = autoBlockMatch[1]!;
  assert.ok(
    autoBlock.includes(`${DATASET_SCHEMAS.length} tabulek`) &&
      autoBlock.includes(`${expectedSheets} listů`) &&
      autoBlock.includes(`${vlFiles.length} vektorových SVG`) &&
      autoBlock.includes(`${shaLines} souborů`),
    "DATA_CHANGELOG.md AUTO:LATEST_SNAPSHOT block drifted (run pnpm sync:docs)"
  );
  assert.ok(
    changelogMd.includes("## [Unreleased]") &&
      /## \[1\.0\.0\] - (?:\d{4}-\d{2}-\d{2}|zatím nevydáno)/.test(changelogMd),
    "CHANGELOG.md must keep Keep a Changelog [Unreleased] and [1.0.0] sections"
  );

  // Rendered SVG title/subtitle freshness parity against Vega-Lite specs (catches forgotten pnpm render:charts).
  for (const vlFile of vlFiles) {
    const specName = vlFile.replace(/\.vl\.json$/, "");
    const vl = JSON.parse(
      await readFile(path.join(ROOT, "visualizations", `${specName}.vl.json`), "utf8")
    ) as { title: { text: string; subtitle: string[] } };
    const svg = await readFile(path.join(ROOT, "visualizations", "svg", `${specName}.svg`), "utf8");
    const xmlEscape = (s: string) =>
      s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
    assert.ok(
      svg.includes(`<title>${xmlEscape(vl.title.text)}</title>`),
      `${specName}.svg title drifted from ${specName}.vl.json (run pnpm render:charts)`
    );
    const svgTextFlat = [...svg.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/g)]
      .map((m) => m[1]!.replace(/<[^>]+>/g, " "))
      .join(" ")
      .replace(/\s+/g, " ");
    for (const line of vl.title.subtitle) {
      for (const segment of line
        .split(" · ")
        .map((s) => s.trim())
        .filter(Boolean)) {
        assert.ok(
          svgTextFlat.includes(xmlEscape(segment)),
          `${specName}.svg subtitle/footer drifted from ${specName}.vl.json (missing "${segment}"; run pnpm render:charts)`
        );
      }
    }
  }

  // Overview report must cover latest analytical tables (closed transition cohort, nasal vs. injectable glucagon, clinics sites).
  assert.ok(
    overviewMd.includes("cohort_2018_age14") && overviewMd.includes("t1d-ndr-transition-cohort"),
    "reports/cz-t1d-overview.md must include closed longitudinal transition cohort section"
  );
  assert.ok(
    overviewMd.includes("BAQSIMI") && overviewMd.includes("GLUCAGEN"),
    "reports/cz-t1d-overview.md must include nasal vs. injectable rescue glucagon section"
  );
  assert.ok(
    overviewMd.includes("t1d-clinics-sites.csv"),
    "reports/cz-t1d-overview.md must reference t1d-clinics-sites.csv"
  );
  assert.ok(
    overviewMd.includes("Modely inzulinových pump podle věkových skupin") &&
      overviewMd.includes("5006276") &&
      overviewMd.includes("5013079") &&
      overviewMd.includes("Ročně vykazované zásobníky hadičkových pump") &&
      overviewMd.includes("5006271"),
    "reports/cz-t1d-overview.md must include insulin pump models & annual reservoir sections (#46, #159)"
  );
  assert.ok(
    overviewMd.includes("Dětská kohorta podle 5letých věkových pásem") &&
      overviewMd.includes("t1d-ndr-pediatric-age-bands") &&
      overviewMd.includes("Věk při prvním záchytu diabetu léčeného čistě inzulinem") &&
      overviewMd.includes("t1d-ndr-onset-by-age") &&
      overviewMd.includes("4letý vývoj preventivní a edukační péče u diagnózy E10") &&
      overviewMd.includes("Meziroční srovnání stejných čtvrtletí u CGM senzorů") &&
      overviewMd.includes("t1d-devices-quarterly"),
    "reports/cz-t1d-overview.md must include #165 pediatric bands, #166 onset age, #167 quarterly CGM, and #168 preventive care trend sections"
  );

  // Governance docs freshness guard: prevent stale shipped-feature TODOs or missing verify:sources docs.
  for (const [name, doc] of [
    ["CONTRIBUTING.md", contributingMd],
    ["DATA_CARD.md", dataCardMd],
    ["CHANGELOG.md", changelogMd],
  ] as const) {
    assert.ok(doc.includes("verify:sources"), `${name} should document pnpm verify:sources`);
  }
  assert.doesNotMatch(
    contributingMd,
    /kalkulačka limitu CGM|RSS\/Atom feed změn VZP|Wilsonovy intervaly spolehlivosti/,
    "CONTRIBUTING.md should not list already-shipped v1.0 features as future open tasks"
  );
});
