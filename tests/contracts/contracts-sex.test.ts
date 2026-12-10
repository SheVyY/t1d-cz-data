import assert from "node:assert/strict";
import { test } from "node:test";
import {
  assertSexSplitContracts,
  NdrTrendBySexRowSchema,
  NdrYouthOnsetBySexRowSchema,
  sexSumMismatches,
} from "../../src/contracts-sex.ts";

const trend = (over: Record<string, unknown> = {}) => ({
  year: 2020,
  cohort: "all_dm",
  sex: "female",
  suppression_flag: "none",
  patients: 100,
  with_insulin: 80,
  with_pump: 30,
  with_cgm: 20,
  with_fgm: 20,
  with_any_sensor: 40,
  deaths_in_year: 5,
  pct_pump: 30,
  pct_any_sensor: 40,
  ...over,
});

const withheld = {
  suppression_flag: "primary",
  patients: null,
  with_insulin: null,
  with_pump: null,
  with_cgm: null,
  with_fgm: null,
  with_any_sensor: null,
  deaths_in_year: null,
  pct_pump: null,
  pct_any_sensor: null,
};

const ok = (row: object) => assert.equal(NdrTrendBySexRowSchema.safeParse(row).success, true);
const bad = (row: object) => assert.equal(NdrTrendBySexRowSchema.safeParse(row).success, false);

test("a consistent trend row passes", () => ok(trend()));

test("primary exactly when the denominator is withheld", () => {
  ok(trend(withheld));
  bad(trend({ suppression_flag: "primary" }));
  bad(trend({ ...withheld, suppression_flag: "partial" }));
  bad(trend({ ...withheld, suppression_flag: "none" }));
});

test("a row without the denominator prints no other number", () => {
  bad(trend({ ...withheld, with_pump: 30 }));
  bad(trend({ ...withheld, pct_pump: 30 }));
});

test("none with a withheld count fails, partial passes", () => {
  bad(trend({ with_cgm: null, pct_any_sensor: null }));
  ok(trend({ suppression_flag: "partial", with_cgm: null }));
});

test("a difference of two printed counts of 1..4 fails", () => {
  bad(trend({ with_pump: 97, pct_pump: 97 }));
  ok(trend({ with_pump: 100, pct_pump: 100 }));
  ok(trend({ with_pump: 95, pct_pump: 95 }));
  // The difference is not printed when one side is withheld.
  ok(trend({ suppression_flag: "partial", with_pump: null, pct_pump: null }));
});

test("CGM + FGM - any sensor of 1..4 fails", () => {
  // 20 + 20 - 37 = 3 people with both sensors.
  bad(trend({ with_any_sensor: 37, pct_any_sensor: 37 }));
  ok(trend({ with_any_sensor: 40 }));
  ok(trend({ with_any_sensor: 30, pct_any_sensor: 30 }));
});

test("a share printed while its count is withheld fails", () => {
  bad(trend({ suppression_flag: "partial", with_pump: null }));
  bad(trend({ suppression_flag: "partial", with_any_sensor: null }));
});

test("an unknown key fails", () => bad(trend({ extra: 1 })));

test("the secondary flag is rejected", () => bad(trend({ suppression_flag: "secondary" })));

test("onset row: share of an unprinted follow-up needs observed_y1", () => {
  const onset = (over: Record<string, unknown> = {}) => ({
    year: 2020,
    sex: "male",
    suppression_flag: "none",
    new_patients: 100,
    with_sensor_y0: 50,
    with_cgm_y0: 30,
    with_fgm_y0: 20,
    with_pump_y0: 20,
    with_pump_and_cgm_y0: 10,
    pct_sensor_y0: 50,
    pct_cgm_y0: 30,
    pct_pump_y0: 20,
    pct_pump_and_cgm_y0: 10,
    observed_y1: 0,
    pct_sensor_y1: null,
    pct_pump_y1: null,
    pct_pump_and_cgm_y1: null,
    ...over,
  });
  assert.equal(NdrYouthOnsetBySexRowSchema.safeParse(onset()).success, true);
  // 100 - 98 = 2 people without sensor at Y0.
  assert.equal(
    NdrYouthOnsetBySexRowSchema.safeParse(
      onset({ with_sensor_y0: 98, with_cgm_y0: 49, with_fgm_y0: 49 })
    ).success,
    false
  );
  assert.equal(
    NdrYouthOnsetBySexRowSchema.safeParse(onset({ observed_y1: null, pct_sensor_y1: 10 })).success,
    false
  );
});

test("sexSumMismatches reports key|col only when all three are printed and differ", () => {
  const rows = [
    { year: 2020, sex: "all", patients: 100, with_pump: 30 },
    { year: 2020, sex: "male", patients: 60, with_pump: 20 },
    { year: 2020, sex: "female", patients: 41, with_pump: null },
    { year: 2021, sex: "all", patients: 10, with_pump: 5 },
    { year: 2021, sex: "male", patients: null, with_pump: 3 },
    { year: 2021, sex: "female", patients: 5, with_pump: 2 },
  ];
  assert.deepEqual(sexSumMismatches(rows, ["year"], ["patients", "with_pump"]), ["2020|patients"]);
});

test("assertSexSplitContracts passes on consistent tables and throws on a mismatch", () => {
  const rows = [
    trend({ sex: "all", patients: 100 }),
    trend({
      sex: "male",
      patients: 60,
      with_insulin: 50,
      with_pump: 20,
      pct_pump: 33.3,
      with_cgm: 10,
      with_fgm: 10,
      with_any_sensor: 20,
      pct_any_sensor: 33.3,
      deaths_in_year: 5,
    }),
    trend({
      sex: "female",
      patients: 40,
      with_insulin: 30,
      with_pump: 10,
      pct_pump: 25,
      with_cgm: 10,
      with_fgm: 10,
      with_any_sensor: 20,
      pct_any_sensor: 50,
      deaths_in_year: 0,
    }),
  ];
  const tables = { trendsBySex: rows, byRegionSex: [], youthOnsetBySex: [] };
  assertSexSplitContracts(tables);
  const broken = [rows[0]!, { ...rows[1]!, patients: 61 }, rows[2]!];
  assert.throws(
    () => assertSexSplitContracts({ ...tables, trendsBySex: broken }),
    /t1d-ndr-trends-by-sex/
  );
});
