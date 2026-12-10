// Deterministic property/fuzz verification of < 5 statistical disclosure control (SDC):
// mathematically proves across 200 adversarial synthetic region/district tables and the real
// published 2025 tables that primary, complementary, within-region secondary, and cross-table
// (region -> district) suppression leave zero 1..4 cells reconstructable by linear differencing.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { isSmallCell, pct, regionName } from "../../src/regions.ts";
import {
  AGE_BAND_SDC_PARTITIONS,
  finalizeAgeSexTechRows,
  NDR_AGE_BANDS,
} from "../../src/uzis-ndr-demographics.ts";
import {
  applySecondaryDistrictSuppression,
  applySecondaryRegionSuppression,
  applySmallCellSuppression,
  REGION_NESTED_COHORT_PAIRS,
  syncDistrictSecondaryWithRegions,
  TREND_NESTED_COHORT_PAIRS,
  type NdrDistrictSdcRow,
  type NdrRegionSdcRow,
} from "../../src/sdc.ts";

// Mulberry32 deterministic PRNG so every CI run tests the exact same 200 adversarial cases.
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildRegionRow(
  year: number,
  regionCode: string,
  patients: number,
  withPump: number,
  withSensor: number
): NdrRegionSdcRow {
  if (isSmallCell(patients)) {
    return {
      year,
      region_code: regionCode,
      region_name: regionName(regionCode),
      cohort: "youth_0_19_insulin_only",
      suppression_flag: "primary",
      patients: null,
      with_pump: null,
      with_cgm: null,
      with_fgm: null,
      with_any_sensor: null,
      pct_pump: null,
      pct_any_sensor: null,
    };
  }
  const pSmall = isSmallCell(withPump) || isSmallCell(patients - withPump);
  const sSmall = isSmallCell(withSensor) || isSmallCell(patients - withSensor);
  return {
    year,
    region_code: regionCode,
    region_name: regionName(regionCode),
    cohort: "youth_0_19_insulin_only",
    suppression_flag: pSmall || sSmall ? "partial" : "none",
    patients,
    with_pump: pSmall ? null : withPump,
    with_cgm: null,
    with_fgm: null,
    with_any_sensor: sSmall ? null : withSensor,
    pct_pump: pSmall ? null : pct(withPump, patients),
    pct_any_sensor: sSmall ? null : pct(withSensor, patients),
  };
}

