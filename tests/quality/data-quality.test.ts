// Automated data-quality & privacy guard over all published outputs in data/processed/.
// Ensures no garbage, broken downloads, duplicate keys, invalid VZP codes, or PII ever ship.
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { isNaturalPersonSupplier, isUntitledNaturalPersonSupplier } from "../../src/classify.ts";
import { PERSONAL_PHYSICIAN_TITLE_RE } from "../../src/clinics.ts";
import { splitCsvLine } from "../../src/csv.ts";

const OUT_DIR = path.join(process.cwd(), "data", "processed");

test("provenance manifest and VZP Group 05 catalogue integrity hold", async () => {
  const prov = JSON.parse(await readFile(path.join(OUT_DIR, "provenance.json"), "utf8")) as {
    generatedAt: string;
    sources: Record<
      string,
      { sha256: string; bytes: number; fetchedAt?: string; lastModified?: string | null }
    >;
  };
  assert.ok(prov.generatedAt.length >= 10);
  const genMs = Date.parse(prov.generatedAt);
  assert.ok(Number.isFinite(genMs), `invalid generatedAt: ${prov.generatedAt}`);
  for (const [id, meta] of Object.entries(prov.sources)) {
    assert.match(meta.sha256, /^[a-f0-9]{64}$/, `invalid SHA-256 for ${id}`);
    assert.ok(meta.bytes > 1000, `suspiciously small raw file for ${id}`);
    // Provenance causality guard: dataset snapshot timestamp must never predate any source's
    // upstream Last-Modified header (or fetchedAt when the upstream server omits Last-Modified).
    if (meta.lastModified) {
      const mMs = Date.parse(meta.lastModified);
      if (Number.isFinite(mMs)) {
        assert.ok(
          genMs >= mMs - 60_000,
          `provenance causality error: generatedAt (${prov.generatedAt}) predates ${id} lastModified (${meta.lastModified})`
        );
      }
    } else if (meta.fetchedAt) {
      const fMs = Date.parse(meta.fetchedAt);
      if (Number.isFinite(fMs)) {
        assert.ok(
          genMs >= fMs - 60_000,
          `provenance causality error: generatedAt (${prov.generatedAt}) predates ${id} fetchedAt (${meta.fetchedAt})`
        );
      }
    }
  }

  const vzp = JSON.parse(
    await readFile(path.join(OUT_DIR, "vzp-diabetes-devices.json"), "utf8")
  ) as {
    count: number;
    rows: { vzp_code: string; category: string; name: string; manufacturer_name: string | null }[];
  };
  assert.ok(vzp.count >= 100, `expected >= 100 VZP Group 05 items, got ${vzp.count}`);
  const seenVzp = new Set<string>();
  for (const r of vzp.rows) {
    assert.match(r.vzp_code, /^\d{7}$/, `invalid 7-digit VZP code: ${r.vzp_code}`);
    assert.ok(!seenVzp.has(r.vzp_code), `duplicate VZP code: ${r.vzp_code}`);
    seenVzp.add(r.vzp_code);
    assert.ok(r.name.length > 0);
  }
  assert.ok(
    vzp.rows.some((r) => r.category === "cgm_sensor"),
    "VZP catalogue must contain CGM sensors"
  );
  assert.ok(
    vzp.rows.some((r) => r.category === "insulin_pump"),
    "VZP catalogue must contain insulin pumps"
  );
  // Verify SDI (SD Biosensor) is never misattributed to SOOIL (DANA) in VZP Group 05.
  const sdRow = vzp.rows.find((r) => r.vzp_code === "5000068");
  assert.ok(sdRow, "expected SD GlucoNavii row 5000068 in vzp-diabetes-devices.json");
  assert.equal(sdRow.manufacturer_name, "SD Biosensor");
});

