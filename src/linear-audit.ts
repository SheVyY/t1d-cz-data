/**
 * Linear disclosure audit across linked published tables (#258).
 *
 * Why: per-table `< 5` rules cannot see that a hidden cell equals a sum or difference of cells
 * published elsewhere (female + male = all, regions add up to the national total, age bands add
 * up to a cohort). Every such relation is a linear equation; a protected quantity leaks exactly
 * when it lies in the row space of the equations restricted to hidden cells. Row reduction per
 * connected component answers that without enumerating attack paths by hand.
 */
import { runToFixedPoint } from "./fixed-point.ts";

/** One `coef * cell` summand; cells are addressed by string keys chosen by the caller. */
export type Term = readonly [key: string, coef: number];

/** Homogeneous relation `Σ coef * cell = 0` that holds for the true values. */
export type Equation = readonly Term[];

/** Published value per cell, `null` when hidden. A key the map lacks counts as a published `0`. */
export type CellValues = Map<string, number | null>;

/** A quantity that must stay undeterminable: one hidden cell, or a small sum or difference. */
export type AuditTarget = { readonly label: string; readonly terms: readonly Term[] };

/**
 * Cells the protector hides together, e.g. the female and male cell of one row and column.
 * Lower `weight` is tried first; callers fold their preferences (such as sparing `patients`) into it.
 */
export type ProtectUnit = { readonly keys: readonly string[]; readonly weight: number };

// Coefficients are small integers, so partial pivoting keeps float error far below these bounds.
const PIVOT_EPS = 1e-9;
const ZERO_EPS = 1e-7;
// Each trial re-reduces one block; past this many misses the nearest unit is hidden instead.
const MAX_TRIALS_PER_LEAK = 24;

type Pivot = { readonly col: number; readonly row: Float64Array };
type Component = {
  readonly cols: ReadonlyMap<string, number>;
  readonly eqIds: readonly number[];
  readonly pivots: readonly Pivot[];
};

/** Reduces `rows` (dense, `n` columns) to reduced row echelon form in place; returns the pivots. */
function reduceRows(rows: Float64Array[], n: number): Pivot[] {
  const pivots: Pivot[] = [];
  let r = 0;
  for (let c = 0; c < n && r < rows.length; c++) {
    let best = r;
    for (let i = r + 1; i < rows.length; i++) {
      if (Math.abs(rows[i]![c]!) > Math.abs(rows[best]![c]!)) best = i;
    }
    if (Math.abs(rows[best]![c]!) < PIVOT_EPS) continue;
    [rows[r], rows[best]] = [rows[best]!, rows[r]!];
    const pivotRow = rows[r]!;
    const inv = 1 / pivotRow[c]!;
    for (let j = 0; j < n; j++) pivotRow[j]! *= inv;
    for (let i = 0; i < rows.length; i++) {
      const factor = rows[i]![c]!;
      if (i === r || Math.abs(factor) < PIVOT_EPS) continue;
      const row = rows[i]!;
      for (let j = 0; j < n; j++) row[j]! -= factor * pivotRow[j]!;
    }
    pivots.push({ col: c, row: pivotRow });
    r++;
  }
  return pivots;
}

/**
 * Answers "can this quantity be computed exactly from what is published?" for a fixed set of
 * equations while cells are hidden one unit at a time. A block stays cached until a hide touches it.
 */
export class LinearAudit {
  private readonly equations: readonly Equation[];
  private readonly values: CellValues;
  private readonly eqIdsByKey = new Map<string, number[]>();
  private cache = new Map<string, Component>();

  constructor(equations: readonly Equation[], values: CellValues) {
    this.equations = equations;
    this.values = values;
    equations.forEach((eq, i) => {
      for (const [key] of eq) {
        const ids = this.eqIdsByKey.get(key);
        if (!ids) this.eqIdsByKey.set(key, [i]);
        else if (ids[ids.length - 1] !== i) ids.push(i);
      }
    });
    this.assertPublishedEquationsHold();
  }

