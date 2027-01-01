// Automated verification controls (#52):
// 1. Codelist-to-data value parity across all published CSVs against data/processed/codelists.csv
// 2. Year-over-year structural-break scanner across all 8 annual time-series tables
// 3. Cross-table sum reconciliation (NR-04-68 prescribing, NR-04-46 commuting, SUKL dispensing)
// 4. Independent VZP manufacturer_name and VYR hygiene verification
// 5. Mutation-style boundary tests for SUKL integer rounding and locale-independent sorting
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import {
  ACADEMIC_TITLE_RE,
  isNaturalPersonSupplier,
  isUntitledNaturalPersonSupplier,
  vzpManufacturerName,
} from "../../src/classify.ts";
import type { DeviceCommutingDistrictRow } from "../../src/commuting-sdc.ts";
import { splitCsvLine } from "../../src/csv.ts";
import type { PrescribingRegionRow } from "../../src/device-prescribing-tables.ts";
import {
  buildSuklDispensingTables,
  type GlucagonDispensingRow,
  type InsulinDispensingRow,
} from "../../src/sukl-dispensing-sdc.ts";
import { emptyAggregate, parseThousandths, roundPackages } from "../../src/sukl-erecept.ts";
import { compareCodeUnits } from "../../src/text-format.ts";

const OUT_DIR = path.join(process.cwd(), "data", "processed");
const readJson = async <T>(file: string): Promise<T> =>
  JSON.parse(await readFile(path.join(OUT_DIR, file), "utf8")) as T;

function groupBy<T>(rows: readonly T[], keyFn: (r: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const r of rows) {
    const k = keyFn(r);
    const list = m.get(k);
    if (list) list.push(r);
    else m.set(k, [r]);
  }
  return m;
}

const DIRECT_CODELIST = Object.fromEntries(
  (
    "cohort:ndr_cohort cohort_id:closed_transition_cohort category:device_category " +
    "device_category:device_category site_type:prescribing_site_type " +
    "suppression_flag:suppression_flag change_type:vzp_change_type " +
    "district_code:district_lau1 top_dest_district_code:district_lau1 " +
    "age_group_code:nzis_age_group product_class:insulin_product_class atc:insulin_atc7 " +
    "specialty_group:e10_specialty_group document_type:document_type " +
    "facility_kind:clinic_facility_kind approval_flag:vzp_approval_flag " +
    "pack_type:vzp_pack_type unit:vzp_unit hospital_type:hospital_type device:persistence_device " +
    "top_other_region_code:region_nuts3"
  )
    .split(" ")
    .map((pair) => pair.split(":") as [string, string])
);

