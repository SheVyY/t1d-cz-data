// Paediatric 5-year age-band technology breakdown (0-4, 5-9, 10-14, 15-19; #165) and
// life-course onset age distribution (0-59 with Y0 + Y+1 persistent insulin-only filter; #166)
// streamed from UZIS NDR (NR-18-01) with full < 5 primary, complementary, sibling-sex,
// and cross-band statistical disclosure control (SDC).
import { isSmallCell, pct, type SuppressionFlag } from "./regions.ts";
import {
  applyCrossBandStep,
  PED_METRICS,
  type PedCellState,
  type PedMetric,
} from "./uzis-ndr-pediatric-bounds.ts";
import {
  PEDIATRIC_AGE_BANDS,
  type AgeRange,
  type AgeSexStratum,
  type PediatricAgeBand,
  type RawPedBucket,
} from "./uzis-ndr-types.ts";

export { PEDIATRIC_AGE_BANDS, type AgeSexStratum, type PediatricAgeBand, type RawPedBucket };

export type OnsetAgeBand =
  | "0-4"
  | "5-9"
  | "10-14"
  | "15-19"
  | "20-24"
  | "25-29"
  | "30-34"
  | "35-39"
  | "40-44"
  | "45-49"
  | "50-54"
  | "55-59";

export const ONSET_AGE_BANDS: readonly OnsetAgeBand[] = [
  "0-4",
  "5-9",
  "10-14",
  "15-19",
  "20-24",
  "25-29",
  "30-34",
  "35-39",
  "40-44",
  "45-49",
  "50-54",
  "55-59",
] as const;

const SEX_ORDER: readonly AgeSexStratum[] = ["all", "male", "female"];

export type NdrPediatricAgeBandRow = {
  year: number;
  age_band: PediatricAgeBand;
  sex: AgeSexStratum;
  suppression_flag: SuppressionFlag;
  patients: number | null;
  with_any_sensor: number | null;
  with_cgm: number | null;
  with_fgm: number | null;
  with_pump: number | null;
  with_pump_and_cgm: number | null;
  pct_any_sensor: number | null;
  pct_cgm: number | null;
  pct_fgm: number | null;
  pct_pump: number | null;
  pct_pump_and_cgm: number | null;
};

export type NdrOnsetByAgeRow = {
  window: string;
  age_band: OnsetAgeBand;
  sex: AgeSexStratum;
  suppression_flag: SuppressionFlag;
  new_patients_y0: number | null;
  persistent_y0_y1: number | null;
  annual_avg_persistent: number | null;
  share_of_0_39_persistent_pct: number | null;
  with_sensor_y0: number | null;
  with_pump_y0: number | null;
  pct_sensor_y0: number | null;
  pct_pump_y0: number | null;
};

function toPediatricBand(age: number): PediatricAgeBand | null {
  if (age < 0 || age > 19) return null;
  if (age <= 4) return "0-4";
  if (age <= 9) return "5-9";
  if (age <= 14) return "10-14";
  return "15-19";
}

function toOnsetBand(age: number): OnsetAgeBand | null {
  if (age < 0 || age > 59) return null;
  return ONSET_AGE_BANDS[Math.floor(age / 5)] ?? null;
}

/**
 * Tracks 5-year paediatric insulin-only bands (`0-4`, `5-9`, `10-14`, `15-19`) across years
 * and sexes with full `< 5` primary, complementary, sibling-sex, and 4-band cross-sum SDC (#165).
 */
export class PediatricAgeBandAccumulator {
  private readonly buckets = new Map<string, RawPedBucket>();
  private readonly minYear: number;

  constructor(minYear = 2015) {
    this.minYear = minYear;
  }

  add(
    year: number,
    ageRange: AgeRange | null,
    sexCode: number,
    flags: { pump: boolean; cgm: boolean; fgm: boolean }
  ): void {
    if (year < this.minYear || !ageRange || ageRange.to > 19) return;
    const band = toPediatricBand(ageRange.to);
    if (!band) return;
    const targets: AgeSexStratum[] =
      sexCode === 1 ? ["all", "male"] : sexCode === 2 ? ["all", "female"] : ["all"];
    const anySensor = flags.cgm || flags.fgm;
    const pumpAndCgm = flags.pump && flags.cgm;

    for (const sex of targets) {
      const k = `${year}|${band}|${sex}`;
      let b = this.buckets.get(k);
      if (!b) {
        b = {
          year,
          age_band: band,
          sex,
          patients: 0,
          with_any_sensor: 0,
          with_cgm: 0,
          with_fgm: 0,
          with_pump: 0,
          with_pump_and_cgm: 0,
        };
        this.buckets.set(k, b);
      }
      b.patients += 1;
      if (anySensor) b.with_any_sensor += 1;
      if (flags.cgm) b.with_cgm += 1;
      if (flags.fgm) b.with_fgm += 1;
      if (flags.pump) b.with_pump += 1;
      if (pumpAndCgm) b.with_pump_and_cgm += 1;
    }
  }

