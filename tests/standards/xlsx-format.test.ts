import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { inflateRawSync } from "node:zlib";
import {
  convertXlsxInternalLinks,
  excelColumnLetter,
  excelNumberFormatForField,
  injectXlsxAutoFilters,
  injectXlsxFitToWidth,
} from "../../src/xlsx-format.ts";
import {
  EXCEL_COVERAGE_SHEET_NAME,
  EXCEL_GLOSSARY_SHEET_NAME,
  EXCEL_SUPPORT_SHEET_NAMES,
} from "../../src/xlsx-export.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
// Worksheet part paths follow workbook order, which EXCEL_SUPPORT_SHEET_NAMES defines.
const sheetXmlPath = (index1: number) => `xl/worksheets/sheet${index1}.xml`;
const supportSheetPath = (name: (typeof EXCEL_SUPPORT_SHEET_NAMES)[number]) =>
  sheetXmlPath(EXCEL_SUPPORT_SHEET_NAMES.indexOf(name) + 1);
const FIRST_DATA_SHEET = EXCEL_SUPPORT_SHEET_NAMES.length + 1;

function extractZipEntryXml(buf: Buffer, entryName: string): string {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50 && buf.readUInt16LE(i + 20) === buf.length - i - 22) {
      eocd = i;
      break;
    }
  }
  assert.ok(eocd >= 0, "Missing ZIP EOCD");
  const count = buf.readUInt16LE(eocd + 10);
  let pos = buf.readUInt32LE(eocd + 16);
  for (let i = 0; i < count; i++) {
    const method = buf.readUInt16LE(pos + 10);
    const compSize = buf.readUInt32LE(pos + 20);
    const nameLen = buf.readUInt16LE(pos + 28);
    const extraLen = buf.readUInt16LE(pos + 30);
    const commentLen = buf.readUInt16LE(pos + 32);
    const lfhOffset = buf.readUInt32LE(pos + 42);
    const name = buf.subarray(pos + 46, pos + 46 + nameLen).toString("utf8");
    if (name === entryName) {
      const lfhNameLen = buf.readUInt16LE(lfhOffset + 26);
      const lfhExtraLen = buf.readUInt16LE(lfhOffset + 28);
      const start = lfhOffset + 30 + lfhNameLen + lfhExtraLen;
      const raw = buf.subarray(start, start + compSize);
      return (method === 8 ? inflateRawSync(raw) : raw).toString("utf8");
    }
    pos += 46 + nameLen + extraLen + commentLen;
  }
  throw new Error(`Entry not found: ${entryName}`);
}

test("excelNumberFormatForField picks clean formats by field type and semantic name", () => {
  const f = (name: string, type: "string" | "integer" | "number" | "boolean") => ({
    name,
    type,
    descriptionCs: "x",
    descriptionEn: "x",
  });
  assert.equal(excelNumberFormatForField(f("region_name", "string")), undefined);
  assert.equal(excelNumberFormatForField(f("is_active", "boolean")), undefined);
  assert.equal(excelNumberFormatForField(f("year", "integer")), "0");
  assert.equal(excelNumberFormatForField(f("onset_year", "integer")), "0");
  assert.equal(excelNumberFormatForField(f("vzp_edition", "integer")), "0");
  assert.equal(excelNumberFormatForField(f("patients", "integer")), "#,##0");
  assert.equal(excelNumberFormatForField(f("reimbursement_czk", "number")), "#,##0.00");
  assert.equal(excelNumberFormatForField(f("max_price_czk", "number")), "#,##0.00");
  assert.equal(excelNumberFormatForField(f("lat", "number")), "0.0000");
  assert.equal(excelNumberFormatForField(f("with_cgm_pct", "number")), "#,##0.0#");
});

test("excelColumnLetter maps 1-based column indices to A1 letters and rejects invalid input", () => {
  assert.equal(excelColumnLetter(1), "A");
  assert.equal(excelColumnLetter(26), "Z");
  assert.equal(excelColumnLetter(27), "AA");
  assert.equal(excelColumnLetter(52), "AZ");
  assert.throws(() => excelColumnLetter(0), /Invalid Excel column index/);
  assert.throws(() => excelColumnLetter(-3), /Invalid Excel column index/);
});

test("injectXlsxAutoFilters guards invalid ZIPs and no-op calls cleanly", () => {
  const empty = Buffer.from("not-a-zip");
  assert.equal(injectXlsxAutoFilters(empty, []), empty);
  assert.throws(
    () =>
      injectXlsxAutoFilters(empty, [{ sheetIndex: 1, headerRow: 1, lastRow: 5, columnCount: 3 }]),
    /End of Central Directory/
  );
});

test("injectXlsxFitToWidth returns the buffer untouched when no sheet is landscape", () => {
  const empty = Buffer.from("not-a-zip");
  assert.equal(injectXlsxFitToWidth(empty, []), empty);
});

