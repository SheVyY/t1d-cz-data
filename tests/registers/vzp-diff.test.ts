import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { toCsv } from "../../src/csv.ts";
import {
  backfillChangelogPrescribingMeta,
  buildVzpChangelogRows,
  mergeVzpChangelogRows,
  parseVzpChangelogCsv,
  VZP_CHANGELOG_HEADERS,
} from "../../src/vzp-changelog.ts";
import {
  diffVzpCatalogues,
  escapeMarkdownCell,
  findUnmappedWatchedManufacturers,
  renderVzpAtomFeed,
  renderVzpDiffMarkdown,
  WATCHED_DIABETES_CATEGORIES,
  WATCHED_ECOSYSTEM_CATEGORIES,
} from "../../src/vzp-diff.ts";
import type { VzpDeviceRow } from "../../src/vzp.ts";

function row(
  overrides: Partial<VzpDeviceRow> & Pick<VzpDeviceRow, "vzp_code" | "name">
): VzpDeviceRow {
  return {
    group_code: "05",
    reimbursement_group: "05.02.04.01",
    supplement: "",
    manufacturer: "TEST",
    manufacturer_name: "Test Brand",
    distributor: "Test Dist s.r.o.",
    prescription_limit: "DIA",
    prescription_limit_tier2: "",
    approval_flag: "",
    unit: "KS",
    pack_size: 1,
    pack_type: "ks",
    max_price_czk: 1500,
    reimbursement_czk: 1500,
    reimbursement_tier2_czk: null,
    max_copay_czk: 0,
    unit_reimbursement_czk: 1500,
    unit_max_copay_czk: 0,
    quantity_limit: null,
    period_months: null,
    effective_date: "2026-01-01",
    previous_code: "",
    annual_uhs_limit_czk: null,
    category: "cgm_sensor",
    ...overrides,
  };
}

test("diffVzpCatalogues detects added, removed, and repriced T1D hardware while ignoring unwatched categories", () => {
  const prev: VzpDeviceRow[] = [
    row({ vzp_code: "5000001", name: "LIBRE 2 SENZOR", category: "cgm_sensor" }),
    row({
      vzp_code: "5000002",
      name: "DEXCOM G7 SENZOR",
      category: "cgm_sensor",
      reimbursement_czk: 1500,
    }),
    row({
      vzp_code: "5000003",
      name: "T:SLIM X2 PUMPA",
      category: "insulin_pump",
      reimbursement_czk: 85000,
    }),
    // Unwatched categories (strips + non-diabetes CADD) must be filtered out
    row({ vzp_code: "5000098", name: "PROUZKY TEST", category: "test_strips" }),
    row({ vzp_code: "5000099", name: "CADD SOLIS", category: "non_diabetes_infusion" }),
  ];

  const curr: VzpDeviceRow[] = [
    // 5000001 removed
    row({
      vzp_code: "5000002",
      name: "DEXCOM G7 SENZOR",
      category: "cgm_sensor",
      reimbursement_czk: 1420,
    }),
    row({
      vzp_code: "5000003",
      name: "T:SLIM X2 PUMPA",
      category: "insulin_pump",
      reimbursement_czk: 85000,
    }),
    row({
      vzp_code: "5000004",
      name: "FREESTYLE LIBRE 3 PLUS SENZOR",
      category: "cgm_sensor",
      reimbursement_czk: 1550,
    }),
    row({ vzp_code: "5000097", name: "NOVE PROUZKY", category: "test_strips" }),
  ];

  const diff = diffVzpCatalogues(prev, curr, WATCHED_ECOSYSTEM_CATEGORIES);
  assert.equal(diff.counts.previousTotal, 3);
  assert.equal(diff.counts.currentTotal, 3);
  assert.equal(diff.counts.added, 1);
  assert.equal(diff.counts.removed, 1);
  assert.equal(diff.counts.changed, 1);

  assert.equal(diff.added[0]!.vzp_code, "5000004");
  assert.equal(diff.removed[0]!.vzp_code, "5000001");
  assert.equal(diff.changed[0]!.vzp_code, "5000002");
  assert.deepEqual(diff.changed[0]!.deltas, [
    { field: "reimbursement_czk", before: 1500, after: 1420 },
  ]);

  const md = renderVzpDiffMarkdown(diff, {
    generatedAt: "2026-11-25T10:00:00Z",
    previousUrl: "https://media.vzpstatic.cz/media/Default/dokumenty/ciselniky/zp/pzt1150p.xlsx",
    currentUrl: "https://media.vzpstatic.cz/media/Default/dokumenty/ciselniky/zp/pzt1151p.xlsx",
    previousVersion: 1150,
    currentVersion: 1151,
  });
  assert.match(md, /skupina 05: pomůcky pro diabetiky/);
  assert.match(md, /Upravené položky \(jakékoli sledované pole\)/);
  assert.match(md, /v1150 → v1151/);
  assert.match(md, /FREESTYLE LIBRE 3 PLUS SENZOR/);
  assert.match(md, /LIBRE 2 SENZOR/);
  assert.match(md, /DEXCOM G7 SENZOR/);
  assert.equal(md.includes("NOVE PROUZKY"), false);
  assert.equal(
    escapeMarkdownCell("A|B [x](https://evil) <img> `code`\nnext"),
    "A\\|B \\[x\\](https://evil) &lt;img&gt; \\`code\\` next"
  );

  const atom = renderVzpAtomFeed(diff, {
    generatedAt: "2026-11-25T10:00:00Z",
    previousVersion: 1150,
    currentVersion: 1151,
  });
  assert.match(atom, /^<\?xml version="1\.0" encoding="utf-8"\?>/);
  assert.match(atom, /<feed xmlns="http:\/\/www\.w3\.org\/2005\/Atom" xml:lang="cs">/);
  assert.match(atom, /v1150 -&gt; v1151/);
  assert.match(atom, /FREESTYLE LIBRE 3 PLUS SENZOR/);
  assert.match(atom, /5000001/);
  assert.equal(atom.includes("@"), false, "Atom feed must not contain any personal email");
});