  /** Whether `key` is hidden right now. */
  isHidden(key: string): boolean {
    return this.values.get(key) === null;
  }

  /** Hides `keys`; returns the previous values so a trial can be undone. */
  hide(keys: readonly string[]): Map<string, number | null | undefined> {
    const previous = new Map<string, number | null | undefined>();
    for (const key of keys) {
      previous.set(key, this.values.get(key));
      this.values.set(key, null);
      this.invalidate(key);
    }
    return previous;
  }

  /** Restores values saved by {@link hide}. */
  restore(previous: ReadonlyMap<string, number | null | undefined>): void {
    for (const [key, value] of previous) {
      this.invalidate(key);
      if (value === undefined) this.values.delete(key);
      else this.values.set(key, value);
    }
  }

  /** True when the published cells and the equations fix the target's value exactly. */
  isDetermined(target: AuditTarget): boolean {
    const parts = new Map<Component, Map<string, number>>();
    for (const [key, coef] of target.terms) {
      if (!this.isHidden(key)) continue;
      const comp = this.componentOf(key);
      const part = parts.get(comp) ?? new Map<string, number>();
      part.set(key, (part.get(key) ?? 0) + coef);
      parts.set(comp, part);
    }
    // Components are independent blocks: the sum is fixed only if every block's part is fixed.
    for (const [comp, part] of parts) {
      if (!this.inRowSpace(comp, part)) return false;
    }
    return true;
  }

  /**
   * Published cells whose hiding could break a disclosure of `target`, nearest first: the
   * target's own cells, then cells sharing an equation with them, then the rest of its component.
   */
  neighbourKeys(target: AuditTarget): string[][] {
    const termKeys = target.terms.map(([key]) => key);
    const own = termKeys.filter((key) => !this.isHidden(key));
    const direct = new Set<string>();
    for (const key of termKeys) {
      for (const id of this.eqIdsByKey.get(key) ?? []) {
        for (const [k] of this.equations[id]!) if (!this.isHidden(k)) direct.add(k);
      }
    }
    const wider = new Set<string>();
    for (const key of termKeys.filter((k) => this.isHidden(k))) {
      for (const id of this.componentOf(key).eqIds) {
        for (const [k] of this.equations[id]!) if (!this.isHidden(k)) wider.add(k);
      }
    }
    return [own, [...direct], [...wider]];
  }

  // Hiding or revealing a cell can only merge or split the blocks it touches through an equation.
  private invalidate(key: string): void {
    const touched = [key];
    for (const id of this.eqIdsByKey.get(key) ?? [])
      for (const [k] of this.equations[id]!) touched.push(k);
    for (const k of touched) {
      const comp = this.cache.get(k);
      if (comp) for (const col of comp.cols.keys()) this.cache.delete(col);
    }
  }

  private assertPublishedEquationsHold(): void {
    for (const eq of this.equations) {
      if (eq.some(([key]) => this.isHidden(key))) continue;
      const sum = eq.reduce((acc, [key, coef]) => acc + coef * (this.values.get(key) ?? 0), 0);
      if (Math.abs(sum) > ZERO_EPS) {
        const shown = eq.map(([k, c]) => `${c > 0 ? "+" : "-"}${k}`).join(" ");
        throw new Error(`Vazba mezi tabulkami neplatí (${shown} = ${sum}); zkontrolujte agregaci`);
      }
    }
  }

