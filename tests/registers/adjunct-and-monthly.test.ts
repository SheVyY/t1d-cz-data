// Unit and cross-table reconciliation tests for #15:
// - longitudinal adjunct non-insulin therapy in initially insulin-only NDR patients
// - monthly Group 05 device prescription dynamics from NR-04-30 (2021-2025) & NR-04-68 (2025-2026)
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { buildDevicesMonthlyRows, type DeviceMonthlyRow } from "../../src/devices-monthly.ts";
import { SMALL_CELL_THRESHOLD } from "../../src/regions.ts";
import {
  AdjunctTherapyAccumulator,
  BIT_ANY_ADJUNCT,
  BIT_GLP1,
  BIT_METFORMIN,
  BIT_OTHER,
  BIT_SGLT2,
  classifyAdjunctAtc,
  finalizeAdjunctTherapyRows,
} from "../../src/uzis-ndr-adjunct.ts";
import { MAX_DENSE_PATIENT_ID } from "../../src/uzis-ndr-strict.ts";
import type { DeviceInsurerRow } from "../../src/uzis-insurers.ts";

test("classifyAdjunctAtc maps current, pre-2017 legacy A10BX, and fixed-combo WHO ATC codes (#15)", () => {
  assert.equal(classifyAdjunctAtc("A10AB05,A10AE06"), 0);
  assert.equal(classifyAdjunctAtc("A10BA02"), BIT_ANY_ADJUNCT | BIT_METFORMIN);
  // Pre-2017 SGLT2i codes (dapagliflozin, canagliflozin, empagliflozin)
  assert.equal(classifyAdjunctAtc("A10BX09"), BIT_ANY_ADJUNCT | BIT_SGLT2);
  assert.equal(classifyAdjunctAtc("A10BX11"), BIT_ANY_ADJUNCT | BIT_SGLT2);
  assert.equal(classifyAdjunctAtc("A10BX12"), BIT_ANY_ADJUNCT | BIT_SGLT2);
  assert.equal(classifyAdjunctAtc("A10BK01"), BIT_ANY_ADJUNCT | BIT_SGLT2);
  // Pre-2017 GLP-1 RA + current A10BJ + basal+GLP-1 fixed combos + dual GIP/GLP-1 (tirzepatide)
  assert.equal(classifyAdjunctAtc("A10BX04"), BIT_ANY_ADJUNCT | BIT_GLP1);
  assert.equal(classifyAdjunctAtc("A10BX07"), BIT_ANY_ADJUNCT | BIT_GLP1);
  assert.equal(classifyAdjunctAtc("A10BX10"), BIT_ANY_ADJUNCT | BIT_GLP1);
  assert.equal(classifyAdjunctAtc("A10BX16"), BIT_ANY_ADJUNCT | BIT_GLP1);
  assert.equal(classifyAdjunctAtc("A10BJ06"), BIT_ANY_ADJUNCT | BIT_GLP1);
  assert.equal(classifyAdjunctAtc("A10AE56"), BIT_ANY_ADJUNCT | BIT_GLP1);
  // Oral fixed combinations A10BD*
  assert.equal(classifyAdjunctAtc("A10BD15"), BIT_ANY_ADJUNCT | BIT_METFORMIN | BIT_SGLT2);
  assert.equal(classifyAdjunctAtc("A10BD20"), BIT_ANY_ADJUNCT | BIT_METFORMIN | BIT_SGLT2);
  assert.equal(classifyAdjunctAtc("A10BD07"), BIT_ANY_ADJUNCT | BIT_METFORMIN | BIT_OTHER);
  assert.equal(classifyAdjunctAtc("A10BD09"), BIT_ANY_ADJUNCT | BIT_OTHER);
  assert.equal(classifyAdjunctAtc("A10BB12"), BIT_ANY_ADJUNCT | BIT_OTHER);
  assert.equal(classifyAdjunctAtc("A10BX02"), BIT_ANY_ADJUNCT | BIT_OTHER);
});