test("1. codelists.csv covers 100% of observed codified values across published CSVs", async () => {
  const rawCl = await readFile(path.join(OUT_DIR, "codelists.csv"), "utf8");
  const cl = new Map<string, { codes: Set<string>; labels: Set<string> }>();
  for (const line of rawCl.trim().split(/\r?\n/).slice(1)) {
    const [list, code, label] = splitCsvLine(line, ",");
    assert.ok(list && code, `malformed codelists.csv row: ${line}`);
    let entry = cl.get(list);
    if (!entry) cl.set(list, (entry = { codes: new Set(), labels: new Set() }));
    entry.codes.add(code);
    if (label) entry.labels.add(label);
  }
  assert.ok(cl.size >= 28, `expected >= 28 codelists, got ${cl.size}`);

  const used = new Set<string>();
  const use = (name: string, kind: "codes" | "labels" = "codes"): Set<string> => {
    const e = cl.get(name);
    assert.ok(e, `missing codelist "${name}"`);
    used.add(name);
    return e[kind];
  };
  type ColRule = { allowed: Set<string>; multi?: boolean };
  const BAND_MAP: Record<string, string> = {
    "t1d-ndr-age-sex-tech": "age_band_ndr",
    "t1d-ndr-mortality-smr": "age_band_ndr_smr",
    "t1d-deaths-underlying-cause": "age_band_deaths",
    "t1d-ndr-strict-insulin-only": "age_band_ndr_strict",
    "t1d-ndr-adjunct-therapy": "age_band_ndr_strict",
    "t1d-ndr-device-persistence": "age_band_ndr_persistence",
    "t1d-hospitalizations-commuting-by-region": "age_band_hosp_commuting",
  };
  const one = (name: string, kind: "codes" | "labels" = "codes"): ColRule => ({
    allowed: use(name, kind),
  });
  const ruleFor = (ds: string, col: string): ColRule | null => {
    if (DIRECT_CODELIST[col]) return one(DIRECT_CODELIST[col]!);
    if (col === "sex") return one(ds === "t1d-ndr-transition" ? "transition_sex" : "sex_stratum");
    if (col === "region_code") {
      const base = use("region_nuts3");
      const extra =
        ds === "t1d-device-prescribing-by-region"
          ? [...use("prescriber_region_extra")]
          : ds.startsWith("sukl-") || ds === "t1d-hospitalizations-commuting-by-region"
            ? ["CZ"]
            : [];
      return { allowed: extra.length > 0 ? new Set([...base, ...extra]) : base };
    }
    if (col === "age_group") {
      return ds.startsWith("t1d-device-prescribing-")
        ? one("prescribing_age_group")
        : one("nzis_age_group", "labels");
    }
    if (col === "age_band") return one(BAND_MAP[ds] ?? "age_band_hosp");
    if (col === "insulin_group" && !ds.startsWith("sukl-")) return one("insulin_group");
    if (col === "icd10_code" && ds === "t1d-diabetes-types-overview")
      return one("icd10_diabetes_type");
    if (col === "prescription_limit" || col === "prescription_limit_tier2") {
      return { allowed: use("vzp_prescription_limit"), multi: true };
    }
    return null;
  };

  const csvFiles = (await readdir(OUT_DIR))
    .filter((f) => f.endsWith(".csv") && f !== "codebook.csv" && f !== "codelists.csv")
    .sort(compareCodeUnits);
  assert.ok(csvFiles.length >= 42, `expected >= 42 CSVs, got ${csvFiles.length}`);

  const keyProc = use("key_diabetology_procedure");
  const orphans: string[] = [];
  let [checkedCols, checkedVals] = [0, 0];
  for (const file of csvFiles) {
    const ds = file.replace(/\.csv$/, "");
    const lines = (await readFile(path.join(OUT_DIR, file), "utf8")).trim().split(/\r?\n/);
    assert.ok(lines.length >= 2, `${file} has no data rows`);
    const headers = splitCsvLine(lines[0]!, ",");
    const rules = headers.flatMap((h, i) => {
      const rule = ruleFor(ds, h);
      return rule ? [{ h, i, rule }] : [];
    });
    checkedCols += rules.length;
    const iProc = ds === "t1d-procedures-e10" ? headers.indexOf("procedure_code") : -1;
    const iKey = ds === "t1d-procedures-e10" ? headers.indexOf("is_key_diabetology") : -1;
    for (let r = 1; r < lines.length; r++) {
      const cells = splitCsvLine(lines[r]!, ",");
      for (const { h, i, rule } of rules) {
        const raw = cells[i] ?? "";
        if (!raw) continue;
        checkedVals += 1;
        for (const v of rule.multi ? raw.split(",").map((s) => s.trim()) : [raw]) {
          if (!rule.allowed.has(v)) orphans.push(`${file}:${r + 1} ${h}="${v}"`);
        }
      }
      if (iProc >= 0 && iKey >= 0 && cells[iKey] === "true") {
        checkedVals += 1;
        if (!keyProc.has(cells[iProc]!)) orphans.push(`${file}:${r + 1} proc="${cells[iProc]}"`);
      }
    }
  }
  assert.deepEqual(orphans.slice(0, 20), [], `orphan codelist values (${orphans.length})`);
  assert.ok(checkedCols >= 100 && checkedVals >= 100_000, `coverage ${checkedCols}/${checkedVals}`);
  const unused = [...cl.keys()].filter((k) => !used.has(k));
  assert.deepEqual(unused, [], `unused codelists: ${unused.join(", ")}`);
});

