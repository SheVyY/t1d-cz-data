import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { gzipSync } from "node:zlib";
import { SpecialtyPatientRowSchema } from "../../src/contracts.ts";
import { renderSpecialtyPatientsReportLines } from "../../src/report-specialty-patients.ts";
import {
  E10_PATIENT_SPECIALTIES,
  aggregateUzisSpecialtyPatients,
  normalizeSpecialtyCode,
  type E10PatientSpecialtyRow,
} from "../../src/uzis-specialty-patients.ts";

test("normalizeSpecialtyCode pads 1- and 2-digit integers to 3 chars and preserves alphanumeric codes", () => {
  assert.equal(normalizeSpecialtyCode("1"), "001");
  assert.equal(normalizeSpecialtyCode(" 2 "), "002");
  assert.equal(normalizeSpecialtyCode("6"), "006");
  assert.equal(normalizeSpecialtyCode("10"), "010");
  assert.equal(normalizeSpecialtyCode("001"), "001");
  assert.equal(normalizeSpecialtyCode("103"), "103");
  assert.equal(normalizeSpecialtyCode("1h1"), "1H1");
  assert.equal(normalizeSpecialtyCode("3F1"), "3F1");
});

test("aggregateUzisSpecialtyPatients handles zdg/diagnoza headers, Math.max deduplication, and < 5 SDC boundaries", async () => {
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), "nr79-test-"));
  try {
    const archiveGz = path.join(tmpDir, "nr79-2010-2020.csv.gz");
    const liveCsv = path.join(tmpDir, "nr79-live.csv");

    // Historical archive uses `zdg` and unquoted 1-digit specialty codes (`1`, `2`, `6`).
    await writeFile(
      archiveGz,
      gzipSync(
        [
          "rok,odbornost,zdg,pocet_pacientu",
          "2010,1,E10,12861",
          "2010,2,E10,362",
          "2010,911,E10,4", // upper small-cell boundary -> suppressed
          "2020,6,E10,88",
          "2020,103,E10,54000", // overlaps with liveCsv below -> Math.max must pick 54120, never sum!
          "2009,103,E10,90000", // pre-2010 year ignored
          "2015,103,E11,700000", // non-E10 ignored
        ].join("\n")
      )
    );

    // Live file uses quoted `"diagnoza"` header and 3-char specialty codes.
    await writeFile(
      liveCsv,
      [
        '"rok","odbornost","diagnoza","pocet_pacientu"',
        '2020,"103","E10",54120',
        '2025,"103","E10",53353',
        '2025,"901","E10",1', // lower small-cell boundary -> suppressed
        '2025,"916","E10",5', // exact >= 5 threshold -> preserved
        '2025,"911","E10",0', // exact zero -> preserved
        '2025,"999","E10",66418', // untracked signal specialty ignored
      ].join("\n")
    );

    const res = await aggregateUzisSpecialtyPatients([liveCsv, archiveGz]);
    assert.deepEqual(res.years, [2010, 2020, 2025]);
    assert.equal(res.suppressedCells, 2);

    const byKey = new Map(res.rows.map((r) => [`${r.year}|${r.specialty_code}`, r]));

    // Normalized 1-digit codes from historical archive
    assert.equal(byKey.get("2010|001")?.unique_patients, 12861);
    assert.equal(byKey.get("2010|002")?.unique_patients, 362);
    assert.equal(byKey.get("2020|006")?.unique_patients, 88);

    // Overlapping year (2020, 103) uses Math.max(54120, 54000) = 54120, never 108120
    assert.equal(byKey.get("2020|103")?.unique_patients, 54120);

    // SDC < 5 boundaries: 0 and 5 preserved, 1 and 4 suppressed to null
    const c911_2010 = byKey.get("2010|911")!;
    assert.equal(c911_2010.unique_patients, null);
    assert.equal(c911_2010.suppression_flag, "primary");

    const c901_2025 = byKey.get("2025|901")!;
    assert.equal(c901_2025.unique_patients, null);
    assert.equal(c901_2025.suppression_flag, "primary");

    const c916_2025 = byKey.get("2025|916")!;
    assert.equal(c916_2025.unique_patients, 5);
    assert.equal(c916_2025.suppression_flag, "none");

    const c911_2025 = byKey.get("2025|911")!;
    assert.equal(c911_2025.unique_patients, 0);
    assert.equal(c911_2025.suppression_flag, "none");

    // Report helper formats suppressed cells and avoids em-dashes
    const md = renderSpecialtyPatientsReportLines(res.rows).join("\n");
    assert.ok(md.includes("skryto (ochrana soukromí)"));
    assert.equal(md.includes("\u2014"), false);
  } finally {
    await rm(tmpDir, { recursive: true, force: true });
  }
});

