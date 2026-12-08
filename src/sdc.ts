// Statistical Disclosure Control (SDC) helpers for < 5 primary, complementary,
// cross-cohort nested, dual-sensor overlap, column-wise secondary, and cross-table
// (region -> district) suppression across Czech NDR tables.
// Public suppression flags intentionally do NOT distinguish primary vs. secondary cells
// within the same partial-suppression group (Eurostat / CSU SDC rule), because labeling
// a victim cell "secondary" lets an attacker identify which cell triggered primary < 5.
import { districtName } from "./districts.ts";
import { isSmallCell, pct, type SuppressionFlag } from "./regions.ts";

export type NdrDistrictSdcRow = {
  year: number;
  region_code: string;
  region_name: string;
  district_code: string;
  district_name: string;
  cohort: "youth_0_19_insulin_only" | "insulin_only_all";
  suppression_flag: SuppressionFlag;
  patients: number | null;
  with_pump: number | null;
  with_any_sensor: number | null;
  pct_pump: number | null;
  pct_any_sensor: number | null;
};

export type NdrRegionSdcRow = {
  year: number;
  region_code: string;
  region_name: string;
  cohort: "youth_0_19_insulin_only" | "youth_0_19" | "insulin_only_0_39" | "insulin_only_all";
  suppression_flag: SuppressionFlag;
  patients: number | null;
  with_pump: number | null;
  with_cgm: number | null;
  with_fgm: number | null;
  with_any_sensor: number | null;
  pct_pump: number | null;
  pct_any_sensor: number | null;
};

export type NdrTrendSdcRow = {
  year: number;
  cohort:
    "youth_0_19_insulin_only" | "youth_0_19" | "insulin_only_0_39" | "insulin_only_all" | "all_dm";
  patients: number;
  with_insulin: number;
  with_pump: number | null;
  with_cgm: number | null;
  with_fgm: number | null;
  with_any_sensor: number | null;
  deaths_in_year: number | null;
  pct_pump: number | null;
  pct_any_sensor: number | null;
};

function recomputeDistrictFlag(row: NdrDistrictSdcRow): void {
  if (row.patients === null) {
    row.suppression_flag = "primary";
    row.with_pump = row.with_any_sensor = row.pct_pump = row.pct_any_sensor = null;
  } else if (row.with_pump === null || row.with_any_sensor === null) {
    row.suppression_flag = "partial";
  } else {
    row.suppression_flag = "none";
  }
}

function recomputeRegionFlag(row: NdrRegionSdcRow): void {
  if (row.patients === null) {
    row.suppression_flag = "primary";
    row.with_pump =
      row.with_cgm =
      row.with_fgm =
      row.with_any_sensor =
      row.pct_pump =
      row.pct_any_sensor =
        null;
  } else if (
    row.with_pump === null ||
    row.with_cgm === null ||
    row.with_fgm === null ||
    row.with_any_sensor === null
  ) {
    row.suppression_flag = "partial";
  } else {
    row.suppression_flag = "none";
  }
}

/**
 * Applies primary (`1..4`) and complementary (`patients - count` in `1..4`) small-cell
 * suppression to a single district row so neither the count nor its complement reveals < 5 people.
 */
