// Streaming aggregator for UZIS National Diabetes Registry (NR-18-01, 2010-2025):
// - 5 transparent cohorts (incl. primary `youth_0_19_insulin_only`)
// - 14 Czech regions (NUTS-3) & 77 districts (LAU-1) with primary + secondary <5 SDC suppression
// - Longitudinal age 14-25 paediatric-to-adult transition stratified by sex (male = zero GDM)
import { districtName } from "./districts.ts";
import { ageToEspBandIndex, ESP_2013_BANDS } from "./esp2013.ts";
import {
  classifyAtcList,
  intAt,
  isSmallCell,
  parseNzisAgeRange,
  pct,
  regionName,
  strAt,
} from "./regions.ts";
import { attachWilsonConfidenceIntervals } from "./stats.ts";
import { streamCsvRows } from "./uzis-stream.ts";
import { StrictMortalityAccumulator, type RawStrictMortalityAgeCell } from "./mortality-smr.ts";
import {
  DevicePersistenceAccumulator,
  finalizePersistenceRows,
  type NdrDevicePersistenceRow,
} from "./uzis-ndr-persistence.ts";
import { AdjunctTherapyAccumulator, type NdrAdjunctTherapyRow } from "./uzis-ndr-adjunct.ts";
import {
  summarizeClosedTransitionCohorts,
  type NdrTransitionCohortRow,
} from "./uzis-ndr-cohort.ts";
import {
  AgeSexTechAccumulator,
  YouthOnsetAccumulator,
  type NdrAgeSexTechRow,
  type NdrYouthOnsetRow,
} from "./uzis-ndr-demographics.ts";
import {
  OnsetByAgeAccumulator,
  PediatricAgeBandAccumulator,
  type NdrOnsetByAgeRow,
  type NdrPediatricAgeBandRow,
} from "./uzis-ndr-pediatric.ts";
import {
  finalizeStrictInsulinOnlyRows,
  StrictInsulinOnlyAccumulator,
  type NdrStrictInsulinOnlyRow,
} from "./uzis-ndr-strict.ts";
import { buildSexSplitTables, emptySexSplit, type SexSplitTables } from "./uzis-ndr-sex.ts";
import { finalizeTrendRows, NdrRowAccumulator, protectRegionRows } from "./uzis-ndr-rows.ts";
import { protectSensorRanges } from "./uzis-ndr-sensor-tables.ts";
import {
  applySecondaryDistrictSuppression,
  applySmallCellSuppression,
  syncDistrictSecondaryWithRegions,
  type NdrDistrictSdcRow,
  type NdrRegionSdcRow,
  type NdrTrendSdcRow,
} from "./sdc.ts";

export { applySecondaryDistrictSuppression, applySmallCellSuppression };
export type {
  NdrAgeSexTechRow,
  NdrOnsetByAgeRow,
  NdrPediatricAgeBandRow,
  NdrTransitionCohortRow,
  NdrYouthOnsetRow,
};

export type NdrCohort =
  "youth_0_19_insulin_only" | "youth_0_19" | "insulin_only_0_39" | "insulin_only_all" | "all_dm";

export const NDR_COHORT_LABELS_CS: Record<NdrCohort, string> = {
  youth_0_19_insulin_only: "Děti a dospívající 0–19 let čistě na inzulinu (A10A bez A10B)",
  youth_0_19: "Všichni pojištěnci 0–19 let v NDR (včetně neinzulinových)",
  insulin_only_0_39: "Čistě na inzulinu do 39 let (A10A bez A10B)",
  insulin_only_all: "Všichni čistě na inzulinu (A10A bez A10B)",
  all_dm: "Všichni pacienti s diabetes mellitus v ČR (NDR)",
};

export type NdrYearRow = NdrTrendSdcRow;

export type NdrRegionYearRow = NdrRegionSdcRow & {
  pct_pump_ci_low: number | null;
  pct_pump_ci_high: number | null;
  cgm_share_ci_low: number | null;
  cgm_share_ci_high: number | null;
};

export type TransitionSex = "all" | "male" | "female";

export type NdrTransitionRow = {
  age: number;
  sex: TransitionSex;
  window: string;
  patient_years: number;
  with_pump: number;
  with_any_sensor: number;
  pct_pump: number;
  pct_any_sensor: number;
  eligible_next_year: number | null;
  observed_next_year: number | null;
  care_gap_next_year: number | null;
  care_gap_pct: number | null;
  sensor_dropped_next_year_pct: number | null;
};

