// Unit, biostatistical, and SDC tests for #13:
// - CZSO OBY04BCR life-table parser (`qx` 5500UT + Px-weighted 85+ collapse)
// - Strict insulin-only SMR computation with 95% Byar Poisson CIs and < 5 SDC
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { loadCsuLifeTables, parseCsuLifeTableAge } from "../../src/csu-life-tables.ts";
import {
  buildMortalitySmrRows,
  loadAndBuildMortalitySmr,
  StrictMortalityAccumulator,
  type NdrMortalitySmrRow,
} from "../../src/mortality-smr.ts";
import { SMALL_CELL_THRESHOLD } from "../../src/regions.ts";
import { MAX_DENSE_PATIENT_ID } from "../../src/uzis-ndr-strict.ts";

test("loadCsuLifeTables parses single-year qx and Px-weighted 85+ life-table death probabilities (#13)", async () => {
  assert.equal(parseCsuLifeTableAge("30", "410030610031000"), 30);
  assert.equal(parseCsuLifeTableAge("105+", "420105799999000"), 105);
  assert.equal(parseCsuLifeTableAge("", "410070610071000"), 70);
  assert.equal(parseCsuLifeTableAge("bad", "bad"), null);

  const tmp = await mkdtemp(path.join(os.tmpdir(), "oby04bcr-"));
  try {
    const csvPath = path.join(tmp, "csu-oby04bcr.csv");
    const lines = [
      '"Ukazatel","IndicatorType","Věk (roky)","VEK1UT","Pohlaví","POHZM","Roky","CasRC","Stát","Uz0A","Hodnota","MJ_TEXT","MJ_SYMBOL"',
      '"Pravděpodobnost úmrtí (qx)","5500UT","30","410030610031000","muži","1","2024","2024","Česko","CZ","0.001","bez","bez"',
      '"Pravděpodobnost úmrtí (qx)","5500UT","30","410030610031000","ženy","2","2024","2024","Česko","CZ","0.0005","bez","bez"',
      '"Pravděpodobnost úmrtí (qx)","5500UT","85","410085610086000","muži","1","2024","2024","Česko","CZ","0.10","bez","bez"',
      '"Pravděpodobnost úmrtí (qx)","5500UT","90","410090610091000","muži","1","2024","2024","Česko","CZ","0.20","bez","bez"',
      '"Počet obyvatel (Px)","9379UT","85","410085610086000","muži","1","2024","2024","Česko","CZ","300","osoba","os."',
      '"Počet obyvatel (Px)","9379UT","90","410090610091000","muži","1","2024","2024","Česko","CZ","100","osoba","os."',
      // Fallback without Px for female 85+ -> simple mean of 0.08 and 0.16 = 0.12
      '"Pravděpodobnost úmrtí (qx)","5500UT","85","410085610086000","ženy","2","2024","2024","Česko","CZ","0.08","bez","bez"',
      '"Pravděpodobnost úmrtí (qx)","5500UT","90","410090610091000","ženy","2","2024","2024","Česko","CZ","0.16","bez","bez"',
    ];
    await writeFile(csvPath, lines.join("\n"), "utf8");
    const res = await loadCsuLifeTables(csvPath, 2010);
    assert.deepEqual(res.years, [2024]);
    assert.equal(res.qxByYearSexAge.get("2024|male|30"), 0.001);
    assert.equal(res.qxByYearSexAge.get("2024|female|30"), 0.0005);
    // Weighted 85+ male: (300*0.10 + 100*0.20) / 400 = 50/400 = 0.125
    assert.ok(Math.abs(res.qxByYearSexAge.get("2024|male|85+")! - 0.125) < 1e-12);
    assert.ok(Math.abs(res.qxByYearSexAge.get("2024|female|85+")! - 0.12) < 1e-12);

    // Reject qx > 1 or negative Px.
    const badPath = path.join(tmp, "bad.csv");
    await writeFile(
      badPath,
      [
        lines[0],
        '"Pravděpodobnost úmrtí (qx)","5500UT","30","410030610031000","muži","1","2024","2024","Česko","CZ","1.5","bez","bez"',
      ].join("\n"),
      "utf8"
    );
    await assert.rejects(() => loadCsuLifeTables(badPath, 2010), /mimo rozsah/);

    // Missing file returns empty cleanly.
    const empty = await loadAndBuildMortalitySmr(path.join(tmp, "none"), []);
    assert.deepEqual(empty.rows, []);
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
});

test("StrictMortalityAccumulator and buildMortalitySmrRows compute exact SMR = O/E with Byar CIs and <5 SDC (#13)", () => {
  const acc = new StrictMortalityAccumulator();
  assert.throws(
    () => acc.add(MAX_DENSE_PATIENT_ID + 1, 2024, { from: 30, to: 30 }, 1, true, false, false),
    /přesahuje limit/
  );
  acc.add(0, 2024, { from: 30, to: 30 }, 1, true, false, false);

  // 1000 males aged 50 (qx = 0.005 -> E = 5.0), 10 observed deaths -> SMR = 2.00
  // 1000 females aged 50 (qx = 0.003 -> E = 3.0), 6 observed deaths -> SMR = 2.00
  // 200 males aged 30 (qx = 0.001 -> E = 0.2), 2 observed deaths (< 5 -> suppressed!)
  // 200 females aged 30 (qx = 0.001 -> E = 0.2), 0 observed deaths -> paired sex + 0-39 all=2 suppressed!
  // 100 males aged 85+ (qx = 0.10 -> E = 10.0), 20 observed deaths -> SMR = 2.00
  // 100 females aged 85+ (qx = 0.08 -> E = 8.0), 16 observed deaths -> SMR = 2.00
  let pid = 1;
  const addGroup = (count: number, deaths: number, age: number, sex: 1 | 2) => {
    const range = age >= 85 ? { from: 85, to: 120 } : { from: age, to: age };
    for (let i = 0; i < count; i++) {
      acc.add(pid++, 2024, range, sex, true, false, i < deaths);
    }
  };
  addGroup(1000, 10, 50, 1);
  addGroup(1000, 6, 50, 2);
  addGroup(200, 2, 30, 1);
  addGroup(200, 0, 30, 2);
  addGroup(100, 20, 85, 1);
  addGroup(100, 16, 85, 2);
  // Excluded: ever took A10B (not strict cohort).
  acc.add(pid, 2015, { from: 41, to: 41 }, 1, false, true, false);
  acc.add(pid, 2024, { from: 50, to: 50 }, 1, true, false, true);

  const qx = new Map<string, number>([
    ["2024|male|30", 0.001],
    ["2024|female|30", 0.001],
    ["2024|male|50", 0.005],
    ["2024|female|50", 0.003],
    ["2024|male|85+", 0.1],
    ["2024|female|85+", 0.08],
  ]);

  const raw = acc.rawAgeSexCells([2015, 2024]);
  const rows = buildMortalitySmrRows(raw, qx);

  const allAll = rows.find((r) => r.age_band === "all" && r.sex === "all")!;
  const m60 = rows.find((r) => r.age_band === "60+" && r.sex === "male")!;
  const a039 = rows.find((r) => r.age_band === "0-39" && r.sex === "all")!;
  const a4059 = rows.find((r) => r.age_band === "40-59" && r.sex === "all")!;

  assert.equal(allAll.patients, 2600);
  assert.equal(allAll.observed_deaths, 54);
  assert.equal(allAll.expected_deaths, 26.4);
  assert.equal(allAll.smr, 2.05);
  assert.ok(allAll.smr_ci_low! < allAll.smr! && allAll.smr_ci_high! > allAll.smr!);
  assert.equal(m60.observed_deaths, 20);
  assert.equal(m60.expected_deaths, 10);
  assert.equal(m60.smr, 2);
  // 0-39 has 2 observed deaths (< 5) -> suppressed, AND smallest remaining band 40-59 (16) is
  // secondarily suppressed so nobody can subtract 40-59 + 60+ from `all` to recover 0-39!
  assert.equal(a039.observed_deaths, null);
  assert.equal(a039.smr, null);
  assert.equal(a4059.observed_deaths, null);
  assert.equal(a4059.smr, null);

  for (const r of rows) {
    assert.ok(
      r.observed_deaths === null ||
        r.observed_deaths === 0 ||
        r.observed_deaths >= SMALL_CELL_THRESHOLD
    );
  }
});

test("published t1d-ndr-mortality-smr covers 2015-2025 with valid SMR CIs and prior_history_years >= 5 (#13)", async () => {
  const doc = JSON.parse(
    await readFile(path.join(process.cwd(), "data/processed/t1d-ndr-mortality-smr.json"), "utf8")
  ) as { rows: NdrMortalitySmrRow[] };
  assert.ok(doc.rows.length >= 120, `expected >= 120 rows, got ${doc.rows.length}`);
  for (const r of doc.rows) {
    assert.ok(r.year >= 2015 && r.prior_history_years >= 5);
    if (r.smr !== null) {
      assert.ok(r.smr_ci_low !== null && r.smr_ci_high !== null);
      assert.ok(r.smr_ci_low <= r.smr && r.smr <= r.smr_ci_high);
    }
  }
});

// A missing qx would drop patients from E silently; the "all" rows must match the strict table.
test("published SMR patient totals equal the strict insulin-only cohort in every year and sex (#13)", async () => {
  const read = async (name: string) =>
    (
      JSON.parse(
        await readFile(path.join(process.cwd(), `data/processed/${name}.json`), "utf8")
      ) as { rows: { year: number; sex: string; age_band: string; patients: number | null }[] }
    ).rows;
  const strict = new Map(
    (await read("t1d-ndr-strict-insulin-only"))
      .filter((r) => r.age_band === "all")
      .map((r) => [`${r.year}|${r.sex}`, r.patients])
  );
  const smrAll = (await read("t1d-ndr-mortality-smr")).filter((r) => r.age_band === "all");
  assert.ok(smrAll.length >= 33, `expected >= 33 all-age rows, got ${smrAll.length}`);
  for (const r of smrAll) {
    assert.equal(r.patients, strict.get(`${r.year}|${r.sex}`), `${r.year} ${r.sex}`);
  }
});
