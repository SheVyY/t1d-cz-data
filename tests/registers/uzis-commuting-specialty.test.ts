import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { gzipSync } from "node:zlib";
import type { DeviceCategory } from "../../src/classify.ts";
import { aggregateUzisDeviceCommuting } from "../../src/uzis-commuting.ts";
import { aggregateUzisSpecialtyProcedures } from "../../src/uzis-specialty-procedures.ts";

test("aggregateUzisDeviceCommuting computes exact same/out-of-district/out-of-region shares and top destination", async () => {
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), "nr46-test-"));
  try {
    const gzPath = path.join(tmpDir, "nr46.csv.gz");
    const lines = [
      '"rok","kod","okres_pacient","okres_predepsani","okres_vydeje","pocet_UOP","mnozstvi"',
      // Benešov (CZ0201, Středočeský): 20 same district, 60 Praha (other region), 20 Kolín (same region CZ020)
      '2025,"5016549","CZ0201","CZ0201","CZ0100",5,20.000',
      '2025,"5016549","CZ0201","CZ0100","CZ0100",12,60.000',
      '2025,"5016549","CZ0201","CZ0204","CZ0201",4,20.000',
      // Unknown residence CZ0999 must be ignored; non-CGM/pump code 9999999 must be ignored
      '2025,"5016549","CZ0999","CZ0100","CZ0100",3,10.000',
      '2025,"9999999","CZ0201","CZ0100","CZ0100",3,50.000',
      // Unknown prescribing district (empty, CZ0999, not a district) is left out of every column (#233)
      '2025,"5016549","CZ0201","","CZ0100",1,7.000',
      '2025,"5016549","CZ0201","CZ0999","CZ0100",1,7.000',
      '2025,"5016549","CZ0201","CZ9998","CZ0100",1,7.000',
    ];
    await writeFile(gzPath, gzipSync(lines.join("\n")));
    const catMap = new Map<string, DeviceCategory>([["5016549", "cgm_sensor"]]);
    const res = await aggregateUzisDeviceCommuting(gzPath, catMap);
    assert.equal(res.rows.length, 1);
    const r = res.rows[0]!;
    assert.equal(r.district_code, "CZ0201");
    assert.equal(r.total_packages, 100);
    assert.equal(r.same_district_prescribed_packages, 20);
    assert.equal(r.out_of_district_prescribed_packages, 80);
    assert.equal(r.out_of_district_prescribing_pct, 80);
    assert.equal(r.out_of_region_prescribing_pct, 60);
    assert.equal(r.out_of_district_dispensing_pct, 80);
    assert.equal(r.top_dest_district_code, "CZ0100");
    assert.equal(r.top_dest_share_pct, 60);
    assert.equal(r.national_out_of_district_prescribing_pct, 80);
    assert.equal(r.suppression_flag, "none");
  } finally {
    await rm(tmpDir, { recursive: true, force: true });
  }
});

test("aggregateUzisSpecialtyProcedures filters strictly to E10 and keeps max unique patients without summing codes", async () => {
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), "nr78-test-"));
  try {
    const gzPath = path.join(tmpDir, "nr78.csv.gz");
    const lines = [
      '"rok","kod","diagnoza","odbornost","body","KC","mnozstvi","pocet_pacientu","pocet_kontaktu"',
      '2025,"13022","E10","103",1000,"",50,40,48',
      '2025,"13051","E10","103",500,"",30,25,28',
      '2025,"75161","E10","705",400,"",20,18,19',
      // Non-E10 diagnosis (E11) and non-tracked specialty (999) must be ignored
      '2025,"13022","E11","103",9999,"",999,888,999',
      '2025,"00001","E10","999",100,"",10,10,10',
    ];
    await writeFile(gzPath, gzipSync(lines.join("\n")));
    const res = await aggregateUzisSpecialtyProcedures(gzPath);
    assert.equal(res.rows.length, 2);
    const diab = res.rows.find((r) => r.specialty_code === "103")!;
    assert.equal(diab.distinct_procedure_codes, 2);
    assert.equal(diab.total_quantity, 80);
    assert.equal(diab.total_points, 1500);
    // Strict lower bound: max(40, 25) = 40, NEVER 40 + 25 = 65!
    assert.equal(diab.max_unique_patients_single_code, 40);
    assert.equal(diab.top_procedure_code, "13022");
  } finally {
    await rm(tmpDir, { recursive: true, force: true });
  }
});

test("published NR-04-46 commuting and NR-04-78 specialty tables have full 77-district & 14-specialty coverage", async () => {
  const outDir = path.join(process.cwd(), "data", "processed");
  const comm = JSON.parse(
    await readFile(path.join(outDir, "t1d-device-commuting-by-district.json"), "utf8")
  ) as { rows: Array<{ year: number; district_code: string; category: string }> };
  const cgm2025 = comm.rows.filter((r) => r.year === 2025 && r.category === "cgm_sensor");
  const pump2025 = comm.rows.filter((r) => r.year === 2025 && r.category === "insulin_pump");
  assert.equal(cgm2025.length, 77, "expected all 77 Czech LAU-1 districts for CGM commuting");
  assert.equal(pump2025.length, 77, "expected all 77 Czech LAU-1 districts for pump commuting");

  const spec = JSON.parse(
    await readFile(path.join(outDir, "t1d-procedures-by-specialty.json"), "utf8")
  ) as { rows: Array<{ year: number; specialty_code: string }> };
  const spec2025 = spec.rows.filter((r) => r.year === 2025);
  assert.equal(spec2025.length, 14, "expected all 14 verified E10 specialties in 2025");
});
