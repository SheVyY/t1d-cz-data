// Cross-register comparison of all 7 Czech ICD-10 diabetes categories (E10, E11, E12, E13, E14,
// O24, P70) across outpatient procedures (UZIS NR-04-77) and hospitalizations (UZIS NR-05-01).
// Never sums unique patients across codes: each outpatient column tracks a single canonical SZV
// procedure code on an exact 3-char ICD-10 diagnosis, and hospitalizations apply < 5 SDC.
import { isSmallCell, pct } from "./regions.ts";

export const DIABETES_TYPE_CODES = ["E10", "E11", "E12", "E13", "E14", "O24", "P70"] as const;
export type DiabetesTypeCode = (typeof DIABETES_TYPE_CODES)[number];

const CODE_SET = new Set<string>(DIABETES_TYPE_CODES);
const CODE_ORDER = new Map<string, number>(DIABETES_TYPE_CODES.map((c, i) => [c, i]));

export const DIABETES_TYPE_LABELS_CS: Record<DiabetesTypeCode, string> = {
  E10: "Diabetes 1. typu (T1D; zahrnuje i část LADA)",
  E11: "Diabetes 2. typu (T2D; v časné fázi někdy i LADA / MODY)",
  E12: "Diabetes mellitus spojený s podvýživou",
  E13: "Jiný určený diabetes (Typ 3c / pankreatogenní, CFRD, PTDM, část MODY)",
  E14: "Neurčený diabetes mellitus",
  O24: "Diabetes v těhotenství (GDM O24.4 + pregestační T1D/T2D)",
  P70: "Přechodné poruchy glykémie novorozence (vč. neonatálního diabetu P70.2)",
};

export type DiabetesTypeOverviewRow = {
  year: number;
  icd10_code: DiabetesTypeCode;
  type_label_cs: string;
  suppression_flag: "none" | "partial" | "primary";
  outpatient_diab_patients_13022: number | null;
  outpatient_complex_patients_13021: number | null;
  pump_care_patients_13081: number | null;
  hba1c_lab_patients_81449: number | null;
  hospitalizations_total: number | null;
  hospitalizations_urgent: number | null;
  hospitalizations_urgent_pct: number | null;
};

export type ProcTypeCounts = {
  p13022: number;
  p13021: number;
  p13081: number;
  p81449: number;
};

export type HospTypeCounts = {
  total: number;
  urgent: number;
};

/** Checks whether a 3-character ICD-10 code belongs to the 7 tracked diabetes categories. */
export function isTrackedDiabetesTypeCode(code: string): code is DiabetesTypeCode {
  return CODE_SET.has(code);
}

/** Streaming accumulator fed during the single NR-04-77 pass (zero extra file scans). */
export class DiabetesTypesProcAccumulator {
  private readonly map = new Map<string, ProcTypeCounts>();
  private readonly years = new Set<number>();

  add(year: number, icd10Raw: string, procedureCode: string, uniquePatients: number): void {
    if (year < 2015 || uniquePatients <= 0) return;
    const dx3 = icd10Raw.trim().toUpperCase().slice(0, 3);
    if (!isTrackedDiabetesTypeCode(dx3)) return;
    if (
      procedureCode !== "13022" &&
      procedureCode !== "13021" &&
      procedureCode !== "13081" &&
      procedureCode !== "81449"
    ) {
      return;
    }
    this.years.add(year);
    const key = `${year}|${dx3}`;
    let e = this.map.get(key);
    if (!e) {
      e = { p13022: 0, p13021: 0, p13081: 0, p81449: 0 };
      this.map.set(key, e);
    }
    // NR-04-77 has exactly one row per (rok, kod, 3-char diagnoza); Math.max guards against duplicates without summing.
    if (procedureCode === "13022") e.p13022 = Math.max(e.p13022, uniquePatients);
    else if (procedureCode === "13021") e.p13021 = Math.max(e.p13021, uniquePatients);
    else if (procedureCode === "13081") e.p13081 = Math.max(e.p13081, uniquePatients);
    else if (procedureCode === "81449") e.p81449 = Math.max(e.p81449, uniquePatients);
  }

  getMap(): ReadonlyMap<string, ProcTypeCounts> {
    return this.map;
  }

  getYears(): number[] {
    return [...this.years].sort((a, b) => a - b);
  }
}

/** Streaming accumulator fed during the single NR-05-01 pass (zero extra file scans). */
export class DiabetesTypesHospAccumulator {
  private readonly map = new Map<string, HospTypeCounts>();
  private readonly years = new Set<number>();