export function applySmallCellSuppression(raw: {
  year: number;
  region_code: string;
  region_name: string;
  district_code: string;
  district_name?: string;
  cohort: "youth_0_19_insulin_only" | "insulin_only_all";
  patients: number;
  with_pump: number;
  with_any_sensor: number;
}): NdrDistrictSdcRow {
  const resolvedDistrictName = raw.district_name ?? districtName(raw.district_code);
  if (isSmallCell(raw.patients)) {
    return {
      year: raw.year,
      region_code: raw.region_code,
      region_name: raw.region_name,
      district_code: raw.district_code,
      district_name: resolvedDistrictName,
      cohort: raw.cohort,
      suppression_flag: "primary",
      patients: null,
      with_pump: null,
      with_any_sensor: null,
      pct_pump: null,
      pct_any_sensor: null,
    };
  }
  const pumpSmall = isSmallCell(raw.with_pump) || isSmallCell(raw.patients - raw.with_pump);
  const sensorSmall =
    isSmallCell(raw.with_any_sensor) || isSmallCell(raw.patients - raw.with_any_sensor);
  return {
    year: raw.year,
    region_code: raw.region_code,
    region_name: raw.region_name,
    district_code: raw.district_code,
    district_name: resolvedDistrictName,
    cohort: raw.cohort,
    suppression_flag: pumpSmall || sensorSmall ? "partial" : "none",
    patients: raw.patients,
    with_pump: pumpSmall ? null : raw.with_pump,
    with_any_sensor: sensorSmall ? null : raw.with_any_sensor,
    pct_pump: pumpSmall ? null : pct(raw.with_pump, raw.patients),
    pct_any_sensor: sensorSmall ? null : pct(raw.with_any_sensor, raw.patients),
  };
}

/**
 * Masks within-row dual-sensor overlap (`cgm + fgm - any`) and single-modality residuals
 * (`any - cgm`, `any - fgm`) whenever any falls in `1..4`.
 */
function suppressSensorResiduals(r: {
  with_cgm: number | null;
  with_fgm: number | null;
  with_any_sensor: number | null;
}): void {
  if (r.with_cgm !== null && r.with_fgm !== null && r.with_any_sensor !== null) {
    if (isSmallCell(r.with_cgm + r.with_fgm - r.with_any_sensor)) {
      if (r.with_fgm <= r.with_cgm) r.with_fgm = null;
      else r.with_cgm = null;
    }
  }
  if (
    r.with_any_sensor !== null &&
    r.with_cgm !== null &&
    isSmallCell(r.with_any_sensor - r.with_cgm)
  ) {
    r.with_cgm = null;
  }
  if (
    r.with_any_sensor !== null &&
    r.with_fgm !== null &&
    isSmallCell(r.with_any_sensor - r.with_fgm)
  ) {
    r.with_fgm = null;
  }
}

/**
 * Checks whether a group of `k >= 2` suppressed rows still leaks `< 5` bounds via the pigeonhole
 * principle (`sum <= k + 3` implies every suppressed cell is `<= 4` since zeros are never masked).
 */
export function checkPigeonholeLeak(
  hiddenCount: number,
  groupLen: number,
  hiddenVal: number,
  hiddenComp: number
): "val" | "comp" | null {
  if (hiddenCount < 2 || hiddenCount >= groupLen) return null;
  if (hiddenVal > 0 && hiddenVal <= hiddenCount + 3) return "val";
  if (hiddenComp > 0 && hiddenComp <= hiddenCount + 3) return "comp";
  return null;
}

/**
 * Enforces column-wise secondary suppression within each `(year, region_code, cohort)` group:
 * guards single-cell subtraction, pigeonhole narrow-interval leaks (`hiddenSum <= k + 3`),
 * and per-district cross-cohort subtraction (`insulin_only_all - youth_0_19_insulin_only`).
 * Flags stay opaque (`primary` / `partial` / `none`).
 */
