// Pure OOXML formatting and AutoFilter post-processing helpers for deterministic `.xlsx` exports.
// Keeps `src/xlsx-export.ts` focused on workbook structure while ensuring every data sheet opens
// with readable number formats and ready-to-use Excel/LibreOffice/Sheets AutoFilters.
import { crc32, deflateRawSync, inflateRawSync } from "node:zlib";
import type { Row, Sheet } from "write-excel-file/node";
import type { FieldSpec } from "./standards.ts";

// Our sheets are always built from rows. write-excel-file 4.1.17 also lets `Sheet` be made from
// objects, which have no `data`, so the row variant is picked once here.
export type RowSheet = Extract<Sheet<never>, { data: Row[] }>;

const PLAIN_INTEGER_FIELDS = new Set([
  "year",
  "onset_year",
  "cohort_start_year",
  "start_year",
  "end_year",
  "entry_year",
  "month",
  "quarter",
  "age",
  "edition",
  "vzp_edition",
  "pack_size",
]);

/** Returns an Excel OOXML display format string for a numeric dataset field. */
export function excelNumberFormatForField(field: FieldSpec): string | undefined {
  if (field.type !== "integer" && field.type !== "number") return undefined;
  const name = field.name.toLowerCase();
  if (field.type === "integer") {
    // Explicit list: a suffix rule also caught counts such as deaths_in_year.
    if (PLAIN_INTEGER_FIELDS.has(name)) {
      return "0";
    }
    return "#,##0";
  }
  if (name === "lat" || name === "lon" || name === "latitude" || name === "longitude") {
    return "0.0000";
  }
  if (
    name.includes("czk") ||
    name.includes("price") ||
    name.includes("reimbursement") ||
    name.includes("copay") ||
    name.includes("spend") ||
    name.includes("amount")
  ) {
    return "#,##0.00";
  }
  return "#,##0.0#";
}

/** Converts a 1-based Excel column index (1 -> A, 27 -> AA) into its A1 column letter(s). */
export function excelColumnLetter(colIndex: number): string {
  if (!Number.isInteger(colIndex) || colIndex < 1) {
    throw new Error(`Invalid Excel column index: ${colIndex}`);
  }
  let n = colIndex;
  let letters = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
}

export type WorksheetAutoFilterSpec = {
  /** 1-based worksheet XML index (`xl/worksheets/sheet<N>.xml`). */
  sheetIndex: number;
  /** 1-based header row where the AutoFilter dropdowns sit. */
  headerRow: number;
  /** 1-based final row covered by the AutoFilter range. */
  lastRow: number;
  /** Total number of columns (>= 1). */
  columnCount: number;
};

type ZipRawEntry = {
  nameBuf: Buffer;
  name: string;
  flags: number;
  method: number;
  dosTime: number;
  dosDate: number;
  extraBuf: Buffer;
  commentBuf: Buffer;
  externalAttr: number;
  uncompressed: Buffer;
};