export type NdrDistrictRow = NdrDistrictSdcRow & {
  pct_pump_ci_low: number | null;
  pct_pump_ci_high: number | null;
  cgm_share_ci_low: number | null;
  cgm_share_ci_high: number | null;
};

// Compact 12-bit encoding for per-(patient, year) transition records across 16M NDR rows.
// Packing age + flags into one SMI integer avoids allocating millions of small JS objects:
//   bits 0..5   : exact age (0..63)
//   bit  6      : insulin pump (DM_prostredky_IP = 1)
//   bit  7      : CGM or FGM sensor
//   bit  8      : died during this calendar year (rok_umrti === rok)
//   bit  9      : insulin-only regimen (A10A without A10B or A10AE5*)
//   bits 10..11 : sex code (1 = male, 2 = female, 0 = unknown)
const BIT_AGE_MASK = 0x3f;
const BIT_PUMP = 0x40;
const BIT_SENSOR = 0x80;
const BIT_DIED = 0x100;
const BIT_INSULIN_ONLY = 0x200;
const BIT_SEX_SHIFT = 10;
const BIT_SEX_MASK = 0x3;

/**
 * Computes age-by-age (14-25) paediatric-to-adult transition indicators stratified by sex.
 * Next-year presence is checked against the entire NDR timeline (not only insulin-only rows)
 * so adding metformin (`A10B`) is never miscounted as a care gap.
 */
