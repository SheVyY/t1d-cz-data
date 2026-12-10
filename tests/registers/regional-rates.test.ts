// Hand-checked fixtures for the regional/district rate builders: every expected value below is
// plain arithmetic on the fixture (events / population * 100,000), not a copy of the output.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import type { DistrictClinicSummary, RegionClinicSummary } from "../../src/clinics.ts";
import type { CsuAreaPop } from "../../src/csu-population.ts";
import {
  buildDistrictRatesLatest,
  buildRegionalRatesEsp2013,
  enrichRegionalCountsWithNdr,
} from "../../src/regional-rates.ts";
import type { NdrDistrictRow, NdrRegionYearRow } from "../../src/uzis-ndr.ts";

const pop = (area: string, year: number, total: number, p19: number, p39: number): CsuAreaPop => ({
  year,
  area_code: area,
  pop_total: total,
  pop_0_19: p19,
  pop_0_39: p39,
  byEspBand: Array<number>(18).fill(total / 18),
});
const ndr = (year: number, cohort: string, patients: number | null) =>
  ({ year, region_code: "CZ010", region_name: "Praha", cohort, patients }) as NdrRegionYearRow;
const dist = (code: string, cohort: string, patients: number | null, year = 2025) =>
  ({
    year,
    region_code: "CZ020",
    region_name: "Středočeský kraj",
    district_code: code,
    district_name: `Okres ${code}`,
    cohort,
    patients,
  }) as NdrDistrictRow;

test("buildRegionalRatesEsp2013: crude rates, ASR, clinics on the latest year only, rounding", () => {
  const region: RegionClinicSummary = {
    region_code: "CZ010",
    region_name: "Praha",
    total_sites: 18,
    adult_diabetology_sites: 10,
    paediatric_diabetology_sites: 4,
    both_diabetology_sites: 1,
  };
  const rows = buildRegionalRatesEsp2013({
    years: [2022, 2023, 2024, 2025],
    latestYear: 2025,
    csuByYearArea: new Map([
      ["2025|CZ010", pop("CZ010", 2025, 180_000, 40_000, 80_000)],
      ["2024|CZ010", pop("CZ010", 2024, 180_000, 40_000, 80_000)],
      ["2023|CZ010", pop("CZ010", 2023, 180_000, 30_000, 80_000)],
    ]),
    ndrRegions: [
      ndr(2025, "youth_0_19_insulin_only", 40),
      ndr(2025, "insulin_only_0_39", 80),
      ndr(2025, "insulin_only_all", 360),
      ndr(2024, "youth_0_19_insulin_only", null),
      ndr(2024, "insulin_only_0_39", null),
      ndr(2024, "insulin_only_all", null),
      ndr(2023, "youth_0_19_insulin_only", 10),
    ],
    regionEspAgeCounts: new Map([["2025|CZ010", Array<number>(18).fill(2)]]),
    hospRegions: [{ year: 2025, region_code: "CZ010", total_cases: 9 }],
    clinicsByRegion: [region],
  });

  // 2022 has no population, so no row; the rest come newest first.
  assert.deepEqual(
    rows.map((r) => r.year),
    [2025, 2024, 2023]
  );
  const [y25, y24, y23] = rows;

  assert.equal(y25!.youth_0_19_per_100k, 100); // 40 / 40,000
  assert.equal(y25!.insulin_only_0_39_per_100k, 100); // 80 / 80,000
  assert.equal(y25!.insulin_only_all_crude_per_100k, 200); // 360 / 180,000
  assert.equal(y25!.hosp_e10_per_100k, 5); // 9 / 180,000
  assert.equal(y25!.clinics_per_100k, 10); // 18 / 180,000
  assert.equal(y25!.paediatric_clinics_per_100k_youth, 10); // 4 / 40,000
  // 2 events per band over 10,000 people each: sum(weight / 10,000 * 2) = 100,000 / 10,000 * 2 = 20
  assert.equal(y25!.insulin_only_all_asr_esp2013, 20);
  assert.ok(y25!.asr_esp2013_ci_low! < 20 && y25!.asr_esp2013_ci_high! > 20);
  assert.equal(y25!.suppression_flag, "none");

  // Hidden NDR cells stay hidden, and clinics (a current snapshot) are not attached to old years.
  assert.equal(y24!.youth_0_19_patients, null);
  assert.equal(y24!.youth_0_19_per_100k, null);
  assert.equal(y24!.insulin_only_all_asr_esp2013, null);
  assert.equal(y24!.hosp_e10_per_100k, null);
  assert.equal(y24!.clinics_per_100k, null);
  assert.equal(y24!.suppression_flag, "primary");

  // 10 / 30,000 * 100,000 = 33.333... published with two decimals; other cohorts hidden.
  assert.equal(y23!.youth_0_19_per_100k, 33.33);
  assert.equal(y23!.insulin_only_all_crude_per_100k, null);
  assert.equal(y23!.suppression_flag, "partial");
});

