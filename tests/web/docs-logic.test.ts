import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import {
  calculateAnnualCgmBudget,
  compareNullableNum,
  DEFAULT_DISTRICT_SORT,
  defaultDistrictSortDir,
  formatClinicsSummary,
  parseDistrictSort,
  serializeDistrictSort,
  enrichDistrictRows,
  filterAndSortDistrictRows,
  filterAndSortVzpRows,
  fmtCzk,
  formatCgmDeviceOption,
  formatDaysCount,
  formatExactDistrictPct,
  formatVzpChangelogEntry,
  withEditionDates,
  formatVzpLimitOrTerm,
  formatVzpTableDisplay,
  getCompatibleTransmittersForSensor,
  inferSensorWearDays,
  isSafeOfficialUrl,
  normQuery,
  serializeSafeCsv,
  translateProvenanceField,
  translateRegionName,
  UHS_ANNUAL_LIMITS_2026,
  type ClinicDistrictRow,
  type DistrictCommutingRow,
  type DistrictRateRow,
  type DistrictRow,
  type VzpChangelogRow,
  type VzpDeviceRow,
} from "../../docs/explorer-logic.mjs";
import { annualUhsLimitCzk } from "../../src/vzp.ts";

const ROOT = path.resolve(import.meta.dirname, "..", "..");

test("isSafeOfficialUrl allows only official Czech public HTTPS hosts without ports or credentials", () => {
  assert.equal(isSafeOfficialUrl("https://datanzis.uzis.gov.cz/data/NR-18-NDR/test.csv.gz"), true);
  assert.equal(isSafeOfficialUrl("https://www.vzp.cz/poskytovatele/ciselniky/"), true);
  assert.equal(isSafeOfficialUrl("https://media.vzpstatic.cz/pzt1151p.xlsx"), true);
  assert.equal(isSafeOfficialUrl("http://datanzis.uzis.gov.cz/data/test.csv"), false);
  assert.equal(isSafeOfficialUrl("https://datanzis.uzis.gov.cz:8443/data/test.csv"), false);
  assert.equal(isSafeOfficialUrl("https://user:pass@datanzis.uzis.gov.cz/data/test.csv"), false);
  assert.equal(isSafeOfficialUrl("javascript:alert(1)"), false);
  assert.equal(isSafeOfficialUrl("https://evil.example/vzp.xlsx"), false);
  assert.equal(isSafeOfficialUrl("not-a-url"), false);
});

test("normQuery, fmtCzk, and formatVzpLimitOrTerm handle Czech diacritics and nulls", () => {
  assert.equal(normQuery("  Ústecký kraj · 14denní "), "ustecky kraj · 14denni");
  assert.equal(fmtCzk(null), "-");
  assert.match(fmtCzk(53144), /53\s144\sKč/);
  assert.equal(
    formatVzpLimitOrTerm({ annual_uhs_limit_czk: 53144 }),
    "53\u00a0144\u00a0Kč\u00a0/\u00a0rok"
  );
  // Lines may break only after a "·" and before the years 2–4 amount; every other space is non-breaking.
  assert.equal(
    formatVzpLimitOrTerm({ period_months: 48, approval_flag: "Z" }),
    "1×\u00a0/\u00a048\u00a0měs.\u00a0· schválení\u00a0RL"
  );
  assert.equal(
    formatVzpLimitOrTerm({ period_months: 48, reimbursement_tier2_czk: 73043.04 }),
    "1×\u00a0/\u00a048\u00a0měs.\u00a0· 2.–4.\u00a0rok 73\u00a0043,04\u00a0Kč/rok"
  );
  // Null/suppressed values must sort last in BOTH ascending and descending order (NULLS LAST).
  assert.ok(compareNullableNum(null, 78, "asc") > 0);
  assert.ok(compareNullableNum(null, 78, "desc") > 0);
  assert.ok(compareNullableNum(78, null, "desc") < 0);
  assert.equal(compareNullableNum(null, null, "desc"), 0);
});

