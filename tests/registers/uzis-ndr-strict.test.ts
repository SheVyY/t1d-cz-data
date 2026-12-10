import assert from "node:assert/strict";
import { test } from "node:test";
import {
  finalizeStrictInsulinOnlyRows,
  isStrictHistory,
  MAX_DENSE_PATIENT_ID,
  StrictInsulinOnlyAccumulator,
  type RawStrictBucket,
} from "../../src/uzis-ndr-strict.ts";

test("isStrictHistory enforces never non-insulin and insulin start within one year of first record", () => {
  assert.equal(isStrictHistory(2015, 2015, false), true);
  assert.equal(isStrictHistory(2015, 2016, false), true);
  assert.equal(isStrictHistory(2015, 2017, false), false, "2-year delay fails strict rule");
  assert.equal(isStrictHistory(2015, 2015, true), false, "any non-insulin year fails strict rule");
  assert.equal(isStrictHistory(2015, 0, false), false, "never on insulin fails strict rule");
});

test("StrictInsulinOnlyAccumulator tracks multi-year history, excludes non-insulin & delayed start, and sets prior_history_years", () => {
  const acc = new StrictInsulinOnlyAccumulator();
  // 6 strict youth (male) in 2020 and 2021
  for (let pid = 1; pid <= 6; pid++) {
    acc.add(pid, 2020, { from: 10, to: 10 }, 1, true, false);
    acc.add(pid, 2021, { from: 11, to: 11 }, 1, true, false);
  }
  // 6 strict youth (female) in 2020 and 2021
  for (let pid = 7; pid <= 12; pid++) {
    acc.add(pid, 2020, { from: 10, to: 10 }, 2, true, false);
    acc.add(pid, 2021, { from: 11, to: 11 }, 2, true, false);
  }
  // 6 adults who took insulin-only in 2020 but added non-insulin in 2021: excluded from strict in BOTH years
  for (let pid = 13; pid <= 18; pid++) {
    acc.add(pid, 2020, { from: 30, to: 30 }, 1, true, false);
    acc.add(pid, 2021, { from: 31, to: 31 }, 1, true, true);
  }
  // 6 adults with 2-year delay before insulin (2019 no drug, 2021 insulin-only): excluded from strict
  for (let pid = 19; pid <= 24; pid++) {
    acc.add(pid, 2019, { from: 45, to: 45 }, 2, false, false);
    acc.add(pid, 2021, { from: 47, to: 47 }, 2, true, false);
  }
  // 6 adults with 1-year delay (2020 no drug, 2021 insulin-only): included in strict for 2021
  for (let pid = 25; pid <= 30; pid++) {
    acc.add(pid, 2020, { from: 25, to: 25 }, 2, false, false);
    acc.add(pid, 2021, { from: 26, to: 26 }, 2, true, false);
  }

  const rows = acc.finalize();
  const find = (year: number, age_band: string, sex: string) =>
    rows.find((r) => r.year === year && r.age_band === age_band && r.sex === sex);

  const y2020All = find(2020, "all", "all")!;
  assert.equal(y2020All.prior_history_years, 1);
  assert.equal(
    y2020All.patients,
    12,
    "only the 12 youth stay strict once adults 13-18 take A10B in 2021"
  );
  assert.equal(y2020All.insulin_only_patients, 18);
  assert.equal(y2020All.all_dm_patients, 24);

  const y2021All = find(2021, "all", "all")!;
  assert.equal(y2021All.prior_history_years, 2);
  assert.equal(y2021All.patients, 18, "12 youth + 6 1-year-delay adults");
  assert.equal(y2021All.insulin_only_patients, 24, "12 youth + 6 1-year-delay + 6 2-year-delay");
  assert.equal(y2021All.all_dm_patients, 30);

  assert.throws(
    () => acc.add(MAX_DENSE_PATIENT_ID + 1, 2025, { from: 10, to: 10 }, 1, true, false),
    /překračuje/
  );
});