// Documented historical breaks (>30% YoY on totals >= 200): [table, seriesRegex, minY, maxY, sign].
// Any new unexplained break on future refreshes fails CI loudly.
type BreakTuple = readonly [string, RegExp, number, number, "+" | "-"];
const BREAK_ALLOWLIST: readonly BreakTuple[] = [
  // NDR: 2015-2022 CGM/FGM reimbursement expansion (2019 statutory change) & 2023 youth AID pump surge
  ["t1d-ndr-trends", /\.(with_any_sensor|with_cgm|with_fgm)$/, 2015, 2022, "+"],
  ["t1d-ndr-trends", /^youth_0_19(?:_insulin_only)?\.with_pump$/, 2023, 2023, "+"],
  // NRHOSP: 2020 COVID-19 + CZ-DRG coding break, 2021 surgical/vascular recoding, 2015 E10.4 drop
  ["t1d-hospitalizations-e10", /^(total_cases|planned_cases|with_surgery_cases)$/, 2020, 2020, "-"],
  ["t1d-hospitalizations-e10", /^with_surgery_cases$/, 2021, 2021, "-"],
  ["t1d-hospitalizations-e10-subcodes", /^E10\.4$/, 2015, 2015, "-"],
  ["t1d-hospitalizations-e10-subcodes", /^E10\.[0578]$/, 2020, 2020, "-"],
  ["t1d-hospitalizations-e10-subcodes", /^E10\.5$/, 2021, 2021, "-"],
  // NR-04-78: 2022 pump-set/glucometer billing shift; 2022-2023 transmitter ramp & 2024 all-in-one shift
  ["t1d-devices-by-insurer", /^(pump_consumables|glucometer)\.(czk|pkg)$/, 2022, 2022, "+"],
  ["t1d-devices-by-insurer", /^cgm_transmitter_receiver\.pkg$/, 2022, 2023, "+"],
  ["t1d-devices-by-insurer", /^cgm_transmitter_receiver\.pkg$/, 2024, 2024, "-"],
  // NR-04-40: 2022-2025 pump/CGM/hypo/bolus/podiatry ramp, 13053 border noise, 2024 VZP HbA1c/AI retina
  ["t1d-procedures-e10", /^code:(06130|13075|13077|13081|13082|13083)$/, 2022, 2025, "+"],
  ["t1d-procedures-e10", /^code:13053$/, 2024, 2024, "+"],
  ["t1d-procedures-e10", /^code:13053$/, 2025, 2025, "-"],
  ["t1d-procedures-e10", /^code:1311[123478]$/, 2024, 2024, "+"],
  // NR-04-30: inpatient bed/vascular recoding, 2020 COVID-19 & code 002 shift, CDS multidisciplinary growth
  ["t1d-patients-by-specialty", /^code:(3F1|1F1|1H1|504)$/, 2011, 2022, "-"],
  ["t1d-patients-by-specialty", /^group:inpatient_acute$/, 2020, 2020, "-"],
  ["t1d-patients-by-specialty", /^code:002$/, 2020, 2020, "+"],
  ["t1d-patients-by-specialty", /^group:multidisciplinary$/, 2018, 2025, "+"],
  // SUKL eRecept: 2019 full-year eRecept baseline, 2021 Baqsimi nasal launch, 2025 NPH phase-out
  ["sukl-insulin-dispensing-by-region", /^container:pen$/, 2019, 2019, "+"],
  ["sukl-insulin-dispensing-by-region", /^group:basal_glp1_combo$/, 2019, 2019, "+"],
  ["sukl-insulin-dispensing-by-region", /^group:intermediate$/, 2025, 2025, "-"],
  ["sukl-glucagon-dispensing-by-region", /^(total|form:injection)$/, 2019, 2019, "+"],
  ["sukl-glucagon-dispensing-by-region", /^form:nasal$/, 2021, 2021, "+"],
];

