/**
 * Integer bounds of hidden cells under equations, inequalities and `x >= 0` (#258).
 *
 * Why: the row-space audit in `linear-audit.ts` sees equalities only. Nesting such as
 * "pump with CGM <= pump" can still fix a hidden count exactly, e.g. when the all-sex row shows
 * no gap between the two and both sexes publish the pump count. Interval propagation finds such
 * pinned cells cheaply. It is weaker than a full integer solver, so it guards, it does not prove.
 */
import type { CellValues, Equation, Term } from "./linear-audit.ts";

/** Relation `Σ coef * cell >= 0` that holds for the true values. */
export type Inequality = readonly Term[];

/** Lowest and highest value a hidden cell can still take; `hi` may be `Infinity`. */
export type CellBounds = { lo: number; hi: number };

type Row = { readonly terms: readonly Term[]; readonly rhs: number; readonly eq: boolean };

// Coefficients are small integers; the margin only absorbs float error of non-unit divisions.
const ROUND_EPS = 1e-9;
// Bounds tighten monotonically, but slowly on long chains; the cap keeps a build from stalling.
const MAX_VISITS_PER_ROW = 64;

/** Moves published cells to the right-hand side: `Σ coef * hidden >= rhs` (or `=`). */
function toRow(terms: readonly Term[], values: CellValues, eq: boolean): Row | null {
  const hidden = new Map<string, number>();
  let rhs = 0;
  for (const [key, coef] of terms) {
    const value = values.has(key) ? values.get(key)! : 0;
    if (value === null) hidden.set(key, (hidden.get(key) ?? 0) + coef);
    else rhs -= coef * value;
  }
  const kept = [...hidden].filter(([, coef]) => coef !== 0);
  return kept.length > 0 ? { terms: kept, rhs, eq } : null;
}

/** Largest (`sign = 1`) or smallest (`sign = -1`) value of `coef * x` inside the bounds. */
const extreme = (coef: number, b: CellBounds, sign: 1 | -1) =>
  coef * sign > 0 ? coef * b.hi : coef * b.lo;

/** Sum of `extreme` over a row, split into a finite part and a count of infinite terms. */
function sumExtremes(row: Row, bounds: Map<string, CellBounds>, sign: 1 | -1) {
  let finite = 0;
  let infinite = 0;
  for (const [key, coef] of row.terms) {
    const v = extreme(coef, bounds.get(key)!, sign);
    if (Number.isFinite(v)) finite += v;
    else infinite += 1;
  }
  return { finite, infinite };
}

/** The same sum without one term; `null` when an infinite term remains. */
function restOf(total: { finite: number; infinite: number }, own: number): number | null {
  if (Number.isFinite(own)) return total.infinite > 0 ? null : total.finite - own;
  return total.infinite > 1 ? null : total.finite;
}

/**
 * Bounds of every hidden cell that appears in a relation. A cell outside all relations is absent.
 * Throws when the relations contradict the published values, which means a relation is wrong.
 */
export function propagateBounds(
  equations: readonly Equation[],
  inequalities: readonly Inequality[],
  values: CellValues
): Map<string, CellBounds> {
  const rows: Row[] = [];
  for (const terms of equations) {
    const row = toRow(terms, values, true);
    if (row) rows.push(row);
  }
  for (const terms of inequalities) {
    const row = toRow(terms, values, false);
    if (row) rows.push(row);
  }
  const bounds = new Map<string, CellBounds>();
  const rowsByKey = new Map<string, number[]>();
  rows.forEach((row, i) => {
    for (const [key] of row.terms) {
      if (!bounds.has(key)) bounds.set(key, { lo: 0, hi: Infinity });
      const list = rowsByKey.get(key) ?? [];
      list.push(i);
      rowsByKey.set(key, list);
    }
  });

  const queue = rows.map((_, i) => i);
  const queued = new Set(queue);
  let head = 0;
  let budget = rows.length * MAX_VISITS_PER_ROW;
  const tighten = (key: string, lo: number, hi: number) => {
    const b = bounds.get(key)!;
    const next = { lo: Math.max(b.lo, lo), hi: Math.min(b.hi, hi) };
    if (next.lo > next.hi) throw new Error(`Meze buňky ${key} si odporují; vztah neplatí`);
    if (next.lo === b.lo && next.hi === b.hi) return;
    bounds.set(key, next);
    for (const r of rowsByKey.get(key)!) {
      if (!queued.has(r)) {
        queued.add(r);
        queue.push(r);
      }
    }
  };

  while (head < queue.length && budget-- > 0) {
    const i = queue[head++]!;
    queued.delete(i);
    const row = rows[i]!;
    const max = sumExtremes(row, bounds, 1);
    const min = row.eq ? sumExtremes(row, bounds, -1) : null;
    for (const [key, coef] of row.terms) {
      const b = bounds.get(key)!;
      let lo = -Infinity;
      let hi = Infinity;
      // coef * x >= rhs - (largest rest)
      const restMax = restOf(max, extreme(coef, b, 1));
      if (restMax !== null) {
        const q = (row.rhs - restMax) / coef;
        if (coef > 0) lo = Math.ceil(q - ROUND_EPS);
        else hi = Math.floor(q + ROUND_EPS);
      }
      // coef * x <= rhs - (smallest rest), equations only
      const restMin = min ? restOf(min, extreme(coef, b, -1)) : null;
      if (restMin !== null) {
        const q = (row.rhs - restMin) / coef;
        if (coef > 0) hi = Math.min(hi, Math.floor(q + ROUND_EPS));
        else lo = Math.max(lo, Math.ceil(q - ROUND_EPS));
      }
      tighten(key, lo, hi);
    }
  }
  // Bounds cut off early are too wide, and a narrowed cell would pass unnoticed.
  if (head < queue.length) throw new Error("Výpočet mezí skrytých buněk se nedokončil");
  return bounds;
}

/** Hidden cells whose bounds meet, with the value they are fixed to. */
export function findPinnedCells(
  equations: readonly Equation[],
  inequalities: readonly Inequality[],
  values: CellValues
): Map<string, number> {
  const pinned = new Map<string, number>();
  for (const [key, b] of propagateBounds(equations, inequalities, values)) {
    if (b.lo === b.hi) pinned.set(key, b.lo);
  }
  return pinned;
}

/** A copy of `values` with every pinned cell published, i.e. what an attacker can reconstruct. */
export function revealPinnedCells(
  equations: readonly Equation[],
  inequalities: readonly Inequality[],
  values: CellValues
): CellValues {
  const revealed = new Map(values);
  for (const [key, value] of findPinnedCells(equations, inequalities, values)) {
    revealed.set(key, value);
  }
  return revealed;
}
