// One net over every published table: each table is classified in tests/sdc-all-tables-rules.ts,
// and this suite reads what was published and tries to undo the hiding.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { splitCsvLine } from "../../src/csv.ts";
import { DATASET_SCHEMAS } from "../../src/schemas.ts";
import {
  describeFindings,
  findDisclosures,
  type Row,
  type TableRules,
  type Tables,
} from "./sdc-net.ts";
import {
  CLASSIFICATION,
  CODE_COLUMNS,
  COUNT_UNITS,
  EXTRA_COUNTS,
  OTHER_UNITS,
} from "./sdc-all-tables-rules.ts";

const OUT_DIR = path.join(process.cwd(), "data", "processed");

const tables: Tables = Object.fromEntries(
  DATASET_SCHEMAS.map((spec) => [
    spec.name,
    (JSON.parse(readFileSync(path.join(OUT_DIR, `${spec.name}.json`), "utf8")) as { rows: Row[] })
      .rows,
  ])
);
const primaryKeys = new Map(DATASET_SCHEMAS.map((spec) => [spec.name, spec.primaryKey]));
const keyOf = (table: string, row: Row) =>
  (primaryKeys.get(table) ?? []).map((col) => `${col}=${String(row[col])}`).join(", ");

/** Unit of every numeric column, read from the published codebook. */
function publishedUnits(): Map<string, string> {
  const [header, ...lines] = readFileSync(path.join(OUT_DIR, "codebook.csv"), "utf8")
    .split(/\r?\n/)
    .filter(Boolean);
  const cols = splitCsvLine(header!, ",");
  const at = (cells: string[], name: string) => cells[cols.indexOf(name)] ?? "";
  const units = new Map<string, string>();
  for (const line of lines) {
    const cells = splitCsvLine(line, ",");
    if (!["integer", "number"].includes(at(cells, "type"))) continue;
    units.set(`${at(cells, "dataset")}.${at(cells, "column")}`, at(cells, "unit"));
  }
  return units;
}

/** Person and case count columns of one table: by published unit, plus the listed overrides. */
function countColumns(table: string, units: Map<string, string>): string[] {
  const spec = DATASET_SCHEMAS.find((s) => s.name === table)!;
  const byUnit = spec.fields
    .filter((f) => COUNT_UNITS.has(units.get(`${table}.${f.name}`) ?? ""))
    .map((f) => f.name);
  return [...byUnit, ...(EXTRA_COUNTS[table] ?? [])];
}

const smallCells = (table: string, column: string) =>
  tables[table]!.filter((row) => {
    const v = row[column];
    return typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 4;
  }).length;

test("every published table is classified for disclosure control and every numeric unit is known", () => {
  assert.deepEqual(
    Object.keys(CLASSIFICATION).sort(),
    DATASET_SCHEMAS.map((s) => s.name).sort(),
    "classify every table of DATASET_SCHEMAS in tests/sdc-all-tables.test.ts (and remove tables that no longer exist)"
  );
  const units = publishedUnits();
  let numeric = 0;
  for (const spec of DATASET_SCHEMAS) {
    for (const f of spec.fields) {
      if (f.type !== "integer" && f.type !== "number") continue;
      numeric += 1;
      const unit = units.get(`${spec.name}.${f.name}`);
      assert.notEqual(unit, undefined, `${spec.name}.${f.name}: missing from codebook.csv`);
      if (unit === "") {
        assert.ok(CODE_COLUMNS.has(f.name), `${spec.name}.${f.name}: numeric column with no unit`);
        continue;
      }
      assert.ok(
        COUNT_UNITS.has(unit!) || OTHER_UNITS.has(unit!),
        `${spec.name}.${f.name}: unit "${unit}" is not classified as a count or as something else`
      );
    }
    for (const column of EXTRA_COUNTS[spec.name] ?? [])
      assert.ok(
        spec.fields.some((f) => f.name === column),
        `${spec.name}.${column}: override names a missing column`
      );
  }
  assert.ok(numeric >= 250, `expected >= 250 numeric columns, checked ${numeric}`);
});