  private componentOf(seed: string): Component {
    const cached = this.cache.get(seed);
    if (cached) return cached;
    const cols = new Map<string, number>([[seed, 0]]);
    const eqIds: number[] = [];
    const seenEq = new Set<number>();
    const queue = [seed];
    while (queue.length > 0) {
      for (const id of this.eqIdsByKey.get(queue.pop()!) ?? []) {
        if (seenEq.has(id)) continue;
        seenEq.add(id);
        eqIds.push(id);
        for (const [key] of this.equations[id]!) {
          if (!this.isHidden(key) || cols.has(key)) continue;
          cols.set(key, cols.size);
          queue.push(key);
        }
      }
    }
    const rows = eqIds.map((id) => {
      const row = new Float64Array(cols.size);
      for (const [key, coef] of this.equations[id]!) {
        const col = cols.get(key);
        if (col !== undefined) row[col]! += coef;
      }
      return row;
    });
    const comp: Component = { cols, eqIds, pivots: reduceRows(rows, cols.size) };
    for (const key of cols.keys()) this.cache.set(key, comp);
    return comp;
  }

  private inRowSpace(comp: Component, part: ReadonlyMap<string, number>): boolean {
    const v = new Float64Array(comp.cols.size);
    for (const [key, coef] of part) v[comp.cols.get(key)!]! += coef;
    for (const { col, row } of comp.pivots) {
      const factor = v[col]!;
      if (Math.abs(factor) < PIVOT_EPS) continue;
      for (let j = 0; j < v.length; j++) v[j]! -= factor * row[j]!;
    }
    return v.every((x) => Math.abs(x) < ZERO_EPS);
  }
}

/** Targets that the published cells already fix exactly (an empty list means no leak). */
export function findDeterminedTargets(
  equations: readonly Equation[],
  values: CellValues,
  targets: readonly AuditTarget[]
): AuditTarget[] {
  const audit = new LinearAudit(equations, new Map(values));
  return targets.filter((t) => audit.isDetermined(t));
}

/**
 * Hides whole units until no target is determined. For each leak it keeps the first nearby unit
 * (lightest first within a ring) that closes it alone; if none does, it hides the nearest one and
 * looks again. Mutates `values` and returns the units it hid. Throws when a leak has no unit left
 * to hide, i.e. the cells it needs are fixed by tables this audit may not change.
 */
export function protectTargets(opts: {
  label: string;
  equations: readonly Equation[];
  values: CellValues;
  targets: readonly AuditTarget[];
  units: readonly ProtectUnit[];
}): ProtectUnit[] {
  const audit = new LinearAudit(opts.equations, opts.values);
  // A key can sit in several units (its column and its whole row): all of them are candidates,
  // so the lighter column is tried before the row that blanks every share.
  const unitsByKey = new Map<string, ProtectUnit[]>();
  for (const unit of opts.units) {
    for (const key of unit.keys) unitsByKey.set(key, [...(unitsByKey.get(key) ?? []), unit]);
  }
  const hidden: ProtectUnit[] = [];

  const candidates = (target: AuditTarget): ProtectUnit[] => {
    const seen = new Set<ProtectUnit>();
    const ordered: ProtectUnit[] = [];
    for (const ring of audit.neighbourKeys(target)) {
      const units = ring.flatMap((key) => unitsByKey.get(key) ?? []).filter((u) => !seen.has(u));
      for (const unit of [...new Set(units)].sort((a, b) => a.weight - b.weight)) {
        seen.add(unit);
        ordered.push(unit);
      }
    }
    return ordered;
  };

  runToFixedPoint(opts.label, opts.units.length + 1, () => {
    const disclosed = opts.targets.filter((t) => audit.isDetermined(t));
    if (disclosed.length === 0) return false;
    for (const target of disclosed) {
      if (!audit.isDetermined(target)) continue;
      const options = candidates(target);
      if (options.length === 0) {
        throw new Error(`${opts.label}: ${target.label} jde dopočítat ze stávajících tabulek`);
      }
      const closing = options.slice(0, MAX_TRIALS_PER_LEAK).find((unit) => {
        const previous = audit.hide(unit.keys);
        if (!audit.isDetermined(target)) return true;
        audit.restore(previous);
        return false;
      });
      if (!closing) audit.hide(options[0]!.keys);
      hidden.push(closing ?? options[0]!);
    }
    return true;
  });
  return hidden;
}
