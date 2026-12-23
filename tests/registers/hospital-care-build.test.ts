// Unit tests for the hospital care build step: ICU day cross-check and optional source loading.
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { gzipSync } from "node:zlib";
import {
  assertAcuteCasesAgree,
  assertIcuDaysAgree,
  loadHospitalCareTables,
} from "../../src/hospital-care-build.ts";
import type { HospitalCareTables } from "../../src/hospital-care-build.ts";

const tables = (
  intensive: { year: number; intensive_days: number | null }[],
  stay: { year: number; hospital_type: string; icu_days: number | null }[]
) => ({ intensiveCare: intensive, hospitalStay: stay }) as unknown as HospitalCareTables;

test("assertIcuDaysAgree passes when both registers agree", () => {
  assert.doesNotThrow(() =>
    assertIcuDaysAgree(
      tables(
        [{ year: 2020, intensive_days: 120 }],
        [{ year: 2020, hospital_type: "all", icu_days: 120 }]
      )
    )
  );
});

test("assertIcuDaysAgree throws with the year on a mismatch", () => {
  assert.throws(
    () =>
      assertIcuDaysAgree(
        tables(
          [{ year: 2021, intensive_days: 120 }],
          [{ year: 2021, hospital_type: "all", icu_days: 121 }]
        )
      ),
    /v roce 2021/
  );
});

test("assertIcuDaysAgree skips hidden days, missing years and non-all rows", () => {
  assert.doesNotThrow(() =>
    assertIcuDaysAgree(
      tables(
        [{ year: 2020, intensive_days: 120 }],
        [
          { year: 2020, hospital_type: "all", icu_days: null },
          { year: 2019, hospital_type: "all", icu_days: 5 },
          { year: 2020, hospital_type: "faculty", icu_days: 1 },
        ]
      )
    )
  );
  assert.doesNotThrow(() =>
    assertIcuDaysAgree(
      tables(
        [{ year: 2020, intensive_days: null }],
        [{ year: 2020, hospital_type: "all", icu_days: 7 }]
      )
    )
  );
});

async function withRawDir<T>(run: (dir: string) => Promise<T>): Promise<T> {
  const dir = await mkdtemp(path.join(os.tmpdir(), "t1d-hospcare-"));
  const warn = console.warn;
  const log = console.log;
  console.warn = () => {};
  console.log = () => {};
  try {
    return await run(dir);
  } finally {
    console.warn = warn;
    console.log = log;
    await rm(dir, { recursive: true, force: true });
  }
}

const BANDS = ["66000019", "66020039", "66040059", "66060099"];

async function writeNr2301(dir: string, years: number[]): Promise<void> {
  const lines = [
    '"rok","vek_kod","zdg","pocet_hosp","od_jip","od_aro","od_jip5","od_jip6","od_aro4"',
  ];
  for (const yr of years) {
    for (const [i, band] of BANDS.entries())
      lines.push(`${yr},${band},"E10",10,20,10,${i === 0 ? 5 : 0},0,0`);
  }
  await writeFile(path.join(dir, "uzis-nr-23-01.csv.gz"), gzipSync(lines.join("\n")));
}

async function writeNr0409(dir: string, years: number[], icuPerBand = 15): Promise<void> {
  const lines = ['"rok","vek_kod","typ_icz","zdg","pocet_hosp","sum_od_standard","sum_od_jip"'];
  for (const yr of years) {
    for (const band of BANDS) {
      lines.push(`${yr},${band},1,"E10",10,50,${icuPerBand}`);
      lines.push(`${yr},${band},2,"E10",10,60,15`);
    }
  }
  await writeFile(path.join(dir, "uzis-nr-04-09.csv.gz"), gzipSync(lines.join("\n")));
}

const YEARS = Array.from({ length: 10 }, (_, i) => 2016 + i);

test("assertAcuteCasesAgree compares only the all-hospital row of years both sets have", () => {
  const stay = [
    { year: 2019, hospital_type: "all", acute_cases: 50 },
    { year: 2020, hospital_type: "all", acute_cases: 80 },
    { year: 2020, hospital_type: "faculty", acute_cases: 30 },
    { year: 2021, hospital_type: "all", acute_cases: null },
  ] as unknown as HospitalCareTables["hospitalStay"];
  const cases = (n: number) =>
    new Map([
      [2020, n],
      [2021, 7],
    ]);
  assert.doesNotThrow(() => assertAcuteCasesAgree(stay, cases(80)));
  assert.throws(() => assertAcuteCasesAgree(stay, cases(81)), /v roce 2020/);
});

test("loadHospitalCareTables returns empty tables when both sources are missing", async () => {
  const res = await withRawDir((dir) => loadHospitalCareTables(dir));
  assert.deepEqual(res, {
    intensiveCare: [],
    hospitalStay: [],
    hospitalCommuting: [],
    hospitalRowsScanned: {
      uzisIntensiveCareRowsScanned: 0,
      uzisHospitalStayRowsScanned: 0,
      uzisHospitalCommutingRowsScanned: 0,
    },
  });
});

test("loadHospitalCareTables loads and validates both registers with agreeing ICU days", async () => {
  const res = await withRawDir(async (dir) => {
    await writeNr2301(dir, YEARS);
    await writeNr0409(dir, YEARS);
    return loadHospitalCareTables(dir);
  });
  assert.equal(res.intensiveCare.length, 10);
  assert.equal(res.hospitalStay.length, 30);
  assert.equal(res.intensiveCare[0]!.intensive_days, 120);
  assert.equal(res.hospitalStay[0]!.icu_days, 120);
});

test("loadHospitalCareTables throws when the registers disagree on ICU days", async () => {
  await assert.rejects(
    withRawDir(async (dir) => {
      await writeNr2301(dir, YEARS);
      await writeNr0409(dir, YEARS, 16);
      return loadHospitalCareTables(dir);
    }),
    /v roce 2016/
  );
});

test("loadHospitalCareTables throws when a source has suspiciously few years", async () => {
  await assert.rejects(
    withRawDir(async (dir) => {
      await writeNr2301(dir, [2020]);
      return loadHospitalCareTables(dir);
    }),
    /Podezřele nízký počet/
  );
  await assert.rejects(
    withRawDir(async (dir) => {
      await writeNr0409(dir, [2020]);
      return loadHospitalCareTables(dir);
    }),
    /Podezřele nízký počet/
  );
});