test("2. YoY structural-break scanner across 8 annual tables flags only documented breaks", async () => {
  type Rec = Record<string, string | number | boolean | null>;
  type SeriesMap = Map<string, Map<number, number>>;
  const add = (m: SeriesMap, s: string, y: number, v: unknown, sum = false) => {
    if (typeof v !== "number") return;
    let ym = m.get(s);
    if (!ym) m.set(s, (ym = new Map()));
    ym.set(y, sum ? (ym.get(y) ?? 0) + v : v);
  };
  const names = (
    "t1d-ndr-trends t1d-hospitalizations-e10 t1d-hospitalizations-e10-subcodes " +
    "t1d-devices-by-insurer t1d-procedures-e10 t1d-patients-by-specialty " +
    "sukl-insulin-dispensing-by-region sukl-glucagon-dispensing-by-region"
  ).split(" ");
  const [ndr, hosp, sub, ins, procs, spec, suklIns, suklGlu] = await Promise.all(
    names.map((n) => readJson<{ monthsByYear?: Record<string, number>; rows: Rec[] }>(`${n}.json`))
  );

  const tables: Array<[string, SeriesMap]> = [];
  const collect = (i: number, fn: (m: SeriesMap) => void) => {
    const m: SeriesMap = new Map();
    fn(m);
    tables.push([names[i]!, m]);
  };
  const ndrCols =
    "patients with_insulin with_pump with_cgm with_fgm with_any_sensor deaths_in_year".split(" ");
  const hospCols =
    "total_cases urgent_cases planned_cases youth_0_19_cases with_surgery_cases in_hospital_deaths";
  collect(0, (m) => {
    for (const r of ndr!.rows)
      for (const c of ndrCols) add(m, `${r.cohort}.${c}`, Number(r.year), r[c]);
  });
  collect(1, (m) => {
    for (const r of hosp!.rows)
      for (const c of hospCols.split(" ")) add(m, c, Number(r.year), r[c]);
  });
  collect(2, (m) => {
    for (const r of sub!.rows) add(m, String(r.icd10_code), Number(r.year), r.total_cases);
  });
  collect(3, (m) => {
    for (const r of ins!.rows) {
      if (r.provisional) continue;
      for (const p of ["total", String(r.category)]) {
        add(m, `${p}.czk`, Number(r.year), r.reimbursement_czk, true);
        add(m, `${p}.pkg`, Number(r.year), r.packages, true);
      }
    }
  });
  collect(4, (m) => {
    for (const r of procs!.rows) {
      add(m, "total.contacts", Number(r.year), r.contacts, true);
      add(m, "total.points", Number(r.year), r.total_points, true);
      add(m, `code:${r.procedure_code}`, Number(r.year), r.unique_patients);
    }
  });
  collect(5, (m) => {
    for (const r of spec!.rows) {
      add(m, `code:${r.specialty_code}`, Number(r.year), r.unique_patients);
      add(m, `group:${r.specialty_group}`, Number(r.year), r.unique_patients, true);
    }
  });
  collect(6, (m) => {
    const mby = suklIns!.monthsByYear ?? {};
    for (const r of suklIns!.rows) {
      if (r.region_code !== "CZ" || mby[String(r.year)] !== 12) continue;
      for (const k of ["total", `group:${r.insulin_group}`, `container:${r.container}`]) {
        add(m, k, Number(r.year), r.packages, true);
      }
    }
  });
  collect(7, (m) => {
    for (const r of suklGlu!.rows) {
      if (r.region_code !== "CZ" || r.months_covered !== 12) continue;
      add(m, "total", Number(r.year), r.packages, true);
      add(m, `form:${r.form}`, Number(r.year), r.packages, true);
    }
  });

  const matched = new Set<number>();
  const unexplained: string[] = [];
  let transitions = 0;
  for (const [table, seriesMap] of tables) {
    for (const [series, ym] of seriesMap) {
      const years = [...ym.keys()].sort((a, b) => a - b);
      for (let i = 1; i < years.length; i++) {
        const [y0, y1] = [years[i - 1]!, years[i]!];
        if (y1 !== y0 + 1) continue;
        const [v0, v1] = [ym.get(y0)!, ym.get(y1)!];
        if (v0 <= 0 || Math.max(v0, v1) < 200) continue;
        transitions += 1;
        const rel = (v1 - v0) / v0;
        if (Math.abs(rel) <= 0.3) continue;
        const sign: "+" | "-" = rel > 0 ? "+" : "-";
        const idx = BREAK_ALLOWLIST.findIndex(
          ([t, re, a, b, s]) => t === table && s === sign && y1 >= a && y1 <= b && re.test(series)
        );
        if (idx >= 0) matched.add(idx);
        else unexplained.push(`${table} ${series} ${y0}->${y1}: ${(rel * 100).toFixed(1)}%`);
      }
    }
  }
  assert.equal(tables.length, 8);
  assert.ok(transitions >= 1000, `expected >= 1000 YoY pairs, got ${transitions}`);
  assert.deepEqual(unexplained, [], `unexplained YoY breaks: ${unexplained.join("; ")}`);
  const stale = BREAK_ALLOWLIST.filter((_, i) => !matched.has(i)).map(([t, re]) => `${t} ${re}`);
  assert.deepEqual(stale, [], `stale allowlist rules: ${stale.join("; ")}`);
});

