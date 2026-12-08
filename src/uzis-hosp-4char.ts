// Streaming aggregator for UZIS NRHZS acute hospitalization cases with 4-character primary
// ICD-10 diagnoses (NR-04-40, 2010-2025), filtered strictly to E10.0-E10.9 (#178).
import {
  intAt,
  isSmallCell,
  parseNzisAgeRange,
  pct,
  strAt,
  type SuppressionFlag,
} from "./regions.ts";
import {
  O24_SUBCODES,
  PregnancyO24Accumulator,
  type HospPregnancyO24Row,
  type O24SubcodeMeta,
} from "./uzis-hosp-pregnancy.ts";
import { streamCsvRows } from "./uzis-stream.ts";

export { O24_SUBCODES, type HospPregnancyO24Row, type O24SubcodeMeta };

export const EMPTY_NR0440_RESULT = {
  rowsScanned: 0,
  e10RowsMatched: 0,
  o24RowsMatched: 0,
  years: [] as number[],
  rows: [] as HospE10SubcodeRow[],
  pregnancyYears: [] as number[],
  pregnancyRows: [] as HospPregnancyO24Row[],
};

export type E10SubcodeMeta = {
  code: string;
  labelCs: string;
  labelEn: string;
};

/** Official MKN-10-CZ 4th-character subcodes for Type 1 Diabetes Mellitus (E10.0-E10.9). */
export const E10_SUBCODES: readonly E10SubcodeMeta[] = [
  { code: "E10.0", labelCs: "Kóma", labelEn: "Coma" },
  { code: "E10.1", labelCs: "Ketoacidóza (DKA)", labelEn: "Ketoacidosis (DKA)" },
  { code: "E10.2", labelCs: "Ledvinné komplikace", labelEn: "Renal complications" },
  { code: "E10.3", labelCs: "Oční komplikace", labelEn: "Ophthalmic complications" },
  { code: "E10.4", labelCs: "Neurologické komplikace", labelEn: "Neurological complications" },
  {
    code: "E10.5",
    labelCs: "Komplikace periferních cév",
    labelEn: "Peripheral circulatory complications",
  },
  { code: "E10.6", labelCs: "Jiné určené komplikace", labelEn: "Other specified complications" },
  { code: "E10.7", labelCs: "Mnohočetné komplikace", labelEn: "Multiple complications" },
  { code: "E10.8", labelCs: "Neurčené komplikace", labelEn: "Unspecified complications" },
  { code: "E10.9", labelCs: "Bez komplikací", labelEn: "Without complications" },
];

const SUBCODE_BY_RAW = new Map<string, E10SubcodeMeta>(
  E10_SUBCODES.map((m) => [m.code.replace(".", ""), m])
);

export type HospE10SubcodeRow = {
  year: number;
  icd10_code: string;
  subcode_label_cs: string;
  subcode_label_en: string;
  suppression_flag: SuppressionFlag;
  total_cases: number | null;
  share_of_year_pct: number | null;
  youth_0_19_cases: number | null;
  young_adult_20_39_cases: number | null;
  adult_40_59_cases: number | null;
  senior_60_plus_cases: number | null;
  male_cases: number | null;
  female_cases: number | null;
  with_surgery_cases: number | null;
};

type RawAcc = {
  total: number;
  youth: number;
  youngAdult: number;
  adult: number;
  senior: number;
  male: number;
  female: number;
  surgery: number;
};

/**
 * Applies < 5 primary, complementary, and secondary SDC suppression across 4 disjoint age bands
 * summing to `total`, blocking single-cell recovery via `total - sum(other 3)`.
 */
