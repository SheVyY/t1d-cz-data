// Unit tests for UZIS NR-23-01 intensive care of acute E10 stays and its < 5 SDC.
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { gzipSync } from "node:zlib";
import {
  aggregateUzisIntensiveCare,
  buildIntensiveCareRow,
  emptyIntensiveAcc,
  type IntensiveCareYearAcc,
} from "../../src/uzis-intensive-care.ts";

function acc(over: Partial<IntensiveCareYearAcc>): IntensiveCareYearAcc {
  return { ...emptyIntensiveAcc(), ...over };
}

const BASE = {
  cases: 100,
  icuDays: 60,
  resusDays: 40,
  pediatricDays: 30,
  bandCases: [25, 25, 25, 25] as [number, number, number, number],
  bandDays: [25, 25, 25, 25] as [number, number, number, number],
};

test("emptyIntensiveAcc starts at zero with independent arrays", () => {
  const a = emptyIntensiveAcc();
  const b = emptyIntensiveAcc();
  a.bandCases[0] = 7;
  assert.equal(b.bandCases[0], 0);
  assert.equal(a.cases, 0);
});

test("buildIntensiveCareRow publishes everything when no cell is small", () => {
  const row = buildIntensiveCareRow(2020, acc(BASE));
  assert.equal(row.suppression_flag, "none");
  assert.equal(row.intensive_cases, 100);
  assert.equal(row.intensive_days, 100);
  assert.equal(row.icu_days, 60);
  assert.equal(row.resuscitation_days, 40);
  assert.equal(row.pediatric_unit_days, 30);
  assert.equal(row.mean_intensive_days, 1);
  assert.equal(row.youth_0_19_cases, 25);
  assert.equal(row.senior_60_plus_mean_intensive_days, 1);
});

test("buildIntensiveCareRow hides the whole row when cases or days are 1 to 4", () => {
  for (const over of [{ cases: 3 }, { icuDays: 2, resusDays: 0 }]) {
    const row = buildIntensiveCareRow(2020, acc({ ...BASE, ...over }));
    assert.equal(row.suppression_flag, "primary");
    assert.equal(row.intensive_cases, null);
    assert.equal(row.intensive_days, null);
    assert.equal(row.mean_intensive_days, null);
    assert.equal(row.youth_0_19_cases, null);
    assert.equal(row.youth_0_19_mean_intensive_days, null);
  }
});

test("buildIntensiveCareRow hides a small band and one secondary band", () => {
  const row = buildIntensiveCareRow(
    2020,
    acc({ ...BASE, bandCases: [3, 47, 25, 25], bandDays: [10, 40, 25, 25] })
  );
  assert.equal(row.suppression_flag, "partial");
  assert.equal(row.youth_0_19_cases, null);
  assert.equal(row.youth_0_19_mean_intensive_days, null);
  assert.equal(row.young_adult_20_39_cases, 47);
  assert.equal(row.young_adult_20_39_mean_intensive_days, 0.9);
  assert.equal(row.adult_40_59_cases, null);
  assert.equal(row.senior_60_plus_cases, 25);
});

test("buildIntensiveCareRow hides the ICU and resuscitation split when one part is small", () => {
  const row = buildIntensiveCareRow(2020, acc({ ...BASE, icuDays: 3, resusDays: 97 }));
  assert.equal(row.suppression_flag, "partial");
  assert.equal(row.intensive_days, 100);
  assert.equal(row.icu_days, null);
  assert.equal(row.resuscitation_days, null);
  assert.equal(row.pediatric_unit_days, 30);
});

test("buildIntensiveCareRow hides pediatric days when they or the rest are small", () => {
  for (const pediatricDays of [2, 97]) {
    const row = buildIntensiveCareRow(2020, acc({ ...BASE, pediatricDays }));
    assert.equal(row.suppression_flag, "partial");
    assert.equal(row.pediatric_unit_days, null);
    assert.equal(row.icu_days, 60);
  }
});

test("buildIntensiveCareRow rounds mean days to one decimal and skips empty bands", () => {
  const row = buildIntensiveCareRow(
    2020,
    acc({
      cases: 7,
      icuDays: 6,
      resusDays: 5,
      pediatricDays: 0,
      bandCases: [7, 0, 0, 0],
      bandDays: [11, 0, 0, 0],
    })
  );
  assert.equal(row.suppression_flag, "none");
  assert.equal(row.mean_intensive_days, 1.6);
  assert.equal(row.youth_0_19_mean_intensive_days, 1.6);
  assert.equal(row.young_adult_20_39_cases, 0);
  assert.equal(row.young_adult_20_39_mean_intensive_days, null);
});

async function withGz<T>(csv: string, run: (file: string) => Promise<T>): Promise<T> {
  const dir = await mkdtemp(path.join(os.tmpdir(), "t1d-nr2301-"));
  try {
    const file = path.join(dir, "uzis-nr-23-01.csv.gz");
    await writeFile(file, gzipSync(csv));
    return await run(file);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

const HEADER = '"rok","vek_kod","zdg","pocet_hosp","od_jip","od_aro","od_jip5","od_jip6","od_aro4"';

test("aggregateUzisIntensiveCare sums E10 rows per year and skips other rows", async () => {
  const csv = [
    HEADER,
    '2020,66000019,"E10",20,10,5,2,1,0',
    '2020,66040059,"E10",30,20,5,0,0,3',
    '2020,66040059,"E11",40,80,10,0,0,0',
    '2020,66040059,"E10",0,5,5,0,0,0',
    '2020,70001000,"E10",10,0,0,0,0,0',
  ].join("\n");
  const res = await withGz(csv, aggregateUzisIntensiveCare);
  assert.equal(res.rowsScanned, 5);
  assert.equal(res.e10RowsMatched, 3);
  assert.deepEqual(res.years, [2020]);
  const [row] = res.rows;
  assert.equal(row!.suppression_flag, "none");
  assert.equal(row!.intensive_cases, 60);
  assert.equal(row!.intensive_days, 40);
  assert.equal(row!.icu_days, 30);
  assert.equal(row!.resuscitation_days, 10);
  assert.equal(row!.pediatric_unit_days, 6);
  assert.equal(row!.mean_intensive_days, 0.7);
  assert.equal(row!.youth_0_19_cases, 20);
  assert.equal(row!.youth_0_19_mean_intensive_days, 0.8);
  assert.equal(row!.adult_40_59_cases, 30);
  assert.equal(row!.adult_40_59_mean_intensive_days, 0.8);
  assert.equal(row!.senior_60_plus_cases, 0);
});

test("aggregateUzisIntensiveCare throws when a required header is missing", async () => {
  const csv = [
    '"rok","vek_kod","zdg","pocet_hosp","od_jip","od_aro","od_jip5","od_jip6"',
    '2020,1,"E10",1,1,1,1,1',
  ].join("\n");
  await assert.rejects(withGz(csv, aggregateUzisIntensiveCare), /od_aro4/);
});
