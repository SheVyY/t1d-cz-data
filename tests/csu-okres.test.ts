import assert from "node:assert/strict";
import test from "node:test";
import { CZ_DISTRICTS } from "../src/districts.ts";
import { CZ_REGIONS } from "../src/regions.ts";
import { OKRES_TO_LAU1, okresNameMatches, okresToRegion } from "../src/csu-okres.ts";

test("77 okres codes map to 77 distinct, existing LAU1 districts", () => {
  const laus = Object.values(OKRES_TO_LAU1);
  assert.equal(laus.length, 77);
  assert.equal(new Set(laus).size, 77);
  for (const lau of laus) assert.ok(CZ_DISTRICTS[lau], `${lau} chybí v CZ_DISTRICTS`);
});

test("every mapped kraj is one of the 14 real kraje", () => {
  const kraje = new Set(Object.keys(CZ_REGIONS));
  for (const code of Object.keys(OKRES_TO_LAU1)) assert.ok(kraje.has(okresToRegion(code)!), code);
});

test("Praha is 3100, the code prefix is not the kraj, empty is null, unknown throws", () => {
  assert.equal(okresToRegion("3100"), "CZ010");
  assert.equal(okresToRegion("3209"), "CZ020");
  assert.equal(okresToRegion("3304"), "CZ063");
  assert.equal(okresToRegion("3402"), "CZ041");
  assert.equal(okresToRegion(" "), null);
  assert.throws(() => okresToRegion("9999"), /Neznámý kód okresu/);
});

test("okres names are checked against the district list, Praha loosely", () => {
  assert.ok(okresNameMatches("3100", "Praha 8"));
  assert.ok(okresNameMatches("3100", "Hlavní město Praha"));
  assert.ok(!okresNameMatches("3100", "Brno-město"));
  assert.ok(okresNameMatches("3304", "Pelhřimov"));
  assert.ok(!okresNameMatches("3304", "Písek"));
});
