// Cross-table mathematical invariants across published NDR, NRPZS, and NR-04-82 tables:
// - row-level algebraic bounds & exact integer-scaled percentage recomputation
// - 4-band pediatric sums === youth_0_19_insulin_only & age-sex-tech 0-19
// - 6-band age-sex sums === insulin_only_0_39 & insulin_only_all
// - onset-by-age persistence, 10-year averages & 0-39 share totals (~100%)
// - 77 LAU-1 district clinic totals === 14 regional clinic totals (with inclusion-exclusion)
// - set-theoretic quarterly vs. annual device bounds (max(Q) <= annual <= sum(Q))
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";

const OUT_DIR = path.join(process.cwd(), "data", "processed");

test("cross-table NDR age/sex sums, clinics-district totals, onset shares, and row-level percentage formulas hold", async () => {
  const readJson = async <T>(name: string): Promise<T> =>
    JSON.parse(await readFile(path.join(OUT_DIR, name), "utf8")) as T;

  const expectedPct = (num: number, den: number) => Math.round((num * 10000) / den) / 100;
  const assertPctMatches = (
    label: string,
    actual: number | null,
    num: number | null,
    den: number | null
  ) => {
    if (actual === null || num === null || den === null || den <= 0) return;
    assert.ok(num >= 0 && num <= den, `${label}: numerator ${num} outside [0, ${den}]`);
    const exp = expectedPct(num, den);
    assert.equal(actual, exp, `${label}: pct ${actual} != exact ${exp} (${num}/${den})`);
  };

  type NdrTrendRow = {
    year: number;
    cohort: string;
    patients: number;
    with_pump: number | null;
    with_cgm: number | null;
    with_fgm: number | null;
    with_any_sensor: number | null;
    pct_pump: number | null;
    pct_any_sensor: number | null;
  };
  type NdrBandRow = {
    year: number;
    age_band: string;
    sex: string;
    patients: number | null;
    with_any_sensor: number | null;
    with_cgm: number | null;
    with_fgm: number | null;
    with_pump: number | null;
    with_pump_and_cgm: number | null;
    pct_any_sensor: number | null;
    pct_cgm: number | null;
    pct_fgm: number | null;
    pct_pump: number | null;
    pct_pump_and_cgm: number | null;
    pct_cgm_among_pump?: number | null;
  };
  type OnsetByAgeRow = {
    window: string;
    age_band: string;
    sex: string;
    new_patients_y0: number | null;
    persistent_y0_y1: number | null;
    annual_avg_persistent: number | null;
    share_of_0_39_persistent_pct: number | null;
    with_sensor_y0: number | null;
    with_pump_y0: number | null;
    pct_sensor_y0: number | null;
    pct_pump_y0: number | null;
  };

  const [trends, ageSex, pedBands, onsetByAge, clinicsReg, clinicsDist] = await Promise.all([
    readJson<{ rows: NdrTrendRow[] }>("t1d-ndr-trends.json"),
    readJson<{ rows: NdrBandRow[] }>("t1d-ndr-age-sex-tech.json"),
    readJson<{ rows: NdrBandRow[] }>("t1d-ndr-pediatric-age-bands.json"),
    readJson<{ rows: OnsetByAgeRow[] }>("t1d-ndr-onset-by-age.json"),
    readJson<{
      rows: Array<{
        region_code: string;
        total_sites: number;
        adult_diabetology_sites: number;
        paediatric_diabetology_sites: number;
        both_diabetology_sites: number;
      }>;
    }>("t1d-clinics-by-region.json"),
    readJson<{
      rows: Array<{
        region_code: string;
        district_code: string;
        total_sites: number;
        adult_diabetology_sites: number;
        paediatric_diabetology_sites: number;
        both_diabetology_sites: number;
      }>;
    }>("t1d-clinics-by-district.json"),
  ]);

  // 1. Row-level algebraic bounds and exact percentage recalculation on NDR tables.
  for (const r of trends.rows) {
    assertPctMatches(`trends ${r.year} ${r.cohort} pump`, r.pct_pump, r.with_pump, r.patients);
    assertPctMatches(
      `trends ${r.year} ${r.cohort} sensor`,
      r.pct_any_sensor,
      r.with_any_sensor,
      r.patients
    );
  }
  const checkBandRows = (tableName: string, rows: NdrBandRow[]) => {
    for (const r of rows) {
      const tag = `${tableName} ${r.year} ${r.age_band} ${r.sex}`;
      if (r.with_pump_and_cgm !== null && r.with_pump !== null) {
        assert.ok(r.with_pump_and_cgm <= r.with_pump, `${tag}: pump_and_cgm > pump`);
      }
      if (r.with_pump_and_cgm !== null && r.with_cgm !== null) {
        assert.ok(r.with_pump_and_cgm <= r.with_cgm, `${tag}: pump_and_cgm > cgm`);
      }
      if (r.with_cgm !== null && r.with_any_sensor !== null) {
        assert.ok(r.with_cgm <= r.with_any_sensor, `${tag}: cgm > any_sensor`);
      }
      if (r.with_fgm !== null && r.with_any_sensor !== null) {
        assert.ok(r.with_fgm <= r.with_any_sensor, `${tag}: fgm > any_sensor`);
      }
      assertPctMatches(`${tag} any_sensor`, r.pct_any_sensor, r.with_any_sensor, r.patients);
      assertPctMatches(`${tag} cgm`, r.pct_cgm, r.with_cgm, r.patients);
      assertPctMatches(`${tag} fgm`, r.pct_fgm, r.with_fgm, r.patients);
      assertPctMatches(`${tag} pump`, r.pct_pump, r.with_pump, r.patients);
      assertPctMatches(`${tag} pump_and_cgm`, r.pct_pump_and_cgm, r.with_pump_and_cgm, r.patients);
      if (r.pct_cgm_among_pump !== undefined) {
        assertPctMatches(
          `${tag} cgm_among_pump`,
          r.pct_cgm_among_pump,
          r.with_pump_and_cgm,
          r.with_pump
        );
      }
    }
  };
  checkBandRows("age-sex-tech", ageSex.rows);
  checkBandRows("pediatric-age-bands", pedBands.rows);

  // 2. Pediatric 4-band sums (0-4 + 5-9 + 10-14 + 15-19) must equal youth_0_19_insulin_only (2015-2025)
  //    and age-sex-tech 0-19 (2018-2025) across all unsuppressed years & sexes.
  const trendMap = new Map(trends.rows.map((r) => [`${r.year}|${r.cohort}`, r]));
  const ageSexMap = new Map(ageSex.rows.map((r) => [`${r.year}|${r.age_band}|${r.sex}`, r]));
  const pedYears = [...new Set(pedBands.rows.map((r) => r.year))];
  assert.ok(
    pedYears.length >= 10,
    `expected >= 10 years in pediatric-age-bands, got ${pedYears.length}`
  );
  for (const year of pedYears) {
    const fourAll = pedBands.rows.filter((r) => r.year === year && r.sex === "all");
    assert.equal(fourAll.length, 4, `expected 4 pediatric bands for ${year}`);
    const natYouth = trendMap.get(`${year}|youth_0_19_insulin_only`);
    assert.ok(natYouth, `missing youth_0_19_insulin_only in trends for ${year}`);
    if (fourAll.every((r) => r.patients !== null)) {
      const sumPat = fourAll.reduce((s, r) => s + r.patients!, 0);
      assert.equal(sumPat, natYouth.patients, `pediatric 4-band patients sum != trends in ${year}`);
    }
    if (natYouth.with_pump !== null && fourAll.every((r) => r.with_pump !== null)) {
      const sumPump = fourAll.reduce((s, r) => s + r.with_pump!, 0);
      assert.equal(sumPump, natYouth.with_pump, `pediatric 4-band pump sum != trends in ${year}`);
    }
    for (const sex of ["all", "male", "female"] as const) {
      const parent019 = ageSexMap.get(`${year}|0-19|${sex}`);
      if (!parent019) continue;
      const fourSex = pedBands.rows.filter((r) => r.year === year && r.sex === sex);
      if (parent019.patients !== null && fourSex.every((r) => r.patients !== null)) {
        assert.equal(
          fourSex.reduce((s, r) => s + r.patients!, 0),
          parent019.patients,
          `pediatric 4-band (${sex}) patients sum != age-sex-tech 0-19 in ${year}`
        );
      }
      if (parent019.with_pump !== null && fourSex.every((r) => r.with_pump !== null)) {
        assert.equal(
          fourSex.reduce((s, r) => s + r.with_pump!, 0),
          parent019.with_pump,
          `pediatric 4-band (${sex}) pump sum != age-sex-tech 0-19 in ${year}`
        );
      }
    }
  }

  // 3. age-sex-tech band sums must match insulin_only_0_39 and insulin_only_all in trends (2018-2025),
  //    and male + female must never exceed all (nor leave a 1..4 unknown-sex residual).
  const ageSexYears = [...new Set(ageSex.rows.map((r) => r.year))];
  assert.ok(
    ageSexYears.length >= 7,
    `expected >= 7 years in age-sex-tech, got ${ageSexYears.length}`
  );
  for (const year of ageSexYears) {
    const b039 = ["0-19", "20-29", "30-39"].map((b) => ageSexMap.get(`${year}|${b}|all`)!);
    const nat039 = trendMap.get(`${year}|insulin_only_0_39`)!;
    if (b039.every((r) => r.patients !== null)) {
      assert.equal(
        b039.reduce((s, r) => s + r.patients!, 0),
        nat039.patients,
        `age-sex-tech 0-39 sum != trends insulin_only_0_39 in ${year}`
      );
    }
    const bAll = ["0-19", "20-29", "30-39", "40-49", "50-59", "60+"].map((b) =>
      ageSexMap.get(`${year}|${b}|all`)!
    );
    const natAll = trendMap.get(`${year}|insulin_only_all`)!;
    if (bAll.every((r) => r.patients !== null)) {
      assert.equal(
        bAll.reduce((s, r) => s + r.patients!, 0),
        natAll.patients,
        `age-sex-tech 6-band sum != trends insulin_only_all in ${year}`
      );
    }
    for (const band of ["0-19", "20-29", "30-39", "40-49", "50-59", "60+"]) {
      const a = ageSexMap.get(`${year}|${band}|all`);
      const m = ageSexMap.get(`${year}|${band}|male`);
      const f = ageSexMap.get(`${year}|${band}|female`);
      if (a?.patients !== null && m?.patients !== null && f?.patients !== null && a && m && f) {
        const diff = a.patients - m.patients - f.patients;
        assert.ok(
          diff === 0 || diff >= 5,
          `age-sex-tech ${year} ${band}: invalid all-male-female residual (${diff})`
        );
      }
    }
  }

  // 4. Onset-by-age invariants: persistent <= Y0, annual avg === persistent/10, 0-39 shares sum to 100%.
  const under40Bands = new Set([
    "0-4",
    "5-9",
    "10-14",
    "15-19",
    "20-24",
    "25-29",
    "30-34",
    "35-39",
  ]);
  for (const r of onsetByAge.rows) {
    if (r.new_patients_y0 !== null && r.persistent_y0_y1 !== null) {
      assert.ok(
        r.persistent_y0_y1 <= r.new_patients_y0,
        `onset-by-age ${r.age_band} ${r.sex}: persistent > Y0`
      );
    }
    if (r.persistent_y0_y1 !== null && r.annual_avg_persistent !== null) {
      // The onset window grows by one year with every new NDR year, so it is read from the row.
      const [first, last] = r.window.split("-").map(Number);
      assert.equal(
        r.annual_avg_persistent,
        Math.round((r.persistent_y0_y1 / (last! - first! + 1)) * 10) / 10,
        `onset-by-age ${r.age_band} ${r.sex}: annual_avg_persistent mismatch`
      );
    }
    assertPctMatches(
      `onset-by-age ${r.age_band} ${r.sex} sensor_y0`,
      r.pct_sensor_y0,
      r.with_sensor_y0,
      r.new_patients_y0
    );
    assertPctMatches(
      `onset-by-age ${r.age_band} ${r.sex} pump_y0`,
      r.pct_pump_y0,
      r.with_pump_y0,
      r.new_patients_y0
    );
    if (!under40Bands.has(r.age_band)) {
      assert.equal(
        r.share_of_0_39_persistent_pct,
        null,
        `onset-by-age ${r.age_band}: 40+ band must have null share_of_0_39_persistent_pct`
      );
    }
  }
  for (const sex of ["all", "male", "female"] as const) {
    const shareSum = onsetByAge.rows
      .filter((r) => r.sex === sex && under40Bands.has(r.age_band))
      .reduce((s, r) => s + (r.share_of_0_39_persistent_pct ?? 0), 0);
    assert.ok(
      shareSum >= 99.8 && shareSum <= 100.2,
      `onset-by-age ${sex}: 0-39 shares sum to ${shareSum} (expected ~100%)`
    );
  }

  // 5. Clinics districts (77) must sum identically to all 14 regions and obey inclusion-exclusion per district.
  const distByReg = new Map<string, { total: number; adult: number; paed: number; both: number }>();
  for (const d of clinicsDist.rows) {
    assert.equal(
      d.adult_diabetology_sites + d.paediatric_diabetology_sites - d.both_diabetology_sites,
      d.total_sites,
      `clinic inclusion-exclusion mismatch in district ${d.district_code}`
    );
    const acc = distByReg.get(d.region_code) ?? { total: 0, adult: 0, paed: 0, both: 0 };
    acc.total += d.total_sites;
    acc.adult += d.adult_diabetology_sites;
    acc.paed += d.paediatric_diabetology_sites;
    acc.both += d.both_diabetology_sites;
    distByReg.set(d.region_code, acc);
  }
  assert.equal(
    clinicsDist.rows.length,
    77,
    "expected all 77 LAU-1 districts in t1d-clinics-by-district"
  );
  for (const r of clinicsReg.rows) {
    const sum = distByReg.get(r.region_code);
    assert.ok(sum, `missing district rows for region ${r.region_code}`);
    assert.equal(sum.total, r.total_sites, `district total_sites sum != region ${r.region_code}`);
    assert.equal(
      sum.adult,
      r.adult_diabetology_sites,
      `district adult sum != region ${r.region_code}`
    );
    assert.equal(
      sum.paed,
      r.paediatric_diabetology_sites,
      `district paediatric sum != region ${r.region_code}`
    );
    assert.equal(
      sum.both,
      r.both_diabetology_sites,
      `district both sum != region ${r.region_code}`
    );
  }

  // 6. Set-theoretic quarterly vs annual device bounds (#167):
  //    for every (year, vzp_code, age_group_code), max(Q) <= annual_unique <= sum(Q).
  const [devYear, devQ] = await Promise.all([
    readJson<{
      rows: Array<{
        year: number;
        vzp_code: string;
        age_group_code: number;
        unique_patients_year: number;
      }>;
    }>("t1d-devices-by-age.json"),
    readJson<{
      rows: Array<{
        year: number;
        quarter: number;
        vzp_code: string;
        age_group_code: number;
        unique_patients_quarter: number;
      }>;
    }>("t1d-devices-quarterly.json"),
  ]);
  const annualMap = new Map(
    devYear.rows.map((r) => [`${r.year}|${r.vzp_code}|${r.age_group_code}`, r.unique_patients_year])
  );
  const qStats = new Map<string, { maxQ: number; sumQ: number }>();
  for (const r of devQ.rows) {
    const k = `${r.year}|${r.vzp_code}|${r.age_group_code}`;
    const s = qStats.get(k) ?? { maxQ: 0, sumQ: 0 };
    if (r.unique_patients_quarter > s.maxQ) s.maxQ = r.unique_patients_quarter;
    s.sumQ += r.unique_patients_quarter;
    qStats.set(k, s);
  }
  assert.ok(qStats.size >= 500, `expected >= 500 quarterly device series, got ${qStats.size}`);
  for (const [k, s] of qStats) {
    const ann = annualMap.get(k);
    assert.ok(ann !== undefined, `quarterly key ${k} missing in t1d-devices-by-age`);
    assert.ok(
      s.maxQ <= ann && ann <= s.sumQ,
      `device set-union violation for ${k}: maxQ=${s.maxQ}, annual=${ann}, sumQ=${s.sumQ}`
    );
  }
});
