// Data sheets are read by people: every column needs a Czech header, every code a Czech word,
// and the published CSVs must not hold a value the Excel would leave untranslated.
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import readXlsxFile from "read-excel-file/node";
import { splitCsvLine, stripBom } from "../../src/csv.ts";
import { DATASET_SCHEMAS } from "../../src/standards.ts";
import { EXCEL_COVER_SHEET_NAME, writeDeterministicWorkbook } from "../../src/xlsx-export.ts";
import { excelNumberFormatForField } from "../../src/xlsx-format.ts";
import {
  DATASET_FIELD_LABELS_CS,
  excelFieldLabelCs,
  excelRowMeaningCs,
  FIELD_LABELS_CS,
  splitExcelTitleCs,
} from "../../src/xlsx-labels.ts";
import { buildExcelSheet, EXCEL_DATA_HEADER_ROWS } from "../../src/xlsx-sheet.ts";
import {
  EXCEL_VALUE_LABELS_CS,
  excelDisplayValueCs,
  excelValueVocabulary,
  isExcelValueKeptAsIs,
} from "../../src/xlsx-values.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const SNAKE_CODE = /^[a-z][a-z0-9]*(?:_[a-z0-9]+)+$/;

async function csvColumns(name: string): Promise<Map<string, Set<string>>> {
  const text = stripBom(await readFile(path.join(ROOT, "data/processed", `${name}.csv`), "utf8"));
  const [header, ...lines] = text.split(/\r?\n/).filter(Boolean);
  const names = splitCsvLine(header!);
  const columns = new Map(names.map((n) => [n, new Set<string>()]));
  for (const line of lines) {
    splitCsvLine(line).forEach((v, i) => columns.get(names[i]!)!.add(v));
  }
  return columns;
}

test("every field has a Czech header, unique within its sheet, and no label is left unused", () => {
  const used = new Set<string>();
  for (const spec of DATASET_SCHEMAS) {
    const labels = spec.fields.map((f) => excelFieldLabelCs(spec.name, f.name));
    assert.equal(new Set(labels).size, labels.length, `${spec.name}: two columns share a header`);
    for (const f of spec.fields) used.add(f.name);
  }
  assert.deepEqual(
    Object.keys(FIELD_LABELS_CS).filter((k) => !used.has(k)),
    [],
    "label for a field no dataset has"
  );
  for (const [dataset, overrides] of Object.entries(DATASET_FIELD_LABELS_CS)) {
    const spec = DATASET_SCHEMAS.find((s) => s.name === dataset);
    assert.ok(spec, `override for unknown dataset ${dataset}`);
    for (const field of Object.keys(overrides)) {
      assert.ok(
        spec.fields.some((f) => f.name === field),
        `override for ${dataset}.${field}`
      );
    }
  }
  assert.throws(() => excelFieldLabelCs("t1d-ndr-trends", "no_such_field"), /Chybí český popisek/);
});

test("every title splits into a source and a plain title, and every row has a meaning", () => {
  for (const spec of DATASET_SCHEMAS) {
    const { source, title } = splitExcelTitleCs(spec.titleCs);
    assert.ok(source.length > 2 && title.length > 5, spec.name);
    assert.match(excelRowMeaningCs(spec), /^Jeden řádek: \S/);
  }
  assert.throws(() => splitExcelTitleCs("Bez zdroje"), /<zdroj>: <název>/);
  const trends = DATASET_SCHEMAS.find((s) => s.name === "t1d-ndr-trends")!;
  assert.equal(excelRowMeaningCs(trends), "Jeden řádek: rok × skupina pacientů");
});