test("filterAndSortVzpRows and filterAndSortDistrictRows work cleanly on real published JSON", async () => {
  const vzp = JSON.parse(
    await readFile(path.join(ROOT, "data", "processed", "vzp-diabetes-devices.json"), "utf8")
  ) as { rows: VzpDeviceRow[] };
  const res = filterAndSortVzpRows(vzp.rows, {
    category: "cgm_sensor",
    query: "dexcom",
    zeroOnly: true,
    sort: { key: "reimbursement_czk", dir: "desc" },
  });
  assert.ok(res.inCategoryCount >= 20, "expected >= 20 active CGM sensors");
  assert.ok(res.rows.length >= 2, "expected Dexcom G7 and ONE+ matches");
  assert.ok(
    (res.rows[0]?.reimbursement_czk ?? 0) >=
      (res.rows[res.rows.length - 1]?.reimbursement_czk ?? 0),
    "descending reimbursement sort failed"
  );

  const dist = JSON.parse(
    await readFile(path.join(ROOT, "data", "processed", "t1d-ndr-by-district.json"), "utf8")
  ) as { rows: DistrictRow[] };
  const dRes = filterAndSortDistrictRows(dist.rows, {
    cohort: "youth_0_19_insulin_only",
    query: "ustecky",
    sort: { key: "pct_pump", dir: "desc" },
  });
  assert.ok(dRes.cohortCount >= 77, "expected >= 77 district rows");
  assert.ok(dRes.rows.length >= 5, "expected Ústecký kraj districts via diacritics-free search");
});

