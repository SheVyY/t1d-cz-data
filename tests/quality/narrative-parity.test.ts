// Narrative parity checks between processed JSON tables and hand-written prose in README.md,
// README.en.md, METHODOLOGY.md, GAPS.md, docs/index.html, docs/en/index.html, and Vega-Lite chart subtitles.
// Kept separate from hard technical invariants in tests/integrity-and-parity.test.ts so scheduled
// monthly refreshes can open a Draft PR listing drifted prose counts instead of failing silently (#141).
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, "data", "processed");

const fmtCs1 = (n: number) => n.toFixed(1).replace(".", ",");
const fmtCs2 = (n: number) => n.toFixed(2).replace(".", ",");
const fmtEn1 = (n: number) => n.toFixed(1);
const fmtIntCs = (n: number) => n.toLocaleString("cs-CZ").replace(/\u00a0/g, " ");

const normNbsp = (text: string) => text.replace(/\u00a0/g, " ");

const docsPromise = Promise.all([
  readFile(path.join(ROOT, "README.md"), "utf8"),
  readFile(path.join(ROOT, "README.en.md"), "utf8"),
  readFile(path.join(ROOT, "docs", "index.html"), "utf8"),
  readFile(path.join(ROOT, "docs", "en", "index.html"), "utf8"),
  readFile(path.join(ROOT, "GAPS.md"), "utf8"),
  readFile(path.join(ROOT, "reports", "cz-t1d-overview.md"), "utf8"),
  readFile(path.join(ROOT, "METHODOLOGY.md"), "utf8"),
]).then(([readmeCs, readmeEn, docsHtml, docsEnHtml, gapsMd, overviewMd, methodologyMd]) => ({
  readmeCs: normNbsp(readmeCs),
  readmeEn: normNbsp(readmeEn),
  docsHtml: normNbsp(docsHtml),
  docsEnHtml: normNbsp(docsEnHtml),
  gapsMd: normNbsp(gapsMd),
  overviewMd,
  methodologyMd: normNbsp(methodologyMd),
}));

const latestYouthPromise = readFile(path.join(OUT_DIR, "t1d-ndr-trends.json"), "utf8").then(
  (raw) => {
    const ndrTrends = JSON.parse(raw) as {
      rows: Array<{
        year: number;
        cohort: string;
        patients: number;
        pct_pump: number;
        pct_any_sensor: number;
      }>;
    };
    const youthRows = ndrTrends.rows.filter((r) => r.cohort === "youth_0_19_insulin_only");
    return {
      ndrTrends,
      latestYouth: youthRows.sort((a, b) => b.year - a.year)[0]!,
      y2015: youthRows.find((r) => r.year === 2015)!,
    };
  }
);

