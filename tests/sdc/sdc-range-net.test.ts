// The published trend and region tables, read by the range net, and the net itself on invented rows.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import type { Row } from "./sdc-net.ts";
import { findRangeLeaks } from "./sdc-range-net.ts";

const read = (name: string) =>
  JSON.parse(readFileSync(path.join(process.cwd(), "data", "processed", `${name}.json`), "utf8"))
    .rows as Row[];

test("no nested cohort difference of the NDR tables is bounded to 1 to 4", () => {
  assert.deepEqual(
    findRangeLeaks({
      national: read("t1d-ndr-trends"),
      regions: read("t1d-ndr-by-region"),
      nationalBySex: read("t1d-ndr-trends-by-sex"),
      regionsBySex: read("t1d-ndr-by-region-sex"),
    }),
    []
  );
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

test("the net sees a hidden count narrowed by the people who use both sensors", () => {
  // Inner: 10 + 12 - 17 = 5 use both and 7 only FGM. Outer: 20 - 14 = 6 use only CGM and 5 to 7
  // use both, so its hidden CGM count is 11 to 13, 1 to 3 above the inner one.
  const leaks = findRangeLeaks(
    tables([row(inner, 30, 10, 12, 17), row("youth_0_19", 40, null, 14, 20)])
  );
  assert.ok(leaks.includes("2020|CZ|youth_0_19-youth_0_19_insulin_only|all|with_cgm"));
});

test("the net passes rows whose differences stay open", () => {
  assert.deepEqual(
    findRangeLeaks(tables([row(inner, 30, 10, 5, 12), row("youth_0_19", 60, null, 14, 28)])),
    []
  );
});
