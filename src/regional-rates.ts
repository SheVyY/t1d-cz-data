// Builds Czech regional (`t1d-regional-rates-esp2013`, 2010-2025) and district (`t1d-district-rates-2025`,
// 77 LAU-1 districts) population-standardized epidemiological rates per 100,000 inhabitants by joining
// SDC-protected UZIS NDR/NRHOSP/NRPZS tables with CSU DataStat mid-year population (`OBY02D`).
import type { DistrictClinicSummary, RegionClinicSummary } from "./clinics.ts";
import type { CsuAreaPop } from "./csu-population.ts";
import { crudeRatePer100k, directAgeStandardizedRatePer100k } from "./esp2013.ts";
import { CZ_REGIONS, type SuppressionFlag } from "./regions.ts";
import { ratePer1000 } from "./stats.ts";
import type { NdrDistrictRow, NdrRegionYearRow } from "./uzis-ndr.ts";

export type RegionalRateEspRow = {
  year: number;
  region_code: string;
  region_name: string;
  pop_total: number;
  pop_0_19: number;
  pop_0_39: number;
  youth_0_19_patients: number | null;
  youth_0_19_per_100k: number | null;
  youth_0_19_per_100k_ci_low: number | null;
  youth_0_19_per_100k_ci_high: number | null;
  insulin_only_0_39_patients: number | null;
  insulin_only_0_39_per_100k: number | null;
  insulin_only_all_patients: number | null;
  insulin_only_all_crude_per_100k: number | null;
  insulin_only_all_asr_esp2013: number | null;
  asr_esp2013_ci_low: number | null;
  asr_esp2013_ci_high: number | null;
  hosp_e10_per_100k: number | null;
  clinics_per_100k: number | null;
  paediatric_clinics_per_100k_youth: number | null;
  suppression_flag: SuppressionFlag;
};

export type DistrictRateRow = {
  year: number;
  region_code: string;
  region_name: string;
  district_code: string;
  district_name: string;
  pop_total: number;
  pop_0_19: number;
  youth_0_19_patients: number | null;
  youth_0_19_per_100k: number | null;
  youth_0_19_per_100k_ci_low: number | null;
  youth_0_19_per_100k_ci_high: number | null;
  insulin_only_all_patients: number | null;
  insulin_only_all_crude_per_100k: number | null;
  clinics_per_100k: number | null;
  suppression_flag: SuppressionFlag;
};

/**
 * Joins SDC-protected regional NDR, NRHOSP, and NRPZS rows with CSU `OBY02D` mid-year populations
 * and 18-band age counts (`regionEspAgeCounts`) to compute crude rates per 100,000, Byar 95% CIs,
 * and direct European Standard Population 2013 age-standardized rates (with Fay-Feuer gamma 95% CIs).
 */