test("3. cross-table national sum reconciliation holds for NR-04-68, NR-04-46, and SUKL", async () => {
  const [pReg, pSite, comm, suklIns, suklGlu] = await Promise.all([
    readJson<{ rows: PrescribingRegionRow[] }>("t1d-device-prescribing-by-region.json"),
    readJson<{ rows: PrescribingRegionRow[] }>("t1d-device-prescribing-by-site-type.json"),
    readJson<{ rows: DeviceCommutingDistrictRow[] }>("t1d-device-commuting-by-district.json"),
    readJson<{ rows: InsulinDispensingRow[] }>("sukl-insulin-dispensing-by-region.json"),
    readJson<{ rows: GlucagonDispensingRow[] }>("sukl-glucagon-dispensing-by-region.json"),
  ]);

  // 3A. NR-04-68: by-region vs by-site-type national totals per (year, device_category, age_group).
  const key68 = (r: PrescribingRegionRow) => `${r.year}|${r.device_category}|${r.age_group}`;
  const regMap = groupBy(pReg.rows, key68);
  const siteMap = groupBy(pSite.rows, key68);
  const regKeys = [...regMap.keys()].sort(compareCodeUnits);
  assert.deepEqual(regKeys, [...siteMap.keys()].sort(compareCodeUnits));
  assert.ok(regMap.size >= 16);
  let [exactPresc, boundedPresc] = [0, 0];
  for (const [k, rr] of regMap) {
    const sr = siteMap.get(k)!;
    const rSup = rr.filter((r) => r.suppression_flag !== "none").length;
    const sSup = sr.filter((r) => r.suppression_flag !== "none").length;
    for (const col of ["person_months", "quantity", "reimbursement_czk"] as const) {
      const rSum = rr.reduce((s, r) => s + (r[col] ?? 0), 0);
      const sSum = sr.reduce((s, r) => s + (r[col] ?? 0), 0);
      // Each row of crowns is rounded on its own, so two splits may differ by half a crown per row.
      const slack = col === "reimbursement_czk" ? (rr.length + sr.length) / 2 : 0;
      const diff = Math.abs(rSum - sSum);
      if (rSup === 0 && sSup === 0)
        assert.ok(diff <= slack, `NR-04-68 ${k} ${col}: ${rSum} vs ${sSum}`);
      else if (sSup === 0 && rSup > 0) assert.ok(rSum <= sSum && sSum - rSum >= rSup);
      else if (rSup === 0 && sSup > 0) assert.ok(sSum <= rSum && rSum - sSum >= sSup);
    }
    if (rSup === 0 && sSup === 0) exactPresc += 1;
    else if (rSup === 0 || sSup === 0) boundedPresc += 1;
  }
  // Which groups have no hidden row changes with the data, so only the number of compared groups is fixed.
  assert.ok(exactPresc + boundedPresc >= 12, `${exactPresc} exact + ${boundedPresc} bounded`);

  // 3B. NR-04-46: 77-district package totals vs national_out_of_district_prescribing_pct.
  const commMap = groupBy(comm.rows, (r) => `${r.year}|${r.category}`);
  assert.ok(commMap.size >= 10);
  let fullComm = 0;
  for (const [k, rows] of commMap) {
    assert.equal(rows.length, 77, `NR-04-46 ${k} districts`);
    const nats = new Set(rows.map((r) => r.national_out_of_district_prescribing_pct));
    assert.equal(nats.size, 1, `NR-04-46 ${k} national share`);
    let [sup, sumTot, sumOut] = [0, 0, 0];
    for (const r of rows) {
      const tot = r.total_packages;
      const same = r.same_district_prescribed_packages;
      const out = r.out_of_district_prescribed_packages;
      if (tot === null || same === null || out === null) {
        sup += 1;
      } else {
        assert.equal(same + out, tot, `NR-04-46 ${k} ${r.district_code}`);
        sumTot += tot;
        sumOut += out;
      }
    }
    if (sup === 0) {
      fullComm += 1;
      const pct = (sumOut * 100) / sumTot;
      assert.ok(Math.abs(pct - [...nats][0]!) <= 0.01, `NR-04-46 ${k}: ${pct.toFixed(4)}%`);
    }
  }
  assert.ok(fullComm >= 5);

  // 3C. SUKL insulin & glucagon: CZ national row vs sum of 14 regional rows.
  type SuklBase = { region_code: string; packages: number | null; suppression_flag: string };
  const checkSukl = <T extends SuklBase>(label: string, rows: T[], keyFn: (r: T) => string) => {
    let [exact, bounded] = [0, 0];
    for (const [k, gr] of groupBy(rows, keyFn)) {
      const cz = gr.find((r) => r.region_code === "CZ");
      const regs = gr.filter((r) => r.region_code !== "CZ");
      assert.ok(cz && regs.length === 14, `${label} ${k} shape`);
      if (cz.packages === null) {
        assert.equal(cz.suppression_flag, "primary", `${label} ${k} flag`);
        continue;
      }
      const sup = regs.filter((r) => r.packages === null).length;
      const vis = regs.reduce((s, r) => s + (r.packages ?? 0), 0);
      if (sup === 0) {
        assert.equal(vis, cz.packages, `${label} ${k}: ${vis}!=${cz.packages}`);
        exact += 1;
      } else {
        assert.ok(vis <= cz.packages && cz.packages - vis >= 5, `${label} ${k}`);
        bounded += 1;
      }
    }
    return { exact, bounded };
  };
  const insKey = (r: InsulinDispensingRow) =>
    `${r.year}|${r.month}|${r.insulin_group}|${r.container}`;
  const insS = checkSukl("sukl-ins", suklIns.rows, insKey);
  const gluS = checkSukl("sukl-glu", suklGlu.rows, (r) => `${r.year}|${r.form}`);
  assert.ok(insS.exact >= 900 && insS.bounded >= 40 && gluS.exact >= 8 && gluS.bounded >= 5);
});

