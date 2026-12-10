// Unit tests for UZIS NR-04-40 (4-character acute E10.0-E10.9 hospitalizations) & < 5 SDC (#178).
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { gzipSync } from "node:zlib";
import { HospE10SubcodeRowSchema, HospPregnancyO24RowSchema } from "../../src/contracts.ts";
import { aggregateUzisHospSubcodes } from "../../src/uzis-hosp-4char.ts";

test("aggregateUzisHospSubcodes filters E10.0-E10.9 strictly and enforces < 5 age/sex/surgery/cross-subcode SDC", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "t1d-nr0440-"));
  try {
    const csv = [
      '"rok","pohlavi","vek_kat","kraj_pacient","zdg","operace","pocet_hosp"',
      // Non-E10 & 3-char rows must be ignored
      '2025,1,66010014,"CZ010","E111",0,100',
      '2025,1,66010014,"CZ010","E10",0,50',
      // E10.1 DKA: all 4 age bands >= 5, male/female >= 5, surgery = 2 -> surgery suppressed
      '2025,1,66010014,"CZ010","E101",0,20',
      '2025,2,66025029,"CZ064","E101",0,15',
      '2025,1,66045049,"CZ010","E101",0,10',
      '2025,2,66065069,"CZ064","E101",1,2',
      '2025,2,66065069,"CZ064","E101",0,5',
      // E10.2 Renal: total = 15, youth = 0, youngAdult = 2 (primary < 5), adult = 6 (secondary!), senior = 7; male=3, female=12 (both sex suppressed)
      '2025,1,66025029,"CZ010","E102",0,2',
      '2025,1,66045049,"CZ010","E102",0,1',
      '2025,2,66045049,"CZ010","E102",0,5',
      '2025,2,66065069,"CZ010","E102",0,7',
      // E10.3 Ophthalmic: total = 3 (primary < 5 -> triggers cross-subcode secondary on smallest non-zero E10.2!)
      '2025,1,66045049,"CZ010","E103",0,3',
      // E10.9 Without complications: clean row (none)
      '2025,1,66010014,"CZ010","E109",0,30',
      '2025,2,66025029,"CZ064","E109",0,20',
    ].join("\n");
    const gzPath = path.join(dir, "nr0440.csv.gz");
    await writeFile(gzPath, gzipSync(csv));

    const res = await aggregateUzisHospSubcodes(gzPath);
    assert.deepEqual(res.years, [2025]);
    assert.equal(res.rows.length, 10);
    for (const r of res.rows) HospE10SubcodeRowSchema.parse(r);

    const dka = res.rows.find((r) => r.icd10_code === "E10.1")!;
    assert.equal(dka.total_cases, 52);
    assert.equal(dka.youth_0_19_cases, 20);
    assert.equal(dka.young_adult_20_39_cases, 15);
    assert.equal(dka.adult_40_59_cases, 10);
    assert.equal(dka.senior_60_plus_cases, 7);
    assert.equal(dka.male_cases, 30);
    assert.equal(dka.female_cases, 22);
    assert.equal(dka.with_surgery_cases, null); // 2 suppressed
    assert.equal(dka.suppression_flag, "partial");

    // E10.3 (total=3) primary suppressed -> E10.2 (smallest visible non-zero total=15) secondary suppressed!
    const eye = res.rows.find((r) => r.icd10_code === "E10.3")!;
    assert.equal(eye.total_cases, null);
    assert.equal(eye.suppression_flag, "primary");
    const renal = res.rows.find((r) => r.icd10_code === "E10.2")!;
    assert.equal(renal.total_cases, null);
    assert.equal(renal.suppression_flag, "primary");

    const uncomp = res.rows.find((r) => r.icd10_code === "E10.9")!;
    assert.equal(uncomp.total_cases, 50);
    assert.equal(uncomp.youth_0_19_cases, 30);
    assert.equal(uncomp.young_adult_20_39_cases, 20);
    assert.equal(uncomp.adult_40_59_cases, 0);
    assert.equal(uncomp.senior_60_plus_cases, 0);
    assert.equal(uncomp.with_surgery_cases, 0);
    assert.equal(uncomp.suppression_flag, "none");

    // A hidden subcode hides every share of its year, so the year total cannot be rebuilt (#232).
    for (const r of res.rows) assert.equal(r.share_of_year_pct, null);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("aggregateUzisHospSubcodes keeps shares only in years with no hidden subcode (#232)", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "t1d-nr0440-share-"));
  try {
    const csv = [
      '"rok","pohlavi","vek_kat","kraj_pacient","zdg","operace","pocet_hosp"',
      '2024,1,66010014,"CZ010","E101",0,30',
      '2024,2,66010014,"CZ010","E101",0,30',
      '2024,1,66025029,"CZ010","E109",0,20',
      '2024,2,66025029,"CZ010","E109",0,20',
      '2025,1,66010014,"CZ010","E101",0,30',
      '2025,2,66010014,"CZ010","E101",0,30',
      '2025,1,66025029,"CZ010","E109",0,20',
      '2025,2,66025029,"CZ010","E109",0,20',
      '2025,1,66045049,"CZ010","E103",0,3',
    ].join("\n");
    const gzPath = path.join(dir, "nr0440-share.csv.gz");
    await writeFile(gzPath, gzipSync(csv));

    const res = await aggregateUzisHospSubcodes(gzPath);
    const share = (year: number, code: string) =>
      res.rows.find((r) => r.year === year && r.icd10_code === code)!.share_of_year_pct;
    assert.equal(share(2024, "E10.1"), 60);
    assert.equal(share(2024, "E10.9"), 40);
    assert.equal(share(2024, "E10.0"), 0);

    const dka2025 = res.rows.find((r) => r.year === 2025 && r.icd10_code === "E10.1")!;
    assert.equal(dka2025.total_cases, 60);
    for (const r of res.rows.filter((r) => r.year === 2025)) {
      assert.equal(r.share_of_year_pct, null, `${r.icd10_code} 2025 share must be hidden`);
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("aggregateUzisHospSubcodes fails fast on missing required NR-04-40 headers", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "t1d-nr0440-bad-"));
  try {
    const badPath = path.join(dir, "bad.csv.gz");
    await writeFile(badPath, gzipSync('"rok","zdg","pocet_hosp"\n2025,"E101",10\n'));
    await assert.rejects(() => aggregateUzisHospSubcodes(badPath), /Chybí povinné sloupce|header/i);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("aggregateUzisHospSubcodes aggregates O24.0-O24.9 pregnancy diabetes with maternal age and pigeonhole SDC (#247)", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "t1d-nr0440-o24-"));
  try {
    const csv = [
      '"rok","pohlavi","vek_kat","kraj_pacient","zdg","operace","pocet_hosp"',
      // O24.0 T1D in pregnancy: 8 (<30) + 11 (30+) = 19, surgery = 8
      '2025,2,66025029,"CZ010","O240",1,5',
      '2025,2,66025029,"CZ010","O240",0,3',
      '2025,2,66030034,"CZ064","O240",1,3',
      '2025,2,66035039,"CZ064","O240",0,8',
      // O24.1 (4) + O24.3 (1): hiddenSum = 5 <= 2 + 3 -> triggers pigeonhole suppression of O24.9 (8)!
      '2025,2,66030034,"CZ010","O241",0,4',
      '2025,2,66035039,"CZ010","O243",0,1',
      '2025,2,66030034,"CZ010","O249",0,8',
      // O24.4 GDM: 80 (<30) + 143 (30+) = 223, surgery = 49
      '2025,2,66025029,"CZ010","O244",1,20',
      '2025,2,66025029,"CZ010","O244",0,60',
      '2025,2,66030034,"CZ064","O244",1,29',
      '2025,2,66035039,"CZ064","O244",0,114',
    ].join("\n");
    const gzPath = path.join(dir, "nr0440-o24.csv.gz");
    await writeFile(gzPath, gzipSync(csv));

    const res = await aggregateUzisHospSubcodes(gzPath);
    assert.deepEqual(res.pregnancyYears, [2025]);
    assert.equal(res.pregnancyRows.length, 6);
    for (const r of res.pregnancyRows) HospPregnancyO24RowSchema.parse(r);

    const o240 = res.pregnancyRows.find((r) => r.icd10_code === "O24.0")!;
    assert.equal(o240.total_cases, 19);
    assert.equal(o240.under_30_cases, 8);
    assert.equal(o240.age_30_plus_cases, 11);
    assert.equal(o240.with_surgery_cases, 8);
    assert.equal(o240.pct_surgery, 42.11);
    assert.equal(o240.suppression_flag, "partial");

    // O24.1 (4), O24.3 (1), and pigeonhole companion O24.9 (8) are all suppressed; O24.2 stays 0.
    for (const code of ["O24.1", "O24.3", "O24.9"]) {
      const row = res.pregnancyRows.find((r) => r.icd10_code === code)!;
      assert.equal(row.total_cases, null, `${code} must be suppressed`);
      assert.equal(row.suppression_flag, "primary");
    }
    const o242 = res.pregnancyRows.find((r) => r.icd10_code === "O24.2")!;
    assert.equal(o242.total_cases, 0);
    assert.equal(o242.pct_surgery, null);
    for (const r of res.pregnancyRows) assert.equal(r.share_of_year_pct, null);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