test("finalizeStrictInsulinOnlyRows enforces < 5 SDC on primary cells, nested differences, sex pairs and nested band subsets", () => {
  const mk = (
    age_band: RawStrictBucket["age_band"],
    sex: RawStrictBucket["sex"],
    patients: number,
    insulin_only_patients: number,
    all_dm_patients: number
  ): RawStrictBucket => ({
    year: 2025,
    age_band,
    sex,
    patients,
    insulin_only_patients,
    all_dm_patients,
  });

  // Band 0-19 has insulin_only_patients = 3 (< 5) -> nested subset [0-19, 20-39] must also hide 20-39 insulin_only_patients!
  // Band 40-59 has difference insulin_only - patients = 2 (< 5) -> hides patients in 40-59, plus a second band to protect the total!
  const raw: RawStrictBucket[] = [
    mk("all", "all", 100, 120, 300),
    mk("all", "male", 50, 60, 150),
    mk("all", "female", 50, 60, 150),

    mk("0-19", "all", 0, 3, 20),
    mk("0-19", "male", 0, 2, 10),
    mk("0-19", "female", 0, 1, 10),

    mk("20-39", "all", 20, 27, 80),
    mk("20-39", "male", 10, 13, 40),
    mk("20-39", "female", 10, 14, 40),

    mk("40-59", "all", 30, 32, 100), // diff 2 (< 5) -> patients hidden
    mk("40-59", "male", 15, 16, 50),
    mk("40-59", "female", 15, 16, 50),

    mk("60+", "all", 50, 58, 100),
    mk("60+", "male", 25, 29, 50),
    mk("60+", "female", 25, 29, 50),
  ];

  const rows = finalizeStrictInsulinOnlyRows(raw);
  const at = (age_band: string, sex: string) =>
    rows.find((r) => r.age_band === age_band && r.sex === sex)!;

  // 0-19 has insulin_only_patients = 3 (< 5) -> nested subset [0-19, 20-39] hides 20-39
  // insulin_only_patients AND diff (3 - 0 = 3 < 5) hides 0-19 patients too.
  assert.equal(at("0-19", "all").insulin_only_patients, null);
  assert.equal(at("20-39", "all").insulin_only_patients, null);
  assert.equal(at("0-19", "all").patients, null);
  assert.equal(at("40-59", "all").patients, null);
  assert.equal(at("40-59", "all").share_of_all_dm_pct, null);

  // Separate check: when 0-19 has 0 insulin_only & 0 strict (zero is never masked), a single
  // hidden 40-59 strict count (diff = 2 < 5) forces complementary suppression on 20-39 (smallest non-zero).
  const singleHidden: RawStrictBucket[] = [
    mk("all", "all", 100, 117, 300),
    mk("all", "male", 50, 58, 150),
    mk("all", "female", 50, 59, 150),
    mk("0-19", "all", 0, 0, 20),
    mk("0-19", "male", 0, 0, 10),
    mk("0-19", "female", 0, 0, 10),
    mk("20-39", "all", 20, 27, 80),
    mk("20-39", "male", 10, 13, 40),
    mk("20-39", "female", 10, 14, 40),
    mk("40-59", "all", 30, 32, 100),
    mk("40-59", "male", 15, 16, 50),
    mk("40-59", "female", 15, 16, 50),
    mk("60+", "all", 50, 58, 100),
    mk("60+", "male", 25, 29, 50),
    mk("60+", "female", 25, 29, 50),
  ];
  const rows2 = finalizeStrictInsulinOnlyRows(singleHidden);
  const at2 = (age_band: string, sex: string) =>
    rows2.find((r) => r.age_band === age_band && r.sex === sex)!;
  assert.equal(at2("0-19", "all").patients, 0);
  assert.equal(at2("40-59", "all").patients, null);
  assert.equal(at2("20-39", "all").patients, null);

  // No published count anywhere may be 1..4
  for (const r of [...rows, ...rows2]) {
    for (const v of [r.patients, r.insulin_only_patients, r.all_dm_patients]) {
      assert.ok(
        v === null || v === 0 || v >= 5,
        `leaked small cell ${v} in ${r.age_band}/${r.sex}`
      );
    }
  }
});
