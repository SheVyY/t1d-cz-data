// Guards the single source of truth for inventory numbers: every count quoted in prose (tables,
// sheets, charts, checksummed files, input rows, ÚZIS source sets) must equal
// `data/processed/summary-metrics.json`. Run `pnpm sync:docs` to rewrite stale numbers.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import {
  findInventoryMismatches,
  inventoryScope,
  INVENTORY_RULES,
  lineRegister,
  listInventoryDocs,
  PER_SOURCE_ROWS,
  REGISTER_ROW_COUNTERS,
  readInventoryDoc,
  syncInventoryText,
} from "../../src/inventory-sync.ts";
import type { SummaryMetrics } from "../../src/summary-metrics.ts";

const ROOT = process.cwd();

async function savedMetrics(): Promise<SummaryMetrics> {
  return JSON.parse(
    await readFile(path.join(ROOT, "data", "processed", "summary-metrics.json"), "utf8")
  ) as SummaryMetrics;
}

test("no doc quotes an inventory number that differs from summary-metrics.json", async () => {
  const metrics = await savedMetrics();
  const docs = await listInventoryDocs(ROOT);
  for (const required of [
    "README.md",
    "README.en.md",
    "AGENTS.md",
    "CONTRIBUTING.md",
    "DATA_CARD.md",
    "DATA_CHANGELOG.md",
    "SOURCES.md",
    "LEGAL.md",
    "METHODOLOGY.md",
    "data/README.md",
    "data/CATALOG.md",
    "data/datapackage.json",
    "docs/index.html",
    "docs/metodika.html",
    "docs/en/index.html",
    "docs/en/methodology.html",
    "docs/pro-lekare.md",
    "docs/en/for-clinicians.md",
    "docs/pro-novinare.md",
    "docs/en/for-journalists.md",
    "examples/README.md",
    "reports/cz-t1d-overview.md",
    "visualizations/README.md",
    ".zenodo.json",
    "CITATION.cff",
  ]) {
    assert.ok(docs.includes(required), `inventory check no longer covers ${required}`);
  }
  assert.ok(!docs.includes("CHANGELOG.md"), "release history keeps the numbers of its day");

  const problems: string[] = [];
  for (const doc of docs) {
    for (const m of findInventoryMismatches(await readInventoryDoc(ROOT, doc), metrics)) {
      problems.push(
        `${doc}:${m.line} [${m.rule}] has ${m.found}, expected ${m.expected}: "${m.snippet}"`
      );
    }
  }
  assert.deepEqual(problems, [], "run `pnpm sync:docs` (or fix the sentence by hand)");
});

