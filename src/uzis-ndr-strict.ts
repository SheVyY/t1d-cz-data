// Strict insulin-only cohort of UZIS NDR (NR-18-01): an estimate of type 1 diabetes from therapy
// history, because the register has no type 1 / type 2 split. A person counts in year Y when the
// record in Y is insulin-only, no non-insulin antidiabetic appears in ANY year of the file, and
// insulin starts within one year of the first record. Earlier years change with every release.
import { runToFixedPoint } from "./fixed-point.ts";
import { isSmallCell, pct, type SuppressionFlag } from "./regions.ts";
import { checkPigeonholeLeak } from "./sdc.ts";
import type { AgeRange, NdrSexStratum } from "./uzis-ndr-demographics.ts";

export const NDR_STRICT_AGE_BANDS = ["0-19", "20-39", "40-59", "60+"] as const;
export type NdrStrictAgeBand = "all" | (typeof NDR_STRICT_AGE_BANDS)[number];

const BAND_ORDER: readonly NdrStrictAgeBand[] = ["all", ...NDR_STRICT_AGE_BANDS];
const SEX_ORDER: readonly NdrSexStratum[] = ["all", "male", "female"];
const COUNT_COLS = ["patients", "insulin_only_patients", "all_dm_patients"] as const;

/**
 * Band subsets (indexes into `BAND_ORDER`) whose sums are public in `t1d-ndr-trends`: insulin-only
 * 0-39 and all ages, and all diabetes records aged 0-19. One hidden band inside such a subset would
 * be recoverable, so it never stays hidden alone. The strict count has no public subtotal.
 */
const NESTED_BAND_SUBSETS: Record<(typeof COUNT_COLS)[number], readonly (readonly number[])[]> = {
  patients: [],
  insulin_only_patients: [
    [1, 2],
    [3, 4],
  ],
  all_dm_patients: [[2, 3, 4]],
};

export type RawStrictBucket = {
  year: number;
  age_band: NdrStrictAgeBand;
  sex: NdrSexStratum;
  patients: number;
  insulin_only_patients: number;
  all_dm_patients: number;
};

export type NdrStrictInsulinOnlyRow = {
  year: number;
  age_band: NdrStrictAgeBand;
  sex: NdrSexStratum;
  suppression_flag: SuppressionFlag;
  patients: number | null;
  all_dm_patients: number | null;
  share_of_all_dm_pct: number | null;
  insulin_only_patients: number | null;
  prior_history_years: number;
};

// Stream strata: 4 age bands + unknown age, each for male, female and unknown sex.
const UNKNOWN_BAND = 4;
const SEX_SLOTS = 3;
const STRATA = (UNKNOWN_BAND + 1) * SEX_SLOTS;
const GROW_STEP = 1 << 20;

/**
 * Per-patient state is indexed directly by `id_pacient` (dense ids 1..2.77M in the 2025 file),
 * which keeps 16M rows at about 60 MB of typed arrays. Sparse ids above this bound would need a
 * keyed store, so the build stops instead of allocating gigabytes.
 */
export const MAX_DENSE_PATIENT_ID = (1 << 24) - 1;

/** Therapy-history rule: never a non-insulin drug and insulin within one year of the first record. */
export function isStrictHistory(
  firstYear: number,
  firstInsulinYear: number,
  everNonInsulin: boolean
): boolean {
  return !everNonInsulin && firstInsulinYear > 0 && firstInsulinYear - firstYear <= 1;
}

function strictBandSlot(ageRange: AgeRange | null): number {
  if (!ageRange) return UNKNOWN_BAND;
  if (ageRange.to <= 19) return 0;
  if (ageRange.from >= 20 && ageRange.to <= 39) return 1;
  if (ageRange.from >= 40 && ageRange.to <= 59) return 2;
  if (ageRange.from >= 60) return 3;
  return UNKNOWN_BAND;
}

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

function bump(byYear: Map<number, Int32Array>, year: number, stratum: number): void {
  let counts = byYear.get(year);
  if (!counts) {
    counts = new Int32Array(STRATA);
    byYear.set(year, counts);
  }
  counts[stratum] = counts[stratum]! + 1;
}

/**
 * Streaming accumulator hooked into the single NDR pass. The cohort of a year depends on the
 * whole history of each person, so it keeps one byte per insulin-only patient-year and three
 * small per-patient fields, and decides membership only in `finalize()`.
 */
export class StrictInsulinOnlyAccumulator {
  private firstYear: Uint16Array = new Uint16Array(0);
  private firstInsulinYear: Uint16Array = new Uint16Array(0);
  private everNonInsulin: Uint8Array = new Uint8Array(0);
  // year -> per-patient stratum code of the insulin-only record (0 = no such record).
  private readonly insulinOnlyStratum = new Map<number, Uint8Array>();
  private readonly allDm = new Map<number, Int32Array>();
  private readonly insulinOnly = new Map<number, Int32Array>();

