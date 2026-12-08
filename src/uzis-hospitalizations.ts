// Streaming aggregator for UZIS National Registry of Hospitalized Patients (NR-05-01, 1994-2024)
// filtered strictly to primary diagnosis ICD-10 E10.
import {
  assertNoSmallCells,
  intAt,
  isSmallCell,
  parseNzisAgeRange,
  pct,
  regionName,
  strAt,
  type SuppressionFlag,
} from "./regions.ts";
import { DiabetesTypesHospAccumulator, type HospTypeCounts } from "./uzis-diabetes-types.ts";
import { streamCsvRows } from "./uzis-stream.ts";

export type HospitalizationYearRow = {
  year: number;
  total_cases: number;
  male_cases: number | null;
  female_cases: number | null;
  urgent_cases: number;
  planned_cases: number;
  other_admission_cases: number;
  youth_0_19_cases: number;
  youth_0_19_urgent_cases: number;
  with_surgery_cases: number;
  in_hospital_deaths: number;
  urgent_share_pct: number;
};

export type HospitalizationRegionRow = {
  year: number;
  region_code: string;
  region_name: string;
  suppression_flag: SuppressionFlag;
  total_cases: number | null;
  urgent_cases: number | null;
  planned_cases: number | null;
  youth_0_19_cases: number | null;
  hosp_per_1000_ndr?: number | null;
};

export type HospitalizationAgeRow = {
  year: number;
  age_band: string;
  age_from: number;
  total_cases: number | null;
  urgent_cases: number | null;
  planned_cases: number | null;
  other_admission_cases: number | null;
  urgent_share_pct: number | null;
};