test("buildRegionalRatesEsp2013: a region without population or with zero population is skipped", () => {
  const rows = buildRegionalRatesEsp2013({
    years: [2025],
    latestYear: 2025,
    csuByYearArea: new Map([["2025|CZ010", pop("CZ010", 2025, 0, 0, 0)]]),
    ndrRegions: [ndr(2025, "insulin_only_all", 50)],
    regionEspAgeCounts: new Map(),
    hospRegions: [],
    clinicsByRegion: [],
  });
  assert.deepEqual(rows, []);
});

test("buildDistrictRatesLatest: latest year only, partial and primary flags, missing population skipped", () => {
  const clinic: DistrictClinicSummary = {
    region_code: "CZ020",
    region_name: "Středočeský kraj",
    district_code: "CZ0100",
    district_name: "Okres CZ0100",
    total_sites: 3,
    adult_diabetology_sites: 2,
    paediatric_diabetology_sites: 1,
    both_diabetology_sites: 0,
    has_registered_paediatric_specialty: true,
  };
  const rows = buildDistrictRatesLatest({
    latestYear: 2025,
    csuByYearArea: new Map([
      ["2025|CZ0100", pop("CZ0100", 2025, 100_000, 20_000, 0)],
      ["2025|CZ0201", pop("CZ0201", 2025, 60_000, 12_000, 0)],
      ["2025|CZ0202", pop("CZ0202", 2025, 50_000, 10_000, 0)],
      ["2025|CZ0204", pop("CZ0204", 2025, 0, 0, 0)],
      ["2025|CZ0205", pop("CZ0205", 2025, 80_000, 16_000, 0)],
    ]),
    ndrDistricts: [
      dist("CZ0100", "youth_0_19_insulin_only", 20),
      dist("CZ0100", "insulin_only_all", 50),
      dist("CZ0100", "insulin_only_all", 999, 2024), // older year is ignored
      dist("CZ0201", "youth_0_19_insulin_only", 6),
      dist("CZ0201", "insulin_only_all", null),
      dist("CZ0202", "youth_0_19_insulin_only", null),
      dist("CZ0202", "insulin_only_all", null),
      dist("CZ0203", "insulin_only_all", 30), // no population published
      dist("CZ0204", "insulin_only_all", 30), // zero population
      dist("CZ0205", "insulin_only_all", 16),
    ],
    clinicsByDistrict: [clinic],
  });

  assert.deepEqual(
    rows.map((r) => r.district_code),
    ["CZ0100", "CZ0201", "CZ0202", "CZ0205"]
  );
  const [a, b, c, d] = rows;
  assert.equal(a!.youth_0_19_per_100k, 100); // 20 / 20,000
  assert.equal(a!.insulin_only_all_crude_per_100k, 50); // 50 / 100,000
  assert.equal(a!.clinics_per_100k, 3); // 3 / 100,000
  assert.equal(a!.suppression_flag, "none");
  assert.equal(b!.youth_0_19_per_100k, 50); // 6 / 12,000
  assert.equal(b!.insulin_only_all_crude_per_100k, null);
  assert.equal(b!.clinics_per_100k, null);
  assert.equal(b!.suppression_flag, "partial");
  assert.equal(c!.youth_0_19_per_100k, null);
  assert.equal(c!.suppression_flag, "primary");
  // Only the all-ages row exists: names come from it, youth stays empty.
  assert.equal(d!.insulin_only_all_crude_per_100k, 20); // 16 / 80,000
  assert.equal(d!.youth_0_19_patients, null);
  assert.equal(d!.district_name, "Okres CZ0205");
  assert.equal(d!.suppression_flag, "partial");
});