function suppressAgeBands(
  total: number,
  raw: readonly [number, number, number, number]
): {
  values: [number | null, number | null, number | null, number | null];
  anySuppressed: boolean;
} {
  const vals: [number | null, number | null, number | null, number | null] = [...raw];
  const ageSum = raw[0] + raw[1] + raw[2] + raw[3];
  const unknownAge = total - ageSum;
  // Unknown age residual in 1..4 would leak if all 4 bands remain visible.
  if (isSmallCell(unknownAge)) {
    return { values: [null, null, null, null], anySuppressed: true };
  }
  const suppressedIdx: number[] = [];
  for (let i = 0; i < 4; i++) {
    const v = raw[i]!;
    if (isSmallCell(v) || isSmallCell(total - v)) {
      vals[i] = null;
      suppressedIdx.push(i);
    }
  }
  // Secondary suppression: block both single-cell subtraction (`k = 1`) and pigeonhole
  // narrow-interval leaks (`hiddenSum <= k + 3`, e.g., two suppressed cells summing to 5 prove both are 1..4).
  for (let guard = 0; guard < 4; guard++) {
    const k = vals.filter((v) => v === null).length;
    if (k === 0 || k === 4) break;
    const hiddenSum = raw.reduce((acc, v, i) => (vals[i] === null ? acc + v : acc), 0);
    if (k > 1 && hiddenSum > k + 3) break;
    let bestIdx = -1;
    let bestVal = Infinity;
    for (let i = 0; i < 4; i++) {
      if (vals[i] !== null && vals[i]! > 0 && vals[i]! < bestVal) {
        bestVal = vals[i]!;
        bestIdx = i;
      }
    }
    if (bestIdx !== -1) {
      vals[bestIdx] = null;
    } else {
      return { values: [null, null, null, null], anySuppressed: true };
    }
  }
  return { values: vals, anySuppressed: vals.some((v) => v === null) };
}

/**
 * Streams UZIS NRHZS NR-04-40 (4-char primary diagnosis acute hospitalizations, 2010-2025)
 * and aggregates primary E10.0-E10.9 cases by year with full < 5 SDC protection.
 */