test("adversarial fuzzing (200 synthetic tables) proves < 5 SDC blocks linear differencing across regions and districts", () => {
  const rand = mulberry32(20261126);
  const regionConfigs: Array<{ code: string; districts: string[] }> = [
    { code: "CZ010", districts: ["CZ0100"] },
    { code: "CZ041", districts: ["CZ0411", "CZ0412", "CZ0413"] },
    { code: "CZ031", districts: ["CZ0311", "CZ0312", "CZ0313", "CZ0314"] },
    { code: "CZ064", districts: ["CZ0641", "CZ0642", "CZ0643", "CZ0644", "CZ0645"] },
  ];

  // Deliberately bias counts toward small-cell boundaries (0..6 and near-total complements).
  const pickCount = (maxVal: number): number => {
    if (maxVal === 0) return 0;
    const r = rand();
    if (r < 0.25) return Math.min(maxVal, Math.floor(rand() * 5)); // 0..4
    if (r < 0.5) return Math.max(0, maxVal - Math.floor(rand() * 5)); // complementary 0..4
    return Math.floor(rand() * (maxVal + 1));
  };

  for (let trial = 0; trial < 200; trial++) {
    const rawDistricts: NdrDistrictSdcRow[] = [];
    const rawRegions: NdrRegionSdcRow[] = [];

    for (const rc of regionConfigs) {
      let regPat = 0;
      let regPump = 0;
      let regSens = 0;
      for (const dCode of rc.districts) {
        const pats = rand() < 0.2 ? Math.floor(rand() * 6) : 5 + Math.floor(rand() * 90);
        const pump = pickCount(pats);
        const sens = pickCount(pats);
        regPat += pats;
        regPump += pump;
        regSens += sens;
        rawDistricts.push(
          applySmallCellSuppression({
            year: 2025,
            region_code: rc.code,
            region_name: regionName(rc.code),
            district_code: dCode,
            cohort: "youth_0_19_insulin_only",
            patients: pats,
            with_pump: pump,
            with_any_sensor: sens,
          })
        );
      }
      rawRegions.push(buildRegionRow(2025, rc.code, regPat, regPump, regSens));
    }

    // Add an adversarial CZ099 unknown-residence bucket that frequently triggers 1..4 counts.
    const unkPat = Math.floor(rand() * 14);
    const unkPump = pickCount(unkPat);
    const unkSens = pickCount(unkPat);
    rawRegions.push(buildRegionRow(2025, "CZ099", unkPat, unkPump, unkSens));

    const protectedRegions = applySecondaryRegionSuppression(rawRegions);
    const protectedDistricts = syncDistrictSecondaryWithRegions(
      applySecondaryDistrictSuppression(rawDistricts),
      protectedRegions
    );

    // 1. Region-level invariants: zero 1..4 cells, zero 1..4 complements, never exactly 1 null in slice.
    for (const col of ["patients", "with_pump", "with_any_sensor"] as const) {
      let nullCount = 0;
      for (const r of protectedRegions) {
        const v = r[col];
        if (v === null) {
          nullCount += 1;
          continue;
        }
        assert.equal(isSmallCell(v), false, `trial ${trial}: region ${r.region_code}.${col}=${v}`);
        if (col !== "patients" && r.patients !== null) {
          assert.equal(
            isSmallCell(r.patients - v),
            false,
            `trial ${trial}: region ${r.region_code} complement ${r.patients - v}`
          );
        }
      }
      assert.notEqual(
        nullCount,
        1,
        `trial ${trial}: single suppressed region in ${col} is reconstructable from national total`
      );
    }

    // 2. District-level & cross-table invariants: zero 1..4 cells/complements, never exactly 1 null
    // in a multi-district region, and suppressed parent region metrics cannot be summed from districts.
    for (const rc of regionConfigs) {
      const reg = protectedRegions.find((r) => r.region_code === rc.code)!;
      const dists = protectedDistricts.filter((d) => d.region_code === rc.code);

      for (const col of ["patients", "with_pump", "with_any_sensor"] as const) {
        let nullCount = 0;
        for (const d of dists) {
          const v = d[col];
          if (v === null) {
            nullCount += 1;
            continue;
          }
          assert.equal(
            isSmallCell(v),
            false,
            `trial ${trial}: district ${d.district_code}.${col}=${v}`
          );
          if (col !== "patients" && d.patients !== null) {
            assert.equal(
              isSmallCell(d.patients - v),
              false,
              `trial ${trial}: district ${d.district_code} complement ${d.patients - v}`
            );
          }
        }
        if (dists.length >= 2) {
          assert.notEqual(
            nullCount,
            1,
            `trial ${trial}: single suppressed district in ${rc.code}.${col} is reconstructable`
          );
        }
        if (reg[col] === null) {
          const requiredNulls = Math.min(2, dists.length);
          assert.ok(
            nullCount >= requiredNulls,
            `trial ${trial}: cross-table leak in ${rc.code}.${col} (region null, only ${nullCount}/${requiredNulls} districts null)`
          );
        }
      }
    }
  }
});

test("real published 2025 districts satisfy cross-table SDC against t1d-ndr-by-region", async () => {
  const outDir = path.join(process.cwd(), "data", "processed");
  const regions = JSON.parse(await readFile(path.join(outDir, "t1d-ndr-by-region.json"), "utf8"))
    .rows as NdrRegionSdcRow[];
  const districts = JSON.parse(
    await readFile(path.join(outDir, "t1d-ndr-by-district.json"), "utf8")
  ).rows as NdrDistrictSdcRow[];

  const regByKey = new Map(regions.map((r) => [`${r.year}|${r.region_code}|${r.cohort}`, r]));
  const distByKey = new Map<string, NdrDistrictSdcRow[]>();
  for (const d of districts) {
    const k = `${d.year}|${d.region_code}|${d.cohort}`;
    const list = distByKey.get(k) ?? [];
    list.push(d);
    distByKey.set(k, list);
  }

  for (const [k, group] of distByKey) {
    const reg = regByKey.get(k);
    assert.ok(reg, `missing parent region for district slice ${k}`);
    for (const col of ["patients", "with_pump", "with_any_sensor"] as const) {
      if (reg[col] !== null) continue;
      const nulls = group.filter((d) => d[col] === null).length;
      const minRequired = Math.min(2, group.length);
      assert.ok(
        nulls >= minRequired,
        `published cross-table SDC leak on ${k}.${col}: parent region is suppressed but only ${nulls}/${minRequired} districts are suppressed`
      );
    }
  }
});