test("enrichRegionalCountsWithNdr: per-1,000 rates, hidden or zero denominators give null, rounding", () => {
  const cohort = (year: number, region_code: string, c: string, patients: number | null) => ({
    year,
    region_code,
    cohort: c,
    patients,
  });
  const out = enrichRegionalCountsWithNdr(
    2025,
    [
      cohort(2025, "CZ010", "insulin_only_all", 2000),
      cohort(2025, "CZ010", "youth_0_19_insulin_only", 100), // other cohorts are ignored
      cohort(2025, "CZ020", "insulin_only_all", null),
      cohort(2025, "CZ040", "insulin_only_all", 0),
      cohort(2024, "CZ010", "insulin_only_all", 1500),
    ],
    [
      { region_code: "CZ010", total_sites: 18 },
      { region_code: "CZ020", total_sites: 5 },
      { region_code: "CZ030", total_sites: 5 },
      { region_code: "CZ040", total_sites: 5 },
    ],
    [
      { year: 2024, region_code: "CZ010", total_cases: 7 },
      { year: 2025, region_code: "CZ010", total_cases: null },
      { year: 2025, region_code: "CZ020", total_cases: 9 },
    ]
  );
  assert.deepEqual(
    out.clinicsByRegionEnriched.map((r) => r.clinics_per_1000_ndr),
    [9, null, null, null] // 18 / 2,000 * 1,000; hidden, absent and zero denominators
  );
  assert.deepEqual(
    out.hospRegionsEnriched.map((r) => r.hosp_per_1000_ndr),
    [4.67, null, null] // 7 / 1,500 * 1,000 = 4.666...; hidden cases; hidden denominator
  );
});

test("unknown-residence numerator exclusion (CZ099/CZ0999) is documented in codebook.csv, METHODOLOGY.md, and DATA_CARD*.md (#48)", async () => {
  const root = process.cwd();
  const [codebook, methodology, dataCardCs, dataCardEn] = await Promise.all([
    readFile(path.join(root, "data/processed/codebook.csv"), "utf8"),
    readFile(path.join(root, "METHODOLOGY.md"), "utf8"),
    readFile(path.join(root, "DATA_CARD.md"), "utf8"),
    readFile(path.join(root, "DATA_CARD.en.md"), "utf8"),
  ]);

  const regionalRateRow = codebook
    .split(/\r?\n/)
    .find((l) => l.startsWith("t1d-regional-rates-esp2013,youth_0_19_per_100k,"));
  const districtRateRow = codebook
    .split(/\r?\n/)
    .find((l) => l.startsWith("t1d-district-rates,youth_0_19_per_100k,"));
  assert.ok(
    regionalRateRow?.includes("neznámým bydlištěm CZ099"),
    "regional codebook missing CZ099 note"
  );
  assert.ok(
    districtRateRow?.includes("neznámým bydlištěm CZ0999"),
    "district codebook missing CZ0999 note"
  );
  assert.match(methodology, /neznámým bydlištěm.*CZ099.*CZ0999/i);
  assert.match(dataCardCs, /neznámým bydlištěm.*CZ099.*CZ0999/i);
  assert.match(dataCardEn, /unknown residence.*CZ099.*CZ0999/i);
});
