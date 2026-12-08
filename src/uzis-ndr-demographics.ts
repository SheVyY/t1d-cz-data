// Age-band x sex stratification of insulin-only diabetes technology adoption in UZIS NDR
// (NR-18-01, 2018-2025): tracks rtCGM, FGM, any sensor, insulin pump, and Pump + rtCGM
// (hybrid closed-loop / AID proxy) with strict < 5 primary, complementary, overlap, and
// sibling-sex secondary Statistical Disclosure Control (SDC).
import { runToFixedPoint } from "./fixed-point.ts";
import { isSmallCell, pct, type SuppressionFlag } from "./regions.ts";
import type { AgeRange, NdrSexStratum } from "./uzis-ndr-types.ts";

export type { AgeRange, NdrSexStratum };

export type NdrAgeBand = "0-19" | "20-29" | "30-39" | "40-49" | "50-59" | "60+";

export const NDR_AGE_BANDS: readonly NdrAgeBand[] = [
  "0-19",
  "20-29",
  "30-39",
  "40-49",
  "50-59",
  "60+",
];

/**
 * Nested age-band partitions exposed by summing or differencing national totals in `t1d-ndr-trends`
 * (`youth_0_19_insulin_only`, `insulin_only_0_39`, `insulin_only_all`). Secondary suppression must
 * never leave exactly one suppressed age band inside any of these subsets (#125).
 */
export const AGE_BAND_SDC_PARTITIONS: readonly (readonly NdrAgeBand[])[] = [
  ["20-29", "30-39"],
  ["40-49", "50-59", "60+"],
  ["0-19", "20-29", "30-39"],
  NDR_AGE_BANDS,
];

const SEX_ORDER: Record<NdrSexStratum, number> = { all: 0, male: 1, female: 2 };
const BAND_ORDER: Record<NdrAgeBand, number> = {
  "0-19": 0,
  "20-29": 1,
  "30-39": 2,
  "40-49": 3,
  "50-59": 4,
  "60+": 5,
};

export type NdrAgeSexTechRow = {
  year: number;
  age_band: NdrAgeBand;
  sex: NdrSexStratum;
  suppression_flag: SuppressionFlag;
  patients: number | null;
  with_cgm: number | null;
  with_fgm: number | null;
  with_any_sensor: number | null;
  with_pump: number | null;
  with_pump_and_cgm: number | null;
  pct_cgm: number | null;
  pct_fgm: number | null;
  pct_any_sensor: number | null;
  pct_pump: number | null;
  pct_pump_and_cgm: number | null;
  pct_cgm_among_pump: number | null;
};

/** Unsuppressed counts of one `t1d-ndr-age-sex-tech` row. */
export type RawAgeSexTechBucket = {
  year: number;
  age_band: NdrAgeBand;
  sex: NdrSexStratum;
  patients: number;
  with_cgm: number;
  with_fgm: number;
  with_any_sensor: number;
  with_pump: number;
  with_pump_and_cgm: number;
};

const METRIC_COLS = [
  "with_cgm",
  "with_fgm",
  "with_any_sensor",
  "with_pump",
  "with_pump_and_cgm",
] as const;

/** Maps an NZIS age range (single-year or 5-year) to one of the 6 canonical analytical age bands. */
export function mapAgeRangeToBand(ageRange: AgeRange | null): NdrAgeBand | null {
  if (!ageRange) return null;
  if (ageRange.to <= 19) return "0-19";
  if (ageRange.from >= 20 && ageRange.to <= 29) return "20-29";
  if (ageRange.from >= 30 && ageRange.to <= 39) return "30-39";
  if (ageRange.from >= 40 && ageRange.to <= 49) return "40-49";
  if (ageRange.from >= 50 && ageRange.to <= 59) return "50-59";
  if (ageRange.from >= 60) return "60+";
  return null;
}

