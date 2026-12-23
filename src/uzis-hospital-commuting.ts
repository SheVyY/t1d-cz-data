// Acute E10 hospital cases by region of residence and region of the hospital (UZIS NRHZS NR-04-38).
// Three 5-year periods instead of single years: one year of one region is too small to compare.
import { nzisBand4 } from "./band-sdc.ts";
import { assertNoSmallCells, CZ_REGIONS, intAt, pct, regionName, strAt } from "./regions.ts";
import { streamCsvRows } from "./uzis-stream.ts";

export const NATIONAL = { code: "CZ", name: "Česká republika" } as const;
export const COMMUTING_AGE_BANDS = ["all", "0-19", "20+"] as const;
export type CommutingAgeBand = (typeof COMMUTING_AGE_BANDS)[number];

const PERIOD_YEARS = 5;
const PERIODS = 3;
/** The 14 regions. Cases without a stated residence (CZ099) cannot be called local or not. */
const REGIONS = Object.keys(CZ_REGIONS).filter((code) => code !== "CZ099");
const TABLE = "t1d-hospitalizations-commuting-by-region";

export type HospitalCommutingRow = {
  discharge_years: string;
  region_code: string;
  region_name: string;
  age_band: CommutingAgeBand;
  total_cases: number;
  own_region_cases: number;
  other_region_cases: number;
  pct_other_region: number;
  top_other_region_code: string | null;
  top_other_region_name: string | null;
  top_other_region_cases: number | null;
  pct_top_other_region: number | null;
};

/** One raw count: cases of one year, age band and pair of regions. */
export type CommutingCell = {
  year: number;
  band: "0-19" | "20+" | "unknown";
  home: string;
  hospital: string;
  cases: number;
};

export const EMPTY_NR0438_RESULT = {
  rowsScanned: 0,
  casesByYear: new Map<number, number>(),
  rows: [] as HospitalCommutingRow[],
};

/** Consecutive 5-year periods ending with the newest year, oldest first, only fully covered ones. */
export function commutingPeriods(years: readonly number[]): { from: number; to: number }[] {
  if (years.length === 0) return [];
  const have = new Set(years);
  const last = Math.max(...years);
  return Array.from({ length: PERIODS }, (_, i) => {
    const to = last - (PERIODS - 1 - i) * PERIOD_YEARS;
    return { from: to - PERIOD_YEARS + 1, to };
  }).filter(({ from }) =>
    Array.from({ length: PERIOD_YEARS }, (_, k) => from + k).every((y) => have.has(y))
  );
}

export function buildHospitalCommutingRows(
  cells: readonly CommutingCell[]
): HospitalCommutingRow[] {
  const rows: HospitalCommutingRow[] = [];
  for (const { from, to } of commutingPeriods([...new Set(cells.map((c) => c.year))])) {
    const inPeriod = cells.filter((c) => c.year >= from && c.year <= to);
    const period = inPeriod.filter((c) => c.home !== "CZ099");
    // all = 0-19 + 20+, so a few cases of unknown age would show up as the difference.
    if (inPeriod.some((c) => c.band === "unknown")) {
      throw new Error(`NR-04-38: období ${from}-${to} má případy bez věku; rozhodněte ručně.`);
    }
    assertLeftOutIsSafe(inPeriod.filter((c) => c.home === "CZ099"));
    for (const [code, name] of [
      [NATIONAL.code, NATIONAL.name] as const,
      ...REGIONS.map((r) => [r, regionName(r)] as const),
    ]) {
      const national = code === NATIONAL.code;
      const destinations: Map<string, number>[] = [];
      for (const age_band of COMMUTING_AGE_BANDS) {
        let total = 0;
        let own = 0;
        const elsewhere = new Map<string, number>();
        for (const c of period) {
          if (!national && c.home !== code) continue;
          if (age_band !== "all" && c.band !== age_band) continue;
          total += c.cases;
          if (c.hospital === c.home) own += c.cases;
          else elsewhere.set(c.hospital, (elsewhere.get(c.hospital) ?? 0) + c.cases);
        }
        if (total === 0) continue;
        destinations.push(elsewhere);
        const top = national
          ? undefined
          : [...elsewhere].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
        rows.push({
          discharge_years: `${from}-${to}`,
          region_code: code,
          region_name: name,
          age_band,
          total_cases: total,
          own_region_cases: own,
          other_region_cases: total - own,
          pct_other_region: pct(total - own, total),
          top_other_region_code: top?.[0] ?? null,
          top_other_region_name: top ? regionName(top[0]) : null,
          top_other_region_cases: top?.[1] ?? null,
          pct_top_other_region: top ? pct(top[1], total) : null,
        });
      }
      if (!national) assertTopsAreSafe(rows.slice(-destinations.length), destinations);
    }
  }
  assertCommutingIsSafe(rows);
  return rows;
}

