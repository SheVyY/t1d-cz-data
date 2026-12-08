// Incident youth (0-19, insulin-only) first-appearance technology onboarding tracker
// in UZIS NDR (NR-18-01, 2013-2025 after 2010-2012 washout): measures Y0 and Y+1 adoption
// of sensors, pumps, and Pump + rtCGM (AID proxy) with full < 5 SDC protection.
import { isSmallCell, pct, type SuppressionFlag } from "./regions.ts";
import type { AgeRange, NdrSexStratum } from "./uzis-ndr-types.ts";

export type NdrYouthOnsetRow = {
  year: number;
  suppression_flag: SuppressionFlag;
  new_patients: number | null;
  with_sensor_y0: number | null;
  with_cgm_y0: number | null;
  with_fgm_y0: number | null;
  with_pump_y0: number | null;
  with_pump_and_cgm_y0: number | null;
  pct_sensor_y0: number | null;
  pct_cgm_y0: number | null;
  pct_pump_y0: number | null;
  pct_pump_and_cgm_y0: number | null;
  observed_y1: number | null;
  pct_sensor_y1: number | null;
  pct_pump_y1: number | null;
  pct_pump_and_cgm_y1: number | null;
};

type YouthOnsetYearSnapshot = {
  age: number;
  insOnly: boolean;
  pump: boolean;
  cgm: boolean;
  fgm: boolean;
  sex: number;
};

export type RawOnsetBucket = {
  year: number;
  hasFollowUpYear: boolean;
  new_patients: number;
  with_sensor_y0: number;
  with_cgm_y0: number;
  with_fgm_y0: number;
  with_pump_y0: number;
  with_pump_and_cgm_y0: number;
  observed_y1: number;
  with_sensor_y1: number;
  with_pump_y1: number;
  with_pump_and_cgm_y1: number;
};

/**
 * Tracks first-seen calendar year (`Y0`) and immediate next-year (`Y+1`) technology adoption
 * for incident youth (`0–19`, insulin-only) in UZIS NDR (`NR-18-01`). Only stores patients with
 * `age <= 20` so memory stays tiny while preserving exact first-appearance washout (`2010–2012`).
 */
export class YouthOnsetAccumulator {
  private readonly firstYear = new Map<number, number>();
  private readonly snapshots = new Map<number, Map<number, YouthOnsetYearSnapshot>>();

  /** `sexCode` follows NDR `pohlavi` (1 male, 2 female); any other value counts only in `all`. */
  add(
    pid: number,
    year: number,
    ageRange: AgeRange | null,
    isInsulinOnly: boolean,
    flags: { pump: boolean; cgm: boolean; fgm: boolean },
    sexCode = 0
  ): void {
    if (pid <= 0 || !ageRange || ageRange.to > 20) return;
    const prev = this.firstYear.get(pid);
    if (prev === undefined || year < prev) this.firstYear.set(pid, year);

    let perYear = this.snapshots.get(pid);
    if (!perYear) {
      perYear = new Map();
      this.snapshots.set(pid, perYear);
    }
    perYear.set(year, {
      age: ageRange.to,
      insOnly: isInsulinOnly,
      pump: flags.pump,
      cgm: flags.cgm,
      fgm: flags.fgm,
      sex: sexCode,
    });
  }

  /** Suppressed onset rows for both sexes together (`t1d-ndr-onset-adoption`). */
  finalize(sortedYears: readonly number[]): NdrYouthOnsetRow[] {
    return finalizeYouthOnsetRows(this.rawBySex(sortedYears).get("all")!);
  }