export function buildRegionalRatesEsp2013(input: {
  years: readonly number[];
  latestYear: number;
  csuByYearArea: ReadonlyMap<string, CsuAreaPop>;
  ndrRegions: readonly NdrRegionYearRow[];
  regionEspAgeCounts: ReadonlyMap<string, readonly number[]>;
  hospRegions: ReadonlyArray<{ year: number; region_code: string; total_cases: number | null }>;
  clinicsByRegion: readonly RegionClinicSummary[];
}): RegionalRateEspRow[] {
  const ndrMap = new Map<string, NdrRegionYearRow>();
  for (const r of input.ndrRegions) {
    ndrMap.set(`${r.year}|${r.region_code}|${r.cohort}`, r);
  }
  const hospMap = new Map<string, number | null>();
  for (const h of input.hospRegions) {
    hospMap.set(`${h.year}|${h.region_code}`, h.total_cases);
  }
  const clinicMap = new Map<string, RegionClinicSummary>();
  for (const c of input.clinicsByRegion) {
    clinicMap.set(c.region_code, c);
  }

  const regionCodes = Object.keys(CZ_REGIONS)
    .filter((code) => code !== "CZ099")
    .sort();
  const out: RegionalRateEspRow[] = [];

  for (const year of [...input.years].sort((a, b) => b - a)) {
    for (const regionCode of regionCodes) {
      const pop = input.csuByYearArea.get(`${year}|${regionCode}`);
      if (!pop || pop.pop_total <= 0) continue;

      const youthRow = ndrMap.get(`${year}|${regionCode}|youth_0_19_insulin_only`);
      const under40Row = ndrMap.get(`${year}|${regionCode}|insulin_only_0_39`);
      const allRow = ndrMap.get(`${year}|${regionCode}|insulin_only_all`);

      const youthPts = youthRow?.patients ?? null;
      const under40Pts = under40Row?.patients ?? null;
      const allPts = allRow?.patients ?? null;

      const youthRate = crudeRatePer100k(youthPts, pop.pop_0_19);
      const under40Rate = crudeRatePer100k(under40Pts, pop.pop_0_39);
      const allCrude = crudeRatePer100k(allPts, pop.pop_total);

      // Publish direct ESP 2013 ASR strictly when the underlying region total is unsuppressed.
      const espCounts =
        allPts !== null ? input.regionEspAgeCounts.get(`${year}|${regionCode}`) : undefined;
      const asr = espCounts
        ? directAgeStandardizedRatePer100k(espCounts, pop.byEspBand)
        : { rate: null, ci_low: null, ci_high: null };

      const hospCases = hospMap.get(`${year}|${regionCode}`) ?? null;
      const hospRate = crudeRatePer100k(hospCases, pop.pop_total).rate;

      // NRPZS clinics represent the current snapshot, so only attach them to the latest NDR year.
      const clinic = year === input.latestYear ? clinicMap.get(regionCode) : undefined;
      const clinicsRate = clinic ? crudeRatePer100k(clinic.total_sites, pop.pop_total).rate : null;
      const pedClinicsRate = clinic
        ? crudeRatePer100k(clinic.paediatric_diabetology_sites, pop.pop_0_19).rate
        : null;

      const anySuppressed =
        youthPts === null || under40Pts === null || allPts === null || asr.rate === null;
      const suppressionFlag: SuppressionFlag =
        youthPts === null && allPts === null ? "primary" : anySuppressed ? "partial" : "none";

      out.push({
        year,
        region_code: regionCode,
        region_name: CZ_REGIONS[regionCode] ?? regionCode,
        pop_total: pop.pop_total,
        pop_0_19: pop.pop_0_19,
        pop_0_39: pop.pop_0_39,
        youth_0_19_patients: youthPts,
        youth_0_19_per_100k: youthRate.rate,
        youth_0_19_per_100k_ci_low: youthRate.ci_low,
        youth_0_19_per_100k_ci_high: youthRate.ci_high,
        insulin_only_0_39_patients: under40Pts,
        insulin_only_0_39_per_100k: under40Rate.rate,
        insulin_only_all_patients: allPts,
        insulin_only_all_crude_per_100k: allCrude.rate,
        insulin_only_all_asr_esp2013: asr.rate,
        asr_esp2013_ci_low: asr.ci_low,
        asr_esp2013_ci_high: asr.ci_high,
        hosp_e10_per_100k: hospRate,
        clinics_per_100k: clinicsRate,
        paediatric_clinics_per_100k_youth: pedClinicsRate,
        suppression_flag: suppressionFlag,
      });
    }
  }
  return out;
}

/**
 * Joins latest-year SDC-protected 77-district NDR & NRPZS counts with CSU `OBY02D` mid-year
 * district populations to compute youth (0-19) and all-age rates per 100,000 + Byar 95% CIs.
 */
