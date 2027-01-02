import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import zlib from "node:zlib";
import { aggregateUzisClinics } from "../../src/clinics.ts";
import {
  ageGroupLabel,
  aggregateUzisDevices,
  aggregateUzisInsulins,
  streamCsvRows,
} from "../../src/uzis-stream.ts";
import {
  buildHistoricalVzpLookup,
  extractPreviousVzpXlsxUrl,
  type VzpDeviceRow,
} from "../../src/vzp.ts";

function makeVzpRow(
  overrides: Partial<VzpDeviceRow> & Pick<VzpDeviceRow, "vzp_code" | "name">
): VzpDeviceRow {
  return {
    group_code: "05",
    reimbursement_group: "05.02.04.01",
    supplement: "",
    manufacturer: "TEST",
    manufacturer_name: "Test Brand",
    distributor: "Test s.r.o.",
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

test("aggregateUzisDevices deduplicates repeated UZIS annual rows instead of summing and marks provisional years", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "t1d-cz-test-"));
  try {
    const csv = [
      "rok,ctvrtleti,kod,typ,vek,doklad,diagnoza,rok_kod_vek,rok_typ_vek,rok_ctvrtleti_kod_vek,rok_ctvrtleti_typ_vek,rok_kod_doklad_diagnoza,rok_typ_doklad_diagnoza,rok_ctvrtleti_kod_doklad_diagnoza,rok_ctvrtleti_typ_doklad_diagnoza",
      // Same annual value (420) repeats across Q1 and Q2 for (2025, 5012345, vek=66010019): must stay 420, never 840!
      "2025,1,5012345,CGM senzor,66010019,13,E10,420,900,380,820,150,300,120,250",
      "2025,1,5012345,CGM senzor,66010019,13,E109,420,900,380,820,120,260,110,220",
      "2025,2,5012345,CGM senzor,66010019,13,E10,420,900,390,840,150,300,130,260",
      // E11 row must NOT leak into e10ByCode
      "2025,1,5012345,CGM senzor,66050059,13,E11,200,900,180,820,200,400,180,350",
      // Complete 4-quarter previous year must have provisional: false
      "2024,4,5012345,CGM senzor,66010019,13,E10,380,850,360,800,140,280,110,220",
    ].join("\n");
    const gzPath = path.join(dir, "devices.csv.gz");
    await writeFile(gzPath, zlib.gzipSync(csv));

    const vzp = new Map<string, VzpDeviceRow>([
      [
        "5012345",
        makeVzpRow({
          vzp_code: "5012345",
          reimbursement_group: "05.01",
          name: "Dexcom G7 senzor",
          manufacturer: "DXM",
          manufacturer_name: "Dexcom",
          distributor: "A.IMPORT.CZ",
          annual_uhs_limit_czk: 53144,
        }),
      ],
    ]);

    const res = await aggregateUzisDevices(gzPath, vzp);
    assert.equal(res.rowsScanned, 5);
    assert.equal(res.maxQuarterByYear[2025], 2);
    assert.equal(res.maxQuarterByYear[2024], 4);

    const row2025E10 = res.e10ByCode.find((r) => r.year === 2025);
    assert.ok(row2025E10);
    assert.equal(row2025E10.unique_patients_year, 150, "must NOT sum repeated annual column");
    assert.equal(row2025E10.provisional, true);
    assert.equal(
      res.e10ByCode.some((r) => r.icd10 === "E11"),
      false
    );

    const row2024E10 = res.e10ByCode.find((r) => r.year === 2024);
    assert.ok(row2024E10);
    assert.equal(row2024E10.provisional, false);

    const ageRow = res.allByCodeAge.find((r) => r.year === 2025 && r.age_group_code === 66010019);
    assert.ok(ageRow);
    assert.equal(ageRow.unique_patients_year, 420);
    assert.equal(ageRow.age_group, "10-19");

    // Quarterly deduplication (#167): Q1 repeated across E10/E109 must stay 380 (never 760), Q2 = 390.
    const q1 = res.quarterlyByCodeAge.find(
      (r) => r.period === "2025-Q1" && r.vzp_code === "5012345" && r.age_group_code === 66010019
    );
    const q2 = res.quarterlyByCodeAge.find(
      (r) => r.period === "2025-Q2" && r.vzp_code === "5012345" && r.age_group_code === 66010019
    );
    assert.ok(q1 && q2, "quarterly rows for 2025-Q1 and 2025-Q2 must exist");
    assert.equal(
      q1.unique_patients_quarter,
      380,
      "must deduplicate repeated Q1 rows instead of summing"
    );
    assert.equal(q2.unique_patients_quarter, 390);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("aggregateUzisInsulins keeps A10A & H04AA01 and drops non-T1D ATC drugs", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "t1d-cz-ins-"));
  try {
    const csv = [
      "rok,ctvrtleti,kod,nazev,ATC,vek,doklad,diagnoza,rok_kod_vek,rok_nazev_vek,rok_ATC_vek,rok_ctvrtleti_kod_vek,rok_ctvrtleti_nazev_vek,rok_ctvrtleti_ATC_vek,rok_kod_doklad_diagnoza,rok_nazev_doklad_diagnoza,rok_ATC_doklad_diagnoza,rok_ctvrtleti_kod_doklad_diagnoza,rok_ctvrtleti_nazev_doklad_diagnoza,rok_ctvrtleti_ATC_doklad_diagnoza",
      "2025,4,0123456,FIASP,A10AB05,2,10,E10,100,250,900,90,230,850,80,210,750,70,190,700",
      "2025,4,0999999,METFORMIN,A10BA02,6,10,E11,5000,9000,90000,4000,8000,80000,5000,9000,90000,4000,8000,80000",
    ].join("\n");
    const gzPath = path.join(dir, "insulins.csv.gz");
    await writeFile(gzPath, zlib.gzipSync(csv));

    const res = await aggregateUzisInsulins(gzPath);
    assert.equal(res.insulinRowsMatched, 1);
    assert.equal(res.e10ByName.length, 1);
    assert.equal(res.e10ByName[0]!.medicine_name, "FIASP");
    assert.equal(res.e10ByName[0]!.insulin_group, "fast_bolus");
    assert.equal(res.allByAtcAge[0]!.unique_patients_atc_year, 900);
    assert.equal(res.byProductAge.length, 1);
    assert.equal(res.byProductAge[0]!.product_class, "ultrarapid_bolus");
    assert.equal(res.byProductAge[0]!.unique_patients_name_year, 250);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("multi-file UZIS merge + historical VZP lookup resolves retired codes with active_in_current_vzp=false", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "t1d-cz-multi-"));
  try {
    const csv2024 = [
      "rok,ctvrtleti,kod,typ,vek,doklad,diagnoza,rok_kod_vek,rok_typ_vek,rok_ctvrtleti_kod_vek,rok_ctvrtleti_typ_vek,rok_kod_doklad_diagnoza,rok_typ_doklad_diagnoza,rok_ctvrtleti_kod_doklad_diagnoza,rok_ctvrtleti_typ_doklad_diagnoza",
      "2024,4,5008911,05,66010019,13,E10,1200,4000,1100,3800,320,900,290,820",
      "2024,4,5012345,05,66010019,13,E10,600,4000,550,3800,140,900,120,820",
    ].join("\n");
    const csv2025 = [
      "rok,ctvrtleti,kod,typ,vek,doklad,diagnoza,rok_kod_vek,rok_typ_vek,rok_ctvrtleti_kod_vek,rok_ctvrtleti_typ_vek,rok_kod_doklad_diagnoza,rok_typ_doklad_diagnoza,rok_ctvrtleti_kod_doklad_diagnoza,rok_ctvrtleti_typ_doklad_diagnoza",
      // Overlapping 2024 row must deduplicate via MAX, never sum
      "2024,4,5008911,05,66010019,13,E10,1200,4000,1100,3800,320,900,290,820",
      "2025,4,5012345,05,66010019,13,E10,950,4200,900,4000,220,950,200,900",
    ].join("\n");
    const p2024 = path.join(dir, "nr82-2024.csv.gz");
    const p2025 = path.join(dir, "nr82-2025.csv.gz");
    await writeFile(p2024, zlib.gzipSync(csv2024));
    await writeFile(p2025, zlib.gzipSync(csv2025));

    const currentVzp: VzpDeviceRow[] = [
      makeVzpRow({
        vzp_code: "5012345",
        name: "DEXCOM G7 SENZOR",
        manufacturer: "DXM",
        manufacturer_name: "Dexcom",
        distributor: "A.IMPORT.CZ",
      }),
    ];
    const hist2024: VzpDeviceRow[] = [
      makeVzpRow({
        vzp_code: "5008911",
        name: "FREESTYLE LIBRE 2 SENZOR",
        manufacturer: "ADC",
        manufacturer_name: "Abbott",
        distributor: "Abbott",
        max_price_czk: 1450,
        reimbursement_czk: 1450,
        unit_reimbursement_czk: 1450,
      }),
      // Duplicate of active code in history must NOT overwrite current entry
      makeVzpRow({
        vzp_code: "5012345",
        name: "OLD DEXCOM NAME",
        manufacturer: "DXM",
        manufacturer_name: "Dexcom",
        distributor: "A.IMPORT.CZ",
        max_price_czk: 1400,
        reimbursement_czk: 1400,
        unit_reimbursement_czk: 1400,
      }),
    ];

    const { lookup, historicalFallbackCount } = buildHistoricalVzpLookup(currentVzp, [hist2024]);
    assert.equal(historicalFallbackCount, 1);
    assert.equal(lookup.get("5012345")?.name, "DEXCOM G7 SENZOR");
    assert.equal(lookup.get("5012345")?.active_in_current_vzp, true);
    assert.equal(lookup.get("5008911")?.name, "FREESTYLE LIBRE 2 SENZOR");
    assert.equal(lookup.get("5008911")?.active_in_current_vzp, false);

    const res = await aggregateUzisDevices([p2024, p2025], lookup);
    assert.equal(res.rowsScanned, 4);
    assert.deepEqual(res.maxQuarterByYear, { 2024: 4, 2025: 4 });

    const libre2024 = res.allByCodeAge.find((r) => r.year === 2024 && r.vzp_code === "5008911");
    assert.ok(libre2024);
    assert.equal(libre2024.vzp_name, "FREESTYLE LIBRE 2 SENZOR");
    assert.equal(libre2024.category, "cgm_sensor");
    assert.equal(libre2024.active_in_current_vzp, false);
    assert.equal(libre2024.unique_patients_year, 1200, "overlapping archive row must not sum");

    const dexcom2025 = res.allByCodeAge.find((r) => r.year === 2025 && r.vzp_code === "5012345");
    assert.ok(dexcom2025);
    assert.equal(dexcom2025.active_in_current_vzp, true);
    assert.equal(dexcom2025.unique_patients_year, 950);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("extractPreviousVzpXlsxUrl selects highest version strictly below current", () => {
  const html = `
    <a href="https://media.vzpstatic.cz/media/Default/dokumenty/ciselniky/zp/pzt1151p.xlsx">1151</a>
    <a href="https://media.vzpstatic.cz/media/Default/dokumenty/ciselniky/zp/pzt1150p.xlsx">1150</a>
    <a href="https://media.vzpstatic.cz/media/Default/dokumenty/ciselniky/zp/pzt1149p.xlsx">1149</a>
  `;
  assert.equal(
    extractPreviousVzpXlsxUrl(html, 1151),
    "https://media.vzpstatic.cz/media/Default/dokumenty/ciselniky/zp/pzt1150p.xlsx"
  );
  assert.equal(
    extractPreviousVzpXlsxUrl(html, 1150),
    "https://media.vzpstatic.cz/media/Default/dokumenty/ciselniky/zp/pzt1149p.xlsx"
  );
  assert.equal(extractPreviousVzpXlsxUrl(html, 1149), null);
});

test("aggregateUzisClinics handles CRLF, quoted specialties, duplicate site IDs, GP exclusion, and fails on missing headers or blank facilityType (#140)", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "t1d-clinics-e2e-"));
  try {
    const header =
      '"ZZ_misto_poskytovani_ID","ZZ_nazev","ZZ_druh_nazev","ZZ_kraj_kod","ZZ_kraj_nazev","ZZ_okres_kod","ZZ_obec","ZZ_ulice","ZZ_cislo_domovni_orientacni","ZZ_PSC","ZZ_GPS","ZZ_obor_pece","poskytovatel_osoba_typ","poskytovatel_telefon","poskytovatel_web"';
    const csvCrlf = [
      header,
      // Valid adult+paediatric clinic (quoted multi-token specialty)
      '101,"Diabetologie Praha s.r.o.","Samostatná ordinace lékaře specialisty","CZ010","Hlavní město Praha","CZ0100","Praha","Karlova","12/4","11000","POINT(50.0865 14.4165)","endokrinologie a diabetologie, dětská endokrinologie a diabetologie","právnická osoba","+420222111000","https://example.cz"',
      // Exact duplicate site ID -> must be deduplicated
      '101,"Diabetologie Praha s.r.o.","Samostatná ordinace lékaře specialisty","CZ010","Hlavní město Praha","CZ0100","Praha","Karlova","12/4","11000","POINT(50.0865 14.4165)","endokrinologie a diabetologie, dětská endokrinologie a diabetologie","právnická osoba","+420222111000","https://example.cz"',
      // General practitioner -> must be excluded by ALLOWED_FACILITY_TYPES
      '102,"Ordinace praktického lékaře","Samostatná ordinace praktického lékaře","CZ010","Hlavní město Praha","CZ0100","Praha","Nová","1","11000","","endokrinologie a diabetologie","právnická osoba","",""',
      // Natural-person diabetology clinic -> included in totals, excluded from published sites list
      '103,"Diabetologie Brno","Samostatná ordinace lékaře specialisty","CZ064","Jihomoravský kraj","CZ0642","Brno","Jihlavská","20","62500","","endokrinologie a diabetologie","fyzická osoba","",""',
    ].join("\r\n");
    const validPath = path.join(dir, "nrpzs-valid.csv");
    await writeFile(validPath, csvCrlf);

    const res = await aggregateUzisClinics(validPath);
    assert.equal(res.totalSites, 2);
    assert.equal(res.adultSites, 2);
    assert.equal(res.paediatricSites, 1);
    assert.equal(res.bothSites, 1);
    assert.equal(res.sites.length, 1);
    assert.equal(res.sites[0]!.site_id, "101");
    // The practice without a row in the list still counts in its municipality, without a name.
    const sum = (key: "total_sites" | "listed_sites" | "unlisted_sites") =>
      res.byMunicipality.reduce((n, row) => n + row[key], 0);
    assert.deepEqual([sum("total_sites"), sum("listed_sites"), sum("unlisted_sites")], [2, 1, 1]);
    assert.ok(res.byMunicipality.every((row) => !("name" in row)));

    // Blank ZZ_druh_nazev on an included diabetology site must fail loudly
    const blankTypePath = path.join(dir, "nrpzs-blank-type.csv");
    await writeFile(
      blankTypePath,
      [
        header,
        '201,"Diabetologie bez druhu","","CZ010","Hlavní město Praha","CZ0100","Praha","Karlova","1","11000","","endokrinologie a diabetologie","právnická osoba","",""',
      ].join("\n")
    );
    await assert.rejects(() => aggregateUzisClinics(blankTypePath), /prázdný druh zařízení/i);

    // Missing ZZ_druh_nazev column must fail requiredHeaders check
    const noDruhPath = path.join(dir, "nrpzs-no-druh.csv");
    await writeFile(
      noDruhPath,
      '"ZZ_misto_poskytovani_ID","ZZ_nazev","ZZ_kraj_kod","ZZ_kraj_nazev","ZZ_okres_kod","ZZ_obor_pece"\n1,"A","CZ010","Praha","CZ0100","endokrinologie a diabetologie"\n'
    );
    await assert.rejects(() => aggregateUzisClinics(noDruhPath), /zz_druh_nazev/i);

    // Missing ZZ_okres_kod column must fail requiredHeaders check
    const noOkresPath = path.join(dir, "nrpzs-no-okres.csv");
    await writeFile(
      noOkresPath,
      '"ZZ_misto_poskytovani_ID","ZZ_nazev","ZZ_druh_nazev","ZZ_kraj_kod","ZZ_kraj_nazev","ZZ_obor_pece"\n1,"A","Nemocnice","CZ010","Praha","endokrinologie a diabetologie"\n'
    );
    await assert.rejects(() => aggregateUzisClinics(noOkresPath), /zz_okres_kod/i);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("streamCsvRows rejects column-count mismatches (short/wide/multiline rows) and truncated gzip streams (#140)", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "t1d-stream-guard-"));
  try {
    const shortRowPath = path.join(dir, "short.csv");
    await writeFile(shortRowPath, "a,b,c\n1,2,3\n7,8\n");
    await assert.rejects(
      () => streamCsvRows(shortRowPath, () => {}),
      /má 2 sloupců místo očekávaných 3/i
    );

    const wideRowPath = path.join(dir, "wide.csv");
    await writeFile(wideRowPath, "a,b,c\n1,2,3,4\n");
    await assert.rejects(
      () => streamCsvRows(wideRowPath, () => {}),
      /má 4 sloupců místo očekávaných 3/i
    );

    const multilinePath = path.join(dir, "multiline.csv");
    await writeFile(multilinePath, 'a,b,c\n1,"x\ny",3\n');
    await assert.rejects(
      () => streamCsvRows(multilinePath, () => {}),
      /Neuzavřené uvozovky|místo očekávaných 3/i
    );

    const fullGz = zlib.gzipSync("a,b,c\n" + "1,2,3\n".repeat(200));
    const truncatedGzPath = path.join(dir, "truncated.csv.gz");
    await writeFile(truncatedGzPath, fullGz.subarray(0, Math.floor(fullGz.length / 2)));
    await assert.rejects(() => streamCsvRows(truncatedGzPath, () => {}));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("streamCsvRows passes a stage error through pipeline: missing file, size limit, both with and without gzip", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "t1d-stream-pipeline-"));
  try {
    await assert.rejects(() => streamCsvRows(path.join(dir, "none.csv"), () => {}), /ENOENT/);
    await assert.rejects(() => streamCsvRows(path.join(dir, "none.csv.gz"), () => {}), /ENOENT/);

    const body = "a,b,c\n" + "1,2,3\n".repeat(200);
    const plainPath = path.join(dir, "big.csv");
    const gzPath = path.join(dir, "big.csv.gz");
    await writeFile(plainPath, body);
    await writeFile(gzPath, zlib.gzipSync(body));
    for (const file of [plainPath, gzPath]) {
      await assert.rejects(
        () => streamCsvRows(file, () => {}, { maxDecompressedBytes: 100 }),
        /bezpečnostní limit/
      );
      const rows: string[][] = [];
      await streamCsvRows(file, (row) => rows.push(row));
      assert.equal(rows.length, 200);
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("active_in_current_vzp is false for a code found only in an archived edition", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "t1d-cz-test-"));
  try {
    const header =
      "rok,ctvrtleti,kod,typ,vek,doklad,diagnoza,rok_kod_vek,rok_typ_vek,rok_ctvrtleti_kod_vek,rok_ctvrtleti_typ_vek,rok_kod_doklad_diagnoza,rok_typ_doklad_diagnoza,rok_ctvrtleti_kod_doklad_diagnoza,rok_ctvrtleti_typ_doklad_diagnoza";
    const csv = [
      header,
      "2025,4,4100001,07,66010019,13,E10,10,0,0,0,10,0,10,0",
      "2025,4,4100002,07,66010019,13,E10,10,0,0,0,10,0,10,0",
      "2025,4,5012345,05,66010019,13,E10,10,0,0,0,10,0,10,0",
    ].join("\n");
    const file = path.join(dir, "d.csv.gz");
    await writeFile(file, zlib.gzipSync(csv));
    const entry = (name: string) => ({ name, manufacturer: "", group_code: "07" });
    const names = new Map([
      ["4100001", entry("Current item")],
      ["4100002", entry("Archived item")],
    ]);
    const vzp = new Map([
      [
        "5012345",
        {
          ...makeVzpRow({ vzp_code: "5012345", name: "Group 05 item" }),
          active_in_current_vzp: false,
        },
      ],
    ]);
    const res = await aggregateUzisDevices(file, vzp, names, new Set(["4100001"]));
    const flag = (code: string) =>
      res.e10ByCode.find((r) => r.vzp_code === code)?.active_in_current_vzp;
    assert.equal(flag("4100001"), true);
    assert.equal(flag("4100002"), false);
    assert.equal(flag("5012345"), false);
    assert.equal(res.e10ByCode.find((r) => r.vzp_code === "4100002")?.vzp_name, "Archived item");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("age group labels read the unknown-age codes the UZIS files use, not 99", () => {
  assert.equal(ageGroupLabel(66010019), "10-19");
  assert.equal(ageGroupLabel(66090999), "90+");
  assert.equal(ageGroupLabel(70001000), "neuvedeno");
  assert.equal(ageGroupLabel(70002000), "neuvedeno");
  assert.equal(ageGroupLabel(99), "skupina_99");
});