test("NDR youth, 0-39, and regional pump shares stay in sync across READMEs, overview, and web UI", async () => {
  const { readmeCs, readmeEn, docsHtml, docsEnHtml, overviewMd } = await docsPromise;
  const { ndrTrends, latestYouth, y2015 } = await latestYouthPromise;

  const normOverview = overviewMd.replaceAll("\u00a0", " ");
  for (const doc of [readmeCs, docsHtml]) {
    assert.ok(
      doc.includes(`${fmtCs1(latestYouth.pct_any_sensor)} %`),
      "latest youth sensor % drift"
    );
    assert.ok(doc.includes(`${fmtCs1(latestYouth.pct_pump)} %`), "latest youth pump % drift");
    assert.ok(doc.includes(`${fmtCs1(y2015.pct_any_sensor)} %`), "2015 youth sensor % drift");
  }
  assert.ok(
    normOverview.includes(fmtIntCs(latestYouth.patients)) &&
      normOverview.includes(`${latestYouth.pct_any_sensor.toFixed(2).replace(".", ",")} %`) &&
      normOverview.includes(`${latestYouth.pct_pump.toFixed(2).replace(".", ",")} %`),
    "reports/cz-t1d-overview.md latest youth metrics drift"
  );
  for (const [label, doc] of [
    ["README.en.md", readmeEn],
    ["docs/en/index.html", docsEnHtml],
  ] as const) {
    assert.ok(
      doc.includes(`${fmtEn1(latestYouth.pct_any_sensor)}%`),
      `${label} youth sensor % drift`
    );
    assert.ok(doc.includes(`${fmtEn1(latestYouth.pct_pump)}%`), `${label} youth pump % drift`);
  }

  // Younger adults + youth 0-39 insulin-only cohort parity across READMEs and CS/EN web UI.
  const latest039 = ndrTrends.rows
    .filter((r) => r.cohort === "insulin_only_0_39")
    .sort((a, b) => b.year - a.year)[0]!;
  for (const doc of [readmeCs, docsHtml]) {
    assert.ok(doc.includes(fmtIntCs(latest039.patients)), "0-39 patients count drift");
    assert.ok(doc.includes(`${fmtCs1(latest039.pct_any_sensor)} %`), "0-39 sensor % drift");
    assert.ok(doc.includes(`${fmtCs1(latest039.pct_pump)} %`), "0-39 pump % drift");
  }
  for (const [label, doc] of [
    ["README.en.md", readmeEn],
    ["docs/en/index.html", docsEnHtml],
  ] as const) {
    assert.ok(
      doc.includes(latest039.patients.toLocaleString("en-US")),
      `${label} 0-39 count drift`
    );
    assert.ok(doc.includes(`${fmtEn1(latest039.pct_any_sensor)}%`), `${label} 0-39 sensor % drift`);
    assert.ok(doc.includes(`${fmtEn1(latest039.pct_pump)}%`), `${label} 0-39 pump % drift`);
  }

  // Regional min/max paediatric pump shares in latest NDR year.
  const ndrRegions = JSON.parse(
    await readFile(path.join(OUT_DIR, "t1d-ndr-by-region.json"), "utf8")
  ) as {
    rows: Array<{
      year: number;
      region_code: string;
      cohort: string;
      pct_pump: number | null;
    }>;
  };
  const latestRegPumps = ndrRegions.rows
    .filter(
      (r) =>
        r.year === latestYouth.year &&
        r.cohort === "youth_0_19_insulin_only" &&
        r.region_code !== "CZ099" &&
        r.pct_pump !== null
    )
    .sort((a, b) => (a.pct_pump ?? 0) - (b.pct_pump ?? 0));
  const minPump = latestRegPumps[0]!.pct_pump!;
  const maxPump = latestRegPumps[latestRegPumps.length - 1]!.pct_pump!;
  // READMEs intentionally cite rounded regional bounds (~40 to 70%) without ranking individual
  // regions; the interactive web cards carry the exact 1-decimal published bounds.
  const minRound = Math.round(minPump);
  const maxRound = Math.round(maxPump);
  assert.ok(readmeCs.includes(`${minRound} do ${maxRound} %`), "README regional pump range drift");
  assert.ok(
    readmeEn.includes(`${minRound} to ${maxRound}%`),
    "README.en regional pump range drift"
  );
  assert.ok(docsHtml.includes(`${fmtCs1(minPump)} %`), "docs regional min pump % drift");
  assert.ok(docsHtml.includes(`${fmtCs1(maxPump)} %`), "docs regional max pump % drift");
  assert.ok(docsEnHtml.includes(`${fmtEn1(minPump)}%`), "docs/en regional min pump % drift");
  assert.ok(docsEnHtml.includes(`${fmtEn1(maxPump)}%`), "docs/en regional max pump % drift");
});

