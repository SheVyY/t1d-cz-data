// Shared < 5 suppression of the four NZIS age bands (0-19, 20-39, 40-59, 60+) of one row.
// Several measures (cases, bed days) share one mask, so a band hidden for one is hidden for all.
import { isSmallCell, parseNzisAgeRange } from "./regions.ts";

export type BandQuad = readonly [number, number, number, number];
export type BandMask = [boolean, boolean, boolean, boolean];

/** Index of the NZIS 5-year age code in the four published bands; null for unknown age. */
export function nzisBand4(ageCode: number): 0 | 1 | 2 | 3 | null {
  const range = parseNzisAgeRange(ageCode);
  if (!range) return null;
  if (range.from <= 19) return 0;
  if (range.from <= 39) return 1;
  if (range.from <= 59) return 2;
  return 3;
}

/**
 * Mask of hidden bands (true = hidden) for one row. The first measure picks the secondary cell.
 * `seed` forces bands hidden by a linked row (for example the other hospital type).
 */
export function jointBandMask(
  measures: readonly { total: number; raw: BandQuad }[],
  seed: readonly boolean[] = [false, false, false, false]
): BandMask {
  const all: BandMask = [true, true, true, true];
  const mask: BandMask = [seed[0] === true, seed[1] === true, seed[2] === true, seed[3] === true];
  for (const { total, raw } of measures) {
    // An unknown-age residual of 1 to 4 would leak if all four bands stayed visible.
    if (isSmallCell(total - (raw[0] + raw[1] + raw[2] + raw[3]))) return all;
    for (let i = 0; i < 4; i++) {
      if (isSmallCell(raw[i]!) || isSmallCell(total - raw[i]!)) mask[i] = true;
    }
  }
  const lead = measures[0]?.raw ?? [0, 0, 0, 0];
  // Secondary suppression: one hidden band is the total minus the rest (k = 1), and hidden bands
  // summing to at most k + 3 are each 1 to 4 (pigeonhole). Checked for every measure.
  for (let guard = 0; guard < 4; guard++) {
    const k = mask.filter(Boolean).length;
    if (k === 0 || k === 4) break;
    const leaks =
      k === 1 ||
      measures.some(({ raw }) => raw.reduce((acc, v, i) => (mask[i] ? acc + v : acc), 0) <= k + 3);
    if (!leaks) break;
    let bestIdx = -1;
    for (let i = 0; i < 4; i++) {
      if (!mask[i] && lead[i]! > 0 && (bestIdx === -1 || lead[i]! < lead[bestIdx]!)) bestIdx = i;
    }
    if (bestIdx === -1) return all;
    mask[bestIdx] = true;
  }
  return mask;
}