  /** Unsuppressed buckets; the sex split audits its links against them (#258). */
  rawRows(): readonly RawPedBucket[] {
    return [...this.buckets.values()];
  }

  finalize(): NdrPediatricAgeBandRow[] {
    const years = [...new Set([...this.buckets.values()].map((b) => b.year))].sort((a, b) => a - b);
    const out: NdrPediatricAgeBandRow[] = [];

    for (const year of years) {
      const state = new Map<string, PedCellState>();

      // 1. Primary, complementary, and within-row overlap suppression.
      for (const band of PEDIATRIC_AGE_BANDS) {
        for (const sex of SEX_ORDER) {
          const raw = this.buckets.get(`${year}|${band}|${sex}`);
          if (!raw || raw.patients === 0) continue;
          const pSmall = isSmallCell(raw.patients);
          const sup: Record<PedMetric, boolean> = {
            patients: pSmall,
            with_any_sensor:
              pSmall ||
              isSmallCell(raw.with_any_sensor) ||
              isSmallCell(raw.patients - raw.with_any_sensor),
            with_cgm:
              pSmall || isSmallCell(raw.with_cgm) || isSmallCell(raw.patients - raw.with_cgm),
            with_fgm:
              pSmall || isSmallCell(raw.with_fgm) || isSmallCell(raw.patients - raw.with_fgm),
            with_pump:
              pSmall || isSmallCell(raw.with_pump) || isSmallCell(raw.patients - raw.with_pump),
            with_pump_and_cgm:
              pSmall ||
              isSmallCell(raw.with_pump_and_cgm) ||
              isSmallCell(raw.patients - raw.with_pump_and_cgm),
          };
          // Prevent within-row residual/overlap recovery (dual-sensor, pump without rtCGM, sensor without AID).
          if (isSmallCell(raw.with_any_sensor - raw.with_cgm)) {
            sup.with_any_sensor = true;
            sup.with_cgm = true;
          }
          if (isSmallCell(raw.with_any_sensor - raw.with_fgm)) {
            sup.with_any_sensor = true;
            sup.with_fgm = true;
          }
          if (isSmallCell(raw.with_cgm + raw.with_fgm - raw.with_any_sensor)) {
            sup.with_cgm = true;
            sup.with_fgm = true;
          }
          if (isSmallCell(raw.with_pump - raw.with_pump_and_cgm)) {
            sup.with_pump_and_cgm = true;
          }
          if (isSmallCell(raw.with_cgm - raw.with_pump_and_cgm)) {
            sup.with_pump_and_cgm = true;
          }
          if (isSmallCell(raw.with_any_sensor - raw.with_pump_and_cgm)) {
            sup.with_pump_and_cgm = true;
          }
          state.set(`${band}|${sex}`, { raw, sup });
        }

        // Residual unknown sex check (all - male - female in 1..4).
        const a = state.get(`${band}|all`);
        const m = state.get(`${band}|male`);
        const f = state.get(`${band}|female`);
        if (a && m && f) {
          for (const mk of PED_METRICS) {
            if (isSmallCell(a.raw[mk] - m.raw[mk] - f.raw[mk])) {
              m.sup[mk] = true;
              f.sup[mk] = true;
            }
          }
        }
      }

      // 2. Fixed-point secondary suppression: sibling-sex (male/female) + 4-band cross-sum vs 0-19.
      let changed = true;
      while (changed) {
        changed = false;
        // 2a. Sibling-sex sync per band
        for (const band of PEDIATRIC_AGE_BANDS) {
          const m = state.get(`${band}|male`);
          const f = state.get(`${band}|female`);
          if (!m || !f) continue;
          for (const mk of PED_METRICS) {
            if (m.sup[mk] !== f.sup[mk]) {
              m.sup[mk] = true;
              f.sup[mk] = true;
              changed = true;
            }
          }
        }
        // 2b. 4-band cross-sum per sex, counting only hidden bands that bounds leave open (#258).
        if (applyCrossBandStep(state)) changed = true;
        // 2c. If patients is suppressed, all dependent counts in that row are suppressed.
        for (const entry of state.values()) {
          if (entry.sup.patients) {
            for (const mk of PED_METRICS) {
              if (!entry.sup[mk]) {
                entry.sup[mk] = true;
                changed = true;
              }
            }
          }
        }
      }

      for (const band of PEDIATRIC_AGE_BANDS) {
        for (const sex of SEX_ORDER) {
          const entry = state.get(`${band}|${sex}`);
          if (!entry) continue;
          const { raw, sup } = entry;
          const anySup = PED_METRICS.some((mk) => sup[mk]);
          const flag: SuppressionFlag = sup.patients ? "primary" : anySup ? "partial" : "none";
          out.push({
            year,
            age_band: band,
            sex,
            suppression_flag: flag,
            patients: sup.patients ? null : raw.patients,
            with_any_sensor: sup.with_any_sensor ? null : raw.with_any_sensor,
            with_cgm: sup.with_cgm ? null : raw.with_cgm,
            with_fgm: sup.with_fgm ? null : raw.with_fgm,
            with_pump: sup.with_pump ? null : raw.with_pump,
            with_pump_and_cgm: sup.with_pump_and_cgm ? null : raw.with_pump_and_cgm,
            pct_any_sensor: sup.with_any_sensor ? null : pct(raw.with_any_sensor, raw.patients),
            pct_cgm: sup.with_cgm ? null : pct(raw.with_cgm, raw.patients),
            pct_fgm: sup.with_fgm ? null : pct(raw.with_fgm, raw.patients),
            pct_pump: sup.with_pump ? null : pct(raw.with_pump, raw.patients),
            pct_pump_and_cgm: sup.with_pump_and_cgm
              ? null
              : pct(raw.with_pump_and_cgm, raw.patients),
          });
        }
      }
    }

    return out;
  }
}

