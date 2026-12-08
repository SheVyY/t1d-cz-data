// Trend and region buckets of UZIS NDR (NR-18-01) kept per sex stratum (#258).
// Why: the `all` stratum must reproduce `t1d-ndr-trends` and `t1d-ndr-by-region` exactly, while
// `male` and `female` feed the new sex tables from the same single pass over the register.
import { isSmallCell, pct, regionName } from "./regions.ts";
import {
  applyNestedCohortTrendsSdc,
  applySecondaryRegionSuppression,
  type NdrRegionSdcRow,
  type NdrTrendSdcRow,
} from "./sdc.ts";
import type { NdrSexStratum } from "./uzis-ndr-demographics.ts";

/** Cohorts of `t1d-ndr-trends`. */
export type NdrTrendCohort = NdrTrendSdcRow["cohort"];
/** Cohorts of `t1d-ndr-by-region` (no `all_dm`). */
export type NdrRegionCohort = NdrRegionSdcRow["cohort"];

/** Unsuppressed counts for one year, cohort and sex. */
export type RawTrendBucket = {
  year: number;
  cohort: NdrTrendCohort;
  patients: number;
  with_insulin: number;
  with_pump: number;
  with_cgm: number;
  with_fgm: number;
  with_any_sensor: number;
  deaths_in_year: number;
};

/** Unsuppressed counts for one year, region, cohort and sex. */
export type RawRegionBucket = {
  year: number;
  region_code: string;
  region_name: string;
  cohort: NdrRegionCohort;
  patients: number;
  with_pump: number;
  with_cgm: number;
  with_fgm: number;
  with_any_sensor: number;
};

/** Treatment and outcome flags of one patient-year. */
export type NdrRowFlags = {
  insulin: boolean;
  pump: boolean;
  cgm: boolean;
  fgm: boolean;
  died: boolean;
};

/** Published order of the sex strata. */
export const NDR_SEX_STRATA: readonly NdrSexStratum[] = ["all", "male", "female"];

/** Strata one record counts in: `pohlavi` 1 and 2 add to their sex, any other code only to `all`. */
export function sexStrataOf(sexCode: number): readonly NdrSexStratum[] {
  if (sexCode === 1) return ["all", "male"];
  if (sexCode === 2) return ["all", "female"];
  return ["all"];
}

const perSex = <T>() =>
  new Map<NdrSexStratum, Map<string, T>>(NDR_SEX_STRATA.map((s) => [s, new Map()]));

/** Counts trend and region rows for `all`, `male` and `female` at once. */
export class NdrRowAccumulator {
  private readonly trends = perSex<RawTrendBucket>();
  private readonly regions = perSex<RawRegionBucket>();

  /** Adds one patient-year to `${year}|${cohort}` in every stratum of `sexCode`. */
  addTrend(year: number, cohort: NdrTrendCohort, sexCode: number, f: NdrRowFlags): void {
    const key = `${year}|${cohort}`;
    for (const sex of sexStrataOf(sexCode)) {
      const buckets = this.trends.get(sex)!;
      let e = buckets.get(key);
      if (!e) {
        e = {
          year,
          cohort,
          patients: 0,
          with_insulin: 0,
          with_pump: 0,
          with_cgm: 0,
          with_fgm: 0,
          with_any_sensor: 0,
          deaths_in_year: 0,
        };
        buckets.set(key, e);
      }
      e.patients += 1;
      if (f.insulin) e.with_insulin += 1;
      if (f.pump) e.with_pump += 1;
      if (f.cgm) e.with_cgm += 1;
      if (f.fgm) e.with_fgm += 1;
      if (f.cgm || f.fgm) e.with_any_sensor += 1;
      if (f.died) e.deaths_in_year += 1;
    }
  }

