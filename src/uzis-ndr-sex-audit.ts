// Cross-table audit of the UZIS NDR sex split (#258): lists every small count an attacker could
// aim at, checks which of them the published tables fix exactly, and hides whole female/male
// cells of the three new tables until none is fixed.
// Why: per-table suppression cannot see that the all-sex row minus the male row is the female
// row, or that regions, age bands and the strict cohort add up to the same national total.
import { type Inequality, revealPinnedCells } from "./bound-audit.ts";
import { protectWithBounds } from "./bound-protect.ts";
import {
  type AuditTarget,
  type CellValues,
  findDeterminedTargets,
  type ProtectUnit,
  type Term,
} from "./linear-audit.ts";
import type { NdrSexStratum } from "./uzis-ndr-demographics.ts";
import { closeRangeLeaks, rangeUnits } from "./uzis-ndr-range-protect.ts";
import { SensorGroupAudit } from "./uzis-ndr-sensor-groups.ts";
import {
  AUDIT_COLS,
  type AuditPrefix,
  buildEquations,
  cellKey,
  type EquationFamily,
  type NdrCellBook,
  type RelationContext,
  SPLIT_MIN_TOTAL,
  SPLIT_SEXES,
} from "./uzis-ndr-sex-cells.ts";
import { isSmallCell } from "./regions.ts";
import { REGION_NESTED_COHORT_PAIRS, TREND_NESTED_COHORT_PAIRS } from "./sdc.ts";

/** What the audit found and did; labels name cells, never their values. */
export type SexSplitAuditReport = {
  equations: EquationFamily[];
  targets: number;
  /** Targets the tables published before #258 already fix; they need a fix in those tables. */
  preExisting: string[];
  /** Hidden cells that bounds from nesting and sex sums still fix; none of them is small. */
  pinnedCells: number;
  hiddenUnits: number;
  hiddenCells: number;
  /** Female and male pairs withheld because their all-sex count is 1 to SPLIT_MIN_TOTAL - 1. */
  pairsUnderMin: number;
  ms: number;
};

type Pair = readonly [minuend: string, subtrahend: string];

/** Complements (`den - col`) that are counts of people too. */
const COMPLEMENTS: Readonly<Record<AuditPrefix, readonly Pair[]>> = {
  T: ["with_insulin", "with_pump", "with_cgm", "with_fgm", "with_any_sensor"].map(
    (col) => ["patients", col] as const
  ),
  R: ["with_pump", "with_cgm", "with_fgm", "with_any_sensor"].map(
    (col) => ["patients", col] as const
  ),
  O: [
    ...["with_sensor_y0", "with_cgm_y0", "with_fgm_y0", "with_pump_y0", "with_pump_and_cgm_y0"].map(
      (col) => ["new_patients", col] as const
    ),
    ["new_patients", "observed_y1"],
    ...["with_sensor_y1", "with_pump_y1", "with_pump_and_cgm_y1"].map(
      (col) => ["observed_y1", col] as const
    ),
  ],
  B: ["with_cgm", "with_fgm", "with_any_sensor", "with_pump", "with_pump_and_cgm"].map(
    (col) => ["patients", col] as const
  ),
  P: ["with_cgm", "with_fgm", "with_any_sensor", "with_pump", "with_pump_and_cgm"].map(
    (col) => ["patients", col] as const
  ),
  S: [
    ["insulin_only_patients", "patients"],
    ["all_dm_patients", "insulin_only_patients"],
    ["all_dm_patients", "patients"],
  ],
  A: ["persistent_y0_y1", "with_sensor_y0", "with_pump_y0"].map(
    (col) => ["new_patients_y0", col] as const
  ),
  D: [
    ["patients", "with_pump"],
    ["patients", "with_any_sensor"],
  ],
};

/** Overlaps of sensor and pump users that are counts of people too. */
const OVERLAPS: Readonly<Partial<Record<AuditPrefix, readonly Pair[]>>> = {
  T: [
    ["with_any_sensor", "with_cgm"],
    ["with_any_sensor", "with_fgm"],
  ],
  R: [
    ["with_any_sensor", "with_cgm"],
    ["with_any_sensor", "with_fgm"],
  ],
  B: [
    ["with_any_sensor", "with_cgm"],
    ["with_any_sensor", "with_fgm"],
    ["with_pump", "with_pump_and_cgm"],
    ["with_cgm", "with_pump_and_cgm"],
    ["with_any_sensor", "with_pump_and_cgm"],
  ],
  P: [
    ["with_any_sensor", "with_cgm"],
    ["with_any_sensor", "with_fgm"],
    ["with_pump", "with_pump_and_cgm"],
    ["with_cgm", "with_pump_and_cgm"],
    ["with_any_sensor", "with_pump_and_cgm"],
  ],
  O: [
    ["with_sensor_y0", "with_cgm_y0"],
    ["with_sensor_y0", "with_fgm_y0"],
    ["with_pump_y0", "with_pump_and_cgm_y0"],
    ["with_cgm_y0", "with_pump_and_cgm_y0"],
    ["with_sensor_y0", "with_pump_and_cgm_y0"],
    ["with_pump_y1", "with_pump_and_cgm_y1"],
    ["with_sensor_y1", "with_pump_and_cgm_y1"],
  ],
};