  /**
   * Unsuppressed counts per onset year for `all`, `male` and `female`. Sex is taken from the
   * onset year; the sex split audits these raw counts before anything is published (#258).
   */
  rawBySex(sortedYears: readonly number[]): Map<NdrSexStratum, RawOnsetBucket[]> {
    const buckets = new Map<NdrSexStratum, Map<number, RawOnsetBucket>>([
      ["all", new Map()],
      ["male", new Map()],
      ["female", new Map()],
    ]);
    const done = () => new Map([...buckets].map(([sex, m]) => [sex, [...m.values()]]));
    if (sortedYears.length === 0) return done();
    const firstDataYear = sortedYears[0]!;
    const latestYear = sortedYears[sortedYears.length - 1]!;
    // Apply a 3-year washout from the first observed register year so prevalent cases are never counted as incident (#140).
    const minOnsetYear = firstDataYear + 3;

    for (const [pid, perYear] of this.snapshots) {
      const fy = this.firstYear.get(pid);
      if (fy === undefined || fy < minOnsetYear) continue;
      const r0 = perYear.get(fy);
      if (!r0 || r0.age > 19 || !r0.insOnly) continue;
      const r1 = fy < latestYear ? perYear.get(fy + 1) : undefined;
      const sexes: NdrSexStratum[] =
        r0.sex === 1 ? ["all", "male"] : r0.sex === 2 ? ["all", "female"] : ["all"];
      for (const sex of sexes) {
        const bySex = buckets.get(sex)!;
        let b = bySex.get(fy);
        if (!b) {
          b = emptyOnsetBucket(fy, fy < latestYear);
          bySex.set(fy, b);
        }
        tallyOnset(b, r0, r1);
      }
    }
    return done();
  }
}

function emptyOnsetBucket(year: number, hasFollowUpYear: boolean): RawOnsetBucket {
  return {
    year,
    hasFollowUpYear,
    new_patients: 0,
    with_sensor_y0: 0,
    with_cgm_y0: 0,
    with_fgm_y0: 0,
    with_pump_y0: 0,
    with_pump_and_cgm_y0: 0,
    observed_y1: 0,
    with_sensor_y1: 0,
    with_pump_y1: 0,
    with_pump_and_cgm_y1: 0,
  };
}

function tallyOnset(
  b: RawOnsetBucket,
  r0: YouthOnsetYearSnapshot,
  r1: YouthOnsetYearSnapshot | undefined
): void {
  b.new_patients += 1;
  if (r0.cgm || r0.fgm) b.with_sensor_y0 += 1;
  if (r0.cgm) b.with_cgm_y0 += 1;
  if (r0.fgm) b.with_fgm_y0 += 1;
  if (r0.pump) b.with_pump_y0 += 1;
  if (r0.pump && r0.cgm) b.with_pump_and_cgm_y0 += 1;
  if (!r1) return;
  b.observed_y1 += 1;
  if (r1.cgm || r1.fgm) b.with_sensor_y1 += 1;
  if (r1.pump) b.with_pump_y1 += 1;
  if (r1.pump && r1.cgm) b.with_pump_and_cgm_y1 += 1;
}