test("transition 14-25, 30-39 rtCGM, and onset Y0 rates stay in sync without double rounding", async () => {
  const { readmeCs, readmeEn, docsHtml, docsEnHtml, overviewMd } = await docsPromise;
  const { latestYouth } = await latestYouthPromise;

  // Transition male & female ages 14-25 exact figures (#111).
  const trans = JSON.parse(
    await readFile(path.join(OUT_DIR, "t1d-ndr-transition.json"), "utf8")
  ) as {
    rows: Array<{
      age: number;
      sex: string;
      pct_any_sensor: number;
      pct_pump: number;
      sensor_dropped_next_year_pct: number | null;
    }>;
  };
  const m14 = trans.rows.find((r) => r.age === 14 && r.sex === "male")!;
  const m18 = trans.rows.find((r) => r.age === 18 && r.sex === "male")!;
  const m25 = trans.rows.find((r) => r.age === 25 && r.sex === "male")!;
  const femaleRows = trans.rows.filter((r) => r.sex === "female");
  const fPumpMin = Math.min(...femaleRows.map((r) => r.pct_pump));
  const fPumpMax = Math.max(...femaleRows.map((r) => r.pct_pump));
  const fDrop2025 = femaleRows
    .filter((r) => r.age >= 20 && r.age <= 25 && r.sensor_dropped_next_year_pct !== null)
    .map((r) => r.sensor_dropped_next_year_pct!);
  const fDropMin = Math.min(...fDrop2025);
  const fDropMax = Math.max(...fDrop2025);
  for (const doc of [readmeCs, docsHtml]) {
    assert.ok(doc.includes(`${fmtCs1(m14.pct_any_sensor)} %`), "transition age 14 sensor % drift");
    assert.ok(doc.includes(`${fmtCs1(m25.pct_any_sensor)} %`), "transition age 25 sensor % drift");
    assert.ok(
      doc.includes(`${fmtCs1(fPumpMin)}–${fmtCs1(fPumpMax)} %`),
      "transition female pump range drift"
    );
  }
  // README prose uses 1-decimal precision (METHODOLOGY rule 5); web cards show 2-decimal table values.
  assert.ok(
    readmeCs.includes(`${fmtCs1(m14.sensor_dropped_next_year_pct!)} %`),
    "README transition age 14 male drop % drift"
  );
  assert.ok(
    readmeCs.includes(`${fmtCs1(m18.sensor_dropped_next_year_pct!)} %`),
    "README transition age 18 male drop % drift"
  );
  assert.ok(
    readmeCs.includes(`${fmtCs1(m25.sensor_dropped_next_year_pct!)} %`),
    "README transition age 25 male drop % drift"
  );
  assert.ok(
    readmeCs.includes(`${fmtCs1(fDropMin)}–${fmtCs1(fDropMax)} %`),
    "README transition female 20-25 drop range drift"
  );
  assert.ok(
    docsHtml.includes(`${fmtCs2(m14.sensor_dropped_next_year_pct!)} %`),
    "docs transition age 14 male drop % drift"
  );
  assert.ok(
    docsHtml.includes(`${fmtCs2(m18.sensor_dropped_next_year_pct!)} %`),
    "docs transition age 18 male drop % drift"
  );
  assert.ok(
    docsHtml.includes(`${fmtCs2(m25.sensor_dropped_next_year_pct!)} %`),
    "docs transition age 25 male drop % drift"
  );
  assert.ok(
    docsHtml.includes(`${fmtCs2(fDropMin)}–${fmtCs2(fDropMax)} %`),
    "docs transition female 20-25 drop range drift"
  );
  const ageSex = JSON.parse(
    await readFile(path.join(OUT_DIR, "t1d-ndr-age-sex-tech.json"), "utf8")
  ) as {
    rows: Array<{
      year: number;
      age_band: string;
      sex: string;
      patients: number | null;
      with_cgm: number | null;
      pct_any_sensor: number | null;
    }>;
  };
  const m2029Latest = ageSex.rows.find(
    (r) => r.year === latestYouth.year && r.age_band === "20-29" && r.sex === "male"
  )!;
  for (const doc of [readmeCs, docsHtml]) {
    assert.ok(
      doc.includes(`${fmtCs1(m2029Latest.pct_any_sensor!)} %`),
      "2025 men 20-29 sensor % context drift"
    );
  }
  assert.ok(
    readmeEn.includes(`${fmtEn1(m2029Latest.pct_any_sensor!)}%`),
    "EN 2025 men 20-29 sensor % context drift"
  );
  // Direct raw ratio for 30-39 rtCGM (guards against double rounding 38.75 -> 38.8 instead of 38.7).
  const all3039 = ageSex.rows.find(
    (r) => r.year === latestYouth.year && r.age_band === "30-39" && r.sex === "all"
  )!;
  const exact3039CgmPct = (all3039.with_cgm! * 100) / all3039.patients!;
  for (const doc of [readmeCs, docsHtml, overviewMd]) {
    assert.ok(
      doc.includes(`${fmtCs1(exact3039CgmPct)} %`),
      `30-39 rtCGM % drift (expected ${fmtCs1(exact3039CgmPct)} % from raw counts)`
    );
  }
  assert.ok(
    readmeEn.includes(`${fmtEn1(exact3039CgmPct)}%`),
    `EN 30-39 rtCGM % drift (expected ${fmtEn1(exact3039CgmPct)}%)`
  );

  // Youth 0-19 sex ratio parity across READMEs and overview report.
  const all019 = ageSex.rows.find(
    (r) => r.year === latestYouth.year && r.age_band === "0-19" && r.sex === "all"
  )!;
  const male019 = ageSex.rows.find(
    (r) => r.year === latestYouth.year && r.age_band === "0-19" && r.sex === "male"
  )!;
  const male019Pct = (male019.patients! * 100) / all019.patients!;
  const female019Pct = 100 - male019Pct;
  for (const doc of [readmeCs, overviewMd]) {
    assert.ok(doc.includes(`${fmtCs1(male019Pct)} %`), "0-19 male share % drift");
    assert.ok(doc.includes(`${fmtCs1(female019Pct)} %`), "0-19 female share % drift");
  }
  assert.ok(readmeEn.includes(`${fmtEn1(male019Pct)}%`), "EN 0-19 male share % drift");
  assert.ok(readmeEn.includes(`${fmtEn1(female019Pct)}%`), "EN 0-19 female share % drift");

  // Onset adoption latest Y0 sensor % derived directly from integer counts (prevents double rounding, #124).
  const onset = JSON.parse(
    await readFile(path.join(OUT_DIR, "t1d-ndr-onset-adoption.json"), "utf8")
  ) as {
    rows: Array<{ year: number; new_patients: number | null; with_sensor_y0: number | null }>;
  };
  const latestOnset = onset.rows
    .filter((r) => r.new_patients !== null && r.with_sensor_y0 !== null)
    .sort((a, b) => b.year - a.year)[0]!;
  const exactY0Pct = (latestOnset.with_sensor_y0! * 100) / latestOnset.new_patients!;
  for (const doc of [readmeCs, docsHtml]) {
    assert.ok(
      doc.includes(`${fmtCs1(exactY0Pct)} %`),
      `onset ${latestOnset.year} Y0 sensor % drift (expected ${fmtCs1(exactY0Pct)} % from raw counts)`
    );
  }
  for (const [label, doc] of [
    ["README.en.md", readmeEn],
    ["docs/en/index.html", docsEnHtml],
  ] as const) {
    assert.ok(
      doc.includes(`${fmtEn1(exactY0Pct)}%`),
      `${label} onset ${latestOnset.year} Y0 sensor % drift (expected ${fmtEn1(exactY0Pct)}%)`
    );
  }
});

