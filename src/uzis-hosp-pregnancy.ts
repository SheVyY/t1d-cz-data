// Streaming accumulator & < 5 SDC protector for 4-character pregnancy diabetes hospitalizations
// (ICD-10 O24.0-O24.9) from UZIS NRHZS NR-04-40 (2010-2025, #247).
import { isSmallCell, parseNzisAgeRange, pct, type SuppressionFlag } from "./regions.ts";

export type O24SubcodeMeta = {
  readonly code: string;
  readonly labelCs: string;
  readonly labelEn: string;
};

/** Official MKN-10-CZ 4th-character subcodes for Diabetes mellitus in pregnancy (O24.0-O24.9). */
export const O24_SUBCODES: readonly O24SubcodeMeta[] = [
  {
    code: "O24.0",
    labelCs: "Existující diabetes mellitus 1. typu (pregestační T1D)",
    labelEn: "Pre-existing type 1 diabetes mellitus",
  },
  {
    code: "O24.1",
    labelCs: "Existující diabetes mellitus 2. typu (pregestační T2D)",
    labelEn: "Pre-existing type 2 diabetes mellitus",
  },
  {
    code: "O24.2",
    labelCs: "Existující diabetes mellitus spojený s podvýživou",
    labelEn: "Pre-existing malnutrition-related diabetes mellitus",
  },
  {
    code: "O24.3",
    labelCs: "Existující diabetes mellitus neurčený",
    labelEn: "Pre-existing diabetes mellitus, unspecified",
  },
  {
    code: "O24.4",
    labelCs: "Diabetes mellitus vzniklý v těhotenství (gestační, GDM)",
    labelEn: "Diabetes mellitus arising in pregnancy (gestational, GDM)",
  },
  {
    code: "O24.9",
    labelCs: "Diabetes mellitus v těhotenství neurčený",
    labelEn: "Diabetes mellitus in pregnancy, unspecified",
  },
];

const O24_BY_RAW = new Map<string, O24SubcodeMeta>(
  O24_SUBCODES.map((m) => [m.code.replace(".", ""), m])
);

export type HospPregnancyO24Row = {
  year: number;
  icd10_code: string;
  subcode_label_cs: string;
  subcode_label_en: string;
  suppression_flag: SuppressionFlag;
  total_cases: number | null;
  share_of_year_pct: number | null;
  under_30_cases: number | null;
  age_30_plus_cases: number | null;
  with_surgery_cases: number | null;
  pct_surgery: number | null;
};

type O24RawAcc = {
  total: number;
  under30: number;
  age30Plus: number;
  surgery: number;
};

/**
 * Accumulates O24.0-O24.9 acute hospitalization cases from NR-04-40 in a single pass alongside E10
 * and enforces primary, complementary, secondary, and pigeonhole < 5 SDC suppression.
 */
export class PregnancyO24Accumulator {
  private readonly map = new Map<string, O24RawAcc>();
  private readonly yearTotals = new Map<number, number>();
  public matchedRows = 0;

  public add(
    rawDg: string,
    year: number,
    ageCode: number,
    hasSurgery: boolean,
    cases: number
  ): void {
    if (!O24_BY_RAW.has(rawDg)) return;
    this.matchedRows += 1;
    this.yearTotals.set(year, (this.yearTotals.get(year) ?? 0) + cases);

    const key = `${year}|${rawDg}`;
    let acc = this.map.get(key);
    if (!acc) {
      acc = { total: 0, under30: 0, age30Plus: 0, surgery: 0 };
      this.map.set(key, acc);
    }
    acc.total += cases;

    const range = parseNzisAgeRange(ageCode);
    if (range) {
      if (range.from <= 29) acc.under30 += cases;
      else acc.age30Plus += cases;
    }
    if (hasSurgery) acc.surgery += cases;
  }