test("calculateAnnualCgmBudget accurately models Czech 2026 shared UHS caps on real VZP devices", async () => {
  const vzp = JSON.parse(
    await readFile(path.join(ROOT, "data", "processed", "vzp-diabetes-devices.json"), "utf8")
  ) as { rows: VzpDeviceRow[] };
  const byCode = new Map(vzp.rows.map((r) => [r.vzp_code, r]));

  // 1. FreeStyle Libre 2 Plus (5018758, 05.02.04.02, 15 days, 1 808 CZK, cap 36 433.84 CZK):
  //    20 reimbursed packs (300 days), 5 self-pay packs (65 uncovered days) -> 9 040 CZK/yr.
  const libre2Plus = byCode.get("5018758");
  assert.ok(libre2Plus, "5018758 missing from VZP catalogue");
  assert.equal(inferSensorWearDays(libre2Plus), 15);
  const libreRes = calculateAnnualCgmBudget({ sensor: libre2Plus, wearDays: 15 });
  assert.equal(libreRes.annualLimitCzk, 36433.84);
  assert.equal(libreRes.neededPacksFor365, 25);
  assert.equal(libreRes.reimbursedPacks, 20);
  assert.equal(libreRes.coveredDays, 300);
  assert.equal(libreRes.uncoveredPacks, 5);
  assert.equal(libreRes.coversFullYear, false);
  assert.equal(libreRes.outOfLimitSelfPayCzk, 9040);

  // 2. Dexcom G7 (5016549, 05.02.05.01, 10 days, 1 476.21 CZK, cap 53 144 CZK):
  //    Without receiver -> 36 packs (360 days). With receiver 5016577 (4 869.56 CZK) -> 32 packs (320 days).
  const g7 = byCode.get("5016549");
  const g7Rx = byCode.get("5016577");
  assert.ok(g7 && g7Rx);
  assert.equal(inferSensorWearDays(g7), 10);
  const g7Alone = calculateAnnualCgmBudget({ sensor: g7, wearDays: 10 });
  assert.equal(g7Alone.reimbursedPacks, 36);
  assert.equal(g7Alone.coveredDays, 360);
  const g7WithRx = calculateAnnualCgmBudget({
    sensor: g7,
    transmitter: g7Rx,
    transmitterCountPerYear: 1,
    wearDays: 10,
  });
  assert.equal(g7WithRx.reimbursedPacks, 32);
  assert.equal(g7WithRx.coveredDays, 320);

  // 3. Lower 05.02.05.01 indication tier (rows 11-14: 38 959.84 CZK) covers fewer packs.
  const g7Lower = calculateAnnualCgmBudget({
    sensor: g7,
    indicationTier: "lower_11_14",
    wearDays: 10,
  });
  assert.equal(g7Lower.annualLimitCzk, 38959.84);

  // 4. Regression for sensor wear-day fallbacks & cross-UHS rejection (#audit):
  // Fail loudly if any expected VZP device disappears instead of silently skipping assertions.
  const requireDevice = (code: string): VzpDeviceRow => {
    const found = byCode.get(code);
    assert.ok(found, `expected VZP code ${code} in vzp-diabetes-devices.json`);
    return found;
  };
  // CT-202 left the catalogue in January 2027 (v1153), so its wear-day rule is checked on a fixed row.
  assert.equal(
    inferSensorWearDays({
      ...libre2Plus,
      vzp_code: "5014448",
      name: "SENZOR CT-202",
      supplement: null,
    }),
    10
  );
  assert.equal(inferSensorWearDays(requireDevice("5017592")), 15);
  const instinct = requireDevice("5020261");
  assert.equal(inferSensorWearDays(instinct), 15);
  const fmtInstinct = formatCgmDeviceOption(instinct, "cs");
  assert.equal(fmtInstinct.title, "Instinct Sensor (Abbott / pro MiniMed 780G)");
  assert.match(fmtInstinct.meta, /15 dní/);
  const hippo = requireDevice("5018755");
  assert.equal(formatCgmDeviceOption(hippo, "cs").title, "Hippo CGMS H1");
  const g4Pump = requireDevice("5014171");
  const g4Standalone = requireDevice("5014173");
  assert.notEqual(
    formatCgmDeviceOption(g4Pump, "cs").title,
    formatCgmDeviceOption(g4Standalone, "cs").title
  );
  // Hardware compatibility matrix: Dexcom G7 never offers G6 transmitter; Simplera offers none;
  // Medtrum/G6/Guardian start with their matching transmitter, Glunovo's may outlast the year.
  const allTx = vzp.rows.filter((r) => r.category === "cgm_transmitter_receiver");
  const g7Compat = getCompatibleTransmittersForSensor(g7, allTx);
  assert.deepEqual(
    g7Compat.items.map((t) => t.vzp_code),
    ["5016577"]
  );
  assert.equal(g7Compat.required, false);
  const g6 = requireDevice("5006657");
  const g6Compat = getCompatibleTransmittersForSensor(g6, allTx);
  assert.equal(g6Compat.required, true);
  assert.equal(g6Compat.defaultCode, "5006667");
  assert.equal(g6Compat.defaultCount, 4);
  const medtrumA8 = requireDevice("5014467");
  const a8Compat = getCompatibleTransmittersForSensor(medtrumA8, allTx);
  assert.equal(a8Compat.required, true);
  assert.equal(a8Compat.defaultCode, "5014466");
  for (const [sensorCode, transmitterCode] of [
    ["5011964", "5011965"],
    ["5015990", "5015991"],
  ] as const) {
    const compat = getCompatibleTransmittersForSensor(requireDevice(sensorCode), allTx);
    assert.deepEqual(
      [compat.items.map((t) => t.vzp_code), compat.required, compat.defaultCode],
      [[transmitterCode], true, transmitterCode]
    );
    assert.deepEqual([compat.defaultCount, compat.mayOutlastYear], [1, true]);
  }
  const simplera = requireDevice("5017248");
  assert.equal(getCompatibleTransmittersForSensor(simplera, allTx).items.length, 0);
  assert.equal(formatDaysCount(1, "cs"), "1 den");
  assert.equal(formatDaysCount(3, "cs"), "3 dny");
  assert.equal(formatDaysCount(5, "cs"), "5 dní");
  assert.equal(formatDaysCount(1, "en"), "1 day");
  assert.throws(
    () =>
      calculateAnnualCgmBudget({
        sensor: libre2Plus, // 05.02.04.02
        transmitter: g7Rx, // 05.02.05.01
        transmitterCountPerYear: 1,
      }),
    /jiné úhradové skupiny/i
  );
  assert.equal(g7Lower.reimbursedPacks, 26);

  // 4. Guardian 4 (5014171, 7 days, 905.73 CZK) + transmitter (5014172, 4 869.56 CZK):
  //    Fits completely inside 53 144 CZK with 0 CZK annual out-of-pocket cost.
  const g4 = byCode.get("5014171");
  const g4Tx = byCode.get("5014172");
  assert.ok(g4 && g4Tx);
  assert.equal(inferSensorWearDays(g4), 7);
  const g4Res = calculateAnnualCgmBudget({
    sensor: g4,
    transmitter: g4Tx,
    transmitterCountPerYear: 1,
    wearDays: 7,
  });
  assert.equal(g4Res.coversFullYear, true);
  assert.equal(g4Res.totalAnnualPatientCostCzk, 0);
});

