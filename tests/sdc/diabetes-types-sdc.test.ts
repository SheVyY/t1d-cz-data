// Rare diabetes categories (E12, P70) reach 1-4 patients a year in outpatient procedures;
// t1d-diabetes-types-overview must suppress every 1-4 count consistently across all columns (#216).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { SMALL_CELL_THRESHOLD } from "../../src/regions.ts";
import {
  mergeDiabetesTypeOverview,
  type DiabetesTypeOverviewRow,
  type HospTypeCounts,
  type ProcTypeCounts,
} from "../../src/uzis-diabetes-types.ts";

test("mergeDiabetesTypeOverview suppresses 1 to 4 outpatient and inpatient counts", () => {
  const procMap = new Map<string, ProcTypeCounts>([
    ["2025|E12", { p13022: 12, p13021: 3, p13081: 2, p81449: 0 }],
    ["2025|P70", { p13022: 1, p13021: 4, p13081: 1, p81449: 2 }],
    ["2025|E10", { p13022: 50000, p13021: 4000, p13081: 6000, p81449: 45000 }],
  ]);
  const hospMap = new Map<string, HospTypeCounts>([
    ["2025|E12", { total: 4, urgent: 2 }],
    ["2025|P70", { total: 0, urgent: 0 }],
    ["2025|E10", { total: 3500, urgent: 1200 }],
  ]);

  const rows = mergeDiabetesTypeOverview(procMap, [2025], hospMap, [2025]);
  const e12 = rows.find((r) => r.icd10_code === "E12")!;
  assert.equal(e12.outpatient_diab_patients_13022, 12);
  assert.equal(e12.outpatient_complex_patients_13021, null);
  assert.equal(e12.pump_care_patients_13081, null);
  assert.equal(e12.hba1c_lab_patients_81449, 0);
  assert.equal(e12.hospitalizations_total, null);
  assert.equal(e12.suppression_flag, "partial");

  const p70 = rows.find((r) => r.icd10_code === "P70")!;
  assert.equal(p70.outpatient_diab_patients_13022, null);
  assert.equal(p70.outpatient_complex_patients_13021, null);
  assert.equal(p70.pump_care_patients_13081, null);
  assert.equal(p70.hba1c_lab_patients_81449, null);
  assert.equal(p70.suppression_flag, "primary");

  const e10 = rows.find((r) => r.icd10_code === "E10")!;
  assert.equal(e10.suppression_flag, "none");
  assert.equal(e10.outpatient_diab_patients_13022, 50000);
});

test("published t1d-diabetes-types-overview contains zero counts of 1 to 4 across all columns", () => {
  const data = JSON.parse(
    readFileSync(
      new URL("../../data/processed/t1d-diabetes-types-overview.json", import.meta.url),
      "utf8"
    )
  ) as { rows: DiabetesTypeOverviewRow[] };
  assert.ok(data.rows.length >= 28);
  const cols = [
    "outpatient_diab_patients_13022",
    "outpatient_complex_patients_13021",
    "pump_care_patients_13081",
    "hba1c_lab_patients_81449",
    "hospitalizations_total",
    "hospitalizations_urgent",
  ] as const;
  for (const r of data.rows) {
    assert.ok(["none", "partial", "primary"].includes(r.suppression_flag));
    for (const c of cols) {
      const v = r[c];
      assert.ok(
        v === null || v === 0 || v >= SMALL_CELL_THRESHOLD,
        `${r.year} ${r.icd10_code} ${c} leaks small count ${v}`
      );
    }
  }
});
