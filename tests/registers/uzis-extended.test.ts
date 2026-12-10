import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import zlib from "node:zlib";
import { classifyAtcList, parseNzisAgeRange } from "../../src/regions.ts";
import {
  DiabetesTypesHospAccumulator,
  DiabetesTypesProcAccumulator,
  mergeDiabetesTypeOverview,
} from "../../src/uzis-diabetes-types.ts";
import { aggregateUzisHospitalizations } from "../../src/uzis-hospitalizations.ts";
import {
  AgeSexTechAccumulator,
  finalizeAgeSexTechRows,
  finalizeYouthOnsetRows,
  mapAgeRangeToBand,
  YouthOnsetAccumulator,
} from "../../src/uzis-ndr-demographics.ts";
import {
  OnsetByAgeAccumulator,
  PediatricAgeBandAccumulator,
} from "../../src/uzis-ndr-pediatric.ts";
import {
  aggregateUzisNdr,
  applySecondaryDistrictSuppression,
  applySmallCellSuppression,
} from "../../src/uzis-ndr.ts";
import { aggregateUzisProcedures } from "../../src/uzis-procedures.ts";

test("parseNzisAgeRange and classifyAtcList handle NZIS codes and ATC combinations cleanly", () => {
  assert.deepEqual(parseNzisAgeRange(66014014), { from: 14, to: 14 });
  assert.deepEqual(parseNzisAgeRange(66015019), { from: 15, to: 19 });
  assert.deepEqual(parseNzisAgeRange(66085999), { from: 85, to: 999 });
  assert.equal(parseNzisAgeRange(99), null);

  assert.deepEqual(classifyAtcList("A10AB05,A10AE06"), {
    hasInsulin: true,
    hasOralNonInsulin: false,
  });
  assert.deepEqual(classifyAtcList("A10AE04,A10BA02"), {
    hasInsulin: true,
    hasOralNonInsulin: true,
  });
  assert.deepEqual(classifyAtcList(""), { hasInsulin: false, hasOralNonInsulin: false });
});