function readZipEntries(buf: Buffer): ZipRawEntry[] {
  let eocdOffset = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50 && buf.readUInt16LE(i + 20) === buf.length - i - 22) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) throw new Error("Neplatný ZIP/XLSX soubor: chybí End of Central Directory.");

  const cdCount = buf.readUInt16LE(eocdOffset + 10);
  let cdOffset = buf.readUInt32LE(eocdOffset + 16);
  const entries: ZipRawEntry[] = [];

  for (let i = 0; i < cdCount; i++) {
    if (buf.readUInt32LE(cdOffset) !== 0x02014b50) {
      throw new Error("Neplatný ZIP/XLSX soubor: poškozený Central Directory záznam.");
    }
    const flags = buf.readUInt16LE(cdOffset + 8);
    const method = buf.readUInt16LE(cdOffset + 10);
    const dosTime = buf.readUInt16LE(cdOffset + 12);
    const dosDate = buf.readUInt16LE(cdOffset + 14);
    const compSize = buf.readUInt32LE(cdOffset + 20);
    const nameLen = buf.readUInt16LE(cdOffset + 28);
    const extraLen = buf.readUInt16LE(cdOffset + 30);
    const commentLen = buf.readUInt16LE(cdOffset + 32);
    const externalAttr = buf.readUInt32LE(cdOffset + 38);
    const lfhOffset = buf.readUInt32LE(cdOffset + 42);

    const nameBuf = buf.subarray(cdOffset + 46, cdOffset + 46 + nameLen);
    const extraBuf = buf.subarray(cdOffset + 46 + nameLen, cdOffset + 46 + nameLen + extraLen);
    const commentBuf = buf.subarray(
      cdOffset + 46 + nameLen + extraLen,
      cdOffset + 46 + nameLen + extraLen + commentLen
    );

    const lfhNameLen = buf.readUInt16LE(lfhOffset + 26);
    const lfhExtraLen = buf.readUInt16LE(lfhOffset + 28);
    const dataStart = lfhOffset + 30 + lfhNameLen + lfhExtraLen;
    const rawData = buf.subarray(dataStart, dataStart + compSize);
    const uncompressed =
      method === 0 ? Buffer.from(rawData) : method === 8 ? inflateRawSync(rawData) : rawData;

    entries.push({
      nameBuf,
      name: nameBuf.toString("utf8"),
      flags,
      method,
      dosTime,
      dosDate,
      extraBuf,
      commentBuf,
      externalAttr,
      uncompressed,
    });
    cdOffset += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

function writeZipEntries(entries: readonly ZipRawEntry[]): Buffer {
  const localParts: Buffer[] = [];
  const cdParts: Buffer[] = [];
  let offset = 0;

  for (const e of entries) {
    const comp = e.method === 0 ? e.uncompressed : deflateRawSync(e.uncompressed);
    const crc = crc32(e.uncompressed) >>> 0;
    const method = e.method === 0 ? 0 : 8;
    // Clear data-descriptor flag (bit 3) since exact CRC and sizes are written in local header.
    const flags = e.flags & ~0x0008;

    const lfh = Buffer.alloc(30);
    lfh.writeUInt32LE(0x04034b50, 0);
    lfh.writeUInt16LE(20, 4);
    lfh.writeUInt16LE(flags, 6);
    lfh.writeUInt16LE(method, 8);
    lfh.writeUInt16LE(e.dosTime, 10);
    lfh.writeUInt16LE(e.dosDate, 12);
    lfh.writeUInt32LE(crc, 14);
    lfh.writeUInt32LE(comp.length, 18);
    lfh.writeUInt32LE(e.uncompressed.length, 22);
    lfh.writeUInt16LE(e.nameBuf.length, 26);
    lfh.writeUInt16LE(0, 28);

    localParts.push(lfh, e.nameBuf, comp);

    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(flags, 8);
    cd.writeUInt16LE(method, 10);
    cd.writeUInt16LE(e.dosTime, 12);
    cd.writeUInt16LE(e.dosDate, 14);
    cd.writeUInt32LE(crc, 16);
    cd.writeUInt32LE(comp.length, 20);
    cd.writeUInt32LE(e.uncompressed.length, 24);
    cd.writeUInt16LE(e.nameBuf.length, 28);
    cd.writeUInt16LE(0, 30);
    cd.writeUInt16LE(e.commentBuf.length, 32);
    cd.writeUInt16LE(0, 34);
    cd.writeUInt16LE(0, 36);
    cd.writeUInt32LE(e.externalAttr, 38);
    cd.writeUInt32LE(offset, 42);

    cdParts.push(cd, e.nameBuf, e.commentBuf);
    offset += lfh.length + e.nameBuf.length + comp.length;
  }

  const cdBuf = Buffer.concat(cdParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, cdBuf, eocd]);
}

/**
 * Injects OOXML `<autoFilter ref="..."/>` right after `</sheetData>` on selected worksheets so
 * Excel, LibreOffice Calc, and Google Sheets open every data table with active filter dropdowns.
 */
