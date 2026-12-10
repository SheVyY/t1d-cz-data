// Acute E10 hospital stays by hospital type from UZIS NRHZS NR-04-09 (2010-2025). Types 2 and 3
// are published together: type 3 alone falls to 1-4 cases a year by age band and to 0 in 2025.
import { type BandMask, type BandQuad, jointBandMask, nzisBand4 } from "./band-sdc.ts";
import { intAt, isSmallCell, strAt, type SuppressionFlag } from "./regions.ts";
import { BAND_PREFIXES } from "./uzis-intensive-care.ts";
import { streamCsvRows } from "./uzis-stream.ts";

export const HOSPITAL_TYPES = [
  { code: "all", labelCs: "Všechna zařízení akutní lůžkové péče" },
  { code: "faculty", labelCs: "Fakultní nemocnice" },
  { code: "other", labelCs: "Nemocnice a ostatní zařízení" },
] as const;
export type HospitalTypeCode = (typeof HOSPITAL_TYPES)[number]["code"];

type BandCells = {
  [K in (typeof BAND_PREFIXES)[number] as `${K}_cases` | `${K}_mean_stay_days`]: number | null;
};

export type HospitalStayRow = {
  year: number;
  hospital_type: HospitalTypeCode;
  hospital_type_label_cs: string;
  suppression_flag: SuppressionFlag;
  acute_cases: number | null;
  standard_days: number | null;
  icu_days: number | null;
  total_bed_days: number | null;
  mean_length_of_stay_days: number | null;
} & BandCells;

/** Raw sums of one year and hospital type, before any suppression. */
export type StayAcc = {
  cases: number;
  standardDays: number;
  icuDays: number;
  bandCases: [number, number, number, number];
  bandDays: [number, number, number, number];
};

export const EMPTY_NR0409_RESULT = {
  rowsScanned: 0,
  e10RowsMatched: 0,
  years: [] as number[],
  rows: [] as HospitalStayRow[],
};

const round1 = (v: number): number => Math.round(v * 10) / 10;
const meanOrNull = (days: number | null, cases: number | null): number | null =>
  days === null || cases === null || cases === 0 ? null : round1(days / cases);

export function emptyStayAcc(): StayAcc {
  return { cases: 0, standardDays: 0, icuDays: 0, bandCases: [0, 0, 0, 0], bandDays: [0, 0, 0, 0] };
}

/**
 * all = faculty + other, so a cell hidden in exactly one of the three is recoverable from the
 * other two. Hides one more: the other part, or the smaller part when the total is hidden.
 */
export function closeTriangle(hidden: [boolean, boolean, boolean], size: [number, number, number]) {
  if (hidden.filter(Boolean).length !== 1) return false;
  if (hidden[0]) hidden[size[1] <= size[2] ? 1 : 2] = true;
  else hidden[hidden[1] ? 2 : 1] = true;
  return true;
}

