// Build guards (#233): malformed cells, unfinished suppression, duplicate keys and bad numbers
// must stop the build instead of publishing wrong numbers.
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { gzipSync } from "node:zlib";
import { csvEscape } from "../../src/csv.ts";
import { runToFixedPoint } from "../../src/fixed-point.ts";
import { parseFixedPoint, parseStrictDecimal } from "../../src/money.ts";
import { intAt } from "../../src/regions.ts";
import { DATASET_SCHEMAS } from "../../src/schemas.ts";
import { writeLocalSqlite } from "../../src/sqlite-store.ts";
import { aggregateUzisDevicesByInsurer } from "../../src/uzis-insurers.ts";
import { aggregateUzisProcedures } from "../../src/uzis-procedures.ts";
import { aggregateUzisSpecialtyProcedures } from "../../src/uzis-specialty-procedures.ts";

async function gzFixture(lines: string[], fn: (file: string) => Promise<void>): Promise<void> {
  const dir = await mkdtemp(path.join(os.tmpdir(), "t1d-guards-"));
  try {
    const file = path.join(dir, "f.csv.gz");
    await writeFile(file, gzipSync(lines.join("\n")));
    await fn(file);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

test("intAt: missing column and empty cell are 0, a whole number reads, junk throws", () => {
  assert.equal(intAt(["7"], undefined), 0);
  assert.equal(intAt([" "], 0), 0);
  assert.equal(intAt([" 42 "], 0), 42);
  assert.equal(intAt(["-3"], 0), -3);
  for (const junk of ["12abc", "1,5", "1.0", "NA"]) {
    assert.throws(() => intAt([junk], 0), /není celé číslo/, `junk input ${junk}`);
  }
});

test("parseFixedPoint: empty is 0, anything not a decimal throws", () => {
  assert.equal(parseFixedPoint("", 2), 0);
  assert.equal(parseFixedPoint("  ", 2), 0);
  assert.equal(parseFixedPoint(undefined, 2), 0);
  assert.equal(parseFixedPoint("12,5", 2), 1250);
  assert.throws(() => parseFixedPoint("12abc", 2), /12abc/);
  for (const bad of ["-", "+", "."]) assert.throws(() => parseFixedPoint(bad, 2), /není desetinné/);
});

test("parseStrictDecimal: empty 0, decimal comma ok, junk throws", () => {
  assert.equal(parseStrictDecimal("", "x"), 0);
  assert.equal(parseStrictDecimal(undefined, "x"), 0);
  assert.equal(parseStrictDecimal("12,5", "x"), 12.5);
  assert.equal(parseStrictDecimal("-3", "x"), -3);
  for (const bad of ["12abc", "-", "1.2.3", "NaN"]) {
    assert.throws(() => parseStrictDecimal(bad, "sloupec"), /sloupec/);
  }
});

test("insurers aggregator rejects an unparsable cell and sums exact hellers", async () => {
  const head = '"rok","mesic","kod","typ","pojistovna","mnozstvi","uhrada_ZP"';
  await gzFixture([head, '2025,1,"0000149","05",111,5.000,12abc'], async (f) => {
    await assert.rejects(() => aggregateUzisDevicesByInsurer(f, new Map(), new Map()), /12abc/);
  });
  await gzFixture(
    [head, '2025,1,"0000149","05",111,1.500,0.10', '2025,2,"0000149","05",111,1.000,0.20'],
    async (f) => {
      const res = await aggregateUzisDevicesByInsurer(f, new Map(), new Map());
      assert.equal(res.rows[0]!.reimbursement_czk, 0.3);
      assert.equal(res.rows[0]!.packages, 2.5);
    }
  );
});

test("procedures aggregator rejects an unparsable kc cell", async () => {
  const head = '"rok","diagnoza","kod","body","mnozstvi","kc","pocet_pacientu","pocet_kontaktu"';
  await gzFixture([head, '2025,"E10","09115",10,1,12abc,50,60'], async (f) => {
    await assert.rejects(() => aggregateUzisProcedures(f), /12abc/);
  });
});

const SPEC_HEAD =
  '"rok","diagnoza","odbornost","kod","body","kc","mnozstvi","pocet_pacientu","pocet_kontaktu"';

test("specialty aggregator rejects an unparsable cell and accepts a decimal comma", async () => {
  await gzFixture([SPEC_HEAD, '2025,"E10","103","09115",1,0,1,x7,20'], async (f) => {
    await assert.rejects(() => aggregateUzisSpecialtyProcedures(f), /x7/);
  });
  await gzFixture([SPEC_HEAD, '2025,"E10","103","09115","10,5",0,1,50,60'], async (f) => {
    const res = await aggregateUzisSpecialtyProcedures(f);
    assert.equal(res.rows[0]!.total_points, 11);
  });
});

test("specialty tie-break picks the lowest code; all-zero patients keep a code", async () => {
  await gzFixture(
    [SPEC_HEAD, '2025,"E10","103","09999",1,0,1,50,60', '2025,"E10","103","09115",1,0,1,50,60'],
    async (f) => {
      const res = await aggregateUzisSpecialtyProcedures(f);
      assert.equal(res.rows[0]!.top_procedure_code, "09115");
    }
  );
  await gzFixture([SPEC_HEAD, '2025,"E10","103","09999",1,0,1,0,0'], async (f) => {
    const res = await aggregateUzisSpecialtyProcedures(f);
    assert.equal(res.rows[0]!.top_procedure_code, "09999");
  });
});

test("specialty guard throws on a small cell that has no suppression path", async () => {
  await gzFixture([SPEC_HEAD, '2025,"E10","103","09115",1,0,1,3,50'], async (f) => {
    await assert.rejects(
      () => aggregateUzisSpecialtyProcedures(f),
      /max_unique_patients_single_code = 3/
    );
  });
});

test("runToFixedPoint stops when the pass cap is hit, and accepts a settled run", () => {
  let n = 0;
  runToFixedPoint("t", 5, () => ++n < 3);
  assert.equal(n, 3);
  assert.throws(() => runToFixedPoint("t", 5, () => true), /nezkonvergovalo do 5/);
});

test("sqlite store throws on a duplicate primary key", async () => {
  const spec = DATASET_SCHEMAS[0]!;
  const row = Object.fromEntries(
    spec.fields.map((f) => [f.name, f.type === "string" ? "a" : f.type === "boolean" ? true : 1])
  );
  const dir = await mkdtemp(path.join(os.tmpdir(), "t1d-sqlite-"));
  try {
    const file = path.join(dir, "x.sqlite");
    await assert.rejects(
      () => writeLocalSqlite(file, { [spec.name]: [row, row] }),
      /UNIQUE|constraint/i
    );
    await writeLocalSqlite(file, { [spec.name]: [row] });
    new DatabaseSync(file).close();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("csvEscape rejects NaN/Infinity and writes a lone sign as plain text", () => {
  assert.throws(() => csvEscape(Number.NaN), /NaN/);
  assert.throws(() => csvEscape(Number.POSITIVE_INFINITY), /Infinity/);
  assert.throws(() => csvEscape(Number.NEGATIVE_INFINITY), /-Infinity/);
  assert.equal(csvEscape("-"), "-");
  assert.equal(csvEscape("+"), "+");
  assert.equal(csvEscape(" - "), " - ");
  assert.equal(csvEscape("-HYPERLINK(1)"), "'-HYPERLINK(1)");
  assert.equal(csvEscape("=1+1"), "'=1+1");
});