test("the places that quote the totals still quote them in a wording the rules recognise", async () => {
  const metrics = await savedMetrics();
  const inv = metrics.inventory;
  const rowsCs = inv.totalSourceRowsMillionsCs.replace(/\s+mil\.$/, "");
  const rowsEn = inv.totalSourceRowsMillionsEn.replace(/M$/, "");
  const expectations: Array<[string, string]> = [
    ["README.md", `${rowsCs} mil. vstupních řádků`],
    ["README.md", `${inv.datasetsCount} tabulkách`],
    ["README.md", `komplet (${inv.excelFullSheets} listů)`],
    ["README.md", `${inv.uzisOpenDatasets} sad z ${inv.uzisRegisters} registrů`],
    ["README.en.md", `${rowsEn} million source rows`],
    ["README.en.md", `${inv.datasetsCount} processed tables`],
    ["README.en.md", `${inv.uzisOpenDatasets} open datasets from ${inv.uzisRegisters} registers`],
    ["reports/cz-t1d-overview.md", `${rowsCs} mil. vstupních řádků`],
    ["reports/cz-t1d-overview.md", `${inv.datasetsCount} tabulek`],
    ["data/README.md", `${inv.datasetsCount} tabulek`],
    ["data/datapackage.json", `${inv.datasetsCount - 1} ze ${inv.datasetsCount} tabulek`],
    ["CONTRIBUTING.md", `${inv.datasetsCount} tabulek`],
    ["CONTRIBUTING.md", `${inv.excelFullSheets} listů`],
    ["docs/index.html", `${inv.chartsCount} grafů`],
    ["docs/index.html", `${rowsCs} mil. řádků`],
    ["docs/metodika.html", `${rowsCs} mil. vstupních řádků`],
    ["docs/en/methodology.html", `${rowsEn}M source rows`],
    ["docs/en/index.html", `${rowsEn}M public register rows`],
    ["SOURCES.md", `(${inv.chartsCount} CZ + ${inv.chartsCount} EN)`],
    [
      "AGENTS.md",
      `${inv.svgCount} WCAG-accessible SVG charts (${inv.chartsCount} CS + ${inv.chartsCount} EN)`,
    ],
    ["AGENTS.md", `(${inv.excelOverviewSheets}/${inv.excelFullSheets} sheets)`],
    ["AGENTS.md", `${inv.datasetsCount}-table`],
    [".zenodo.json", `${inv.uzisOpenDatasets} otevřených sad z ${inv.uzisRegisters} registrů`],
    ["DATA_CARD.md", `${inv.uzisOpenDatasets} otevřených sad z ${inv.uzisRegisters} registrů`],
    [
      ".github/workflows/pages.yml",
      `${inv.uzisRegisters} veřejných registrů ÚZIS ČR (${inv.uzisOpenDatasets} sad)`,
    ],
    [
      ".github/workflows/pages.yml",
      `${inv.uzisRegisters} registrů ÚZIS ČR (${inv.uzisOpenDatasets} sad)`,
    ],
    [
      ".github/workflows/pages.yml",
      `${inv.uzisOpenDatasets} official datasets across ${inv.uzisRegisters} UZIS CR registers`,
    ],
    ["DATA_CHANGELOG.md", `${rowsCs} mil. vstupních řádků`],
  ];
  for (const [file, text] of expectations) {
    const content = (await readFile(path.join(ROOT, file), "utf8")).replace(/\s+/g, " ");
    assert.ok(content.includes(text), `${file} should contain "${text}"`);
  }
  // A test count in prose cannot be synced from the data, so AGENTS.md states none.
  const agents = await readFile(path.join(ROOT, "AGENTS.md"), "utf8");
  assert.doesNotMatch(agents, /\b\d+ tests\b/, "AGENTS.md must not hard-code a test count");
});

test("the newest snapshot log row and the snapshot block agree with summary-metrics.json", async () => {
  const metrics = await savedMetrics();
  const md = await readFile(path.join(ROOT, "DATA_CHANGELOG.md"), "utf8");
  const logRows = md
    .slice(
      md.indexOf("<!-- AUTO:SNAPSHOT_LOG:START -->"),
      md.indexOf("<!-- AUTO:SNAPSHOT_LOG:END -->")
    )
    .split("\n")
    .filter((l) => /^\| \d{4}-\d{2}-\d{2} /.test(l))
    .map((l) => l.split("|").map((c) => c.trim()));
  assert.ok(logRows.length >= 2, "snapshot log lost its rows");
  const dates = logRows.map((r) => r[1]!);
  assert.deepEqual(dates, [...dates].sort().reverse(), "snapshot log is ordered newest date first");
  const fingerprint = /otisk `([0-9a-f]{8})`/.exec(md)?.[1];
  assert.ok(fingerprint, "snapshot block has no fingerprint");
  const current = logRows.filter((r) => r[5] === `\`${fingerprint}\``);
  assert.equal(current.length, 1, "exactly one log row for the current fingerprint");
  const inv = metrics.inventory;
  assert.deepEqual(current[0]!.slice(1, 7), [
    metrics.generatedAt.slice(0, 10),
    current[0]![2],
    String(inv.datasetsCount),
    inv.totalSourceRowsMillionsCs,
    `\`${fingerprint}\``,
    `${inv.chartsCount} grafů, ${inv.sha256FilesCount} SHA256 souborů`,
  ]);
});

