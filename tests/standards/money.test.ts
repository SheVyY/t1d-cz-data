// Exact money arithmetic (src/money.ts), the distinct raw-file picker (src/raw-files.ts) and the
// two places where float drift once published a value one unit off: VZP unit prices and the
// prescribing reimbursement sums.
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { gzipSync } from "node:zlib";
import type { DeviceCategory } from "../../src/classify.ts";
import { buildDevicePrescribingTables } from "../../src/device-prescribing-tables.ts";
import { czkToHellers, parseFixedPoint, roundHalfUpDiv, unitPriceCzk } from "../../src/money.ts";
import type { ProviderRegionIndex } from "../../src/prescriber-region.ts";
import { existingDistinctFiles, loadOptionalSource } from "../../src/raw-files.ts";
import { aggregateUzisDevicePrescribing } from "../../src/uzis-device-prescribing.ts";

test("parseFixedPoint reads decimal strings into exact integers and rounds extra digits half up", () => {
  assert.equal(parseFixedPoint("8880.000", 3), 8_880_000);
  assert.equal(parseFixedPoint("0.001", 3), 1);
  assert.equal(parseFixedPoint("1.013", 3), 1013);
  assert.equal(parseFixedPoint("12,5", 2), 1250);
  assert.equal(parseFixedPoint("7", 2), 700);
  assert.equal(parseFixedPoint(".5", 2), 50);
  assert.equal(parseFixedPoint("-3.25", 2), -325);
  assert.equal(parseFixedPoint("1.005", 2), 101, "the third decimal 5 rounds up");
  assert.equal(parseFixedPoint("1.0049", 2), 100);
  assert.equal(parseFixedPoint(" 2.50 ", 2), 250);
  for (const empty of ["", " ", undefined]) {
    assert.equal(parseFixedPoint(empty, 2), 0, `empty input ${String(empty)}`);
  }
  for (const junk of ["abc", "1e3", "1.2.3"]) {
    assert.throws(() => parseFixedPoint(junk, 2), /není desetinné číslo/, `junk input ${junk}`);
  }
});

test("roundHalfUpDiv rounds exact halves up and rejects unsafe input", () => {
  assert.equal(roundHalfUpDiv(1450, 100), 15);
  assert.equal(roundHalfUpDiv(1449, 100), 14);
  assert.equal(roundHalfUpDiv(1500, 1000), 2);
  assert.equal(roundHalfUpDiv(1499, 1000), 1);
  assert.equal(roundHalfUpDiv(0, 7), 0);
  assert.equal(roundHalfUpDiv(-1500, 1000), -2);
  // Near 2^53 a float quotient cannot tell these two apart; the integer remainder can.
  assert.equal(roundHalfUpDiv(9_007_199_254_740_499, 1000), 9_007_199_254_740);
  assert.equal(roundHalfUpDiv(9_007_199_254_740_500, 1000), 9_007_199_254_741);
  assert.throws(() => roundHalfUpDiv(1.5, 2), RangeError);
  assert.throws(() => roundHalfUpDiv(10, 0), RangeError);
});

test("unitPriceCzk gives 0.15 for 1.45 CZK per 10 pieces where toFixed(2) gave 0.14", () => {
  assert.equal(Number((1.45 / 10).toFixed(2)), 0.14, "the old float path, kept as the oracle");
  assert.equal(unitPriceCzk(1.45, 10), 0.15);
  assert.equal(unitPriceCzk(2214.8, 1), 2214.8);
  assert.equal(unitPriceCzk(100, 3), 33.33);
  assert.equal(unitPriceCzk(200, 3), 66.67);
  assert.equal(czkToHellers(0.29), 29, "0.29 * 100 is 28.999… in floats");
});

test("published VZP unit prices equal integer hellers divided by pack size, rounded half up", async () => {
  const { rows } = JSON.parse(
    await readFile(
      path.join(process.cwd(), "data", "processed", "vzp-diabetes-devices.json"),
      "utf8"
    )
  ) as { rows: Array<Record<string, number | string | null>> };
  // Independent oracle in BigInt hellers; no helper from src/ is used here.
  const expected = (czk: number, pack: number): number => {
    const hellers = BigInt(Math.round(czk * 100));
    const p = BigInt(pack);
    return Number((hellers * 2n + p) / (p * 2n)) / 100;
  };
  let checked = 0;
  for (const r of rows) {
    const pack = typeof r.pack_size === "number" ? r.pack_size : 1;
    if (typeof r.reimbursement_czk === "number" && r.reimbursement_czk > 0) {
      assert.equal(
        r.unit_reimbursement_czk,
        expected(r.reimbursement_czk, pack),
        `vzp-diabetes-devices ${r.vzp_code}: unit_reimbursement_czk`
      );
      checked += 1;
    } else {
      assert.equal(r.unit_reimbursement_czk, null, `${r.vzp_code}: no unit price without payment`);
    }
    if (typeof r.max_copay_czk === "number") {
      assert.equal(
        r.unit_max_copay_czk,
        expected(r.max_copay_czk, pack),
        `vzp-diabetes-devices ${r.vzp_code}: unit_max_copay_czk`
      );
    }
  }
  assert.ok(checked >= 300, `expected >= 300 priced rows, checked ${checked}`);
  // The seven infusion-set codes whose copay of 1.45 CZK per pack of 10 the float path rounded
  // down to 0.14 CZK per piece.
  for (const code of [
    "5012595",
    "5012596",
    "5012597",
    "5012598",
    "5012599",
    "5012600",
    "5012601",
  ]) {
    const row = rows.find((r) => r.vzp_code === code);
    assert.ok(row, `vzp-diabetes-devices misses ${code}`);
    assert.equal(row.max_copay_czk, 1.45, `${code}: copay per pack`);
    assert.equal(row.pack_size, 10, `${code}: pack size`);
    assert.equal(row.unit_max_copay_czk, 0.15, `${code}: 1.45 CZK / 10 pieces`);
  }
});