test("published docs/vzp-feed.xml is valid Atom 1.0 XML with zero personal emails", async () => {
  const xml = await readFile(path.join(process.cwd(), "docs", "vzp-feed.xml"), "utf8");
  assert.match(xml, /^<\?xml version="1\.0" encoding="utf-8"\?>/);
  assert.match(xml, /<feed xmlns="http:\/\/www\.w3\.org\/2005\/Atom" xml:lang="cs">/);
  assert.match(xml, /<entry>/);
  assert.match(xml, /<\/feed>\s*$/);
  assert.equal(/@/.test(xml), false, "published Atom feed must contain zero email addresses");
});

test("buildVzpChangelogRows + mergeVzpChangelogRows are strictly idempotent and preserve earlier months (#36)", () => {
  const prev1150: VzpDeviceRow[] = [
    row({ vzp_code: "5000001", name: "LIBRE 2 SENZOR", category: "cgm_sensor" }),
    row({
      vzp_code: "5000002",
      name: "DEXCOM G7 SENZOR",
      category: "cgm_sensor",
      reimbursement_czk: 1500,
    }),
  ];
  const curr1151: VzpDeviceRow[] = [
    row({
      vzp_code: "5000002",
      name: "DEXCOM G7 SENZOR",
      category: "cgm_sensor",
      reimbursement_czk: 1420,
      max_copay_czk: 80,
    }),
    row({
      vzp_code: "5000004",
      name: "FREESTYLE LIBRE 3 PLUS",
      category: "cgm_sensor",
      reimbursement_czk: 1550,
    }),
  ];
  const curr1152: VzpDeviceRow[] = [
    ...curr1151,
    row({
      vzp_code: "5020999",
      name: "TANDEM MOBI",
      category: "insulin_pump",
      reimbursement_group: "05.03.03.03",
      reimbursement_czk: 88625.6,
      effective_date: "2026-12-01",
    }),
  ];

  const diff1 = diffVzpCatalogues(prev1150, curr1151, WATCHED_ECOSYSTEM_CATEGORIES);
  const rows1 = buildVzpChangelogRows(diff1, { previousVersion: 1150, currentVersion: 1151 });
  assert.equal(rows1.length, 3);
  assert.deepEqual(
    rows1.map((r) => `${r.change_type}:${r.vzp_code}:${r.changed_field}`),
    ["added:5000004:record", "removed:5000001:record", "changed:5000002:reimbursement_czk"]
  );

  // Re-running the same version pair produces zero duplicates (strict idempotency).
  const mergedSameTwice = mergeVzpChangelogRows(rows1, rows1, {
    previousVersion: 1150,
    currentVersion: 1151,
  });
  assert.deepEqual(mergedSameTwice, rows1);

  // Appending a newer month preserves 1150->1151 and places 1151->1152 first.
  const diff2 = diffVzpCatalogues(curr1151, curr1152, WATCHED_ECOSYSTEM_CATEGORIES);
  const rows2 = buildVzpChangelogRows(diff2, { previousVersion: 1151, currentVersion: 1152 });
  const mergedTwoMonths = mergeVzpChangelogRows(mergedSameTwice, rows2, {
    previousVersion: 1151,
    currentVersion: 1152,
  });
  assert.equal(mergedTwoMonths.length, 4);
  assert.equal(mergedTwoMonths[0]!.current_version, 1152);
  assert.equal(mergedTwoMonths[0]!.vzp_code, "5020999");

  // CSV serialization -> parse roundtrip is lossless.
  const csvText = toCsv([...VZP_CHANGELOG_HEADERS], mergedTwoMonths);
  const parsed = parseVzpChangelogCsv(csvText);
  assert.deepEqual(parsed, mergedTwoMonths);
});