test("rules catch every stale wording that was found in the docs, and sync repairs it", () => {
  const metrics = {
    generatedAt: "2026-12-01T06:05:59.000Z",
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
      sourceRowsByCounter: {
        uzisHospRowsScanned: 11_277_805,
        uzisDevicesInsurerRowsScanned: 2_631_627,
      },
      totalSourceRows: 82_834_380,
      totalSourceRowsMillionsCs: "82,83 mil.",
      totalSourceRowsMillionsEn: "82.83M",
    },
    kpis: {
      clinicsTotal: 814,
      clinicsPediatric: 28,
    },
  } as unknown as SummaryMetrics;
  // One line per stale sentence the audits found, in its original wording.
  const stale: Array<[string, string]> = [
    ["compiled from **60.12 million source rows** across", "82.83 million source rows"],
    ["[Catalog of all 29 tables (`data/CATALOG.md`)]", "all 33 tables"],
    ["zpracování z 91,75 mil. vstupních řádků veřejných dat", "82,83 mil. vstupních řádků"],
    [
      "Všech 27 tabulek je už předpočítaných (14 listů + 29 listů)",
      "Všech 33 tabulek je už předpočítaných (14 listů + 35 listů)",
    ],
    ["(26 ze 27 tabulek bez osobních údajů)", "(32 ze 33 tabulek bez osobních údajů)"],
    ["- **38 ze 42 publikovaných tabulek** tvoří", "**32 ze 33 publikovaných tabulek**"],
    ["records). 38 of the 42 tables hold only aggregate", "32 of the 33 tables hold"],
    ["- **38 of the 42 published tables** consist only", "**32 of the 33 published tables**"],
    ["katalogu VZP ČR: 14 grafů včetně mapy", "16 grafů včetně mapy"],
    ["13 interaktivních grafů, kalkulačka", "16 interaktivních grafů, kalkulačka"],
    [
      "Všech 27 zpracovaných tabulek (z 58,83 mil. vstupních řádků)",
      "Všech 33 zpracovaných tabulek (z 82,83 mil. vstupních řádků)",
    ],
    ["All 33 processed tables (from 58.83M source rows)", "from 82.83M source rows"],
    ["svg/ (14 CZ + 14 EN)", "(16 CZ + 16 EN)"],
    ["2 Excel workbooks (14/29 sheets)", "(14/35 sheets)"],
    [
      "both deterministic Excel workbooks (the 14-sheet overview and the 41-sheet full set)",
      "the 14-sheet overview and the 35-sheet full set",
    ],
    [
      "regenerate 26 WCAG-accessible SVG charts (13 CS + 13 EN)",
      "32 WCAG-accessible SVG charts (16 CS + 16 EN)",
    ],
    ["DCAT-AP-CZ a 14 grafů (50 SVG).", "16 grafů (32 SVG)."],
    ["DCAT-AP-CZ, and 14 charts (50 SVGs).", "16 charts (32 SVGs)."],
    ["fetch -> 27-table SQLite/VZP pipeline", "33-table SQLite"],
    ["[Excel komplet (31 listů)]", "(35 listů)"],
    ["**ÚZIS ČR** (8 sad ze 4 registrů, 1994–2026)", "11 sad ze 4 registrů"],
    ["ÚZIS ČR**, 8 open datasets from 4 registers", "11 open datasets from 4 registers"],
    ["z 8 veřejných sad ÚZIS ČR, ČSÚ", "z 11 veřejných sad ÚZIS"],
    [
      "v ČR ze 3 veřejných registrů ÚZIS ČR (8 sad), demografie",
      "ze 4 veřejných registrů ÚZIS ČR (11 sad)",
    ],
    ["v ČR z 3 registrů ÚZIS ČR (8 sad), ČSÚ", "z 4 registrů ÚZIS ČR (11 sad)"],
    [
      "from 8 public datasets across 3 UZIS CR registers",
      "11 public datasets across 4 UZIS CR registers",
    ],
    ["(2010–2025; celkem 60,12 mil. řádků) a VZP", "celkem 82,83 mil. řádků"],
    ["VZP ČR (60,12 mil. řádků, 33 tabulek): 98,6 %", "(82,83 mil. řádků, 33 tabulek)"],
    ["`data/SHA256SUMS` (145 files)", "(177 files)"],
    [
      "zpracování všech 27 předpočítaných Apache Parquet tabulek",
      "33 předpočítaných Apache Parquet tabulek",
    ],
    ["Excel přehled (14 listů, ~221 KB)", "(14 listů, ~223 KB)"],
    // A grown overview was once rewritten to the full count; the workbook comes from the words.
    [
      "Excel přehled (13 listů, ~223 KB)** a [komplet (34 listů)",
      "přehled (14 listů, ~223 KB)** a [komplet (35 listů)",
    ],
    ["(13listý přehled i 34listý komplet)", "(14listý přehled i 35listý komplet)"],
    [
      "(the 13-sheet overview and the 34-sheet full set)",
      "(the 14-sheet overview and the 35-sheet full set)",
    ],
    [
      "`t1d-cz-prehled.xlsx` 13 listů + `t1d-cz-data.xlsx` 34 listů",
      "prehled.xlsx` 14 listů + `t1d-cz-data.xlsx` 35 listů",
    ],
    ["Přehledový Excel (13 listů)", "Přehledový Excel (14 listů)"],
    ["Excel Overview (13 sheets)", "Excel Overview (14 sheets)"],
    ["Excel (13 / 34 listů)", "Excel (14 / 35 listů)"],
    ["Excel (13 / 34 sheets)", "Excel (14 / 35 sheets)"],
    ["celkem **33 tabulek**, **34 listů**", "**35 listů**"],
    ["Excel overview (14 sheets, ~221 KB)", "(14 sheets, ~223 KB)"],
    ["_Snímek: listopad 2026 · Automatická kontrola", "_Snímek: prosinec 2026 ·"],
    ["_Snapshot: November 2026 · Automated", "_Snapshot: December 2026 ·"],
    ["812 diabetologických pracovišť, úhradové kódy", "814 diabetologických pracovišť"],
    [
      "registrovaných pracovišť (811 celkem / 27 s dětským oborem)",
      "(814 celkem / 28 s dětským oborem)",
    ],
    [
      "registrovaných pracovišť (811 celkem / 27 s dětskou diabetologií)",
      "(814 celkem / 28 s dětskou diabetologií)",
    ],
    ["(803 dospělých, 27 s dětskou diabetologií, 20", "28 s dětskou diabetologií, 20"],
    [
      "811 diabetology sites (803 adult, 27 with dedicated pediatric",
      "814 diabetology sites (803 adult, 28 with dedicated pediatric",
    ],
  ];
  for (const [before, after] of stale) {
    assert.ok(findInventoryMismatches(before, metrics).length > 0, `not detected: ${before}`);
    const fixed = syncInventoryText(before, metrics);
    assert.ok(fixed.includes(after), `"${before}" became "${fixed}", expected "${after}"`);
    assert.deepEqual(findInventoryMismatches(fixed, metrics), [], `still stale: ${fixed}`);
    assert.equal(syncInventoryText(fixed, metrics), fixed, "sync is idempotent");
  }
  // Counts that are right stay untouched: the 14-sheet overview and per-source row counts.
  const fine =
    "Excel přehled (14 listů) · NRHOSP (`NR-05-01`, 11,3 mil. řádků) · `NR-04-30` (2.63M rows) · " +
    "7 pojišťoven · 77 okresů · 2 tabulky · SHA-256 všech vstupních souborů · " +
    '<div class="chart-table" id="vis-25-table" hidden></div>';
  assert.deepEqual(findInventoryMismatches(fine, metrics), []);
  assert.equal(syncInventoryText(fine, metrics), fine);
  // A stale per-source count is reported but never overwritten with the total.
  // A per-source count follows the register the line names, with its own decimals and separator.
  const stalePerSource = "NRHOSP (`NR-05-01`, 10,9 mil. řádků)";
  assert.equal(findInventoryMismatches(stalePerSource, metrics).length, 1);
  assert.equal(syncInventoryText(stalePerSource, metrics), "NRHOSP (`NR-05-01`, 11,3 mil. řádků)");
  const staleEn = "ÚZIS NRHZS (`NR-04-30`, 2.4M rows)";
  assert.equal(syncInventoryText(staleEn, metrics), "ÚZIS NRHZS (`NR-04-30`, 2.6M rows)");
  // Several registers on one line: the count is not one register's, so sync leaves it alone.
  const mixed = "`NR-05-01` a `NR-04-30`, 10,9 mil. řádků";
  assert.equal(syncInventoryText(mixed, metrics), mixed);
  for (const rule of INVENTORY_RULES) {
    assert.ok(rule.re.global && rule.re.unicode, `${rule.id} must be a global unicode regex`);
  }
});