export function applySecondaryDistrictSuppression(
  rows: NdrDistrictSdcRow[],
  rawByKey?: ReadonlyMap<string, { patients: number; with_pump: number; with_any_sensor: number }>
): NdrDistrictSdcRow[] {
  const byDist = new Map<string, Map<string, NdrDistrictSdcRow>>();
  for (const r of rows) {
    const dKey = `${r.year}|${r.district_code}`;
    const cm = byDist.get(dKey) ?? new Map<string, NdrDistrictSdcRow>();
    cm.set(r.cohort, r);
    byDist.set(dKey, cm);
  }
  for (const cm of byDist.values()) {
    const sub = cm.get("youth_0_19_insulin_only");
    const sup = cm.get("insulin_only_all");
    if (!sub || !sup) continue;
    if (
      sub.patients !== null &&
      sup.patients !== null &&
      isSmallCell(sup.patients - sub.patients)
    ) {
      sup.patients = sup.with_pump = sup.pct_pump = sup.with_any_sensor = sup.pct_any_sensor = null;
    }
    for (const [col, pctCol] of [
      ["with_pump", "pct_pump"],
      ["with_any_sensor", "pct_any_sensor"],
    ] as const) {
      if (sub[col] !== null && sup[col] !== null && isSmallCell(sup[col] - sub[col])) {
        sup[col] = sup[pctCol] = null;
      }
    }
  }

  const byGroup = new Map<string, NdrDistrictSdcRow[]>();
  for (const r of rows) {
    const key = `${r.year}|${r.region_code}|${r.cohort}`;
    const list = byGroup.get(key) ?? [];
    list.push(r);
    byGroup.set(key, list);
  }
  const out: NdrDistrictSdcRow[] = [];
  for (const group of byGroup.values()) {
    if (group.filter((r) => r.patients === null).length === 1) {
      const victim = group
        .filter((r) => r.patients !== null && r.patients > 0)
        .sort((a, b) => (a.patients ?? 0) - (b.patients ?? 0))[0];
      if (victim) victim.patients = null;
    }
    for (const [col, pctCol] of [
      ["with_pump", "pct_pump"],
      ["with_any_sensor", "pct_any_sensor"],
    ] as const) {
      const suppressVictim = (pred: (r: NdrDistrictSdcRow) => boolean) => {
        const victim = group
          .filter((r) => r[col] !== null && r.patients !== null && pred(r))
          .sort((a, b) => (a.patients ?? 0) - (b.patients ?? 0))[0];
        if (!victim) return false;
        victim[col] = victim[pctCol] = null;
        return true;
      };
      if (group.filter((r) => r[col] === null).length === 1) {
        if (!suppressVictim((r) => (r[col] ?? 0) > 0 && (r.patients ?? 0) - (r[col] ?? 0) > 0)) {
          suppressVictim((r) => (r[col] ?? 0) > 0) || suppressVictim(() => true);
        }
      }
      if (rawByKey) {
        for (let guard = 0; guard < 3; guard++) {
          const hidden = group.filter((r) => r[col] === null);
          let hiddenVal = 0;
          let hiddenComp = 0;
          for (const h of hidden) {
            const raw = rawByKey.get(`${h.year}|${h.region_code}|${h.district_code}|${h.cohort}`);
            if (raw) {
              hiddenVal += raw[col];
              hiddenComp += Math.max(0, raw.patients - raw[col]);
            }
          }
          const leak = checkPigeonholeLeak(hidden.length, group.length, hiddenVal, hiddenComp);
          if (leak === "val" && suppressVictim((r) => (r[col] ?? 0) >= 5)) continue;
          if (leak === "comp" && suppressVictim((r) => (r.patients ?? 0) - (r[col] ?? 0) >= 5))
            continue;
          break;
        }
      }
    }
    for (const r of group) recomputeDistrictFlag(r);
    out.push(...group);
  }
  return out;
}

/**
 * Cross-table disclosure guard: when a parent region is suppressed in `t1d-ndr-by-region`
 * (including `patients`, `with_pump`, or `with_any_sensor`), ensures at least two districts
 * inside that region are suppressed for the same column so summing districts cannot reconstruct
 * the suppressed regional count.
 */