/** Streaming accumulator for NDR age-band x sex insulin-only technology counts (2018+). */
export class AgeSexTechAccumulator {
  private readonly buckets = new Map<string, RawAgeSexTechBucket>();

  add(
    year: number,
    ageRange: AgeRange | null,
    sexCode: number,
    flags: { pump: boolean; cgm: boolean; fgm: boolean }
  ): void {
    if (year < 2018) return;
    const band = mapAgeRangeToBand(ageRange);
    if (!band) return;

    const targetSexes: NdrSexStratum[] =
      sexCode === 1 ? ["all", "male"] : sexCode === 2 ? ["all", "female"] : ["all"];
    const anySensor = flags.cgm || flags.fgm;
    const pumpAndCgm = flags.pump && flags.cgm;

    for (const sex of targetSexes) {
      const key = `${year}|${band}|${sex}`;
      let b = this.buckets.get(key);
      if (!b) {
        b = {
          year,
          age_band: band,
          sex,
          patients: 0,
          with_cgm: 0,
          with_fgm: 0,
          with_any_sensor: 0,
          with_pump: 0,
          with_pump_and_cgm: 0,
        };
        this.buckets.set(key, b);
      }
      b.patients += 1;
      if (flags.cgm) b.with_cgm += 1;
      if (flags.fgm) b.with_fgm += 1;
      if (anySensor) b.with_any_sensor += 1;
      if (flags.pump) b.with_pump += 1;
      if (pumpAndCgm) b.with_pump_and_cgm += 1;
    }
  }

  finalize(): NdrAgeSexTechRow[] {
    return finalizeAgeSexTechRows([...this.buckets.values()]);
  }

  /** Unsuppressed buckets; the sex split audits its links against them (#258). */
  rawRows(): readonly RawAgeSexTechBucket[] {
    return [...this.buckets.values()];
  }
}

function recomputeDerived(row: NdrAgeSexTechRow): void {
  if (row.patients === null) {
    row.suppression_flag = "primary";
    row.with_cgm =
      row.with_fgm =
      row.with_any_sensor =
      row.with_pump =
      row.with_pump_and_cgm =
      row.pct_cgm =
      row.pct_fgm =
      row.pct_any_sensor =
      row.pct_pump =
      row.pct_pump_and_cgm =
      row.pct_cgm_among_pump =
        null;
    return;
  }
  row.pct_cgm = row.with_cgm === null ? null : pct(row.with_cgm, row.patients);
  row.pct_fgm = row.with_fgm === null ? null : pct(row.with_fgm, row.patients);
  row.pct_any_sensor = row.with_any_sensor === null ? null : pct(row.with_any_sensor, row.patients);
  row.pct_pump = row.with_pump === null ? null : pct(row.with_pump, row.patients);
  row.pct_pump_and_cgm =
    row.with_pump_and_cgm === null ? null : pct(row.with_pump_and_cgm, row.patients);
  row.pct_cgm_among_pump =
    row.with_pump !== null && row.with_pump > 0 && row.with_pump_and_cgm !== null
      ? pct(row.with_pump_and_cgm, row.with_pump)
      : null;

  const anyMetricSuppressed = METRIC_COLS.some((c) => row[c] === null);
  row.suppression_flag = anyMetricSuppressed ? "partial" : "none";
}