test("clinics counts stay in sync across READMEs, GAPS, overview, web UI, and chart 05", async () => {
  const { readmeCs, readmeEn, docsHtml, docsEnHtml, gapsMd, overviewMd } = await docsPromise;

  // Clinics count parity across README.md, README.en.md, GAPS.md, CS/EN web UI, overview report,
  // and chart 05 subtitle (prevents silent drift on monthly NRPZS updates).
  const clinics = JSON.parse(
    await readFile(path.join(OUT_DIR, "t1d-clinics-by-region.json"), "utf8")
  ) as {
    totalSites: number;
    adultSites: number;
    paediatricSites: number;
    bothSites: number;
  };
  for (const [label, doc] of [
    ["docs/index.html", docsHtml],
    ["docs/en/index.html", docsEnHtml],
    ["README.md", readmeCs],
    ["README.en.md", readmeEn],
    ["GAPS.md", gapsMd],
    ["reports/cz-t1d-overview.md", overviewMd],
  ] as const) {
    assert.ok(doc.includes(String(clinics.totalSites)), `${label} clinics totalSites drift`);
    assert.ok(doc.includes(String(clinics.paediatricSites)), `${label} paediatric clinics drift`);
  }
  const adultOnly = clinics.adultSites - clinics.bothSites;
  const paedOnly = clinics.paediatricSites - clinics.bothSites;
  const chart05 = await readFile(
    path.join(ROOT, "visualizations", "05-clinics-by-region.vl.json"),
    "utf8"
  );
  assert.ok(
    chart05.includes(
      `${adultOnly} jen dospělých, ${clinics.bothSites} smíšených, ${paedOnly} jen dětských`
    ),
    "visualizations/05-clinics-by-region.vl.json subtitle drifted from t1d-clinics-by-region.json"
  );
});

