// SHA256SUMS had two writers with different sort orders, so the file reshuffled depending on
// which script ran last and on the machine's locale. Both now go through src/checksums.ts.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { parseChecksums, renderChecksums } from "../../src/checksums.ts";

test("renderChecksums sorts by code unit, so upper case comes before lower case on any locale", () => {
  const sums = new Map([
    ["catalog.dcat.jsonld", "b"],
    ["README.md", "c"],
    ["CATALOG.md", "a"],
  ]);
  assert.equal(renderChecksums(sums), "a  CATALOG.md\nc  README.md\nb  catalog.dcat.jsonld\n");
});

test("parseChecksums reads what renderChecksums writes and skips blank lines", () => {
  const text = "a  CATALOG.md\n\nb  excel/t1d cz.xlsx\n";
  const parsed = parseChecksums(text);
  assert.deepEqual(
    [...parsed.entries()],
    [
      ["CATALOG.md", "a"],
      ["excel/t1d cz.xlsx", "b"],
    ]
  );
  assert.equal(renderChecksums(parsed), text.replace("\n\n", "\n"));
});

test("data/SHA256SUMS is stored in the order both writers produce", async () => {
  const text = await readFile(path.join(process.cwd(), "data", "SHA256SUMS"), "utf8");
  assert.equal(text, renderChecksums(parseChecksums(text)));
});