test("4. VZP manufacturer_name matches vzpManufacturerName with zero placeholders or titles", async () => {
  const vzp = await readJson<{ rows: Array<Record<string, string | null>> }>(
    "vzp-diabetes-devices.json"
  );
  assert.ok(vzp.rows.length >= 400);
  const oracles = new Map(
    (
      "DXM=Dexcom|ADC=Abbott|MNM=Medtronic|YPM=Ypsomed|TDA=Tandem Diabetes Care|" +
      "NOO=Novo Nordisk|A10=Infinovo (Glunovo)|SDI=SD Biosensor|A14=Medtrum"
    )
      .split("|")
      .map((p) => p.split("=") as [string, string])
  );
  const seen = new Set<string>();
  for (const r of vzp.rows) {
    const vyr = r.manufacturer ?? "";
    const dist = r.distributor ?? "";
    const actual = r.manufacturer_name ?? "";
    assert.equal(actual, vzpManufacturerName(vyr, dist), `VZP ${r.vzp_code}`);
    if (oracles.has(vyr)) {
      seen.add(vyr);
      assert.equal(actual, oracles.get(vyr), `VZP oracle ${vyr}`);
    }
    assert.equal(/^(999|NOO|A10)$/.test(actual), false, `VZP placeholder ${r.vzp_code}`);
    assert.equal(ACADEMIC_TITLE_RE.test(actual) || ACADEMIC_TITLE_RE.test(dist), false);
    const bad =
      isNaturalPersonSupplier(actual) ||
      isUntitledNaturalPersonSupplier(actual) ||
      isUntitledNaturalPersonSupplier(dist);
    assert.equal(bad, false, `VZP person ${r.vzp_code}`);
  }
  assert.equal(seen.size, oracles.size);
  assert.equal(vzpManufacturerName("999", "999"), "");
  assert.equal(vzpManufacturerName("999", "MUDr. Jan Novak"), "");
  assert.equal(vzpManufacturerName("NOO", ""), "Novo Nordisk");
  assert.equal(vzpManufacturerName("A10", ""), "Infinovo (Glunovo)");
});