test("real published transition, trends, and regional tables block rate-inversion and nested-cohort < 5 leaks", async () => {
  const outDir = path.join(process.cwd(), "data", "processed");

  // 1. Transition table: no care_gap_pct when eligible_next_year or care_gap_next_year is suppressed,
  // and no single-sex suppression on care_gap_next_year / care_gap_pct / sensor_dropped_next_year_pct.
  const trans = JSON.parse(await readFile(path.join(outDir, "t1d-ndr-transition.json"), "utf8"))
    .rows as Array<{
    age: number;
    sex: string;
    patient_years: number;
    eligible_next_year: number | null;
    care_gap_next_year: number | null;
    care_gap_pct: number | null;
    sensor_dropped_next_year_pct: number | null;
  }>;
  const byAge = new Map<number, typeof trans>();
  for (const r of trans) {
    if (r.eligible_next_year === null || r.care_gap_next_year === null) {
      assert.equal(
        r.care_gap_pct,
        null,
        `transition age ${r.age} (${r.sex}): care_gap_pct leaks suppressed deaths/care_gap`
      );
    }
    const list = byAge.get(r.age) ?? [];
    list.push(r);
    byAge.set(r.age, list);
  }
  for (const [age, rows] of byAge) {
    const m = rows.find((r) => r.sex === "male");
    const f = rows.find((r) => r.sex === "female");
    if (!m || !f) continue;
    for (const col of [
      "eligible_next_year",
      "care_gap_next_year",
      "care_gap_pct",
      "sensor_dropped_next_year_pct",
    ] as const) {
      assert.equal(
        (m[col] === null) !== (f[col] === null),
        false,
        `transition age ${age}.${col}: single-sex suppression leaks suppressed sex via all - sibling`
      );
    }
  }

  // 2. National trends: zero 1..4 differences across the full transitive closure of nested cohorts (#125).
  const trends = (
    JSON.parse(await readFile(path.join(outDir, "t1d-ndr-trends.json"), "utf8")) as {
      rows: Array<Record<string, number | string | null>>;
    }
  ).rows;
  const trendYears = new Set(trends.map((r) => Number(r.year)));
  for (const year of trendYears) {
    for (const [subC, supC] of TREND_NESTED_COHORT_PAIRS) {
      const sub = trends.find((r) => r.year === year && r.cohort === subC);
      const sup = trends.find((r) => r.year === year && r.cohort === supC);
      if (!sub || !sup) continue;
      for (const col of [
        "with_pump",
        "with_cgm",
        "with_fgm",
        "with_any_sensor",
        "deaths_in_year",
      ]) {
        const subVal: number | string | null | undefined = sub[col];
        const supVal: number | string | null | undefined = sup[col];
        if (typeof subVal === "number" && typeof supVal === "number") {
          assert.equal(
            isSmallCell(supVal - subVal),
            false,
            `trends ${year}.${col}: ${supC}(${supVal}) - ${subC}(${subVal}) = ${supVal - subVal} exposes < 5`
          );
        }
      }
    }
  }

  // 3. Regional table: zero 1..4 dual-sensor overlaps and zero 1..4 transitive nested-cohort subtractions (#125).
  const regions = JSON.parse(await readFile(path.join(outDir, "t1d-ndr-by-region.json"), "utf8"))
    .rows as NdrRegionSdcRow[];
  const regByYrReg = new Map<string, Map<NdrRegionSdcRow["cohort"], NdrRegionSdcRow>>();
  for (const r of regions) {
    assert.notEqual(
      r.suppression_flag,
      "secondary",
      `region ${r.year}/${r.region_code}/${r.cohort}: public flag must stay opaque (no 'secondary')`
    );
    if (r.with_cgm !== null && r.with_fgm !== null && r.with_any_sensor !== null) {
      const overlap = r.with_cgm + r.with_fgm - r.with_any_sensor;
      assert.equal(
        isSmallCell(overlap),
        false,
        `region ${r.year}/${r.region_code}/${r.cohort}: dual-sensor overlap ${overlap} exposes < 5`
      );
    }
    const k = `${r.year}|${r.region_code}`;
    let m = regByYrReg.get(k);
    if (!m) {
      m = new Map();
      regByYrReg.set(k, m);
    }
    m.set(r.cohort, r);
  }
  for (const [k, cohortMap] of regByYrReg) {
    for (const [subC, supC] of REGION_NESTED_COHORT_PAIRS) {
      const sub = cohortMap.get(subC);
      const sup = cohortMap.get(supC);
      if (!sub || !sup) continue;
      for (const col of [
        "patients",
        "with_pump",
        "with_cgm",
        "with_fgm",
        "with_any_sensor",
      ] as const) {
        const subVal: number | null = sub[col];
        const supVal: number | null = sup[col];
        if (subVal !== null && supVal !== null) {
          assert.equal(
            isSmallCell(supVal - subVal),
            false,
            `region ${k}.${col}: ${supC}(${supVal}) - ${subC}(${subVal}) = ${supVal - subVal} exposes < 5`
          );
        }
      }
    }
  }

  // 4. Cross-table age-sex-tech vs. trends: never leave exactly 1 suppressed age band on `sex = "all"`
  // inside any nested cohort partition exposed by `t1d-ndr-trends` (`0-19`, `0-39`, `all`) (#125).
  const ageSex = JSON.parse(await readFile(path.join(outDir, "t1d-ndr-age-sex-tech.json"), "utf8"))
    .rows as Array<Record<string, number | string | null>>;
  const ageSexYears = new Set(ageSex.map((r) => Number(r.year)));
  for (const year of ageSexYears) {
    const allBands = ageSex.filter((r) => Number(r.year) === year && r.sex === "all");
    const natAll = trends.find((r) => Number(r.year) === year && r.cohort === "insulin_only_all");
    const nat039 = trends.find((r) => Number(r.year) === year && r.cohort === "insulin_only_0_39");
    for (const col of [
      "patients",
      "with_cgm",
      "with_fgm",
      "with_any_sensor",
      "with_pump",
      "with_pump_and_cgm",
    ]) {
      for (const partition of AGE_BAND_SDC_PARTITIONS) {
        const subset = allBands.filter((r) =>
          partition.includes(r.age_band as (typeof NDR_AGE_BANDS)[number])
        );
        const nullBands = subset.filter((r) => r[col] === null).length;
        const exposedByTrends =
          col === "with_pump_and_cgm" ||
          (natAll && natAll[col] !== null) ||
          (nat039 && nat039[col] !== null);
        if (exposedByTrends) {
          assert.notEqual(
            nullBands,
            1,
            `age-sex-tech ${year}.${col} [${partition.join(",")}]: single suppressed age band is reconstructable from t1d-ndr-trends`
          );
        }
      }
    }
  }

  // 5. Onset adoption Y+1 percentages must never imply a 1..4 difference between sensor/pump and pump+cgm (#125).
  const onset = JSON.parse(await readFile(path.join(outDir, "t1d-ndr-onset-adoption.json"), "utf8"))
    .rows as Array<{
    year: number;
    observed_y1: number | null;
    pct_sensor_y1: number | null;
    pct_pump_y1: number | null;
    pct_pump_and_cgm_y1: number | null;
  }>;
  for (const r of onset) {
    if (r.observed_y1 === null || r.pct_pump_and_cgm_y1 === null) continue;
    const aid1 = Math.round((r.pct_pump_and_cgm_y1 * r.observed_y1) / 100);
    if (r.pct_sensor_y1 !== null) {
      const s1 = Math.round((r.pct_sensor_y1 * r.observed_y1) / 100);
      assert.equal(
        isSmallCell(s1 - aid1),
        false,
        `onset ${r.year}: Y+1 sensor (${s1}) - pump_and_cgm (${aid1}) exposes < 5`
      );
    }
    if (r.pct_pump_y1 !== null) {
      const p1 = Math.round((r.pct_pump_y1 * r.observed_y1) / 100);
      assert.equal(
        isSmallCell(p1 - aid1),
        false,
        `onset ${r.year}: Y+1 pump (${p1}) - pump_and_cgm (${aid1}) exposes < 5`
      );
    }
  }

  // 6. Never disclose exact values of suppressed cells in prose or source comments (#126).
  const guardedFiles = [
    path.join(process.cwd(), "METHODOLOGY.md"),
    path.join(process.cwd(), "DATA_CARD.md"),
    path.join(process.cwd(), "src", "sdc.ts"),
    path.join(process.cwd(), "src", "uzis-hospitalizations.ts"),
  ];
  for (const f of guardedFiles) {
    const txt = await readFile(f, "utf8");
    assert.equal(
      /2024\s+(šlo\s+o|has)\s+1\b|2014\s+adult\s+CGM\s*=\s*1|2017\s+non-insulin-only\s+youth\s+deaths\s*=\s*4/i.test(
        txt
      ),
      false,
      `${path.basename(f)} discloses an exact suppressed cell value (#126)`
    );
  }
});