test("findUnmappedWatchedManufacturers flags unknown VYR codes in watched T1D categories while ignoring mapped and 999 (#158)", () => {
  const sample: VzpDeviceRow[] = [
    row({ vzp_code: "5000001", name: "DEXCOM G7", manufacturer: "DXM", category: "cgm_sensor" }),
    row({ vzp_code: "5000002", name: "WELLION", manufacturer: "999", category: "insulin_pump" }),
    row({ vzp_code: "5000003", name: "NEW CGM X", manufacturer: "Z99", category: "cgm_sensor" }),
    row({ vzp_code: "5000004", name: "STRIPS Y", manufacturer: "Z88", category: "test_strips" }),
  ];
  const unmapped = findUnmappedWatchedManufacturers(sample);
  assert.equal(unmapped.length, 1);
  assert.equal(unmapped[0]!.vyr_code, "Z99");
  assert.equal(unmapped[0]!.sample_vzp_code, "5000003");
});

test("WATCHED_DIABETES_CATEGORIES captures strips, meters, pens/needles and backfills clinician fields", () => {
  const prev: VzpDeviceRow[] = [
    row({
      vzp_code: "5008963",
      name: "PROUZKY GLUCODR",
      category: "test_strips",
      pack_size: 50,
      unit: "ks",
      prescription_limit: "DIA, INT, PRL",
      quantity_limit: 2500,
      period_months: 12,
    }),
    row({
      vzp_code: "5007311",
      name: "JEHLY INSUPEN",
      category: "pens_needles_lancets",
      manufacturer: "ART",
      pack_size: 100,
      unit: "ks",
      quantity_limit: 500,
      period_months: 12,
    }),
  ];
  const curr: VzpDeviceRow[] = [
    row({
      vzp_code: "5007311",
      name: "JEHLY INSUPEN",
      category: "pens_needles_lancets",
      manufacturer: "930",
      pack_size: 100,
      unit: "ks",
      quantity_limit: 500,
      period_months: 12,
      supplement: "G 30X8, 100KS",
    }),
  ];
  const diff = diffVzpCatalogues(prev, curr, WATCHED_DIABETES_CATEGORIES);
  assert.equal(diff.counts.removed, 1);
  assert.equal(diff.counts.changed, 1);
  const built = buildVzpChangelogRows(diff, { previousVersion: 1151, currentVersion: 1152 });
  assert.equal(built[0]!.pack_size, 50);
  assert.equal(built[0]!.prescription_limit, "DIA, INT, PRL");
  assert.equal(built[1]!.supplement, "G 30X8, 100KS");
  assert.equal(built[1]!.quantity_limit, 500);

  const legacy = parseVzpChangelogCsv(
    "previous_version,current_version,effective_date,change_type,vzp_code,category,reimbursement_group,name,manufacturer_name,changed_field,before_value,after_value,reimbursement_czk,max_copay_czk\n" +
      "1150,1151,2026-11-01,added,5007311,pens_needles_lancets,05.03.05.02,JEHLY INSUPEN,Test,record,,,190.4,0\n"
  );
  const backfilled = backfillChangelogPrescribingMeta(legacy, curr);
  assert.equal(backfilled[0]!.pack_size, 100);
  assert.equal(backfilled[0]!.supplement, "G 30X8, 100KS");
  assert.equal(backfilled[0]!.period_months, 12);
});

test("renderVzpAtomFeed links tabbed categories to pomucky.html and non-tabbed categories to the monthly diff report", async () => {
  const pomuckyHtml = await readFile(path.join(process.cwd(), "docs", "pomucky.html"), "utf8");
  const tabs = [...pomuckyHtml.matchAll(/data-vzp-category="([^"]+)"/g)].map((m) => m[1]!);
  assert.deepEqual(tabs, ["cgm_sensor", "cgm_transmitter_receiver", "insulin_pump"]);

  const diff = diffVzpCatalogues(
    [],
    [
      row({ vzp_code: "5020261", name: "INSTINCT SENSOR", category: "cgm_sensor" }),
      row({ vzp_code: "5020093", name: "MYORBIT SOFT", category: "pump_consumables" }),
      row({ vzp_code: "5020300", name: "NEW STRIPS", category: "test_strips" }),
    ],
    WATCHED_DIABETES_CATEGORIES
  );
  const siteUrl = "https://data.sjednickou.cz/docs/pomucky.html#senzory-vzp";
  const reportUrl = "https://github.com/SheVyY/t1d-cz-data/blob/main/reports/vzp-monthly-diff.md";
  const xml = renderVzpAtomFeed(diff, {
    generatedAt: "2026-12-01T06:05:59.000Z",
    previousVersion: 1151,
    currentVersion: 1152,
    siteUrl,
    reportUrl,
  });
  const entryHref = (code: string) => {
    const m = xml.match(new RegExp(`:added:${code}</id>[\\s\\S]*?<link href="([^"]+)"`, "m"));
    return m?.[1];
  };
  assert.equal(entryHref("5020261"), siteUrl);
  assert.equal(entryHref("5020093"), reportUrl);
  assert.equal(entryHref("5020300"), reportUrl);
});