test("5. mutation-style checks for SUKL integer rounding and locale-independent compareCodeUnits", () => {
  const specs =
    "0:0:0 0.4:400:0 0.5:500:1 1.5:1500:2 2.5:2500:3 4.49:4490:4 4.499:4499:4 4.5:4500:5 4.51:4510:5 4,51:4510:5";
  for (const row of specs.split(" ")) {
    const [text, th, rounded] = row.split(":");
    assert.equal(parseThousandths(text!), Number(th), text);
    assert.equal(roundPackages(Number(th)), Number(rounded), text);
  }
  // Exact thousandths < 5 (4.51) must suppress BEFORE rounding up to 5; exact 5.000 publishes 5.
  const agg = emptyAggregate();
  agg.monthsByYear.set(2025, new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]));
  for (const [
    k,
    v,
  ] of "nasal|CZ010=4510 nasal|CZ020=10000 nasal|CZ=14510 injection|CZ010=5000 injection|CZ020=10000 injection|CZ=15000"
    .split(" ")
    .map((p) => p.split("="))) {
    agg.glucagon.set(`2025|${k}`, Number(v));
  }
  const built = buildSuklDispensingTables(agg);
  const nasal = built.glucagon.find((r) => r.form === "nasal" && r.region_code === "CZ010");
  const inj = built.glucagon.find((r) => r.form === "injection" && r.region_code === "CZ010");
  assert.equal(nasal?.packages, null, "4.51 must suppress before rounding to 5");
  assert.equal(nasal?.suppression_flag, "primary");
  assert.equal(inj?.packages, 5, "exact 5.000 must publish as 5");
  assert.equal(inj?.suppression_flag, "none");

  const alpha = "01 A Z _ a ch d h z Á á Č č Ř ř Ž ž".split(" ");
  const oracle = (a: string, b: string) => {
    for (let i = 0; i < Math.min(a.length, b.length); i++) {
      const d = a.charCodeAt(i) - b.charCodeAt(i);
      if (d !== 0) return Math.sign(d);
    }
    return Math.sign(a.length - b.length);
  };
  const exp = [...alpha].sort(oracle);
  assert.deepEqual([...alpha].reverse().sort(compareCodeUnits), exp);
  const oddEven = [...alpha.filter((_, i) => i % 2 === 1), ...alpha.filter((_, i) => i % 2 === 0)];
  assert.deepEqual(oddEven.sort(compareCodeUnits), exp);
  const czLocale = [...alpha].sort((a, b) => a.localeCompare(b, "cs-CZ"));
  assert.notDeepEqual(exp, czLocale);
  for (const a of alpha) {
    assert.equal(compareCodeUnits(a, a), 0);
    for (const b of alpha) {
      const ab = compareCodeUnits(a, b);
      assert.equal(ab + compareCodeUnits(b, a), 0, `antisymmetry (${a},${b})`);
      assert.equal(ab, oracle(a, b), `oracle (${a},${b})`);
      for (const c of alpha) {
        if (ab < 0 && compareCodeUnits(b, c) < 0) assert.equal(compareCodeUnits(a, c), -1);
      }
    }
  }
});
