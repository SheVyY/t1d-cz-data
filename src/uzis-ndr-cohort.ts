// Closed longitudinal transition cohorts in UZIS NDR (NR-18-01, 2018-2025, #24):
// Tracks fixed birth cohorts of insulin-only youth by stable `id_pacient` across 8 calendar years
// (`cohort_2018_age14`: ages 14->21, `cohort_2018_age16`: ages 16->23) stratified by sex (`all`, `male`, `female`).
// Uses intention-to-treat (ITT) denominator `baseline_patients` so sensor/pump shares never leak
// 1..4 suppressed attrition/mortality counts (`baseline_patients - observed_in_ndr`).
import { isSmallCell, pct, type SuppressionFlag } from "./regions.ts";
import { wilsonInterval95 } from "./stats.ts";

export type ClosedCohortId = "cohort_2018_age14" | "cohort_2018_age16";
export type ClosedCohortSex = "all" | "male" | "female";

export type NdrTransitionCohortRow = {
  cohort_id: ClosedCohortId;
  entry_year: number;
  entry_age: number;
  year: number;
  age: number;
  sex: ClosedCohortSex;
  suppression_flag: SuppressionFlag;
  baseline_patients: number | null;
  observed_in_ndr: number | null;
  pct_retained: number | null;
  with_pump: number | null;
  with_any_sensor: number | null;
  pct_pump: number | null;
  pct_any_sensor: number | null;
  cgm_share_ci_low: number | null;
  cgm_share_ci_high: number | null;
};

const BIT_AGE_MASK = 0x3f;
const BIT_PUMP = 0x40;
const BIT_SENSOR = 0x80;
const BIT_INSULIN_ONLY = 0x200;
const BIT_SEX_SHIFT = 10;
const BIT_SEX_MASK = 0x3;

type CohortDef = { id: ClosedCohortId; entryYear: number; entryAge: number };
const COHORT_DEFS: readonly CohortDef[] = [
  { id: "cohort_2018_age14", entryYear: 2018, entryAge: 14 },
  { id: "cohort_2018_age16", entryYear: 2018, entryAge: 16 },
];

const SEX_ORDER: readonly ClosedCohortSex[] = ["all", "male", "female"];

type RawYearPoint = {
  cohort_id: ClosedCohortId;
  entry_year: number;
  entry_age: number;
  year: number;
  age: number;
  sex: ClosedCohortSex;
  baseline: number;
  observed: number;
  withPump: number;
  withSensor: number;
};

/**
 * Summarizes fixed closed longitudinal cohorts (`cohort_2018_age14` ages 14->21 and
 * `cohort_2018_age16` ages 16->23) from the packed NDR `youthTimeline`, enforcing `< 5` SDC on
 * counts, complements, baseline attrition (`baseline - observed`), year-over-year attrition
 * (`observed[y-1] - observed[y]`), unknown-sex residuals, and sibling sex pairs (`male` <-> `female`).
 */