test("formatVzpChangelogEntry formats real and synthetic VZP changelog rows for docs/index.html (#160)", async () => {
  const changelog = JSON.parse(
    await readFile(path.join(ROOT, "data", "processed", "vzp-reimbursement-changelog.json"), "utf8")
  ) as { rows: VzpChangelogRow[] };
  assert.ok(changelog.rows.length >= 1, "expected at least 1 changelog row");
  // The newest row changes every month, so the wording is checked on an added item.
  const added = changelog.rows.find((r) => r.change_type === "added" && r.reimbursement_group);
  assert.ok(added, "expected an added item");
  const first = formatVzpChangelogEntry(added);
  assert.match(first.versionRange, /^v\d+ → v\d+$/);
  assert.equal(first.changeLabel, "Nově hrazeno");
  assert.match(first.detail, /^ÚHS /);

  const changed = formatVzpChangelogEntry({
    ...changelog.rows[0]!,
    change_type: "changed",
    changed_field: "reimbursement_czk",
    before_value: "1500",
    after_value: "1420",
  });
  assert.equal(changed.changeLabel, "Změna");
  assert.equal(changed.detail, "reimbursement_czk: 1500 → 1420");
});

test("a VZP change shows when its edition took effect, not the item's own older date", () => {
  const row = { current_version: 1152, effective_date: "2024-03-01" } as VzpChangelogRow;
  const editions = [{ version: 1152, effective_date: "2026-12-01" }];
  const [dated] = withEditionDates({ rows: [row], editions });
  assert.equal(formatVzpChangelogEntry(dated!).effectiveDate, "2026-12-01");
  const [unknown] = withEditionDates({ rows: [row], editions: [] });
  assert.equal(formatVzpChangelogEntry(unknown!).effectiveDate, "-", "no guess from the item");
  assert.deepEqual(withEditionDates({}), []);
});

test("enrichDistrictRows joins all 77 LAU-1 districts 1:1, filters by region, and serializeSafeCsv neutralizes formulas", async () => {
  const [distJson, clinicsJson] = await Promise.all([
    readFile(path.join(ROOT, "data", "processed", "t1d-ndr-by-district.json"), "utf8").then(
      (t) => JSON.parse(t) as { rows: DistrictRow[] }
    ),
    readFile(path.join(ROOT, "data", "processed", "t1d-clinics-by-district.json"), "utf8").then(
      (t) => JSON.parse(t) as { rows: ClinicDistrictRow[] }
    ),
  ]);
  const { rows: merged } = enrichDistrictRows(distJson.rows, clinicsJson.rows, [], []);
  const youth = filterAndSortDistrictRows(merged, {
    cohort: "youth_0_19_insulin_only",
    query: "",
    region: "CZ064",
    sort: { key: "clinics_total", dir: "desc" },
  });
  assert.equal(youth.cohortCount, 77);
  assert.equal(youth.rows.length, 7, "Jihomoravský kraj has 7 LAU-1 districts");
  assert.ok(
    youth.rows.every((r) => typeof r.clinics_total === "number" && r.clinics_total >= 0),
    "every district must receive NRPZS clinic counts"
  );
  assert.equal(youth.rows[0]!.district_code, "CZ0642", "Brno-město has the most sites in CZ064");

  const csv = serializeSafeCsv(
    [
      { key: "name", label: "Název" },
      { key: "val", label: "Hodnota" },
    ],
    [
      { name: '=CMD("calc")', val: -12.5 },
      { name: 'Okres "A", ČR', val: null },
    ]
  );
  assert.ok(csv.startsWith("\uFEFFNázev,Hodnota\r\n"));
  assert.ok(
    csv.includes(`"'=CMD(""calc"")",-12.5`),
    "formula must be neutralized, negative number kept"
  );
  assert.ok(csv.includes(`"Okres ""A"", ČR",`), "quotes must be RFC 4180 escaped");
});

