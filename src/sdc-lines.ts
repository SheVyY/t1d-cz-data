// Complementary (secondary) suppression over additive lines: any group of published cells whose
// total is known or derivable from another table. A line with one hidden cell gives that cell away
// by subtraction, and a line whose hidden cells sum to at most `k + 3` proves each is below 5.
// Same rules as applySecondaryRegionSuppression in sdc.ts, written for whole-row suppression.
import { SMALL_CELL_THRESHOLD } from "./regions.ts";

export type LineCell = {
  hidden: boolean;
  /** Additive count the line total is made of (used to pick victims and test narrow sums). */
  weight: number;
};

export type SuppressionLine = readonly LineCell[];

function hideSmallestVisible(line: SuppressionLine, minWeight = 0): boolean {
  let victim: LineCell | null = null;
  for (const c of line) {
    if (c.hidden || c.weight < minWeight) continue;
    if (!victim || c.weight < victim.weight) victim = c;
  }
  if (!victim) return false;
  victim.hidden = true;
  return true;
}

/**
 * Hides extra cells until no line has exactly one hidden cell and no line's hidden cells sum to
 * `k + 3` or less. `partners` pairs lines that share one total (e.g. the same national total split
 * by region in one table and by site type in another): when a line cannot take a second hidden
 * cell itself, the partner line gets one, so the shared total stops being known.
 * Returns the number of cells hidden by this pass (complementary suppressions).
 */
export function applyLineSuppression(
  lines: readonly SuppressionLine[],
  partners: ReadonlyArray<readonly [number, number]> = []
): number {
  const partnerOf = new Map<number, number[]>();
  for (const [a, b] of partners) {
    partnerOf.set(a, [...(partnerOf.get(a) ?? []), b]);
    partnerOf.set(b, [...(partnerOf.get(b) ?? []), a]);
  }
  let added = 0;
  for (let pass = 0; pass < 100; pass++) {
    let changed = false;
    lines.forEach((line, i) => {
      const hidden = line.filter((c) => c.hidden);
      if (hidden.length === 1) {
        if (hideSmallestVisible(line)) {
          added += 1;
          changed = true;
          return;
        }
        // Single-cell line: only hiding a cell of a partner line makes the shared total unknown.
        for (const p of partnerOf.get(i) ?? []) {
          const partner = lines[p]!;
          if (partner.every((c) => !c.hidden) && hideSmallestVisible(partner)) {
            added += 1;
            changed = true;
          }
        }
        return;
      }
      if (hidden.length >= 2 && hidden.length < line.length) {
        const hiddenSum = hidden.reduce((s, c) => s + c.weight, 0);
        if (hiddenSum <= hidden.length + SMALL_CELL_THRESHOLD - 2) {
          if (hideSmallestVisible(line, SMALL_CELL_THRESHOLD) || hideSmallestVisible(line)) {
            added += 1;
            changed = true;
          }
        }
      }
    });
    if (!changed) return added;
  }
  throw new Error("applyLineSuppression: no fixed point after 100 passes");
}