test("core processed datasets (procedures, devices, clinics, NDR, NRHOSP, VZP diff) pass domain sanity checks", async () => {
  // Verify #72 fixes: zero placeholder 'Výkon XXXXX' labels in procedures, null total_czk on point-valued
  // procedures, historical 5012329 reservoir not in insulin_pump, and non-Group-05 4100037 resolved by name.
  const procsJson = JSON.parse(
    await readFile(path.join(OUT_DIR, "t1d-procedures-e10.json"), "utf8")
  ) as {
    rows: Array<{
      procedure_code: string;
      procedure_label: string;
      total_points: number;
      total_czk: number | null;
    }>;
  };
  assert.equal(
    procsJson.rows.some((r) => r.procedure_label.startsWith("Výkon ")),
    false,
    "all procedures in t1d-procedures-e10 must carry verified Czech labels"
  );
  const proc13022 = procsJson.rows.find((r) => r.procedure_code === "13022");
  assert.ok(
    proc13022 && proc13022.total_czk === null,
    "point-valued 13022 must have total_czk === null"
  );

  const devAgeJson = JSON.parse(
    await readFile(path.join(OUT_DIR, "t1d-devices-by-age.json"), "utf8")
  ) as { rows: Array<{ vzp_code: string; category: string }> };
  assert.equal(
    devAgeJson.rows.some((r) => r.vzp_code === "5012329" && r.category === "insulin_pump"),
    false,
    "historical Medtrum A7+ reservoir 5012329 must not be classified as insulin_pump"
  );

  const devE10Json = JSON.parse(
    await readFile(path.join(OUT_DIR, "t1d-devices-e10.json"), "utf8")
  ) as { rows: Array<{ vzp_code: string; vzp_name: string }> };
  const batteryRow = devE10Json.rows.find((r) => r.vzp_code === "4100037");
  assert.ok(
    batteryRow && !batteryRow.vzp_name.startsWith("(kód VZP"),
    "4100037 pump battery replacement must be resolved to its Czech VZP name"
  );

  const clinics = JSON.parse(
    await readFile(path.join(OUT_DIR, "t1d-clinics-by-region.json"), "utf8")
  ) as { totalSites: number; paediatricSites: number; rows: { total_sites: number }[] };
  assert.ok(clinics.totalSites >= 300, `expected >= 300 clinics, got ${clinics.totalSites}`);
  assert.ok(clinics.paediatricSites >= 20, `expected >= 20 paediatric clinics`);
  assert.ok(clinics.rows.length >= 14, `expected all 14 Czech regions`);

  const ndr = JSON.parse(await readFile(path.join(OUT_DIR, "t1d-ndr-trends.json"), "utf8")) as {
    years: number[];
    rows: { cohort: string; patients: number }[];
  };
  assert.ok(ndr.years.length >= 10, `expected >= 10 years in NDR, got ${ndr.years.length}`);
  assert.ok(ndr.rows.some((r) => r.cohort === "youth_0_19_insulin_only" && r.patients >= 1000));

  const hosp = JSON.parse(
    await readFile(path.join(OUT_DIR, "t1d-hospitalizations-e10.json"), "utf8")
  ) as { years: number[]; rows: { total_cases: number }[] };
  assert.ok(hosp.years.length >= 25, `expected >= 25 years in NRHOSP, got ${hosp.years.length}`);

  const diff = JSON.parse(await readFile(path.join(OUT_DIR, "vzp-monthly-diff.json"), "utf8")) as {
    counts: { previousTotal: number; currentTotal: number };
    added: unknown[];
    removed: unknown[];
    changed: unknown[];
  };
  assert.ok(
    diff.counts.previousTotal >= 20,
    "expected >= 20 watched T1D hardware items in prev VZP"
  );
  assert.ok(
    diff.counts.currentTotal >= 20,
    "expected >= 20 watched T1D hardware items in curr VZP"
  );
  assert.ok(
    Array.isArray(diff.added) && Array.isArray(diff.removed) && Array.isArray(diff.changed)
  );
});

