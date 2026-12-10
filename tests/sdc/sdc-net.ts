// Disclosure checks over published rows, written without any helper from src/: a bug shared by the
// pipeline and its tests would stay invisible. Used by tests/sdc-all-tables.test.ts on every table.
// A finding names table, column and row key only. It never carries a value, hidden or published.

export type Row = Record<string, unknown>;
export type Tables = Record<string, readonly Row[]>;

/** Columns whose cells add up: `parts` of one row sum to `total` of the same row. */
export type RowLine = {
  parts: readonly string[];
  total: string;
  /** False when a remainder exists that the table does not publish (for example unknown sex). */
  exhaustive: boolean;
};

/** Rows that add up: the `parts` rows of a group sum to the `total` rows of the same group. */
export type Split = {
  name: string;
  groupBy: readonly string[];
  /** Keeps only part rows whose column holds one of the listed values. */
  parts?: Readonly<Record<string, readonly string[]>>;
  /** Where the total is published: another table and/or a row filter; matched on `groupBy`. */
  total: { table?: string; where?: Readonly<Record<string, readonly string[]>> };
  /** Part column to total column. */
  columns: Readonly<Record<string, string>>;
  /** Lower bound of lines built from the data, so a renamed band cannot empty the check. */
  minLines: number;
  /**
   * Parts of a line whose published total is 1 to `minTotal - 1` are all withheld, whatever they
   * hold. The net checks that, and then treats such a withheld part as possibly 0.
   */
  minTotal?: number;
};

export type TableRules = {
  /** Person or case counts: no published value of 1 to 4. */
  counts: readonly string[];
  /** [part, whole] of one row: `whole - part` is itself a count and must not be 1 to 4. */
  subsets?: readonly (readonly [string, string])[];
  rowLines?: readonly RowLine[];
  splits?: readonly Split[];
};

export type Finding = {
  rule:
    | "small-count"
    | "small-complement"
    | "recoverable"
    | "small-remainder"
    | "not-additive"
    | "pigeonhole"
    | "open-under-minimum";
  table: string;
  column: string;
  row: string;
};

const SMALL_MIN = 1;
const SMALL_MAX = 4;
const isSmall = (n: number) => Number.isInteger(n) && n >= SMALL_MIN && n <= SMALL_MAX;

type Cell = { table: string; index: number; column: string };
type Line = { plus: Cell[]; minus: Cell[]; exhaustive: boolean; minTotal?: number };

const cellId = (c: Cell) => `${c.table}\u0000${c.index}\u0000${c.column}`;

function matches(row: Row, filter: Readonly<Record<string, readonly string[]>> | undefined) {
  if (!filter) return true;
  return Object.entries(filter).every(([col, allowed]) => allowed.includes(String(row[col])));
}

/** Builds the additive lines a table's rules describe and counts them per split. */
function buildLines(
  tables: Tables,
  table: string,
  rules: TableRules
): { lines: Line[]; perSplit: Map<string, number> } {
  const rows = tables[table] ?? [];
  const lines: Line[] = [];
  const perSplit = new Map<string, number>();
  for (const line of rules.rowLines ?? []) {
    rows.forEach((_, index) =>
      lines.push({
        plus: line.parts.map((column) => ({ table, index, column })),
        minus: [{ table, index, column: line.total }],
        exhaustive: line.exhaustive,
      })
    );
  }
  for (const split of rules.splits ?? []) {
    const totalTable = split.total.table ?? table;
    const totalRows = tables[totalTable] ?? [];
    const groupKey = (row: Row) => split.groupBy.map((col) => String(row[col])).join("|");
    const partsByGroup = new Map<string, number[]>();
    rows.forEach((row, index) => {
      if (!matches(row, split.parts)) return;
      partsByGroup.set(groupKey(row), [...(partsByGroup.get(groupKey(row)) ?? []), index]);
    });
    const totalsByGroup = new Map<string, number[]>();
    totalRows.forEach((row, index) => {
      if (!matches(row, split.total.where)) return;
      totalsByGroup.set(groupKey(row), [...(totalsByGroup.get(groupKey(row)) ?? []), index]);
    });
    let built = 0;
    for (const [key, partIndexes] of partsByGroup) {
      const totalIndexes = totalsByGroup.get(key);
      if (!totalIndexes) continue;
      for (const [partColumn, totalColumn] of Object.entries(split.columns)) {
        lines.push({
          plus: partIndexes.map((index) => ({ table, index, column: partColumn })),
          minus: totalIndexes.map((index) => ({ table: totalTable, index, column: totalColumn })),
          exhaustive: true,
          minTotal: split.minTotal,
        });
        built += 1;
      }
    }
    perSplit.set(split.name, built);
  }
  return { lines, perSplit };
}

/**
 * Runs every rule over the published rows. `keyOf` turns a row into its printable key.
 * Additive lines are solved to a fixed point: a hidden cell that one line gives away counts as
 * known for the next line, so chains across tables are found too.
 */