const NR68_HEADER =
  '"rok","mesic","kod","doklad","vek","diagnoza_polozky","diagnoza_dokladu","ZVLU","ICP_predpis","ICZ_predpis","ICO_predpis","ICZ_vydej","ICO_vydej","odbornost","pocet_UOP","mnozstvi","uhrada_ZP"';

test("prescribing reimbursement is summed in integer thousandths and rounded to CZK once", async () => {
  // 0.001 + 1.013 + 0.486 is exactly 1.500 CZK, so 2 CZK half up; the float sum is
  // 1.4999999999999998 and rounds to 1.
  const amounts = ["0.001", "1.013", "0.486"];
  assert.equal(Math.round(amounts.reduce((a, v) => a + Number(v), 0)), 1, "float oracle drifts");

  const dir = await mkdtemp(path.join(os.tmpdir(), "nr68-money-"));
  try {
    const file = path.join(dir, "nr68.csv.gz");
    const lines = [NR68_HEADER];
    // Three providers and 6 persons in the month keep the cell above the disclosure rule.
    amounts.forEach((amount, i) => {
      lines.push(
        `2025,1,"5015875","13",66010019,"","E109","","${i}","ICZ${i}","0000000${i + 1}","1","1","103",6,6.000,${amount}`
      );
    });
    await writeFile(file, gzipSync(lines.join("\n")));
    const regions: ProviderRegionIndex = {
      all: new Map(["00000001", "00000002", "00000003"].map((ico) => [ico, new Set(["CZ052"])])),
      bySpecialty: new Map(),
    };
    const codes = new Map<string, DeviceCategory>([["5015875", "cgm_sensor"]]);
    const agg = await aggregateUzisDevicePrescribing(file, codes, regions);
    const cells = [...agg.byRegion.values()];
    assert.equal(cells.length, 1);
    assert.equal(cells[0]!.reimbursement_milli_czk, 1500);
    const { regionRows } = buildDevicePrescribingTables(agg);
    const published = regionRows.filter((r) => r.reimbursement_czk !== null);
    assert.equal(published.length, 1, "the one cell is published");
    assert.equal(published[0]!.reimbursement_czk, 2);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("existingDistinctFiles skips missing files and byte-identical copies, keeping the order", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "raw-files-"));
  try {
    const live = path.join(dir, "uzis-nr-04-68.csv.gz");
    const copy = path.join(dir, "uzis-nr-04-68-2025.csv.gz");
    const other = path.join(dir, "uzis-nr-04-68-2024.csv.gz");
    const missing = path.join(dir, "uzis-nr-04-68-2023.csv.gz");
    await writeFile(live, "same bytes");
    await writeFile(copy, "same bytes");
    await writeFile(other, "different bytes");
    assert.deepEqual(await existingDistinctFiles([live, copy, missing, other]), [live, other]);
    assert.deepEqual(await existingDistinctFiles([copy, live]), [copy], "first file wins");
    assert.deepEqual(await existingDistinctFiles([missing]), []);
    // A real difference of one byte is kept: only identical content is dropped.
    await writeFile(copy, "same bytes.");
    assert.deepEqual(await existingDistinctFiles([live, copy]), [live, copy]);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("loadOptionalSource loads a present file and warns by name when the file is absent", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "raw-optional-"));
  try {
    const present = path.join(dir, "uzis-nr-18-01.csv.gz");
    const absent = path.join(dir, "uzis-nr-04-40.csv.gz");
    await writeFile(present, "x");
    const warnings: string[] = [];
    const warn = (message: string) => warnings.push(message);
    const load = async (file: string) => ({ rows: path.basename(file).length });
    assert.deepEqual(await loadOptionalSource(present, "NDR", load, { rows: 0 }, warn), {
      rows: "uzis-nr-18-01.csv.gz".length,
    });
    assert.equal(warnings.length, 0, "a present file stays quiet");
    assert.deepEqual(await loadOptionalSource(absent, "NR-04-40", load, { rows: 0 }, warn), {
      rows: 0,
    });
    assert.equal(warnings.length, 1);
    assert.match(warnings[0] ?? "", /uzis-nr-04-40\.csv\.gz/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