export function injectXlsxAutoFilters(
  xlsxBuf: Buffer,
  specs: readonly WorksheetAutoFilterSpec[]
): Buffer {
  if (specs.length === 0) return xlsxBuf;
  const byPath = new Map<string, string>();
  for (const s of specs) {
    if (s.columnCount < 1 || s.lastRow < s.headerRow) continue;
    const endCol = excelColumnLetter(s.columnCount);
    byPath.set(`xl/worksheets/sheet${s.sheetIndex}.xml`, `A${s.headerRow}:${endCol}${s.lastRow}`);
  }
  const entries = readZipEntries(xlsxBuf);
  for (const entry of entries) {
    const ref = byPath.get(entry.name);
    if (!ref) continue;
    const xml = entry.uncompressed.toString("utf8");
    if (xml.includes("<autoFilter") || !xml.includes("</sheetData>")) continue;
    entry.uncompressed = Buffer.from(
      xml.replace("</sheetData>", `</sheetData><autoFilter ref="${ref}"/>`),
      "utf8"
    );
  }
  return writeZipEntries(entries);
}

// write-excel-file stores formulas without a result. Excel recalculates on open, but Numbers and
// LibreOffice (default settings) show the stored result, so every link cell looked empty there.
// Internal links as real sheet hyperlinks on a plain text cell: Numbers recalculates
// HYPERLINK("#List!A1") formulas and shows them blank, a <hyperlink location> works everywhere.
const INTERNAL_LINK_CELL =
  /<c r="([A-Z]+\d+)"((?:(?!t=)[^>])*)><f>HYPERLINK\("#([^"]*)",\s*"((?:[^"]|"")*)"\)<\/f><\/c>/g;
// Elements the OOXML schema places after <hyperlinks>; the list goes before the first one found.
const AFTER_HYPERLINKS =
  /<(?:printOptions|pageMargins|pageSetup|headerFooter|drawing|legacyDrawing|tableParts|extLst)\b|<\/worksheet>/;

/** Rewrites every `HYPERLINK("#Sheet!A1", text)` formula cell into a text cell with a sheet hyperlink. */
export function convertXlsxInternalLinks(xlsxBuf: Buffer): Buffer {
  const entries = readZipEntries(xlsxBuf);
  for (const entry of entries) {
    if (!/^xl\/worksheets\/sheet\d+\.xml$/.test(entry.name)) continue;
    const xml = entry.uncompressed.toString("utf8");
    if (!xml.includes('<f>HYPERLINK("#')) continue;
    const links: string[] = [];
    const body = xml.replace(
      INTERNAL_LINK_CELL,
      (_, ref: string, attrs: string, target: string, text: string) => {
        const display = text.replaceAll('""', "&quot;");
        links.push(
          `<hyperlink ref="${ref}" location="${target.replaceAll('"', "&quot;")}" display="${display}"/>`
        );
        return `<c r="${ref}"${attrs} t="inlineStr"><is><t>${text.replaceAll('""', '"')}</t></is></c>`;
      }
    );
    if (links.length === 0) continue;
    const at = body.search(AFTER_HYPERLINKS);
    entry.uncompressed = Buffer.from(
      `${body.slice(0, at)}<hyperlinks>${links.join("")}</hyperlinks>${body.slice(at)}`,
      "utf8"
    );
  }
  return writeZipEntries(entries);
}

/**
 * Marks landscape sheets to print one page wide: a printed summary that spills a column onto a
 * second sheet of paper is useless at a doctor's desk. Height stays free (fitToHeight="0").
 */
export function injectXlsxFitToWidth(xlsxBuf: Buffer, sheetIndices: readonly number[]): Buffer {
  if (sheetIndices.length === 0) return xlsxBuf;
  const paths = new Set(sheetIndices.map((i) => `xl/worksheets/sheet${i}.xml`));
  const entries = readZipEntries(xlsxBuf);
  for (const entry of entries) {
    if (!paths.has(entry.name)) continue;
    const xml = entry.uncompressed.toString("utf8");
    if (xml.includes("<sheetPr") || !xml.includes("<pageSetup ")) continue;
    entry.uncompressed = Buffer.from(
      xml
        .replace(/(<worksheet\b[^>]*>)/, `$1<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>`)
        .replace("<pageSetup ", `<pageSetup fitToWidth="1" fitToHeight="0" `),
      "utf8"
    );
  }
  return writeZipEntries(entries);
}
