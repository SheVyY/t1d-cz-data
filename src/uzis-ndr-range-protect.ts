// Hides the fewest extra sensor counts until no count of 1 to 4 people stays bounded.
// Why: which cell widens a bound depends on the whole year, so each candidate is tried against
// the audit, and every hidden cell that turns out unnecessary is published again.
import type { CellValues } from "./linear-audit.ts";
import type { NdrSexStratum } from "./uzis-ndr-demographics.ts";
import { AUDIT_COLS, cellKey, type NdrCellBook } from "./uzis-ndr-sex-cells.ts";
import type { RangeLeak, SensorGroupAudit } from "./uzis-ndr-sensor-groups.ts";

/** Cells that are hidden together: one column of one row (both sexes in the split tables). */
export type RangeUnit = {
  year: string;
  region: string;
  cohort: string;
  col: string;
  keys: readonly string[];
  /** People behind the cells; among equal candidates the smallest goes first. */
  weight: number;
};

/** The cohort the site and the data card lead with; its cells are hidden only as a last resort. */
const PRIMARY_COHORT = "youth_0_19_insulin_only";
const SENSOR_COLS: ReadonlySet<string> = new Set(["with_cgm", "with_fgm"]);
/** Every trial reruns the bounds of a year, so only the best ranked candidates are tried. */
const MAX_TRIALS = 16;

/**
 * Units of the trend and region rows: one per column with the given sexes, and the whole row
 * under `patients`.
 */
export function rangeUnits(book: NdrCellBook, sexes: readonly NdrSexStratum[]): RangeUnit[] {
  return (["T", "R"] as const).flatMap((prefix) =>
    book.ids(prefix).flatMap((id) => {
      const parts = id.split("|");
      const [year, cohort] = [parts[0]!, parts.at(-1)!];
      const region = prefix === "R" ? parts[1]! : "";
      const keysOf = (col: string) => sexes.map((sex) => cellKey(prefix, id, sex, col));
      return AUDIT_COLS[prefix]
        .filter(({ col }) => col !== "with_insulin" && col !== "deaths_in_year")
        .map(({ col }) => ({
          year,
          region,
          cohort,
          col,
          keys: col === "patients" ? AUDIT_COLS[prefix].flatMap((c) => keysOf(c.col)) : keysOf(col),
          weight: book.rawOf(cellKey(prefix, id, "all", col)),
        }));
    })
  );
}

/** Lower sorts first. */
function rank(unit: RangeUnit, leak: RangeLeak): number[] {
  return [
    Number(unit.cohort === PRIMARY_COHORT),
    Number(!SENSOR_COLS.has(unit.col)),
    Number(unit.region !== leak.region),
    Number(unit.col !== leak.col),
    unit.weight,
  ];
}

const compare = (a: readonly number[], b: readonly number[]) =>
  a.reduce((acc, value, i) => acc || value - b[i]!, 0);

/** Value of every hidden cell before the first unit took it; units may share cells. */
type Originals = Map<string, number | null | undefined>;

function hide(values: CellValues, unit: RangeUnit, originals: Originals): void {
  for (const key of unit.keys) {
    if (!originals.has(key)) originals.set(key, values.get(key));
    values.set(key, null);
  }
}

/** Publishes the cells of `unit` again, except those another kept unit holds. */
function release(
  values: CellValues,
  unit: RangeUnit,
  kept: readonly RangeUnit[],
  originals: Originals
): void {
  const held = new Set(kept.flatMap((other) => other.keys));
  for (const key of unit.keys) {
    if (held.has(key)) continue;
    const value = originals.get(key);
    if (value === undefined) values.delete(key);
    else values.set(key, value);
  }
}
/**
 * Mutates `values` and returns the units it hid. Leaks named in `known` come from other tables and
 * are left to their owner. Throws when a bounded count has no cell left to hide, so a build never
 * publishes it.
 */
export function closeRangeLeaks(
  audit: SensorGroupAudit,
  values: CellValues,
  units: readonly RangeUnit[],
  known: ReadonlySet<string> = new Set()
): RangeUnit[] {
  return audit.guardedYears().flatMap((year) => {
    const open = () => audit.leaks(year, values).filter((leak) => !known.has(leak.label));
    return closeYear(
      open,
      values,
      units.filter((unit) => unit.year === year)
    );
  });
}

function closeYear(
  open: () => RangeLeak[],
  values: CellValues,
  units: readonly RangeUnit[]
): RangeUnit[] {
  let kept: RangeUnit[] = [];
  const originals: Originals = new Map();
  let leaks = open();
  while (leaks.length > 0) {
    const leak = leaks[0]!;
    const candidates = units
      .filter((unit) => unit.keys.some((key) => values.get(key) !== null))
      .map((unit) => ({ unit, rank: rank(unit, leak) }))
      .sort((a, b) => compare(a.rank, b.rank))
      .map(({ unit }) => unit);
    if (candidates.length === 0) {
      throw new Error(`Sensor group audit: ${leak.label} zůstává mezi 1 a 4`);
    }
    const closing = candidates.slice(0, MAX_TRIALS).find((unit) => {
      hide(values, unit, originals);
      const stillOpen = open().some((l) => l.label === leak.label);
      release(values, unit, kept, originals);
      return !stillOpen;
    });
    const unit = closing ?? candidates[0]!;
    hide(values, unit, originals);
    kept.push(unit);
    leaks = open();
  }
  // Newest first: an early choice is often made redundant by a later one.
  for (const unit of [...kept].reverse()) {
    const rest = kept.filter((other) => other !== unit);
    release(values, unit, rest, originals);
    if (open().length === 0) kept = rest;
    else hide(values, unit, originals);
  }
  return kept;
}
