import assert from "node:assert/strict";
import { test } from "node:test";
import { requiredNumber } from "../../src/csv.ts";
import { pathExists } from "../../src/path-exists.ts";
import { playwrightCandidates } from "../../src/playwright-loader.ts";
import { meanOrNull, round1 } from "../../src/stats.ts";
import { formatCzk } from "../../src/text-format.ts";
import { grownU16, grownU8 } from "../../src/typed-array-grow.ts";

test("grownU8 and grownU16 keep old values and fit the new index in whole steps", () => {
  const u8 = grownU8(Uint8Array.from([7, 8]), 9, 4);
  assert.equal(u8.length, 12, "index 9 needs three steps of 4");
  assert.deepEqual([...u8.subarray(0, 3)], [7, 8, 0]);

  const u16 = grownU16(Uint16Array.from([2026]), 4, 4);
  assert.equal(u16.length, 8);
  assert.equal(u16[0], 2026);
  assert.equal(grownU16(new Uint16Array(0), 3, 4).length, 4, "index on a step edge fits one step");
});

test("round1 and meanOrNull give one decimal and null without cases", () => {
  assert.equal(round1(4.25), 4.3);
  assert.equal(meanOrNull(25, 4), 6.3);
  assert.equal(meanOrNull(10, 0), null);
  assert.equal(meanOrNull(null, 3), null);
  assert.equal(meanOrNull(3, null), null);
});

test("pathExists tells a present file from a missing one", async () => {
  assert.equal(await pathExists("package.json"), true);
  assert.equal(await pathExists("no-such-file.json"), false);
});

test("playwrightCandidates tries PLAYWRIGHT_MODULE first, then the package, then node_modules", () => {
  assert.deepEqual(playwrightCandidates("/repo", "vendor/pw"), [
    "/repo/vendor/pw",
    "playwright",
    "/repo/node_modules/playwright",
  ]);
  assert.deepEqual(playwrightCandidates("/repo", undefined), [
    "playwright",
    "/repo/node_modules/playwright",
  ]);
});

test("requiredNumber names the source and column of a bad cell", () => {
  assert.equal(requiredNumber(" 12.5 ", "hodnota", "ČSÚ OBY02D"), 12.5);
  assert.throws(
    () => requiredNumber("", "hodnota", "ČSÚ OBY02D"),
    /ČSÚ OBY02D: prázdná .*"hodnota"/
  );
  assert.throws(
    () => requiredNumber("1,5", "pocet", "ÚZIS NR-04-68"),
    /ÚZIS NR-04-68: neplatné číslo "1,5"/
  );
});

test("formatCzk prints Czech prices and a dash for an unknown price", () => {
  assert.equal(formatCzk(null), "-");
  assert.match(formatCzk(1234.567), /^1\s234,57 Kč$/);
});