test("the snapshot month in README citations follows the data, like the header", async () => {
  const metrics = { ...(await savedMetrics()), generatedAt: "2026-12-01T06:05:59.000Z" };
  const stale =
    "Stav dat: listopad 2026. 2026 · (stav dat: listopad 2026) · Snapshot: November 2026; · " +
    "version = {snapshot: November 2026}";
  assert.equal(
    syncInventoryText(stale, metrics),
    "Stav dat: prosinec 2026. 2026 · (stav dat: prosinec 2026) · Snapshot: December 2026; · " +
      "version = {snapshot: December 2026}"
  );
});

test("the year in README citations changes with the data in January, other years stay", async () => {
  const metrics = { ...(await savedMetrics()), generatedAt: "2027-01-01T06:05:59.000Z" };
  const stale =
    "Hozák, S. (2026). _t1d-cz-data_ · Stav dat: prosinec 2026. 2026 [cit. RRRR-MM-DD] · " +
    "Snapshot: December 2026. 2026 [cited YYYY Mon DD] · @misc{hozak_t1d_cz_data_2026,\n" +
    "  year         = {2026},\n · roky 2021 až 2026";
  assert.equal(
    syncInventoryText(stale, metrics),
    "Hozák, S. (2027). _t1d-cz-data_ · Stav dat: leden 2027. 2027 [cit. RRRR-MM-DD] · " +
      "Snapshot: January 2027. 2027 [cited YYYY Mon DD] · @misc{hozak_t1d_cz_data_2027,\n" +
      "  year         = {2027},\n · roky 2021 až 2026"
  );
});