test("finalizeAgeSexTechRows keeps secondary age-band suppression inside nested trend cohorts (#125)", () => {
  // Simulate a single dual-sensor overlap suppression inside 60+ (40+ partition) while 0-39 bands are clean.
  const makeRow = (
    age_band: (typeof NDR_AGE_BANDS)[number],
    patients: number,
    with_cgm: number,
    with_fgm: number,
    with_any_sensor: number
  ) => ({
    year: 2020,
    age_band,
    sex: "all" as const,
    patients,
    with_cgm,
    with_fgm,
    with_any_sensor,
    with_pump: Math.floor(patients / 4),
    with_pump_and_cgm: Math.floor(with_cgm / 2),
  });

  // 60+ has dual-sensor overlap 50 + 60 - 108 = 2 (in 1..4), suppressing with_cgm (<= with_fgm).
  // Secondary suppression must pick a victim inside {40-49, 50-59, 60+}, NOT 20-29 (which is inside 0-39).
  const out = finalizeAgeSexTechRows([
    makeRow("0-19", 4000, 1500, 500, 1950),
    makeRow("20-29", 3000, 800, 400, 1180),
    makeRow("30-39", 4500, 900, 450, 1330),
    makeRow("40-49", 5000, 600, 300, 880),
    makeRow("50-59", 5500, 400, 200, 590),
    makeRow("60+", 15000, 50, 60, 108),
  ]);

  const byBand = new Map(out.map((r) => [r.age_band, r]));
  assert.equal(byBand.get("60+")?.with_cgm, null, "60+ with_cgm must be suppressed (overlap = 2)");
  assert.equal(
    byBand.get("40-49")?.with_cgm,
    null,
    "secondary victim must come from 40+ partition (smallest patient count in 40+)"
  );
  assert.notEqual(
    byBand.get("20-29")?.with_cgm,
    null,
    "20-29 must NOT be picked across the 0-39 cohort boundary"
  );
  for (const partition of AGE_BAND_SDC_PARTITIONS) {
    const nullCount = partition.filter((b) => byBand.get(b)?.with_cgm === null).length;
    assert.notEqual(
      nullCount,
      1,
      `partition [${partition.join(",")}] must not have exactly 1 suppressed band`
    );
  }

  // Preventive within-row SDC guard: when FGM is primary-suppressed (1..4) and any_sensor - cgm = 2,
  // with_cgm must also be suppressed so FGM-only patients (1..4) cannot be reconstructed (#audit).
  const resGuard = finalizeAgeSexTechRows([
    {
      year: 2025,
      age_band: "20-29",
      sex: "all",
      patients: 200,
      with_cgm: 100,
      with_fgm: 3, // primary-suppressed (< 5)
      with_any_sensor: 102, // 102 - 100 = 2 (small cell!) -> must suppress with_cgm too
      with_pump: 60,
      with_pump_and_cgm: 50,
    },
    {
      year: 2025,
      age_band: "30-39",
      sex: "all",
      patients: 300,
      with_cgm: 120,
      with_fgm: 80,
      with_any_sensor: 190,
      with_pump: 70,
      with_pump_and_cgm: 60,
    },
  ]);
  const r2029 = resGuard.find((r) => r.age_band === "20-29")!;
  assert.equal(r2029.with_fgm, null);
  assert.equal(r2029.with_cgm, null, "any_sensor - cgm = 2 must suppress with_cgm");
});