/** Unsuppressed pooled counts of one `t1d-ndr-onset-by-age` row. */
export type RawOnsetAgeBucket = {
  age_band: OnsetAgeBand;
  sex: AgeSexStratum;
  new_patients_y0: number;
  persistent_y0_y1: number;
  with_sensor_y0: number;
  with_pump_y0: number;
};

/** Onset window bounds and raw buckets keyed `${age_band}|${sex}`. */
export type OnsetByAgeRaw = {
  minOnsetYear: number;
  maxOnsetYear: number;
  buckets: ReadonlyMap<string, RawOnsetAgeBucket>;
};

/**
 * Computes pooled 5-year age-at-first-NDR-record distribution (`0-4` through `55-59`) with both
 * raw `Y0` insulin-only counts and confirmed persistent (`Y0` + `Y+1` insulin-only) counts that
 * filter out ~85% of transient gestational diabetes (GDM) in women aged 25-39 (#166).
 */
export class OnsetByAgeAccumulator {
  // Tracks earliest NDR year (any regimen) for patients observed under age <= 60.
  private readonly minYear = new Map<number, number>();
  // Compact packed insulin-only records per pid: (year-2000)<<16 | age<<8 | sex<<4 | sensor<<1 | pump
  private readonly insRecords = new Map<number, number[]>();

  add(
    pid: number,
    year: number,
    ageRange: AgeRange | null,
    sexCode: number,
    isInsulinOnly: boolean,
    flags: { pump: boolean; cgm: boolean; fgm: boolean }
  ): void {
    if (pid <= 0 || !ageRange || ageRange.to > 60) return;
    const prev = this.minYear.get(pid);
    if (prev === undefined || year < prev) this.minYear.set(pid, year);
    if (!isInsulinOnly) return;

    const normSex = sexCode === 1 ? 1 : sexCode === 2 ? 2 : 0;
    const packed =
      (((year - 2000) & 0xff) << 16) |
      ((ageRange.to & 0x7f) << 8) |
      ((normSex & 0x3) << 4) |
      ((flags.cgm || flags.fgm ? 1 : 0) << 1) |
      (flags.pump ? 1 : 0);
    let list = this.insRecords.get(pid);
    if (!list) {
      list = [packed];
      this.insRecords.set(pid, list);
    } else {
      list.push(packed);
    }
  }

