import assert from "node:assert/strict";
import { test } from "node:test";
import { attachWilsonConfidenceIntervals } from "../../src/stats.ts";
import type { NdrSexStratum } from "../../src/uzis-ndr-demographics.ts";
import { finalizeYouthOnsetRows, type RawOnsetBucket } from "../../src/uzis-ndr-onset.ts";
import {
  finalizeTrendRows,
  NdrRowAccumulator,
  protectRegionRows,
} from "../../src/uzis-ndr-rows.ts";
import { buildSexSplitTables, emptySexSplit, type SexSplitInput } from "../../src/uzis-ndr-sex.ts";

const dev = (pump: boolean, cgm = false) => ({ insulin: true, pump, cgm, fgm: false, died: false });

// Adds `n` patient-years of `sexCode`, the first `pump` of them with a pump.
function add(
  acc: NdrRowAccumulator,
  cohort: "all_dm" | "youth_0_19",
  sexCode: number,
  n: number,
  pump: number
) {
  for (let i = 0; i < n; i++) {
    acc.addTrend(2020, cohort, sexCode, dev(i < pump));
    acc.addRegion(
      2020,
      "CZ010",
      cohort === "all_dm" ? "insulin_only_all" : "youth_0_19",
      sexCode,
      dev(i < pump)
    );
  }
}

const onsetBucket = (n: number, sensor: number): RawOnsetBucket => ({
  year: 2020,
  hasFollowUpYear: false,
  new_patients: n,
  with_sensor_y0: sensor,
  with_cgm_y0: sensor,
  with_fgm_y0: 0,
  with_pump_y0: 0,
  with_pump_and_cgm_y0: 0,
  observed_y1: 0,
  with_sensor_y1: 0,
  with_pump_y1: 0,
  with_pump_and_cgm_y1: 0,
});

/** Minimal input: the linked age, strict and district tables are empty. */
function input(spec: {
  big: [number, number, number];
  small: [number, number, number];
  unknown?: number;
}) {
  const acc = new NdrRowAccumulator();
  const [m, f, pumpEach] = spec.big;
  add(acc, "all_dm", 1, m, pumpEach);
  add(acc, "all_dm", 2, f, pumpEach);
  add(acc, "all_dm", 9, spec.unknown ?? 0, 0);
  const [sm, sf, sp] = spec.small;
  add(acc, "youth_0_19", 1, sm, sp);
  add(acc, "youth_0_19", 2, sf, 0);
  const onsetRaw = new Map<NdrSexStratum, RawOnsetBucket[]>([
    ["all", [onsetBucket(sm + sf, 0)]],
    ["male", [onsetBucket(sm, 0)]],
    ["female", [onsetBucket(sf, 0)]],
  ]);
  const regions = attachWilsonConfidenceIntervals(protectRegionRows(acc.regionRaw("all")));
  const linked = { raw: [], published: [] };
  const in_: SexSplitInput = {
    trendRaw: (sex) => acc.trendRaw(sex),
    regionRaw: (sex) => acc.regionRaw(sex),
    onsetRaw,
    trends: finalizeTrendRows(acc.trendRaw("all")),
    regions,
    onset: finalizeYouthOnsetRows(onsetRaw.get("all")!),
    ageSexTech: linked,
    pediatric: linked,
    strict: linked,
    onsetByAge: { raw: null, published: [] },
    districts: linked,
    latestYear: 2020,
  };
  return in_;
}

const COUNTS = [
  "patients",
  "with_insulin",
  "with_pump",
  "with_cgm",
  "with_fgm",
  "with_any_sensor",
] as const;
const bySex = <T extends { sex: string }>(rows: readonly T[], match: (r: T) => boolean) =>
  Object.fromEntries(rows.filter(match).map((r) => [r.sex, r])) as Record<string, T>;

test("emptySexSplit has three empty tables and a zero audit", () => {
  const e = emptySexSplit();
  assert.deepEqual(e.trendsBySex, []);
  assert.deepEqual(e.byRegionSex, []);
  assert.deepEqual(e.youthOnsetBySex, []);
  assert.equal(e.sexAudit.pairsUnderMin, 0);
  assert.equal(e.sexAudit.hiddenCells, 0);
  assert.equal(e.sexAudit.pinnedCells, 0);
  assert.deepEqual(e.sexAudit.equations, []);
});