  add(year: number, zdgRaw: string, cases: number, isUrgent: boolean): void {
    if (year < 2015 || cases <= 0) return;
    const dx3 = zdgRaw.trim().toUpperCase().slice(0, 3);
    if (!isTrackedDiabetesTypeCode(dx3)) return;
    this.years.add(year);
    const key = `${year}|${dx3}`;
    let e = this.map.get(key);
    if (!e) {
      e = { total: 0, urgent: 0 };
      this.map.set(key, e);
    }
    e.total += cases;
    if (isUrgent) e.urgent += cases;
  }

  getMap(): ReadonlyMap<string, HospTypeCounts> {
    return this.map;
  }

  getYears(): number[] {
    return [...this.years].sort((a, b) => a - b);
  }
}

/**
 * Merges outpatient NR-04-77 and inpatient NR-05-01 summaries across all 7 ICD-10 diabetes types
 * for the overlapping modern window (2021+) and enforces `< 5` primary + complementary SDC on
 * custom hospitalization aggregations.
 */
export function mergeDiabetesTypeOverview(
  procMap: ReadonlyMap<string, ProcTypeCounts>,
  procYears: readonly number[],
  hospMap: ReadonlyMap<string, HospTypeCounts>,
  hospYears: readonly number[]
): DiabetesTypeOverviewRow[] {
  const procYearSet = new Set(procYears);
  const hospYearSet = new Set(hospYears);
  const minYear = procYears.length > 0 ? Math.min(...procYears) : 2021;
  const allYears = [...new Set([...procYears, ...hospYears])]
    .filter((y) => y >= minYear)
    .sort((a, b) => b - a);

  const out: DiabetesTypeOverviewRow[] = [];
  for (const year of allYears) {
    const hasProc = procYearSet.has(year);
    const hasHosp = hospYearSet.has(year);
    for (const code of DIABETES_TYPE_CODES) {
      const key = `${year}|${code}`;
      const p = procMap.get(key);
      const h = hospMap.get(key);

      let suppressedCells = 0;
      let nonZeroObserved = 0;
      const maskProc = (raw: number | undefined): number | null => {
        if (!hasProc) return null;
        const v = raw ?? 0;
        if (v > 0) nonZeroObserved += 1;
        if (isSmallCell(v)) {
          suppressedCells += 1;
          return null;
        }
        return v;
      };

      const p13022 = maskProc(p?.p13022);
      const p13021 = maskProc(p?.p13021);
      const p13081 = maskProc(p?.p13081);
      const p81449 = maskProc(p?.p81449);

      let hospTotal: number | null = null;
      let hospUrgent: number | null = null;
      let hospUrgentPct: number | null = null;
      if (hasHosp) {
        const rawTotal = h?.total ?? 0;
        const rawUrgent = h?.urgent ?? 0;
        if (rawTotal > 0) nonZeroObserved += 1;
        if (isSmallCell(rawTotal)) {
          suppressedCells += 1;
        } else {
          hospTotal = rawTotal;
          const uSmall = isSmallCell(rawUrgent) || isSmallCell(rawTotal - rawUrgent);
          if (uSmall) {
            suppressedCells += 1;
            hospUrgent = null;
          } else {
            hospUrgent = rawUrgent;
          }
          hospUrgentPct = hospUrgent !== null && rawTotal > 0 ? pct(hospUrgent, rawTotal) : null;
        }
      }

      const suppression_flag: "none" | "partial" | "primary" =
        suppressedCells === 0
          ? "none"
          : nonZeroObserved > 0 && suppressedCells >= nonZeroObserved
            ? "primary"
            : "partial";

      out.push({
        year,
        icd10_code: code,
        type_label_cs: DIABETES_TYPE_LABELS_CS[code],
        suppression_flag,
        outpatient_diab_patients_13022: p13022,
        outpatient_complex_patients_13021: p13021,
        pump_care_patients_13081: p13081,
        hba1c_lab_patients_81449: p81449,
        hospitalizations_total: hospTotal,
        hospitalizations_urgent: hospUrgent,
        hospitalizations_urgent_pct: hospUrgentPct,
      });
    }
  }

  return out.sort(
    (a, b) =>
      b.year - a.year || (CODE_ORDER.get(a.icd10_code) ?? 99) - (CODE_ORDER.get(b.icd10_code) ?? 99)
  );
}
