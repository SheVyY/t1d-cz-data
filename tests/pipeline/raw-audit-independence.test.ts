// The raw audits are a second, independent implementation of the build. If they shared code with
// `src/`, a bug there would pass both, so these tests keep them apart.
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { parseCsvRow } from "../../scripts/raw-audit/raw-csv.ts";

const ROOT = process.cwd();

test("raw audits import nothing from src/", async () => {
  const files = [
    "scripts/audit-raw.ts",
    "scripts/audit-raw-strict.ts",
    ...(await readdir(path.join(ROOT, "scripts", "raw-audit"))).map(
      (f) => `scripts/raw-audit/${f}`
    ),
  ];
  for (const file of files) {
    const text = await readFile(path.join(ROOT, file), "utf8");
    assert.doesNotMatch(text, /from\s+["'][./]*src\//, `${file} must not import from src/`);
  }
});

const CELLS = path.join(ROOT, "scripts", "audit-cells");

test("the cell audit takes only editorial lists from src/, through shared-rules.ts", async () => {
  for (const file of (await readdir(CELLS)).filter((f) => f.endsWith(".py"))) {
    const text = await readFile(path.join(CELLS, file), "utf8");
    assert.doesNotMatch(text, /\bsrc\//, `${file} must not read src/`);
  }
});

test("the cell audit names every published table", async () => {
  const files = (await readdir(CELLS)).filter((f) => f.endsWith(".py"));
  const code = (await Promise.all(files.map((f) => readFile(path.join(CELLS, f), "utf8")))).join(
    ""
  );
  const tables = (await readdir(path.join(ROOT, "data", "processed")))
    .filter((f) => /^(t1d|sukl|vzp)-.*\.csv$/.test(f)) // codebook and codelists hold no figures
    .map((f) => f.slice(0, -".csv".length));
  assert.ok(tables.length >= 48);
  assert.deepEqual(
    tables.filter((t) => !code.includes(`"${t}"`)),
    [],
    "add a check for the new table to scripts/audit-cells/"
  );
});

test("parseCsvRow keeps commas inside quotes and unescapes doubled quotes", () => {
  assert.deepEqual(parseCsvRow('1,"Praha, hl. m.","a ""b"""'), ["1", "Praha, hl. m.", 'a "b"']);
  assert.deepEqual(parseCsvRow("a,,b,"), ["a", "", "b", ""]);
});
