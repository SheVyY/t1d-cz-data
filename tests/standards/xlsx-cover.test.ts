// The workbook cover is the first thing a reader sees: every sheet reachable from it, only the
// sources its own tables use, and dates a Czech reader and Excel both understand.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import readXlsxFile from "read-excel-file/node";
import { DATASET_SCHEMAS } from "../../src/standards.ts";
import { coverDay, coverSourceIds } from "../../src/xlsx-cover-sources.ts";
import {
  buildExcelCoverSheet,
  EXCEL_COVER_SHEET_NAME,
  EXCEL_COVERAGE_SHEET_NAME,
  EXCEL_GLOSSARY_SHEET_NAME,
  OVERVIEW_EXCEL_DATASETS,
} from "../../src/xlsx-export.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

test("coverSourceIds keeps the sources the tables name, with their yearly archives", () => {
  const ids = ["uzis-nr-18-01", "sukl-erecept-vydej-2024", "sukl-erecept-vydej-2025", "sukl-dlp"];
  assert.deepEqual(coverSourceIds(ids, [{ sourceIds: ["uzis-nr-18-01"] }]), ["uzis-nr-18-01"]);
  assert.deepEqual(coverSourceIds(ids, [{ sourceIds: ["sukl-erecept-vydej"] }]), [
    "sukl-erecept-vydej-2024",
    "sukl-erecept-vydej-2025",
  ]);
  assert.deepEqual(coverSourceIds(ids, []), ids, "no table of contents keeps every source");
});

test("coverDay turns server dates into YYYY-MM-DD and names a missing date in Czech", () => {
  assert.equal(coverDay("Thu, 22 Oct 2026 06:28:48 GMT"), "2026-10-22");
  assert.equal(coverDay("2026-11-01"), "2026-11-01");
  assert.equal(coverDay(null), "neuvedeno");
  assert.equal(coverDay(undefined), "neuvedeno");
  assert.equal(coverDay("not a date"), "not a date");
});

test("every cover link opens a sheet that exists in the workbook", () => {
  const cover = buildExcelCoverSheet(
    "2026-12-01T00:00:00.000Z",
    {},
    {
      edition: "full",
      tocEntries: DATASET_SCHEMAS.map((spec) => ({ spec, rowCount: 1 })),
    }
  );
  const sheets = new Set([
    EXCEL_COVERAGE_SHEET_NAME,
    EXCEL_GLOSSARY_SHEET_NAME,
    ...DATASET_SCHEMAS.map((s) => s.excelSheetName),
  ]);
  const targets = cover.data.flat().flatMap((cell) =>
    cell && typeof cell === "object" && "type" in cell && cell.type === "Formula"
      ? [
          String(cell.value)
            .match(/^HYPERLINK\("#'(.+)'!A1"/)?.[1]
            ?.replaceAll("''", "'"),
        ]
      : []
  );
  assert.equal(targets.length, sheets.size, "one link per sheet");
  for (const t of targets) assert.ok(t && sheets.has(t), `link to a missing sheet: ${t}`);
});

test("published covers list every sheet and only the sources their tables use", async () => {
  const provenance = JSON.parse(
    await readFile(path.join(ROOT, "data/processed/provenance.json"), "utf8")
  ) as { sources: Record<string, unknown> };
  const allIds = Object.keys(provenance.sources);
  const editions = [
    { rel: "data/excel/t1d-cz-data.xlsx", specs: DATASET_SCHEMAS },
    {
      rel: "data/excel/t1d-cz-prehled.xlsx",
      specs: DATASET_SCHEMAS.filter((s) => OVERVIEW_EXCEL_DATASETS.includes(s.name)),
    },
  ];
  for (const { rel, specs } of editions) {
    const workbook = await readXlsxFile(path.join(ROOT, rel));
    const cover = workbook.find((s) => s.sheet === EXCEL_COVER_SHEET_NAME);
    assert.ok(cover, `${rel}: no cover sheet`);
    const firstColumn = new Set(cover.data.map((row) => String(row[0] ?? "")));
    for (const { sheet } of workbook.slice(1)) {
      assert.ok(firstColumn.has(sheet), `${rel}: sheet ${sheet} is missing from the cover`);
    }
    const header = cover.data.findIndex((row) => row[0] === "ID zdroje");
    assert.ok(header > 0, `${rel}: no source table on the cover`);
    const sourceRows = cover.data.slice(header + 1).filter((row) => row[0]);
    assert.deepEqual(
      sourceRows.map((row) => String(row[0])),
      coverSourceIds(allIds, specs),
      `${rel}: cover sources differ from the sources its tables use (run pnpm export:standards)`
    );
    for (const row of sourceRows) {
      const day = String(row[3]);
      assert.ok(ISO_DAY.test(day) || day === "neuvedeno", `${rel}: ${row[0]} date "${day}"`);
    }
  }
});

test("the table of contents shows each table's title and source in separate columns", () => {
  const cover = buildExcelCoverSheet(
    "2026-12-01T00:00:00.000Z",
    {},
    { edition: "full", tocEntries: DATASET_SCHEMAS.map((spec) => ({ spec, rowCount: 1 })) }
  );
  const text = (cell: unknown) =>
    cell && typeof cell === "object" && "value" in cell ? String(cell.value) : "";
  const rows = cover.data.map((row) => row.map(text));
  const header = rows.findIndex((r) => r[0] === "List");
  assert.deepEqual(rows[header]!.slice(3, 5), ["Název tabulky", "Zdroj"]);
  for (const spec of DATASET_SCHEMAS) {
    const row = rows.find((r) => r[0] === spec.excelSheetName);
    assert.ok(row, `${spec.excelSheetName}: missing from the contents`);
    assert.equal(`${row[4]}: ${row[3]}`, spec.titleCs, `${spec.name}: title and source split`);
    assert.equal(row[5], spec.name, `${spec.name}: CSV name column`);
  }
  const tocWidth = rows[header]!.length;
  assert.equal(tocWidth, cover.columns?.length, "every contents column has a width");
  const end = rows.findIndex((r, i) => i > header && !r[0]);
  assert.ok(end - header > DATASET_SCHEMAS.length, "contents end after every table");
  for (const row of rows.slice(header, end)) {
    assert.equal(row.length, tocWidth, `contents row "${row[0]}" is short`);
  }
});