  /** Adds one patient-year to `${year}|${regCode}|${cohort}` in every stratum of `sexCode`. */
  addRegion(
    year: number,
    regCode: string,
    cohort: NdrRegionCohort,
    sexCode: number,
    f: Omit<NdrRowFlags, "insulin" | "died">
  ): void {
    const key = `${year}|${regCode}|${cohort}`;
    for (const sex of sexStrataOf(sexCode)) {
      const buckets = this.regions.get(sex)!;
      let e = buckets.get(key);
      if (!e) {
        e = {
          year,
          region_code: regCode,
          region_name: regionName(regCode),
          cohort,
          patients: 0,
          with_pump: 0,
          with_cgm: 0,
          with_fgm: 0,
          with_any_sensor: 0,
        };
        buckets.set(key, e);
      }
      e.patients += 1;
      if (f.pump) e.with_pump += 1;
      if (f.cgm) e.with_cgm += 1;
      if (f.fgm) e.with_fgm += 1;
      if (f.cgm || f.fgm) e.with_any_sensor += 1;
    }
  }

  /** Raw trend buckets of one stratum, keyed `${year}|${cohort}`. */
  trendRaw(sex: NdrSexStratum): ReadonlyMap<string, RawTrendBucket> {
    return this.trends.get(sex)!;
  }

  /** Raw region buckets of one stratum, keyed `${year}|${region_code}|${cohort}`. */
  regionRaw(sex: NdrSexStratum): ReadonlyMap<string, RawRegionBucket> {
    return this.regions.get(sex)!;
  }
}

/** Trend rows with primary, complementary and nested-cohort `< 5` protection. */
export function finalizeTrendRows(raw: ReadonlyMap<string, RawTrendBucket>): NdrTrendSdcRow[] {
  return applyNestedCohortTrendsSdc(
    [...raw.values()]
      .map((r): NdrTrendSdcRow => ({
        ...r,
        deaths_in_year: isSmallCell(r.deaths_in_year) ? null : r.deaths_in_year,
        pct_pump: pct(r.with_pump, r.patients),
        pct_any_sensor: pct(r.with_any_sensor, r.patients),
      }))
      .sort((a, b) => a.year - b.year || a.cohort.localeCompare(b.cohort))
  );
}

function primaryRegionRow(r: RawRegionBucket): NdrRegionSdcRow {
  return {
    year: r.year,
    region_code: r.region_code,
    region_name: r.region_name,
    cohort: r.cohort,
    suppression_flag: "primary",
    patients: null,
    with_pump: null,
    with_cgm: null,
    with_fgm: null,
    with_any_sensor: null,
    pct_pump: null,
    pct_any_sensor: null,
  };
}

/**
 * Region rows with primary, complementary and secondary `< 5` protection, before confidence
 * intervals; districts sync against these rows.
 */
export function protectRegionRows(raw: ReadonlyMap<string, RawRegionBucket>): NdrRegionSdcRow[] {
  const rows = [...raw.values()].map((r): NdrRegionSdcRow => {
    if (isSmallCell(r.patients)) return primaryRegionRow(r);
    const small = (x: number) => isSmallCell(x) || isSmallCell(r.patients - x);
    const pSmall = small(r.with_pump);
    const cSmall = small(r.with_cgm);
    const fSmall = small(r.with_fgm);
    const sSmall = small(r.with_any_sensor);
    return {
      year: r.year,
      region_code: r.region_code,
      region_name: r.region_name,
      cohort: r.cohort,
      suppression_flag: pSmall || cSmall || fSmall || sSmall ? "partial" : "none",
      patients: r.patients,
      with_pump: pSmall ? null : r.with_pump,
      with_cgm: cSmall ? null : r.with_cgm,
      with_fgm: fSmall ? null : r.with_fgm,
      with_any_sensor: sSmall ? null : r.with_any_sensor,
      pct_pump: pSmall ? null : pct(r.with_pump, r.patients),
      pct_any_sensor: sSmall ? null : pct(r.with_any_sensor, r.patients),
    };
  });
  rows.sort(
    (a, b) =>
      b.year - a.year ||
      a.cohort.localeCompare(b.cohort) ||
      a.region_code.localeCompare(b.region_code)
  );
  return applySecondaryRegionSuppression(rows, raw);
}