test("DATA_CHANGELOG.md is checked only above its snapshot log; dated history is left alone", () => {
  const md = [
    "## Aktuální datový snímek",
    "**33 tabulek**",
    "<!-- AUTO:SNAPSHOT_LOG:START -->",
    "| 2026-11-30 | v1152 | 27 | 58,83 mil. | `v1.0.0` | 13 grafů |",
    "<!-- AUTO:SNAPSHOT_LOG:END -->",
    "## 2026-11-30: Snímek v1.0 (27 tabulek, 13 grafů)",
  ].join("\n");
  const scope = inventoryScope("DATA_CHANGELOG.md", md);
  assert.ok(scope.includes("33 tabulek"));
  assert.ok(!scope.includes("27 tabulek") && !scope.includes("13 grafů"));
  assert.equal(inventoryScope("README.md", md), md);
});

test("the group 05 diagnosis fill rate is quoted as 99,999 % everywhere (151 514 of 151 516)", async () => {
  const exact = (151_514 / 151_516) * 100;
  assert.equal(exact.toFixed(3), "99.999");
  const files = [
    ...(await listInventoryDocs(ROOT)),
    "src/schemas-devices.ts",
    "src/codelists.ts",
    "src/build-outputs.ts",
    "src/xlsx-export.ts",
    "scripts/generate-report.ts",
    "data/processed/codelists.csv",
    "data/processed/t1d-devices-e10.json",
  ];
  let seen = 0;
  for (const file of files) {
    const content = await readFile(path.join(ROOT, file), "utf8");
    for (const m of content.matchAll(/99[,.]99\d\s?%/g)) {
      seen += 1;
      assert.match(m[0], /^99[,.]999\s?%$/, `${file} quotes the fill rate as ${m[0]}`);
    }
  }
  assert.ok(seen >= 8, `expected the fill rate in at least 8 places, found ${seen}`);
});