test("aggregateUzisNdr separates youth, insulin-only, and mixed T2D cohorts accurately", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "t1d-ndr-test-"));
  try {
    const csv = [
      '"id_pacient","rok","pohlavi","vek_kod","kraj_bydliste","okres_bydliste","rok_umrti","DM_diagnoza","DM_vykon","DM_antidiabetika","DM_prostredky","DM_antidiabetika_seznam","DM_prostredky_IP","DM_prostredky_CGM","DM_prostredky_FGM"',
      // Child 12y on insulin-only + pump + CGM (Prague)
      '1,2024,1,66012012,"CZ010","CZ0100",,1,1,1,1,"A10AB05",1,1,0',
      // Adult 35y on insulin-only + FGM (Brno)
      '2,2024,2,66035035,"CZ064","CZ0642",,1,1,1,1,"A10AB05,A10AE06",0,0,1',
      // Adult 65y on insulin + metformin (T2D -> must NOT enter insulin_only!)
      '3,2024,1,66065065,"CZ064","CZ0642",2024,1,1,1,0,"A10AE04,A10BA02",0,0,0',
      // Adult 70y oral-only (T2D)
      '4,2024,2,66070070,"CZ010","CZ0100",,1,1,1,0,"A10BA02",0,0,0',
    ].join("\n");
    const gz = path.join(dir, "ndr.csv.gz");
    await writeFile(gz, zlib.gzipSync(csv));

    const res = await aggregateUzisNdr(gz);
    assert.equal(res.rowsScanned, 4);
    assert.deepEqual(res.years, [2024]);

    const allDm = res.byYearCohort.find((r) => r.cohort === "all_dm")!;
    assert.equal(allDm.patients, 4);
    assert.equal(allDm.deaths_in_year, null, "deaths_in_year=1 (<5) must be suppressed to null");

    const youthIns = res.byYearCohort.find((r) => r.cohort === "youth_0_19_insulin_only")!;
    assert.equal(youthIns.patients, 1);
    // Small device counts (1..4) in national trends are suppressed to null under <5 SDC.
    assert.equal(youthIns.with_pump, null);
    assert.equal(youthIns.with_any_sensor, null);
    assert.equal(youthIns.pct_pump, null);

    const insOnly39 = res.byYearCohort.find((r) => r.cohort === "insulin_only_0_39")!;
    assert.equal(insOnly39.patients, 2);
    assert.equal(insOnly39.with_any_sensor, null);
    assert.equal(insOnly39.with_pump, null);

    const insOnlyAll = res.byYearCohort.find((r) => r.cohort === "insulin_only_all")!;
    assert.equal(insOnlyAll.patients, 2, "patient on A10AE04+A10BA02 must not enter insulin_only");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("aggregateUzisHospitalizations filters strictly to E10 and separates urgent vs planned and youth", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "t1d-hosp-test-"));
  try {
    const csv = [
      '"rok","pohlavi","vek_kat","kraj_pacient","zdg","druh_prijeti","operace","umrti","pocet_hosp"',
      "2024,1,66010014,CZ010,E10,1,0,0,15",
      "2024,2,66025029,CZ064,E10,2,1,0,5",
      "2024,1,66070074,CZ064,E10,1,0,1,6",
      "2024,1,66070074,CZ064,E11,1,0,0,999",
    ].join("\n");
    const gz = path.join(dir, "hosp.csv.gz");
    await writeFile(gz, zlib.gzipSync(csv));

    const res = await aggregateUzisHospitalizations(gz);
    assert.equal(res.rowsScanned, 4);
    assert.equal(res.e10RowsMatched, 3);
    assert.equal(res.byYear.length, 1);
    assert.equal(res.byYear[0]!.total_cases, 26);
    assert.equal(res.byYear[0]!.male_cases, 21);
    assert.equal(res.byYear[0]!.female_cases, 5);
    assert.equal(res.byYear[0]!.urgent_cases, 21);
    assert.equal(res.byYear[0]!.planned_cases, 5);
    assert.equal(res.byYear[0]!.youth_0_19_cases, 15);
    assert.equal(res.byYear[0]!.with_surgery_cases, 5);
    assert.equal(res.byYear[0]!.in_hospital_deaths, 6);

    // Implied unknown-sex residual (`total - male - female` in 1..4) must suppress both male_cases & female_cases.
    const csvWithOther = [
      '"rok","pohlavi","vek_kat","kraj_pacient","zdg","druh_prijeti","operace","umrti","pocet_hosp"',
      "2024,1,66010014,CZ010,E10,1,0,0,50",
      "2024,2,66010014,CZ064,E10,2,0,0,40",
      "2024,9,66010014,CZ064,E10,1,0,0,1",
    ].join("\n");
    const gz2 = path.join(dir, "hosp-other.csv.gz");
    await writeFile(gz2, zlib.gzipSync(csvWithOther));
    const res2 = await aggregateUzisHospitalizations(gz2);
    assert.equal(res2.byYear[0]!.total_cases, 91);
    assert.equal(res2.byYear[0]!.male_cases, null);
    assert.equal(res2.byYear[0]!.female_cases, null);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("aggregateUzisHospitalizations stops the build when a national count falls to 1-4 (#232)", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "t1d-hosp-small-"));
  try {
    // National columns have no suppression path, so 3 deaths in a year must stop the build.
    const csv = [
      '"rok","pohlavi","vek_kat","kraj_pacient","zdg","druh_prijeti","operace","umrti","pocet_hosp"',
      "2024,1,66010014,CZ010,E10,1,0,0,50",
      "2024,2,66010014,CZ064,E10,2,0,0,40",
      "2024,1,66070074,CZ064,E10,1,0,1,3",
    ].join("\n");
    const gz = path.join(dir, "hosp-small.csv.gz");
    await writeFile(gz, zlib.gzipSync(csv));
    await assert.rejects(
      aggregateUzisHospitalizations(gz),
      /t1d-hospitalizations-e10: in_hospital_deaths = 3/
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("aggregateUzisProcedures parses body/KC columns for E10 and labels key diabetology codes", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "t1d-proc-test-"));
  try {
    const csv = [
      '"rok","kod","diagnoza","body","KC","mnozstvi","pocet_pacientu","pocet_kontaktu"',
      '2024,"13081","E10",250000.000,"",500.000,400,490',
      '2024,"13053","E10",120000.000,"",80.000,75,80',
      '2024,"00921","E10",0.000,45000.000,30.000,25,30',
      '2024,"13081","E11",10000.000,"",20.000,15,20',
    ].join("\n");
    const gz = path.join(dir, "proc.csv.gz");
    await writeFile(gz, zlib.gzipSync(csv));

    const res = await aggregateUzisProcedures(gz);
    assert.equal(res.e10RowsMatched, 3);
    const pumpOpt = res.rows.find((r) => r.procedure_code === "13081")!;
    assert.equal(pumpOpt.is_key_diabetology, true);
    assert.match(pumpOpt.procedure_label, /inzulinové pumpy/i);
    assert.equal(pumpOpt.total_points, 250000);
    assert.equal(
      pumpOpt.total_czk,
      null,
      "empty KC on point-valued procedures must be null, not 0"
    );
    assert.equal(pumpOpt.unique_patients, 400);
    const czkRow = res.rows.find((r) => r.procedure_code === "00921")!;
    assert.equal(czkRow.total_czk, 45000);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("applySmallCellSuppression and secondary district suppression protect counts 1..4", () => {
  const prim = applySmallCellSuppression({
    year: 2025,
    region_code: "CZ041",
    region_name: "Karlovarský kraj",
    district_code: "CZ0411",
    cohort: "youth_0_19_insulin_only",
    patients: 3,
    with_pump: 1,
    with_any_sensor: 2,
  });
  assert.equal(prim.suppression_flag, "primary");
  assert.equal(prim.patients, null);

  const partial = applySmallCellSuppression({
    year: 2025,
    region_code: "CZ041",
    region_name: "Karlovarský kraj",
    district_code: "CZ0412",
    cohort: "youth_0_19_insulin_only",
    patients: 20,
    with_pump: 2,
    with_any_sensor: 12,
  });
  assert.equal(partial.suppression_flag, "partial");
  assert.equal(partial.patients, 20);
  assert.equal(partial.with_pump, null);
  assert.equal(partial.with_any_sensor, 12);

  // Complementary cell (22 - 18 = 4 < 5) must also trigger partial suppression on sensor
  const comp = applySmallCellSuppression({
    year: 2025,
    region_code: "CZ041",
    region_name: "Karlovarský kraj",
    district_code: "CZ0413",
    cohort: "youth_0_19_insulin_only",
    patients: 22,
    with_pump: 8,
    with_any_sensor: 18,
  });
  assert.equal(comp.suppression_flag, "partial");
  assert.equal(comp.with_any_sensor, null);

  // Secondary suppression: since CZ041 has exactly 1 primary-suppressed district (CZ0411),
  // the next smallest district (CZ0412, patients=20) must be suppressed too, with an opaque flag.
  const sec = applySecondaryDistrictSuppression([prim, partial, comp]);
  const d2 = sec.find((r) => r.district_code === "CZ0412")!;
  assert.equal(d2.suppression_flag, "primary");
  assert.equal(d2.patients, null);
});

test("aggregateUzisNdr computes longitudinal transition 18->19 stratified by sex, counts A10B add-on as retained, and closes SDC leaks", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "t1d-trans-test-"));
  try {
    const csv = [
      '"id_pacient","rok","pohlavi","vek_kod","kraj_bydliste","okres_bydliste","rok_umrti","DM_diagnoza","DM_vykon","DM_antidiabetika","DM_prostredky","DM_antidiabetika_seznam","DM_prostredky_IP","DM_prostredky_CGM","DM_prostredky_FGM"',
      // Patient 10 (male): age 18 in 2023 insulin-only + sensor -> age 19 in 2024 adds metformin (A10BA02) & drops sensor -> MUST count as observed, NOT care gap!
      '10,2023,1,66018018,"CZ010","CZ0100",,1,1,1,1,"A10AB05",1,1,0',
      '10,2024,1,66019019,"CZ010","CZ0100",,1,1,1,0,"A10AB05,A10BA02",0,0,0',
      // Patient 11 (female): age 18 in 2023 with sensor -> missing in 2024 (true care gap)
      '11,2023,2,66018018,"CZ010","CZ0100",,1,1,1,1,"A10AB05",0,1,0',
      // Patient 12 (unknown sex = 9): MUST NOT fold into male via 9 & 0x3 === 1!
      '12,2023,9,66018018,"CZ010","CZ0100",,1,1,1,1,"A10AB05",0,1,0',
      '12,2024,9,66019019,"CZ010","CZ0100",,1,1,1,1,"A10AB05",0,1,0',
    ].join("\n");
    const gz = path.join(dir, "ndr-trans.csv.gz");
    await writeFile(gz, zlib.gzipSync(csv));

    const res = await aggregateUzisNdr(gz);
    const age18All = res.transitionByAge.find((r) => r.age === 18 && r.sex === "all")!;
    assert.equal(age18All.patient_years, 3);
    // Small counts (1..4) AND care_gap_pct must be suppressed to null so ratios cannot back-solve small counts.
    assert.equal(age18All.observed_next_year, null);
    assert.equal(age18All.care_gap_next_year, null);
    assert.equal(age18All.care_gap_pct, null);
    assert.equal(age18All.sensor_dropped_next_year_pct, null);

    // Unknown sex (9) must NOT be folded into male: male has only patient 10.
    const age18Male = res.transitionByAge.find((r) => r.age === 18 && r.sex === "male")!;
    assert.equal(age18Male.patient_years, 1);
    // Sibling-sex secondary suppression hides male care_gap_pct too because female has 1..4 care gap.
    assert.equal(age18Male.care_gap_pct, null);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("AgeSexTechAccumulator & finalizeAgeSexTechRows track AID proxy, FGM vs rtCGM, and enforce full < 5 SDC", () => {
  assert.equal(mapAgeRangeToBand({ from: 12, to: 12 }), "0-19");
  assert.equal(mapAgeRangeToBand({ from: 25, to: 29 }), "20-29");
  assert.equal(mapAgeRangeToBand({ from: 30, to: 34 }), "30-39");
  assert.equal(mapAgeRangeToBand({ from: 45, to: 49 }), "40-49");
  assert.equal(mapAgeRangeToBand({ from: 50, to: 54 }), "50-59");
  assert.equal(mapAgeRangeToBand({ from: 60, to: 64 }), "60+");
  assert.equal(mapAgeRangeToBand(null), null);

  const acc = new AgeSexTechAccumulator();
  // Clean 2025 0-19 cohort: 20 males (10 pump+cgm, 10 fgm-only) and 20 females (12 pump+cgm, 8 fgm-only)
  for (let i = 0; i < 10; i++) {
    acc.add(2025, { from: 12, to: 12 }, 1, { pump: true, cgm: true, fgm: false });
    acc.add(2025, { from: 12, to: 12 }, 1, { pump: false, cgm: false, fgm: true });
  }
  for (let i = 0; i < 12; i++) {
    acc.add(2025, { from: 14, to: 14 }, 2, { pump: true, cgm: true, fgm: false });
  }
  for (let i = 0; i < 8; i++) {
    acc.add(2025, { from: 14, to: 14 }, 2, { pump: false, cgm: false, fgm: true });
  }
  // Pre-2018 rows must be ignored cleanly
  acc.add(2017, { from: 12, to: 12 }, 1, { pump: true, cgm: true, fgm: false });

  const rows = acc.finalize();
  assert.equal(rows.length, 3);
  const all = rows.find((r) => r.sex === "all")!;
  assert.equal(all.patients, 40);
  assert.equal(all.with_pump_and_cgm, 22);
  assert.equal(all.pct_pump_and_cgm, 55);
  assert.equal(all.pct_cgm_among_pump, 100);
  assert.equal(all.suppression_flag, "none");

  const female = rows.find((r) => r.sex === "female")!;
  assert.equal(female.pct_pump_and_cgm, 60);
  const male = rows.find((r) => r.sex === "male")!;
  assert.equal(male.pct_pump_and_cgm, 50);

  // Adversarial SDC: unknown-sex residual = 2 (1..4) must suppress both male and female patients;
  // pump_without_cgm = 2 (1..4) must suppress with_pump_and_cgm and pct_cgm_among_pump.
  const sdcRows = finalizeAgeSexTechRows([
    {
      year: 2025,
      age_band: "20-29",
      sex: "all",
      patients: 52,
      with_cgm: 30,
      with_fgm: 15,
      with_any_sensor: 45,
      with_pump: 20,
      with_pump_and_cgm: 18, // 20 - 18 = 2 (small cell!) -> must null with_pump_and_cgm
    },
    {
      year: 2025,
      age_band: "20-29",
      sex: "male",
      patients: 25,
      with_cgm: 15,
      with_fgm: 8,
      with_any_sensor: 23,
      with_pump: 10,
      with_pump_and_cgm: 10,
    },
    {
      year: 2025,
      age_band: "20-29",
      sex: "female",
      patients: 25, // 52 - 25 - 25 = 2 unknown sex -> must null male & female rows!
      with_cgm: 15,
      with_fgm: 7,
      with_any_sensor: 22,
      with_pump: 10,
      with_pump_and_cgm: 8,
    },
  ]);
  const sdcAll = sdcRows.find((r) => r.sex === "all")!;
  assert.equal(sdcAll.patients, 52);
  assert.equal(sdcAll.with_pump_and_cgm, null);
  assert.equal(sdcAll.pct_cgm_among_pump, null);
  assert.equal(sdcAll.suppression_flag, "partial");

  const sdcMale = sdcRows.find((r) => r.sex === "male")!;
  const sdcFemale = sdcRows.find((r) => r.sex === "female")!;
  assert.equal(sdcMale.patients, null);
  assert.equal(sdcFemale.patients, null);
  assert.equal(sdcMale.suppression_flag, "primary");
  assert.equal(sdcFemale.suppression_flag, "primary");
});

test("YouthOnsetAccumulator & finalizeYouthOnsetRows apply washout, track Y0/Y+1 speed, and protect < 5 attrition", () => {
  const acc = new YouthOnsetAccumulator();
  // Patient 1 seen in 2012 (washout window 2010-2012) must NOT be counted as new in 2013!
  acc.add(1, 2012, { from: 10, to: 10 }, true, { pump: false, cgm: false, fgm: false });
  acc.add(1, 2013, { from: 11, to: 11 }, true, { pump: false, cgm: true, fgm: false });

  // 10 genuinely new youth in 2024: 8 get sensor in Y0, 5 get pump+cgm in Y0; all 10 observed in 2025
  for (let i = 100; i < 110; i++) {
    const hasSensor = i < 108;
    const hasPump = i < 105;
    acc.add(i, 2024, { from: 8, to: 8 }, true, {
      pump: hasPump,
      cgm: hasPump,
      fgm: hasSensor && !hasPump,
    });
    acc.add(i, 2025, { from: 9, to: 9 }, true, {
      pump: i < 105,
      cgm: i < 105,
      fgm: i >= 105,
    });
  }

  const rows = acc.finalize([2010, 2011, 2012, 2013, 2024, 2025]);
  assert.equal(rows.length, 1, "2012 prevalent patient must be excluded after washout");
  // Washout must generalize to any starting register year (`firstDataYear + 3`), not only <= 2010 (#140).
  const acc2011 = new YouthOnsetAccumulator();
  for (let i = 1; i <= 10; i++) {
    acc2011.add(i, 2011, { from: 8, to: 8 }, true, { pump: false, cgm: false, fgm: false });
    acc2011.add(i, 2013, { from: 10, to: 10 }, true, { pump: false, cgm: false, fgm: false });
  }
  const rows2011 = acc2011.finalize([2011, 2012, 2013, 2014]);
  assert.equal(
    rows2011.length,
    0,
    "prevalent cohort starting in 2011 must be excluded by 3-year washout (minOnsetYear = 2014)"
  );
  const r2024 = rows[0]!;
  assert.equal(r2024.year, 2024);
  assert.equal(r2024.new_patients, 10);
  // 10 - 8 = 2 (complementary small cell 1..4) -> must suppress with_sensor_y0
  assert.equal(r2024.with_sensor_y0, null);
  assert.equal(r2024.with_pump_y0, 5);
  assert.equal(r2024.with_pump_and_cgm_y0, 5);
  assert.equal(r2024.observed_y1, 10);
  assert.equal(r2024.pct_sensor_y1, 100);
  assert.equal(r2024.pct_pump_y1, 50);

  // Attrition of 2 children (new_patients - observed_y1 = 2 in 1..4) must suppress observed_y1 & all Y+1 pcts
  const leaky = finalizeYouthOnsetRows([
    {
      year: 2023,
      hasFollowUpYear: true,
      new_patients: 50,
      with_sensor_y0: 40,
      with_cgm_y0: 20,
      with_fgm_y0: 20,
      with_pump_y0: 15,
      with_pump_and_cgm_y0: 15,
      observed_y1: 48, // 50 - 48 = 2 -> SDC leak!
      with_sensor_y1: 45,
      with_pump_y1: 20,
      with_pump_and_cgm_y1: 20,
    },
  ])[0]!;
  assert.equal(leaky.observed_y1, null);
  assert.equal(leaky.pct_sensor_y1, null);
  assert.equal(leaky.pct_pump_y1, null);
  assert.equal(leaky.pct_pump_and_cgm_y1, null);
  assert.equal(leaky.suppression_flag, "partial");
});

test("DiabetesTypes accumulators merge all 7 ICD-10 diabetes categories without summing duplicate codes and enforce < 5 SDC on hospitalizations", () => {
  const proc = new DiabetesTypesProcAccumulator();
  proc.add(2024, "E10", "13022", 50000);
  proc.add(2024, "E10", "13022", 50000); // duplicate must NOT sum to 100000
  proc.add(2024, "E13", "13022", 2308);
  proc.add(2024, "E13", "13081", 17);
  proc.add(2024, "O24", "13022", 9605);
  proc.add(2024, "J06", "13022", 999); // non-diabetes must be ignored

  const hosp = new DiabetesTypesHospAccumulator();
  hosp.add(2024, "E13", 234, false);
  hosp.add(2024, "E13", 127, true);
  // E12 with total=3 (1..4) must be suppressed to null; E14 with total=20, urgent=18 (non-urgent=2 in 1..4) must suppress urgent
  hosp.add(2024, "E12", 3, true);
  hosp.add(2024, "E14", 18, true);
  hosp.add(2024, "E14", 2, false);

  const rows = mergeDiabetesTypeOverview(
    proc.getMap(),
    proc.getYears(),
    hosp.getMap(),
    hosp.getYears()
  );
  assert.equal(rows.length, 7);
  const e10 = rows.find((r) => r.icd10_code === "E10")!;
  assert.equal(e10.outpatient_diab_patients_13022, 50000);
  const e13 = rows.find((r) => r.icd10_code === "E13")!;
  assert.equal(e13.outpatient_diab_patients_13022, 2308);
  assert.equal(e13.pump_care_patients_13081, 17);
  assert.equal(e13.hospitalizations_total, 361);
  assert.equal(e13.hospitalizations_urgent, 127);
  const e12 = rows.find((r) => r.icd10_code === "E12")!;
  assert.equal(e12.hospitalizations_total, null);
  assert.equal(e12.hospitalizations_urgent, null);
  const e14 = rows.find((r) => r.icd10_code === "E14")!;
  assert.equal(e14.hospitalizations_total, 20);
  assert.equal(e14.hospitalizations_urgent, null);
  assert.equal(e14.hospitalizations_urgent_pct, null);
});

test("PediatricAgeBandAccumulator splits 0-4..15-19 by sex and enforces sibling-sex & 4-band cross-sum < 5 SDC (#165)", () => {
  const acc = new PediatricAgeBandAccumulator(2015);
  // Pre-2015 and age >= 20 must be ignored.
  acc.add(2014, { from: 3, to: 3 }, 1, { pump: true, cgm: true, fgm: false });
  acc.add(2025, { from: 20, to: 20 }, 1, { pump: true, cgm: true, fgm: false });

  // Band 0-4: 12 males (10 pump+cgm, 2 pump-only -> 12-10=2 small cell on pump_and_cgm!), 12 females (6 pump+cgm, 6 fgm)
  for (let i = 0; i < 10; i++) {
    acc.add(2025, { from: 3, to: 3 }, 1, { pump: true, cgm: true, fgm: false });
  }
  for (let i = 0; i < 2; i++) {
    acc.add(2025, { from: 4, to: 4 }, 1, { pump: true, cgm: false, fgm: false });
  }
  for (let i = 0; i < 6; i++) {
    acc.add(2025, { from: 2, to: 2 }, 2, { pump: true, cgm: true, fgm: false });
    acc.add(2025, { from: 2, to: 2 }, 2, { pump: false, cgm: false, fgm: true });
  }

  // Band 5-9: 15 males + 15 females, all clean counts (>= 5 and complements >= 5)
  for (let i = 0; i < 8; i++) {
    acc.add(2025, { from: 7, to: 7 }, 1, { pump: true, cgm: true, fgm: false });
    acc.add(2025, { from: 7, to: 7 }, 2, { pump: true, cgm: true, fgm: false });
  }
  for (let i = 0; i < 7; i++) {
    acc.add(2025, { from: 8, to: 8 }, 1, { pump: false, cgm: false, fgm: true });
    acc.add(2025, { from: 8, to: 8 }, 2, { pump: false, cgm: false, fgm: true });
  }

  const rows = acc.finalize();
  const b04Male = rows.find((r) => r.age_band === "0-4" && r.sex === "male")!;
  const b04Female = rows.find((r) => r.age_band === "0-4" && r.sex === "female")!;
  const b59All = rows.find((r) => r.age_band === "5-9" && r.sex === "all")!;

  assert.equal(b04Male.patients, 12);
  // 12 - 10 = 2 non-rtCGM among pump users -> primary suppression on male, sibling-sex sync on female,
  // and 4-band cross-sum sync suppresses the next smallest band (5-9) so 0-4 cannot be back-solved from 0-19!
  assert.equal(b04Male.with_pump_and_cgm, null);
  assert.equal(b04Female.with_pump_and_cgm, null);
  assert.equal(b59All.patients, 30);
  assert.equal(b59All.with_pump, 16);
  assert.equal(b59All.with_pump_and_cgm, null);
});

test("OnsetByAgeAccumulator applies 5-year washout, separates Y0 vs persistent Y0+Y+1 (GDM filter), and protects < 5 SDC (#166)", () => {
  const acc = new OnsetByAgeAccumulator();
  const years = [
    2010, 2011, 2012, 2013, 2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025,
  ];

  // Prevalent patient first seen in 2014 (inside 5-year washout 2010-2014) -> must be excluded!
  acc.add(1, 2014, { from: 12, to: 12 }, 1, true, { pump: false, cgm: true, fgm: false });
  acc.add(1, 2015, { from: 13, to: 13 }, 1, true, { pump: false, cgm: true, fgm: false });

  // 10 children aged 10-14 (all persistent in Y0+Y+1): 5 male, 5 female
  for (let i = 10; i < 20; i++) {
    const sex = i < 15 ? 1 : 2;
    acc.add(i, 2020, { from: 12, to: 12 }, sex, true, { pump: false, cgm: true, fgm: false });
    acc.add(i, 2021, { from: 13, to: 13 }, sex, true, { pump: true, cgm: true, fgm: false });
  }

  // 15 women aged 25-29 in Y0: 10 transient GDM (only in 2020, absent in 2021) + 5 persistent T1D (2020 & 2021)
  for (let i = 100; i < 115; i++) {
    acc.add(i, 2020, { from: 28, to: 28 }, 2, true, { pump: false, cgm: false, fgm: true });
    if (i < 105) {
      acc.add(i, 2021, { from: 29, to: 29 }, 2, true, { pump: false, cgm: false, fgm: true });
    }
  }
  // 5 persistent men aged 25-29 (2020 & 2021)
  for (let i = 200; i < 205; i++) {
    acc.add(i, 2020, { from: 28, to: 28 }, 1, true, { pump: false, cgm: true, fgm: false });
    acc.add(i, 2021, { from: 29, to: 29 }, 1, true, { pump: false, cgm: true, fgm: false });
  }

  const rows = acc.finalize(years);
  const b1014All = rows.find((r) => r.age_band === "10-14" && r.sex === "all")!;
  assert.equal(b1014All.window, "2015-2024");
  assert.equal(b1014All.new_patients_y0, 10);
  assert.equal(b1014All.persistent_y0_y1, 10);
  assert.equal(b1014All.annual_avg_persistent, 1);
  assert.equal(b1014All.share_of_0_39_persistent_pct, 50);

  const b2529Female = rows.find((r) => r.age_band === "25-29" && r.sex === "female")!;
  assert.equal(b2529Female.new_patients_y0, 15);
  assert.equal(
    b2529Female.persistent_y0_y1,
    5,
    "transient GDM women absent in Y+1 must be filtered out"
  );

  const b2529All = rows.find((r) => r.age_band === "25-29" && r.sex === "all")!;
  assert.equal(b2529All.new_patients_y0, 20);
  assert.equal(b2529All.persistent_y0_y1, 10);
  assert.equal(b2529All.share_of_0_39_persistent_pct, 50);
});
