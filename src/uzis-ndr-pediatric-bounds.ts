// Cross-band step of the paediatric SDC (#165), aware of cells that nesting still fixes (#258).
// Why: the 0-19 total minus three bands gives the fourth, so each sex and metric needs two
// hidden bands. A hidden band does not count when "pump with CGM <= pump" and the sex sum pin it,
// e.g. a band where every child on a pump also uses CGM; then another band is hidden instead.
import { findPinnedCells, type Inequality } from "./bound-audit.ts";
import type { CellValues, Equation, Term } from "./linear-audit.ts";
import type { AgeSexStratum, RawPedBucket } from "./uzis-ndr-types.ts";

/** Counts of one paediatric row, in output order. */
export const PED_METRICS = [
  "patients",
  "with_any_sensor",
  "with_cgm",
  "with_fgm",
  "with_pump",
  "with_pump_and_cgm",
] as const;

export type PedMetric = (typeof PED_METRICS)[number];

/** One band and sex of one year: raw counts and which of them are withheld. */
export type PedCellState = { raw: RawPedBucket; sup: Record<PedMetric, boolean> };

/** One year of the table, keyed `band|sex`, in band order. */
export type PedYearState = ReadonlyMap<string, PedCellState>;

const SEX_ORDER: readonly AgeSexStratum[] = ["all", "male", "female"];

/** Pairs `[a, b]` with `b <= a` in every row. */
const NESTED: readonly (readonly [PedMetric, PedMetric])[] = [
  ["patients", "with_any_sensor"],
  ["with_any_sensor", "with_cgm"],
  ["with_any_sensor", "with_fgm"],
  ["patients", "with_pump"],
  ["with_pump", "with_pump_and_cgm"],
  ["with_cgm", "with_pump_and_cgm"],
];

const keyOf = (e: PedCellState, mk: PedMetric) => `${e.raw.age_band}|${e.raw.sex}|${mk}`;

/**
 * Hidden cells (`band|sex|metric`) of one year that the 0-19 total, the sex sums and the
 * nesting of the metrics still fix. The total counts as published: the age and sex table shows it.
 */
export function pinnedPediatricCells(state: PedYearState): Set<string> {
  const values: CellValues = new Map();
  const equations: Equation[] = [];
  const inequalities: Inequality[] = [];
  for (const e of state.values()) {
    const k = (mk: PedMetric) => keyOf(e, mk);
    for (const mk of PED_METRICS) values.set(k(mk), e.sup[mk] ? null : e.raw[mk]);
    for (const [a, b] of NESTED) {
      inequalities.push([
        [k(a), 1],
        [k(b), -1],
      ]);
    }
    inequalities.push([
      [k("with_cgm"), 1],
      [k("with_fgm"), 1],
      [k("with_any_sensor"), -1],
    ]);
  }
  for (const sex of SEX_ORDER) {
    for (const mk of PED_METRICS) {
      const total = `total|${sex}|${mk}`;
      const terms: Term[] = [[total, -1]];
      let sum = 0;
      for (const e of state.values()) {
        if (e.raw.sex !== sex) continue;
        terms.push([keyOf(e, mk), 1]);
        sum += e.raw[mk];
      }
      values.set(total, sum);
      equations.push(terms);
    }
  }
  for (const e of state.values()) {
    if (e.raw.sex !== "all") continue;
    const band = e.raw.age_band;
    const m = state.get(`${band}|male`);
    const f = state.get(`${band}|female`);
    for (const mk of PED_METRICS) {
      const terms: Term[] = [
        [keyOf(e, mk), 1],
        [`${band}|male|${mk}`, -1],
        [`${band}|female|${mk}`, -1],
      ];
      // Children of unknown sex sit in the all-sex row only, so the sum is an equation only without them.
      const unknownSex = e.raw[mk] - (m?.raw[mk] ?? 0) - (f?.raw[mk] ?? 0);
      (unknownSex === 0 ? equations : inequalities).push(terms);
    }
  }
  return new Set(findPinnedCells(equations, inequalities, values).keys());
}

/** Hidden bands of one sex and metric that bounds leave open. */
function openBands(state: PedYearState, entries: PedCellState[], mk: PedMetric): number {
  const pinned = pinnedPediatricCells(state);
  return entries.filter((e) => e.sup[mk] && !pinned.has(keyOf(e, mk))).length;
}

/** Whether hiding `victim` (and its other sex, which the sibling rule hides next) leaves 2 open bands. */
function keepsTwoOpen(
  state: PedYearState,
  entries: PedCellState[],
  victim: PedCellState,
  mk: PedMetric
): boolean {
  const { age_band: band, sex } = victim.raw;
  const sibling =
    sex === "all" ? undefined : state.get(`${band}|${sex === "male" ? "female" : "male"}`);
  const changed = [victim, sibling].filter((e): e is PedCellState => Boolean(e && !e.sup[mk]));
  for (const e of changed) e.sup[mk] = true;
  const ok = openBands(state, entries, mk) >= 2;
  for (const e of changed) e.sup[mk] = false;
  return ok;
}

/**
 * Hides one more band per sex and metric where only one hidden band is left open; the smallest
 * nonzero band that stays open wins. Returns whether anything was hidden.
 */
export function applyCrossBandStep(state: PedYearState): boolean {
  let changed = false;
  for (const sex of SEX_ORDER) {
    const entries = [...state.values()].filter((e) => e.raw.sex === sex);
    if (entries.length < 2) continue;
    for (const mk of PED_METRICS) {
      const hidden = entries.filter((e) => e.sup[mk]).length;
      if (hidden === 0 || (hidden > 1 && openBands(state, entries, mk) !== 1)) continue;
      const shown = entries.filter((e) => !e.sup[mk]);
      const candidates = [
        ...shown.filter((e) => e.raw[mk] > 0).sort((x, y) => x.raw[mk] - y.raw[mk]),
        ...shown.filter((e) => e.raw[mk] === 0),
      ];
      const victim = candidates.find((e) => keepsTwoOpen(state, entries, e, mk)) ?? candidates[0];
      if (victim) {
        victim.sup[mk] = true;
        changed = true;
      }
    }
  }
  return changed;
}
