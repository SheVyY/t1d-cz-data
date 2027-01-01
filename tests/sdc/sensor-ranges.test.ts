// The sensor group audit and its protection, on invented counts.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { NdrTrendSdcRow } from "../../src/sdc.ts";
import { closeRangeLeaks, rangeUnits } from "../../src/uzis-ndr-range-protect.ts";
import { SensorGroupAudit } from "../../src/uzis-ndr-sensor-groups.ts";
import { protectSensorRanges } from "../../src/uzis-ndr-sensor-tables.ts";
import { NESTED_PAIRS } from "../../src/uzis-ndr-sex-audit.ts";
import { buildEquations, cellKey, NdrCellBook } from "../../src/uzis-ndr-sex-cells.ts";

const INNER = "youth_0_19_insulin_only";
const OUTER = "youth_0_19";
const counts = (patients: number, cgm: number, fgm: number, any: number) => ({
  patients,
  with_insulin: patients,
  with_pump: 10,
  with_cgm: cgm,
  with_fgm: fgm,
  with_any_sensor: any,
  deaths_in_year: 0,
});
// Inner: 5 use both sensors and 7 only FGM, so the outer CGM count is bounded to 1 to 3 above it.
const RAW = { [INNER]: counts(30, 10, 12, 17), [OUTER]: counts(40, 12, 14, 20) };
const HIDDEN = `T|2020|${OUTER}|all|with_cgm`;

function setup() {
  const book = new NdrCellBook();
  for (const [cohort, row] of Object.entries(RAW)) {
    book.addRaw("T", `2020|${cohort}`, "all", row);
    book.publish("T", `2020|${cohort}`, "all", row);
  }
  book.published.set(HIDDEN, null);
  const { equations } = buildEquations(book, { latestYear: 2020, onsetWindow: null });
  const audit = new SensorGroupAudit({ book, equations, pairs: NESTED_PAIRS, sexes: ["all"] });
  return { book, audit };
}

test("the audit finds a difference that only the sensor groups bound", () => {
  const { book, audit } = setup();
  assert.deepEqual(audit.guardedYears(), ["2020"]);
  const labels = audit.leaks("2020", book.published).map((leak) => leak.label);
  assert.ok(labels.includes(`T|2020|${OUTER}-${INNER}|all|with_cgm`));
});

test("range units cover each column and the whole row under patients", () => {
  const { book } = setup();
  const units = rangeUnits(book, ["all"]).filter((unit) => unit.cohort === OUTER);
  assert.deepEqual(units.map((unit) => unit.col).sort(), [
    "patients",
    "with_any_sensor",
    "with_cgm",
    "with_fgm",
    "with_pump",
  ]);
  const whole = units.find((unit) => unit.col === "patients")!;
  assert.ok(whole.keys.includes(cellKey("T", `2020|${OUTER}`, "all", "deaths_in_year")));
});

test("protection closes every leak with cells outside the primary cohort, none to spare", () => {
  const { book, audit } = setup();
  const units = closeRangeLeaks(audit, book.published, rangeUnits(book, ["all"]));
  assert.ok(units.length > 0);
  assert.ok(units.every((unit) => unit.cohort === OUTER));
  assert.deepEqual(audit.leaks("2020", book.published), []);
  for (const unit of units) {
    const values = new Map(book.published);
    for (const key of unit.keys) values.set(key, book.rawOf(key));
    assert.ok(audit.leaks("2020", values).length > 0);
  }
});

test("leaks known from other tables are left alone, and an unclosable one stops the build", () => {
  const { book, audit } = setup();
  const known = new Set(audit.leaks("2020", book.published).map((leak) => leak.label));
  assert.deepEqual(closeRangeLeaks(audit, book.published, [], known), []);
  assert.throws(() => closeRangeLeaks(audit, book.published, []), /zůstává mezi 1 a 4/);
});

test("the all-sex rows are blanked together with their shares", () => {
  const trends = Object.entries(RAW).map(([cohort, row]) => ({
    ...row,
    year: 2020,
    cohort,
    with_cgm: cohort === OUTER ? null : row.with_cgm,
    pct_any_sensor: 50,
  })) as unknown as NdrTrendSdcRow[];
  const raw = new Map(
    Object.entries(RAW).map(([cohort, row]) => [cohort, { ...row, year: 2020, cohort }])
  );
  const chosen = protectSensorRanges(
    { trends, regions: [] },
    { trends: raw as never, regions: new Map(), latestYear: 2020 }
  );
  assert.ok(chosen > 0);
  const [inner, outer] = trends as unknown as Record<string, unknown>[];
  assert.equal(inner!.with_fgm, 12);
  assert.ok([outer!.with_fgm, outer!.with_any_sensor, outer!.patients].includes(null));
  if (outer!.with_any_sensor === null) assert.equal(outer!.pct_any_sensor, null);
});

test("releasing a redundant unit keeps the cells a kept unit shares with it", () => {
  const unit = (col: string, keys: string[], weight: number) => ({
    year: "2020",
    region: "",
    cohort: OUTER,
    col,
    keys,
    weight,
  });
  const values = new Map<string, number | null>([
    ["a", 7],
    ["b", 8],
  ]);
  // The first pick is the sensor column; only the whole row, which shares it, closes the leak.
  const audit = {
    guardedYears: () => ["2020"],
    leaks: () =>
      values.get("b") === null ? [] : [{ year: "2020", region: "", col: "with_cgm", label: "x" }],
  } as unknown as SensorGroupAudit;
  const column = unit("with_cgm", ["a"], 1);
  const row = unit("patients", ["a", "b"], 2);
  const chosen = closeRangeLeaks(audit, values, [column, row]);
  assert.deepEqual(chosen, [row]);
  assert.equal(values.get("a"), null);
});