test("English explorer helpers translate Czech regions, provenance labels, and VZP device titles cleanly", () => {
  assert.equal(translateRegionName("Hlavní město Praha", "en"), "Prague");
  assert.equal(translateRegionName("Jihomoravský kraj", "en"), "South Moravia");
  assert.equal(translateRegionName("Jihomoravský kraj", "cs"), "Jihomoravský kraj");

  assert.equal(
    translateProvenanceField("Volný přístup (data.gov.cz, zák. 106/1999 Sb.)", "en"),
    "Open access (data.gov.cz, Act 106/1999 Sb.)"
  );
  assert.equal(
    translateProvenanceField("Ústav zdravotnických informací a statistiky ČR (ÚZIS ČR)", "en"),
    "Institute of Health Information and Statistics (ÚZIS ČR)"
  );
  assert.equal(
    translateProvenanceField("Otevřená data SÚKL: uvést zdroj a nezměnit význam dat", "en"),
    "SÚKL open data: credit source and preserve data meaning (opendata.sukl.gov.cz)"
  );

  const pumpEn = formatVzpTableDisplay(
    {
      vzp_code: "5006276",
      category: "insulin_pump",
      name: "PUMPA INZULÍNOVÁ TANDEM T:SLIM X2",
      supplement: "INTEGROVANÝ CGM",
    },
    "en"
  );
  assert.equal(pumpEn.name, "Tandem t:slim X2 Insulin Pump");
  assert.ok(pumpEn.supplement.includes("Control-IQ"));

  // Czech rows lead with the product name and keep the catalog wording underneath.
  const sensorCs = formatVzpTableDisplay(
    { vzp_code: "5017558", category: "cgm_sensor", name: "GS1 CGM SENZOR KIT" },
    "cs"
  );
  assert.equal(sensorCs.name, "Sibionics GS1");
  assert.equal(sensorCs.supplement, "Název ve VZP: GS1 CGM SENZOR KIT");
  const unknownCs = formatVzpTableDisplay(
    { vzp_code: "9999999", name: "NOVÝ SENZOR", supplement: "BALENÍ 2 KS" },
    "cs"
  );
  assert.deepEqual(unknownCs, { name: "NOVÝ SENZOR", supplement: "BALENÍ 2 KS" });

  // Prevents display-layer double rounding (48/88 = 54.545% -> 54.5%, never 54.6%).
  assert.equal(formatExactDistrictPct(48, 88, 54.55, "cs"), "54,5 %");
  assert.equal(formatExactDistrictPct(48, 88, 54.55, "en"), "54.5%");
  assert.equal(formatExactDistrictPct(null, 88, null, "en"), "hidden, not zero");

  // Translates infusion sets & Czech decimal commas in English VZP changelog rows.
  const infEn = formatVzpTableDisplay(
    {
      vzp_code: "5020088",
      category: "pump_consumables",
      name: "Infuzní sety myOrbit Micro 5,5 mm/45 cm",
    },
    "en"
  );
  assert.equal(infEn.name, "Infusion sets myOrbit Micro 5.5 mm/45 cm");
});

test("enrichDistrictRows joins all 4 published district tables and preserves < 5 SDC nulls", async () => {
  const load = async <T>(file: string) =>
    (
      JSON.parse(await readFile(path.join(ROOT, "data", "processed", file), "utf8")) as {
        rows: T[];
      }
    ).rows;
  const [ndr, clinics, commuting, rates] = await Promise.all([
    load<DistrictRow>("t1d-ndr-by-district.json"),
    load<ClinicDistrictRow>("t1d-clinics-by-district.json"),
    load<DistrictCommutingRow>("t1d-device-commuting-by-district.json"),
    load<DistrictRateRow>("t1d-district-rates.json"),
  ]);
  const res = enrichDistrictRows(ndr, clinics, commuting, rates);
  assert.equal(res.rows.length, 154, "expected 77 districts x 2 cohorts");
  assert.equal(res.commutingYear, 2025);
  assert.ok((res.commutingBenchmarks.cgm ?? 0) > 35 && (res.commutingBenchmarks.pump ?? 0) > 45);
  assert.ok((res.czRates.youthPer100k ?? 0) > 150 && (res.czRates.clinicsPer100k ?? 0) > 5);

  const brnoVenkov = res.rows.find(
    (r) => r.district_code === "CZ0643" && r.cohort === "youth_0_19_insulin_only"
  );
  assert.ok(brnoVenkov);
  assert.equal(brnoVenkov.pct_any_sensor, null, "must preserve < 5 SDC null on CZ0643 sensor");
  assert.equal(brnoVenkov.commuting.cgm?.top_dest_district_name, "Brno-město");
  assert.equal(brnoVenkov.commuting.pump?.top_dest_district_name, null, "must preserve SDC null");
  assert.ok((brnoVenkov.rates?.youth_0_19_per_100k ?? 0) > 200);
});

