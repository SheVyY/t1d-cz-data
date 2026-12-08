// Protection that also closes leaks through bounds (#258).
// Why: `protectTargets` reasons with equations only. A hidden cell that nesting pins, e.g. "pump
// with CGM <= pump" with no gap in the all-sex row, still gives a small count away. Each pass takes
// one such leak and hides a unit next to the pinned cells it rests on, checked by a fresh run.
import { type Inequality, revealPinnedCells } from "./bound-audit.ts";
import { runToFixedPoint } from "./fixed-point.ts";
import {
  type AuditTarget,
  type CellValues,
  type Equation,
  findDeterminedTargets,
  LinearAudit,
  type ProtectUnit,
  protectTargets,
  type Term,
} from "./linear-audit.ts";

// Every trial reruns the propagation over all relations, so only the nearest few are tried.
const MAX_TRIALS_PER_LEAK = 8;
// Bounds reach a pinned cell through other hidden cells; three steps cover the nesting chains here.
const MAX_RINGS = 3;

/** The inputs of `protectTargets`, plus the relations the bounds come from. */
export type BoundProtectOptions = {
  label: string;
  equations: readonly Equation[];
  inequalities: readonly Inequality[];
  values: CellValues;
  targets: readonly AuditTarget[];
  units: readonly ProtectUnit[];
};

type Saved = Map<string, number | null | undefined>;

const isHidden = (values: CellValues, key: string) => values.get(key) === null;

function indexBy<T>(items: readonly T[], keysOf: (item: T) => readonly string[]) {
  const index = new Map<string, T[]>();
  for (const item of items) {
    for (const key of keysOf(item)) index.set(key, [...(index.get(key) ?? []), item]);
  }
  return index;
}

function hideUnit(values: CellValues, unit: ProtectUnit): Saved {
  const saved: Saved = new Map();
  for (const key of unit.keys) {
    saved.set(key, values.get(key));
    values.set(key, null);
  }
  return saved;
}

function restore(values: CellValues, saved: Saved): void {
  for (const [key, value] of saved) {
    if (value === undefined) values.delete(key);
    else values.set(key, value);
  }
}

/**
 * Hides whole units until neither equations nor bounds fix a target: the row-space protection
 * first, then one bound leak per pass. Mutates `values` and returns the units it hid. Throws when
 * a leak has no unit left to hide next to its pinned cells.
 */
export function protectWithBounds(opts: BoundProtectOptions): ProtectUnit[] {
  const { label, equations, inequalities, values, targets, units } = opts;
  const hidden = protectTargets({ label, equations, values, targets, units });
  const relationsByKey = indexBy<readonly Term[]>([...equations, ...inequalities], (r) =>
    r.map(([key]) => key)
  );
  const unitsByKey = indexBy(units, (u) => u.keys);
  const reveal = () => revealPinnedCells(equations, inequalities, values);

  // Units with a published cell that bounds of the leak's pinned cells rest on, nearest first.
  const candidates = (leak: AuditTarget, revealed: CellValues): ProtectUnit[] => {
    const pinned = (key: string) => isHidden(values, key) && !isHidden(revealed, key);
    const near = [
      leak.terms.map(([key]) => key),
      ...new LinearAudit(equations, revealed).neighbourKeys(leak),
    ];
    let frontier = new Set(near.flat().filter(pinned));
    if (frontier.size === 0) frontier = new Set([...values.keys()].filter(pinned));
    const visited = new Set(frontier);
    const ordered = new Set<ProtectUnit>();
    for (let ring = 0; ring < MAX_RINGS && frontier.size > 0; ring++) {
      const next = new Set<string>();
      const ringUnits = new Set<ProtectUnit>();
      for (const key of frontier) {
        for (const relation of relationsByKey.get(key) ?? []) {
          for (const [k] of relation) {
            if (!isHidden(values, k)) (unitsByKey.get(k) ?? []).forEach((u) => ringUnits.add(u));
            else if (!visited.has(k)) {
              visited.add(k);
              next.add(k);
            }
          }
        }
      }
      [...ringUnits].sort((a, b) => a.weight - b.weight).forEach((u) => ordered.add(u));
      frontier = next;
    }
    return [...ordered];
  };

  runToFixedPoint(`${label} (meze)`, units.length + 1, () => {
    const revealed = reveal();
    const [leak] = findDeterminedTargets(equations, revealed, targets);
    if (!leak) return false;
    const options = candidates(leak, revealed);
    if (options.length === 0) {
      throw new Error(`${label}: ${leak.label} jde dopočítat z mezí stávajících tabulek`);
    }
    const closing = options.slice(0, MAX_TRIALS_PER_LEAK).find((unit) => {
      const saved = hideUnit(values, unit);
      if (findDeterminedTargets(equations, reveal(), [leak]).length === 0) return true;
      restore(values, saved);
      return false;
    });
    if (!closing) hideUnit(values, options[0]!);
    hidden.push(closing ?? options[0]!);
    return true;
  });
  return hidden;
}