  add(
    pid: number,
    year: number,
    ageRange: AgeRange | null,
    sexCode: number,
    hasInsulin: boolean,
    hasNonInsulin: boolean
  ): void {
    const stratum =
      strictBandSlot(ageRange) * SEX_SLOTS + (sexCode === 1 ? 0 : sexCode === 2 ? 1 : 2);
    bump(this.allDm, year, stratum);
    const insulinOnly = hasInsulin && !hasNonInsulin;
    if (insulinOnly) bump(this.insulinOnly, year, stratum);

    // A record without a patient id stays in both denominators but cannot be followed over time.
    if (pid <= 0) return;
    if (pid > MAX_DENSE_PATIENT_ID) {
      throw new Error(
        `NDR NR-18-01: id_pacient ${pid} překračuje ${MAX_DENSE_PATIENT_ID}; identifikátory už nejsou souvislé a přísná kohorta potřebuje jiné úložiště.`
      );
    }
    if (pid >= this.firstYear.length) {
      this.firstYear = grownU16(this.firstYear, pid);
      this.firstInsulinYear = grownU16(this.firstInsulinYear, pid);
      this.everNonInsulin = grownU8(this.everNonInsulin, pid);
    }
    const first = this.firstYear[pid]!;
    if (first === 0 || year < first) this.firstYear[pid] = year;
    if (hasInsulin) {
      const firstInsulin = this.firstInsulinYear[pid]!;
      if (firstInsulin === 0 || year < firstInsulin) this.firstInsulinYear[pid] = year;
    }
    if (hasNonInsulin) this.everNonInsulin[pid] = 1;
    if (insulinOnly) {
      let codes = this.insulinOnlyStratum.get(year);
      if (!codes || pid >= codes.length) {
        codes = grownU8(codes ?? new Uint8Array(0), pid);
        this.insulinOnlyStratum.set(year, codes);
      }
      codes[pid] = stratum + 1;
    }
  }

  /** Suppressed rows of `t1d-ndr-strict-insulin-only`. */
  finalize(): NdrStrictInsulinOnlyRow[] {
    return finalizeStrictInsulinOnlyRows(this.rawRows());
  }

  /** Unsuppressed counts per year, band and sex; the sex split audits them across tables (#258). */
  rawRows(): RawStrictBucket[] {
    const raw: RawStrictBucket[] = [];
    for (const year of [...this.allDm.keys()].sort((a, b) => a - b)) {
      const strict = new Int32Array(STRATA);
      const codes = this.insulinOnlyStratum.get(year) ?? new Uint8Array(0);
      for (let pid = 1; pid < codes.length; pid++) {
        const code = codes[pid]!;
        if (code === 0) continue;
        const strictHistory = isStrictHistory(
          this.firstYear[pid]!,
          this.firstInsulinYear[pid]!,
          this.everNonInsulin[pid] === 1
        );
        if (strictHistory) strict[code - 1] = strict[code - 1]! + 1;
      }
      const insulinOnly = this.insulinOnly.get(year) ?? new Int32Array(STRATA);
      const allDm = this.allDm.get(year)!;
      BAND_ORDER.forEach((age_band, b) => {
        SEX_ORDER.forEach((sex, s) => {
          // Index 0 is the `all` margin: it also takes records with unknown age or sex.
          const sum = (counts: Int32Array): number => {
            let total = 0;
            for (let slot = 0; slot < STRATA; slot++) {
              const bandOk = b === 0 || Math.floor(slot / SEX_SLOTS) === b - 1;
              const sexOk = s === 0 || slot % SEX_SLOTS === s - 1;
              if (bandOk && sexOk) total += counts[slot]!;
            }
            return total;
          };
          raw.push({
            year,
            age_band,
            sex,
            patients: sum(strict),
            insulin_only_patients: sum(insulinOnly),
            all_dm_patients: sum(allDm),
          });
        });
      });
    }
    return raw;
  }
}

type Cell = { raw: number; hidden: boolean };
type Line = { parts: Cell[]; total: Cell | null; residual: number; hideAllParts: boolean };

/**
 * Protects one additive relation (`sum(parts) + residual = total`). A single hidden value could be
 * recomputed from the others, so a second one is hidden: the smallest visible non-zero part, or the
 * total when no such part exists. Sex relations hide both sexes, as in `t1d-ndr-age-sex-tech`.
 */