export function summarizeClosedTransitionCohorts(
  youthTimeline: ReadonlyMap<number, ReadonlyMap<number, number>>,
  sortedYears: readonly number[]
): NdrTransitionCohortRow[] {
  if (sortedYears.length === 0) return [];
  const latestYear = sortedYears[sortedYears.length - 1]!;
  const out: NdrTransitionCohortRow[] = [];

  for (const def of COHORT_DEFS) {
    if (!sortedYears.includes(def.entryYear)) continue;
    const followYears = sortedYears.filter((y) => y >= def.entryYear && y <= latestYear);
    if (followYears.length < 2) continue;

    // Identify baseline members once in `entryYear` (exact `entryAge` + insulin-only regimen).
    const members = new Map<number, number>(); // pid -> normalized sex (1=male, 2=female, 0=unknown)
    for (const [pid, pYears] of youthTimeline) {
      const packed = pYears.get(def.entryYear);
      if (packed === undefined) continue;
      if ((packed & BIT_INSULIN_ONLY) === 0) continue;
      if ((packed & BIT_AGE_MASK) !== def.entryAge) continue;
      members.set(pid, (packed >> BIT_SEX_SHIFT) & BIT_SEX_MASK);
    }
    if (members.size === 0) continue;

    const baselineBySex: Record<ClosedCohortSex, number> = { all: 0, male: 0, female: 0 };
    for (const sxCode of members.values()) {
      baselineBySex.all += 1;
      if (sxCode === 1) baselineBySex.male += 1;
      else if (sxCode === 2) baselineBySex.female += 1;
    }

    const rawByKey = new Map<string, RawYearPoint>();
    for (const y of followYears) {
      const age = def.entryAge + (y - def.entryYear);
      for (const sex of SEX_ORDER) {
        rawByKey.set(`${y}|${sex}`, {
          cohort_id: def.id,
          entry_year: def.entryYear,
          entry_age: def.entryAge,
          year: y,
          age,
          sex,
          baseline: baselineBySex[sex],
          observed: 0,
          withPump: 0,
          withSensor: 0,
        });
      }
      for (const [pid, sxCode] of members) {
        const packed = youthTimeline.get(pid)?.get(y);
        if (packed === undefined) continue;
        const hasPump = (packed & BIT_PUMP) !== 0;
        const hasSensor = (packed & BIT_SENSOR) !== 0;
        const targetSexes: ClosedCohortSex[] =
          sxCode === 1 ? ["all", "male"] : sxCode === 2 ? ["all", "female"] : ["all"];
        for (const sex of targetSexes) {
          const pt = rawByKey.get(`${y}|${sex}`)!;
          pt.observed += 1;
          if (hasPump) pt.withPump += 1;
          if (hasSensor) pt.withSensor += 1;
        }
      }
    }

    // Apply primary, complementary, YoY attrition, and sibling-sex `< 5` SDC.
    const unknownBase = baselineBySex.all - baselineBySex.male - baselineBySex.female;
    const baseSexLeak =
      isSmallCell(baselineBySex.all) ||
      isSmallCell(baselineBySex.male) ||
      isSmallCell(baselineBySex.female) ||
      isSmallCell(unknownBase);

    // Track per-sex suppressed observed_in_ndr flags across follow-up years so neither 1-year nor
    // multi-year attrition gaps (`lastPublishedObserved - pt.observed` in 1..4) are ever exposed.
    const obsSuppressed = new Map<string, boolean>();
    for (const sex of SEX_ORDER) {
      let lastPublishedObs: number | null = null;
      for (let i = 0; i < followYears.length; i++) {
        const y = followYears[i]!;
        const pt = rawByKey.get(`${y}|${sex}`)!;
        let hideObs =
          isSmallCell(pt.baseline) ||
          isSmallCell(pt.observed) ||
          isSmallCell(pt.baseline - pt.observed);
        if (i > 0) {
          const prev = rawByKey.get(`${followYears[i - 1]!}|${sex}`)!;
          if (isSmallCell(Math.abs(prev.observed - pt.observed))) hideObs = true;
        }
        if (lastPublishedObs !== null && isSmallCell(Math.abs(lastPublishedObs - pt.observed))) {
          hideObs = true;
        }
        obsSuppressed.set(`${y}|${sex}`, hideObs);
        if (!hideObs) lastPublishedObs = pt.observed;
      }
    }
    // Synchronize sibling-sex & unknown-sex residuals per year for observed_in_ndr, withPump, withSensor.
    for (const y of followYears) {
      const a = rawByKey.get(`${y}|all`)!;
      const m = rawByKey.get(`${y}|male`)!;
      const f = rawByKey.get(`${y}|female`)!;

      const unkObs = a.observed - m.observed - f.observed;
      const obsSexLeak =
        baseSexLeak ||
        obsSuppressed.get(`${y}|all`) ||
        obsSuppressed.get(`${y}|male`) ||
        obsSuppressed.get(`${y}|female`) ||
        isSmallCell(unkObs);
      if (obsSexLeak) {
        obsSuppressed.set(`${y}|male`, true);
        obsSuppressed.set(`${y}|female`, true);
      }

      const checkMetric = (pt: RawYearPoint, val: number, obsVisible: boolean) =>
        isSmallCell(pt.baseline) ||
        isSmallCell(val) ||
        isSmallCell(pt.baseline - val) ||
        (obsVisible && isSmallCell(pt.observed - val));

      const obsVisAll = !obsSuppressed.get(`${y}|all`);
      const obsVisM = !obsSuppressed.get(`${y}|male`);
      const obsVisF = !obsSuppressed.get(`${y}|female`);

      const pumpLeakAll = checkMetric(a, a.withPump, obsVisAll);
      const pumpLeakSex =
        baseSexLeak ||
        pumpLeakAll ||
        checkMetric(m, m.withPump, obsVisM) ||
        checkMetric(f, f.withPump, obsVisF) ||
        isSmallCell(a.withPump - m.withPump - f.withPump);

      const sensLeakAll = checkMetric(a, a.withSensor, obsVisAll);
      const sensLeakSex =
        baseSexLeak ||
        sensLeakAll ||
        checkMetric(m, m.withSensor, obsVisM) ||
        checkMetric(f, f.withSensor, obsVisF) ||
        isSmallCell(a.withSensor - m.withSensor - f.withSensor);

      for (const sex of SEX_ORDER) {
        const pt = rawByKey.get(`${y}|${sex}`)!;
        const hideBase = isSmallCell(pt.baseline) || (sex !== "all" && baseSexLeak);
        if (hideBase || pt.baseline === 0) {
          out.push({
            cohort_id: pt.cohort_id,
            entry_year: pt.entry_year,
            entry_age: pt.entry_age,
            year: pt.year,
            age: pt.age,
            sex,
            suppression_flag: "primary",
            baseline_patients: null,
            observed_in_ndr: null,
            pct_retained: null,
            with_pump: null,
            with_any_sensor: null,
            pct_pump: null,
            pct_any_sensor: null,
            cgm_share_ci_low: null,
            cgm_share_ci_high: null,
          });
          continue;
        }
        const hideObs = Boolean(obsSuppressed.get(`${y}|${sex}`));
        const hidePump = sex === "all" ? pumpLeakAll : pumpLeakSex;
        const hideSens = sex === "all" ? sensLeakAll : sensLeakSex;
        const ci = hideSens ? null : wilsonInterval95(pt.withSensor, pt.baseline);

        out.push({
          cohort_id: pt.cohort_id,
          entry_year: pt.entry_year,
          entry_age: pt.entry_age,
          year: pt.year,
          age: pt.age,
          sex,
          suppression_flag: hideObs || hidePump || hideSens ? "partial" : "none",
          baseline_patients: pt.baseline,
          observed_in_ndr: hideObs ? null : pt.observed,
          pct_retained: hideObs ? null : pct(pt.observed, pt.baseline),
          with_pump: hidePump ? null : pt.withPump,
          with_any_sensor: hideSens ? null : pt.withSensor,
          pct_pump: hidePump ? null : pct(pt.withPump, pt.baseline),
          pct_any_sensor: hideSens ? null : pct(pt.withSensor, pt.baseline),
          cgm_share_ci_low: ci ? ci.low : null,
          cgm_share_ci_high: ci ? ci.high : null,
        });
      }
    }
  }

  return out;
}