  public finalize(): { years: number[]; rows: HospPregnancyO24Row[] } {
    const years = [...this.yearTotals.keys()].sort((a, b) => a - b);
    const rows: HospPregnancyO24Row[] = [];

    for (const year of years) {
      const yrTotal = this.yearTotals.get(year) ?? 0;
      const yearRows: HospPregnancyO24Row[] = [];

      for (const meta of O24_SUBCODES) {
        const rawKey = `${year}|${meta.code.replace(".", "")}`;
        const acc = this.map.get(rawKey) ?? { total: 0, under30: 0, age30Plus: 0, surgery: 0 };

        if (isSmallCell(acc.total) || isSmallCell(yrTotal - acc.total)) {
          yearRows.push({
            year,
            icd10_code: meta.code,
            subcode_label_cs: meta.labelCs,
            subcode_label_en: meta.labelEn,
            suppression_flag: "primary",
            total_cases: null,
            share_of_year_pct: null,
            under_30_cases: null,
            age_30_plus_cases: null,
            with_surgery_cases: null,
            pct_surgery: null,
          });
          continue;
        }

        // Two-way maternal age split (`under_30_cases + age_30_plus_cases === total_cases`):
        // suppressing either half requires suppressing both, and any unknown-age remainder hides both.
        const unknownAge = acc.total - acc.under30 - acc.age30Plus;
        const suppressAge =
          unknownAge !== 0 ||
          isSmallCell(acc.under30) ||
          isSmallCell(acc.age30Plus) ||
          isSmallCell(acc.total - acc.under30) ||
          isSmallCell(acc.total - acc.age30Plus);
        const under30Out = suppressAge ? null : acc.under30;
        const age30PlusOut = suppressAge ? null : acc.age30Plus;

        const suppressSurgery = isSmallCell(acc.surgery) || isSmallCell(acc.total - acc.surgery);
        const surgeryOut = suppressSurgery ? null : acc.surgery;
        const pctSurgeryOut =
          surgeryOut === null || acc.total === 0 ? null : pct(surgeryOut, acc.total);

        yearRows.push({
          year,
          icd10_code: meta.code,
          subcode_label_cs: meta.labelCs,
          subcode_label_en: meta.labelEn,
          suppression_flag: suppressAge || suppressSurgery ? "partial" : "none",
          total_cases: acc.total,
          share_of_year_pct: yrTotal > 0 ? pct(acc.total, yrTotal) : null,
          under_30_cases: under30Out,
          age_30_plus_cases: age30PlusOut,
          with_surgery_cases: surgeryOut,
          pct_surgery: pctSurgeryOut,
        });
      }

      // Secondary and pigeonhole (`hiddenSum <= k + 3`) suppression across O24 subcodes in the year.
      for (let guard = 0; guard < O24_SUBCODES.length; guard++) {
        const hiddenCount = yearRows.filter((r) => r.total_cases === null).length;
        if (hiddenCount === 0 || hiddenCount === O24_SUBCODES.length) break;
        const hiddenSum = O24_SUBCODES.reduce((sum, meta, idx) => {
          if (yearRows[idx]!.total_cases !== null) return sum;
          const a = this.map.get(`${year}|${meta.code.replace(".", "")}`);
          return sum + (a?.total ?? 0);
        }, 0);
        if (hiddenCount > 1 && hiddenSum > hiddenCount + 3) break;

        let minIdx = -1;
        let minVal = Infinity;
        for (let i = 0; i < yearRows.length; i++) {
          const t = yearRows[i]!.total_cases;
          if (t !== null && t > 0 && t < minVal) {
            minVal = t;
            minIdx = i;
          }
        }
        if (minIdx === -1) break;
        const target = yearRows[minIdx]!;
        yearRows[minIdx] = {
          ...target,
          suppression_flag: "primary",
          total_cases: null,
          share_of_year_pct: null,
          under_30_cases: null,
          age_30_plus_cases: null,
          with_surgery_cases: null,
          pct_surgery: null,
        };
      }

      if (yearRows.some((r) => r.total_cases === null)) {
        for (let i = 0; i < yearRows.length; i++) {
          const cur = yearRows[i]!;
          yearRows[i] = {
            ...cur,
            suppression_flag: cur.suppression_flag === "none" ? "partial" : cur.suppression_flag,
            share_of_year_pct: null,
          };
        }
      }

      rows.push(...yearRows);
    }

    return { years, rows };
  }
}
