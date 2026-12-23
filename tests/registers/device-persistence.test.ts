// Years without a reimbursed pump or sensor after the first one (#3): who is counted and hidden.
import assert from "node:assert/strict";
import { test } from "node:test";
import { NdrDevicePersistenceRowSchema } from "../../src/contracts.ts";
import {
  DevicePersistenceAccumulator,
  finalizePersistenceRows,
  type RawPersistenceCell,
} from "../../src/uzis-ndr-persistence.ts";

const YEARS = Array.from({ length: 16 }, (_, i) => 2010 + i);
const age = (n: number) => ({ from: n, to: n });
type Person = {
  from: number;
  to: number;
  pump?: number[];
  sensor?: number[];
  insulinOnly?: boolean;
};

function rawOf(people: Person[], isStrict: (pid: number) => boolean = () => true) {
  const acc = new DevicePersistenceAccumulator();
  people.forEach((p, i) => {
    for (let year = p.from; year <= p.to; year++) {
      acc.add(i + 1, year, age(30), 1, p.insulinOnly ?? true, {
        pump: p.pump?.includes(year) ?? false,
        sensor: p.sensor?.includes(year) ?? false,
      });
    }
  });
  return acc.raw(YEARS, isStrict);
}
const total = (raw: RawPersistenceCell[], device: string, start: string, k: number) => {
  const c = raw.find(
    (r) =>
      r.device === device &&
      r.start_years === start &&
      r.years_since_start === k &&
      r.age_band === "all" &&
      r.sex === "all"
  )!;
  return [c.followed, c.without];
};

test("a gap counts in its own year only, and a return is not a gap", () => {
  const raw = rawOf([
    { from: 2010, to: 2025, pump: [2014, 2015, 2017] },
    { from: 2010, to: 2025, pump: [2014, 2015, 2016, 2017] },
  ]);
  assert.deepEqual(total(raw, "pump", "2013-2018", 1), [2, 0]);
  assert.deepEqual(total(raw, "pump", "2013-2018", 2), [2, 1]);
  assert.deepEqual(total(raw, "pump", "2013-2018", 3), [2, 0]);
});

test("washout, missing records, other medicines and late starts stay out", () => {
  const raw = rawOf(
    [
      { from: 2010, to: 2025, pump: [2012, 2014] }, // first payment inside the washout
      { from: 2010, to: 2016, pump: [2014] }, // left the register before the third year
      { from: 2010, to: 2025, pump: [2014], insulinOnly: false },
      { from: 2010, to: 2025, pump: [2014] }, // not in the strict cohort
      { from: 2010, to: 2025, pump: [2023] }, // three years have not passed
    ],
    (pid) => pid !== 4
  );
  for (const start of ["2013-2018", "2019-2022"]) {
    assert.deepEqual(total(raw, "pump", start, 1), [0, 0]);
  }
});

test("the first year is the earliest one even when rows come out of order", () => {
  const acc = new DevicePersistenceAccumulator();
  for (const year of [2022, 2020, 2019, 2021]) {
    acc.add(1, year, age(year - 2000), 2, true, { pump: false, sensor: year !== 2021 });
  }
  const raw = acc.raw(YEARS, () => true);
  assert.deepEqual(total(raw, "sensor", "2019-2022", 2), [1, 1]);
  const young = raw.filter((r) => r.age_band === "0-19" && r.sex === "female" && r.followed === 1);
  assert.equal(young.length, 3);
});

const cell = (
  age_band: RawPersistenceCell["age_band"],
  sex: RawPersistenceCell["sex"],
  followed: number,
  without: number
): RawPersistenceCell => ({
  device: "pump",
  start_years: "2019-2022",
  years_since_start: 1,
  age_band,
  sex,
  followed,
  without,
});

test("a small count is hidden together with cells that would give it away", () => {
  // Only men 40+ are small (3). Every line through a hidden cell needs a second hidden one.
  const rows = finalizePersistenceRows([
    cell("all", "all", 600, 63),
    cell("all", "male", 300, 28),
    cell("all", "female", 300, 35),
    cell("0-19", "all", 200, 20),
    cell("0-19", "male", 100, 10),
    cell("0-19", "female", 100, 10),
    cell("20-39", "all", 200, 30),
    cell("20-39", "male", 100, 15),
    cell("20-39", "female", 100, 15),
    cell("40+", "all", 200, 13),
    cell("40+", "male", 100, 3),
    cell("40+", "female", 100, 10),
  ]);
  for (const row of rows) NdrDevicePersistenceRowSchema.parse(row);
  const hidden = (r: (typeof rows)[number]) => r.without_device === null;
  assert.ok(hidden(rows.find((r) => r.age_band === "40+" && r.sex === "male")!));
  for (const key of ["age_band", "sex"] as const) {
    for (const value of new Set(rows.map((r) => r[key]))) {
      assert.notEqual(
        rows.filter((r) => r[key] === value && hidden(r)).length,
        1,
        `${key} ${value}`
      );
    }
  }
  const open = rows.find((r) => r.age_band === "all" && r.sex === "all")!;
  assert.equal(open.pct_without_device, 10.5);
});

test("a group of fewer than five people stops the build", () => {
  assert.throws(() => finalizePersistenceRows([cell("all", "all", 4, 0)]), /méně než 5/);
});
