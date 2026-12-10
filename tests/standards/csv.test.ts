import assert from "node:assert/strict";
import { test } from "node:test";
import { detectDelimiter, splitCsvLine, stripBom, toCsv } from "../../src/csv.ts";

test("splitCsvLine handles quotes, escaped quotes, commas, and semicolons", () => {
  assert.deepEqual(splitCsvLine('a,"b,c","d""e",f'), ["a", "b,c", 'd"e', "f"]);
  assert.deepEqual(splitCsvLine("2025;1;5012345;E10", ";"), ["2025", "1", "5012345", "E10"]);
  assert.equal(detectDelimiter("rok,ctvrtleti,kod"), ",");
  assert.equal(detectDelimiter("rok;ctvrtleti;kod"), ";");
  assert.equal(stripBom("\uFEFFrok,kod"), "rok,kod");
  assert.throws(() => splitCsvLine('1,"neuzavrene pole,3'), /Neuzavřené uvozovky/i);
});

test("toCsv escapes commas, quotes, formula prefixes, and nulls cleanly while keeping negative numbers (#121)", () => {
  const csv = toCsv(
    ["code", "label", "count"],
    [
      { code: "0001234", label: 'Senzor "Plus", 14d', count: 42 },
      { code: "0001235", label: "=CMD|' /C calc'!A0", count: -5 },
      { code: "0001236", label: "+SUM(A1:A2)", count: null },
      { code: "0001237", label: "-HYPERLINK(1)", count: 0 },
      { code: "0001238", label: "-12.5", count: 1 },
    ]
  );
  assert.equal(
    csv,
    [
      "code,label,count",
      '0001234,"Senzor ""Plus"", 14d",42',
      "0001235,'=CMD|' /C calc'!A0,-5",
      "0001236,'+SUM(A1:A2),",
      "0001237,'-HYPERLINK(1),0",
      "0001238,-12.5,1",
      "",
    ].join("\n")
  );
});
