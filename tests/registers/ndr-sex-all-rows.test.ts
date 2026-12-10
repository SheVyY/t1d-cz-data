// The `all` rows of the tables split by sex must equal the older tables they copy (#258).
// Why: consumers may switch between the two files; a drift would show two totals for one year.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { splitCsvLine } from "../../src/csv.ts";

const OUT_DIR = path.join(process.cwd(), "data", "processed");

async function readRows(file: string): Promise<{ header: string[]; rows: string[][] }> {
  const text = await readFile(path.join(OUT_DIR, `${file}.csv`), "utf8");
  const [head = "", ...lines] = text.trimEnd().split("\n");
  return { header: splitCsvLine(head), rows: lines.map((line) => splitCsvLine(line)) };
}

/** Rows of the older table, and the `all` rows of the split table cut to the older columns. */
async function bothSides(older: string, split: string): Promise<[string[], string[]]> {
  const base = await readRows(older);
  const bySex = await readRows(split);
  const sexAt = bySex.header.indexOf("sex");
  const columns = base.header.map((name) => bySex.header.indexOf(name));
  assert.ok(sexAt >= 0 && columns.every((i) => i >= 0), `${split}: chybí sloupce ${older}`);
  const expected = base.rows.map((row) => row.join(","));
  const actual = bySex.rows
    .filter((row) => row[sexAt] === "all")
    .map((row) => columns.map((i) => row[i]).join(","));
  return [actual.sort(), expected.sort()];
}

const PAIRS = [
  ["t1d-ndr-trends", "t1d-ndr-trends-by-sex"],
  ["t1d-ndr-by-region", "t1d-ndr-by-region-sex"],
  ["t1d-ndr-onset-adoption", "t1d-ndr-onset-adoption-by-sex"],
] as const;

for (const [older, split] of PAIRS) {
  test(`${split}: the all rows equal ${older}`, async () => {
    const [actual, expected] = await bothSides(older, split);
    assert.ok(expected.length > 0, `${older} je prázdná`);
    assert.deepEqual(actual, expected);
  });
}