export function buildDistrictRatesLatest(input: {
  latestYear: number;
  csuByYearArea: ReadonlyMap<string, CsuAreaPop>;
  ndrDistricts: readonly NdrDistrictRow[];
  clinicsByDistrict: readonly DistrictClinicSummary[];
}): DistrictRateRow[] {
  const youthByDist = new Map<string, NdrDistrictRow>();
  const allByDist = new Map<string, NdrDistrictRow>();
  for (const r of input.ndrDistricts) {
    if (r.year !== input.latestYear) continue;
    if (r.cohort === "youth_0_19_insulin_only") youthByDist.set(r.district_code, r);
    else if (r.cohort === "insulin_only_all") allByDist.set(r.district_code, r);
  }
  const clinicByDist = new Map<string, DistrictClinicSummary>();
  for (const c of input.clinicsByDistrict) {
    clinicByDist.set(c.district_code, c);
  }

  const codes = [...new Set([...youthByDist.keys(), ...allByDist.keys()])].sort();
  const out: DistrictRateRow[] = [];

  for (const code of codes) {
    const pop = input.csuByYearArea.get(`${input.latestYear}|${code}`);
    if (!pop || pop.pop_total <= 0) continue;

    const yr = youthByDist.get(code);
    const ar = allByDist.get(code);
    const ref = yr ?? ar!;
    const youthPts = yr?.patients ?? null;
    const allPts = ar?.patients ?? null;
    const youthRate = crudeRatePer100k(youthPts, pop.pop_0_19);
    const allRate = crudeRatePer100k(allPts, pop.pop_total);
    const clinic = clinicByDist.get(code);
    const clinicsRate = clinic ? crudeRatePer100k(clinic.total_sites, pop.pop_total).rate : null;

    const flag: SuppressionFlag =
      youthPts === null && allPts === null
        ? "primary"
        : youthPts === null || allPts === null
          ? "partial"
          : "none";

    out.push({
      year: input.latestYear,
      region_code: ref.region_code,
      region_name: ref.region_name,
      district_code: code,
      district_name: ref.district_name,
      pop_total: pop.pop_total,
      pop_0_19: pop.pop_0_19,
      youth_0_19_patients: youthPts,
      youth_0_19_per_100k: youthRate.rate,
      youth_0_19_per_100k_ci_low: youthRate.ci_low,
      youth_0_19_per_100k_ci_high: youthRate.ci_high,
      insulin_only_all_patients: allPts,
      insulin_only_all_crude_per_100k: allRate.rate,
      clinics_per_100k: clinicsRate,
      suppression_flag: flag,
    });
  }
  return out;
}

/** Attaches crude `clinics_per_1000_ndr` and `hosp_per_1000_ndr` rates against `insulin_only_all`. */
export function enrichRegionalCountsWithNdr<
  C extends { region_code: string; total_sites: number },
  H extends { year: number; region_code: string; total_cases: number | null },
>(
  latestNdrYear: number,
  byRegionYearCohort: readonly {
    year: number;
    region_code: string;
    cohort: string;
    patients: number | null;
  }[],
  clinicsByRegion: readonly C[],
  hospByRegionYear: readonly H[]
) {
  const ndrInsAllByYrReg = new Map<string, number | null>();
  for (const r of byRegionYearCohort) {
    if (r.cohort === "insulin_only_all") {
      ndrInsAllByYrReg.set(`${r.year}|${r.region_code}`, r.patients);
    }
  }
  return {
    clinicsByRegionEnriched: clinicsByRegion.map((r) => ({
      ...r,
      clinics_per_1000_ndr: ratePer1000(
        r.total_sites,
        ndrInsAllByYrReg.get(`${latestNdrYear}|${r.region_code}`) ?? null
      ),
    })),
    hospRegionsEnriched: hospByRegionYear.map((r) => ({
      ...r,
      hosp_per_1000_ndr: ratePer1000(
        r.total_cases,
        ndrInsAllByYrReg.get(`${r.year}|${r.region_code}`) ?? null
      ),
    })),
  };
}
