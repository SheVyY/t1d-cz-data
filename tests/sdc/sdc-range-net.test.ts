// The published trend and region tables, read by the range net, and the net itself on invented rows.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import type { Row } from "./sdc-net.ts";
import { findExactLeaks } from "./sdc-lp-net.ts";
import { buildRangeModel, findRangeLeaks, type RangeTables } from "./sdc-range-net.ts";

const read = (name: string) =>
  JSON.parse(readFileSync(path.join(process.cwd(), "data", "processed", `${name}.json`), "utf8"))
    .rows as Row[];

const published: RangeTables = {
  national: read("t1d-ndr-trends"),
  regions: read("t1d-ndr-by-region"),
  nationalBySex: read("t1d-ndr-trends-by-sex"),
  regionsBySex: read("t1d-ndr-by-region-sex"),
};

test("no hidden count or nested difference of the NDR tables is bounded to 1 to 4", () => {
  assert.deepEqual(findRangeLeaks(published), []);
});

test("an exact solver finds no such count either", () => {
  // No relation crosses years, so each year is solved alone and stays fast.
  for (const year of new Set(published.national.map((r) => r.year))) {
    const ofYear = (rows: readonly Row[]) => rows.filter((r) => r.year === year);
    const model = buildRangeModel({
      national: ofYear(published.national),
      regions: ofYear(published.regions),
      nationalBySex: ofYear(published.nationalBySex),
      regionsBySex: ofYear(published.regionsBySex),
    });
    assert.ok(model.targets.length > 0);
    assert.deepEqual(findExactLeaks(model), [], String(year));
  }
});

const row = (cohort: string, patients: number, cgm: number | null, fgm: number, any: number) =>
  ({
    year: 2020,
    cohort,
    patients,
    with_pump: 10,
    with_cgm: cgm,
    with_fgm: fgm,
    with_any_sensor: any,
  }) as Row;
const tables = (rows: Row[]) => ({
  national: rows,
  regions: [],
  nationalBySex: [],
  regionsBySex: [],
});
const inner = "youth_0_19_insulin_only";

test("both nets see a hidden count narrowed by the people who use both sensors", () => {
  // Inner: 10 + 12 - 17 = 5 use both and 7 only FGM. Outer: 20 - 14 = 6 use only CGM and 5 to 7
  // use both, so its hidden CGM count is 11 to 13, 1 to 3 above the inner one.
  const narrow = tables([row(inner, 30, 10, 12, 17), row("youth_0_19", 40, null, 14, 20)]);
  const key = "2020|CZ|youth_0_19-youth_0_19_insulin_only|all|with_cgm";
  assert.ok(findRangeLeaks(narrow).includes(key));
  assert.ok(findExactLeaks(buildRangeModel(narrow)).includes(key));
});

test("the net passes rows whose differences stay open", () => {
  assert.deepEqual(
    findRangeLeaks(tables([row(inner, 30, 10, 5, 12), row("youth_0_19", 60, null, 14, 28)])),
    []
  );
});
