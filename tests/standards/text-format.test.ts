import assert from "node:assert/strict";
import test from "node:test";
import { compareKeys } from "../../src/sukl-dispensing-sdc.ts";
import { compareCodeUnits, escapeXml, formatMarkdownTable } from "../../src/text-format.ts";

test("compareCodeUnits sorts deterministically by UTF-16 code units independent of host locale", () => {
  assert.equal(compareCodeUnits("a", "b"), -1);
  assert.equal(compareCodeUnits("b", "a"), 1);
  assert.equal(compareCodeUnits("same", "same"), 0);
  // Czech collation places "ch" after "h" and "č" before "d", whereas code-unit order is strictly locale-free.
  const input = ["č", "h", "ch", "d", "Z", "_", "a", "5020261", "0142754"];
  assert.deepEqual([...input].sort(compareCodeUnits), [
    "0142754",
    "5020261",
    "Z",
    "_",
    "a",
    "ch",
    "d",
    "h",
    "č",
  ]);
  assert.ok(compareKeys("2025|2|fast_acting|pen", "2025|10|fast_acting|pen") < 0);
  assert.ok(compareKeys("2025|1|basal_glp1_combo|pen", "2025|1|fast_acting|pen") < 0);
  assert.equal(compareKeys("2025|1|fast_acting|pen", "2025|1|fast_acting|pen"), 0);
});

test("escapeXml escapes all five XML special characters including apostrophe", () => {
  assert.equal(
    escapeXml(`A & B <tag attr="1" alt='2'>`),
    "A &amp; B &lt;tag attr=&quot;1&quot; alt=&apos;2&apos;&gt;"
  );
  assert.equal(escapeXml(""), "");
  assert.equal(escapeXml("ÚZIS ČR 2026"), "ÚZIS ČR 2026");
});

test("formatMarkdownTable aligns left and right columns with minimum 3-dash separators", () => {
  const lines = formatMarkdownTable(
    ["ID", "Count"],
    ["left", "right"],
    [
      ["A", "5"],
      ["Longer", "1234"],
    ]
  );
  assert.deepEqual(lines, [
    "| ID     | Count |",
    "| ------ | ----: |",
    "| A      |     5 |",
    "| Longer |  1234 |",
  ]);

  const emptyRows = formatMarkdownTable(["A", "B"], ["left", "right"], []);
  assert.deepEqual(emptyRows, ["| A   |   B |", "| --- | --: |"]);

  const shortRow = formatMarkdownTable(["Col1", "Col2"], ["left", "right"], [["x"]]);
  assert.deepEqual(shortRow, ["| Col1 | Col2 |", "| ---- | ---: |", "| x    |      |"]);
});
