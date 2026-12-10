// Lightweight RFC-4180 CSV line parser and serializer for streaming large UZIS open-data files
// without loading multi-hundred-megabyte tables into memory.

export function splitCsvLine(line: string, delimiter = ","): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cur += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      out.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  if (inQuotes) {
    throw new Error(`Neuzavřené uvozovky v řádku CSV: ${line.slice(0, 120)}`);
  }
  out.push(cur);
  return out;
}

export function detectDelimiter(headerLine: string): "," | ";" {
  const commas = (headerLine.match(/,/g) ?? []).length;
  const semis = (headerLine.match(/;/g) ?? []).length;
  return semis > commas ? ";" : ",";
}

export function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

// Neutralizes spreadsheet formula injection on untrusted string cells (=, @, tab, CR/LF,
// whitespace-padded formulas, or non-numeric leading +/-) while preserving signed numeric literals (-12.5).
const FORMULA_PREFIX_RE = /^[\t\r\n]|^\s*[=@]|^\s*[+-](?!\d+$|\d+\.\d+$)/;

// A lone "-" or "+" is a plain placeholder, not a formula.
const LONE_SIGN_RE = /^\s*[+-]\s*$/;

export function csvEscape(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return "";
  // #233: NaN/Infinity would be written as the text "NaN" into a numeric column.
  if (typeof value === "number" && !Number.isFinite(value)) {
    throw new Error(`csvEscape: nekonečné nebo neplatné číslo (${value})`);
  }
  let str = String(value);
  if (typeof value === "string" && FORMULA_PREFIX_RE.test(str) && !LONE_SIGN_RE.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function toCsv<T extends Record<string, string | number | boolean | null | undefined>>(
  columns: readonly (keyof T & string)[],
  rows: readonly T[]
): string {
  const header = columns.map(csvEscape).join(",");
  const body = rows.map((row) => columns.map((col) => csvEscape(row[col])).join(","));
  return `${[header, ...body].join("\n")}\n`;
}

/** Reads a required numeric cell; an empty or non-numeric cell stops the build and names the source. */
export function requiredNumber(raw: string | undefined, column: string, source: string): number {
  const s = (raw ?? "").trim();
  if (s === "") throw new Error(`${source}: prázdná číselná hodnota ve sloupci "${column}"`);
  const n = Number(s);
  if (!Number.isFinite(n))
    throw new Error(`${source}: neplatné číslo "${s}" ve sloupci "${column}"`);
  return n;
}