test("female + male equal all except records of unknown sex, which count only in all", () => {
  const out = buildSexSplitTables(input({ big: [60, 40, 20], small: [30, 25, 12], unknown: 11 }));
  const t = bySex(out.trendsBySex, (r) => r.cohort === "all_dm");
  assert.equal(t.all!.patients, 111);
  assert.equal(t.male!.patients, 60);
  assert.equal(t.female!.patients, 40);
  assert.equal(t.male!.with_pump, 20);
  assert.equal(t.female!.with_pump, 20);
  assert.equal(t.all!.with_pump, 40);
  // Without unknown sex the split adds up exactly.
  const plain = buildSexSplitTables(input({ big: [60, 40, 20], small: [30, 25, 12] }));
  const p = bySex(plain.trendsBySex, (r) => r.cohort === "all_dm");
  for (const col of COUNTS) assert.equal(p.male![col]! + p.female![col]!, p.all![col]!, col);
});

test("hiding is symmetric and no printed count is 1..4", () => {
  const out = buildSexSplitTables(input({ big: [60, 40, 20], small: [3, 2, 1], unknown: 4 }));
  const check = (
    rows: readonly Record<string, unknown>[],
    keyOf: (r: Record<string, unknown>) => string
  ) => {
    const groups = new Map<string, Record<string, unknown>[]>();
    for (const r of rows.filter((r) => r.sex !== "all"))
      groups.set(keyOf(r), [...(groups.get(keyOf(r)) ?? []), r]);
    for (const pair of groups.values()) {
      assert.equal(pair.length, 2);
      for (const col of Object.keys(pair[0]!)) {
        if (!COUNTS.includes(col as never)) continue;
        assert.equal(pair[0]![col] === null, pair[1]![col] === null, col);
      }
    }
    for (const r of rows) {
      for (const [col, v] of Object.entries(r)) {
        if (typeof v === "number" && !/^(year|pct_|cgm_share)/.test(col))
          assert.ok(v === 0 || v >= 5, `${col}=${v}`);
      }
    }
  };
  check(out.trendsBySex, (r) => `${r.year}|${r.cohort}`);
  check(out.byRegionSex, (r) => `${r.year}|${r.region_code}|${r.cohort}`);
  check(out.youthOnsetBySex, (r) => `${r.year}`);
});

test("a cohort under the minimum is withheld as a pair and counted in the report", () => {
  const out = buildSexSplitTables(input({ big: [60, 40, 20], small: [5, 4, 0] }));
  const youth = bySex(out.trendsBySex, (r) => r.cohort === "youth_0_19");
  assert.equal(youth.all!.patients, 9);
  assert.equal(youth.male!.patients, null);
  assert.equal(youth.female!.patients, null);
  assert.equal(youth.male!.suppression_flag, "primary");
  assert.equal(youth.female!.suppression_flag, "primary");
  assert.ok(out.report.pairsUnderMin >= 1);
  const onset = bySex(out.youthOnsetBySex, () => true);
  assert.equal(onset.male!.new_patients, null);
  assert.equal(onset.male!.suppression_flag, "primary");
});

test("a row with a withheld count but a printed denominator is partial, never none", () => {
  // 60 male, 40 female; only 2 male pump users: a small cell, so a pair loses that column.
  const out = buildSexSplitTables(input({ big: [60, 40, 20], small: [30, 25, 12] }));
  const row = bySex(out.trendsBySex, (r) => r.cohort === "all_dm");
  for (const sex of ["male", "female"]) {
    const r = row[sex]!;
    const anyNull = COUNTS.some((c) => r[c] === null);
    if (r.patients !== null) assert.equal(r.suppression_flag === "none", !anyNull);
    else assert.equal(r.suppression_flag, "primary");
  }
  const small = buildSexSplitTables(input({ big: [60, 40, 2], small: [30, 25, 12] }));
  const partial = bySex(small.trendsBySex, (r) => r.cohort === "all_dm");
  assert.equal(partial.male!.with_pump, null);
  assert.equal(partial.female!.with_pump, null);
  assert.equal(partial.male!.suppression_flag, "partial");
  assert.equal(partial.male!.pct_pump, null);
});