test("every per-source row count in the docs names a register that sync knows", async () => {
  // Why: a new year grows a register, and only a mapped register gets its count rewritten.
  const metrics = await savedMetrics();
  const unknown: string[] = [];
  for (const doc of await listInventoryDocs(ROOT)) {
    const lines = (await readInventoryDoc(ROOT, doc)).split("\n");
    lines.forEach((line, i) => {
      const code = lineRegister(line);
      if (!code || !PER_SOURCE_ROWS.test(line)) return;
      const counter = REGISTER_ROW_COUNTERS[code];
      if (!counter || metrics.inventory.sourceRowsByCounter[counter] === undefined) {
        unknown.push(`${doc}:${i + 1} ${code}`);
      }
    });
  }
  assert.deepEqual(
    unknown,
    [],
    "add the register to REGISTER_ROW_COUNTERS in src/inventory-sync.ts"
  );
});

test("JSON-LD Dataset.description and methodology pages list all UZIS registers and active dataset codes", async () => {
  const metrics = await savedMetrics();
  const inv = metrics.inventory;
  const regByPrefix: Record<string, string> = {
    "NR-18": "NDR",
    "NR-04": "NRHZS",
    "NR-05": "NRHOSP",
    "NR-23": "NRIP",
    "NR-01": "NRPZS",
  };
  const expandNrCodes = (text: string): Set<string> => {
    const out = new Set<string>();
    for (const m of text.matchAll(/NR-(\d{2})-(\d{2}(?:\/\d{2})*)/g)) {
      for (const suffix of m[2]!.split("/")) {
        out.add(`NR-${m[1]}-${suffix}`);
      }
    }
    return out;
  };

  for (const rel of ["docs/index.html", "docs/en/index.html"]) {
    const html = await readFile(path.join(ROOT, rel), "utf8");
    const m = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    assert.ok(m, `${rel}: missing JSON-LD block`);
    const ld = JSON.parse(m[1]!) as { description: string; isBasedOn: string[] };
    const basedCodes = new Set<string>();
    const basedRegs = new Set<string>();
    for (const url of ld.isBasedOn) {
      const code = /NR-\d{2}-\d{2}/.exec(url)?.[0];
      if (!code) continue;
      basedCodes.add(code);
      const reg = regByPrefix[code.slice(0, 5)];
      assert.ok(reg, `${rel}: unknown UZIS register prefix for ${code}`);
      basedRegs.add(reg);
    }
    assert.equal(basedRegs.size, inv.uzisRegisters, `${rel}: JSON-LD register count drift`);
    assert.equal(basedCodes.size, inv.uzisOpenDatasets, `${rel}: JSON-LD dataset count drift`);

    const descCodes = expandNrCodes(ld.description);
    for (const reg of basedRegs) {
      assert.ok(
        new RegExp(`\\b${reg}\\b`).test(ld.description),
        `${rel}: JSON-LD description missing UZIS register ${reg}`
      );
    }
    for (const code of basedCodes) {
      assert.ok(
        descCodes.has(code),
        `${rel}: JSON-LD description missing UZIS dataset code ${code}`
      );
    }
  }

  for (const rel of ["docs/metodika.html", "docs/en/methodology.html"]) {
    const html = await readFile(path.join(ROOT, rel), "utf8");
    for (const reg of Object.values(regByPrefix)) {
      assert.ok(new RegExp(`\\b${reg}\\b`).test(html), `${rel}: missing UZIS register ${reg}`);
    }
  }
});
