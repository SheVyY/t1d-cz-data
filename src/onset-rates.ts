// Annual national rates of newly recorded insulin-only patients per 100,000 inhabitants
// by calendar year (2015-2024 after 5-year washout 2010-2014), 5-year age band (0-4 to 55-59),
// and sex (all, male, female) using CZSO OBY02D mid-year July 1 population denominators (#40).
import { crudeRatePer100k } from "./esp2013.ts";
import { runToFixedPoint } from "./fixed-point.ts";
import { isSmallCell, type SuppressionFlag } from "./regions.ts";
import { ONSET_AGE_BANDS, type OnsetAgeBand } from "./uzis-ndr-pediatric.ts";
import type { NdrSexStratum } from "./uzis-ndr-types.ts";

export type RawAnnualOnsetBucket = {
  year: number;
  age_band: OnsetAgeBand;
  sex: NdrSexStratum;
  new_patients_y0: number;
  persistent_y0_y1: number;
};

export type NdrOnsetRateRow = {
  year: number;
  age_band: OnsetAgeBand;
  sex: NdrSexStratum;
  suppression_flag: SuppressionFlag;
  csu_pop_midyear: number;
  new_patients_y0: number | null;
  rate_y0_per_100k: number | null;
  rate_y0_ci_low: number | null;
  rate_y0_ci_high: number | null;
  persistent_y0_y1: number | null;
  rate_persistent_per_100k: number | null;
  rate_persistent_ci_low: number | null;
  rate_persistent_ci_high: number | null;
};

const SEX_ORDER: readonly NdrSexStratum[] = ["all", "male", "female"];
type MetricKey = "new_patients_y0" | "persistent_y0_y1";
const METRICS: readonly MetricKey[] = ["new_patients_y0", "persistent_y0_y1"];

type CellState = {
  raw: RawAnnualOnsetBucket;
  pop: number;
  sup: Record<MetricKey, boolean>;
};

/**
 * Joins annual 5-year-band x sex onset counts from NDR (`NR-18-01`) with CZSO `OBY02D`
 * mid-year (July 1) Czech population denominators and computes crude rates per 100,000
 * with 95% Byar Poisson confidence intervals and airtight `< 5` SDC suppression:
 * - primary `< 5` on `new_patients_y0` and `persistent_y0_y1`
 * - complementary `new_patients_y0 - persistent_y0_y1` in `1..4`
 * - unknown-sex residual (`all - male - female` in `1..4`) and sibling-sex pairing
 * - 10-year window secondary suppression per `(age_band, sex)` so pooled totals in
 *   `t1d-ndr-onset-by-age` cannot back-solve a single hidden year.
 */