test("published CSVs and JSONs contain zero PII, untrimmed/repeated whitespace, or placeholder manufacturers", async () => {
  // Zero-PII & cleanliness check across EVERY published JSON and CSV file in data/processed/.
  const allProcessed = (await readdir(OUT_DIR)).filter(
    (f) => f.endsWith(".json") || f.endsWith(".csv")
  );
  assert.ok(
    allProcessed.length >= 40,
    `expected >= 40 processed files, got ${allProcessed.length}`
  );
  for (const file of allProcessed) {
    const text = await readFile(path.join(OUT_DIR, file), "utf8");
    assert.equal(
      /\b\d{6}\/\d{3,4}\b/.test(text),
      false,
      `unexpected birth-number pattern in ${file}`
    );
    const emailScanText =
      file === "t1d-clinics-sites.csv-metadata.json"
        ? text.replaceAll("data@sjednickou.cz", "")
        : text;
    assert.equal(
      /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(emailScanText),
      false,
      `unexpected email address in ${file}`
    );
    // Reject natural-person supplier names, personal physician titles, mobile numbers, repeated whitespace, and raw placeholders.
    if (file.endsWith(".csv") && file !== "codebook.csv" && file !== "codelists.csv") {
      const lines = text.split(/\r?\n/).filter(Boolean);
      const headerCols = splitCsvLine(lines[0] ?? "", ",");
      const mobileRe =
        /(?:\+420\s*)?(?:60[1-8]|70[2-5]|72\d|73\d|77\d|79[0-279])[\s-]?\d{3}[\s-]?\d{3}\b/;
      for (let i = 1; i < lines.length; i++) {
        const cells = splitCsvLine(lines[i]!, ",");
        for (let c = 0; c < cells.length; c++) {
          const colName = headerCols[c];
          if (colName === "street") continue;
          if (colName === "web") {
            assert.equal(
              /mudr/i.test(cells[c]!),
              false,
              `unexpected personal physician web domain in ${file} row ${i + 1}: ${cells[c]}`
            );
            continue;
          }
          assert.equal(
            isNaturalPersonSupplier(cells[c]!),
            false,
            `unexpected natural-person supplier name in ${file} row ${i + 1} col ${colName}`
          );
          if (
            colName === "manufacturer" ||
            colName === "manufacturer_name" ||
            colName === "distributor"
          ) {
            assert.equal(
              isUntitledNaturalPersonSupplier(cells[c]!),
              false,
              `unexpected untitled OSVČ supplier name in ${file} row ${i + 1} col ${colName}`
            );
          }
          if (file === "t1d-clinics-sites.csv" && colName === "name") {
            assert.equal(
              PERSONAL_PHYSICIAN_TITLE_RE.test(cells[c]!),
              false,
              `unexpected personal physician title in ${file} row ${i + 1}: ${cells[c]}`
            );
          }
          if (file === "t1d-clinics-sites.csv" && colName === "phone") {
            assert.equal(
              mobileRe.test(cells[c]!),
              false,
              `unexpected mobile phone number in ${file} row ${i + 1}: ${cells[c]}`
            );
          }
          assert.equal(
            /\s{2,}/.test(cells[c]!) || cells[c]! !== cells[c]!.trim(),
            false,
            `untrimmed or repeated whitespace in ${file} row ${i + 1} col ${colName}: "${cells[c]}"`
          );
          if (
            colName === "manufacturer_name" ||
            (file.startsWith("t1d-devices-") && colName === "manufacturer")
          ) {
            assert.equal(
              /^(999|NOO|A10)$/.test(cells[c]!),
              false,
              `unmapped or placeholder manufacturer code '${cells[c]}' in ${file} row ${i + 1}`
            );
          }
        }
      }
    }
  }
});