/** CGM and FGM users counted twice: `cgm + fgm - sensor` people use both in one year. */
const BOTH_SENSORS: Readonly<Partial<Record<AuditPrefix, readonly [string, string, string]>>> = {
  T: ["with_cgm", "with_fgm", "with_any_sensor"],
  R: ["with_cgm", "with_fgm", "with_any_sensor"],
  B: ["with_cgm", "with_fgm", "with_any_sensor"],
  P: ["with_cgm", "with_fgm", "with_any_sensor"],
  O: ["with_cgm_y0", "with_fgm_y0", "with_sensor_y0"],
};

const SEXES: readonly NdrSexStratum[] = ["all", "male", "female"];

/** Tables whose rows have female and male counts next to the all-sex count. */
const SEX_SUM_PREFIXES: ReadonlySet<AuditPrefix> = new Set(["T", "R", "O", "B", "P", "S", "A"]);

/** Sum of a relation over the raw counts. */
const rawValue = (book: NdrCellBook, terms: readonly Term[]) =>
  terms.reduce((acc, [key, coef]) => acc + coef * book.rawOf(key), 0);

/** Differences inside one row that count people: complements, overlaps and both sensors. */
function rowDifferences(prefix: AuditPrefix, rowId: string, sex: NdrSexStratum): AuditTarget[] {
  const k = (col: string) => cellKey(prefix, rowId, sex, col);
  const base = `${prefix}|${rowId}|${sex}`;
  const out: AuditTarget[] = [...COMPLEMENTS[prefix], ...(OVERLAPS[prefix] ?? [])].map(
    ([a, b]) => ({
      label: `${base}|${a}-${b}`,
      terms: [
        [k(a), 1],
        [k(b), -1],
      ],
    })
  );
  const both = BOTH_SENSORS[prefix];
  if (both) {
    out.push({
      label: `${base}|both-sensors`,
      terms: [
        [k(both[0]), 1],
        [k(both[1]), 1],
        [k(both[2]), -1],
      ],
    });
  }
  return out;
}

/** Every count of 1 to 4 people that the published tables must not fix exactly. */
export function buildTargets(book: NdrCellBook): AuditTarget[] {
  const targets: AuditTarget[] = [];
  const consider = (t: AuditTarget) => {
    if (isSmallCell(rawValue(book, t.terms))) targets.push(t);
  };
  for (const prefix of Object.keys(AUDIT_COLS) as AuditPrefix[]) {
    for (const rowId of book.ids(prefix)) {
      for (const sex of SEXES) {
        for (const { col } of AUDIT_COLS[prefix]) {
          consider({
            label: `${prefix}|${rowId}|${sex}|${col}`,
            terms: [[cellKey(prefix, rowId, sex, col), 1]],
          });
        }
        rowDifferences(prefix, rowId, sex).forEach(consider);
      }
    }
  }
  nestedCohortDifferences(book, "T", TREND_NESTED_COHORT_PAIRS, 1).forEach(consider);
  nestedCohortDifferences(book, "R", REGION_NESTED_COHORT_PAIRS, 2).forEach(consider);
  return targets;
}

/**
 * Relations `Σ coef * cell >= 0` that follow from what the counts mean: every difference above,
 * and the all-sex count at least the female and male counts. Kept only where the raw data agree.
 */
export function buildInequalities(book: NdrCellBook): Inequality[] {
  const relations: Inequality[] = [];
  for (const prefix of Object.keys(AUDIT_COLS) as AuditPrefix[]) {
    for (const rowId of book.ids(prefix)) {
      for (const sex of SEXES) {
        for (const t of rowDifferences(prefix, rowId, sex)) relations.push(t.terms);
      }
      if (!SEX_SUM_PREFIXES.has(prefix)) continue;
      for (const { col } of AUDIT_COLS[prefix]) {
        relations.push([
          [cellKey(prefix, rowId, "all", col), 1],
          ...SPLIT_SEXES.map((sex) => [cellKey(prefix, rowId, sex, col), -1] as const),
        ]);
      }
    }
  }
  for (const t of nestedCohortDifferences(book, "T", TREND_NESTED_COHORT_PAIRS, 1)) {
    relations.push(t.terms);
  }
  for (const t of nestedCohortDifferences(book, "R", REGION_NESTED_COHORT_PAIRS, 2)) {
    relations.push(t.terms);
  }
  return relations.filter((terms) => rawValue(book, terms) >= 0);
}

