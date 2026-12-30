// The printable "Co hradí pojišťovna" sheet: the disclaimer travels with the printout, links point
// at real sheets, and the cells say the same as the shared summary logic.
import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";
import readXlsxFile from "read-excel-file/node";
import { cgmCopaySentence, summarizeCgmAnnualCopay } from "../../docs/cgm-copay-summary.mjs";
import { coverageDisclaimer, coverageSummary } from "../../docs/coverage-logic.mjs";
import { DATASET_SCHEMAS } from "../../src/standards.ts";
import { buildExcelCoverageSheet, COVERAGE_HEADER_CS } from "../../src/xlsx-coverage-sheet.ts";
import { EXCEL_COVER_SHEET_NAME, EXCEL_COVERAGE_SHEET_NAME } from "../../src/xlsx-export.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const cellText = (c: unknown) =>
  c && typeof c === "object" && "value" in c ? String((c as { value: unknown }).value) : "";

async function publishedDevices(): Promise<Record<string, unknown>[]> {
  const file = path.join(ROOT, "data", "processed", "vzp-diabetes-devices.json");
  return (JSON.parse(await readFile(file, "utf8")) as { rows: Record<string, unknown>[] }).rows;
}

const rows = [
  {
    category: "glucometer",
    prescription_limit: "DIA",
    max_copay_czk: 0,
    reimbursement_czk: 500,
    effective_date: "2026-11-01",
  },
  {
    category: "glucometer",
    prescription_limit: "DIA",
    max_copay_czk: 12.5,
    reimbursement_czk: 600,
    effective_date: "2026-12-01",
  },
];

test("built sheet: disclaimer on top, working links, one data row per summary item", () => {
  const sheet = buildExcelCoverageSheet(rows);
  assert.equal(sheet.sheet, EXCEL_COVERAGE_SHEET_NAME);
  assert.equal(sheet.orientation, "landscape");
  assert.equal(sheet.showGridLines, false);
  assert.equal(sheet.columns?.length, COVERAGE_HEADER_CS.length);
  assert.equal(cellText(sheet.data[1]![0]), coverageDisclaimer("2026-12-01", "cs"));

  const devicesSheet = DATASET_SCHEMAS.find(
    (s) => s.name === "vzp-diabetes-devices"
  )!.excelSheetName;
  const links = sheet.data[3]!.map(cellText).join(" ");
  assert.ok(links.includes(`#'${EXCEL_COVER_SHEET_NAME}'!A1`), "link back to the cover");
  assert.ok(links.includes(`#'${devicesSheet}'!A1`), "link to the full catalog sheet");

  assert.deepEqual(sheet.data[4]!.map(cellText), [...COVERAGE_HEADER_CS]);
  const [item] = coverageSummary(rows, { lang: "cs", seeAlso: `list ${devicesSheet}` });
  assert.deepEqual(sheet.data[5]!.map(cellText), [
    item!.label,
    "1 z 2",
    item!.copay,
    item!.reimbursement,
    "diabetolog",
    "v číselníku neuvedeno",
    "v číselníku neuvedeno",
    "",
  ]);
  for (const r of sheet.data) for (const c of r) assert.doesNotMatch(cellText(c), /—/);
});

test("with CGM sensors in the catalog the copay answer leads and the calculator is linked", async () => {
  const real = await publishedDevices();
  const sheet = buildExcelCoverageSheet(real);
  const answer = cgmCopaySentence(summarizeCgmAnnualCopay(real as never), "cs");
  assert.ok(answer, "the published catalog lists covered CGM sensors");
  assert.equal(cellText(sheet.data[1]![0]), answer);
  assert.match(cellText(sheet.data[2]![0]), /^Neoficiální orientační přehled bez záruky\./);
  const links = sheet.data[4]!;
  assert.equal(links.length, COVERAGE_HEADER_CS.length, "link row keeps the column count");
  assert.ok(
    links
      .map(cellText)
      .join(" ")
      .includes("https://data.sjednickou.cz/docs/pomucky.html#cgm-kalkulacka"),
    "link to the web calculator"
  );
});

test("a catalog without any effective date cannot produce an undated printout", () => {
  assert.throws(() => buildExcelCoverageSheet([{ category: "glucometer" }]), /datum účinnosti/);
});

test("both published workbooks put the summary right after the cover, with the disclaimer", async () => {
  const answer = cgmCopaySentence(
    summarizeCgmAnnualCopay((await publishedDevices()) as never),
    "cs"
  );
  for (const rel of ["data/excel/t1d-cz-prehled.xlsx", "data/excel/t1d-cz-data.xlsx"]) {
    const wb = await readXlsxFile(path.join(ROOT, rel));
    assert.deepEqual(
      wb.slice(0, 2).map((s) => s.sheet),
      [EXCEL_COVER_SHEET_NAME, EXCEL_COVERAGE_SHEET_NAME],
      rel
    );
    const text = wb[1]!.data.flat().map(String).join("\n");
    assert.match(text, /Neoficiální orientační přehled bez záruky/, `${rel}: disclaimer missing`);
    assert.match(text, /Vše ověřte u své pojišťovny nebo diabetologa\./);
    // The exact sentence the site shows: a changed calculation must also reach the download.
    assert.ok(text.includes(answer!), `${rel}: old copay answer, run scripts/export-standards.ts`);
  }
});
