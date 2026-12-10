// Unit tests for UZIS NR-04-09 acute E10 hospital stays by hospital type and its < 5 SDC.
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { gzipSync } from "node:zlib";
import {
  aggregateUzisHospitalStay,
  buildHospitalStayRows,
  closeTriangle,
  emptyStayAcc,
  type StayAcc,
} from "../../src/uzis-hospital-stay.ts";

type Quad = [number, number, number, number];
const acc = (
  cases: number,
  standardDays: number,
  icuDays: number,
  bandCases: Quad,
  bandDays: Quad
): StayAcc => ({
  cases,
  standardDays,
  icuDays,
  bandCases,
  bandDays,
});

test("emptyStayAcc starts at zero with independent arrays", () => {
  const a = emptyStayAcc();
  a.bandDays[3] = 9;
  assert.equal(emptyStayAcc().bandDays[3], 0);
  assert.equal(a.cases, 0);
});

test("closeTriangle does nothing unless exactly one cell is hidden", () => {
  const none: [boolean, boolean, boolean] = [false, false, false];
  assert.equal(closeTriangle(none, [1, 2, 3]), false);
  assert.deepEqual(none, [false, false, false]);
  const two: [boolean, boolean, boolean] = [false, true, true];
  assert.equal(closeTriangle(two, [1, 2, 3]), false);
  assert.deepEqual(two, [false, true, true]);
});

test("closeTriangle hides the smaller part when the total is hidden", () => {
  const a: [boolean, boolean, boolean] = [true, false, false];
  assert.equal(closeTriangle(a, [100, 10, 20]), true);
  assert.deepEqual(a, [true, true, false]);
  const b: [boolean, boolean, boolean] = [true, false, false];
  closeTriangle(b, [100, 30, 20]);
  assert.deepEqual(b, [true, false, true]);
});

test("closeTriangle hides the other part when one part is hidden", () => {
  const faculty: [boolean, boolean, boolean] = [false, true, false];
  closeTriangle(faculty, [1, 1, 1]);
  assert.deepEqual(faculty, [false, true, true]);
  const other: [boolean, boolean, boolean] = [false, false, true];
  closeTriangle(other, [1, 1, 1]);
  assert.deepEqual(other, [false, true, true]);
});

test("buildHospitalStayRows returns all, faculty and other rows without suppression", () => {
  const part = () => acc(50, 400, 100, [10, 10, 15, 15], [100, 100, 150, 150]);
  const all = acc(100, 800, 200, [20, 20, 30, 30], [200, 200, 300, 300]);
  const rows = buildHospitalStayRows(2020, [all, part(), part()]);
  assert.deepEqual(
    rows.map((r) => r.hospital_type),
    ["all", "faculty", "other"]
  );
  for (const r of rows) {
    assert.equal(r.year, 2020);
    assert.equal(r.suppression_flag, "none");
    assert.equal(r.mean_length_of_stay_days, 10);
    assert.equal(r.youth_0_19_mean_stay_days, 10);
  }
  assert.equal(rows[0]!.hospital_type_label_cs, "Všechna zařízení akutní lůžkové péče");
  assert.equal(rows[0]!.acute_cases, 100);
  assert.equal(rows[0]!.total_bed_days, 1000);
  assert.equal(rows[1]!.standard_days, 400);
  assert.equal(rows[1]!.icu_days, 100);
});

test("buildHospitalStayRows hides the other type too when one type has fewer than 5 cases", () => {
  const faculty = acc(3, 20, 10, [1, 1, 1, 0], [10, 10, 10, 0]);
  const other = acc(97, 500, 70, [25, 25, 25, 22], [150, 150, 150, 120]);
  const all = acc(100, 520, 80, [26, 26, 26, 22], [160, 160, 160, 120]);
  const rows = buildHospitalStayRows(2020, [all, faculty, other]);
  assert.equal(rows[0]!.suppression_flag, "none");
  for (const r of [rows[1]!, rows[2]!]) {
    assert.equal(r.suppression_flag, "primary");
    assert.equal(r.acute_cases, null);
    assert.equal(r.standard_days, null);
    assert.equal(r.icu_days, null);
    assert.equal(r.total_bed_days, null);
    assert.equal(r.mean_length_of_stay_days, null);
    assert.equal(r.youth_0_19_cases, null);
    assert.equal(r.youth_0_19_mean_stay_days, null);
  }
});

