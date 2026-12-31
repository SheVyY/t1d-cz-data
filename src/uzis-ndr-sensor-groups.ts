// Bounds audit over disjoint sensor groups of the UZIS NDR tables: CGM only, FGM only, both and
// no sensor, plus what an outer cohort adds to the cohort nested in it.
// Why: relations between published columns alone never say that each of these groups is at least
// 0 and keeps its size through sex, age-band and regional sums, so a count of 1 to 4 people could
// be bounded without any single table showing it.
import { type Inequality, propagateBounds } from "./bound-audit.ts";
import type { CellValues, Equation, Term } from "./linear-audit.ts";
import { isSmallCell } from "./regions.ts";
import type { NdrSexStratum } from "./uzis-ndr-demographics.ts";
import { cellKey, type NdrCellBook } from "./uzis-ndr-sex-cells.ts";

/** A count the published tables bound to 1 to 4 people. */
export type RangeLeak = {
  /** Names the count, never its value. */
  label: string;
  year: string;
  /** Row id without the year and cohort: a region code, or empty for national rows. */
  region: string;
  col: string;
};

const SENSOR_PREFIXES: ReadonlySet<string> = new Set(["T", "R", "B", "P"]);
const ANY = "with_any_sensor";
const CGM = "with_cgm";
const FGM = "with_fgm";
const DIFF_COLS = ["patients", "with_pump", CGM, FGM, ANY] as const;
/** Counts to guard; patient and pump differences follow no sensor relation, `sdc.ts` owns them. */
const GUARDED: ReadonlySet<string> = new Set([CGM, FGM, ANY]);

/** Each disjoint group as a sum of published columns. */
const GROUPS: Readonly<Record<string, readonly (readonly [col: string, coef: number])[]>> = {
  cgm_only: [
    [ANY, 1],
    [FGM, -1],
  ],
  fgm_only: [
    [ANY, 1],
    [CGM, -1],
  ],
  both: [
    [CGM, 1],
    [FGM, 1],
    [ANY, -1],
  ],
  no_sensor: [
    ["patients", 1],
    [ANY, -1],
  ],
};

/** The groups each column consists of. */
const PARTS: Readonly<Record<string, readonly string[]>> = {
  patients: ["cgm_only", "fgm_only", "both", "no_sensor"],
  [ANY]: ["cgm_only", "fgm_only", "both"],
  [CGM]: ["cgm_only", "both"],
  [FGM]: ["fgm_only", "both"],
};

type NestedPairs = readonly (readonly [inner: string, outer: string])[];

export type SensorGroupInput = {
  book: NdrCellBook;
  /** Audit equations; those over sensor tables are repeated for every group. */
  equations: readonly Equation[];
  /** Nested `[inner, outer]` cohorts of the trend (`T`) and region (`R`) rows. */
  pairs: Readonly<Record<"T" | "R", NestedPairs>>;
  sexes: readonly NdrSexStratum[];
};

type Target = Omit<RangeLeak, "year"> & { key: string };

/** Relations of one year; years share no relation, so each is solved on its own. */
type YearSystem = {
  equations: Equation[];
  inequalities: Inequality[];
  auxiliary: string[];
  targets: Target[];
};

/** `row` of one table, without sex and column: `R|2024|CZ020|youth_0_19`. */
type Row = { key: string; prefix: string; id: string; year: string };

type Pair = { inner: Row; outer: Row; innerCohort: string };

const rowOf = (prefix: string, id: string): Row => ({
  key: `${prefix}|${id}`,
  prefix,
  id,
  year: id.split("|")[0]!,
});

class Builder {
  readonly years = new Map<string, YearSystem>();
  private readonly raw = new Map<string, number>();
  private readonly input: SensorGroupInput;

  constructor(input: SensorGroupInput) {
    this.input = input;
  }

