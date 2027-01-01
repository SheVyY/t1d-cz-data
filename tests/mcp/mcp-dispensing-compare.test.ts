// Totals by year and by region must equal a plain sum of the published rows, and read the same from
// the small file that the public server uses.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { DISPENSING_TOTALS_TABLE, dispensingTotals } from "../../src/mcp-dispensing-totals.ts";
import type { McpDataLoader } from "../../src/mcp-helpers.ts";
import { executeMcpTool } from "../../src/mcp-tools.ts";
import { splitTableByYear, yearPartPath } from "../../src/mcp-year-split.ts";

type Row = Record<string, unknown> & { year: number; region_code: string; packages: number | null };
type Answer = { rows: Row[]; nationwide?: Row; provisional: boolean; caveats: string[] };

const readTable = async (name: string) =>
  JSON.parse(await readFile(path.join("data", "processed", name), "utf8"));
const published: Row[] = (await readTable(`${DISPENSING_TOTALS_TABLE}.json`)).rows;

const call = (args: Record<string, unknown>, loader: McpDataLoader = readTable) =>
  executeMcpTool("t1d_get_sukl_dispensing", { kind: "insulin", ...args }, loader);
const ask = async (args: Record<string, unknown>): Promise<Answer> => {
  const result = await call(args);
  assert.equal(result.isError, undefined, result.content[0]!.text);
  return result.structuredContent as unknown as Answer;
};
const sum = (match: (row: Row) => boolean) =>
  published.filter(match).reduce((total, row) => total + (row.packages ?? 0), 0);

test("group_by=region lists all 14 regions of the last full year, most packages first", async () => {
  const { rows, nationwide } = await ask({ group_by: "region" });
  assert.equal(rows.length, 14);
  const year = rows[0]!.year;
  for (const row of [...rows, nationwide!]) {
    assert.equal(
      row.packages,
      sum((r) => r.year === year && r.region_code === row.region_code)
    );
    assert.equal(row["months_covered"], 12);
  }
  assert.equal(nationwide!.region_code, "CZ");
  const packages = rows.map((row) => row.packages!);
  assert.deepEqual(
    packages,
    packages.toSorted((a, b) => b - a)
  );
});

test("group_by=year covers every year and marks the unfinished one", async () => {
  const { rows } = await ask({ group_by: "year", region: "Praha" });
  assert.deepEqual(
    rows.map((row) => row.year),
    [...new Set(published.map((row) => row.year))].sort()
  );
  for (const row of rows) {
    assert.equal(
      row.packages,
      sum((r) => r.year === row.year && r.region_code === "CZ010")
    );
  }
  const unfinished = rows.some((row) => Number(row["months_covered"]) < 12);
  const answer = await ask({ group_by: "year" });
  assert.equal(answer.provisional, unfinished);
  assert.equal(
    answer.caveats.some((note) => note.startsWith("INCOMPLETE YEAR")),
    unfinished
  );
});

test("the public server answers the same from the small file of totals", async () => {
  const doc = await readTable(`${DISPENSING_TOTALS_TABLE}.json`);
  const { index, years } = splitTableByYear(doc);
  const totals = { ...index, totals: dispensingTotals(doc.rows) };
  const load = async (name: string) => {
    if (name === yearPartPath(DISPENSING_TOTALS_TABLE, "totals")) return totals;
    if (name === yearPartPath(DISPENSING_TOTALS_TABLE, "index")) return index;
    const year = /\/(20\d\d)\.json$/.exec(name);
    return year ? years.get(Number(year[1])) : readTable(name);
  };
  const parts: McpDataLoader = Object.assign(load, { readsYearParts: true as const });
  for (const args of [
    { group_by: "year" },
    { group_by: "year", region: "CZ064", insulin_group: "rapid_acting" },
    { group_by: "region", year: 2024 },
    { group_by: "region", year: 2024, month: 3 },
  ]) {
    assert.deepEqual(await call(args, parts), await call(args), JSON.stringify(args));
  }
  assert.ok(JSON.stringify(totals).length < 150_000, "the Worker has 10 ms of CPU per request");
});

test("a hidden cell is counted, never added as zero", () => {
  const row = { year: 2025, region_code: "CZ041", region_name: "Karlovarský kraj", form: "nasal" };
  const [hidden] = dispensingTotals([{ ...row, packages: null, pop_total: 290_000 }]);
  assert.equal(hidden!.packages, null);
  assert.equal(hidden!.rows_suppressed, 1);
  const [mixed] = dispensingTotals([
    { ...row, packages: null },
    { ...row, packages: 7 },
  ]);
  assert.deepEqual([mixed!.packages, mixed!.rows_suppressed], [7, 1]);
});

test("glucagon compares too, and filters that do not fit are explained", async () => {
  const glucagon = await ask({ kind: "glucagon", group_by: "year" });
  const withYear = await ask({ kind: "glucagon", group_by: "year", year: 2024 });
  assert.deepEqual(withYear.rows, glucagon.rows);
  assert.match(withYear.caveats[0]!, /not only 2024/);
  assert.ok(glucagon.rows.length > 5);
  for (const [args, message] of [
    [{ group_by: "year", month: 2 }, /not with month or container/],
    [{ group_by: "region", region: "Praha" }, /all 14 regions/],
    [{ group_by: "region", year: 2034 }, /Do NOT extrapolate/],
  ] as const) {
    const result = await call(args);
    assert.equal(result.isError, true);
    assert.match(result.content[0]!.text, message);
  }
});