test("Vega-Lite chart subtitles (01, 02, 03, 06, 09) stay in sync with processed datasets", async () => {
  const { latestYouth } = await latestYouthPromise;

  // Chart 01/02/03/06/09 hand-authored subtitle count parity.
  const chart01 = await readFile(
    path.join(ROOT, "visualizations", "01-ndr-tech-adoption-15y.vl.json"),
    "utf8"
  );
  const chart02 = await readFile(
    path.join(ROOT, "visualizations", "02-ndr-regional-equity-2025.vl.json"),
    "utf8"
  );
  const chart03 = await readFile(
    path.join(ROOT, "visualizations", "03-cgm-migration-youth.vl.json"),
    "utf8"
  );
  const chart06 = await readFile(
    path.join(ROOT, "visualizations", "06-transition-14-25.vl.json"),
    "utf8"
  );
  assert.ok(
    chart01.includes(fmtIntCs(latestYouth.patients)),
    "01-ndr-tech-adoption-15y.vl.json youth n drifted"
  );
  assert.ok(
    chart02.includes(fmtIntCs(latestYouth.patients)) &&
      chart02.includes(`${fmtCs1(latestYouth.pct_pump)} %`),
    "02-ndr-regional-equity-2025.vl.json youth n or national pump % drifted"
  );
  const chart09 = await readFile(
    path.join(ROOT, "visualizations", "09-insulin-pumps-by-age.vl.json"),
    "utf8"
  );
  const devicesAge = JSON.parse(
    await readFile(path.join(OUT_DIR, "t1d-devices-by-age.json"), "utf8")
  ) as { rows: Array<{ year: number; max_quarter: number; provisional: boolean }> };
  const provYearRow = devicesAge.rows.find((r) => r.provisional);
  if (provYearRow) {
    assert.ok(
      chart03.includes(`Q1–Q${provYearRow.max_quarter}`),
      `03-cgm-migration-youth.vl.json subtitle drifted from provisional Q1–Q${provYearRow.max_quarter}`
    );
    assert.ok(
      chart09.includes(`Q1–Q${provYearRow.max_quarter}`),
      `09-insulin-pumps-by-age.vl.json subtitle drifted from provisional Q1–Q${provYearRow.max_quarter}`
    );
  }
  const transAllPy = (
    JSON.parse(await readFile(path.join(OUT_DIR, "t1d-ndr-transition.json"), "utf8")) as {
      rows: Array<{ sex: string; patient_years: number }>;
    }
  ).rows
    .filter((r) => r.sex === "all")
    .reduce((sum, r) => sum + r.patient_years, 0);
  assert.ok(
    chart06.includes(fmtIntCs(transAllPy)),
    `06-transition-14-25.vl.json patient-years n drifted (expected ${fmtIntCs(transAllPy)})`
  );
});

test("procedures (13022/81449/09543/13051/13053) and youth hospitalizations stay in sync", async () => {
  const { readmeCs, readmeEn, docsHtml, methodologyMd } = await docsPromise;

  // Procedures & hospitalizations headline counts.
  const procs = JSON.parse(
    await readFile(path.join(OUT_DIR, "t1d-procedures-e10.json"), "utf8")
  ) as {
    rows: Array<{ year: number; procedure_code: string; unique_patients: number }>;
  };
  const maxProcYear = Math.max(...procs.rows.map((r) => r.year));
  const p13051 = procs.rows.find((r) => r.year === maxProcYear && r.procedure_code === "13051")!;
  const p13053 = procs.rows.find((r) => r.year === maxProcYear && r.procedure_code === "13053")!;
  assert.ok(
    docsHtml.includes(fmtIntCs(p13051.unique_patients)),
    "docs/index.html 13051 patients drift"
  );
  assert.ok(
    docsHtml.includes(String(p13053.unique_patients)),
    "docs/index.html 13053 patients drift"
  );
  for (const code of ["13022", "81449", "09543"] as const) {
    const row = procs.rows.find((r) => r.year === maxProcYear && r.procedure_code === code);
    assert.ok(row, `missing ${code} in t1d-procedures-e10.json for ${maxProcYear}`);
    const csNum = fmtIntCs(row.unique_patients);
    const enNum = row.unique_patients.toLocaleString("en-US");
    assert.ok(readmeCs.includes(csNum), `README.md procedure ${code} count drift (${csNum})`);
    assert.ok(
      methodologyMd.includes(csNum),
      `METHODOLOGY.md procedure ${code} count drift (${csNum})`
    );
    assert.ok(readmeEn.includes(enNum), `README.en.md procedure ${code} count drift (${enNum})`);
  }

  const hospAge = JSON.parse(
    await readFile(path.join(OUT_DIR, "t1d-hospitalizations-by-age.json"), "utf8")
  ) as {
    rows: Array<{
      year: number;
      age_from: number;
      total_cases: number;
      urgent_cases: number;
      planned_cases: number;
      other_admission_cases: number;
    }>;
  };
  const maxHospYear = Math.max(...hospAge.rows.map((r) => r.year));
  const yHosp = hospAge.rows
    .filter((r) => r.year === maxHospYear && r.age_from <= 15)
    .reduce(
      (a, r) => ({
        total: a.total + r.total_cases,
        urgent: a.urgent + r.urgent_cases,
        planned: a.planned + r.planned_cases,
        other: a.other + r.other_admission_cases,
      }),
      { total: 0, urgent: 0, planned: 0, other: 0 }
    );
  assert.ok(docsHtml.includes(fmtIntCs(yHosp.total)), "docs/index.html youth hosp total drift");
  assert.ok(
    docsHtml.includes(`${fmtCs1((yHosp.urgent / yHosp.total) * 100)} %`),
    "docs/index.html youth hosp urgent % drift"
  );
  assert.ok(
    docsHtml.includes(`${fmtCs1((yHosp.planned / yHosp.total) * 100)} %`),
    "docs/index.html youth hosp planned % drift"
  );
  assert.ok(
    docsHtml.includes(`${fmtCs1((yHosp.other / yHosp.total) * 100)} %`),
    "docs/index.html youth hosp other % drift"
  );
});