export function syncDistrictSecondaryWithRegions(
  districts: NdrDistrictSdcRow[],
  regions: readonly NdrRegionSdcRow[]
): NdrDistrictSdcRow[] {
  const regionMap = new Map<string, NdrRegionSdcRow>();
  for (const reg of regions) {
    regionMap.set(`${reg.year}|${reg.region_code}|${reg.cohort}`, reg);
  }
  const byGroup = new Map<string, NdrDistrictSdcRow[]>();
  for (const d of districts) {
    const key = `${d.year}|${d.region_code}|${d.cohort}`;
    const list = byGroup.get(key) ?? [];
    list.push(d);
    byGroup.set(key, list);
  }

  for (const [key, group] of byGroup) {
    const reg = regionMap.get(key);
    if (!reg) continue;

    if (reg.patients === null) {
      let suppressedCount = group.filter((d) => d.patients === null).length;
      const candidates = group
        .filter((d) => d.patients !== null)
        .sort((a, b) => (a.patients ?? 0) - (b.patients ?? 0));
      for (const victim of candidates) {
        if (suppressedCount >= 2) break;
        victim.patients = null;
        recomputeDistrictFlag(victim);
        suppressedCount += 1;
      }
    }

    for (const [col, pctCol] of [
      ["with_pump", "pct_pump"],
      ["with_any_sensor", "pct_any_sensor"],
    ] as const) {
      if (reg[col] !== null) continue;
      let suppressedCount = group.filter((d) => d[col] === null).length;
      if (suppressedCount >= 2) continue;
      const candidates = group
        .filter((d) => d[col] !== null && d.patients !== null && d[col]! > 0)
        .sort((a, b) => (a.patients ?? 0) - (b.patients ?? 0));
      const fallback =
        candidates.length > 0
          ? candidates
          : group
              .filter((d) => d[col] !== null && d.patients !== null)
              .sort((a, b) => (a.patients ?? 0) - (b.patients ?? 0));
      for (const victim of fallback) {
        if (suppressedCount >= 2) break;
        victim[col] = null;
        victim[pctCol] = null;
        recomputeDistrictFlag(victim);
        suppressedCount += 1;
      }
    }
    for (const d of group) recomputeDistrictFlag(d);
  }
  return districts;
}

// Transitive closure of all nested regional cohort pairs (including non-adjacent pairs so
// suppressing the middle cohort cannot expose `insulin_only_all - youth_0_19_insulin_only` in 1..4).
export const REGION_NESTED_COHORT_PAIRS: ReadonlyArray<
  readonly [NdrRegionSdcRow["cohort"], NdrRegionSdcRow["cohort"]]
> = [
  ["youth_0_19_insulin_only", "youth_0_19"],
  ["youth_0_19_insulin_only", "insulin_only_0_39"],
  ["insulin_only_0_39", "insulin_only_all"],
  ["youth_0_19_insulin_only", "insulin_only_all"],
];

const REGION_METRIC_COLS = [
  ["with_pump", "pct_pump"],
  ["with_cgm", null],
  ["with_fgm", null],
  ["with_any_sensor", "pct_any_sensor"],
] as const;

/**
 * Enforces full `< 5` disclosure control across `t1d-ndr-by-region`:
 * 1. Within-row dual-sensor overlap guard (`with_cgm + with_fgm - with_any_sensor` in `1..4`),
 * 2. Cross-cohort nested suppression (protects `sup - sub` in `1..4` and aligns secondary victims
 *    between `youth_0_19_insulin_only` and `youth_0_19` so cross-cohort chaining cannot bracket a hidden cell),
 * 3. Column-wise secondary suppression across regions within each `(year, cohort)` slice,
 * iterated to a fixed point with opaque `primary`/`partial`/`none` suppression flags.
 */