  /**
   * Onset window and unsuppressed counts per band and sex, or `null` when the register is too
   * short for a window. The sex split audits its links against these counts (#258).
   */
  raw(sortedYears: readonly number[]): OnsetByAgeRaw | null {
    if (sortedYears.length < 2) return null;
    const firstDataYear = sortedYears[0]!;
    const latestYear = sortedYears[sortedYears.length - 1]!;
    // Follow official NZIP 1768 5-year washout (2010-2014 -> 2015-2024) so Y+1 is always observable.
    const minOnsetYear = firstDataYear + 5;
    const maxOnsetYear = latestYear - 1;
    if (minOnsetYear > maxOnsetYear) return null;

    const buckets = new Map<string, RawOnsetAgeBucket>();
    for (const band of ONSET_AGE_BANDS) {
      for (const sex of SEX_ORDER) {
        buckets.set(`${band}|${sex}`, {
          age_band: band,
          sex,
          new_patients_y0: 0,
          persistent_y0_y1: 0,
          with_sensor_y0: 0,
          with_pump_y0: 0,
        });
      }
    }

    for (const [pid, list] of this.insRecords) {
      const fy = this.minYear.get(pid);
      if (fy === undefined || fy < minOnsetYear || fy > maxOnsetYear) continue;
      const y0Packed = list.find((p) => ((p >> 16) & 0xff) + 2000 === fy);
      if (y0Packed === undefined) continue;
      const age = (y0Packed >> 8) & 0x7f;
      const band = toOnsetBand(age);
      if (!band) continue;
      const sexCode = (y0Packed >> 4) & 0x3;
      const hasSensor = ((y0Packed >> 1) & 1) === 1;
      const hasPump = (y0Packed & 1) === 1;
      const isPersistent = list.some((p) => ((p >> 16) & 0xff) + 2000 === fy + 1);

      const targets: AgeSexStratum[] =
        sexCode === 1 ? ["all", "male"] : sexCode === 2 ? ["all", "female"] : ["all"];
      for (const sex of targets) {
        const b = buckets.get(`${band}|${sex}`)!;
        b.new_patients_y0 += 1;
        if (isPersistent) b.persistent_y0_y1 += 1;
        if (hasSensor) b.with_sensor_y0 += 1;
        if (hasPump) b.with_pump_y0 += 1;
      }
    }

    return { minOnsetYear, maxOnsetYear, buckets };
  }

  /** Annual unsuppressed counts per (year, 5-year age band, sex) for per-100,000 onset rates (#40). */
  rawAnnual(sortedYears: readonly number[]): Array<{
    year: number;
    age_band: OnsetAgeBand;
    sex: AgeSexStratum;
    new_patients_y0: number;
    persistent_y0_y1: number;
  }> {
    if (sortedYears.length < 2) return [];
    const minOnsetYear = sortedYears[0]! + 5;
    const maxOnsetYear = sortedYears[sortedYears.length - 1]! - 1;
    if (minOnsetYear > maxOnsetYear) return [];

    const buckets = new Map<
      string,
      {
        year: number;
        age_band: OnsetAgeBand;
        sex: AgeSexStratum;
        new_patients_y0: number;
        persistent_y0_y1: number;
      }
    >();
    for (let y = minOnsetYear; y <= maxOnsetYear; y++) {
      for (const band of ONSET_AGE_BANDS) {
        for (const sex of SEX_ORDER) {
          buckets.set(`${y}|${band}|${sex}`, {
            year: y,
            age_band: band,
            sex,
            new_patients_y0: 0,
            persistent_y0_y1: 0,
          });
        }
      }
    }

    for (const [pid, list] of this.insRecords) {
      const fy = this.minYear.get(pid);
      if (fy === undefined || fy < minOnsetYear || fy > maxOnsetYear) continue;
      const y0Packed = list.find((p) => ((p >> 16) & 0xff) + 2000 === fy);
      if (y0Packed === undefined) continue;
      const band = toOnsetBand((y0Packed >> 8) & 0x7f);
      if (!band) continue;
      const sexCode = (y0Packed >> 4) & 0x3;
      const isPersistent = list.some((p) => ((p >> 16) & 0xff) + 2000 === fy + 1);
      const targets: AgeSexStratum[] =
        sexCode === 1 ? ["all", "male"] : sexCode === 2 ? ["all", "female"] : ["all"];
      for (const sex of targets) {
        const b = buckets.get(`${fy}|${band}|${sex}`)!;
        b.new_patients_y0 += 1;
        if (isPersistent) b.persistent_y0_y1 += 1;
      }
    }
    return [...buckets.values()];
  }