test("AdjunctTherapyAccumulator tracks originally insulin-only cohort and enforces <5 SDC (#15)", () => {
  const acc = new AdjunctTherapyAccumulator();
  // Reject sparse out-of-range patient IDs.
  assert.throws(
    () => acc.add(MAX_DENSE_PATIENT_ID + 1, 2020, { from: 25, to: 25 }, "A10AB05", true, false),
    /přesahuje limit/
  );
  // Ignore pid <= 0.
  acc.add(0, 2020, { from: 25, to: 25 }, "A10AB05", true, false);

  // Cohort A (pids 1..20): started insulin-only in 2014 (age 20-39 in 2020), 6 add metformin+SGLT2,
  // 2 add GLP-1 (< 5 -> suppressed), 12 stay pure insulin.
  for (let i = 1; i <= 20; i++) {
    acc.add(i, 2014, { from: 22, to: 22 }, "A10AB05", true, false);
    if (i <= 6) {
      acc.add(i, 2020, { from: 28, to: 28 }, "A10AB05,A10BD15", true, true);
    } else if (i <= 8) {
      acc.add(i, 2020, { from: 28, to: 28 }, "A10AB05,A10BJ06", true, true);
    } else {
      acc.add(i, 2020, { from: 28, to: 28 }, "A10AB05", true, false);
    }
  }
  // Cohort B (pids 21..30): started insulin-only in 2015, age 40-59 in 2020, 5 on metformin.
  for (let i = 21; i <= 30; i++) {
    acc.add(i, 2015, { from: 45, to: 45 }, "A10AB05", true, false);
    const hasMet = i <= 25;
    acc.add(i, 2020, { from: 50, to: 50 }, hasMet ? "A10AB05,A10BA02" : "A10AB05", true, hasMet);
  }
  // Cohort C (pids 31..38): started insulin-only in 2015, age 60+ in 2020, 6 on sulfonylurea.
  for (let i = 31; i <= 38; i++) {
    acc.add(i, 2015, { from: 60, to: 60 }, "A10AB05", true, false);
    const atc = i <= 36 ? "A10AB05,A10BB12" : "A10AB05";
    acc.add(i, 2020, { from: 65, to: 65 }, atc, true, i <= 36);
  }
  // Excluded: pid 40 started with metformin in 2014 BEFORE insulin (not baseline insulin-only).
  acc.add(40, 2014, { from: 30, to: 30 }, "A10BA02", false, true);
  acc.add(40, 2020, { from: 36, to: 36 }, "A10AB05,A10BA02", true, true);
  // Excluded: pid 41 started insulin 3 years after first NDR record (fiy - fy > 1).
  acc.add(41, 2014, { from: 30, to: 30 }, "", false, false);
  acc.add(41, 2017, { from: 33, to: 33 }, "A10AB05", true, false);
  acc.add(41, 2020, { from: 36, to: 36 }, "A10AB05,A10BA02", true, true);

  const rows = acc.finalize([2014, 2015, 2020]);
  const r2020 = rows.filter((r) => r.year === 2020);
  const all = r2020.find((r) => r.age_band === "all")!;
  const b20 = r2020.find((r) => r.age_band === "20-39")!;
  const b40 = r2020.find((r) => r.age_band === "40-59")!;
  const b60 = r2020.find((r) => r.age_band === "60+")!;

  // Total eligible in 2020 = 20 + 10 + 8 = 38 (pids 40 & 41 excluded).
  assert.equal(all.baseline_insulin_only_patients, 38);
  assert.equal(b20.baseline_insulin_only_patients, 20);
  // In 60+: 8 baseline, 6 on other -> baseline - any = 2 (<5) -> hidden; smallest sibling 40-59 (5)
  // is secondarily suppressed while 20-39 (8) remains published!
  assert.equal(b20.with_any_adjunct, 8);
  assert.equal(b20.with_glp1, null);
  assert.equal(b20.with_metformin, null);
  assert.equal(b20.with_sglt2, null);
  assert.equal(b40.with_any_adjunct, null);
  assert.equal(b60.baseline_insulin_only_patients, 8);
  assert.equal(b60.with_any_adjunct, null);
  assert.equal(b60.with_other_non_insulin, null);
  // Every published count must be 0 or >= SMALL_CELL_THRESHOLD.
  for (const r of rows) {
    for (const k of [
      "baseline_insulin_only_patients",
      "with_any_adjunct",
      "with_metformin",
      "with_sglt2",
      "with_glp1",
      "with_other_non_insulin",
    ] as const) {
      const v = r[k];
      assert.ok(
        v === null || v === 0 || v >= SMALL_CELL_THRESHOLD,
        `${r.year} ${r.age_band} ${k}=${v}`
      );
    }
  }
});

test("finalizeAdjunctTherapyRows hides secondary sibling age band and unknown-age residual (<5) (#15)", () => {
  const rows = finalizeAdjunctTherapyRows([
    {
      year: 2025,
      age_band: "all",
      baseline_insulin_only_patients: 102, // 2 unknown-age residual -> hides all 4 bands!
      with_any_adjunct: 30,
      with_metformin: 20,
      with_sglt2: 0,
      with_glp1: 0,
      with_other_non_insulin: 0,
    },
    {
      year: 2025,
      age_band: "0-19",
      baseline_insulin_only_patients: 20,
      with_any_adjunct: 3, // primary < 5 -> triggers secondary suppression of 20-39
      with_metformin: 3,
      with_sglt2: 0,
      with_glp1: 0,
      with_other_non_insulin: 0,
    },
    {
      year: 2025,
      age_band: "20-39",
      baseline_insulin_only_patients: 25,
      with_any_adjunct: 7,
      with_metformin: 7,
      with_sglt2: 0,
      with_glp1: 0,
      with_other_non_insulin: 0,
    },
    {
      year: 2025,
      age_band: "40-59",
      baseline_insulin_only_patients: 25,
      with_any_adjunct: 10,
      with_metformin: 10,
      with_sglt2: 0,
      with_glp1: 0,
      with_other_non_insulin: 0,
    },
    {
      year: 2025,
      age_band: "60+",
      baseline_insulin_only_patients: 30,
      with_any_adjunct: 10,
      with_metformin: 0,
      with_sglt2: 0,
      with_glp1: 0,
      with_other_non_insulin: 0,
    },
  ]);
  const b0 = rows.find((r) => r.age_band === "0-19")!;
  const b20 = rows.find((r) => r.age_band === "20-39")!;
  assert.equal(b0.baseline_insulin_only_patients, null, "unknown-age residual=2 must hide bands");
  assert.equal(b20.with_any_adjunct, null, "secondary suppression must hide smallest sibling band");
});

