// NR-04-28 insulins by insurer: exact sums, ATC filter, and the stops for incomplete or new data.
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { gzipSync } from "node:zlib";
import { InsulinInsurerRowSchema } from "../../src/contracts.ts";
import {
  aggregateUzisInsulinsByInsurer,
  loadInsulinsByInsurer,
} from "../../src/uzis-insulin-insurers.ts";
import { INSURERS, insulinInsurersCsv } from "../pipeline/insulin-insurers-fixture.ts";

async function withFile<T>(csv: string, run: (file: string, dir: string) => Promise<T>) {
  const dir = await mkdtemp(path.join(os.tmpdir(), "t1d-nr28-"));
  try {
    const file = path.join(dir, "uzis-nr-04-28.csv.gz");
    await writeFile(file, gzipSync(csv));
    return await run(file, dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

const aggregate = (csv: string) => withFile(csv, (file) => aggregateUzisInsulinsByInsurer(file));

test("sums packages and CZK exactly by insurer and insulin group", async () => {
  const csv = [
    insulinInsurersCsv([2025]),
    // Fractions that binary floats would not add up exactly.
    '2025,3,"0000002","A10AB04",111,0.105,,,0.10',
    '2025,3,"0000002","A10AB04",111,0.200,,,0.20',
    // Other diabetes medicines are not insulin.
    '2025,3,"0000003","A10BJ06",111,500.000,,,999999.00',
  ].join("\n");
  const { rows, rowsScanned, rowsMatched } = await aggregate(csv);
  assert.equal(rowsScanned - rowsMatched, 1);
  assert.equal(rows.length, 7 * 6);
  for (const row of rows) InsulinInsurerRowSchema.parse(row);

  const fast = rows.filter((r) => r.insulin_group === "fast_bolus");
  const vzp = fast.find((r) => r.insurer_code === "111")!;
  assert.equal(vzp.packages, 120.31);
  assert.equal(vzp.reimbursement_czk, 12012.3);
  assert.equal(vzp.insurer_name, "VZP ČR");
  assert.equal(vzp.provisional, false);
  const shares = fast.reduce((sum, r) => sum + r.insurer_share_of_group_czk_pct, 0);
  assert.ok(Math.abs(shares - 100) < 0.05, `shares add up to ${shares}`);
  assert.ok(rows.some((r) => r.insulin_group === "basal_glp1_combo"));
  assert.ok(rows.some((r) => r.insulin_group === "glucagon"));
});

test("a year without all 12 months is provisional", async () => {
  const { rows, maxMonthByYear } = await aggregate(insulinInsurersCsv([2026], 5));
  assert.deepEqual(maxMonthByYear, { 2026: 5 });
  assert.ok(rows.every((r) => r.provisional && r.max_month === 5));
});

test("a month without one insurer stops the build", async () => {
  const csv = insulinInsurersCsv([2025])
    .split("\n")
    .filter((line) => !(line.startsWith("2025,7,") && line.includes(`,${INSURERS[4]},`)))
    .join("\n");
  await assert.rejects(aggregate(csv), /chybí pojišťovna 209 v měsíci 7\/2025/);
});

test("an unknown insurer, a bad month and a broken number stop the build", async () => {
  const base = insulinInsurersCsv([2025]);
  const add = (line: string) => aggregate(`${base}\n${line}`);
  await assert.rejects(add('2025,3,"1","A10AB04",999,1.000,,,1.00'), /neznámá pojišťovna/);
  await assert.rejects(add('2025,13,"1","A10AB04",111,1.000,,,1.00'), /neplatný rok nebo měsíc/);
  await assert.rejects(add('2025,3,"1","A10AB04",111,1e3,,,1.00'), /není desetinné číslo/);
});

test("loading checks every row and rejects an ATC group without a name", async () => {
  await withFile(insulinInsurersCsv([2025]), async (_file, dir) => {
    assert.equal((await loadInsulinsByInsurer(dir)).rows.length, 42);
  });
  const unknownGroup = `${insulinInsurersCsv([2025])}\n2025,3,"1","A10AX01",111,1.000,,,1.00`;
  await withFile(unknownGroup, async (_file, dir) => {
    await assert.rejects(loadInsulinsByInsurer(dir));
  });
});
