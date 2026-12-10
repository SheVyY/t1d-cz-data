// Longitudinal add-on non-insulin therapy among originally insulin-only NDR patients (#15).
// Tracks patients whose therapy history started as pure insulin monotherapy (insulin within 1 year
// of first NR-18-01 record and zero non-insulin antidiabetics in or before that first insulin year)
// and who remain on insulin in year Y (2015-2025), breaking out metformin, SGLT2i, GLP-1 RA, and
// other A10B classes with pre-2017 WHO ATC codes (A10BX*) and fixed combinations (A10BD*, A10AE5*).
import { runToFixedPoint } from "./fixed-point.ts";
import { isSmallCell, pct, type SuppressionFlag } from "./regions.ts";
import type { AgeRange } from "./uzis-ndr-demographics.ts";
import {
  MAX_DENSE_PATIENT_ID,
  NDR_STRICT_AGE_BANDS,
  type NdrStrictAgeBand,
} from "./uzis-ndr-strict.ts";

const BAND_ORDER: readonly NdrStrictAgeBand[] = ["all", ...NDR_STRICT_AGE_BANDS];
const GROW_STEP = 1 << 20;

export const BIT_METFORMIN = 0x08;
export const BIT_SGLT2 = 0x10;
export const BIT_GLP1 = 0x20;
export const BIT_OTHER = 0x40;
export const BIT_ANY_ADJUNCT = 0x80;

const SGLT2_LEGACY_CODES = new Set(["A10BX09", "A10BX11", "A10BX12"]);
const GLP1_LEGACY_AND_DUAL_CODES = new Set(["A10BX04", "A10BX07", "A10BX10", "A10BX16"]);
const METFORMIN_SGLT2_COMBOS = new Set(["A10BD15", "A10BD16", "A10BD20", "A10BD23"]);
const NON_METFORMIN_COMBOS = new Set(["A10BD09"]);

const METRICS = [
  "baseline_insulin_only_patients",
  "with_any_adjunct",
  "with_metformin",
  "with_sglt2",
  "with_glp1",
  "with_other_non_insulin",
] as const;
type MetricKey = (typeof METRICS)[number];
const SUBCLASSES = [
  "with_metformin",
  "with_sglt2",
  "with_glp1",
  "with_other_non_insulin",
] as const satisfies readonly MetricKey[];

export type RawAdjunctBucket = {
  year: number;
  age_band: NdrStrictAgeBand;
  baseline_insulin_only_patients: number;
  with_any_adjunct: number;
  with_metformin: number;
  with_sglt2: number;
  with_glp1: number;
  with_other_non_insulin: number;
};

export type NdrAdjunctTherapyRow = {
  year: number;
  age_band: NdrStrictAgeBand;
  suppression_flag: SuppressionFlag;
  baseline_insulin_only_patients: number | null;
  with_any_adjunct: number | null;
  with_metformin: number | null;
  with_sglt2: number | null;
  with_glp1: number | null;
  with_other_non_insulin: number | null;
  pct_any_adjunct: number | null;
  pct_metformin: number | null;
  pct_sglt2: number | null;
  pct_glp1: number | null;
};

/**
 * Classifies a comma-separated `DM_antidiabetika_seznam` string into adjunct therapy class bits.
 * Includes pre-2017 WHO ATC codes (`A10BX04/07/10` GLP-1 RA, `A10BX09/11/12` SGLT2i), dual GIP/GLP-1
 * (`A10BX16`), basal+GLP-1 fixed combos (`A10AE5*`), and oral fixed combinations (`A10BD*`).
 */