export async function aggregateUzisHospSubcodes(filePath: string): Promise<{
  rowsScanned: number;
  e10RowsMatched: number;
  o24RowsMatched: number;
  years: number[];
  rows: HospE10SubcodeRow[];
  pregnancyYears: number[];
  pregnancyRows: HospPregnancyO24Row[];
}> {
  const map = new Map<string, RawAcc>();
  const yearTotals = new Map<number, number>();
  const pregnancyAcc = new PregnancyO24Accumulator();
  let e10RowsMatched = 0;

  const rowsScanned = await streamCsvRows(
    filePath,
    (cols, h) => {
      const rawDg = strAt(cols, h.get("zdg")).replace(".", "").toUpperCase();
      const year = intAt(cols, h.get("rok"));
      const cases = intAt(cols, h.get("pocet_hosp"));
      if (!year || cases <= 0) return;

      const ageCode = intAt(cols, h.get("vek_kat"));
      const hasSurgery = intAt(cols, h.get("operace")) > 0;
      if (rawDg.startsWith("O24")) {
        pregnancyAcc.add(rawDg, year, ageCode, hasSurgery, cases);
        return;
      }
      if (!SUBCODE_BY_RAW.has(rawDg)) return;

      e10RowsMatched++;
      yearTotals.set(year, (yearTotals.get(year) ?? 0) + cases);

      const key = `${year}|${rawDg}`;
      let acc = map.get(key);
      if (!acc) {
        acc = {
          total: 0,
          youth: 0,
          youngAdult: 0,
          adult: 0,
          senior: 0,
          male: 0,
          female: 0,
          surgery: 0,
        };
        map.set(key, acc);
      }
      acc.total += cases;

      const range = parseNzisAgeRange(ageCode);
      if (range) {
        if (range.from <= 19) acc.youth += cases;
        else if (range.from <= 39) acc.youngAdult += cases;
        else if (range.from <= 59) acc.adult += cases;
        else acc.senior += cases;
      }

      const sex = intAt(cols, h.get("pohlavi"));
      if (sex === 1) acc.male += cases;
      else if (sex === 2) acc.female += cases;

      if (hasSurgery) acc.surgery += cases;
    },
    {
      requiredHeaders: [
        "rok",
        "pohlavi",
        "vek_kat",
        "kraj_pacient",
        "zdg",
        "operace",
        "pocet_hosp",
      ],
    }
  );

  const years = [...yearTotals.keys()].sort((a, b) => a - b);
  const rows: HospE10SubcodeRow[] = [];

  for (const year of years) {
    const yrTotal = yearTotals.get(year) ?? 0;
    const yearRows: HospE10SubcodeRow[] = [];
    const primarySmallIndices: number[] = [];

    for (let i = 0; i < E10_SUBCODES.length; i++) {
      const meta = E10_SUBCODES[i]!;
      const rawKey = `${year}|${meta.code.replace(".", "")}`;
      const acc = map.get(rawKey) ?? {
        total: 0,
        youth: 0,
        youngAdult: 0,
        adult: 0,
        senior: 0,
        male: 0,
        female: 0,
        surgery: 0,
      };

      if (isSmallCell(acc.total) || isSmallCell(yrTotal - acc.total)) {
        primarySmallIndices.push(i);
        yearRows.push({
          year,
          icd10_code: meta.code,
          subcode_label_cs: meta.labelCs,
          subcode_label_en: meta.labelEn,
          suppression_flag: "primary",
          total_cases: null,
          share_of_year_pct: null,
          youth_0_19_cases: null,
          young_adult_20_39_cases: null,
          adult_40_59_cases: null,
          senior_60_plus_cases: null,
          male_cases: null,
          female_cases: null,
          with_surgery_cases: null,
        });
        continue;
      }

      const ageSdc = suppressAgeBands(acc.total, [
        acc.youth,
        acc.youngAdult,
        acc.adult,
        acc.senior,
      ]);

      const unknownSex = acc.total - acc.male - acc.female;
      const suppressSex =
        isSmallCell(acc.male) || isSmallCell(acc.female) || isSmallCell(unknownSex);
      const maleOut = suppressSex ? null : acc.male;
      const femaleOut = suppressSex ? null : acc.female;

      const suppressSurgery = isSmallCell(acc.surgery) || isSmallCell(acc.total - acc.surgery);
      const surgeryOut = suppressSurgery ? null : acc.surgery;

      const partial = ageSdc.anySuppressed || suppressSex || suppressSurgery;
      yearRows.push({
        year,
        icd10_code: meta.code,
        subcode_label_cs: meta.labelCs,
        subcode_label_en: meta.labelEn,
        suppression_flag: partial ? "partial" : "none",
        total_cases: acc.total,
        share_of_year_pct: pct(acc.total, yrTotal),
        youth_0_19_cases: ageSdc.values[0],
        young_adult_20_39_cases: ageSdc.values[1],
        adult_40_59_cases: ageSdc.values[2],
        senior_60_plus_cases: ageSdc.values[3],
        male_cases: maleOut,
        female_cases: femaleOut,
        with_surgery_cases: surgeryOut,
      });
    }

    // Cross-subcode secondary suppression within a year if exactly one subcode has total_cases suppressed.
    if (primarySmallIndices.length === 1) {
      let minIdx = -1;
      let minVal = Infinity;
      for (let i = 0; i < yearRows.length; i++) {
        const t = yearRows[i]!.total_cases;
        if (t !== null && t > 0 && t < minVal) {
          minVal = t;
          minIdx = i;
        }
      }
      if (minIdx !== -1) {
        const target = yearRows[minIdx]!;
        yearRows[minIdx] = {
          ...target,
          suppression_flag: "primary",
          total_cases: null,
          share_of_year_pct: null,
          youth_0_19_cases: null,
          young_adult_20_39_cases: null,
          adult_40_59_cases: null,
          senior_60_plus_cases: null,
          male_cases: null,
          female_cases: null,
          with_surgery_cases: null,
        };
      }
    }

    // A visible share reveals the year total, and with it the sum of the hidden subcodes, so a
    // year with any hidden subcode publishes no shares at all (#232).
    if (yearRows.some((r) => r.total_cases === null)) {
      for (let i = 0; i < yearRows.length; i++) {
        yearRows[i] = { ...yearRows[i]!, share_of_year_pct: null };
      }
    }

    rows.push(...yearRows);
  }

  const pregnancy = pregnancyAcc.finalize();
  return {
    rowsScanned,
    e10RowsMatched,
    o24RowsMatched: pregnancyAcc.matchedRows,
    years,
    rows,
    pregnancyYears: pregnancy.years,
    pregnancyRows: pregnancy.rows,
  };
}