export function buildOnsetRatesByAgeSex(
  rawBuckets: readonly RawAnnualOnsetBucket[],
  czPopByYearAgeSex: ReadonlyMap<string, number>
): NdrOnsetRateRow[] {
  if (rawBuckets.length === 0) return [];

  const years = [...new Set(rawBuckets.map((r) => r.year))].sort((a, b) => a - b);
  const state = new Map<string, CellState>();

  for (const raw of rawBuckets) {
    const pop = czPopByYearAgeSex.get(`${raw.year}|${raw.age_band}|${raw.sex}`);
    if (pop === undefined || pop <= 0) continue;
    const supY0 = isSmallCell(raw.new_patients_y0);
    const supPers =
      supY0 ||
      isSmallCell(raw.persistent_y0_y1) ||
      isSmallCell(raw.new_patients_y0 - raw.persistent_y0_y1);
    state.set(`${raw.year}|${raw.age_band}|${raw.sex}`, {
      raw,
      pop,
      sup: { new_patients_y0: supY0, persistent_y0_y1: supPers },
    });
  }

  // Residual unknown-sex check before iterating to fixed point.
  for (const year of years) {
    for (const band of ONSET_AGE_BANDS) {
      const a = state.get(`${year}|${band}|all`);
      const m = state.get(`${year}|${band}|male`);
      const f = state.get(`${year}|${band}|female`);
      if (!a || !m || !f) continue;
      for (const mk of METRICS) {
        if (isSmallCell(a.raw[mk] - m.raw[mk] - f.raw[mk])) {
          m.sup[mk] = true;
          f.sup[mk] = true;
        }
      }
    }
  }

  // Fixed-point propagation: sibling sex pairing + 10-year window secondary suppression
  // + 0-19 pediatric cross-table protection (against t1d-ndr-onset-adoption-by-sex) + y0 -> persistent.
  const PEDIATRIC_BANDS: readonly OnsetAgeBand[] = ["0-4", "5-9", "10-14", "15-19"];
  runToFixedPoint("t1d-ndr-onset-rates-by-age-sex", 100, () => {
    let changed = false;

    for (const cell of state.values()) {
      if (cell.sup.new_patients_y0 && !cell.sup.persistent_y0_y1) {
        cell.sup.persistent_y0_y1 = true;
        changed = true;
      }
    }

    // Sibling sex pairing (if male, female, or all is suppressed, hide male & female together).
    for (const year of years) {
      for (const band of ONSET_AGE_BANDS) {
        const a = state.get(`${year}|${band}|all`);
        const m = state.get(`${year}|${band}|male`);
        const f = state.get(`${year}|${band}|female`);
        if (!a || !m || !f) continue;
        for (const mk of METRICS) {
          if (a.sup[mk] || m.sup[mk] || f.sup[mk]) {
            if (!m.sup[mk]) {
              m.sup[mk] = true;
              changed = true;
            }
            if (!f.sup[mk]) {
              f.sup[mk] = true;
              changed = true;
            }
          }
        }
      }
    }

    // Pediatric 0-19 secondary suppression per (year, sex) against t1d-ndr-onset-adoption(-by-sex).
    for (const year of years) {
      for (const sex of SEX_ORDER) {
        const ped = PEDIATRIC_BANDS.map((b) => state.get(`${year}|${b}|${sex}`)).filter(
          (c): c is CellState => c !== undefined
        );
        const hidden = ped.filter((c) => c.sup.new_patients_y0);
        if (hidden.length === 1) {
          const candidates = ped
            .filter((c) => !c.sup.new_patients_y0 && c.raw.new_patients_y0 > 0)
            .sort((x, y) => x.raw.new_patients_y0 - y.raw.new_patients_y0);
          if (candidates[0]) {
            candidates[0].sup.new_patients_y0 = true;
            changed = true;
          }
        }
      }
    }

    // 10-year window secondary suppression per (age_band, sex) against t1d-ndr-onset-by-age totals.
    for (const band of ONSET_AGE_BANDS) {
      for (const sex of SEX_ORDER) {
        const series = years
          .map((y) => state.get(`${y}|${band}|${sex}`))
          .filter((c): c is CellState => c !== undefined);
        for (const mk of METRICS) {
          const hidden = series.filter((c) => c.sup[mk]);
          if (hidden.length === 1) {
            const candidates = series
              .filter((c) => !c.sup[mk] && c.raw[mk] > 0)
              .sort((x, y) => x.raw[mk] - y.raw[mk] || x.raw.year - y.raw.year);
            if (candidates[0]) {
              candidates[0].sup[mk] = true;
              changed = true;
            }
          }
        }
      }
    }

    return changed;
  });

  const out: NdrOnsetRateRow[] = [];
  for (const year of years) {
    for (const band of ONSET_AGE_BANDS) {
      for (const sex of SEX_ORDER) {
        const cell = state.get(`${year}|${band}|${sex}`);
        if (!cell) continue;
        const { raw, pop, sup } = cell;
        const y0 = sup.new_patients_y0 ? null : raw.new_patients_y0;
        const pers = sup.persistent_y0_y1 ? null : raw.persistent_y0_y1;
        const rY0 = crudeRatePer100k(y0, pop);
        const rPers = crudeRatePer100k(pers, pop);
        const flag: SuppressionFlag = sup.new_patients_y0
          ? "primary"
          : sup.persistent_y0_y1
            ? "partial"
            : "none";
        out.push({
          year,
          age_band: band,
          sex,
          suppression_flag: flag,
          csu_pop_midyear: pop,
          new_patients_y0: y0,
          rate_y0_per_100k: rY0.rate,
          rate_y0_ci_low: rY0.ci_low,
          rate_y0_ci_high: rY0.ci_high,
          persistent_y0_y1: pers,
          rate_persistent_per_100k: rPers.rate,
          rate_persistent_ci_low: rPers.ci_low,
          rate_persistent_ci_high: rPers.ci_high,
        });
      }
    }
  }
  return out;
}