export function classifyAdjunctAtc(raw: string): number {
  let mask = 0;
  for (const part of raw.split(",")) {
    const c = part.trim().toUpperCase();
    if (!c) continue;
    if (c.startsWith("A10AE5")) {
      mask |= BIT_ANY_ADJUNCT | BIT_GLP1;
    } else if (c.startsWith("A10BA")) {
      mask |= BIT_ANY_ADJUNCT | BIT_METFORMIN;
    } else if (c.startsWith("A10BK") || SGLT2_LEGACY_CODES.has(c)) {
      mask |= BIT_ANY_ADJUNCT | BIT_SGLT2;
    } else if (c.startsWith("A10BJ") || GLP1_LEGACY_AND_DUAL_CODES.has(c)) {
      mask |= BIT_ANY_ADJUNCT | BIT_GLP1;
    } else if (c.startsWith("A10BD")) {
      mask |= BIT_ANY_ADJUNCT;
      if (METFORMIN_SGLT2_COMBOS.has(c)) {
        mask |= BIT_METFORMIN | BIT_SGLT2;
      } else if (NON_METFORMIN_COMBOS.has(c)) {
        mask |= BIT_OTHER;
      } else {
        mask |= BIT_METFORMIN | BIT_OTHER;
      }
    } else if (c.startsWith("A10B")) {
      mask |= BIT_ANY_ADJUNCT | BIT_OTHER;
    }
  }
  return mask;
}

function ageSlotOf(ageRange: AgeRange | null): number {
  if (!ageRange) return 4;
  if (ageRange.to <= 19) return 0;
  if (ageRange.from >= 20 && ageRange.to <= 39) return 1;
  if (ageRange.from >= 40 && ageRange.to <= 59) return 2;
  if (ageRange.from >= 60) return 3;
  return 4;
}

function grownU16(arr: Uint16Array, pid: number): Uint16Array {
  const next = new Uint16Array(Math.ceil((pid + 1) / GROW_STEP) * GROW_STEP);
  next.set(arr);
  return next;
}

function grownU8(arr: Uint8Array, pid: number): Uint8Array {
  const next = new Uint8Array(Math.ceil((pid + 1) / GROW_STEP) * GROW_STEP);
  next.set(arr);
  return next;
}

/**
 * Single-pass streaming accumulator for `t1d-ndr-adjunct-therapy`. Packs each insulin-treated
 * patient-year (from 2015 onward) into one byte: bits 0..2 = age slot + 1, bits 3..7 = ATC classes.
 */
export class AdjunctTherapyAccumulator {
  private firstYear: Uint16Array = new Uint16Array(0);
  private firstInsulinYear: Uint16Array = new Uint16Array(0);
  private firstNonInsulinYear: Uint16Array = new Uint16Array(0);
  private readonly byYear = new Map<number, Uint8Array>();

  add(
    pid: number,
    year: number,
    ageRange: AgeRange | null,
    rawAtc: string,
    hasInsulin: boolean,
    hasOralNonInsulin: boolean
  ): void {
    if (pid <= 0) return;
    if (pid > MAX_DENSE_PATIENT_ID) {
      throw new Error(
        `NR-18-01 adjunct: id_pacient=${pid} přesahuje limit ${MAX_DENSE_PATIENT_ID}`
      );
    }
    if (pid >= this.firstYear.length) {
      this.firstYear = grownU16(this.firstYear, pid);
      this.firstInsulinYear = grownU16(this.firstInsulinYear, pid);
      this.firstNonInsulinYear = grownU16(this.firstNonInsulinYear, pid);
    }
    if (this.firstYear[pid] === 0 || year < this.firstYear[pid]!) {
      this.firstYear[pid] = year;
    }
    if (hasInsulin && (this.firstInsulinYear[pid] === 0 || year < this.firstInsulinYear[pid]!)) {
      this.firstInsulinYear[pid] = year;
    }
    if (
      hasOralNonInsulin &&
      (this.firstNonInsulinYear[pid] === 0 || year < this.firstNonInsulinYear[pid]!)
    ) {
      this.firstNonInsulinYear[pid] = year;
    }
    if (!hasInsulin || year < 2015) return;

    const mask = hasOralNonInsulin ? classifyAdjunctAtc(rawAtc) : 0;
    let packed = this.byYear.get(year);
    if (!packed) {
      packed = new Uint8Array(Math.max(this.firstYear.length, GROW_STEP));
      this.byYear.set(year, packed);
    } else if (pid >= packed.length) {
      packed = grownU8(packed, pid);
      this.byYear.set(year, packed);
    }
    packed[pid] = (ageSlotOf(ageRange) + 1) | mask;
  }