/** Applies < 5 SDC to the three hospital-type rows of one year (all, faculty, other). */
export function buildHospitalStayRows(year: number, accs: [StayAcc, StayAcc, StayAcc]) {
  const totalDays = accs.map((a) => a.standardDays + a.icuDays);
  // A day count of 1-4 bounds the cases behind it to 1-4, so days follow the < 5 rule too.
  const rowHidden = accs.map((a, t) => isSmallCell(a.cases) || isSmallCell(totalDays[t]!)) as [
    boolean,
    boolean,
    boolean,
  ];
  closeTriangle(rowHidden, [accs[0].cases, accs[1].cases, accs[2].cases]);
  const splitHidden = accs.map(
    (a, t) => rowHidden[t] || isSmallCell(a.standardDays) || isSmallCell(a.icuDays)
  ) as [boolean, boolean, boolean];
  closeTriangle(splitHidden, [accs[0].icuDays, accs[1].icuDays, accs[2].icuDays]);

  const maskFor = (t: number, seed?: readonly boolean[]): BandMask =>
    rowHidden[t]
      ? [true, true, true, true]
      : jointBandMask(
          [
            { total: accs[t]!.cases, raw: accs[t]!.bandCases as BandQuad },
            { total: totalDays[t]!, raw: accs[t]!.bandDays as BandQuad },
          ],
          seed
        );
  const masks = [maskFor(0), maskFor(1), maskFor(2)];
  // Bands obey the same triangle; each newly hidden band can force a secondary one in its row.
  for (let guard = 0; guard < 8; guard++) {
    let changed = false;
    for (let i = 0; i < 4; i++) {
      const col: [boolean, boolean, boolean] = [masks[0]![i]!, masks[1]![i]!, masks[2]![i]!];
      if (
        !closeTriangle(col, [accs[0].bandCases[i]!, accs[1].bandCases[i]!, accs[2].bandCases[i]!])
      )
        continue;
      changed = true;
      for (let t = 0; t < 3; t++) {
        const seed = [...masks[t]!];
        seed[i] = col[t]!;
        masks[t] = maskFor(t, seed);
      }
    }
    if (!changed) break;
  }

  return HOSPITAL_TYPES.map(({ code, labelCs }, t): HospitalStayRow => {
    const a = accs[t]!;
    const hidden = rowHidden[t]!;
    const mask = masks[t]!;
    const bands = Object.fromEntries(
      BAND_PREFIXES.flatMap((p, i) => {
        const cases = mask[i] ? null : a.bandCases[i]!;
        return [
          [`${p}_cases`, cases],
          [`${p}_mean_stay_days`, meanOrNull(mask[i] ? null : a.bandDays[i]!, cases)],
        ];
      })
    ) as BandCells;
    const cases = hidden ? null : a.cases;
    const days = hidden ? null : totalDays[t]!;
    const partial = splitHidden[t] || mask.some(Boolean);
    return {
      year,
      hospital_type: code,
      hospital_type_label_cs: labelCs,
      suppression_flag: hidden ? "primary" : partial ? "partial" : "none",
      acute_cases: cases,
      standard_days: splitHidden[t] ? null : a.standardDays,
      icu_days: splitHidden[t] ? null : a.icuDays,
      total_bed_days: days,
      mean_length_of_stay_days: meanOrNull(days, cases),
      ...bands,
    };
  });
}

/** Streams NR-04-09 and keeps rows whose 3-character primary diagnosis is E10. */
export async function aggregateUzisHospitalStay(
  filePath: string
): Promise<typeof EMPTY_NR0409_RESULT> {
  const byYear = new Map<number, [StayAcc, StayAcc, StayAcc]>();
  let e10RowsMatched = 0;
  const rowsScanned = await streamCsvRows(
    filePath,
    (cols, h) => {
      if (strAt(cols, h.get("zdg")).toUpperCase() !== "E10") return;
      const year = intAt(cols, h.get("rok"));
      const cases = intAt(cols, h.get("pocet_hosp"));
      if (!year || cases <= 0) return;
      e10RowsMatched++;
      let accs = byYear.get(year);
      if (!accs) byYear.set(year, (accs = [emptyStayAcc(), emptyStayAcc(), emptyStayAcc()]));
      // typ_ICZ 1 = fakultní nemocnice; 2 = nemocnice and 3 = ostatní ZZ go to "other".
      const typeIdx = intAt(cols, h.get("typ_icz")) === 1 ? 1 : 2;
      const standard = intAt(cols, h.get("sum_od_standard"));
      const icu = intAt(cols, h.get("sum_od_jip"));
      const band = nzisBand4(intAt(cols, h.get("vek_kod")));
      for (const acc of [accs[0], accs[typeIdx]!]) {
        acc.cases += cases;
        acc.standardDays += standard;
        acc.icuDays += icu;
        if (band !== null) {
          acc.bandCases[band] += cases;
          acc.bandDays[band] += standard + icu;
        }
      }
    },
    {
      requiredHeaders: [
        "rok",
        "vek_kod",
        "typ_icz",
        "zdg",
        "pocet_hosp",
        "sum_od_standard",
        "sum_od_jip",
      ],
    }
  );
  const years = [...byYear.keys()].sort((a, b) => a - b);
  const rows = years.flatMap((y) => buildHospitalStayRows(y, byYear.get(y)!));
  return { rowsScanned, e10RowsMatched, years, rows };
}