test("pediatric 5-year bands (#165), onset age distribution (#166), and insulin/glucagon (#169) prose stay in sync", async () => {
  const { readmeCs, readmeEn, docsHtml, docsEnHtml, overviewMd } = await docsPromise;

  const ped = JSON.parse(
    await readFile(path.join(OUT_DIR, "t1d-ndr-pediatric-age-bands.json"), "utf8")
  ) as {
    rows: Array<{
      year: number;
      age_band: string;
      sex: string;
      patients: number | null;
      pct_pump: number | null;
    }>;
  };
  const maxPedYear = Math.max(...ped.rows.map((r) => r.year));
  const ped04 = ped.rows.find(
    (r) => r.year === maxPedYear && r.age_band === "0-4" && r.sex === "all"
  )!;
  const ped1519 = ped.rows.find(
    (r) => r.year === maxPedYear && r.age_band === "15-19" && r.sex === "all"
  )!;
  assert.ok(readmeCs.includes(`${fmtCs1(ped04.pct_pump!)} %`), "README.md 0-4 pump % drift");
  assert.ok(readmeCs.includes(`${fmtCs1(ped1519.pct_pump!)} %`), "README.md 15-19 pump % drift");
  assert.ok(readmeEn.includes(`${fmtEn1(ped04.pct_pump!)}%`), "README.en.md 0-4 pump % drift");
  assert.ok(readmeEn.includes(`${fmtEn1(ped1519.pct_pump!)}%`), "README.en.md 15-19 pump % drift");
  assert.ok(
    overviewMd.includes(String(ped04.patients)) &&
      overviewMd.includes(fmtIntCs(ped1519.patients!).replace(/ /g, "\u00a0")),
    "overview pediatric 0-4 / 15-19 counts drift"
  );

  const onsetAge = JSON.parse(
    await readFile(path.join(OUT_DIR, "t1d-ndr-onset-by-age.json"), "utf8")
  ) as {
    rows: Array<{
      age_band: string;
      sex: string;
      annual_avg_persistent: number | null;
      share_of_0_39_persistent_pct: number | null;
    }>;
  };
  const allRows = onsetAge.rows.filter((r) => r.sex === "all");
  const share019 = ["0-4", "5-9", "10-14", "15-19"].reduce(
    (s, b) => s + (allRows.find((r) => r.age_band === b)?.share_of_0_39_persistent_pct ?? 0),
    0
  );
  const share2039 = ["20-24", "25-29", "30-34", "35-39"].reduce(
    (s, b) => s + (allRows.find((r) => r.age_band === b)?.share_of_0_39_persistent_pct ?? 0),
    0
  );
  const peak1014 = Math.round(allRows.find((r) => r.age_band === "10-14")!.annual_avg_persistent!);
  const avg2529 = Math.round(allRows.find((r) => r.age_band === "25-29")!.annual_avg_persistent!);
  for (const doc of [readmeCs, docsHtml, overviewMd]) {
    assert.ok(doc.includes(`${fmtCs1(share019)} %`), "onset 0-19 share % drift");
    assert.ok(doc.includes(`${fmtCs1(share2039)} %`), "onset 20-39 share % drift");
  }
  for (const [label, doc] of [
    ["README.en.md", readmeEn],
    ["docs/en/index.html", docsEnHtml],
  ] as const) {
    assert.ok(doc.includes(`${fmtEn1(share019)}%`), `${label} onset 0-19 share % drift`);
    assert.ok(doc.includes(`${fmtEn1(share2039)}%`), `${label} onset 20-39 share % drift`);
  }
  for (const [label, doc] of [
    ["README.md", readmeCs],
    ["README.en.md", readmeEn],
    ["docs/index.html", docsHtml],
    ["docs/en/index.html", docsEnHtml],
  ] as const) {
    assert.ok(doc.includes(String(peak1014)), `${label} onset 10-14 peak ${peak1014}/yr drift`);
    assert.ok(doc.includes(String(avg2529)), `${label} onset 25-29 avg ${avg2529}/yr drift`);
  }

  // Insulins & rescue glucagon headline numbers in docs/index.html (#169).
  const insProd = JSON.parse(
    await readFile(path.join(OUT_DIR, "t1d-insulins-products-by-age.json"), "utf8")
  ) as {
    rows: Array<{
      year: number;
      medicine_name: string;
      age_group: string;
      unique_patients_name_year: number;
    }>;
  };
  const findIns = (name: string, band: string) =>
    insProd.rows.find((r) => r.year === 2025 && r.medicine_name === name && r.age_group === band)!
      .unique_patients_name_year;
  for (const [name, band] of [
    ["TRESIBA", "10-19"],
    ["TRESIBA", "30-39"],
    ["TOUJEO", "30-39"],
    ["GLUCAGEN HYPOKIT", "10-19"],
    ["BAQSIMI", "10-19"],
  ] as const) {
    const val = fmtIntCs(findIns(name, band));
    assert.ok(docsHtml.includes(val), `docs/index.html ${name} (${band}) count drift (${val})`);
  }
});