test("every code in the published CSVs has a Czech display value, distinct within its column", async () => {
  for (const spec of DATASET_SCHEMAS) {
    const columns = await csvColumns(spec.name);
    for (const field of spec.fields.filter((f) => f.type === "string")) {
      const values = [...(columns.get(field.name) ?? [])].filter(Boolean);
      const vocabulary = excelValueVocabulary(spec, field.name);
      if (!vocabulary) {
        const codes = values.filter((v) => SNAKE_CODE.test(v));
        const labelled = spec.fields.some((f) => f.name === `${field.name}_label_cs`);
        assert.ok(
          labelled || codes.length === 0,
          `${spec.name}.${field.name} shows codes (${codes.slice(0, 3).join(", ")}) without a Czech vocabulary`
        );
        continue;
      }
      assert.ok(EXCEL_VALUE_LABELS_CS[vocabulary], `unknown vocabulary ${vocabulary}`);
      const missing = values.filter(
        (v) => excelDisplayValueCs(vocabulary, v) === v && !isExcelValueKeptAsIs(vocabulary, v)
      );
      assert.deepEqual(missing, [], `${spec.name}.${field.name}: add to ${vocabulary}`);
      const shown = values.map((v) => excelDisplayValueCs(vocabulary, v));
      assert.equal(
        new Set(shown).size,
        values.length,
        `${spec.name}.${field.name}: two codes, one word`
      );
    }
  }
});

test("calendar years print without a thousands separator, counts with one", async () => {
  for (const spec of DATASET_SCHEMAS) {
    const columns = await csvColumns(spec.name);
    for (const f of spec.fields.filter((x) => x.type === "integer")) {
      const values = [...(columns.get(f.name) ?? [])].filter(Boolean).map(Number);
      const plain = excelNumberFormatForField(f) === "0";
      const looksLikeYear = /year/.test(f.name) && values.every((v) => v >= 1990 && v <= 2100);
      if (looksLikeYear)
        assert.ok(plain, `${spec.name}.${f.name} is a year: add it to PLAIN_INTEGER_FIELDS`);
      if (plain)
        assert.ok(
          values.every((v) => v < 10_000 || looksLikeYear),
          `${spec.name}.${f.name} is a count shown without separator`
        );
    }
  }
});

test("a data sheet has the title, the back link, machine names and Czech headers above the rows", async () => {
  const spec = DATASET_SCHEMAS.find((s) => s.name === "t1d-ndr-age-sex-tech")!;
  const row = Object.fromEntries(spec.fields.map((f) => [f.name, null])) as Record<string, unknown>;
  Object.assign(row, { year: 2024, age_band: "0-19", sex: "female", suppression_flag: "none" });
  const sheet = buildExcelSheet(spec, [row]);
  assert.equal(sheet.stickyRowsCount, EXCEL_DATA_HEADER_ROWS);
  assert.equal(sheet.data.length, EXCEL_DATA_HEADER_ROWS + 1);
  const text = (r: number, c: number) => (sheet.data[r]![c] as { value?: unknown } | null)?.value;
  assert.equal(text(0, 0), splitExcelTitleCs(spec.titleCs).title);
  assert.match(String(text(1, 0)), /HYPERLINK\("#'Obsah a metodika'!A1", "← Obsah"\)/);
  assert.match(
    String(text(1, 1)),
    /^Zdroj: ÚZIS NDR NR-18-01 · Jeden řádek: rok × věkové pásmo × pohlaví$/
  );
  assert.deepEqual(
    sheet.data[2]!.map((c) => (c as { value: unknown }).value),
    spec.fields.map((f) => f.name)
  );
  const data = sheet.data[EXCEL_DATA_HEADER_ROWS]!;
  const at = (name: string) =>
    (data[spec.fields.findIndex((f) => f.name === name)] as { value: unknown }).value;
  assert.equal(at("sex"), "Ženy");
  assert.equal(at("age_band"), "0-19");
  assert.equal(at("suppression_flag"), "Ne");

  const dir = await mkdtemp(path.join(os.tmpdir(), "t1d-sheet-"));
  try {
    const file = path.join(dir, "a.xlsx");
    const cover = { sheet: EXCEL_COVER_SHEET_NAME, data: [[{ value: "Obsah" }]] };
    await writeDeterministicWorkbook([cover, sheet], file, "2026-12-10T00:00:00Z");
    const [, read] = await readXlsxFile(file);
    assert.equal(read!.data[1]![0], "← Obsah", "Numbers and LibreOffice show the cached link text");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
