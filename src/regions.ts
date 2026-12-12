// Shared Czech geographic codes (NUTS-3), NZIS age-code parser, ATC list classifier,
// CSV row cell readers, and small-cell statistical disclosure control (SDC) helpers.

// ÚZIS ships CZ099 / CZ0999 with no label, and our readers use them for an empty residence too, so
// the label says only "not stated"; nothing in the sources says such a patient lives abroad (F-05).
export const RESIDENCE_NOT_STATED = "Neuvedeno";

export const CZ_REGIONS: Record<string, string> = {
  CZ010: "Hlavní město Praha",
  CZ020: "Středočeský kraj",
  CZ031: "Jihočeský kraj",
  CZ032: "Plzeňský kraj",
  CZ041: "Karlovarský kraj",
  CZ042: "Ústecký kraj",
  CZ051: "Liberecký kraj",
  CZ052: "Královéhradecký kraj",
  CZ053: "Pardubický kraj",
  CZ063: "Kraj Vysočina",
  CZ064: "Jihomoravský kraj",
  CZ071: "Olomoucký kraj",
  CZ072: "Zlínský kraj",
  CZ080: "Moravskoslezský kraj",
  CZ099: RESIDENCE_NOT_STATED,
};

export type SuppressionFlag = "none" | "partial" | "primary" | "secondary";

export const SMALL_CELL_THRESHOLD = 5;

export const isSmallCell = (n: number): boolean => n > 0 && n < SMALL_CELL_THRESHOLD;

// For counts that have no suppression path because they are far above 5 today: if one ever
// falls to 1-4, the build stops and a person decides how to hide it, instead of publishing it (#232).
export function assertNoSmallCells<T extends object>(
  table: string,
  rows: readonly T[],
  columns: readonly (keyof T & string)[]
): void {
  for (const row of rows) {
    for (const column of columns) {
      const value = row[column];
      if (typeof value === "number" && isSmallCell(value)) {
        throw new Error(
          `${table}: ${column} = ${value} je malá buňka (1 až 4) bez cesty ke skrytí; doplňte skrývání (#232)`
        );
      }
    }
  }
}

// Integer-scaled rounding avoids binary float half-way drift (e.g. 713 / 4000 = 17.825 -> 17.83).
export const pct = (part: number, total: number): number =>
  total > 0 ? Math.round((part * 10000) / total) / 100 : 0;

export function regionName(code: string): string {
  const clean = code.trim().toUpperCase();
  return CZ_REGIONS[clean] ?? (clean || RESIDENCE_NOT_STATED);
}

// Parses official 8-digit NZIS age codes (`66<from3><to3>`), e.g. 66014014 -> {14, 14},
// 66015019 -> {15, 19}, 66085999 -> {85, 999}.
export function parseNzisAgeRange(code: number): { from: number; to: number } | null {
  const s = String(code);
  if (!/^66\d{6}$/.test(s)) return null;
  return { from: Number(s.slice(2, 5)), to: Number(s.slice(5, 8)) };
}

export function classifyAtcList(raw: string): { hasInsulin: boolean; hasOralNonInsulin: boolean } {
  if (!raw) return { hasInsulin: false, hasOralNonInsulin: false };
  let hasInsulin = false;
  let hasOralNonInsulin = false;
  for (const token of raw.split(",")) {
    const clean = token.trim().toUpperCase();
    if (!clean) continue;
    // Fixed-ratio basal insulin + GLP-1 RA combinations (A10AE54 Suliqua, A10AE56 Xultophy)
    // are T2D-indicated and must not enter insulin-only T1D cohorts.
    if (clean.startsWith("A10AE5")) {
      hasInsulin = true;
      hasOralNonInsulin = true;
    } else if (clean.startsWith("A10A")) hasInsulin = true;
    else if (clean.startsWith("A10B")) hasOralNonInsulin = true;
  }
  return { hasInsulin, hasOralNonInsulin };
}

// A missing column or an empty cell is 0. Anything else that is not a whole number stops the
// build: parseInt used to read "12abc" as 12 and "1,5" as 1 without a word (#233).
export function intAt(row: string[], idx: number | undefined): number {
  if (idx === undefined || idx < 0) return 0;
  const raw = (row[idx] ?? "").trim();
  if (raw === "") return 0;
  if (!/^[+-]?\d+$/.test(raw)) {
    throw new Error(`intAt: hodnota "${raw}" ve sloupci ${idx} není celé číslo`);
  }
  return Number(raw);
}

export function strAt(row: string[], idx: number | undefined): string {
  if (idx === undefined || idx < 0) return "";
  return (row[idx] ?? "").trim();
}