test("custom NDR and NRHOSP aggregations enforce < 5 primary, complementary, and secondary SDC", async () => {
  // Statistical disclosure control (SDC): assert zero unsuppressed 1..4 counts in our own
  // custom microdata aggregations (district, region, regional hospitalizations, NDR deaths).
  const checkNoSmallCells = async (
    filename: string,
    countColumns: string[],
    totalCol?: string,
    groupCols?: string[]
  ) => {
    const full = path.join(OUT_DIR, filename);
    const lines = (await readFile(full, "utf8")).split(/\r?\n/).filter(Boolean);
    const header = splitCsvLine(lines[0]!, ",");
    const indices = countColumns.map((c) => header.indexOf(c)).filter((i) => i >= 0);
    const totalIdx = totalCol ? header.indexOf(totalCol) : -1;
    const groupIdxs = (groupCols ?? []).map((c) => header.indexOf(c)).filter((i) => i >= 0);
    const nullCounts = new Map<string, number>();

    for (let i = 1; i < lines.length; i++) {
      const cells = splitCsvLine(lines[i]!, ",");
      const totalVal = totalIdx >= 0 && cells[totalIdx] !== "" ? Number(cells[totalIdx]) : null;
      const gKey = groupIdxs.map((idx) => cells[idx] ?? "").join("|");
      for (const idx of indices) {
        const raw = cells[idx] ?? "";
        if (raw === "") {
          if (groupIdxs.length > 0) {
            const k = `${gKey}|${header[idx]}`;
            nullCounts.set(k, (nullCounts.get(k) ?? 0) + 1);
          }
          continue;
        }
        const n = Number(raw);
        assert.equal(
          n > 0 && n < 5,
          false,
          `SDC violation: unsuppressed small cell (${n}) in ${filename} row ${i + 1} col ${header[idx]}`
        );
        if (totalVal !== null && idx !== totalIdx) {
          const comp = totalVal - n;
          assert.equal(
            comp > 0 && comp < 5,
            false,
            `SDC violation: unsuppressed complementary cell (${comp}) in ${filename} row ${i + 1} col ${header[idx]}`
          );
        }
      }
    }
    for (const [k, cnt] of nullCounts) {
      assert.notEqual(
        cnt,
        1,
        `SDC violation: single suppressed cell in group ${k} (${filename}) is reconstructable by differencing`
      );
    }
  };

  await checkNoSmallCells(
    "t1d-ndr-by-district.csv",
    ["patients", "with_pump", "with_any_sensor"],
    "patients",
    ["year", "region_code", "cohort"]
  );
  await checkNoSmallCells(
    "t1d-ndr-by-region.csv",
    ["patients", "with_pump", "with_cgm", "with_fgm", "with_any_sensor"],
    "patients",
    ["year", "cohort"]
  );
  await checkNoSmallCells("t1d-ndr-trends.csv", [
    "with_pump",
    "with_cgm",
    "with_fgm",
    "with_any_sensor",
    "deaths_in_year",
  ]);
  await checkNoSmallCells("t1d-ndr-transition.csv", [
    "eligible_next_year",
    "observed_next_year",
    "care_gap_next_year",
  ]);
  await checkNoSmallCells(
    "t1d-ndr-age-sex-tech.csv",
    ["patients", "with_cgm", "with_fgm", "with_any_sensor", "with_pump", "with_pump_and_cgm"],
    "patients"
  );
  await checkNoSmallCells(
    "t1d-ndr-pediatric-age-bands.csv",
    ["patients", "with_any_sensor", "with_cgm", "with_fgm", "with_pump", "with_pump_and_cgm"],
    "patients",
    ["year", "sex"]
  );
  await checkNoSmallCells(
    "t1d-ndr-onset-by-age.csv",
    ["new_patients_y0", "persistent_y0_y1", "with_sensor_y0", "with_pump_y0"],
    "new_patients_y0"
  );
  await checkNoSmallCells(
    "t1d-ndr-onset-adoption.csv",
    [
      "new_patients",
      "with_sensor_y0",
      "with_cgm_y0",
      "with_fgm_y0",
      "with_pump_y0",
      "with_pump_and_cgm_y0",
      "observed_y1",
    ],
    "new_patients"
  );
  await checkNoSmallCells(
    "t1d-hospitalizations-e10.csv",
    ["male_cases", "female_cases"],
    "total_cases"
  );
  await checkNoSmallCells(
    "t1d-hospitalizations-by-region.csv",
    ["total_cases", "urgent_cases", "planned_cases", "youth_0_19_cases"],
    "total_cases",
    ["year"]
  );
  await checkNoSmallCells(
    "t1d-hospitalizations-by-age.csv",
    ["total_cases", "urgent_cases", "planned_cases", "other_admission_cases"],
    "total_cases"
  );
  await checkNoSmallCells(
    "t1d-diabetes-types-overview.csv",
    ["hospitalizations_total", "hospitalizations_urgent"],
    "hospitalizations_total"
  );
  // Split by sex (#258): grouped per key, a lone hidden female or male cell would be all - other.
  const NDR_SEX_TECH = ["with_pump", "with_cgm", "with_fgm", "with_any_sensor"];
  await checkNoSmallCells(
    "t1d-ndr-trends-by-sex.csv",
    ["patients", "with_insulin", ...NDR_SEX_TECH, "deaths_in_year"],
    "patients",
    ["year", "cohort"]
  );
  await checkNoSmallCells("t1d-ndr-by-region-sex.csv", ["patients", ...NDR_SEX_TECH], "patients", [
    "year",
    "region_code",
    "cohort",
  ]);
  await checkNoSmallCells(
    "t1d-ndr-onset-adoption-by-sex.csv",
    [
      "new_patients",
      "with_sensor_y0",
      "with_cgm_y0",
      "with_fgm_y0",
      "with_pump_y0",
      "with_pump_and_cgm_y0",
      "observed_y1",
    ],
    "new_patients",
    ["year"]
  );
});