test("aggregateUzisSpecialtyPatients fails fast on missing headers or invalid patient counts", async () => {
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), "nr79-neg-"));
  try {
    const badHeaderCsv = path.join(tmpDir, "bad-header.csv");
    await writeFile(badHeaderCsv, "rok,odbornost,kod_mkn,pocet_pacientu\n2025,103,E10,10\n");
    await assert.rejects(() => aggregateUzisSpecialtyPatients([badHeaderCsv]), /diagnoza\|zdg/);

    const negativeCountCsv = path.join(tmpDir, "neg-count.csv");
    await writeFile(negativeCountCsv, "rok,odbornost,diagnoza,pocet_pacientu\n2025,103,E10,-3\n");
    await assert.rejects(
      () => aggregateUzisSpecialtyPatients([negativeCountCsv]),
      /neplatný počet pacientů/
    );

    const decimalCountCsv = path.join(tmpDir, "dec-count.csv");
    await writeFile(decimalCountCsv, "rok,odbornost,diagnoza,pocet_pacientu\n2025,103,E10,12.5\n");
    await assert.rejects(
      () => aggregateUzisSpecialtyPatients([decimalCountCsv]),
      /neplatný počet pacientů/
    );
  } finally {
    await rm(tmpDir, { recursive: true, force: true });
  }
});

test("published t1d-patients-by-specialty.json covers 2010-2025, passes Zod schema, and enforces < 5 SDC", async () => {
  const jsonPath = path.join(process.cwd(), "data", "processed", "t1d-patients-by-specialty.json");
  const payload = JSON.parse(await readFile(jsonPath, "utf8")) as {
    years: number[];
    rows: E10PatientSpecialtyRow[];
  };

  assert.deepEqual(
    payload.years,
    Array.from({ length: 16 }, (_, i) => 2010 + i),
    "expected continuous 16-year coverage 2010..2025"
  );
  assert.ok(payload.rows.length >= 400, `expected >= 400 rows, got ${payload.rows.length}`);

  const seenKeys = new Set<string>();
  for (const row of payload.rows) {
    SpecialtyPatientRowSchema.parse(row);
    assert.ok(
      E10_PATIENT_SPECIALTIES[row.specialty_code],
      `unknown specialty_code ${row.specialty_code}`
    );
    const key = `${row.year}|${row.specialty_code}`;
    assert.equal(seenKeys.has(key), false, `duplicate primary key ${key}`);
    seenKeys.add(key);

    if (row.suppression_flag === "primary") {
      assert.equal(row.unique_patients, null);
    } else {
      assert.ok(
        row.unique_patients !== null && (row.unique_patients === 0 || row.unique_patients >= 5),
        `unsuppressed small cell on ${key}: ${row.unique_patients}`
      );
    }
  }

  // Primary-care codes ("001", "002") must span every year since 2010 (verifying 2010-2019 zero-padding).
  const years = new Set(payload.rows.map((r) => r.year)).size;
  assert.ok(years >= 16, `expected at least 16 years, got ${years}`);
  for (const code of ["001", "002", "103", "705"]) {
    const codeYears = payload.rows.filter((r) => r.specialty_code === code).map((r) => r.year);
    assert.equal(codeYears.length, years, `specialty ${code} must have every annual snapshot`);
  }

  // Latest year must include all multidisciplinary & screening specialties.
  const latestYear = Math.max(...payload.rows.map((r) => r.year));
  const latestCodes = new Set(
    payload.rows.filter((r) => r.year === latestYear).map((r) => r.specialty_code)
  );
  for (const required of ["103", "705", "108", "209", "102", "107", "006", "916", "901", "719"]) {
    assert.ok(latestCodes.has(required), `missing specialty ${required} in ${latestYear}`);
  }
});