  rawRows(sortedYears: readonly number[]): RawAdjunctBucket[] {
    const out: RawAdjunctBucket[] = [];
    for (const year of sortedYears) {
      if (year < 2015) continue;
      const packed = this.byYear.get(year);
      if (!packed) continue;
      const buckets = new Map<NdrStrictAgeBand, RawAdjunctBucket>();
      for (const band of BAND_ORDER) {
        buckets.set(band, {
          year,
          age_band: band,
          baseline_insulin_only_patients: 0,
          with_any_adjunct: 0,
          with_metformin: 0,
          with_sglt2: 0,
          with_glp1: 0,
          with_other_non_insulin: 0,
        });
      }
      const limit = Math.min(packed.length, this.firstYear.length);
      for (let pid = 1; pid < limit; pid++) {
        const val = packed[pid]!;
        if (val === 0) continue;
        const fy = this.firstYear[pid]!;
        const fiy = this.firstInsulinYear[pid]!;
        const fny = this.firstNonInsulinYear[pid]!;
        // Must begin strictly on insulin monotherapy within 1 year of first register entry.
        if (fiy === 0 || fiy - fy > 1) continue;
        if (fny !== 0 && fny <= fiy) continue;

        const slot = (val & 0x07) - 1;
        const targets: NdrStrictAgeBand[] =
          slot >= 0 && slot < NDR_STRICT_AGE_BANDS.length
            ? ["all", NDR_STRICT_AGE_BANDS[slot]!]
            : ["all"];
        for (const band of targets) {
          const b = buckets.get(band)!;
          b.baseline_insulin_only_patients += 1;
          if (val & BIT_ANY_ADJUNCT) b.with_any_adjunct += 1;
          if (val & BIT_METFORMIN) b.with_metformin += 1;
          if (val & BIT_SGLT2) b.with_sglt2 += 1;
          if (val & BIT_GLP1) b.with_glp1 += 1;
          if (val & BIT_OTHER) b.with_other_non_insulin += 1;
        }
      }
      for (const band of BAND_ORDER) out.push(buckets.get(band)!);
    }
    return out;
  }

  finalize(sortedYears: readonly number[]): NdrAdjunctTherapyRow[] {
    return finalizeAdjunctTherapyRows(this.rawRows(sortedYears));
  }
}

type CellState = { raw: RawAdjunctBucket; sup: Record<MetricKey, boolean>; prim: boolean };

