// "Co hradí pojišťovna": the printable one-page summary of VZP group 05 diabetes devices. The rows
// come from docs/coverage-logic.mjs, the same code the devices web page runs, so the printout and
// the phone view always agree. The disclaimer sits on the sheet itself: a printout travels alone.
import type { Row } from "write-excel-file/node";
import type { RowSheet } from "./xlsx-format.ts";
import {
  COVERAGE_CATEGORY_LABELS,
  COVERAGE_FIELD_LABELS,
  COVERAGE_EXCLUDED_CATEGORIES,
  type CoverageDeviceRow,
  type CoverageField,
  coverageAsOf,
  coverageDisclaimer,
  coverageSummary,
  formatCoverageDate,
} from "../docs/coverage-logic.mjs";
import { cgmCopaySentence, summarizeCgmAnnualCopay } from "../docs/cgm-copay-summary.mjs";
import type { VzpDeviceRow } from "../docs/explorer-logic.mjs";
import { DATA_PORTAL_URL } from "./portal-constants.ts";
import { DATASET_SCHEMAS } from "./standards.ts";
import {
  EXCEL_COVER_SHEET_NAME,
  EXCEL_COVERAGE_SHEET_NAME,
  escapeExcelSheetRef,
} from "./xlsx-export.ts";

const DEVICES_SHEET_NAME =
  DATASET_SCHEMAS.find((s) => s.name === "vzp-diabetes-devices")?.excelSheetName ?? "";
const MUTED = "#6B7280";
const LINK = "#0F766E";
const CALCULATOR_URL = `${DATA_PORTAL_URL}/docs/pomucky.html#cgm-kalkulacka`;

/** Column headers, copay first: that is what people ask about. */
// Header and cells come from one field list, so a column can never shift against its title.
const FIELDS = Object.keys(COVERAGE_FIELD_LABELS.cs) as CoverageField[];
export const COVERAGE_HEADER_CS: readonly string[] = FIELDS.map((k) => COVERAGE_FIELD_LABELS.cs[k]);
const COLUMNS = COVERAGE_HEADER_CS.length;

const span = (cell: Record<string, unknown>): Row => [
  { wrap: true, columnSpan: COLUMNS, ...cell } as Row[number],
  ...Array.from({ length: COLUMNS - 1 }, () => null),
];

/** Builds the sheet from the vzp-diabetes-devices rows; the date is the newest price-list entry. */
export function buildExcelCoverageSheet(input: readonly Record<string, unknown>[]): RowSheet {
  const rows = input as unknown as CoverageDeviceRow[];
  const asOfIso = coverageAsOf(rows);
  if (!asOfIso) throw new Error("[xlsx] Číselník pomůcek nemá žádné datum účinnosti.");
  const items = coverageSummary(rows, { lang: "cs", seeAlso: `list ${DEVICES_SHEET_NAME}` });
  // Name only what this catalog really leaves out, so the footnote never lists absent categories.
  const present = new Set(rows.map((r) => r.category));
  const excluded = COVERAGE_EXCLUDED_CATEGORIES.filter((c) => present.has(c))
    .map((c) => COVERAGE_CATEGORY_LABELS.cs[c])
    .join(", ");
  const ref = (name: string) => `#'${escapeExcelSheetRef(name)}'!A1`;
  // The same computed answer as on the web page, first, because it is what a parent opens this for.
  const answer = cgmCopaySentence(
    summarizeCgmAnnualCopay(input as unknown as readonly VzpDeviceRow[]),
    "cs"
  );
  const data: Row[] = [
    span({
      value: "Co hradí pojišťovna: pomůcky pro diabetes (VZP, skupina 05)",
      fontWeight: "bold",
      fontSize: 14,
      height: 24,
    }),
    ...(answer ? [span({ value: answer, fontWeight: "bold", height: 36 })] : []),
    span({
      value: coverageDisclaimer(asOfIso, "cs"),
      fontWeight: "bold",
      backgroundColor: "#FEF3C7",
      textColor: "#92400E",
      height: 36,
    }),
    span({
      value: `Podle číselníku VZP k ${formatCoverageDate(asOfIso, "cs")}. Ceny v Kč včetně DPH za balení nebo kus.`,
      textColor: MUTED,
    }),
    [
      {
        type: "Formula",
        value: `HYPERLINK("${ref(EXCEL_COVER_SHEET_NAME)}", "← Obsah")`,
        textColor: LINK,
      },
      {
        type: "Formula",
        value: `HYPERLINK("${ref(DEVICES_SHEET_NAME)}", "Všechny výrobky a ceny: list ${DEVICES_SHEET_NAME}")`,
        textColor: LINK,
        columnSpan: 3,
      },
      null,
      null,
      {
        type: "Formula",
        value: `HYPERLINK("${CALCULATOR_URL}", "Doplatek pro konkrétní senzor: kalkulačka na webu")`,
        textColor: LINK,
        columnSpan: COLUMNS - 4,
      },
      ...Array.from({ length: COLUMNS - 5 }, () => null),
    ],
    COVERAGE_HEADER_CS.map((value) => ({
      value,
      fontWeight: "bold",
      backgroundColor: "#F3F4F6",
      wrap: true,
      alignVertical: "top",
    })) as Row,
    ...items.map((item, i) => {
      const cells = FIELDS.map((key) => item[key]);
      return cells.map((value, c) => ({
        value,
        wrap: true,
        alignVertical: "top",
        ...(c === 0 ? { fontWeight: "bold" } : {}),
        ...(i % 2 === 1 ? { backgroundColor: "#F9FAFB" } : {}),
      })) as Row;
    }),
    span({ value: "" }),
    span({
      value:
        `Nezahrnuto: ${excluded}. Signální kódy se promítají do sloupce Schválení. ` +
        "„Výrobků bez doplatku“ počítá položky číselníku, ne skutečné výdeje.",
      textColor: MUTED,
    }),
  ];
  return {
    sheet: EXCEL_COVERAGE_SHEET_NAME,
    orientation: "landscape",
    showGridLines: false,
    columns: [32, 12, 22, 22, 30, 36, 22, 36].map((width) => ({ width })),
    data,
  };
}