test("buildHospitalStayRows flags partial when the standard and ICU split is hidden", () => {
  const bands = (): [Quad, Quad] => [
    [10, 10, 15, 15],
    [20, 20, 30, 30],
  ];
  const faculty = acc(50, 3, 97, ...bands());
  const other = acc(50, 90, 10, ...bands());
  const all = acc(100, 93, 107, [20, 20, 30, 30], [40, 40, 60, 60]);
  const rows = buildHospitalStayRows(2020, [all, faculty, other]);
  assert.equal(rows[0]!.suppression_flag, "none");
  assert.equal(rows[0]!.standard_days, 93);
  for (const r of [rows[1]!, rows[2]!]) {
    assert.equal(r.suppression_flag, "partial");
    assert.equal(r.standard_days, null);
    assert.equal(r.icu_days, null);
    assert.equal(r.total_bed_days, 100);
    assert.equal(r.mean_length_of_stay_days, 2);
  }
});

test("buildHospitalStayRows closes the band triangle across hospital types", () => {
  const faculty = acc(50, 70, 30, [3, 17, 15, 15], [6, 34, 30, 30]);
  const other = acc(50, 70, 30, [17, 13, 10, 10], [34, 26, 20, 20]);
  const all = acc(100, 140, 60, [20, 30, 25, 25], [40, 60, 50, 50]);
  const rows = buildHospitalStayRows(2020, [all, faculty, other]);
  assert.equal(rows[0]!.suppression_flag, "none");
  assert.equal(rows[0]!.youth_0_19_cases, 20);
  const [, f, o] = rows;
  for (const r of [f!, o!]) {
    assert.equal(r.suppression_flag, "partial");
    assert.equal(r.youth_0_19_cases, null);
    assert.equal(r.youth_0_19_mean_stay_days, null);
    assert.equal(r.adult_40_59_cases, null);
    assert.equal(r.young_adult_20_39_mean_stay_days, 2);
    assert.equal(r.senior_60_plus_mean_stay_days, 2);
  }
  assert.equal(f!.young_adult_20_39_cases, 17);
  assert.equal(o!.young_adult_20_39_cases, 13);
});

async function withGz<T>(csv: string, run: (file: string) => Promise<T>): Promise<T> {
  const dir = await mkdtemp(path.join(os.tmpdir(), "t1d-nr0409-"));
  try {
    const file = path.join(dir, "uzis-nr-04-09.csv.gz");
    await writeFile(file, gzipSync(csv));
    return await run(file);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

test("aggregateUzisHospitalStay maps type 1 to faculty, types 2 and 3 to other", async () => {
  const csv = [
    '"rok","vek_kod","typ_icz","zdg","pocet_hosp","sum_od_standard","sum_od_jip"',
    '2020,66000019,1,"E10",20,100,10',
    '2020,66040059,2,"E10",30,200,20',
    '2020,66040059,3,"E10",10,50,0',
    '2020,66040059,1,"E11",40,999,99',
    '2020,66000019,1,"E10",0,999,99',
  ].join("\n");
  const res = await withGz(csv, aggregateUzisHospitalStay);
  assert.equal(res.rowsScanned, 5);
  assert.equal(res.e10RowsMatched, 3);
  assert.deepEqual(res.years, [2020]);
  assert.equal(res.rows.length, 3);
  const [all, faculty, other] = res.rows;
  assert.equal(all!.acute_cases, 60);
  assert.equal(all!.standard_days, 350);
  assert.equal(all!.icu_days, 30);
  assert.equal(all!.total_bed_days, 380);
  assert.equal(all!.mean_length_of_stay_days, 6.3);
  assert.equal(faculty!.hospital_type, "faculty");
  assert.equal(faculty!.acute_cases, 20);
  assert.equal(faculty!.mean_length_of_stay_days, 5.5);
  assert.equal(faculty!.youth_0_19_mean_stay_days, 5.5);
  assert.equal(faculty!.adult_40_59_mean_stay_days, null);
  assert.equal(other!.hospital_type, "other");
  assert.equal(other!.acute_cases, 40);
  assert.equal(other!.mean_length_of_stay_days, 6.8);
  assert.equal(other!.adult_40_59_cases, 40);
  for (const r of res.rows) assert.equal(r.suppression_flag, "none");
});

test("aggregateUzisHospitalStay throws when a required header is missing", async () => {
  const csv = [
    '"rok","vek_kod","typ_icz","zdg","pocet_hosp","sum_od_standard"',
    '2020,1,1,"E10",1,1',
  ].join("\n");
  await assert.rejects(withGz(csv, aggregateUzisHospitalStay), /sum_od_jip/);
});