  finalize(sortedYears: readonly number[]): NdrOnsetByAgeRow[] {
    const window = this.raw(sortedYears);
    if (!window) return [];
    const { minOnsetYear, maxOnsetYear, buckets } = window;
    const windowYears = maxOnsetYear - minOnsetYear + 1;
    const windowLabel = `${minOnsetYear}-${maxOnsetYear}`;

    const totalPersistent039BySex: Record<AgeSexStratum, number> = { all: 0, male: 0, female: 0 };
    for (const band of ONSET_AGE_BANDS.slice(0, 8)) {
      for (const sex of SEX_ORDER) {
        totalPersistent039BySex[sex] += buckets.get(`${band}|${sex}`)!.persistent_y0_y1;
      }
    }

    type MetricKey = "new_patients_y0" | "persistent_y0_y1" | "with_sensor_y0" | "with_pump_y0";
    const metricKeys: MetricKey[] = [
      "new_patients_y0",
      "persistent_y0_y1",
      "with_sensor_y0",
      "with_pump_y0",
    ];
    const state = new Map<string, { raw: RawOnsetAgeBucket; sup: Record<MetricKey, boolean> }>();

    for (const band of ONSET_AGE_BANDS) {
      for (const sex of SEX_ORDER) {
        const raw = buckets.get(`${band}|${sex}`)!;
        if (raw.new_patients_y0 === 0) continue;
        const nSmall = isSmallCell(raw.new_patients_y0);
        const sup: Record<MetricKey, boolean> = {
          new_patients_y0: nSmall,
          persistent_y0_y1:
            nSmall ||
            isSmallCell(raw.persistent_y0_y1) ||
            isSmallCell(raw.new_patients_y0 - raw.persistent_y0_y1),
          with_sensor_y0:
            nSmall ||
            isSmallCell(raw.with_sensor_y0) ||
            isSmallCell(raw.new_patients_y0 - raw.with_sensor_y0),
          with_pump_y0:
            nSmall ||
            isSmallCell(raw.with_pump_y0) ||
            isSmallCell(raw.new_patients_y0 - raw.with_pump_y0),
        };
        state.set(`${band}|${sex}`, { raw, sup });
      }
      // Sibling-sex sync
      const m = state.get(`${band}|male`);
      const f = state.get(`${band}|female`);
      if (m && f) {
        for (const mk of metricKeys) {
          if (m.sup[mk] !== f.sup[mk]) {
            m.sup[mk] = true;
            f.sup[mk] = true;
          }
        }
      }
    }

    const out: NdrOnsetByAgeRow[] = [];
    for (const band of ONSET_AGE_BANDS) {
      const isUnder40 = ONSET_AGE_BANDS.indexOf(band) < 8;
      for (const sex of SEX_ORDER) {
        const entry = state.get(`${band}|${sex}`);
        if (!entry) continue;
        const { raw, sup } = entry;
        const anySup = metricKeys.some((mk) => sup[mk]);
        const flag: SuppressionFlag = sup.new_patients_y0 ? "primary" : anySup ? "partial" : "none";
        const denom039 = totalPersistent039BySex[sex];
        out.push({
          window: windowLabel,
          age_band: band,
          sex,
          suppression_flag: flag,
          new_patients_y0: sup.new_patients_y0 ? null : raw.new_patients_y0,
          persistent_y0_y1: sup.persistent_y0_y1 ? null : raw.persistent_y0_y1,
          annual_avg_persistent: sup.persistent_y0_y1
            ? null
            : Number((raw.persistent_y0_y1 / windowYears).toFixed(1)),
          share_of_0_39_persistent_pct:
            !isUnder40 || sup.persistent_y0_y1 || denom039 <= 0
              ? null
              : pct(raw.persistent_y0_y1, denom039),
          with_sensor_y0: sup.with_sensor_y0 ? null : raw.with_sensor_y0,
          with_pump_y0: sup.with_pump_y0 ? null : raw.with_pump_y0,
          pct_sensor_y0: sup.with_sensor_y0 ? null : pct(raw.with_sensor_y0, raw.new_patients_y0),
          pct_pump_y0: sup.with_pump_y0 ? null : pct(raw.with_pump_y0, raw.new_patients_y0),
        });
      }
    }
    return out;
  }
}
