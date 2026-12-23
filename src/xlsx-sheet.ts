// One data sheet of the Excel workbooks, laid out for people rather than parsers:
// title, source and what one row means, then the machine name in grey above the Czech header.
// CSV and Parquet keep the raw codes; only the Excel shows Czech values (see xlsx-values.ts).
import type { Row } from "write-excel-file/node";
import type { DatasetSpec, FieldSpec } from "./standards.ts";
import {
  EXCEL_COVER_SHEET_NAME,
  escapeExcelSheetRef,
  getExcelSectionForSpec,
} from "./xlsx-export.ts";
import { excelNumberFormatForField, type RowSheet } from "./xlsx-format.ts";
import { excelFieldLabelCs, excelRowMeaningCs, splitExcelTitleCs } from "./xlsx-labels.ts";
import { excelDisplayValueCs, excelValueVocabulary } from "./xlsx-values.ts";

/** Rows above the data: title, source line, machine names, Czech header (the autofilter row). */
export const EXCEL_DATA_HEADER_ROWS = 4;

const MUTED = "#6B7280";

// Wide enough for the header to wrap into two lines and for the machine name to stay readable.
function columnWidth(field: FieldSpec, label: string): number {
  const longestWord = Math.max(...label.split(/\s+/).map((w) => w.length));
  const floor = field.type === "string" ? 22 : 12;
  const width = Math.max(
    Math.ceil(label.length / 2) + 3,
    longestWord + 2,
    Math.ceil(field.name.length * 0.8) + 1,
    floor
  );
  return Math.min(width, 44);
}

function dataCell(spec: DatasetSpec, field: FieldSpec, value: unknown): Row[number] {
  if (value === null || value === undefined) return { value: "" };
  if (field.type === "boolean") return { type: Boolean, value: Boolean(value) };
  if (field.type === "integer" || field.type === "number") {
    const format = excelNumberFormatForField(field);
    return format
      ? { type: Number, value: Number(value), format }
      : { type: Number, value: Number(value) };
  }
  const vocabulary = excelValueVocabulary(spec, field.name);
  return { type: String, value: excelDisplayValueCs(vocabulary, String(value)) };
}

/** Builds the worksheet for one dataset; string codes stay text so leading zeros survive. */
export function buildExcelSheet(spec: DatasetSpec, rows: Record<string, unknown>[]): RowSheet {
  const section = getExcelSectionForSpec(spec);
  const { source, title } = splitExcelTitleCs(spec.titleCs);
  const labels = spec.fields.map((f) => excelFieldLabelCs(spec.name, f.name));
  const span = Math.max(spec.fields.length, 2);

  const titleRow: Row = [
    { value: title, fontWeight: "bold", fontSize: 14, columnSpan: span, height: 24 },
    ...Array.from({ length: span - 1 }, () => null),
  ];
  const sourceRow: Row = [
    {
      type: "Formula",
      value: `HYPERLINK("#'${escapeExcelSheetRef(EXCEL_COVER_SHEET_NAME)}'!A1", "← Obsah")`,
      textColor: section.accentColor,
    },
    { value: `Zdroj: ${source} · ${excelRowMeaningCs(spec)}`, textColor: MUTED },
    ...Array.from({ length: spec.fields.length - 2 }, () => null),
  ];
  const machineRow: Row = spec.fields.map((f) => ({
    value: f.name,
    fontSize: 9,
    textColor: MUTED,
  }));
  const headerRow: Row = labels.map((label) => ({
    value: label,
    fontWeight: "bold",
    backgroundColor: section.headerBg,
    wrap: true,
    alignVertical: "top",
  }));
  const dataRows: Row[] = rows.map((r) => spec.fields.map((f) => dataCell(spec, f, r[f.name])));

  return {
    sheet: spec.excelSheetName,
    stickyRowsCount: EXCEL_DATA_HEADER_ROWS,
    columns: spec.fields.map((f, i) => ({ width: columnWidth(f, labels[i]!) })),
    data: [titleRow, sourceRow, machineRow, headerRow, ...dataRows],
  };
}