  system(year: string): YearSystem {
    let system = this.years.get(year);
    if (!system) {
      system = { equations: [], inequalities: [], auxiliary: [], targets: [] };
      this.years.set(year, system);
    }
    return system;
  }

  rawOf(key: string): number {
    return this.raw.get(key) ?? this.input.book.rawOf(key);
  }

  private sum(terms: readonly Term[]): number {
    return terms.reduce((acc, [key, coef]) => acc + coef * this.rawOf(key), 0);
  }

  /** Keeps a relation only when it holds on the raw counts. */
  equation(year: string, terms: Equation): void {
    if (this.sum(terms) === 0) this.system(year).equations.push(terms);
  }

  /** A hidden helper count equal to `terms`; every count of people is at least 0. */
  variable(year: string, key: string, terms: readonly Term[]): boolean {
    const value = this.sum(terms);
    if (value < 0) return false;
    this.raw.set(key, value);
    this.system(year).auxiliary.push(key);
    this.system(year).equations.push([[key, -1], ...terms]);
    return true;
  }

  target(year: string, target: Target): void {
    if (isSmallCell(this.rawOf(target.key))) this.system(year).targets.push(target);
  }
}

const regionOf = (row: Row) => (row.prefix === "R" ? row.id.split("|")[1]! : "");

/** Group variables of every row, and each column as the sum of its groups. */
function addRows(b: Builder, rows: readonly Row[], sexes: readonly NdrSexStratum[]): void {
  for (const row of rows) {
    for (const sex of sexes) {
      const cell = (col: string) => cellKey(row.prefix as "T", row.id, sex, col);
      for (const [group, terms] of Object.entries(GROUPS)) {
        const key = `G|${row.key}|${sex}|${group}`;
        b.variable(
          row.year,
          key,
          terms.map(([col, coef]) => [cell(col), coef])
        );
        b.target(row.year, {
          key,
          label: `${row.key}|${sex}|${group}`,
          region: regionOf(row),
          col: group,
        });
      }
      for (const [col, parts] of Object.entries(PARTS)) {
        b.equation(row.year, [
          [cell(col), -1],
          ...parts.map((g): Term => [`G|${row.key}|${sex}|${g}`, 1]),
        ]);
      }
      for (const col of GUARDED) {
        const target = { key: cell(col), label: `${row.key}|${sex}|${col}`, col };
        b.target(row.year, { ...target, region: regionOf(row) });
      }
    }
  }
}

function nestedPairs(rows: readonly Row[], pairs: SensorGroupInput["pairs"]): Pair[] {
  const byKey = new Map(rows.map((row) => [row.key, row]));
  return rows.flatMap((inner) => {
    if (inner.prefix !== "T" && inner.prefix !== "R") return [];
    const parts = inner.id.split("|");
    return pairs[inner.prefix].flatMap(([innerCohort, outerCohort]) => {
      if (parts.at(-1) !== innerCohort) return [];
      const outer = byKey.get([inner.prefix, ...parts.slice(0, -1), outerCohort].join("|"));
      return outer ? [{ inner, outer, innerCohort }] : [];
    });
  });
}

const diffKey = (pair: Pair, sex: string, name: string) =>
  `D|${pair.outer.key}-${pair.innerCohort}|${sex}|${name}`;

