import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { gzipSync } from "node:zlib";
import { DeviceInsurerRowSchema } from "../../src/contracts.ts";
import { aggregateUzisDevicesByInsurer } from "../../src/uzis-insurers.ts";
import type { VzpBasicNameEntry, VzpDeviceRow } from "../../src/vzp.ts";

function makeVzpRow(code: string, category: VzpDeviceRow["category"]): VzpDeviceRow {
  return {
    vzp_code: code,
    group_code: "05",
    reimbursement_group: "05.02.05.01",
    name: `TEST ${code}`,
    supplement: "",
    manufacturer: "DEX",
    manufacturer_name: "Dexcom",
    distributor: "Test s.r.o.",
    prescription_limit: "DIA",
    prescription_limit_tier2: "",
    approval_flag: "",
    unit: "ks",
    pack_size: 1,
    pack_type: "ks",
    max_price_czk: 1500,
    reimbursement_czk: 1500,
    reimbursement_tier2_czk: null,
    max_copay_czk: 0,
    unit_reimbursement_czk: 1500,
    unit_max_copay_czk: 0,
    quantity_limit: 36,
    period_months: 12,
    effective_date: "2025-01-01",
    previous_code: "",
    annual_uhs_limit_czk: 53144,
    category,
  };
}

test("aggregateUzisDevicesByInsurer filters Group 05, excludes non-diabetes pumps & signal codes, and computes exact insurer shares", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "t1d-nr30-"));
  try {
    const file = path.join(dir, "nr30.csv.gz");
    const csv = [
      '"rok","mesic","kod","typ","pojistovna","mnozstvi","uhrada_ZP"',
      // CGM sensor across VZP (111) and ZPMV (211) in full year 2025 (month 1..12)
      '2025,1,"5010001","05",111,100.000,150000.00',
      '2025,12,"5010001","05",111,200.000,300000.00',
      '2025,6,"5010001","05",211,100.000,150000.00',
      // Non-group 05 (typ 04) must be ignored
      '2025,6,"5010001","04",111,999.000,999999.00',
      // Non-diabetes infusion pump (CADD) and 0-CZK signal code must be excluded
      '2025,6,"5010099","05",111,5.000,250000.00',
      '2025,6,"5010098","05",111,50.000,0.00',
      // Provisional year 2026 (max_month = 6) with fallback classification via allVzpNames
      '2026,6,"5099999","05",205,10.000,5000.50',
      // Unknown insurer code must be ignored
      '2025,6,"5010001","05",999,10.000,15000.00',
    ].join("\n");
    await writeFile(file, gzipSync(csv));

    const vzpByCode = new Map<string, VzpDeviceRow>([
      ["5010001", makeVzpRow("5010001", "cgm_sensor")],
      ["5010099", makeVzpRow("5010099", "non_diabetes_infusion")],
      ["5010098", makeVzpRow("5010098", "cgm_signal_code")],
    ]);
    const allNames = new Map<string, VzpBasicNameEntry>([
      ["5099999", { name: "PROUŽKY DIAGNOSTICKÉ TEST", manufacturer: "Roche", group_code: "05" }],
    ]);

    const res = await aggregateUzisDevicesByInsurer(file, vzpByCode, allNames);
    assert.equal(res.rowsScanned, 8);
    assert.equal(res.diabetesRowsMatched, 4);
    assert.deepEqual(res.years, [2025, 2026]);
    assert.equal(res.rows.length, 3);

    for (const r of res.rows) DeviceInsurerRowSchema.parse(r);

    const vzp2025 = res.rows.find((r) => r.year === 2025 && r.insurer_code === "111")!;
    const zpmv2025 = res.rows.find((r) => r.year === 2025 && r.insurer_code === "211")!;
    assert.equal(vzp2025.provisional, false);
    assert.equal(vzp2025.max_month, 12);
    assert.equal(vzp2025.packages, 300);
    assert.equal(vzp2025.reimbursement_czk, 450000);
    assert.equal(vzp2025.insurer_share_of_category_czk_pct, 75);
    assert.equal(zpmv2025.insurer_share_of_category_czk_pct, 25);

    const cpzp2026 = res.rows.find((r) => r.year === 2026 && r.insurer_code === "205")!;
    assert.equal(cpzp2026.provisional, true);
    assert.equal(cpzp2026.max_month, 6);
    assert.equal(cpzp2026.category, "test_strips");
    assert.equal(cpzp2026.insurer_share_of_category_czk_pct, 100);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("aggregateUzisDevicesByInsurer fails fast when required NR-04-30 headers are missing", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "t1d-nr30-bad-"));
  try {
    const file = path.join(dir, "bad.csv.gz");
    await writeFile(file, gzipSync('"rok","mesic","kod"\n2025,1,"5010001"\n'));
    await assert.rejects(
      () => aggregateUzisDevicesByInsurer(file, new Map(), new Map()),
      /Schéma CSV se změnilo/
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