/** People in the outer cohort but not in the inner one, per row, sex and column. */
function nestedCohortDifferences(
  book: NdrCellBook,
  prefix: "T" | "R",
  pairs: readonly (readonly [string, string])[],
  cohortIndex: number
): AuditTarget[] {
  const out: AuditTarget[] = [];
  const ids = new Set(book.ids(prefix));
  for (const rowId of ids) {
    const parts = rowId.split("|");
    for (const [inner, outer] of pairs) {
      if (parts[cohortIndex] !== inner) continue;
      const outerId = parts.map((p, i) => (i === cohortIndex ? outer : p)).join("|");
      if (!ids.has(outerId)) continue;
      for (const sex of SEXES) {
        for (const { col } of AUDIT_COLS[prefix]) {
          out.push({
            label: `${prefix}|${outerId}-${inner}|${sex}|${col}`,
            terms: [
              [cellKey(prefix, outerId, sex, col), 1],
              [cellKey(prefix, rowId, sex, col), -1],
            ],
          });
        }
      }
    }
  }
  return out;
}

/** Nested cohorts of the trend and region rows, for the sensor group audit. */
export const NESTED_PAIRS = { T: TREND_NESTED_COHORT_PAIRS, R: REGION_NESTED_COHORT_PAIRS };

/** Hiding units of the new tables: both sexes of one column, or a whole female/male row pair. */
function buildUnits(book: NdrCellBook): ProtectUnit[] {
  const units: ProtectUnit[] = [];
  for (const prefix of ["T", "R", "O"] as const) {
    const [denominator, ...rest] = AUDIT_COLS[prefix];
    for (const rowId of book.ids(prefix)) {
      const keysOf = (col: string) => SPLIT_SEXES.map((sex) => cellKey(prefix, rowId, sex, col));
      const weightOf = (col: string) => book.rawOf(cellKey(prefix, rowId, "all", col));
      for (const { col } of rest) units.push({ keys: keysOf(col), weight: weightOf(col) });
      // The denominator goes last: withholding it blanks every share of the row.
      units.push({
        keys: AUDIT_COLS[prefix].flatMap(({ col }) => keysOf(col)),
        weight: weightOf(denominator!.col) * 100,
      });
    }
  }
  return units;
}

const isNewSplitKey = (key: string) => {
  const [prefix, ...rest] = key.split("|");
  const sex = rest.at(-2);
  return (prefix === "T" || prefix === "R" || prefix === "O") && sex !== "all";
};

/**
 * Audits the book and withholds female/male cells of the new tables in `book.published` until
 * no target is fixed. Targets fixed by the older tables alone are reported, not hidden around.
 */
export function auditSexSplit(book: NdrCellBook, ctx: RelationContext): SexSplitAuditReport {
  const started = performance.now();
  const { equations, families } = buildEquations(book, ctx);
  const inequalities = buildInequalities(book);
  const targets = buildTargets(book);
  // An attacker first fills in every hidden cell that bounds pin, then solves the equations.
  const reveal = (values: CellValues) => revealPinnedCells(equations, inequalities, values);

  // What an attacker knew before #258: every female and male cell of the new tables withheld.
  const before = new Map(book.published);
  for (const key of book.raw.keys()) if (isNewSplitKey(key)) before.set(key, null);
  const preExisting = findDeterminedTargets(equations, reveal(before), targets);
  const known = new Set(preExisting.map((t) => t.label));
  const open = targets.filter((t) => !known.has(t.label));
  const groups = new SensorGroupAudit({
    book,
    equations,
    pairs: NESTED_PAIRS,
    sexes: SEXES,
  });
  const knownRanges = new Set(
    groups.guardedYears().flatMap((year) => groups.leaks(year, before).map((leak) => leak.label))
  );

  const units = protectWithBounds({
    label: "Sex split audit",
    equations,
    inequalities,
    values: book.published,
    targets: open,
    units: buildUnits(book),
  });
  // Bounds of 1 to 4 that no single cell shows; hiding more only ever tells less.
  const ranges = closeRangeLeaks(
    groups,
    book.published,
    rangeUnits(book, SPLIT_SEXES),
    knownRanges
  );
  const revealed = reveal(book.published);
  let pinnedCells = 0;
  for (const [key, value] of book.published) {
    if (value === null && revealed.get(key) !== null) pinnedCells += 1;
  }

  return {
    equations: families,
    targets: targets.length,
    preExisting: [...new Set([...known, ...knownRanges])].sort(),
    pinnedCells,
    hiddenUnits: units.length + ranges.length,
    hiddenCells: [...units, ...ranges].reduce((acc, unit) => acc + unit.keys.length, 0),
    pairsUnderMin: countPairsUnderMin(book),
    ms: Math.round(performance.now() - started),
  };
}

/** Female and male pairs both withheld whose published all-sex count is under the split minimum. */
function countPairsUnderMin(book: NdrCellBook): number {
  let pairs = 0;
  for (const prefix of ["T", "R", "O"] as const) {
    for (const rowId of book.ids(prefix)) {
      for (const { col } of AUDIT_COLS[prefix]) {
        const all = book.published.get(cellKey(prefix, rowId, "all", col));
        const hidden = SPLIT_SEXES.every(
          (sex) => book.published.get(cellKey(prefix, rowId, sex, col)) === null
        );
        if (hidden && typeof all === "number" && all > 0 && all < SPLIT_MIN_TOTAL) pairs += 1;
      }
    }
  }
  return pairs;
}