test("sanity-bounds anomaly guard and contiguous annual rollover continuity protect against truncated upstream files", async () => {
  // 1. VZP Group 05 structural bounds & month-to-month stability (catches truncated XLSX exports).
  const vzp = JSON.parse(
    await readFile(path.join(OUT_DIR, "vzp-diabetes-devices.json"), "utf8")
  ) as {
    rows: Array<{ category: string; reimbursement_czk: number | null }>;
  };
  assert.ok(vzp.rows.length >= 350, `VZP Group 05 unexpectedly shrank to ${vzp.rows.length} rows`);
  const activeCgm = vzp.rows.filter(
    (r) => r.category === "cgm_sensor" && (r.reimbursement_czk ?? 0) > 0
  );
  assert.ok(activeCgm.length >= 15, `active CGM sensors dropped to ${activeCgm.length} (< 15)`);
  const pumps = vzp.rows.filter((r) => r.category === "insulin_pump");
  assert.ok(pumps.length >= 6, `insulin pumps dropped to ${pumps.length} (< 6)`);

  const diff = JSON.parse(await readFile(path.join(OUT_DIR, "vzp-monthly-diff.json"), "utf8")) as {
    counts: { previousTotal: number; currentTotal: number };
  };
  assert.ok(
    diff.counts.currentTotal >= Math.floor(diff.counts.previousTotal * 0.75),
    `VZP watched hardware dropped > 25% month-over-month (${diff.counts.previousTotal} -> ${diff.counts.currentTotal})`
  );

  // 2. NRPZS clinics stability across all 14 Czech regions (exact diabetology tokens, excluding labs/spas/LDN).
  const clinics = JSON.parse(
    await readFile(path.join(OUT_DIR, "t1d-clinics-by-region.json"), "utf8")
  ) as {
    totalSites: number;
    paediatricSites: number;
    rows: Array<{ region_code: string; total_sites: number }>;
  };
  assert.ok(clinics.totalSites >= 750, `NRPZS clinics dropped to ${clinics.totalSites} (< 750)`);
  assert.ok(
    clinics.paediatricSites >= 20,
    `NRPZS exact paediatric diabetology clinics dropped to ${clinics.paediatricSites} (< 20)`
  );
  assert.equal(clinics.rows.length, 14, "expected all 14 Czech regions in NRPZS clinics");
  for (const r of clinics.rows) {
    assert.ok(r.total_sites >= 15, `region ${r.region_code} dropped to ${r.total_sites} clinics`);
  }
  const distClinics = JSON.parse(
    await readFile(path.join(OUT_DIR, "t1d-clinics-by-district.json"), "utf8")
  ) as { rows: Array<{ total_sites: number; paediatric_diabetology_sites: number }> };
  assert.equal(
    distClinics.rows.length,
    77,
    "expected all 77 Czech LAU-1 districts in NRPZS clinics"
  );
  const distTotalSum = distClinics.rows.reduce((s, r) => s + r.total_sites, 0);
  assert.equal(
    distTotalSum,
    clinics.totalSites,
    `district clinic sum (${distTotalSum}) must match regional totalSites (${clinics.totalSites})`
  );

  // 3. Contiguous year sequence helper (catches missing archived years during annual UZIS rollover).
  const assertContiguousYears = (
    years: number[],
    minStart: number,
    minEnd: number,
    label: string
  ) => {
    const sorted = [...new Set(years)].sort((a, b) => a - b);
    assert.ok(sorted.length > 0, `${label}: empty year series`);
    assert.ok(
      sorted[0]! <= minStart,
      `${label}: series starts late at ${sorted[0]} (expected <= ${minStart})`
    );
    assert.ok(
      sorted[sorted.length - 1]! >= minEnd,
      `${label}: series ends early at ${sorted[sorted.length - 1]} (expected >= ${minEnd})`
    );
    for (let i = 1; i < sorted.length; i++) {
      assert.equal(
        sorted[i],
        sorted[i - 1]! + 1,
        `${label}: missing calendar year between ${sorted[i - 1]} and ${sorted[i]} (check /Archiv/ rollover in sources.json)`
      );
    }
  };

  // 4. NDR 2010..>=2025 contiguous years & realistic national patient bounds.
  const ndr = JSON.parse(await readFile(path.join(OUT_DIR, "t1d-ndr-trends.json"), "utf8")) as {
    years: number[];
    rows: Array<{ year: number; cohort: string; patients: number }>;
  };
  assertContiguousYears(ndr.years, 2010, 2025, "t1d-ndr-trends");
  for (const r of ndr.rows) {
    if (r.cohort === "all_dm") {
      assert.ok(r.patients >= 800_000, `NDR all_dm ${r.year} unexpectedly low (${r.patients})`);
    }
    if (r.cohort === "youth_0_19_insulin_only") {
      assert.ok(r.patients >= 3_000, `NDR youth ${r.year} unexpectedly low (${r.patients})`);
    }
  }

  // 5. NRHOSP 1994..>=2024 contiguous years & realistic case floors.
  const hosp = JSON.parse(
    await readFile(path.join(OUT_DIR, "t1d-hospitalizations-e10.json"), "utf8")
  ) as {
    years: number[];
    rows: Array<{ year: number; total_cases: number; youth_0_19_cases: number }>;
  };
  assertContiguousYears(hosp.years, 1994, 2024, "t1d-hospitalizations-e10");
  for (const r of hosp.rows) {
    assert.ok(
      r.total_cases >= 2_500,
      `NRHOSP ${r.year} total_cases unexpectedly low (${r.total_cases})`
    );
    assert.ok(
      r.youth_0_19_cases >= 900,
      `NRHOSP ${r.year} youth_0_19_cases unexpectedly low (${r.youth_0_19_cases})`
    );
  }

  // 6. NR-04-82, NR-04-80, and NR-04-77 contiguous multi-year rollover continuity.
  for (const [file, minStart, minEnd] of [
    ["t1d-devices-e10.json", 2024, 2025],
    ["t1d-devices-by-age.json", 2024, 2025],
    ["t1d-insulins-e10.json", 2024, 2025],
    ["t1d-insulins-by-age.json", 2024, 2025],
    ["t1d-procedures-e10.json", 2021, 2025],
  ] as const) {
    const doc = JSON.parse(await readFile(path.join(OUT_DIR, file), "utf8")) as {
      rows: Array<{ year: number; max_quarter?: number; provisional?: boolean }>;
    };
    assertContiguousYears(
      doc.rows.map((r) => r.year),
      minStart,
      minEnd,
      file
    );
    for (const r of doc.rows) {
      if (r.provisional === false && r.max_quarter !== undefined) {
        assert.equal(
          r.max_quarter,
          4,
          `${file} year ${r.year} marked non-provisional with max_quarter=${r.max_quarter}`
        );
      }
    }
  }
});
