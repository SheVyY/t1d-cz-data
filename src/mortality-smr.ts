// Age- and sex-standardized mortality ratio (SMR) of the strict insulin-only NDR cohort against
// official Czech Statistical Office life tables (OBY04BCR, annual death probability qx) (#13).
// Observed deaths come from `rok_umrti === rok` in NR-18-01 (4.3-7.0% below NR-18-02 because patients
// treated only in the preceding year lack a death-year row). Whole-period strict membership biases
// early years upward (decedents cannot be excluded later), so years are not a trend.
import { access } from "node:fs/promises";
import path from "node:path";
import { loadCsuLifeTables } from "./csu-life-tables.ts";
import { crudeRatePer100k } from "./esp2013.ts";
import { runToFixedPoint } from "./fixed-point.ts";
import { isSmallCell, type SuppressionFlag } from "./regions.ts";
import { checkPigeonholeLeak } from "./sdc.ts";
import { round2 } from "./stats.ts";
import type { AgeRange, NdrSexStratum } from "./uzis-ndr-demographics.ts";
import { isStrictHistory, MAX_DENSE_PATIENT_ID } from "./uzis-ndr-strict.ts";

export const SMR_AGE_BANDS = ["0-39", "40-59", "60+"] as const;
export type SmrAgeBand = "all" | (typeof SMR_AGE_BANDS)[number];

const BAND_ORDER: readonly SmrAgeBand[] = ["all", ...SMR_AGE_BANDS];
const SEX_ORDER: readonly NdrSexStratum[] = ["all", "male", "female"];
const GROW_STEP = 1 << 20;

export type RawStrictMortalityAgeCell = {
  year: number;
  /** Single-year age `0`..`84` or open-ended `85+`. */
  ageKey: string;
  sex: "male" | "female";
  patients: number;
  observed_deaths: number;
};

export type NdrMortalitySmrRow = {
  year: number;
  age_band: SmrAgeBand;
  sex: NdrSexStratum;
  suppression_flag: SuppressionFlag;
  prior_history_years: number;
  patients: number | null;
  observed_deaths: number | null;
  expected_deaths: number | null;
  smr: number | null;
  smr_ci_low: number | null;
  smr_ci_high: number | null;
};

function grownU8(arr: Uint8Array, pid: number): Uint8Array {
  const next = new Uint8Array(Math.ceil((pid + 1) / GROW_STEP) * GROW_STEP);
  next.set(arr);
  return next;
}

function grownU16(arr: Uint16Array, pid: number): Uint16Array {
  const next = new Uint16Array(Math.ceil((pid + 1) / GROW_STEP) * GROW_STEP);
  next.set(arr);
  return next;
}

function ageKeyFromCode(code: number): string {
  return code >= 86 ? "85+" : String(code - 1);
}

function smrBandOfAgeKey(ageKey: string): (typeof SMR_AGE_BANDS)[number] {
  if (ageKey === "85+") return "60+";
  const a = Number(ageKey);
  if (a <= 39) return "0-39";
  if (a <= 59) return "40-59";
  return "60+";
}

/**
 * Single-pass streaming accumulator tracking exact single-year age (0..84, 85+), sex, and death
 * status (`rok_umrti === rok`) for strict insulin-only NDR patients from 2015 onward
 * (`prior_history_years >= 5`). Packs each insulin-only patient-year into 10 bits of a Uint16.
 */
export class StrictMortalityAccumulator {
  private firstYear: Uint16Array = new Uint16Array(0);
  private firstInsulinYear: Uint16Array = new Uint16Array(0);
  private everNonInsulin: Uint8Array = new Uint8Array(0);
  private readonly byYear = new Map<number, Uint16Array>();