test("buildDevicesMonthlyRows suppresses <5 persons / <3 providers and protects single hidden month (#15)", () => {
  const rows = buildDevicesMonthlyRows({
    nr0430Monthly: [
      { year: 2025, month: 12, category: "cgm_sensor", milliPackages: 10055, hellers: 123456 },
    ],
    nr0468Monthly: [
      {
        year: 2025,
        month: 1,
        category: "insulin_pump",
        person_months: 3, // < 5 -> primary hidden
        quantity: 3,
        reimbursement_milli_czk: 300_000,
        providers: new Set(["1", "2", "3"]),
        byCode: new Map([["5020098", 3]]),
      },
      {
        year: 2025,
        month: 2,
        category: "insulin_pump",
        person_months: 10, // smallest remaining -> secondary hidden
        quantity: 10,
        reimbursement_milli_czk: 1_000_000,
        providers: new Set(["1", "2", "3"]),
        byCode: new Map([["5020098", 10]]),
      },
      {
        year: 2025,
        month: 3,
        category: "insulin_pump",
        person_months: 25,
        quantity: 25,
        reimbursement_milli_czk: 2_500_000,
        providers: new Set(["1", "2", "3"]),
        byCode: new Map([["5020098", 25]]),
      },
      {
        year: 2025,
        month: 1,
        category: "cgm_sensor",
        person_months: 50,
        quantity: 120,
        reimbursement_milli_czk: 180_000,
        providers: new Set(["1", "2"]), // < 3 providers -> hidden
        byCode: new Map([["5016549", 50]]),
      },
      {
        year: 2025,
        month: 2,
        category: "cgm_sensor",
        person_months: 60,
        quantity: 140,
        reimbursement_milli_czk: 210_000,
        providers: new Set(["1", "2", "3"]),
        byCode: new Map([["5016549", 60]]),
      },
    ],
  });

  const nr30 = rows.find((r) => r.source_scope === "all_diagnoses_nr0430")!;
  assert.equal(nr30.year_month, "2025-12");
  assert.equal(nr30.packages, 10.06);
  assert.equal(nr30.reimbursement_czk, 1234.56);
  assert.equal(nr30.person_months, null);

  const m1 = rows.find(
    (r) => r.source_scope === "e10_nr0468" && r.category === "insulin_pump" && r.month === 1
  )!;
  const m2 = rows.find(
    (r) => r.source_scope === "e10_nr0468" && r.category === "insulin_pump" && r.month === 2
  )!;
  const m3 = rows.find(
    (r) => r.source_scope === "e10_nr0468" && r.category === "insulin_pump" && r.month === 3
  )!;
  assert.equal(m1.suppression_flag, "primary");
  assert.equal(m1.person_months, null);
  assert.equal(m2.suppression_flag, "primary");
  assert.equal(m2.person_months, null);
  assert.equal(m3.suppression_flag, "none");
  assert.equal(m3.person_months, 25);
  assert.equal(m3.reimbursement_czk, 2500);
});

test("published t1d-devices-monthly reconciles 1:1 with t1d-devices-by-insurer annual totals (#15)", async () => {
  const outDir = path.join(process.cwd(), "data", "processed");
  const monthlyDoc = JSON.parse(
    await readFile(path.join(outDir, "t1d-devices-monthly.json"), "utf8")
  ) as { rows: DeviceMonthlyRow[] };
  const insurerDoc = JSON.parse(
    await readFile(path.join(outDir, "t1d-devices-by-insurer.json"), "utf8")
  ) as { rows: DeviceInsurerRow[] };

  const monthlyByYearCat = new Map<string, number>();
  for (const r of monthlyDoc.rows) {
    if (r.source_scope !== "all_diagnoses_nr0430" || r.reimbursement_czk === null) continue;
    const k = `${r.year}|${r.category}`;
    monthlyByYearCat.set(k, (monthlyByYearCat.get(k) ?? 0) + Math.round(r.reimbursement_czk * 100));
  }
  const insurerByYearCat = new Map<string, number>();
  for (const r of insurerDoc.rows) {
    const k = `${r.year}|${r.category}`;
    insurerByYearCat.set(k, (insurerByYearCat.get(k) ?? 0) + Math.round(r.reimbursement_czk * 100));
  }
  assert.equal(monthlyByYearCat.size, insurerByYearCat.size);
  for (const [k, czk] of insurerByYearCat) {
    assert.equal(monthlyByYearCat.get(k), czk, `annual CZK drift on ${k}`);
  }
});