function summarizeTransition(
  youthTimeline: Map<number, Map<number, number>>,
  sortedYears: number[]
): NdrTransitionRow[] {
  const latestYear = sortedYears[sortedYears.length - 1] ?? 0;
  const minTransYear = Math.max(2020, sortedYears[0] ?? 2020);
  const maxTransYear = latestYear > minTransYear ? latestYear - 1 : latestYear;
  const transWindow =
    minTransYear <= maxTransYear ? `${minTransYear}-${maxTransYear}` : String(latestYear);

  type AgeBucket = {
    patient_years: number;
    with_pump: number;
    with_any_sensor: number;
    eligible_next_year: number;
    observed_next_year: number;
    sensor_observed_next: number;
    sensor_dropped_next: number;
  };
  const ageSexAgg = new Map<string, AgeBucket>();
  const sexes: TransitionSex[] = ["all", "male", "female"];
  for (let a = 14; a <= 25; a++) {
    for (const sx of sexes) {
      ageSexAgg.set(`${a}|${sx}`, {
        patient_years: 0,
        with_pump: 0,
        with_any_sensor: 0,
        eligible_next_year: 0,
        observed_next_year: 0,
        sensor_observed_next: 0,
        sensor_dropped_next: 0,
      });
    }
  }

  for (const pYears of youthTimeline.values()) {
    for (const [y, packed] of pYears) {
      if (y < minTransYear || y > maxTransYear || (packed & BIT_INSULIN_ONLY) === 0) continue;
      const age = packed & BIT_AGE_MASK;
      if (age < 14 || age > 25) continue;

      const hasPump = (packed & BIT_PUMP) !== 0;
      const hasSensor = (packed & BIT_SENSOR) !== 0;
      const died = (packed & BIT_DIED) !== 0;
      const sexCode = (packed >> BIT_SEX_SHIFT) & BIT_SEX_MASK;
      const targetSexes: TransitionSex[] =
        sexCode === 1 ? ["all", "male"] : sexCode === 2 ? ["all", "female"] : ["all"];
      const nextPacked = !died && y < latestYear ? pYears.get(y + 1) : undefined;

      for (const sx of targetSexes) {
        const b = ageSexAgg.get(`${age}|${sx}`)!;
        b.patient_years += 1;
        if (hasPump) b.with_pump += 1;
        if (hasSensor) b.with_any_sensor += 1;
        if (!died && y < latestYear) {
          b.eligible_next_year += 1;
          if (nextPacked !== undefined) {
            b.observed_next_year += 1;
            if (hasSensor) {
              b.sensor_observed_next += 1;
              if ((nextPacked & BIT_SENSOR) === 0) b.sensor_dropped_next += 1;
            }
          }
        }
      }
    }
  }

  const out: NdrTransitionRow[] = [];
  for (let age = 14; age <= 25; age++) {
    // Check sibling-sex (`male` vs. `female`) small cells across deaths, care gaps, and sensor drops.
    // Whenever either sex triggers `< 5` suppression while `all` is published, suppress BOTH sex rows
    // for that metric so subtracting the unsuppressed sex from `all` never reconstructs the `1..4` count.
    const maleB = ageSexAgg.get(`${age}|male`)!;
    const femaleB = ageSexAgg.get(`${age}|female`)!;
    const maleGap = Math.max(0, maleB.eligible_next_year - maleB.observed_next_year);
    const femaleGap = Math.max(0, femaleB.eligible_next_year - femaleB.observed_next_year);

    const anySexDeathsSmall =
      isSmallCell(maleB.patient_years - maleB.eligible_next_year) ||
      isSmallCell(femaleB.patient_years - femaleB.eligible_next_year);
    const anySexGapSmall =
      isSmallCell(maleGap) ||
      isSmallCell(maleB.eligible_next_year - maleGap) ||
      isSmallCell(femaleGap) ||
      isSmallCell(femaleB.eligible_next_year - femaleGap);
    const anySexDropSmall =
      isSmallCell(maleB.sensor_dropped_next) ||
      isSmallCell(maleB.sensor_observed_next - maleB.sensor_dropped_next) ||
      isSmallCell(femaleB.sensor_dropped_next) ||
      isSmallCell(femaleB.sensor_observed_next - femaleB.sensor_dropped_next);

    for (const sex of sexes) {
      const b = ageSexAgg.get(`${age}|${sex}`)!;
      if (b.patient_years === 0) continue;
      const careGap = Math.max(0, b.eligible_next_year - b.observed_next_year);
      const deathsSmall =
        isSmallCell(b.patient_years - b.eligible_next_year) || (sex !== "all" && anySexDeathsSmall);
      const gapSmall =
        isSmallCell(careGap) ||
        isSmallCell(b.eligible_next_year - careGap) ||
        (sex !== "all" && anySexGapSmall);
      const dropSmall =
        isSmallCell(b.sensor_dropped_next) ||
        isSmallCell(b.sensor_observed_next - b.sensor_dropped_next) ||
        (sex !== "all" && anySexDropSmall);
      out.push({
        age,
        sex,
        window: transWindow,
        patient_years: b.patient_years,
        with_pump: b.with_pump,
        with_any_sensor: b.with_any_sensor,
        pct_pump: pct(b.with_pump, b.patient_years),
        pct_any_sensor: pct(b.with_any_sensor, b.patient_years),
        eligible_next_year: deathsSmall ? null : b.eligible_next_year,
        observed_next_year: deathsSmall || gapSmall ? null : b.observed_next_year,
        care_gap_next_year: gapSmall ? null : careGap,
        // Also suppress care_gap_pct whenever deaths or care_gap are suppressed:
        // publishing care_gap / eligible_next_year alongside care_gap allows back-solving
        // the suppressed denominator (eligible_next_year) and recovering 1..4 deaths.
        care_gap_pct: deathsSmall || gapSmall ? null : pct(careGap, b.eligible_next_year),
        sensor_dropped_next_year_pct: dropSmall
          ? null
          : pct(b.sensor_dropped_next, b.sensor_observed_next),
      });
    }
  }
  return out;
}

export type NdrAggregate = {
  rowsScanned: number;
  years: number[];
  byYearCohort: NdrYearRow[];
  byRegionYearCohort: NdrRegionYearRow[];
  transitionByAge: NdrTransitionRow[];
  transitionCohort: NdrTransitionCohortRow[];
  byDistrictLatest: NdrDistrictRow[];
  byAgeSexTech: NdrAgeSexTechRow[];
  byPediatricAgeBand: NdrPediatricAgeBandRow[];
  youthOnsetByYear: NdrYouthOnsetRow[];
  onsetByAge: NdrOnsetByAgeRow[];
  onsetByAgeAnnualRaw: ReturnType<OnsetByAgeAccumulator["rawAnnual"]>;
  strictInsulinOnly: NdrStrictInsulinOnlyRow[];
  strictMortalityRaw: RawStrictMortalityAgeCell[];
  adjunctTherapy: NdrAdjunctTherapyRow[];
  devicePersistence: NdrDevicePersistenceRow[];
  regionEspAgeCounts: Map<string, number[]>;
  trendsBySex: SexSplitTables["trendsBySex"];
  byRegionSex: SexSplitTables["byRegionSex"];
  youthOnsetBySex: SexSplitTables["youthOnsetBySex"];
  sexAudit: SexSplitTables["report"];
};

