// Unit tests for the NR-04-38 table: periods, own and other region, and the stops for small counts.
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { gzipSync } from "node:zlib";
import {
  aggregateUzisHospitalCommuting,
  buildHospitalCommutingRows,
  commutingPeriods,
} from "../../src/uzis-hospital-commuting.ts";
import type { CommutingCell } from "../../src/uzis-hospital-commuting.ts";

const YEARS = [2021, 2022, 2023, 2024, 2025];
const years = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i);

/** Five years of `cases` in the first year and none of the pair in the others. */
const cell = (
  home: string,
  hospital: string,
  cases: number,
  band: CommutingCell["band"] = "0-19"
): CommutingCell => ({ year: 2021, band, home, hospital, cases });

/** Keeps all five years present, so the period is complete. */
const filler: CommutingCell[] = YEARS.map((year) => ({
  year,
  band: "20+",
  home: "CZ080",
  hospital: "CZ080",
  cases: 10,
}));

test("commutingPeriods gives three full 5-year periods that end with the newest year", () => {
  assert.deepEqual(commutingPeriods(years(2010, 2025)), [
    { from: 2011, to: 2015 },
    { from: 2016, to: 2020 },
    { from: 2021, to: 2025 },
  ]);
  assert.deepEqual(commutingPeriods(years(2010, 2026))[2], { from: 2022, to: 2026 });
  assert.deepEqual(commutingPeriods(years(2020, 2025)), [{ from: 2021, to: 2025 }]);
  assert.deepEqual(commutingPeriods([2021, 2022, 2024, 2025]), []);
  assert.deepEqual(commutingPeriods([]), []);
});

test("rows split cases into own and other region and name the most common other region", () => {
  const rows = buildHospitalCommutingRows([
    ...filler,
    cell("CZ020", "CZ020", 40),
    cell("CZ020", "CZ010", 50),
    cell("CZ020", "CZ042", 10),
    cell("CZ020", "CZ020", 100, "20+"),
    cell("CZ099", "CZ010", 30),
  ]);
  const find = (region: string, band: string) =>
    rows.find((r) => r.region_code === region && r.age_band === band)!;

  assert.deepEqual(find("CZ020", "0-19"), {
    discharge_years: "2021-2025",
    region_code: "CZ020",
    region_name: "Středočeský kraj",
    age_band: "0-19",
    total_cases: 100,
    own_region_cases: 40,
    other_region_cases: 60,
    pct_other_region: 60,
    top_other_region_code: "CZ010",
    top_other_region_name: "Hlavní město Praha",
    top_other_region_cases: 50,
    pct_top_other_region: 50,
  });
  assert.equal(find("CZ020", "all").pct_other_region, 30);
  assert.equal(find("CZ020", "20+").top_other_region_code, null);
  // The 30 cases without a stated residence are not in the national row.
  assert.equal(find("CZ", "all").total_cases, 250);
  assert.equal(find("CZ", "all").other_region_cases, 60);
  assert.equal(find("CZ", "all").top_other_region_code, null);
});

test("the build stops on counts of 1 to 4, shown or left to subtraction, and on unknown age", () => {
  const base = [...filler, cell("CZ020", "CZ020", 40), cell("CZ020", "CZ010", 50)];
  const stops = (name: string, ...extra: CommutingCell[]) =>
    assert.throws(() => buildHospitalCommutingRows([...base, ...extra]), Error, name);

  assert.doesNotThrow(() => buildHospitalCommutingRows(base));
  stops("published count", cell("CZ031", "CZ031", 3));
  stops("other regions without the most common one", cell("CZ020", "CZ042", 3));
  stops(
    "same destination in two bands gives the third",
    cell("CZ020", "CZ010", 3, "20+"),
    cell("CZ020", "CZ042", 20, "20+")
  );
  stops("cases without a residence", cell("CZ099", "CZ010", 3));
  stops("unknown age", cell("CZ020", "CZ020", 10, "unknown"));
});

test("aggregateUzisHospitalCommuting keeps only E10 and rejects an unknown region", async () => {
  const run = async (lines: string[]) => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "t1d-nr0438-"));
    try {
      const file = path.join(dir, "uzis-nr-04-38.csv.gz");
      const head = '"rok","vek","diagnoza","kraj_pacient","kraj_ICZ","pocet_hosp"';
      await writeFile(file, gzipSync([head, ...lines].join("\n")));
      return await aggregateUzisHospitalCommuting(file);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  };
  const lines = YEARS.flatMap((y) => [
    `${y},66015019,"E10","CZ020","CZ010",10`,
    `${y},66020024,"E10","CZ020","CZ020",10`,
    `${y},66015019,"E11","CZ020","CZ010",99`,
  ]);
  const res = await run([...lines, '2021,66015019,"E10","","CZ010",7']);
  assert.equal(res.rowsScanned, 16);
  assert.equal(res.casesByYear.get(2021), 27);
  assert.equal(res.casesByYear.get(2022), 20);
  const byBand = res.rows.filter((r) => r.region_code === "CZ020").map((r) => r.pct_other_region);
  assert.deepEqual(byBand, [50, 100, 0]);
  await assert.rejects(run([...lines, '2021,66015019,"E10","CZ020","CZ999",7']), /neznámý kraj/);
});
