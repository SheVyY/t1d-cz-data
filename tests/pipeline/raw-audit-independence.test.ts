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

test("parseCsvRow keeps commas inside quotes and unescapes doubled quotes", () => {
  assert.deepEqual(parseCsvRow('1,"Praha, hl. m.","a ""b"""'), ["1", "Praha, hl. m.", 'a "b"']);
  assert.deepEqual(parseCsvRow("a,,b,"), ["a", "", "b", ""]);
});