/** Empty result for builds without the NR-18-01 raw file, so every downstream table stays empty. */
export function emptyNdrAggregate(): NdrAggregate {
  return {
    rowsScanned: 0,
    years: [],
    byYearCohort: [],
    byRegionYearCohort: [],
    transitionByAge: [],
    transitionCohort: [],
    byDistrictLatest: [],
    byAgeSexTech: [],
    youthOnsetByYear: [],
    byPediatricAgeBand: [],
    onsetByAge: [],
    onsetByAgeAnnualRaw: [],
    strictInsulinOnly: [],
    strictMortalityRaw: [],
    adjunctTherapy: [],
    devicePersistence: [],
    regionEspAgeCounts: new Map<string, number[]>(),
    ...emptySexSplit(),
  };
}

/**
 * Streams UZIS National Diabetes Register (`NR-18-01`, ~16M patient-years) in a single pass
 * and outputs 4 aggregated tables (trends, regions, 14-25 transition, 77 districts) with full
 * primary, complementary, secondary, and cross-table `< 5` statistical disclosure control.
 */
export async function aggregateUzisNdr(filePath: string): Promise<NdrAggregate> {
  const rows = new NdrRowAccumulator();
  const districtBuckets = new Map<
    string,
    {
      year: number;
      region_code: string;
      region_name: string;
      district_code: string;
      district_name: string;
      cohort: "youth_0_19_insulin_only" | "insulin_only_all";
      patients: number;
      with_pump: number;
      with_any_sensor: number;
    }
  >();
  const youthTimeline = new Map<number, Map<number, number>>();
  const ageSexTech = new AgeSexTechAccumulator();
  const pediatricAgeBands = new PediatricAgeBandAccumulator();
  const youthOnset = new YouthOnsetAccumulator();
  const onsetByAge = new OnsetByAgeAccumulator();
  const strictCohort = new StrictInsulinOnlyAccumulator();
  const strictMortality = new StrictMortalityAccumulator();
  const adjunctCohort = new AdjunctTherapyAccumulator();
  const persistence = new DevicePersistenceAccumulator();
  // 18-band ESP 2013 age distribution per `(year, region_code)` for direct age standardization (#11).
  const regionEspAgeCounts = new Map<string, number[]>();
  const yearsSet = new Set<number>();

  const rowsScanned = await streamCsvRows(
    filePath,
    (row, h) => {
      const year = intAt(row, h.get("rok"));
      if (year < 2000) return;
      yearsSet.add(year);

      const ageRange = parseNzisAgeRange(intAt(row, h.get("vek_kod")));
      const sexCode = intAt(row, h.get("pohlavi"));
      const regCode = strAt(row, h.get("kraj_bydliste")).toUpperCase() || "CZ099";
      const distCode = strAt(row, h.get("okres_bydliste")).toUpperCase() || "CZ0999";
      const died = intAt(row, h.get("rok_umrti")) === year;

      const rawAtc = strAt(row, h.get("dm_antidiabetika_seznam"));
      const atc = classifyAtcList(rawAtc);
      const pump = intAt(row, h.get("dm_prostredky_ip")) === 1;
      const cgm = intAt(row, h.get("dm_prostredky_cgm")) === 1;
      const fgm = intAt(row, h.get("dm_prostredky_fgm")) === 1;
      const flags = { insulin: atc.hasInsulin, pump, cgm, fgm, died };

      rows.addTrend(year, "all_dm", sexCode, flags);
      // Strict insulin-only & adjunct therapy cohorts need every record of every patient.
      const pid = intAt(row, h.get("id_pacient"));
      strictCohort.add(pid, year, ageRange, sexCode, atc.hasInsulin, atc.hasOralNonInsulin);
      strictMortality.add(
        pid,
        year,
        ageRange,
        sexCode,
        atc.hasInsulin,
        atc.hasOralNonInsulin,
        died
      );
      adjunctCohort.add(pid, year, ageRange, rawAtc, atc.hasInsulin, atc.hasOralNonInsulin);

      const isYouth = ageRange !== null && ageRange.to <= 19;
      const isInsulinOnly = atc.hasInsulin && !atc.hasOralNonInsulin;
      persistence.add(pid, year, ageRange, sexCode, isInsulinOnly, { pump, sensor: cgm || fgm });
      const isUnder40 = ageRange !== null && ageRange.to <= 39;

      const bumpDistrict = (cohort: "youth_0_19_insulin_only" | "insulin_only_all") => {
        if (year < 2024) return;
        const key = `${year}|${regCode}|${distCode}|${cohort}`;
        let d = districtBuckets.get(key);
        if (!d) {
          d = {
            year,
            region_code: regCode,
            region_name: regionName(regCode),
            district_code: distCode,
            district_name: districtName(distCode),
            cohort,
            patients: 0,
            with_pump: 0,
            with_any_sensor: 0,
          };
          districtBuckets.set(key, d);
        }
        d.patients += 1;
        if (pump) d.with_pump += 1;
        if (cgm || fgm) d.with_any_sensor += 1;
      };

      if (isYouth) {
        rows.addTrend(year, "youth_0_19", sexCode, flags);
        rows.addRegion(year, regCode, "youth_0_19", sexCode, flags);
        if (isInsulinOnly) {
          rows.addTrend(year, "youth_0_19_insulin_only", sexCode, flags);
          rows.addRegion(year, regCode, "youth_0_19_insulin_only", sexCode, flags);
          bumpDistrict("youth_0_19_insulin_only");
        }
      }
      if (isInsulinOnly) {
        ageSexTech.add(year, ageRange, sexCode, { pump, cgm, fgm });
        if (ageRange !== null && regCode !== "CZ099") {
          const espKey = `${year}|${regCode}`;
          let espArr = regionEspAgeCounts.get(espKey);
          if (!espArr) {
            espArr = new Array<number>(ESP_2013_BANDS.length).fill(0);
            regionEspAgeCounts.set(espKey, espArr);
          }
          const idx = ageToEspBandIndex(ageRange.from);
          espArr[idx] = (espArr[idx] ?? 0) + 1;
        }
        if (isYouth) pediatricAgeBands.add(year, ageRange, sexCode, { pump, cgm, fgm });
        rows.addTrend(year, "insulin_only_all", sexCode, flags);
        rows.addRegion(year, regCode, "insulin_only_all", sexCode, flags);
        bumpDistrict("insulin_only_all");
        if (isUnder40) {
          rows.addTrend(year, "insulin_only_0_39", sexCode, flags);
          rows.addRegion(year, regCode, "insulin_only_0_39", sexCode, flags);
        }
      }

      if (ageRange !== null && ageRange.to <= 60) {
        onsetByAge.add(pid, year, ageRange, sexCode, isInsulinOnly, { pump, cgm, fgm });
        if (ageRange.to <= 20) {
          youthOnset.add(pid, year, ageRange, isInsulinOnly, { pump, cgm, fgm }, sexCode);
        }
      }

      if (
        year >= 2018 &&
        ageRange !== null &&
        ageRange.from === ageRange.to &&
        ageRange.from >= 14 &&
        ageRange.from <= 26
      ) {
        if (pid > 0) {
          let pYears = youthTimeline.get(pid);
          if (!pYears) {
            pYears = new Map<number, number>();
            youthTimeline.set(pid, pYears);
          }
          // Validate sexCode explicitly: NZIS unknown sex (9) would otherwise mask via 9 & 0x3 === 1 into male.
          const normalizedSex = sexCode === 1 ? 1 : sexCode === 2 ? 2 : 0;
          pYears.set(
            year,
            (ageRange.from & BIT_AGE_MASK) |
              (pump ? BIT_PUMP : 0) |
              (cgm || fgm ? BIT_SENSOR : 0) |
              (died ? BIT_DIED : 0) |
              (isInsulinOnly ? BIT_INSULIN_ONLY : 0) |
              ((normalizedSex & BIT_SEX_MASK) << BIT_SEX_SHIFT)
          );
        }
      }
    },
    {
      requiredHeaders: [
        "id_pacient",
        "rok",
        "pohlavi",
        "vek_kod",
        "kraj_bydliste",
        "okres_bydliste",
        "rok_umrti",
        "dm_antidiabetika_seznam",
        "dm_prostredky_ip",
        "dm_prostredky_cgm",
        "dm_prostredky_fgm",
      ],
      datasetLabel: "ÚZIS NDR NR-18-01",
    }
  );

  const sortedYears = [...yearsSet].sort((a, b) => a - b);
  const latestYear = sortedYears[sortedYears.length - 1] ?? 0;

  const byYearCohort: NdrYearRow[] = finalizeTrendRows(rows.trendRaw("all"));
  const byRegionProtected = protectRegionRows(rows.regionRaw("all"));
  protectSensorRanges(
    { trends: byYearCohort, regions: byRegionProtected },
    { trends: rows.trendRaw("all"), regions: rows.regionRaw("all"), latestYear }
  );
  const byRegionYearCohort: NdrRegionYearRow[] = attachWilsonConfidenceIntervals(byRegionProtected);

  const byDistrictProtected = syncDistrictSecondaryWithRegions(
    applySecondaryDistrictSuppression(
      [...districtBuckets.values()]
        .filter((d) => d.year === latestYear && d.district_code !== "CZ0999")
        .map((d) => applySmallCellSuppression(d)),
      districtBuckets
    ),
    byRegionProtected
  ).sort(
    (a, b) =>
      a.cohort.localeCompare(b.cohort) ||
      a.region_code.localeCompare(b.region_code) ||
      a.district_code.localeCompare(b.district_code)
  );
  const byDistrictLatest: NdrDistrictRow[] = attachWilsonConfidenceIntervals(byDistrictProtected);

  // The sex split audits itself against these linked tables, so it gets their raw counts too.
  const byAgeSexTech = ageSexTech.finalize();
  const byPediatricAgeBand = pediatricAgeBands.finalize();
  const youthOnsetByYear = youthOnset.finalize(sortedYears);
  const onsetByAgeRows = onsetByAge.finalize(sortedYears);
  const strictRaw = strictCohort.rawRows();
  const strictInsulinOnly = finalizeStrictInsulinOnlyRows(strictRaw);
  const sexSplit = buildSexSplitTables({
    trendRaw: (sex) => rows.trendRaw(sex),
    regionRaw: (sex) => rows.regionRaw(sex),
    onsetRaw: youthOnset.rawBySex(sortedYears),
    trends: byYearCohort,
    regions: byRegionYearCohort,
    onset: youthOnsetByYear,
    ageSexTech: { raw: ageSexTech.rawRows(), published: byAgeSexTech },
    pediatric: { raw: pediatricAgeBands.rawRows(), published: byPediatricAgeBand },
    strict: { raw: strictRaw, published: strictInsulinOnly },
    onsetByAge: { raw: onsetByAge.raw(sortedYears), published: onsetByAgeRows },
    districts: {
      raw: [...districtBuckets.values()].filter((d) => d.year === latestYear),
      published: byDistrictProtected,
    },
    latestYear,
  });

  return {
    rowsScanned,
    years: sortedYears,
    byYearCohort,
    byRegionYearCohort,
    transitionByAge: summarizeTransition(youthTimeline, sortedYears),
    transitionCohort: summarizeClosedTransitionCohorts(youthTimeline, sortedYears),
    byDistrictLatest,
    byAgeSexTech,
    byPediatricAgeBand,
    youthOnsetByYear,
    onsetByAge: onsetByAgeRows,
    onsetByAgeAnnualRaw: onsetByAge.rawAnnual(sortedYears),
    strictInsulinOnly,
    strictMortalityRaw: strictMortality.rawAgeSexCells(sortedYears),
    adjunctTherapy: adjunctCohort.finalize(sortedYears),
    devicePersistence: finalizePersistenceRows(
      persistence.raw(sortedYears, (pid) => strictCohort.hasStrictHistory(pid))
    ),
    regionEspAgeCounts,
    trendsBySex: sexSplit.trendsBySex,
    byRegionSex: sexSplit.byRegionSex,
    youthOnsetBySex: sexSplit.youthOnsetBySex,
    sexAudit: sexSplit.report,
  };
}