function suppressRowWithinCell(raw: RawAgeSexTechBucket): NdrAgeSexTechRow {
  if (isSmallCell(raw.patients)) {
    return {
      year: raw.year,
      age_band: raw.age_band,
      sex: raw.sex,
      suppression_flag: "primary",
      patients: null,
      with_cgm: null,
      with_fgm: null,
      with_any_sensor: null,
      with_pump: null,
      with_pump_and_cgm: null,
      pct_cgm: null,
      pct_fgm: null,
      pct_any_sensor: null,
      pct_pump: null,
      pct_pump_and_cgm: null,
      pct_cgm_among_pump: null,
    };
  }

  const check = (val: number) => isSmallCell(val) || isSmallCell(raw.patients - val);
  let with_cgm: number | null = check(raw.with_cgm) ? null : raw.with_cgm;
  let with_fgm: number | null = check(raw.with_fgm) ? null : raw.with_fgm;
  const with_any_sensor: number | null = check(raw.with_any_sensor) ? null : raw.with_any_sensor;
  const with_pump: number | null = check(raw.with_pump) ? null : raw.with_pump;
  let with_pump_and_cgm: number | null = check(raw.with_pump_and_cgm)
    ? null
    : raw.with_pump_and_cgm;

  // Dual-sensor switcher overlap & single-sensor residual guards (1..4).
  if (with_cgm !== null && with_fgm !== null && with_any_sensor !== null) {
    const overlap = with_cgm + with_fgm - with_any_sensor;
    if (isSmallCell(overlap)) {
      if (with_fgm <= with_cgm) with_fgm = null;
      else with_cgm = null;
    }
  }
  if (with_any_sensor !== null && with_cgm !== null && isSmallCell(with_any_sensor - with_cgm)) {
    with_cgm = null;
  }
  if (with_any_sensor !== null && with_fgm !== null && isSmallCell(with_any_sensor - with_fgm)) {
    with_fgm = null;
  }

  // Pump-without-CGM, CGM-without-pump, and sensor-without-AID nested difference guards (1..4).
  if (with_pump !== null && with_pump_and_cgm !== null) {
    if (isSmallCell(with_pump - with_pump_and_cgm)) {
      with_pump_and_cgm = null;
    }
  }
  if (with_cgm !== null && with_pump_and_cgm !== null) {
    if (isSmallCell(with_cgm - with_pump_and_cgm)) {
      with_pump_and_cgm = null;
    }
  }
  if (with_any_sensor !== null && with_pump_and_cgm !== null) {
    if (isSmallCell(with_any_sensor - with_pump_and_cgm)) {
      with_pump_and_cgm = null;
    }
  }

  const row: NdrAgeSexTechRow = {
    year: raw.year,
    age_band: raw.age_band,
    sex: raw.sex,
    suppression_flag: "none",
    patients: raw.patients,
    with_cgm,
    with_fgm,
    with_any_sensor,
    with_pump,
    with_pump_and_cgm,
    pct_cgm: null,
    pct_fgm: null,
    pct_any_sensor: null,
    pct_pump: null,
    pct_pump_and_cgm: null,
    pct_cgm_among_pump: null,
  };
  recomputeDerived(row);
  return row;
}

/**
 * Applies full `< 5` SDC across all `(year, age_band, sex)` rows, including primary,
 * complementary, dual-sensor / AID nested overlap, unknown-sex residual (`all - male - female`),
 * sibling-sex secondary suppression (`male` <-> `female`), and age-band secondary suppression
 * across `sex = "all"` so national totals in `t1d-ndr-trends` (`insulin_only_all`) cannot
 * reconstruct a single suppressed age band (#125).
 */
