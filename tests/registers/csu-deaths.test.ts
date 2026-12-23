// Unit tests for deaths by underlying cause: periods, bands, and the stops for a damaged ČSÚ file.
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { DeathsByCauseRowSchema } from "../../src/contracts.ts";
import {
  buildDeathsByCauseRows,
  deathAgeFrom,
  deathPeriods,
  loadDeathsByCause,
} from "../../src/csu-deaths.ts";
import type { DeathsByCauseRow } from "../../src/csu-deaths.ts";
import { AGE_CODES, deathsCsv } from "../pipeline/csu-deaths-fixture.ts";

const CAUSES = { E10: 1, E11: 2, E12: 0, E13: 0, E14: 1, E66: 9 };
const YEARS = [2020, 2021, 2022, 2023, 2024, 2025];

async function load(csv: string | null) {
  const dir = await mkdtemp(path.join(os.tmpdir(), "csu-deaths-"));
  try {
    if (csv !== null) await writeFile(path.join(dir, "csu-oby04pric05.csv"), csv);
    return await loadDeathsByCause(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

test("ČSÚ age codes give the first year of the band and an unknown code throws", () => {
  assert.equal(deathAgeFrom("VEKC"), null);
  assert.deepEqual(AGE_CODES.map(deathAgeFrom).slice(0, 5), [0, 1, 5, 10, 15]);
  assert.equal(deathAgeFrom("410095799999000"), 95);
  assert.throws(() => deathAgeFrom("66000009"), /neznámý kód věku/);
});

test("periods are whole five years ending with the newest one, and a missing year throws", () => {
  assert.deepEqual(deathPeriods(YEARS), [{ from: 2021, to: 2025 }]);
  assert.deepEqual(deathPeriods([2021, 2022]), []);
  assert.deepEqual(deathPeriods([]), []);
  assert.throws(() => deathPeriods([2020, 2021, 2023, 2024, 2025]), /chybí rok/);
});

test("bands and sexes add up, other diagnoses stay out", async () => {
  const { deathsByCause, deathsRowsScanned } = await load(deathsCsv(YEARS, CAUSES));
  assert.equal(deathsRowsScanned, YEARS.length * 6 * 3 * 15 * 22);
  assert.equal(deathsByCause.length, 6);
  const row = (age: string, sex: string) =>
    deathsByCause.find((r) => r.age_band === age && r.sex === sex)!;
  // 5 years × 14 regions × 2 sexes = 140 deaths per band of the ČSÚ file and unit of CAUSES.
  assert.deepEqual(row("all", "all"), {
    death_years: "2021-2025",
    age_band: "all",
    sex: "all",
    deaths_e10_e14: 140 * 21 * 4,
    deaths_e10: 140 * 21,
    deaths_e11_e14: 140 * 21 * 3,
    pct_e10: 25,
  });
  assert.equal(row("all", "male").deaths_e10, 70 * 21);
  // 0, 1-4 and seven bands from 5-9 to 35-39; four from 40 to 59; eight from 60-64 to 95+.
  assert.equal(row("0-39", "all").deaths_e10, 140 * 9);
  assert.equal(row("40-59", "all").deaths_e10, 140 * 4);
  assert.equal(row("60+", "all").deaths_e10, 140 * 8);
});

test("without the file there is no table", async () => {
  assert.deepEqual(await load(null), { deathsRowsScanned: 0, deathsByCause: [] });
});

test("a damaged file stops the build", async () => {
  const good = deathsCsv(YEARS, CAUSES);
  const change = (from: RegExp, to: string) => {
    const bad = good.replace(from, to);
    assert.notEqual(bad, good, String(from));
    return bad;
  };
  const total = (sex: string, age: string, area: string) =>
    new RegExp(`("2023","x","${sex}","x","${age}","x","${area}","x, y","E10",)"[\\d.]+"`);
  await assert.rejects(load(change(total("0", AGE_CODES[4]!, "CZ"), '$1"29.0"')), /věkové skupiny/);
  await assert.rejects(load(change(total("0", "VEKC", "CZ010"), '$1"1.0"')), /kraje/);
  await assert.rejects(load(change(total("1", "VEKC", "CZ010"), '$1"1.0"')), /kraje/);
  await assert.rejects(load(change(total("0", "VEKC", "CZ"), '$1"<5"')), /neplatný počet/);
  await assert.rejects(load(change(total("0", "VEKC", "CZ"), '$1""')), /neplatný počet/);
  await assert.rejects(load(change(/"2023","x","0"/, '"2023","x","7"')), /rok nebo pohlaví/);
  await assert.rejects(load(change(/"PRICSMRTE"/, '"PRICINA"')), /pricsmrte/i);
  const lines = good.trimEnd().split("\n");
  await assert.rejects(load([...lines, lines[1]].join("\n")), /dvakrát stejný řádek/);
  const noMen = lines.filter((l) => !l.includes('"2023","x","1"')).join("\n");
  await assert.rejects(load(noMen), /pohlaví nedávají součet/);
  const noE13 = lines.filter((l) => !l.includes('"E13"')).join("\n");
  await assert.rejects(load(noE13), /chybí součet/);
  await assert.rejects(load(deathsCsv([2024, 2025], CAUSES)), /nízký počet/);
});

test("a count of 1 to 4 stops the build", () => {
  const cells = [2021, 2022, 2023, 2024, 2025].flatMap((year) => [
    { year, sex: "all" as const, area: "CZ", cause: "E11", ageFrom: 20, deaths: 10 },
    { year, sex: "all" as const, area: "CZ", cause: "E11", ageFrom: null, deaths: 10 },
  ]);
  const small = { ...cells[0]!, cause: "E10", deaths: 3 };
  assert.throws(() => buildDeathsByCauseRows([...cells, small]), /malá buňka/);
});

test("the row contract refuses small counts, wrong sums and age bands split by sex", () => {
  const row = {
    death_years: "2021-2025",
    age_band: "0-39",
    sex: "all",
    deaths_e10_e14: 30,
    deaths_e10: 20,
    deaths_e11_e14: 10,
    pct_e10: 66.67,
  };
  const ok = (change: object) => DeathsByCauseRowSchema.safeParse({ ...row, ...change }).success;
  assert.ok(ok({}));
  assert.ok(!ok({ deaths_e10: 21 }));
  assert.ok(!ok({ deaths_e10: 27, deaths_e11_e14: 3 }));
  assert.ok(!ok({ sex: "male" }));
  assert.ok(!ok({ region_code: "CZ010" }));
});

test("the published table covers 25 years without a gap and hides nothing", async () => {
  const file = path.join(process.cwd(), "data/processed/t1d-deaths-underlying-cause.json");
  const { rows } = JSON.parse(await readFile(file, "utf8")) as { rows: DeathsByCauseRow[] };
  const periods = [...new Set(rows.map((r) => r.death_years))];
  assert.ok(periods.length >= 5);
  assert.equal(rows.length, periods.length * 6);
  const starts = periods.map((p) => Number(p.slice(0, 4)));
  for (const [i, start] of starts.entries()) assert.equal(start, starts[0]! + 5 * i);
  for (const r of rows) assert.ok(DeathsByCauseRowSchema.safeParse(r).success);
});
