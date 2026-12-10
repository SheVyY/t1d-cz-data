// Biostatistical helpers for t1d-cz-data (#24):
// - 95% Wilson score confidence intervals for binomial proportions (safe at small district N and 0%/100% boundaries)
// - Crude rates per 1,000 NDR insulin-only patients (clinics & hospitalizations by region)

const Z_95 = 1.959963984540054; // 97.5th percentile of standard normal distribution
const Z2_95 = Z_95 * Z_95;

/** Rounds to two decimals (shared with the ESP 2013 module). */
export function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

/** Rounds to one decimal (mean days per hospital case). */
export function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

/** Mean per case rounded to one decimal; null when either count is missing or there is no case. */
export function meanOrNull(total: number | null, cases: number | null): number | null {
  return total === null || cases === null || cases === 0 ? null : round1(total / cases);
}

/**
 * Computes the 95% Wilson score confidence interval (in percentages `0..100`, rounded to 2 decimals)
 * for `k` successes out of `n` trials. Remains well-behaved for small denominators (e.g. n = 18)
 * and extreme proportions (0% or 100%) where Wald intervals fail.
 */
export function wilsonInterval95(k: number, n: number): { low: number; high: number } {
  if (!Number.isFinite(k) || !Number.isFinite(n) || n <= 0) {
    return { low: 0, high: 0 };
  }
  const clampedK = Math.max(0, Math.min(n, k));
  const p = clampedK / n;
  const denom = 1 + Z2_95 / n;
  const center = (p + Z2_95 / (2 * n)) / denom;
  const half = (Z_95 * Math.sqrt((p * (1 - p)) / n + Z2_95 / (4 * n * n))) / denom;
  return {
    low: round2(Math.max(0, (center - half) * 100)),
    high: round2(Math.min(100, (center + half) * 100)),
  };
}

/** Computes a crude rate per 1,000 denominator patients, returning null when either input is suppressed, invalid, or negative. */
export function ratePer1000(count: number | null, denominator: number | null): number | null {
  if (
    count === null ||
    denominator === null ||
    !Number.isFinite(count) ||
    !Number.isFinite(denominator) ||
    count < 0 ||
    denominator <= 0
  ) {
    return null;
  }
  return Math.round((count * 100_000) / denominator) / 100;
}

/** Attaches 95% Wilson score CIs to any post-SDC row carrying `(patients, with_pump, with_any_sensor)`. */
export function attachWilsonConfidenceIntervals<
  T extends {
    patients: number | null;
    with_pump: number | null;
    with_any_sensor: number | null;
  },
>(
  rows: readonly T[]
): Array<
  T & {
    pct_pump_ci_low: number | null;
    pct_pump_ci_high: number | null;
    cgm_share_ci_low: number | null;
    cgm_share_ci_high: number | null;
  }
> {
  return rows.map((row) => {
    const pumpCi =
      row.patients !== null && row.patients > 0 && row.with_pump !== null
        ? wilsonInterval95(row.with_pump, row.patients)
        : null;
    const sensorCi =
      row.patients !== null && row.patients > 0 && row.with_any_sensor !== null
        ? wilsonInterval95(row.with_any_sensor, row.patients)
        : null;
    return {
      ...row,
      pct_pump_ci_low: pumpCi ? pumpCi.low : null,
      pct_pump_ci_high: pumpCi ? pumpCi.high : null,
      cgm_share_ci_low: sensorCi ? sensorCi.low : null,
      cgm_share_ci_high: sensorCi ? sensorCi.high : null,
    };
  });
}