test("published Excel workbooks carry number formats and AutoFilter ranges on glossary and data sheets", async () => {
  for (const rel of ["data/excel/t1d-cz-prehled.xlsx", "data/excel/t1d-cz-data.xlsx"]) {
    const buf = await readFile(path.join(ROOT, rel));
    const stylesXml = extractZipEntryXml(buf, "xl/styles.xml");
    assert.match(stylesXml, /#,##0/, `${rel}: missing thousands separator format`);
    // write-excel-file 4.1.8 (#136) refers to Excel's built-in formats by id (4 = #,##0.00).
    assert.match(stylesXml, /#,##0\.00|<xf numFmtId="4"/, `${rel}: missing CZK decimal format`);

    const coverXml = extractZipEntryXml(buf, "xl/worksheets/sheet1.xml");
    assert.doesNotMatch(coverXml, /<autoFilter/, `${rel}: cover sheet should not carry AutoFilter`);

    const coverageXml = extractZipEntryXml(buf, supportSheetPath(EXCEL_COVERAGE_SHEET_NAME));
    assert.doesNotMatch(
      coverageXml,
      /<autoFilter/,
      `${rel}: coverage summary is not a filter table`
    );
    assert.match(coverageXml, /<sheetPr><pageSetUpPr fitToPage="1"\/><\/sheetPr>/);
    assert.match(
      coverageXml,
      /<pageSetup fitToWidth="1" fitToHeight="0" [^>]*orientation="landscape"/
    );

    const glossaryXml = extractZipEntryXml(buf, supportSheetPath(EXCEL_GLOSSARY_SHEET_NAME));
    assert.match(
      glossaryXml,
      /<\/sheetData><autoFilter ref="A4:G\d+"\/>/,
      `${rel}: glossary sheet missing AutoFilter at row 4`
    );

    const dataSheetXml = extractZipEntryXml(buf, sheetXmlPath(FIRST_DATA_SHEET));
    assert.match(
      dataSheetXml,
      /<\/sheetData><autoFilter ref="A4:[A-Z]+\d+"\/>/,
      `${rel}: first data sheet missing AutoFilter on the Czech header row 4`
    );

    // Calling injectXlsxAutoFilters a second time is idempotent (skips sheets already carrying autoFilter).
    const secondPass = injectXlsxAutoFilters(buf, [
      { sheetIndex: FIRST_DATA_SHEET, headerRow: 1, lastRow: 10, columnCount: 5 },
      { sheetIndex: 99, headerRow: 5, lastRow: 2, columnCount: 0 },
    ]);
    const dataAfter = extractZipEntryXml(secondPass, sheetXmlPath(FIRST_DATA_SHEET));
    assert.equal(dataAfter.match(/<autoFilter/g)?.length, 1);

    // Fit-to-width is idempotent too, and leaves portrait data sheets alone.
    const coverageIndex = EXCEL_SUPPORT_SHEET_NAMES.indexOf(EXCEL_COVERAGE_SHEET_NAME) + 1;
    const refit = injectXlsxFitToWidth(buf, [coverageIndex]);
    const coverageAgain = extractZipEntryXml(refit, sheetXmlPath(coverageIndex));
    assert.equal(coverageAgain.match(/<sheetPr>/g)?.length, 1);
    assert.equal(coverageAgain.match(/fitToWidth=/g)?.length, 1);
    assert.doesNotMatch(dataSheetXml, /fitToPage/, `${rel}: data sheets keep normal print scaling`);
  }
});

test("internal links are sheet hyperlinks on text cells, so no viewer shows them blank", async () => {
  const buf = await readFile(path.join(ROOT, "data/excel/t1d-cz-prehled.xlsx"));
  const coverXml = extractZipEntryXml(buf, "xl/worksheets/sheet1.xml");
  const dataXml = extractZipEntryXml(buf, sheetXmlPath(FIRST_DATA_SHEET));
  assert.match(dataXml, /<c r="A2"[^>]*t="inlineStr"><is><t>← Obsah<\/t><\/is><\/c>/);
  assert.match(
    dataXml,
    /<hyperlinks><hyperlink ref="A2" location="'Obsah a metodika'!A1" display="← Obsah"\/><\/hyperlinks><\/worksheet>$/
  );
  assert.match(coverXml, /<hyperlink ref="B\d+" location="'1\.1 [^"]+'!A1" display="Otevřít"\/>/);
  for (const xml of [coverXml, dataXml]) assert.doesNotMatch(xml, /<f>HYPERLINK/);
  // A second pass changes nothing: no formula links are left to rewrite.
  const again = convertXlsxInternalLinks(buf);
  assert.equal(extractZipEntryXml(again, sheetXmlPath(FIRST_DATA_SHEET)), dataXml);
});