test("tables without person counts carry no person or case count column", () => {
  const units = publishedUnits();
  let checked = 0;
  for (const [table, cls] of Object.entries(CLASSIFICATION)) {
    if (cls.kind !== "no-person-counts") continue;
    checked += 1;
    assert.deepEqual(
      countColumns(table, units),
      [],
      `${table} is classified as "${cls.why}" but publishes a person or case count`
    );
  }
  assert.equal(checked, 7);
});

test("the six ÚZIS pass-through tables are the only ones that publish counts of 1 to 4", () => {
  const units = publishedUnits();
  const withSmallCells: string[] = [];
  for (const [table, cls] of Object.entries(CLASSIFICATION)) {
    const columns = countColumns(table, units);
    const small = columns.reduce((sum, column) => sum + smallCells(table, column), 0);
    if (small > 0) withSmallCells.push(table);
    if (cls.kind !== "uzis-cells") continue;

    const spec = DATASET_SCHEMAS.find((s) => s.name === table)!;
    assert.deepEqual(columns, cls.counts, `${table}: count columns changed, review the exemption`);
    // One ÚZIS dataset (and its archive year) is the only source of counts; VZP files add names.
    for (const id of spec.sourceIds)
      assert.ok(
        id.startsWith(cls.source) || id.startsWith("vzp-pzt-"),
        `${table}: source ${id} is not ${cls.source}, so the table is no longer a plain pass-through`
      );
    assert.ok(spec.sourceIds.some((id) => id.startsWith(cls.source)));
    // The repo applies no suppression of its own here: no flag column, no empty count.
    assert.equal(
      spec.fields.some((f) => f.name === "suppression_flag"),
      false,
      `${table}: has suppression_flag, so it is an own aggregation now`
    );
    const keys = new Set<string>();
    tables[table]!.forEach((row, index) => {
      for (const column of cls.counts) {
        const v = row[column];
        assert.ok(
          typeof v === "number" && Number.isInteger(v) && v >= 1,
          `${table} row ${index} (${keyOf(table, row)}): ${column} is not a positive whole number`
        );
      }
      keys.add(keyOf(table, row));
    });
    // One row per ÚZIS key: two rows with one key would mean a split or a sum made here.
    assert.equal(keys.size, tables[table]!.length, `${table}: duplicate primary key`);
  }
  assert.deepEqual(
    withSmallCells.sort(),
    Object.entries(CLASSIFICATION)
      .filter(([, cls]) => cls.kind === "uzis-cells")
      .map(([table]) => table)
      .sort(),
    "a count of 1 to 4 is published outside the exempt ÚZIS pass-through tables, or an exempt table has none left"
  );
});

test("own aggregations publish no count of 1 to 4 and no hidden cell that a total gives away", () => {
  const units = publishedUnits();
  const rules: Record<string, TableRules> = {};
  for (const [table, cls] of Object.entries(CLASSIFICATION)) {
    if (cls.kind !== "own") continue;
    const counts = countColumns(table, units);
    assert.ok(counts.length > 0, `${table}: own aggregation without any count column`);
    const spec = DATASET_SCHEMAS.find((s) => s.name === table)!;
    const named = [
      ...(cls.rules.subsets ?? []).flat(),
      ...(cls.rules.rowLines ?? []).flatMap((line) => [...line.parts, line.total]),
      ...(cls.rules.splits ?? []).flatMap((split) => Object.keys(split.columns)),
    ];
    for (const column of named) {
      assert.ok(
        counts.includes(column),
        `${table}.${column}: rule names a column that is no count`
      );
      assert.ok(spec.fields.some((f) => f.name === column));
    }
    rules[table] = { counts, ...cls.rules };
  }
  // Derived, not fixed: a new own table must get rules without anyone updating a number here.
  const own = Object.values(CLASSIFICATION).filter((cls) => cls.kind === "own").length;
  assert.ok(own > 0);
  assert.equal(Object.keys(rules).length, own);

  const { findings, linesPerSplit } = findDisclosures(tables, rules, keyOf);
  for (const [table, cls] of Object.entries(CLASSIFICATION)) {
    if (cls.kind !== "own") continue;
    for (const split of cls.rules.splits ?? []) {
      const built = linesPerSplit.get(`${table}: ${split.name}`) ?? 0;
      assert.ok(
        built >= split.minLines,
        `${table}: "${split.name}" built ${built} lines, expected >= ${split.minLines}`
      );
    }
  }
  assert.deepEqual(describeFindings(findings), []);
});