  add(
    pid: number,
    year: number,
    ageRange: AgeRange | null,
    sexCode: number,
    hasInsulin: boolean,
    hasOralNonInsulin: boolean,
    diedInYear: boolean
  ): void {
    if (pid <= 0) return;
    if (pid > MAX_DENSE_PATIENT_ID) {
      throw new Error(`NR-18-01 SMR: id_pacient=${pid} přesahuje limit ${MAX_DENSE_PATIENT_ID}`);
    }
    if (pid >= this.firstYear.length) {
      this.firstYear = grownU16(this.firstYear, pid);
      this.firstInsulinYear = grownU16(this.firstInsulinYear, pid);
      this.everNonInsulin = grownU8(this.everNonInsulin, pid);
    }
    if (this.firstYear[pid] === 0 || year < this.firstYear[pid]!) {
      this.firstYear[pid] = year;
    }
    if (hasInsulin && (this.firstInsulinYear[pid] === 0 || year < this.firstInsulinYear[pid]!)) {
      this.firstInsulinYear[pid] = year;
    }
    if (hasOralNonInsulin) this.everNonInsulin[pid] = 1;

    // Require insulin-only year >= 2015, known sex (1/2), and single-year or 85+ age matching OBY04BCR.
    if (year < 2015 || !hasInsulin || hasOralNonInsulin || !ageRange) return;
    if (sexCode !== 1 && sexCode !== 2) return;
    const ageCode =
      ageRange.from >= 85 ? 86 : ageRange.from === ageRange.to ? ageRange.from + 1 : 0;
    if (ageCode <= 0 || ageCode > 86) return;

    let packed = this.byYear.get(year);
    if (!packed) {
      packed = new Uint16Array(Math.max(this.firstYear.length, GROW_STEP));
      this.byYear.set(year, packed);
    } else if (pid >= packed.length) {
      packed = grownU16(packed, pid);
      this.byYear.set(year, packed);
    }
    packed[pid] = ageCode | (sexCode << 7) | (diedInYear ? 0x200 : 0);
  }

  rawAgeSexCells(sortedYears: readonly number[]): RawStrictMortalityAgeCell[] {
    const out: RawStrictMortalityAgeCell[] = [];
    for (const year of sortedYears) {
      if (year < 2015) continue;
      const packed = this.byYear.get(year);
      if (!packed) continue;
      const agg = new Map<string, RawStrictMortalityAgeCell>();
      const limit = Math.min(packed.length, this.firstYear.length);
      for (let pid = 1; pid < limit; pid++) {
        const val = packed[pid]!;
        if (val === 0) continue;
        if (
          !isStrictHistory(
            this.firstYear[pid]!,
            this.firstInsulinYear[pid]!,
            this.everNonInsulin[pid] === 1
          )
        ) {
          continue;
        }
        const ageKey = ageKeyFromCode(val & 0x7f);
        const sex = ((val >> 7) & 0x3) === 1 ? "male" : "female";
        const died = (val & 0x200) !== 0 ? 1 : 0;
        const k = `${ageKey}|${sex}`;
        let cell = agg.get(k);
        if (!cell) {
          cell = { year, ageKey, sex, patients: 0, observed_deaths: 0 };
          agg.set(k, cell);
        }
        cell.patients += 1;
        cell.observed_deaths += died;
      }
      out.push(...agg.values());
    }
    return out;
  }
}

type CellState = {
  year: number;
  age_band: SmrAgeBand;
  sex: NdrSexStratum;
  patients: number;
  observed: number;
  expected: number;
  supPatients: boolean;
  supObserved: boolean;
};

/**
 * Computes age- and sex-standardized mortality ratios (`SMR = O / E`) with 95% Byar Poisson CIs
 * and full primary, complementary, sex-pair, and age-band secondary `< 5` SDC suppression.
 */
