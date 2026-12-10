import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import {
  aggregateEreceptFile,
  emptyAggregate,
  parseThousandths,
  roundPackages,
} from "../../src/sukl-erecept.ts";
import { zipOne } from "../standards/zip-fixture.ts";
import { buildAtcIndex, normalizeSuklCode, type DlpRow } from "../../src/sukl-dlp.ts";

const HEADER = "OKRES_KOD,OKRES_NAZEV,ROK,MESIC,KOD_SUKL,NAZEV,BALENI,FORMA,SILA,MNOZSTVI";
const line = (okres: string, name: string, month: number, code: string, qty: string) =>
  `"${okres}","${name}","2026","${month}","${code}","LEK","1","INJ","100","${qty}"`;

async function zipCsv(lines: string[]): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), "erecept-"));
  const file = path.join(dir, "e.zip");
  const csv = "﻿" + [HEADER, ...lines].join("\n") + "\n";
  await writeFile(file, zipOne("erecept_vydej_2026.csv", Buffer.from(csv)));
  return file;
}

const dlp = (code: string, name: string, atc: string, obal = "", cesta = ""): DlpRow => ({
  code: normalizeSuklCode(code),
  name,
  forma: "",
  obal,
  cesta,
  atc,
});
const INDEX = buildAtcIndex([
  dlp("1", "INS", "A10AB01", "PEP"),
  dlp("2", "GLU", "H04AA01"),
  dlp("3", "ASA", "N02BA01"),
]);

test("thousandths are parsed exactly and rounded half-up on publication", () => {
  assert.equal(parseThousandths("659.8"), 659800);
  assert.equal(parseThousandths("-2"), -2000);
  assert.equal(parseThousandths("0,3"), 300);
  assert.throws(() => parseThousandths("abc"), /neplatné/);
  assert.equal(roundPackages(300), 0);
  assert.equal(roundPackages(4600), 5);
  assert.equal(roundPackages(5000), 5);
  assert.equal(roundPackages(659800), 660);
  assert.equal(roundPackages(2500), 3);
});

test("aggregate sums per kraj and nationally, ignoring other drugs", async () => {
  const file = await zipCsv([
    line("3100", "Praha 1", 1, "0000001", "0.3"),
    line("3100", "Praha 8", 1, "0000001", "0.4"),
    line("3201", "Benešov", 1, "0000001", "2"),
    line("3201", "Benešov", 2, "0000002", "1.5"),
    line("3201", "Benešov", 1, "0000003", "99"),
    line("3201", "Benešov", 1, "0000001", "-1"),
  ]);
  const agg = emptyAggregate();
  await aggregateEreceptFile(file, INDEX, agg);
  assert.equal(agg.rowsScanned, 6);
  assert.equal(agg.relevantRows, 5);
  assert.equal(agg.negativeRows, 1);
  assert.equal(agg.insulin.get("2026|1|fast_acting|pen|CZ"), 1700);
  assert.equal(agg.insulin.get("2026|1|fast_acting|pen|CZ010"), 700);
  assert.equal(agg.insulin.get("2026|1|fast_acting|pen|CZ020"), 1000);
  assert.equal(agg.glucagon.get("2026|injection|CZ"), 1500);
  assert.deepEqual([...agg.monthsByYear.get(2026)!].sort(), [1, 2]);
});

test("empty district goes to the national row only", async () => {
  const file = await zipCsv([line("", "", 1, "0000001", "3")]);
  const agg = emptyAggregate();
  await aggregateEreceptFile(file, INDEX, agg);
  assert.equal(agg.emptyDistrictRows, 1);
  assert.equal(agg.insulin.get("2026|1|fast_acting|pen|CZ"), 3000);
  assert.equal(agg.insulin.size, 1);
});

test("unknown okres, wrong district name and bad month throw", async () => {
  await assert.rejects(
    aggregateEreceptFile(
      await zipCsv([line("9999", "X", 1, "0000001", "1")]),
      INDEX,
      emptyAggregate()
    ),
    /okres/i
  );
  await assert.rejects(
    aggregateEreceptFile(
      await zipCsv([line("3201", "Jinde", 1, "0000001", "1")]),
      INDEX,
      emptyAggregate()
    ),
    /název/
  );
  await assert.rejects(
    aggregateEreceptFile(
      await zipCsv([line("3201", "Benešov", 13, "0000001", "1")]),
      INDEX,
      emptyAggregate()
    ),
    /ROK\/MESIC/
  );
});

test("unknown product codes are reported as unmatched", async () => {
  const file = await zipCsv([line("3201", "Benešov", 1, "0000777", "1")]);
  const agg = emptyAggregate();
  await aggregateEreceptFile(file, INDEX, agg);
  assert.equal(agg.unmatched.get("0000777"), "LEK");
  assert.equal(agg.insulin.size, 0);
});