test("every published table keeps suppression_flag strictly opaque (never 'secondary', #277)", () => {
  let checkedTables = 0;
  for (const spec of DATASET_SCHEMAS) {
    checkedTables += 1;
    if (!spec.fields.some((f) => f.name === "suppression_flag")) continue;
    for (const [index, row] of tables[spec.name]!.entries()) {
      assert.notEqual(
        row.suppression_flag,
        "secondary",
        `${spec.name} row ${index} (${keyOf(spec.name, row)}): public suppression_flag must stay opaque (no 'secondary')`
      );
    }
  }
  assert.equal(checkedTables, DATASET_SCHEMAS.length);
});

test("the disclosure net catches a planted small count, complement, lone hidden cell and chain", () => {
  const key = (_table: string, row: Row) => String(row.id);
  const run = (rows: Row[], rules: Omit<TableRules, "counts">, totals: Row[] = []) =>
    describeFindings(
      findDisclosures(
        { parts: rows, totals },
        { parts: { counts: ["n", "a", "b"], ...rules }, totals: { counts: ["n"] } },
        key
      ).findings
    );
  const sexSplit = {
    name: "sexes",
    groupBy: ["g"],
    parts: { sex: ["f", "m"] },
    total: { where: { sex: ["all"] } },
    columns: { n: "n" },
    minLines: 1,
  };

  for (const n of [1, 4])
    assert.deepEqual(run([{ id: "r1", n }], {}), ["small-count: parts.n [r1]"]);
  for (const n of [0, 5, null]) assert.deepEqual(run([{ id: "r1", n }], {}), []);

  assert.deepEqual(run([{ id: "r1", n: 100, a: 97 }], { subsets: [["a", "n"]] }), [
    "small-complement: parts.n - a [r1]",
  ]);
  assert.deepEqual(run([{ id: "r1", n: 100, a: 95 }], { subsets: [["a", "n"]] }), []);

  // One sex hidden, the other and the total published: the hidden one is total minus the other.
  const oneHidden = [
    { id: "all", g: 1, sex: "all", n: 40 },
    { id: "f", g: 1, sex: "f", n: null },
    { id: "m", g: 1, sex: "m", n: 37 },
  ];
  assert.deepEqual(run(oneHidden, { splits: [sexSplit] }), ["recoverable: parts.n [f]"]);
  // Both sexes hidden: two unknowns, nothing to solve.
  const bothHidden = oneHidden.map((row) => (row.id === "m" ? { ...row, n: null } : row));
  assert.deepEqual(run(bothHidden, { splits: [sexSplit] }), []);
  // Two hidden bands that share at most 2 + 3 = 5 are both 1 to 4 (pigeonhole, #232).
  const bands = [
    { id: "all", g: 1, sex: "all", n: 45 },
    { id: "f", g: 1, sex: "f", n: null },
    { id: "m", g: 1, sex: "m", n: null },
    { id: "x", g: 1, sex: "f", n: 40 },
  ];
  assert.deepEqual(run(bands, { splits: [sexSplit] }), ["pigeonhole: parts.n [f]"]);
  assert.deepEqual(
    run(
      bands.map((row) => (row.id === "all" ? { ...row, n: 46 } : row)),
      { splits: [sexSplit] }
    ),
    []
  );
  // A hidden total with every part published is given away as well.
  const totalHidden = oneHidden.map((row) => ({
    ...row,
    n: row.id === "all" ? null : row.id === "f" ? 8 : 37,
  }));
  assert.deepEqual(run(totalHidden, { splits: [sexSplit] }), ["recoverable: parts.n [all]"]);

  // Under a minimum total both sexes are always withheld, so a pair with total 5 may hold a 0
  // and a 5: no pigeonhole. A sex printed there breaks the rule.
  const underMin = { ...sexSplit, minTotal: 10 };
  const pair = (all: number, f: number | null, m: number | null, g = 1) => [
    { id: `all${g}`, g, sex: "all", n: all },
    { id: `f${g}`, g, sex: "f", n: f },
    { id: `m${g}`, g, sex: "m", n: m },
  ];
  assert.deepEqual(run(pair(5, null, null), { splits: [sexSplit] }), ["pigeonhole: parts.n [f1]"]);
  assert.deepEqual(run(pair(5, null, null), { splits: [underMin] }), []);
  assert.deepEqual(run(pair(7, 0, 7), { splits: [underMin] }), [
    "open-under-minimum: parts.n [f1]",
    "open-under-minimum: parts.n [m1]",
  ]);
  // A possible 0 does not cover the other hidden cells of a line: two sure female cells that
  // share at most 2 + 3 = 5 with it are still each 1 to 4.
  const bySex = {
    name: "groups add up by sex",
    groupBy: ["sex"],
    parts: { sex: ["f", "m"] },
    total: { table: "totals" },
    columns: { n: "n" },
    minLines: 2,
  };
  const groups = [...pair(7, null, null), ...pair(40, null, null, 2), ...pair(40, null, null, 3)];
  const sexTotals = [
    { id: "F", sex: "f", n: 5 },
    { id: "M", sex: "m", n: 82 },
  ];
  assert.deepEqual(run(groups, { splits: [underMin, bySex] }, sexTotals), [
    "pigeonhole: parts.n [f2]",
  ]);

  // Chain: a + b = n in each row and the two rows add up to a total published elsewhere.
  // Row y hides a and n; row x gives n(y) away through the total, which then gives a(y) away.
  const chain = [
    { id: "x", g: 1, n: 30, a: 10, b: 20 },
    { id: "y", g: 1, n: null, a: null, b: 9 },
  ];
  const chained = run(
    chain,
    {
      rowLines: [{ parts: ["a", "b"], total: "n", exhaustive: true }],
      splits: [
        { name: "t", groupBy: ["g"], total: { table: "totals" }, columns: { n: "n" }, minLines: 1 },
      ],
    },
    [{ id: "t", g: 1, n: 50 }]
  );
  assert.deepEqual(chained, ["recoverable: parts.a [y]", "recoverable: parts.n [y]"]);

  // A remainder the table does not publish (unknown sex) must not be 1 to 4 either,
  // and a rule that does not add up on published cells is reported instead of trusted.
  const remainder = { rowLines: [{ parts: ["a", "b"], total: "n", exhaustive: false }] };
  assert.deepEqual(run([{ id: "r1", n: 50, a: 30, b: 18 }], remainder), [
    "small-remainder: parts.n - (a+b) [r1]",
  ]);
  assert.deepEqual(run([{ id: "r1", n: 50, a: 30, b: 20 }], remainder), []);
  assert.deepEqual(
    run([{ id: "r1", n: 50, a: 30, b: 21 }], {
      rowLines: [{ parts: ["a", "b"], total: "n", exhaustive: true }],
    }),
    ["not-additive: parts.n - (a+b) [r1]"]
  );
});