// Nothing is hidden in this table today. The checks below stop the build when a published count, or
// one that follows from subtracting two published counts, falls to 1-4, and a person then decides.

function assertCommutingIsSafe(rows: readonly HospitalCommutingRow[]): void {
  assertNoSmallCells(TABLE, rows, [
    "total_cases",
    "own_region_cases",
    "other_region_cases",
    "top_other_region_cases",
  ]);
  const rest = rows.map((r) => ({
    other_region_cases_without_top: r.other_region_cases - (r.top_other_region_cases ?? 0),
  }));
  assertNoSmallCells(TABLE, rest, ["other_region_cases_without_top"]);
}

/** The same destination named in two age bands gives its count in the third one. */
function assertTopsAreSafe(
  rows: readonly HospitalCommutingRow[],
  destinations: readonly Map<string, number>[]
): void {
  for (const { top_other_region_code: top } of rows) {
    if (top === null) continue;
    const byBand = destinations.map((d) => ({ cases_to_a_named_region: d.get(top) ?? 0 }));
    assertNoSmallCells(TABLE, byBand, ["cases_to_a_named_region"]);
  }
}

/** Cases without a residence follow from the national totals of NR-04-09. */
function assertLeftOutIsSafe(cells: readonly CommutingCell[]): void {
  const sum = (band?: string) =>
    cells.reduce((n, c) => (band && c.band !== band ? n : n + c.cases), 0);
  const left = [sum(), sum("0-19"), sum("20+")].map((n) => ({ cases_without_residence: n }));
  assertNoSmallCells(TABLE, left, ["cases_without_residence"]);
}

/** Streams NR-04-38 and keeps rows whose 3-character primary diagnosis is E10. */
export async function aggregateUzisHospitalCommuting(
  filePath: string
): Promise<typeof EMPTY_NR0438_RESULT> {
  const cells = new Map<string, CommutingCell>();
  const casesByYear = new Map<number, number>();
  const rowsScanned = await streamCsvRows(
    filePath,
    (cols, h) => {
      if (strAt(cols, h.get("diagnoza")).toUpperCase() !== "E10") return;
      const year = intAt(cols, h.get("rok"));
      const cases = intAt(cols, h.get("pocet_hosp"));
      if (!year || cases <= 0) return;
      casesByYear.set(year, (casesByYear.get(year) ?? 0) + cases);
      const home = strAt(cols, h.get("kraj_pacient")) || "CZ099";
      const hospital = strAt(cols, h.get("kraj_icz"));
      if (!(home in CZ_REGIONS) || !REGIONS.includes(hospital)) {
        throw new Error(`NR-04-38: neznámý kraj bydliště "${home}" nebo nemocnice "${hospital}".`);
      }
      const band4 = nzisBand4(intAt(cols, h.get("vek")));
      const band = band4 === null ? "unknown" : band4 === 0 ? "0-19" : "20+";
      const key = `${year}|${band}|${home}|${hospital}`;
      const cell = cells.get(key);
      if (cell) cell.cases += cases;
      else cells.set(key, { year, band, home, hospital, cases });
    },
    {
      requiredHeaders: ["rok", "vek", "diagnoza", "kraj_pacient", "kraj_icz", "pocet_hosp"],
      datasetLabel: "ÚZIS NR-04-38",
    }
  );
  return { rowsScanned, casesByYear, rows: buildHospitalCommutingRows([...cells.values()]) };
}