/** Applies primary, complementary, dual-sensor / AID overlap, and Y+1 attrition `< 5` SDC. */
export function finalizeYouthOnsetRows(rawRows: readonly RawOnsetBucket[]): NdrYouthOnsetRow[] {
  return [...rawRows]
    .sort((a, b) => a.year - b.year)
    .map((r): NdrYouthOnsetRow => {
      if (isSmallCell(r.new_patients)) {
        return {
          year: r.year,
          suppression_flag: "primary",
          new_patients: null,
          with_sensor_y0: null,
          with_cgm_y0: null,
          with_fgm_y0: null,
          with_pump_y0: null,
          with_pump_and_cgm_y0: null,
          pct_sensor_y0: null,
          pct_cgm_y0: null,
          pct_pump_y0: null,
          pct_pump_and_cgm_y0: null,
          observed_y1: null,
          pct_sensor_y1: null,
          pct_pump_y1: null,
          pct_pump_and_cgm_y1: null,
        };
      }

      const check0 = (val: number) => isSmallCell(val) || isSmallCell(r.new_patients - val);
      const with_sensor_y0: number | null = check0(r.with_sensor_y0) ? null : r.with_sensor_y0;
      let with_cgm_y0: number | null = check0(r.with_cgm_y0) ? null : r.with_cgm_y0;
      let with_fgm_y0: number | null = check0(r.with_fgm_y0) ? null : r.with_fgm_y0;
      const with_pump_y0: number | null = check0(r.with_pump_y0) ? null : r.with_pump_y0;
      let with_pump_and_cgm_y0: number | null = check0(r.with_pump_and_cgm_y0)
        ? null
        : r.with_pump_and_cgm_y0;

      if (with_cgm_y0 !== null && with_fgm_y0 !== null && with_sensor_y0 !== null) {
        if (isSmallCell(with_cgm_y0 + with_fgm_y0 - with_sensor_y0)) {
          if (with_fgm_y0 <= with_cgm_y0) with_fgm_y0 = null;
          else with_cgm_y0 = null;
        }
      }
      if (
        with_sensor_y0 !== null &&
        with_cgm_y0 !== null &&
        isSmallCell(with_sensor_y0 - with_cgm_y0)
      ) {
        with_cgm_y0 = null;
      }
      if (
        with_sensor_y0 !== null &&
        with_fgm_y0 !== null &&
        isSmallCell(with_sensor_y0 - with_fgm_y0)
      ) {
        with_fgm_y0 = null;
      }
      if (with_pump_y0 !== null && with_pump_and_cgm_y0 !== null) {
        if (isSmallCell(with_pump_y0 - with_pump_and_cgm_y0)) with_pump_and_cgm_y0 = null;
      }
      if (with_cgm_y0 !== null && with_pump_and_cgm_y0 !== null) {
        if (isSmallCell(with_cgm_y0 - with_pump_and_cgm_y0)) with_pump_and_cgm_y0 = null;
      }
      if (with_sensor_y0 !== null && with_pump_and_cgm_y0 !== null) {
        if (isSmallCell(with_sensor_y0 - with_pump_and_cgm_y0)) with_pump_and_cgm_y0 = null;
      }

      let observed_y1: number | null = null;
      let pct_sensor_y1: number | null = null;
      let pct_pump_y1: number | null = null;
      let pct_pump_and_cgm_y1: number | null = null;
      let y1Suppressed = false;

      if (r.hasFollowUpYear) {
        const obsLeak =
          isSmallCell(r.observed_y1) ||
          r.observed_y1 === 0 ||
          isSmallCell(r.new_patients - r.observed_y1);
        if (obsLeak) {
          y1Suppressed = true;
        } else {
          observed_y1 = r.observed_y1;
          const check1 = (val: number) => isSmallCell(val) || isSmallCell(r.observed_y1 - val);
          const s1Small = check1(r.with_sensor_y1);
          const p1Small = check1(r.with_pump_y1);
          const a1Small =
            check1(r.with_pump_and_cgm_y1) ||
            (!p1Small && isSmallCell(r.with_pump_y1 - r.with_pump_and_cgm_y1)) ||
            (!s1Small && isSmallCell(r.with_sensor_y1 - r.with_pump_and_cgm_y1));
          pct_sensor_y1 = s1Small ? null : pct(r.with_sensor_y1, r.observed_y1);
          pct_pump_y1 = p1Small ? null : pct(r.with_pump_y1, r.observed_y1);
          pct_pump_and_cgm_y1 = a1Small ? null : pct(r.with_pump_and_cgm_y1, r.observed_y1);
          y1Suppressed = s1Small || p1Small || a1Small;
        }
      }

      const y0Suppressed =
        with_sensor_y0 === null ||
        with_cgm_y0 === null ||
        with_fgm_y0 === null ||
        with_pump_y0 === null ||
        with_pump_and_cgm_y0 === null;

      return {
        year: r.year,
        suppression_flag: y0Suppressed || y1Suppressed ? "partial" : "none",
        new_patients: r.new_patients,
        with_sensor_y0,
        with_cgm_y0,
        with_fgm_y0,
        with_pump_y0,
        with_pump_and_cgm_y0,
        pct_sensor_y0: with_sensor_y0 === null ? null : pct(with_sensor_y0, r.new_patients),
        pct_cgm_y0: with_cgm_y0 === null ? null : pct(with_cgm_y0, r.new_patients),
        pct_pump_y0: with_pump_y0 === null ? null : pct(with_pump_y0, r.new_patients),
        pct_pump_and_cgm_y0:
          with_pump_and_cgm_y0 === null ? null : pct(with_pump_and_cgm_y0, r.new_patients),
        observed_y1,
        pct_sensor_y1,
        pct_pump_y1,
        pct_pump_and_cgm_y1,
      };
    });
}
