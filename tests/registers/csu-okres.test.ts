import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { loadCsuMidYearPopulation } from "../../src/csu-population.ts";
import { CZ_DISTRICTS } from "../../src/districts.ts";
import { CZ_REGIONS } from "../../src/regions.ts";
import { OKRES_TO_LAU1, okresNameMatches, okresToRegion } from "../../src/csu-okres.ts";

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

test("loadCsuMidYearPopulation keeps 0 valid and throws on empty, non-finite, or negative hodnota", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "csu-num-"));
  const header = '"IndicatorType","POHL2","VEK5C","UZ01234596D","CASRB","HODNOTA"';
  try {
    const zeroPath = path.join(dir, "zero.csv");
    await writeFile(
      zeroPath,
      [
        header,
        '"9379","0","VEKC","CZ010","2025","0"',
        '"9379","0","400000600001000","CZ010","2025","0"',
        // Unmapped age code with empty value must be ignored before numeric parsing.
        '"9379","0","UNKNOWN_AGE","CZ010","2025",""',
        // Empty year row must be ignored cleanly.
        '"9379","0","VEKC","CZ010","","100"',
      ].join("\n") + "\n",
      "utf8"
    );
    const parsed = await loadCsuMidYearPopulation(zeroPath, 2010);
    const praha = parsed.byYearArea.get("2025|CZ010");
    assert.ok(praha);
    assert.equal(praha.pop_total, 0);
    assert.equal(praha.byEspBand[0], 0);

    for (const [label, badVal, pattern] of [
      ["empty", "", /prázdná číselná hodnota/],
      ["whitespace", "   ", /prázdná číselná hodnota/],
      ["NaN", "NaN", /neplatné číslo/],
      ["Infinity", "Infinity", /neplatné číslo/],
      ["text", "abc", /neplatné číslo/],
      ["negative", "-5", /záporná hodnota populace/],
    ] as const) {
      const badPath = path.join(dir, `bad-${label}.csv`);
      await writeFile(badPath, `${header}\n"9379","0","VEKC","CZ010","2025","${badVal}"\n`, "utf8");
      await assert.rejects(() => loadCsuMidYearPopulation(badPath, 2010), pattern, label);
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