export function applySecondaryRegionSuppression(
  rows: NdrRegionSdcRow[],
  rawByKey?: ReadonlyMap<
    string,
    {
      patients: number;
      with_pump: number;
      with_cgm: number;
      with_fgm: number;
      with_any_sensor: number;
    }
  >
): NdrRegionSdcRow[] {
  // Step 1: Within-row dual-sensor overlap & single-modality residual guard.
  for (const r of rows) suppressSensorResiduals(r);

  const bySlice = new Map<string, NdrRegionSdcRow[]>();
  const byYearReg = new Map<string, Map<NdrRegionSdcRow["cohort"], NdrRegionSdcRow>>();
  for (const r of rows) {
    const sliceKey = `${r.year}|${r.cohort}`;
    const list = bySlice.get(sliceKey) ?? [];
    list.push(r);
    bySlice.set(sliceKey, list);

    const yrKey = `${r.year}|${r.region_code}`;
    let cohortMap = byYearReg.get(yrKey);
    if (!cohortMap) {
      cohortMap = new Map();
      byYearReg.set(yrKey, cohortMap);
    }
    cohortMap.set(r.cohort, r);
  }

  // Iterate cross-cohort protection and column-wise secondary suppression until convergence.
  for (let pass = 0; pass < 12; pass++) {
    let changed = false;

    // Step 2: Column-wise secondary suppression within each `(year, cohort)` slice.
    for (const slice of bySlice.values()) {
      if (slice.filter((r) => r.patients === null).length === 1) {
        const v = slice
          .filter((r) => r.patients !== null)
          .sort((a, b) => (a.patients ?? 0) - (b.patients ?? 0))[0];
        if (v) {
          v.patients = null;
          recomputeRegionFlag(v);
          changed = true;
        }
      }
      for (const [col, pctCol] of REGION_METRIC_COLS) {
        const suppressRegionVictim = (predicate: (r: NdrRegionSdcRow) => boolean) => {
          const v = slice
            .filter((r) => r[col] !== null && r.patients !== null && predicate(r))
            .sort((a, b) => (a.patients ?? 0) - (b.patients ?? 0))[0];
          if (!v) return false;
          v[col] = null;
          if (pctCol) v[pctCol] = null;
          changed = true;
          return true;
        };
        if (slice.filter((r) => r[col] === null).length === 1) {
          if (
            !suppressRegionVictim((r) => (r[col] ?? 0) > 0 && (r.patients ?? 0) - (r[col] ?? 0) > 0)
          ) {
            suppressRegionVictim((r) => (r[col] ?? 0) > 0) || suppressRegionVictim(() => true);
          }
        }
        if (rawByKey) {
          const hidden = slice.filter((r) => r[col] === null);
          let hiddenVal = 0;
          let hiddenComp = 0;
          for (const h of hidden) {
            const raw = rawByKey.get(`${h.year}|${h.region_code}|${h.cohort}`);
            if (raw) {
              hiddenVal += raw[col];
              hiddenComp += Math.max(0, raw.patients - raw[col]);
            }
          }
          const leak = checkPigeonholeLeak(hidden.length, slice.length, hiddenVal, hiddenComp);
          if (leak === "val") suppressRegionVictim((r) => (r[col] ?? 0) >= 5);
          else if (leak === "comp")
            suppressRegionVictim((r) => (r.patients ?? 0) - (r[col] ?? 0) >= 5);
        }
      }
    }

    // Step 3: Cross-cohort nested differencing & victim alignment within each `(year, region_code)`.
    // Always suppress the broader reference cohort (`sup`) first so our primary T1D cohort
    // (`youth_0_19_insulin_only`) retains maximum analytical visibility.
    for (const cohortMap of byYearReg.values()) {
      for (const [subName, supName] of REGION_NESTED_COHORT_PAIRS) {
        const sub = cohortMap.get(subName);
        const sup = cohortMap.get(supName);
        if (!sub || !sup) continue;

        if (
          sub.patients !== null &&
          sup.patients !== null &&
          isSmallCell(sup.patients - sub.patients)
        ) {
          sup.patients = null;
          recomputeRegionFlag(sup);
          changed = true;
        } else if (
          sub.patients === null &&
          sup.patients !== null &&
          subName === "youth_0_19_insulin_only" &&
          supName === "youth_0_19"
        ) {
          sup.patients = null;
          recomputeRegionFlag(sup);
          changed = true;
        }

        for (const [col, pctCol] of REGION_METRIC_COLS) {
          const subVal = sub[col];
          const supVal = sup[col];
          if (subVal !== null && supVal !== null && isSmallCell(supVal - subVal)) {
            sup[col] = null;
            if (pctCol) sup[pctCol] = null;
            changed = true;
          } else if (
            subVal === null &&
            supVal !== null &&
            subName === "youth_0_19_insulin_only" &&
            supName === "youth_0_19"
          ) {
            // Align suppressed regions across youth_0_19_insulin_only and youth_0_19 so
            // cross-cohort chaining cannot bracket CZ099/CZ041 counts.
            sup[col] = null;
            if (pctCol) sup[pctCol] = null;
            changed = true;
          }
        }
      }
    }

    if (!changed) break;
  }

  for (const r of rows) recomputeRegionFlag(r);
  return rows;
}

