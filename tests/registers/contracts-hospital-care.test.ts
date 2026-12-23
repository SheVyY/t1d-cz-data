// Unit tests for the NR-23-01, NR-04-09 and NR-04-38 row schemas and their cross-field checks.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  HospitalCommutingRowSchema,
  HospitalStayRowSchema,
  IntensiveCareRowSchema,
} from "../../src/contracts-hospital-care.ts";

const intensive = {
  year: 2020,
  suppression_flag: "none",
  intensive_cases: 100,
  intensive_days: 100,
  icu_days: 60,
  resuscitation_days: 40,
  pediatric_unit_days: 30,
  mean_intensive_days: 1,
  youth_0_19_cases: 25,
  youth_0_19_mean_intensive_days: 1,
  young_adult_20_39_cases: 25,
  young_adult_20_39_mean_intensive_days: 1,
  adult_40_59_cases: 25,
  adult_40_59_mean_intensive_days: 1,
  senior_60_plus_cases: 25,
  senior_60_plus_mean_intensive_days: 1,
};

const stay = {
  year: 2020,
  hospital_type: "all",
  hospital_type_label_cs: "Všechna zařízení akutní lůžkové péče",
  suppression_flag: "none",
  acute_cases: 100,
  standard_days: 800,
  icu_days: 200,
  total_bed_days: 1000,
  mean_length_of_stay_days: 10,
  youth_0_19_cases: 25,
  youth_0_19_mean_stay_days: 10,
  young_adult_20_39_cases: 25,
  young_adult_20_39_mean_stay_days: 10,
  adult_40_59_cases: 25,
  adult_40_59_mean_stay_days: 10,
  senior_60_plus_cases: 25,
  senior_60_plus_mean_stay_days: 10,
};

test("IntensiveCareRowSchema accepts a valid row and a fully hidden row", () => {
  assert.doesNotThrow(() => IntensiveCareRowSchema.parse(intensive));
  const hidden = Object.fromEntries(
    Object.entries(intensive).map(([k, v]) => [
      k,
      k === "year" ? v : k === "suppression_flag" ? "primary" : null,
    ])
  );
  assert.doesNotThrow(() => IntensiveCareRowSchema.parse(hidden));
});

test("IntensiveCareRowSchema rejects ICU plus resuscitation days that miss the total", () => {
  assert.throws(
    () => IntensiveCareRowSchema.parse({ ...intensive, icu_days: 61 }),
    /icu_days \+ resuscitation_days must equal intensive_days/
  );
});

test("IntensiveCareRowSchema rejects pediatric days above the total", () => {
  assert.throws(
    () => IntensiveCareRowSchema.parse({ ...intensive, pediatric_unit_days: 101 }),
    /pediatric_unit_days cannot exceed intensive_days/
  );
});

test("IntensiveCareRowSchema rejects small cells and unknown fields", () => {
  assert.throws(() => IntensiveCareRowSchema.parse({ ...intensive, youth_0_19_cases: 3 }));
  assert.throws(() => IntensiveCareRowSchema.parse({ ...intensive, extra: 1 }));
});

test("HospitalStayRowSchema accepts a valid row", () => {
  assert.doesNotThrow(() => HospitalStayRowSchema.parse(stay));
});

test("HospitalStayRowSchema rejects standard plus ICU days that miss the total", () => {
  assert.throws(
    () => HospitalStayRowSchema.parse({ ...stay, standard_days: 801 }),
    /standard_days \+ icu_days must equal total_bed_days/
  );
});

test("HospitalStayRowSchema rejects an unknown hospital type and small cells", () => {
  assert.throws(() => HospitalStayRowSchema.parse({ ...stay, hospital_type: "private" }));
  assert.throws(() => HospitalStayRowSchema.parse({ ...stay, acute_cases: 2 }));
});

test("HospitalCommutingRowSchema rejects sums that do not close and counts of 1 to 4", () => {
  const row = {
    discharge_years: "2021-2025",
    region_code: "CZ020",
    region_name: "Středočeský kraj",
    age_band: "0-19",
    total_cases: 100,
    own_region_cases: 40,
    other_region_cases: 60,
    pct_other_region: 60,
    top_other_region_code: "CZ010",
    top_other_region_name: "Hlavní město Praha",
    top_other_region_cases: 50,
    pct_top_other_region: 50,
  };
  assert.doesNotThrow(() => HospitalCommutingRowSchema.parse(row));
  for (const bad of [
    { own_region_cases: 41 },
    { own_region_cases: 97, other_region_cases: 3, top_other_region_cases: null },
    { top_other_region_cases: 61 },
    { top_other_region_code: "CZ020" },
  ]) {
    assert.throws(() => HospitalCommutingRowSchema.parse({ ...row, ...bad }), JSON.stringify(bad));
  }
});