export function findDisclosures(
  tables: Tables,
  rulesByTable: Readonly<Record<string, TableRules>>,
  keyOf: (table: string, row: Row) => string
): { findings: Finding[]; linesPerSplit: Map<string, number> } {
  const findings: Finding[] = [];
  const linesPerSplit = new Map<string, number>();
  const value = (c: Cell): number | null => {
    const v = tables[c.table]?.[c.index]?.[c.column];
    return typeof v === "number" ? v : null;
  };
  const at = (rule: Finding["rule"], c: Cell, column = c.column): Finding => ({
    rule,
    table: c.table,
    column,
    row: keyOf(c.table, tables[c.table]![c.index]!),
  });

  const allLines: Line[] = [];
  for (const [table, rules] of Object.entries(rulesByTable)) {
    const rows = tables[table] ?? [];
    rows.forEach((row, index) => {
      for (const column of rules.counts) {
        const v = row[column];
        if (typeof v === "number" && isSmall(v))
          findings.push(at("small-count", { table, index, column }));
      }
      for (const [part, whole] of rules.subsets ?? []) {
        const p = row[part];
        const w = row[whole];
        if (typeof p !== "number" || typeof w !== "number") continue;
        const cell = { table, index, column: `${whole} - ${part}` };
        if (w - p < 0) findings.push(at("not-additive", cell));
        else if (isSmall(w - p)) findings.push(at("small-complement", cell));
      }
    });
    const { lines, perSplit } = buildLines(tables, table, rules);
    allLines.push(...lines);
    for (const [name, built] of perSplit) linesPerSplit.set(`${table}: ${name}`, built);
  }

  // Lines with every cell published must add up, or the rule above them describes the table wrongly.
  for (const line of allLines) {
    const cells = [...line.plus, ...line.minus];
    if (cells.some((c) => value(c) === null)) continue;
    const sum = (list: Cell[]) => list.reduce((s, c) => s + value(c)!, 0);
    const remainder = sum(line.minus) - sum(line.plus);
    const where = line.minus[0]!;
    const label = `${line.minus.map((c) => c.column).join("+")} - (${[...new Set(line.plus.map((c) => c.column))].join("+")})`;
    if (remainder < 0 || (line.exhaustive && remainder !== 0))
      findings.push(at("not-additive", where, label));
    else if (!line.exhaustive && isSmall(remainder))
      findings.push(at("small-remainder", where, label));
  }

  // A line with exactly one unknown cell gives that cell away by subtraction.
  const known = new Set<string>();
  for (const line of allLines)
    for (const c of [...line.plus, ...line.minus]) if (value(c) !== null) known.add(cellId(c));
  for (let pass = 0; pass < 1000; pass++) {
    let changed = false;
    for (const line of allLines) {
      if (!line.exhaustive) continue;
      const unknown = [...line.plus, ...line.minus].filter((c) => !known.has(cellId(c)));
      if (unknown.length !== 1) continue;
      known.add(cellId(unknown[0]!));
      findings.push(at("recoverable", unknown[0]!));
      changed = true;
    }
    if (!changed) break;
  }

  // Under a split's minimum total every part is withheld, so hiding there says nothing about the
  // parts and a withheld part may be 0. A printed part there breaks the rule.
  const maybeZero = new Set<string>();
  for (const line of allLines) {
    if (line.minTotal === undefined || line.minus.some((c) => value(c) === null)) continue;
    const total = line.minus.reduce((s, c) => s + value(c)!, 0);
    if (total <= 0 || total >= line.minTotal) continue;
    for (const c of line.plus) {
      if (value(c) === null) maybeZero.add(cellId(c));
      else findings.push(at("open-under-minimum", c));
    }
  }

  // Any other hidden part holds at least 1, as hiding never covers a zero. With m of them sharing
  // a sum of at most m + 3, none has room for a 5, so each is 1 to 4 (pigeonhole, #232).
  for (const line of allLines) {
    if (!line.exhaustive || line.minus.some((c) => value(c) === null)) continue;
    const hidden = line.plus.filter((c) => value(c) === null);
    if (hidden.length < 2) continue;
    const sure = hidden.filter((c) => !maybeZero.has(cellId(c)));
    if (sure.length === 0) continue;
    const total = line.minus.reduce((s, c) => s + value(c)!, 0);
    const hiddenSum = total - line.plus.reduce((s, c) => s + (value(c) ?? 0), 0);
    if (hiddenSum > 0 && hiddenSum <= sure.length + 3) findings.push(at("pigeonhole", sure[0]!));
  }
  return { findings, linesPerSplit };
}

/** One line per finding, sorted, for an assertion message. Keys only, never a value. */
export function describeFindings(findings: readonly Finding[]): string[] {
  return findings.map((f) => `${f.rule}: ${f.table}.${f.column} [${f.row}]`).sort();
}