test("VZP catalog annual UHS limits match UHS_ANNUAL_LIMITS_2026 and src/vzp.ts annualUhsLimitCzk (G3-09)", async () => {
  const vzp = JSON.parse(
    await readFile(path.join(ROOT, "data", "processed", "vzp-diabetes-devices.json"), "utf8")
  ) as { rows: VzpDeviceRow[] };

  assert.equal(
    UHS_ANNUAL_LIMITS_2026["05.02.04.02"],
    annualUhsLimitCzk("05.02.04.02", "cgm_sensor")
  );
  assert.equal(
    UHS_ANNUAL_LIMITS_2026["05.02.05.01"],
    annualUhsLimitCzk("05.02.05.01", "cgm_sensor")
  );
  // Statutory lower tier (Act No. 288/2025 Sb., Annex Table 1, rows 11-14): 34,785.57 CZK excl. VAT * 1.12
  assert.equal(
    UHS_ANNUAL_LIMITS_2026["05.02.05.01_lower"],
    Math.round(34785.57 * 1.12 * 100) / 100
  );

  let checkedCgm = 0;
  for (const row of vzp.rows) {
    const uhs = row.reimbursement_group ?? "";
    const expected = annualUhsLimitCzk(uhs, row.category as never);
    assert.equal(
      row.annual_uhs_limit_czk,
      expected,
      `${row.vzp_code} (${uhs}, ${row.category}): catalog annual_uhs_limit_czk drifted from src/vzp.ts`
    );
    if (
      (row.category === "cgm_sensor" || row.category === "cgm_transmitter_receiver") &&
      (uhs === "05.02.04.02" || uhs === "05.02.05.01")
    ) {
      checkedCgm += 1;
      assert.equal(
        row.annual_uhs_limit_czk,
        UHS_ANNUAL_LIMITS_2026[uhs],
        `${row.vzp_code}: catalog annual_uhs_limit_czk drifted from UHS_ANNUAL_LIMITS_2026`
      );
    }
  }
  assert.ok(
    checkedCgm >= 30,
    `expected >= 30 CGM sensor/transmitter rows checked, got ${checkedCgm}`
  );
});

test("district clinics read as a subset of the total, with Czech plurals (#67)", () => {
  assert.equal(formatClinicsSummary(31, 1), "31 ambulancí, z toho 1 s dětskou diabetologií");
  assert.equal(formatClinicsSummary(1, 0), "1 ambulance, z toho 0 s dětskou diabetologií");
  assert.equal(formatClinicsSummary(3, 2), "3 ambulance, z toho 2 s dětskou diabetologií");
  assert.equal(formatClinicsSummary(0, 0), "0 ambulancí");
  assert.equal(formatClinicsSummary(null, null), "Ambulance: neuvedeno");
  assert.equal(formatClinicsSummary(1, 1, "en"), "1 clinic, 1 with pediatric diabetology");
  assert.equal(formatClinicsSummary(12, 0, "en"), "12 clinics, 0 with pediatric diabetology");
});

test("district sort round-trips through the address and rejects unknown keys (#67)", () => {
  assert.deepEqual(parseDistrictSort("pct_any_sensor-asc"), { key: "pct_any_sensor", dir: "asc" });
  assert.deepEqual(parseDistrictSort("pct_pump"), { key: "pct_pump", dir: "desc" });
  assert.deepEqual(parseDistrictSort("region_name"), { key: "region_name", dir: "asc" });
  assert.deepEqual(parseDistrictSort("<script>-asc"), DEFAULT_DISTRICT_SORT);
  assert.deepEqual(parseDistrictSort(null), DEFAULT_DISTRICT_SORT);
  assert.equal(serializeDistrictSort(DEFAULT_DISTRICT_SORT), "");
  assert.equal(serializeDistrictSort({ key: "patients", dir: "desc" }), "patients-desc");
  assert.equal(serializeDistrictSort({ key: "nope", dir: "asc" }), "");
  assert.equal(defaultDistrictSortDir("clinics_total"), "desc");
  for (const v of ["district_name-desc", "patients-desc", "pct_pump-asc", "clinics_total-desc"]) {
    assert.equal(serializeDistrictSort(parseDistrictSort(v)), v);
  }
});

test("every district sort option in both pages parses to itself", async () => {
  for (const page of ["docs/okresy.html", "docs/en/districts.html"]) {
    const html = await readFile(path.join(process.cwd(), page), "utf8");
    const select = html.match(/<select id="district-sort"[\s\S]*?<\/select>/)?.[0] ?? "";
    const values = [...select.matchAll(/value="([^"]+)"/g)].map((m) => m[1]);
    assert.ok(values.length >= 9, `${page}: sort menu missing`);
    for (const v of values) {
      const parsed = parseDistrictSort(v);
      assert.equal(`${parsed.key}-${parsed.dir}`, v, `${page}: ${v}`);
    }
  }
});
