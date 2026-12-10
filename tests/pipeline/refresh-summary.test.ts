// The pull request of a data refresh names the changed sources and tables (source drift audit).
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  diffSources,
  diffTable,
  renderRefreshSummary,
  type SourceMeta,
  staleYearTexts,
  type TableChange,
  tableWarnings,
} from "../../src/refresh-summary.ts";

const meta = (over: Partial<SourceMeta> = {}): SourceMeta => ({
  name: "Registr",
  sha256: "a".repeat(64),
  finalUrl: "https://example.cz/a.csv",
  license: "CC BY 4.0",
  ...over,
});

test("diffSources reports new, removed and changed sources and ignores unchanged ones", () => {
  const changes = diffSources(
    { same: meta(), gone: meta(), moved: meta() },
    {
      same: meta(),
      moved: meta({ sha256: "b".repeat(64), finalUrl: "https://example.cz/b.csv" }),
      fresh: meta(),
    }
  );
  assert.deepEqual(changes, [
    { id: "fresh", name: "Registr", what: ["added"] },
    { id: "gone", name: "Registr", what: ["removed"] },
    { id: "moved", name: "Registr", what: ["file", "url"] },
  ]);
});

test("diffTable counts differing rows once, keeps duplicates apart and ignores pure reordering", () => {
  const before = "year,n\n2024,10\n2025,10\n";
  assert.equal(diffTable("t", before, "year,n\n2025,10\n2024,10\n"), null);
  const changed = diffTable("t", before, "year,n\n2024,10\n2025,11\n2026,12\n");
  assert.deepEqual(changed, {
    table: "t",
    rowsBefore: 2,
    rowsAfter: 3,
    rowsDiffering: 2,
    headerChanged: false,
    firstYearBefore: 2024,
    firstYearAfter: 2024,
    latestYearBefore: 2025,
    latestYearAfter: 2026,
  });
  assert.equal(diffTable("t", before, "year,n\n2024,10\n2024,10\n")?.rowsDiffering, 1);
});

test("diffTable treats a missing committed file as a new table and flags new columns", () => {
  const fresh = diffTable("t", null, "a\n1\n2\n");
  assert.equal(fresh?.rowsBefore, 0);
  assert.equal(fresh?.rowsDiffering, 2);
  assert.equal(fresh?.latestYearAfter, null);
  assert.equal(diffTable("t", "a\n1\n", "a,b\n1,\n")?.headerChanged, true);
});

const change = (over: Partial<TableChange>): TableChange => ({
  table: "t",
  rowsBefore: 100,
  rowsAfter: 100,
  rowsDiffering: 0,
  headerChanged: false,
  firstYearBefore: 2010,
  firstYearAfter: 2010,
  latestYearBefore: 2025,
  latestYearAfter: 2025,
  ...over,
});

test("tableWarnings flags shrinking tables, a lost first year, an older last year and new columns", () => {
  const warnings = tableWarnings([
    change({ table: "cut", rowsAfter: 60, latestYearAfter: 2024 }),
    change({ table: "grown", rowsAfter: 95, rowsDiffering: 3, headerChanged: true }),
    change({ table: "archived", firstYearAfter: 2011, latestYearAfter: 2026 }),
  ]);
  assert.deepEqual(warnings, [
    "`cut` ztratila 40 z 100 řádků.",
    "`cut` končí rokem 2024, dřív 2025.",
    "`grown` má jiné sloupce.",
    "`archived` začíná rokem 2011, dřív 2010.",
  ]);
});

test("staleYearTexts lists texts that still name the old last year in any year", () => {
  const texts: Record<string, Record<string, string>> = {
    rolled: {
      titleCs: "Počet pacientů 2010–2025",
      methodologyNoteCs: "Od roku 2010.",
      titleEn: "Patients",
    },
    later: { titleCs: "Data 2030–2031" },
    digits: { titleCs: "Kód 120255" },
  };
  const lines = staleYearTexts(
    [
      change({ table: "rolled", latestYearAfter: 2026 }),
      change({ table: "same" }),
      change({ table: "later", latestYearBefore: 2031, latestYearAfter: 2032 }),
      change({ table: "digits", latestYearAfter: 2026 }),
      change({ table: "unknown", latestYearAfter: 2026 }),
    ],
    (name) => texts[name]
  );
  assert.deepEqual(lines, [
    "`rolled` (rok 2025 → 2026): titleCs",
    "`later` (rok 2031 → 2032): titleCs",
  ]);
  const body = renderRefreshSummary([], [], lines);
  assert.ok(body.indexOf("## Nový rok v datech") < body.indexOf("## Změněné tabulky"));
  assert.match(body, /- \[ \] `rolled`/);
});

test("renderRefreshSummary puts warnings first and never claims more than the checks do", () => {
  const body = renderRefreshSummary(
    [{ id: "uzis-nr-18-01", name: "NDR", what: ["file"] }],
    [diffTable("t1d-ndr-trends", "year,n\n2024,10\n2025,10\n", "year,n\n2024,10\n")!]
  );
  assert.ok(body.indexOf("Před sloučením zkontrolovat") < body.indexOf("Změněné zdroje"));
  assert.match(body, /`uzis-nr-18-01` \(NDR\): jiný obsah souboru/);
  assert.match(
    body,
    /`t1d-ndr-trends`: 2 → 1 řádků, nové nebo upravené 0, poslední rok 2025 → 2024/
  );
  assert.doesNotMatch(body, /zero-PII|—/);
  assert.match(renderRefreshSummary([], []), /Žádný zdroj nemá nový soubor/);
});