export async function aggregateUzisHospitalizations(filePath: string): Promise<{
  rowsScanned: number;
  e10RowsMatched: number;
  years: number[];
  byYear: HospitalizationYearRow[];
  byRegionYear: HospitalizationRegionRow[];
  byAgeBandRecent: HospitalizationAgeRow[];
  diabetesTypesMap: ReadonlyMap<string, HospTypeCounts>;
  diabetesTypesYears: number[];
}> {
  const yearMap = new Map<
    number,
    {
      year: number;
      total_cases: number;
      male_cases: number;
      female_cases: number;
      urgent_cases: number;
      planned_cases: number;
      other_admission_cases: number;
      youth_0_19_cases: number;
      youth_0_19_urgent_cases: number;
      with_surgery_cases: number;
      in_hospital_deaths: number;
    }
  >();
  const regMap = new Map<
    string,
    {
      year: number;
      region_code: string;
      region_name: string;
      total_cases: number;
      urgent_cases: number;
      planned_cases: number;
      youth_0_19_cases: number;
    }
  >();
  const ageBandMap = new Map<
    string,
    {
      year: number;
      age_band: string;
      age_from: number;
      total_cases: number;
      urgent_cases: number;
      planned_cases: number;
      other_admission_cases: number;
    }
  >();
  const typesAcc = new DiabetesTypesHospAccumulator();
  let e10RowsMatched = 0;

  const rowsScanned = await streamCsvRows(
    filePath,
    (row, h) => {
      const zdg = strAt(row, h.get("zdg")).toUpperCase();
      const year = intAt(row, h.get("rok"));
      const cases = intAt(row, h.get("pocet_hosp"));
      if (year < 1990 || cases <= 0) return;

      const admission = intAt(row, h.get("druh_prijeti")); // 1=neodkladné, 2=plánované, 3=jiné
      typesAcc.add(year, zdg, cases, admission === 1);
      if (zdg !== "E10") return;

      e10RowsMatched += 1;
      const sexCode = intAt(row, h.get("pohlavi")); // 1=muži, 2=ženy, 9=neuvedeno
      const ageRange = parseNzisAgeRange(intAt(row, h.get("vek_kat")));
      const isYouth = ageRange !== null && ageRange.to <= 19;
      const surgery = intAt(row, h.get("operace")) > 0;
      const death = intAt(row, h.get("umrti")) === 1;
      const regCode = strAt(row, h.get("kraj_pacient")).toUpperCase() || "CZ099";

      let y = yearMap.get(year);
      if (!y) {
        y = {
          year,
          total_cases: 0,
          male_cases: 0,
          female_cases: 0,
          urgent_cases: 0,
          planned_cases: 0,
          other_admission_cases: 0,
          youth_0_19_cases: 0,
          youth_0_19_urgent_cases: 0,
          with_surgery_cases: 0,
          in_hospital_deaths: 0,
        };
        yearMap.set(year, y);
      }
      y.total_cases += cases;
      if (sexCode === 1) y.male_cases += cases;
      else if (sexCode === 2) y.female_cases += cases;
      if (admission === 1) y.urgent_cases += cases;
      else if (admission === 2) y.planned_cases += cases;
      else y.other_admission_cases += cases;
      if (isYouth) {
        y.youth_0_19_cases += cases;
        if (admission === 1) y.youth_0_19_urgent_cases += cases;
      }
      if (surgery) y.with_surgery_cases += cases;
      if (death) y.in_hospital_deaths += cases;

      if (year >= 2010) {
        const rKey = `${year}|${regCode}`;
        let r = regMap.get(rKey);
        if (!r) {
          r = {
            year,
            region_code: regCode,
            region_name: regionName(regCode),
            total_cases: 0,
            urgent_cases: 0,
            planned_cases: 0,
            youth_0_19_cases: 0,
          };
          regMap.set(rKey, r);
        }
        r.total_cases += cases;
        if (admission === 1) r.urgent_cases += cases;
        else if (admission === 2) r.planned_cases += cases;
        if (isYouth) r.youth_0_19_cases += cases;
      }

      if (year >= 2015 && ageRange !== null) {
        const bandFrom = ageRange.from >= 80 ? 80 : ageRange.from;
        const bandLabel = bandFrom >= 80 ? "80+" : `${ageRange.from}-${ageRange.to}`;
        const aKey = `${year}|${bandFrom}`;
        let ab = ageBandMap.get(aKey);
        if (!ab) {
          ab = {
            year,
            age_band: bandLabel,
            age_from: bandFrom,
            total_cases: 0,
            urgent_cases: 0,
            planned_cases: 0,
            other_admission_cases: 0,
          };
          ageBandMap.set(aKey, ab);
        }
        ab.total_cases += cases;
        if (admission === 1) ab.urgent_cases += cases;
        else if (admission === 2) ab.planned_cases += cases;
        else ab.other_admission_cases += cases;
      }
    },
    {
      requiredHeaders: [
        "rok",
        "pohlavi",
        "vek_kat",
        "kraj_pacient",
        "zdg",
        "druh_prijeti",
        "operace",
        "umrti",
        "pocet_hosp",
      ],
      datasetLabel: "ÚZIS NRHOSP NR-05-01",
    }
  );

  const byYear: HospitalizationYearRow[] = [...yearMap.values()]
    .map((r): HospitalizationYearRow => {
      // Suppress male_cases & female_cases whenever either sex, its complement, or the implied
      // unknown-sex residual (`total - male - female`) is in 1..4 (#126).
      const otherSexCases = Math.max(0, r.total_cases - r.male_cases - r.female_cases);
      const sexSmall =
        isSmallCell(r.male_cases) ||
        isSmallCell(r.female_cases) ||
        isSmallCell(otherSexCases) ||
        isSmallCell(r.total_cases - r.male_cases) ||
        isSmallCell(r.total_cases - r.female_cases);
      return {
        ...r,
        male_cases: sexSmall ? null : r.male_cases,
        female_cases: sexSmall ? null : r.female_cases,
        urgent_share_pct: pct(r.urgent_cases, r.total_cases),
      };
    })
    .sort((a, b) => a.year - b.year);
  // National yearly counts have no suppression path; the smallest is far above 5 today (#232).
  assertNoSmallCells("t1d-hospitalizations-e10", byYear, [
    "total_cases",
    "urgent_cases",
    "planned_cases",
    "other_admission_cases",
    "youth_0_19_cases",
    "youth_0_19_urgent_cases",
    "with_surgery_cases",
    "in_hospital_deaths",
  ]);

  const byRegionYear: HospitalizationRegionRow[] = [...regMap.values()]
    .map((r): HospitalizationRegionRow => {
      if (isSmallCell(r.total_cases)) {
        return {
          year: r.year,
          region_code: r.region_code,
          region_name: r.region_name,
          suppression_flag: "primary",
          total_cases: null,
          urgent_cases: null,
          planned_cases: null,
          youth_0_19_cases: null,
        };
      }
      const otherCases = Math.max(0, r.total_cases - r.urgent_cases - r.planned_cases);
      const otherSmall = isSmallCell(otherCases);
      const uSmall = isSmallCell(r.urgent_cases) || isSmallCell(r.total_cases - r.urgent_cases);
      // If implied `other = total - urgent - planned` falls in 1..4 and both urgent & planned would
      // stay visible, suppress planned_cases too so `total - urgent - planned` cannot reconstruct `other`.
      const pSmall =
        isSmallCell(r.planned_cases) ||
        isSmallCell(r.total_cases - r.planned_cases) ||
        (otherSmall && !uSmall);
      const ySmall =
        isSmallCell(r.youth_0_19_cases) || isSmallCell(r.total_cases - r.youth_0_19_cases);
      return {
        year: r.year,
        region_code: r.region_code,
        region_name: r.region_name,
        suppression_flag: uSmall || pSmall || ySmall ? "partial" : "none",
        total_cases: r.total_cases,
        urgent_cases: uSmall ? null : r.urgent_cases,
        planned_cases: pSmall ? null : r.planned_cases,
        youth_0_19_cases: ySmall ? null : r.youth_0_19_cases,
      };
    })
    .sort((a, b) => b.year - a.year || a.region_code.localeCompare(b.region_code));

  // Secondary regional suppression prevents reconstructing a single suppressed region from national totals.
  // Keep public flags opaque (`primary` for full row, `partial` for column suppression).
  const byHospYear = new Map<number, HospitalizationRegionRow[]>();
  for (const r of byRegionYear) {
    const list = byHospYear.get(r.year) ?? [];
    list.push(r);
    byHospYear.set(r.year, list);
  }
  for (const slice of byHospYear.values()) {
    if (slice.filter((r) => r.total_cases === null).length === 1) {
      const v = slice
        .filter((r) => r.total_cases !== null)
        .sort((a, b) => (a.total_cases ?? 0) - (b.total_cases ?? 0))[0];
      if (v) {
        v.suppression_flag = "primary";
        v.total_cases = v.urgent_cases = v.planned_cases = v.youth_0_19_cases = null;
      }
    }
    for (const col of ["urgent_cases", "planned_cases", "youth_0_19_cases"] as const) {
      if (slice.filter((r) => r[col] === null).length === 1) {
        const v = slice
          .filter((r) => r[col] !== null && r.total_cases !== null)
          .sort((a, b) => (a.total_cases ?? 0) - (b.total_cases ?? 0))[0];
        if (v) {
          v[col] = null;
          if (v.suppression_flag === "none") v.suppression_flag = "partial";
        }
      }
    }
  }

  // Apply < 5 SDC protection to age-band hospitalization rows as well (prevents future small-cell leaks).
  const byAgeBandRecent: HospitalizationAgeRow[] = [...ageBandMap.values()]
    .map((r): HospitalizationAgeRow => {
      if (isSmallCell(r.total_cases)) {
        return {
          year: r.year,
          age_band: r.age_band,
          age_from: r.age_from,
          total_cases: null,
          urgent_cases: null,
          planned_cases: null,
          other_admission_cases: null,
          urgent_share_pct: null,
        };
      }
      let uSmall = isSmallCell(r.urgent_cases) || isSmallCell(r.total_cases - r.urgent_cases);
      let pSmall = isSmallCell(r.planned_cases) || isSmallCell(r.total_cases - r.planned_cases);
      let oSmall =
        isSmallCell(r.other_admission_cases) ||
        isSmallCell(r.total_cases - r.other_admission_cases);
      // Never leave exactly 1 admission category suppressed (would be trivial to reconstruct from total_cases).
      const smallCount = Number(uSmall) + Number(pSmall) + Number(oSmall);
      if (smallCount === 1) {
        if (!oSmall) oSmall = true;
        else if (!pSmall) pSmall = true;
        else uSmall = true;
      }
      return {
        year: r.year,
        age_band: r.age_band,
        age_from: r.age_from,
        total_cases: r.total_cases,
        urgent_cases: uSmall ? null : r.urgent_cases,
        planned_cases: pSmall ? null : r.planned_cases,
        other_admission_cases: oSmall ? null : r.other_admission_cases,
        urgent_share_pct: uSmall ? null : pct(r.urgent_cases, r.total_cases),
      };
    })
    .sort((a, b) => b.year - a.year || a.age_from - b.age_from);

  // Secondary age-band suppression within each year prevents reconstructing a single suppressed
  // age band from published national annual totals in `t1d-hospitalizations-e10` (#125).
  const byAgeYear = new Map<number, HospitalizationAgeRow[]>();
  for (const r of byAgeBandRecent) {
    const list = byAgeYear.get(r.year) ?? [];
    list.push(r);
    byAgeYear.set(r.year, list);
  }
  for (const slice of byAgeYear.values()) {
    if (slice.filter((r) => r.total_cases === null).length === 1) {
      const v = slice
        .filter((r) => r.total_cases !== null)
        .sort((a, b) => (a.total_cases ?? 0) - (b.total_cases ?? 0))[0];
      if (v) {
        v.total_cases =
          v.urgent_cases =
          v.planned_cases =
          v.other_admission_cases =
          v.urgent_share_pct =
            null;
      }
    }
    for (const col of ["urgent_cases", "planned_cases", "other_admission_cases"] as const) {
      if (slice.filter((r) => r[col] === null).length === 1) {
        const v = slice
          .filter((r) => r[col] !== null && r.total_cases !== null)
          .sort((a, b) => (a.total_cases ?? 0) - (b.total_cases ?? 0))[0];
        if (v) {
          v[col] = null;
          if (col === "urgent_cases") v.urgent_share_pct = null;
        }
      }
    }
  }

  return {
    rowsScanned,
    e10RowsMatched,
    years: byYear.map((r) => r.year),
    byYear,
    byRegionYear,
    byAgeBandRecent,
    diabetesTypesMap: typesAcc.getMap(),
    diabetesTypesYears: typesAcc.getYears(),
  };
}