// Two child counts sit side by side on the page (5 193 and 5 100). Each must carry its
// definition and match t1d-ndr-strict-insulin-only, or readers see two numbers for one group.
test("both youth counts on the web and in the READMEs match the NDR table and name their definition", async () => {
  const { readmeCs, readmeEn, docsHtml, docsEnHtml } = await docsPromise;
  const { rows } = JSON.parse(
    await readFile(path.join(OUT_DIR, "t1d-ndr-strict-insulin-only.json"), "utf8")
  ) as {
    rows: Array<{
      year: number;
      age_band: string;
      sex: string;
      patients: number;
      insulin_only_patients: number;
    }>;
  };
  const year = Math.max(...rows.map((r) => r.year));
  const youth = rows.find((r) => r.year === year && r.age_band === "0-19" && r.sex === "all");
  assert.ok(youth, `no 0-19 row for ${year}`);
  const oneYear = youth.insulin_only_patients;
  const strict = youth.patients;
  const en = (n: number) => n.toLocaleString("en-US");
  // Tags, &nbsp; and line wraps differ between pages; the quotes compare plain text.
  const flat = (doc: string) =>
    doc
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/g, " ")
      .replace(/\s+/g, " ");

  const webCs = flat(docsHtml);
  for (const quote of [
    `n = ${fmtIntCs(oneYear)} jen na inzulinu v roce ${year}`,
    `z toho ${fmtIntCs(strict)} dětí a mládeže 0–19 let`,
    `Děti (${fmtIntCs(strict)} v přísné kohortě, ${fmtIntCs(oneYear)} jen na inzulinu v roce ${year})`,
  ]) {
    assert.ok(webCs.includes(quote), `docs/index.html should say "${quote}"`);
  }
  const webEn = flat(docsEnHtml);
  for (const quote of [
    `n = ${en(oneYear)} insulin-only in ${year}`,
    `including ${en(strict)} youth aged 0–19`,
    `(${en(strict)} strict; ${en(oneYear)} insulin-only in ${year})`,
  ]) {
    assert.ok(webEn.includes(quote), `docs/en/index.html should say "${quote}"`);
  }
  assert.ok(flat(readmeCs).includes(`n = ${fmtIntCs(oneYear)} v roce ${year}`), "README.md");
  const readmeEnFlat = flat(readmeEn);
  assert.ok(readmeEnFlat.includes(`n = ${en(oneYear)} in ${year}`), "README.en.md one-year count");
  assert.ok(readmeEnFlat.includes(`**${en(strict)}** in the strict cohort`), "README.en.md strict");
});