/** Applies primary, complementary, unknown-age residual, and age-band secondary `< 5` SDC. */
export function finalizeAdjunctTherapyRows(
  raw: readonly RawAdjunctBucket[]
): NdrAdjunctTherapyRow[] {
  const byKey = new Map<string, CellState>();
  const yearsSet = new Set<number>();
  for (const r of raw) {
    yearsSet.add(r.year);
    const sup: Record<MetricKey, boolean> = {
      baseline_insulin_only_patients: isSmallCell(r.baseline_insulin_only_patients),
      with_any_adjunct:
        isSmallCell(r.with_any_adjunct) ||
        isSmallCell(r.baseline_insulin_only_patients - r.with_any_adjunct),
      with_metformin:
        isSmallCell(r.with_metformin) ||
        isSmallCell(r.with_any_adjunct - r.with_metformin) ||
        isSmallCell(r.baseline_insulin_only_patients - r.with_metformin),
      with_sglt2:
        isSmallCell(r.with_sglt2) ||
        isSmallCell(r.with_any_adjunct - r.with_sglt2) ||
        isSmallCell(r.baseline_insulin_only_patients - r.with_sglt2),
      with_glp1:
        isSmallCell(r.with_glp1) ||
        isSmallCell(r.with_any_adjunct - r.with_glp1) ||
        isSmallCell(r.baseline_insulin_only_patients - r.with_glp1),
      with_other_non_insulin:
        isSmallCell(r.with_other_non_insulin) ||
        isSmallCell(r.with_any_adjunct - r.with_other_non_insulin) ||
        isSmallCell(r.baseline_insulin_only_patients - r.with_other_non_insulin),
    };
    const prim = Object.values(sup).some(Boolean);
    byKey.set(`${r.year}|${r.age_band}`, { raw: r, sup, prim });
  }

  const years = [...yearsSet].sort((a, b) => a - b);
  runToFixedPoint("t1d-ndr-adjunct-therapy", 100, () => {
    let changed = false;
    // Hierarchy: hidden baseline hides all subsets; hidden with_any_adjunct hides all 4 subclasses.
    for (const c of byKey.values()) {
      if (c.sup.baseline_insulin_only_patients) {
        for (const mk of METRICS) {
          if (!c.sup[mk]) {
            c.sup[mk] = true;
            changed = true;
          }
        }
      } else if (c.sup.with_any_adjunct) {
        for (const sc of SUBCLASSES) {
          if (!c.sup[sc]) {
            c.sup[sc] = true;
            changed = true;
          }
        }
      }
    }
    // Age-band sum protection per year: unknown-age residual + secondary suppression against `all`.
    for (const year of years) {
      const allCell = byKey.get(`${year}|all`);
      const bands = NDR_STRICT_AGE_BANDS.map((b) => byKey.get(`${year}|${b}`)).filter(
        (c): c is CellState => c !== undefined
      );
      if (!allCell || bands.length === 0) continue;
      for (const mk of METRICS) {
        const bandSum = bands.reduce((acc, c) => acc + c.raw[mk], 0);
        if (isSmallCell(allCell.raw[mk] - bandSum)) {
          for (const b of bands) {
            if (!b.sup[mk]) {
              b.sup[mk] = true;
              changed = true;
            }
          }
        }
        if (!allCell.sup[mk]) {
          const hidden = bands.filter((b) => b.sup[mk]);
          if (hidden.length === 1) {
            const candidate = bands
              .filter((b) => !b.sup[mk] && b.raw[mk] > 0)
              .sort((a, b) => a.raw[mk] - b.raw[mk])[0];
            if (candidate) {
              candidate.sup[mk] = true;
              changed = true;
            }
          }
        }
      }
    }
    return changed;
  });

  const rows: NdrAdjunctTherapyRow[] = [];
  for (const year of years) {
    for (const band of BAND_ORDER) {
      const c = byKey.get(`${year}|${band}`);
      if (!c) continue;
      const val = (mk: MetricKey): number | null => (c.sup[mk] ? null : c.raw[mk]);
      const base = val("baseline_insulin_only_patients");
      const any = val("with_any_adjunct");
      const met = val("with_metformin");
      const sglt2 = val("with_sglt2");
      const glp1 = val("with_glp1");
      const other = val("with_other_non_insulin");
      const anySup = Object.values(c.sup).some(Boolean);
      const allSup = Object.values(c.sup).every(Boolean);
      const flag: SuppressionFlag = !anySup
        ? "none"
        : allSup
          ? c.prim
            ? "primary"
            : "secondary"
          : "partial";
      rows.push({
        year,
        age_band: band,
        suppression_flag: flag,
        baseline_insulin_only_patients: base,
        with_any_adjunct: any,
        with_metformin: met,
        with_sglt2: sglt2,
        with_glp1: glp1,
        with_other_non_insulin: other,
        pct_any_adjunct: base !== null && any !== null ? pct(any, base) : null,
        pct_metformin: base !== null && met !== null ? pct(met, base) : null,
        pct_sglt2: base !== null && sglt2 !== null ? pct(sglt2, base) : null,
        pct_glp1: base !== null && glp1 !== null ? pct(glp1, base) : null,
      });
    }
  }
  return rows;
}