export function finalizeAgeSexTechRows(
  rawRows: readonly RawAgeSexTechBucket[]
): NdrAgeSexTechRow[] {
  const rows = rawRows.map(suppressRowWithinCell);

  // Group by (year, age_band) for sibling-sex guards and by year (`sex = "all"`) for age-band secondary SDC.
  const byGroup = new Map<string, Map<NdrSexStratum, NdrAgeSexTechRow>>();
  const allByYear = new Map<number, NdrAgeSexTechRow[]>();
  for (const r of rows) {
    const k = `${r.year}|${r.age_band}`;
    let m = byGroup.get(k);
    if (!m) {
      m = new Map();
      byGroup.set(k, m);
    }
    m.set(r.sex, r);
    if (r.sex === "all") {
      const list = allByYear.get(r.year) ?? [];
      list.push(r);
      allByYear.set(r.year, list);
    }
  }

  runToFixedPoint("uzis-ndr-demographics", 8, () => {
    let changed = false;

    // Step 1: Age-band column secondary suppression on `sex = "all"` against every nested
    // cohort sum/difference exposed by `t1d-ndr-trends` (`0-19`, `0-39`, `all`). Checking the
    // smallest disjoint blocks first keeps the secondary victim inside the same cohort (#125).
    for (const bandRows of allByYear.values()) {
      for (const partition of AGE_BAND_SDC_PARTITIONS) {
        const subset = bandRows.filter((r) => partition.includes(r.age_band));
        if (subset.length < 2) continue;
        if (subset.filter((r) => r.patients === null).length === 1) {
          const victim = subset
            .filter((r) => r.patients !== null)
            .sort(
              (a, b) =>
                Number(a.age_band === "0-19") - Number(b.age_band === "0-19") ||
                (a.patients ?? 0) - (b.patients ?? 0)
            )[0];
          if (victim) {
            victim.patients = null;
            recomputeDerived(victim);
            changed = true;
          }
        }
        for (const col of METRIC_COLS) {
          if (subset.filter((r) => r[col] === null).length === 1) {
            const victim = subset
              .filter((r) => r[col] !== null && r.patients !== null)
              .sort(
                (a, b) =>
                  Number(a.age_band === "0-19") - Number(b.age_band === "0-19") ||
                  (a.patients ?? 0) - (b.patients ?? 0)
              )[0];
            if (victim) {
              victim[col] = null;
              recomputeDerived(victim);
              changed = true;
            }
          }
        }
      }
    }

    // Step 2: Sibling-sex & unknown-sex residual guards within each `(year, age_band)`.
    for (const m of byGroup.values()) {
      const allRow = m.get("all");
      const maleRow = m.get("male");
      const femaleRow = m.get("female");
      if (!allRow) continue;

      const maleP = maleRow?.patients ?? 0;
      const femaleP = femaleRow?.patients ?? 0;
      const unknownP =
        allRow.patients !== null &&
        (maleRow ? maleRow.patients !== null : true) &&
        (femaleRow ? femaleRow.patients !== null : true)
          ? allRow.patients - maleP - femaleP
          : 0;
      const patientsSexLeak =
        allRow.patients === null ||
        (maleRow !== undefined && maleRow.patients === null) ||
        (femaleRow !== undefined && femaleRow.patients === null) ||
        isSmallCell(unknownP);
      if (patientsSexLeak) {
        if (maleRow && maleRow.patients !== null) {
          maleRow.patients = null;
          changed = true;
        }
        if (femaleRow && femaleRow.patients !== null) {
          femaleRow.patients = null;
          changed = true;
        }
      }

      for (const col of METRIC_COLS) {
        const aVal = allRow[col];
        const mVal = maleRow ? maleRow[col] : 0;
        const fVal = femaleRow ? femaleRow[col] : 0;
        const unknownVal = aVal !== null && mVal !== null && fVal !== null ? aVal - mVal - fVal : 0;
        const colSexLeak =
          aVal === null ||
          (maleRow !== undefined && mVal === null) ||
          (femaleRow !== undefined && fVal === null) ||
          isSmallCell(unknownVal);
        if (colSexLeak) {
          if (maleRow && maleRow[col] !== null) {
            maleRow[col] = null;
            changed = true;
          }
          if (femaleRow && femaleRow[col] !== null) {
            femaleRow[col] = null;
            changed = true;
          }
        }
      }

      for (const r of m.values()) recomputeDerived(r);
    }

    return changed;
  });

  return rows.sort(
    (a, b) =>
      a.year - b.year ||
      BAND_ORDER[a.age_band] - BAND_ORDER[b.age_band] ||
      SEX_ORDER[a.sex] - SEX_ORDER[b.sex]
  );
}

export {
  finalizeYouthOnsetRows,
  YouthOnsetAccumulator,
  type NdrYouthOnsetRow,
  type RawOnsetBucket,
} from "./uzis-ndr-onset.ts";
