// Direct age standardization (European Standard Population 2013) and Poisson/Gamma 95% confidence
// intervals for Czech regional and district T1D epidemiological rates per 100,000 inhabitants.
// Reference: Eurostat (2013), Revision of the European Standard Population (ISBN 978-92-79-31094-2);
// Fay & Feuer (1997), Statistics in Medicine 16(7):791-801 (gamma CIs for directly standardized rates).

import { round2 } from "./stats.ts";

/**
 * Official 18-band European Standard Population 2013 (0-4 through 80-84 plus open-ended 85+).
 * Collapses Eurostat's `0` (1,000) + `1-4` (4,000) into `0-4` (5,000) and `85-89` (1,500) +
 * `90-94` (800) + `95+` (200) into `85+` (2,500) to align 1:1 with UZIS NR-18-01 `vek_kod`
 * (single years 0..84 plus `66085999` = 85+) and CSU OBY02D 5-year groups.
 */
export const ESP_2013_BANDS: ReadonlyArray<{ readonly label: string; readonly weight: number }> = [
  { label: "0-4", weight: 5000 },
  { label: "5-9", weight: 5500 },
  { label: "10-14", weight: 5500 },
  { label: "15-19", weight: 5500 },
  { label: "20-24", weight: 6000 },
  { label: "25-29", weight: 6000 },
  { label: "30-34", weight: 6500 },
  { label: "35-39", weight: 7000 },
  { label: "40-44", weight: 7000 },
  { label: "45-49", weight: 7000 },
  { label: "50-54", weight: 7000 },
  { label: "55-59", weight: 6500 },
  { label: "60-64", weight: 6000 },
  { label: "65-69", weight: 5500 },
  { label: "70-74", weight: 5000 },
  { label: "75-79", weight: 4000 },
  { label: "80-84", weight: 2500 },
  { label: "85+", weight: 2500 },
];

export const ESP_2013_TOTAL_WEIGHT = 100_000;
const Z_975 = 1.959963984540054;

/** Maps a single-year age (`0..120`) to its 0-based index in `ESP_2013_BANDS` (`0..17`). */
export function ageToEspBandIndex(age: number): number {
  if (!Number.isFinite(age) || age < 0) return 0;
  if (age >= 85) return 17;
  return Math.floor(age / 5);
}

export type RateWithCi = {
  rate: number | null;
  ci_low: number | null;
  ci_high: number | null;
};

/**
 * Computes a crude rate per `multiplier` (default 100,000) with a 95% Poisson confidence interval
 * via Byar's approximation (standard UK ONS / Eurostat formula; exact boundary `0..3.6889` when `events = 0`).
 * Preserves `null` whenever numerator or denominator is suppressed under `< 5` SDC.
 */
export function crudeRatePer100k(
  events: number | null,
  population: number | null,
  multiplier = 100_000
): RateWithCi {
  if (
    events === null ||
    population === null ||
    !Number.isFinite(events) ||
    !Number.isFinite(population) ||
    events < 0 ||
    population <= 0
  ) {
    return { rate: null, ci_low: null, ci_high: null };
  }
  const rate = (events / population) * multiplier;
  if (events === 0) {
    // Exact 95% Poisson upper bound for 0 events: -ln(0.025) = 3.68887945...
    const upper = (3.6888794541139363 / population) * multiplier;
    return { rate: 0, ci_low: 0, ci_high: round2(upper) };
  }
  const lowFactor = 1 - 1 / (9 * events) - Z_975 / (3 * Math.sqrt(events));
  const lowEvents = lowFactor > 0 ? events * lowFactor ** 3 : 0;
  const highBase = events + 1;
  const highFactor = 1 - 1 / (9 * highBase) + Z_975 / (3 * Math.sqrt(highBase));
  const highEvents = highBase * highFactor ** 3;
  return {
    rate: round2(rate),
    ci_low: round2((lowEvents / population) * multiplier),
    ci_high: round2((highEvents / population) * multiplier),
  };
}

/**
 * Computes a directly age-standardized rate (ASR) per 100,000 using the 18-band European Standard
 * Population 2013 (`ESP_2013_BANDS`), with a Fay-Feuer (1997) / Dobson gamma-based 95% confidence
 * interval computed via the Wilson-Hilferty cube-root approximation so bounds stay strictly non-negative.
 * Returns all `null` if any stratum has missing/zero population or total events < 20 (unstable ASR).
 */
export function directAgeStandardizedRatePer100k(
  countsByBand: readonly number[],
  popByBand: readonly number[]
): RateWithCi {
  if (countsByBand.length !== ESP_2013_BANDS.length || popByBand.length !== ESP_2013_BANDS.length) {
    throw new Error(`ESP 2013 requires exactly ${ESP_2013_BANDS.length} age bands.`);
  }
  let totalEvents = 0;
  let asr = 0;
  let variance = 0;
  let maxWeightOverPop = 0;

  for (let i = 0; i < ESP_2013_BANDS.length; i++) {
    const count = countsByBand[i]!;
    const pop = popByBand[i]!;
    if (!Number.isFinite(count) || !Number.isFinite(pop) || count < 0 || pop <= 0) {
      return { rate: null, ci_low: null, ci_high: null };
    }
    const w = ESP_2013_BANDS[i]!.weight;
    const scale = w / pop; // Already scaled to ESP_2013_TOTAL_WEIGHT = 100,000
    totalEvents += count;
    asr += scale * count;
    variance += scale * scale * count;
    if (scale > maxWeightOverPop) maxWeightOverPop = scale;
  }

  // Epidemiological reliability guard: direct ASR with < 20 total events has wide unstable CIs.
  if (totalEvents < 20 || asr <= 0 || variance <= 0) {
    return { rate: null, ci_low: null, ci_high: null };
  }

  // Fay & Feuer (1997) gamma interval via Wilson-Hilferty cube-root transform:
  // Lower: Gamma(shape = asr^2 / var, scale = var / asr) at p = 0.025
  // Upper: Gamma(shape = (asr + w_max)^2 / (var + w_max^2), scale = (var + w_max^2) / (asr + w_max)) at p = 0.975
  const kLow = (asr * asr) / variance;
  const sLow = variance / asr;
  const whLow = 1 - 1 / (9 * kLow) - Z_975 / Math.sqrt(9 * kLow);
  const ciLow = whLow > 0 ? sLow * kLow * whLow ** 3 : 0;

  const asrAdj = asr + maxWeightOverPop;
  const varAdj = variance + maxWeightOverPop * maxWeightOverPop;
  const kHigh = (asrAdj * asrAdj) / varAdj;
  const sHigh = varAdj / asrAdj;
  const whHigh = 1 - 1 / (9 * kHigh) + Z_975 / Math.sqrt(9 * kHigh);
  const ciHigh = sHigh * kHigh * whHigh ** 3;

  return {
    rate: round2(asr),
    ci_low: round2(Math.max(0, ciLow)),
    ci_high: round2(ciHigh),
  };
}
