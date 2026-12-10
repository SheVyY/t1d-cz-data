// Intensive and resuscitation care of acute E10 hospitalizations from UZIS NRIP NR-23-01
// (2010-2025): one row per year. ICU and resuscitation days are published nationally only,
// because by age band they fall to 1-4 days in several years.
import { type BandQuad, jointBandMask, nzisBand4 } from "./band-sdc.ts";
import { intAt, isSmallCell, strAt, type SuppressionFlag } from "./regions.ts";
import { streamCsvRows } from "./uzis-stream.ts";

export const BAND_PREFIXES = [
  "youth_0_19",
  "young_adult_20_39",
  "adult_40_59",
  "senior_60_plus",
] as const;

type BandCells = {
  [K in (typeof BAND_PREFIXES)[number] as `${K}_cases` | `${K}_mean_intensive_days`]: number | null;
};

export type IntensiveCareRow = {
  year: number;
  suppression_flag: SuppressionFlag;
  intensive_cases: number | null;
  intensive_days: number | null;
  icu_days: number | null;
  resuscitation_days: number | null;
  pediatric_unit_days: number | null;
  mean_intensive_days: number | null;
} & BandCells;

/** Raw sums of one year, before any suppression. */
export type IntensiveCareYearAcc = {
  cases: number;
  icuDays: number;
  resusDays: number;
  pediatricDays: number;
  bandCases: [number, number, number, number];
  bandDays: [number, number, number, number];
};

export const EMPTY_NR2301_RESULT = {
  rowsScanned: 0,
  e10RowsMatched: 0,
  years: [] as number[],
  rows: [] as IntensiveCareRow[],
};

const round1 = (v: number): number => Math.round(v * 10) / 10;
const meanOrNull = (days: number | null, cases: number | null): number | null =>
  days === null || cases === null || cases === 0 ? null : round1(days / cases);

export function emptyIntensiveAcc(): IntensiveCareYearAcc {
  return {
    cases: 0,
    icuDays: 0,
    resusDays: 0,
    pediatricDays: 0,
    bandCases: [0, 0, 0, 0],
    bandDays: [0, 0, 0, 0],
  };
}

function hiddenRow(year: number): IntensiveCareRow {
  const bands = Object.fromEntries(
    BAND_PREFIXES.flatMap((p) => [
      [`${p}_cases`, null],
      [`${p}_mean_intensive_days`, null],
    ])
  ) as BandCells;
  return {
    year,
    suppression_flag: "primary",
    intensive_cases: null,
    intensive_days: null,
    icu_days: null,
    resuscitation_days: null,
    pediatric_unit_days: null,
    mean_intensive_days: null,
    ...bands,
  };
}

/** Applies < 5 SDC to one year: national cells first, then the four age bands as one mask. */
export function buildIntensiveCareRow(year: number, acc: IntensiveCareYearAcc): IntensiveCareRow {
  const days = acc.icuDays + acc.resusDays;
  // A day count of 1-4 bounds the cases behind it to 1-4, so days follow the < 5 rule too.
  if (isSmallCell(acc.cases) || isSmallCell(days)) return hiddenRow(year);

  // ICU + resuscitation = intensive days, so one small part would give the other away.
  const splitHidden = isSmallCell(acc.icuDays) || isSmallCell(acc.resusDays);
  const pediatricHidden = isSmallCell(acc.pediatricDays) || isSmallCell(days - acc.pediatricDays);
  const mask = jointBandMask([
    { total: acc.cases, raw: acc.bandCases as BandQuad },
    { total: days, raw: acc.bandDays as BandQuad },
  ]);

  const bands = Object.fromEntries(
    BAND_PREFIXES.flatMap((p, i) => {
      const cases = mask[i] ? null : acc.bandCases[i]!;
      const bandDays = mask[i] ? null : acc.bandDays[i]!;
      return [
        [`${p}_cases`, cases],
        [`${p}_mean_intensive_days`, meanOrNull(bandDays, cases)],
      ];
    })
  ) as BandCells;
  const partial = splitHidden || pediatricHidden || mask.some(Boolean);
  return {
    year,
    suppression_flag: partial ? "partial" : "none",
    intensive_cases: acc.cases,
    intensive_days: days,
    icu_days: splitHidden ? null : acc.icuDays,
    resuscitation_days: splitHidden ? null : acc.resusDays,
    pediatric_unit_days: pediatricHidden ? null : acc.pediatricDays,
    mean_intensive_days: meanOrNull(days, acc.cases),
    ...bands,
  };
}

/** Streams NR-23-01 and keeps rows whose 3-character primary diagnosis is E10. */
export async function aggregateUzisIntensiveCare(
  filePath: string
): Promise<typeof EMPTY_NR2301_RESULT> {
  const byYear = new Map<number, IntensiveCareYearAcc>();
  let e10RowsMatched = 0;
  const rowsScanned = await streamCsvRows(
    filePath,
    (cols, h) => {
      if (strAt(cols, h.get("zdg")).toUpperCase() !== "E10") return;
      const year = intAt(cols, h.get("rok"));
      const cases = intAt(cols, h.get("pocet_hosp"));
      if (!year || cases <= 0) return;
      e10RowsMatched++;
      let acc = byYear.get(year);
      if (!acc) byYear.set(year, (acc = emptyIntensiveAcc()));
      const icu = intAt(cols, h.get("od_jip"));
      const resus = intAt(cols, h.get("od_aro"));
      acc.cases += cases;
      acc.icuDays += icu;
      acc.resusDays += resus;
      // Pediatric ICU (higher and lower level) and pediatric resuscitation, kept as one sum.
      acc.pediatricDays +=
        intAt(cols, h.get("od_jip5")) +
        intAt(cols, h.get("od_jip6")) +
        intAt(cols, h.get("od_aro4"));
      const band = nzisBand4(intAt(cols, h.get("vek_kod")));
      if (band !== null) {
        acc.bandCases[band] += cases;
        acc.bandDays[band] += icu + resus;
      }
    },
    {
      requiredHeaders: [
        "rok",
        "vek_kod",
        "zdg",
        "pocet_hosp",
        "od_jip",
        "od_aro",
        "od_jip5",
        "od_jip6",
        "od_aro4",
      ],
    }
  );
  const years = [...byYear.keys()].sort((a, b) => a - b);
  const rows = years.map((y) => buildIntensiveCareRow(y, byYear.get(y)!));
  return { rowsScanned, e10RowsMatched, years, rows };
}
