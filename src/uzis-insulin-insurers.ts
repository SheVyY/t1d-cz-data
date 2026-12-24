// Insulin and glucagon packages and reimbursements by Czech health insurer (UZIS NRHZS NR-04-28).
// The source has no diagnosis, so every number covers all types of diabetes, not only type 1.
import path from "node:path";
import { classifyInsulinAtc, isT1dMedicineAtc, type InsulinGroup } from "./classify.ts";
import { assertMinimumRows, InsulinInsurerRowSchema } from "./contracts.ts";
import { parseFixedPoint, roundHalfUpDiv } from "./money.ts";
import { loadOptionalSource } from "./raw-files.ts";
import { pct } from "./regions.ts";
import { CZ_HEALTH_INSURERS } from "./uzis-insurers.ts";
import { streamCsvRows } from "./uzis-stream.ts";

const LABEL = "ÚZIS NR-04-28";

export type InsulinInsurerRow = {
  year: number;
  max_month: number;
  provisional: boolean;
  insurer_code: string;
  insurer_name: string;
  insulin_group: InsulinGroup;
  packages: number;
  reimbursement_czk: number;
  insurer_share_of_group_czk_pct: number;
};

export type InsulinInsurerResult = {
  rowsScanned: number;
  rowsMatched: number;
  maxMonthByYear: Record<number, number>;
  rows: InsulinInsurerRow[];
};

const EMPTY_NR0428_RESULT: InsulinInsurerResult = {
  rowsScanned: 0,
  rowsMatched: 0,
  maxMonthByYear: {},
  rows: [],
};

/**
 * Every month from January to the newest one must hold all 7 insurers. A file cut in the middle
 * would otherwise read as an insurer that suddenly pays less.
 */
export function assertInsurerMonthsComplete(
  seen: ReadonlySet<string>,
  maxMonthByYear: ReadonlyMap<number, number>
): void {
  for (const [year, maxMonth] of maxMonthByYear) {
    for (let month = 1; month <= maxMonth; month++) {
      for (const insurer of Object.keys(CZ_HEALTH_INSURERS)) {
        if (!seen.has(`${year}|${month}|${insurer}`)) {
          throw new Error(`${LABEL}: chybí pojišťovna ${insurer} v měsíci ${month}/${year}`);
        }
      }
    }
  }
}

/** Streams NR-04-28 and sums A10A insulins and H04AA01 glucagon by year, insurer and group. */
export async function aggregateUzisInsulinsByInsurer(
  filePath: string
): Promise<InsulinInsurerResult> {
  const maxMonthByYear = new Map<number, number>();
  const seen = new Set<string>();
  // Milli-packages and hellers: integer sums stay exact, rounding happens once at output.
  const sums = new Map<
    string,
    { year: number; insurer: string; group: InsulinGroup; milliPackages: number; hellers: number }
  >();
  const groupYearHellers = new Map<string, number>();
  let rowsMatched = 0;

  const rowsScanned = await streamCsvRows(
    filePath,
    (cols, h) => {
      const at = (name: string) => (cols[h.get(name)!] ?? "").trim();
      const atc = at("atc");
      if (!isT1dMedicineAtc(atc)) return;
      const year = Number(at("rok"));
      const month = Number(at("mesic"));
      const insurer = at("pojistovna");
      const where = `${at("rok")}/${at("mesic")}/${insurer}/${at("kod")}`;
      if (!Number.isInteger(year) || year < 2015 || !(month >= 1 && month <= 12)) {
        throw new Error(`${LABEL}: neplatný rok nebo měsíc (${where})`);
      }
      if (!Object.hasOwn(CZ_HEALTH_INSURERS, insurer)) {
        throw new Error(`${LABEL}: neznámá pojišťovna (${where})`);
      }
      const milliPackages = parseFixedPoint(at("mnozstvi"), 3);
      const hellers = parseFixedPoint(at("uhrada_zp"), 2);

      rowsMatched += 1;
      seen.add(`${year}|${month}|${insurer}`);
      maxMonthByYear.set(year, Math.max(month, maxMonthByYear.get(year) ?? 0));

      const group = classifyInsulinAtc(atc);
      const key = `${year}|${insurer}|${group}`;
      const sum = sums.get(key) ?? { year, insurer, group, milliPackages: 0, hellers: 0 };
      sum.milliPackages += milliPackages;
      sum.hellers += hellers;
      sums.set(key, sum);
      const groupKey = `${year}|${group}`;
      groupYearHellers.set(groupKey, (groupYearHellers.get(groupKey) ?? 0) + hellers);
    },
    {
      requiredHeaders: ["rok", "mesic", "kod", "atc", "pojistovna", "mnozstvi", "uhrada_zp"],
      datasetLabel: LABEL,
    }
  );
  assertInsurerMonthsComplete(seen, maxMonthByYear);

  const rows = [...sums.values()]
    .map(({ year, insurer, group, milliPackages, hellers }) => {
      const maxMonth = maxMonthByYear.get(year)!;
      const total = groupYearHellers.get(`${year}|${group}`)!;
      return {
        year,
        max_month: maxMonth,
        provisional: maxMonth < 12,
        insurer_code: insurer,
        insurer_name: CZ_HEALTH_INSURERS[insurer]!,
        insulin_group: group,
        packages: roundHalfUpDiv(milliPackages, 10) / 100,
        reimbursement_czk: hellers / 100,
        insurer_share_of_group_czk_pct: total > 0 ? pct(hellers, total) : 0,
      };
    })
    .sort(
      (a, b) =>
        a.year - b.year ||
        a.insulin_group.localeCompare(b.insulin_group) ||
        a.insurer_code.localeCompare(b.insurer_code)
    );

  return {
    rowsScanned,
    rowsMatched,
    maxMonthByYear: Object.fromEntries([...maxMonthByYear].sort((a, b) => a[0] - b[0])),
    rows,
  };
}

/** Reads the optional `.local/raw/uzis-nr-04-28.csv.gz` and builds `t1d-insulins-by-insurer`. */
export async function loadInsulinsByInsurer(rawDir: string): Promise<InsulinInsurerResult> {
  console.log("[9b/13] Streamuji ÚZIS NR-04-28 (inzuliny a glukagon podle 7 pojišťoven)…");
  const result = await loadOptionalSource(
    path.join(rawDir, "uzis-nr-04-28.csv.gz"),
    "NR-04-28",
    aggregateUzisInsulinsByInsurer,
    EMPTY_NR0428_RESULT
  );
  if (result.rowsScanned > 0) {
    // One full year of 7 insurers and the 5 common groups.
    assertMinimumRows(result.rows.length, 35, LABEL);
    for (const row of result.rows) InsulinInsurerRowSchema.parse(row);
  }
  console.log(`  ok (${result.rowsScanned.toLocaleString("cs-CZ")} řádků)`);
  return result;
}
