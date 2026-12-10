// Streaming aggregator for UZIS NRHZS medical device reimbursements by Czech health insurer
// (NR-04-30: rok, mesic, kod, typ, pojistovna, mnozstvi, uhrada_ZP), Group 05 (#179).
import {
  classifyDiabetesDevice,
  DEVICE_CATEGORY_LABELS_CS,
  normalizeVzpCode,
  type DeviceCategory,
} from "./classify.ts";
import { parseFixedPoint, roundHalfUpDiv } from "./money.ts";
import { intAt, pct, strAt } from "./regions.ts";
import { streamCsvRows } from "./uzis-stream.ts";

export type Nr0430MonthlyEntry = {
  year: number;
  month: number;
  category: DeviceCategory;
  /** Summed in milli-packages (3 decimals) for exact integer rounding at output. */
  milliPackages: number;
  /** Summed in hellers (2 decimals) for exact integer rounding at output. */
  hellers: number;
};
import type { VzpBasicNameEntry, VzpDeviceRow } from "./vzp.ts";

/** Strict fixed-point cell (#233): empty is 0, unparsable text stops the build. */
function fixedAt(cols: string[], idx: number | undefined, decimals: number): number {
  return parseFixedPoint(strAt(cols, idx), decimals);
}

/** Official codes and short names of all 7 Czech public health insurers. */
export const CZ_HEALTH_INSURERS: Readonly<Record<string, string>> = {
  "111": "VZP ČR",
  "201": "VoZP",
  "205": "ČPZP",
  "207": "OZP",
  "209": "ZPŠ",
  "211": "ZPMV ČR",
  "213": "RBP",
};

export type DeviceInsurerRow = {
  year: number;
  max_month: number;
  provisional: boolean;
  insurer_code: string;
  insurer_name: string;
  category: DeviceCategory;
  category_label_cs: string;
  packages: number;
  reimbursement_czk: number;
  insurer_share_of_category_czk_pct: number;
};

/**
 * Streams UZIS NR-04-30 (medical devices by code, month, and health insurer), filters to Group 05
 * diabetes devices (excluding non-diabetes infusion pumps and zero-value signal codes), and
 * aggregates annual packages and CZK reimbursements across all 7 Czech health insurers.
 */
export async function aggregateUzisDevicesByInsurer(
  filePath: string,
  vzpByCode: Map<string, VzpDeviceRow>,
  allVzpNames: Map<string, VzpBasicNameEntry>
): Promise<{
  rowsScanned: number;
  diabetesRowsMatched: number;
  years: number[];
  maxMonthByYear: Record<number, number>;
  rows: DeviceInsurerRow[];
  monthlyTotals: Nr0430MonthlyEntry[];
}> {
  const maxMonthByYear = new Map<number, number>();
  const agg = new Map<string, { packages: number; czk: number }>();
  const monthlyAgg = new Map<string, Nr0430MonthlyEntry>();
  const catYearTotals = new Map<string, number>();
  let diabetesRowsMatched = 0;

  const rowsScanned = await streamCsvRows(
    filePath,
    (cols, h) => {
      const pztType = strAt(cols, h.get("typ")).padStart(2, "0");
      if (pztType !== "05") return;

      const year = intAt(cols, h.get("rok"));
      const month = intAt(cols, h.get("mesic"));
      const insurerCode = strAt(cols, h.get("pojistovna"));
      if (!year || !month || !(insurerCode in CZ_HEALTH_INSURERS)) return;

      const code = normalizeVzpCode(strAt(cols, h.get("kod")));
      const meta = vzpByCode.get(code);
      const fallbackName = allVzpNames.get(code)?.name ?? "";
      const category: DeviceCategory = meta ? meta.category : classifyDiabetesDevice(fallbackName);

      // Exclude non-diabetes infusion pumps (CADD/immunoglobulins) and 0-CZK signal codes.
      if (category === "non_diabetes_infusion" || category === "cgm_signal_code") return;

      // Integer milli-packages and hellers: sums stay exact, rounding happens once at output.
      const packages = fixedAt(cols, h.get("mnozstvi"), 3);
      const czk = fixedAt(cols, h.get("uhrada_zp"), 2);
      if (packages <= 0 && czk <= 0) return;

      diabetesRowsMatched += 1;
      const prevMax = maxMonthByYear.get(year) ?? 0;
      if (month > prevMax) maxMonthByYear.set(year, month);

      const key = `${year}|${insurerCode}|${category}`;
      let entry = agg.get(key);
      if (!entry) {
        entry = { packages: 0, czk: 0 };
        agg.set(key, entry);
      }
      entry.packages += packages;
      entry.czk += czk;

      const catKey = `${year}|${category}`;
      catYearTotals.set(catKey, (catYearTotals.get(catKey) ?? 0) + czk);

      const mKey = `${year}|${month}|${category}`;
      let mEntry = monthlyAgg.get(mKey);
      if (!mEntry) {
        mEntry = { year, month, category, milliPackages: 0, hellers: 0 };
        monthlyAgg.set(mKey, mEntry);
      }
      mEntry.milliPackages += packages;
      mEntry.hellers += czk;
    },
    {
      requiredHeaders: ["rok", "mesic", "kod", "typ", "pojistovna", "mnozstvi", "uhrada_zp"],
    }
  );

  const years = [...maxMonthByYear.keys()].sort((a, b) => a - b);
  const rows: DeviceInsurerRow[] = [];

  for (const [key, entry] of agg.entries()) {
    const [yearStr, insurerCode, categoryStr] = key.split("|") as [string, string, DeviceCategory];
    const year = Number(yearStr);
    const maxMonth = maxMonthByYear.get(year) ?? 12;
    const catTotalCzk = catYearTotals.get(`${year}|${categoryStr}`) ?? 0;
    rows.push({
      year,
      max_month: maxMonth,
      provisional: maxMonth < 12,
      insurer_code: insurerCode,
      insurer_name: CZ_HEALTH_INSURERS[insurerCode] ?? insurerCode,
      category: categoryStr,
      category_label_cs: DEVICE_CATEGORY_LABELS_CS[categoryStr],
      packages: roundHalfUpDiv(entry.packages, 10) / 100,
      reimbursement_czk: entry.czk / 100,
      insurer_share_of_category_czk_pct: catTotalCzk > 0 ? pct(entry.czk, catTotalCzk) : 0,
    });
  }

  rows.sort(
    (a, b) =>
      a.year - b.year ||
      a.category.localeCompare(b.category) ||
      a.insurer_code.localeCompare(b.insurer_code)
  );

  return {
    rowsScanned,
    diabetesRowsMatched,
    years,
    maxMonthByYear: Object.fromEntries([...maxMonthByYear.entries()].sort((a, b) => a[0] - b[0])),
    rows,
    monthlyTotals: [...monthlyAgg.values()],
  };
}