export function buildMortalitySmrRows(
  rawCells: readonly RawStrictMortalityAgeCell[],
  qxByYearSexAge: ReadonlyMap<string, number>,
  baselineStartYear = 2010
): NdrMortalitySmrRow[] {
  const byKey = new Map<string, CellState>();
  const yearsSet = new Set<number>();

  const ensure = (year: number, age_band: SmrAgeBand, sex: NdrSexStratum): CellState => {
    const k = `${year}|${age_band}|${sex}`;
    let c = byKey.get(k);
    if (!c) {
      c = {
        year,
        age_band,
        sex,
        patients: 0,
        observed: 0,
        expected: 0,
        supPatients: false,
        supObserved: false,
      };
      byKey.set(k, c);
    }
    return c;
  };

  for (const cell of rawCells) {
    const qx = qxByYearSexAge.get(`${cell.year}|${cell.sex}|${cell.ageKey}`);
    if (qx === undefined) continue;
    yearsSet.add(cell.year);
    const band = smrBandOfAgeKey(cell.ageKey);
    const exp = cell.patients * qx;
    for (const b of ["all", band] as const) {
      for (const s of ["all", cell.sex] as const) {
        const dst = ensure(cell.year, b, s);
        dst.patients += cell.patients;
        dst.observed += cell.observed_deaths;
        dst.expected += exp;
      }
    }
  }

  const years = [...yearsSet].sort((a, b) => a - b);
  for (const year of years) {
    for (const band of BAND_ORDER) {
      for (const sex of SEX_ORDER) {
        const c = ensure(year, band, sex);
        c.supPatients = isSmallCell(c.patients);
        c.supObserved =
          c.supPatients || isSmallCell(c.observed) || isSmallCell(c.patients - c.observed);
      }
    }
  }

  runToFixedPoint("t1d-ndr-mortality-smr", 100, () => {
    let changed = false;
    for (const c of byKey.values()) {
      if (c.supPatients && !c.supObserved) {
        c.supObserved = true;
        changed = true;
      }
    }
    // Sibling sex pairing per (year, age_band).
    for (const year of years) {
      for (const band of BAND_ORDER) {
        const a = byKey.get(`${year}|${band}|all`)!;
        const m = byKey.get(`${year}|${band}|male`)!;
        const f = byKey.get(`${year}|${band}|female`)!;
        if (a.supPatients || m.supPatients || f.supPatients) {
          if (!m.supPatients) {
            m.supPatients = true;
            changed = true;
          }
          if (!f.supPatients) {
            f.supPatients = true;
            changed = true;
          }
        }
        if (a.supObserved || m.supObserved || f.supObserved) {
          if (!m.supObserved) {
            m.supObserved = true;
            changed = true;
          }
          if (!f.supObserved) {
            f.supObserved = true;
            changed = true;
          }
        }
      }
    }
    // Secondary suppression across the 3 age bands summing to `all` per (year, sex).
    const protectBands = (
      allCell: CellState,
      bands: readonly CellState[],
      field: "patients" | "observed",
      supKey: "supPatients" | "supObserved"
    ): boolean => {
      let local = false;
      const hidden = bands.filter((b) => b[supKey]);
      const nonZero = bands
        .filter((b) => !b[supKey] && b[field] > 0)
        .sort((x, y) => x[field] - y[field]);
      if (allCell[supKey]) {
        if (hidden.length === 0 && nonZero.length > 0) {
          nonZero[0]![supKey] = true;
          local = true;
        }
        return local;
      }
      if (hidden.length === 1) {
        const victim = nonZero[0] ?? allCell;
        victim[supKey] = true;
        return true;
      }
      if (hidden.length >= 2 && nonZero.length > 0) {
        const hiddenSum = hidden.reduce((acc, b) => acc + b[field], 0);
        if (checkPigeonholeLeak(hidden.length, bands.length, hiddenSum, 0) !== null) {
          nonZero[0]![supKey] = true;
          return true;
        }
      }
      return local;
    };
    for (const year of years) {
      for (const sex of SEX_ORDER) {
        const allCell = byKey.get(`${year}|all|${sex}`)!;
        const bands = SMR_AGE_BANDS.map((b) => byKey.get(`${year}|${b}|${sex}`)!);
        changed = protectBands(allCell, bands, "patients", "supPatients") || changed;
        changed = protectBands(allCell, bands, "observed", "supObserved") || changed;
      }
    }
    return changed;
  });

  const rows: NdrMortalitySmrRow[] = [];
  for (const year of years) {
    for (const band of BAND_ORDER) {
      for (const sex of SEX_ORDER) {
        const c = byKey.get(`${year}|${band}|${sex}`)!;
        const pat = c.supPatients ? null : c.patients;
        const obs = c.supObserved ? null : c.observed;
        const exp = c.supPatients ? null : round2(c.expected);
        const smrCi =
          obs !== null && c.expected > 0
            ? crudeRatePer100k(obs, c.expected, 1)
            : { rate: null, ci_low: null, ci_high: null };
        const flag: SuppressionFlag =
          !c.supPatients && !c.supObserved
            ? "none"
            : c.supPatients && c.supObserved
              ? "primary"
              : "partial";
        rows.push({
          year,
          age_band: band,
          sex,
          suppression_flag: flag,
          prior_history_years: Math.max(0, year - baselineStartYear),
          patients: pat,
          observed_deaths: obs,
          expected_deaths: exp,
          smr: smrCi.rate,
          smr_ci_low: smrCi.ci_low,
          smr_ci_high: smrCi.ci_high,
        });
      }
    }
  }
  return rows;
}

/** Loads optional `.local/raw/csu-oby04bcr.csv` and builds `t1d-ndr-mortality-smr` rows. */
export async function loadAndBuildMortalitySmr(
  rawDir: string,
  rawCells: readonly RawStrictMortalityAgeCell[]
): Promise<{ rowsScanned: number; years: number[]; rows: NdrMortalitySmrRow[] }> {
  const filePath = path.join(rawDir, "csu-oby04bcr.csv");
  try {
    await access(filePath);
  } catch {
    return { rowsScanned: 0, years: [], rows: [] };
  }
  if (rawCells.length === 0) return { rowsScanned: 0, years: [], rows: [] };
  const lifeTables = await loadCsuLifeTables(filePath, 2010);
  const rows = buildMortalitySmrRows(rawCells, lifeTables.qxByYearSexAge);
  return { rowsScanned: lifeTables.rowsScanned, years: lifeTables.years, rows };
}
