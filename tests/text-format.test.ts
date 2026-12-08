import assert from "node:assert/strict";
import test from "node:test";
import { escapeXml, formatMarkdownTable } from "../src/text-format.ts";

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