function protectLine({ parts, total, residual, hideAllParts }: Line): boolean {
  const smallResidual = isSmallCell(residual) ? 1 : 0;
  const hiddenParts = parts.filter((c) => c.hidden);
  const hiddenCount = hiddenParts.length + (total?.hidden ? 1 : 0) + smallResidual;
  if (hiddenCount === 0) return false;
  const visible = parts.filter((c) => !c.hidden).sort((a, b) => a.raw - b.raw);
  const nonZero = visible.filter((c) => c.raw > 0);
  if (hideAllParts && nonZero.length > 0) {
    for (const c of nonZero) c.hidden = true;
    return true;
  }
  if (hiddenCount === 1) {
    const victim = nonZero[0] ?? (total && !total.hidden ? total : visible[0]);
    if (!victim) return false;
    victim.hidden = true;
    return true;
  }
  // With a known sum, several hidden values that add up to very little are all exposed as < 5.
  if (total?.hidden || nonZero.length === 0) return false;
  const hiddenSum = hiddenParts.reduce((acc, c) => acc + c.raw, 0) + smallResidual * residual;
  const leak = checkPigeonholeLeak(
    hiddenParts.length + smallResidual,
    parts.length + smallResidual,
    hiddenSum,
    0
  );
  if (leak === null) return false;
  nonZero[0]!.hidden = true;
  return true;
}

/**
 * Applies `< 5` disclosure control to the `(year, age_band, sex)` grid of the three nested counts
 * (`patients <= insulin_only_patients <= all_dm_patients`): values 1-4, differences 1-4 between
 * the nested counts, the age-band and sex relations (including records with unknown age or sex)
 * and the share, which is published only when both of its counts are.
 * Strata without any record are not emitted.
 */
export function finalizeStrictInsulinOnlyRows(
  rawRows: readonly RawStrictBucket[]
): NdrStrictInsulinOnlyRow[] {
  const firstYear = rawRows.reduce((min, r) => Math.min(min, r.year), Number.POSITIVE_INFINITY);
  const byYear = new Map<number, Map<string, RawStrictBucket>>();
  for (const r of rawRows) {
    const m = byYear.get(r.year) ?? new Map<string, RawStrictBucket>();
    m.set(`${r.age_band}|${r.sex}`, r);
    byYear.set(r.year, m);
  }

  const out: NdrStrictInsulinOnlyRow[] = [];
  for (const [year, rows] of [...byYear].sort((a, b) => a[0] - b[0])) {
    const rawAt = (b: number, s: number): RawStrictBucket | undefined =>
      rows.get(`${BAND_ORDER[b]}|${SEX_ORDER[s]}`);
    const grids = COUNT_COLS.map((col) =>
      BAND_ORDER.map((_, b) =>
        SEX_ORDER.map((_, s): Cell => {
          const r = rawAt(b, s);
          if (!r) return { raw: 0, hidden: false };
          // A difference of 1-4 between nested counts is a small group too. The count that is
          // new in this table is hidden; `insulin_only_patients` is public in other tables.
          const nestedSmall =
            col === "patients"
              ? isSmallCell(r.insulin_only_patients - r.patients) ||
                isSmallCell(r.all_dm_patients - r.patients)
              : col === "all_dm_patients" &&
                isSmallCell(r.all_dm_patients - r.insulin_only_patients);
          return { raw: r[col], hidden: isSmallCell(r[col]) || nestedSmall };
        })
      )
    );

    grids.forEach((g, colIdx) => {
      const col = COUNT_COLS[colIdx]!;
      const subsets = NESTED_BAND_SUBSETS[col];
      const lines: Line[] = [];
      for (let s = 0; s < SEX_ORDER.length; s++) {
        const bands = [1, 2, 3, 4].map((b) => g[b]![s]!);
        const total = g[0]![s]!;
        const residual = total.raw - bands.reduce((acc, c) => acc + c.raw, 0);
        lines.push({ parts: bands, total, residual, hideAllParts: false });
        for (const subset of subsets) {
          const parts = subset.map((b) => g[b]![s]!);
          lines.push({ parts, total: null, residual: 0, hideAllParts: false });
        }
      }
      for (let b = 0; b < BAND_ORDER.length; b++) {
        const [total, male, female] = g[b] as [Cell, Cell, Cell];
        const residual = total.raw - male.raw - female.raw;
        lines.push({ parts: [male, female], total, residual, hideAllParts: true });
      }
      runToFixedPoint("uzis-ndr-strict", 64, () => {
        let changed = false;
        for (const line of lines) changed = protectLine(line) || changed;
        return changed;
      });
    });

    BAND_ORDER.forEach((age_band, b) => {
      SEX_ORDER.forEach((sex, s) => {
        const r = rawAt(b, s);
        if (!r || r.all_dm_patients === 0) return;
        const [patients, insulinOnly, allDm] = grids.map((g) => {
          const cell = g[b]![s]!;
          return cell.hidden ? null : cell.raw;
        }) as [number | null, number | null, number | null];
        out.push({
          year,
          age_band,
          sex,
          suppression_flag:
            patients === null
              ? "primary"
              : insulinOnly === null || allDm === null
                ? "partial"
                : "none",
          patients,
          all_dm_patients: allDm,
          share_of_all_dm_pct: patients === null || allDm === null ? null : pct(patients, allDm),
          insulin_only_patients: insulinOnly,
          prior_history_years: year - firstYear,
        });
      });
    });
  }
  return out;
}