// Transitive closure of all nested national cohort pairs (#125).
export const TREND_NESTED_COHORT_PAIRS: ReadonlyArray<
  readonly [NdrTrendSdcRow["cohort"], NdrTrendSdcRow["cohort"]]
> = [
  ["youth_0_19_insulin_only", "youth_0_19"],
  ["youth_0_19", "all_dm"],
  ["youth_0_19_insulin_only", "insulin_only_0_39"],
  ["insulin_only_0_39", "insulin_only_all"],
  ["insulin_only_all", "all_dm"],
  ["youth_0_19_insulin_only", "insulin_only_all"],
  ["youth_0_19_insulin_only", "all_dm"],
  ["insulin_only_0_39", "all_dm"],
];

const TREND_COUNT_COLS = [
  ["with_pump", "pct_pump"],
  ["with_cgm", null],
  ["with_fgm", null],
  ["with_any_sensor", "pct_any_sensor"],
  ["deaths_in_year", null],
] as const;

/**
 * Protects national `t1d-ndr-trends` counts against direct `1..4` cells and nested-cohort
 * subtractions (`sup - sub` in `1..4` across the full transitive closure).
 * Suppresses broader/intermediate reference cohorts first so `youth_0_19_insulin_only` remains intact.
 */
export function applyNestedCohortTrendsSdc(rows: NdrTrendSdcRow[]): NdrTrendSdcRow[] {
  const byYear = new Map<number, Map<NdrTrendSdcRow["cohort"], NdrTrendSdcRow>>();
  for (const r of rows) {
    // Primary + complementary check on device counts, single-modality residuals & deaths.
    for (const [col, pctCol] of TREND_COUNT_COLS) {
      const val = r[col];
      if (val === null) continue;
      if (isSmallCell(val) || (col !== "deaths_in_year" && isSmallCell(r.patients - val))) {
        r[col] = null;
        if (pctCol) r[pctCol] = null;
      }
    }
    suppressSensorResiduals(r);
    let m = byYear.get(r.year);
    if (!m) {
      m = new Map();
      byYear.set(r.year, m);
    }
    m.set(r.cohort, r);
  }

  for (const cohortMap of byYear.values()) {
    for (let pass = 0; pass < 6; pass++) {
      let changed = false;
      for (const [subName, supName] of TREND_NESTED_COHORT_PAIRS) {
        const sub = cohortMap.get(subName);
        const sup = cohortMap.get(supName);
        if (!sub || !sup) continue;

        for (const [col, pctCol] of TREND_COUNT_COLS) {
          const subVal = sub[col];
          const supVal = sup[col];
          if (subVal !== null && supVal !== null && isSmallCell(supVal - subVal)) {
            // Prefer keeping youth_0_19_insulin_only and all_dm visible by suppressing intermediate cohorts.
            const target =
              supName === "all_dm" && subName !== "youth_0_19_insulin_only" ? sub : sup;
            target[col] = null;
            if (pctCol) target[pctCol] = null;
            changed = true;
          } else if (subVal === null && supVal !== null && supVal > 0 && supVal < 9) {
            // When sub is 1..4 (suppressed) and sup is 5..8, sup - sub can still fall in 1..4.
            sup[col] = null;
            if (pctCol) sup[pctCol] = null;
            changed = true;
          }
        }
      }
      if (!changed) break;
    }
  }
  return rows;
}
