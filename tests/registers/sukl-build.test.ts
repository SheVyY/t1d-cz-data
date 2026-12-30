import assert from "node:assert/strict";
import test from "node:test";
import { EMPTY_SUKL, loadSukl, suklSqliteTables, suklYearFiles } from "../../src/sukl-build.ts";

test("suklYearFiles keeps only yearly eRecept keys, sorted, as zip paths", () => {
  const files = suklYearFiles("/raw", [
    "sukl-erecept-vydej-2019",
    "sukl-dlp",
    "uzis-nr-04-46",
    "sukl-erecept-vydej-2018",
    "sukl-erecept-vydej-2018-old",
  ]);
  assert.deepEqual(files, ["/raw/sukl-erecept-vydej-2018.zip", "/raw/sukl-erecept-vydej-2019.zip"]);
});

test("EMPTY_SUKL publishes no rows", () => {
  assert.equal(EMPTY_SUKL.insulin.length + EMPTY_SUKL.glucagon.length, 0);
});

test("without the SÚKL zips loadSukl returns the empty build and no SQLite tables", async () => {
  const sukl = await loadSukl("/nonexistent-raw-dir", [], new Map());
  assert.equal(sukl.rowsScanned, 0);
  assert.deepEqual(suklSqliteTables(sukl), {});
});

test("suklSqliteTables names both tables once rows were scanned", () => {
  const tables = suklSqliteTables({ ...EMPTY_SUKL, rowsScanned: 1 });
  assert.deepEqual(Object.keys(tables), [
    "sukl-insulin-dispensing-by-region",
    "sukl-glucagon-dispensing-by-region",
  ]);
});