/** People of the outer cohort outside the inner one, per group, column and complement. */
function addPairs(b: Builder, pairs: readonly Pair[], sexes: readonly NdrSexStratum[]): void {
  for (const pair of pairs) {
    const { inner, outer } = pair;
    const year = outer.year;
    const label = `${outer.key}-${pair.innerCohort}`;
    for (const sex of sexes) {
      const diff = (name: string, a: string, c: string) =>
        b.variable(year, diffKey(pair, sex, name), [
          [a, 1],
          [c, -1],
        ]);
      for (const group of Object.keys(GROUPS)) {
        diff(group, `G|${outer.key}|${sex}|${group}`, `G|${inner.key}|${sex}|${group}`);
      }
      const cell = (row: Row, col: string) => cellKey(row.prefix as "T", row.id, sex, col);
      for (const col of DIFF_COLS) {
        if (!diff(col, cell(outer, col), cell(inner, col))) continue;
        const parts = PARTS[col];
        if (parts) {
          b.equation(year, [
            [diffKey(pair, sex, col), -1],
            ...parts.map((g): Term => [diffKey(pair, sex, g), 1]),
          ]);
        }
        if (!GUARDED.has(col)) continue;
        const region = regionOf(outer);
        b.target(year, {
          key: diffKey(pair, sex, col),
          label: `${label}|${sex}|${col}`,
          region,
          col,
        });
        const key = diffKey(pair, sex, `patients-${col}`);
        if (diff(`patients-${col}`, diffKey(pair, sex, "patients"), diffKey(pair, sex, col))) {
          b.target(year, { key, label: `${label}|${sex}|patients-${col}`, region, col });
        }
      }
    }
  }
}

/**
 * Repeats every sum over sensor tables (sexes, regions, age bands) for each group, and for each
 * group and column of what an outer cohort adds: sums of counts hold for those parts too.
 */
function addSums(b: Builder, equations: readonly Equation[], pairs: readonly Pair[]): void {
  const byOuter = new Map<string, Map<string, Pair>>();
  for (const pair of pairs) {
    let map = byOuter.get(pair.innerCohort);
    if (!map) byOuter.set(pair.innerCohort, (map = new Map()));
    map.set(pair.outer.key, pair);
  }
  for (const equation of equations) {
    const cells = equation.map(([key, coef]) => {
      const parts = key.split("|");
      const col = parts.pop()!;
      const sex = parts.pop()!;
      return { row: parts.join("|"), prefix: parts[0]!, year: parts[1]!, sex, col, coef };
    });
    if (!cells.every((c) => c.col === ANY && SENSOR_PREFIXES.has(c.prefix))) continue;
    const year = cells[0]!.year;
    for (const group of Object.keys(GROUPS)) {
      b.equation(
        year,
        cells.map((c) => [`G|${c.row}|${c.sex}|${group}`, c.coef])
      );
    }
    for (const nested of byOuter.values()) {
      if (!cells.every((c) => nested.has(c.row))) continue;
      for (const name of [...Object.keys(GROUPS), ...DIFF_COLS]) {
        b.equation(
          year,
          cells.map((c) => [diffKey(nested.get(c.row)!, c.sex, name), c.coef])
        );
      }
    }
  }
}

/** Finds counts of 1 to 4 people that bounds over sensor groups give away. */
export class SensorGroupAudit {
  private readonly years: ReadonlyMap<string, YearSystem>;

  constructor(input: SensorGroupInput) {
    const b = new Builder(input);
    const rows = [...SENSOR_PREFIXES].flatMap((prefix) =>
      input.book.ids(prefix as "T").map((id) => rowOf(prefix, id))
    );
    const pairs = nestedPairs(rows, input.pairs);
    addRows(b, rows, input.sexes);
    addPairs(b, pairs, input.sexes);
    addSums(b, input.equations, pairs);
    this.years = b.years;
  }

  /** Years with at least one count to guard. */
  guardedYears(): string[] {
    return [...this.years].filter(([, s]) => s.targets.length > 0).map(([year]) => year);
  }

  /** Counts of one year that the published values bound to 1 to 4 people. */
  leaks(year: string, values: CellValues): RangeLeak[] {
    const system = this.years.get(year)!;
    const all = new Map(values);
    for (const key of system.auxiliary) all.set(key, null);
    const bounds = propagateBounds(system.equations, system.inequalities, all);
    return system.targets.flatMap(({ key, ...target }) => {
      const b = bounds.get(key);
      return b && b.lo >= 1 && b.hi <= 4 ? [{ year, ...target }] : [];
    });
  }
}
