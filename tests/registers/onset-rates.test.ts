// Unit tests for annual per-100,000 onset rates by age band and sex (#40):
// CZSO OBY02D mid-year denominator parsing, Byar Poisson 95% CI oracle,
// < 5 primary / complementary / sibling-sex / 10-year window secondary SDC,
// and codebook denominator documentation guard.
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { loadCsuMidYearPopulation } from "../../src/csu-population.ts";
import { buildOnsetRatesByAgeSex, type RawAnnualOnsetBucket } from "../../src/onset-rates.ts";
import { OnsetByAgeAccumulator } from "../../src/uzis-ndr-pediatric.ts";

test("loadCsuMidYearPopulation extracts national mid-year population by year, 5-year age band, and sex", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "csu-onset-pop-"));
  try {
    const csvPath = path.join(dir, "oby02d.csv");
    const lines = [
      '"Ukazatel","IndicatorType","Pohlaví","POHL2","Věkové skupiny (pětileté)","VEK5C","Všechna území","UZ01234596D","Rok","CasRB","Hodnota","MJ_TEXT","MJ_SYMBOL"',
      '"Střední stav","9379","Celkem","0","0","400000600001000","Česko","CZ","2024","2024","90000","osoba","os."',
      '"Střední stav","9379","Celkem","0","1-4","400001600005000","Česko","CZ","2024","2024","410000","osoba","os."',
      '"Střední stav","9379","Muži","1","0","400000600001000","Česko","CZ","2024","2024","46000","osoba","os."',
      '"Střední stav","9379","Muži","1","1-4","400001600005000","Česko","CZ","2024","2024","210000","osoba","os."',
      '"Střední stav","9379","Ženy","2","0","400000600001000","Česko","CZ","2024","2024","44000","osoba","os."',
      '"Střední stav","9379","Ženy","2","1-4","400001600005000","Česko","CZ","2024","2024","200000","osoba","os."',
      '"Střední stav","9379","Muži","1","0","400000600001000","Praha","CZ010","2024","2024","7000","osoba","os."',
    ];
    await writeFile(csvPath, `${lines.join("\n")}\n`, "utf8");

    const loaded = await loadCsuMidYearPopulation(csvPath, 2015);
    assert.equal(loaded.czByYearAgeSex.get("2024|0-4|all"), 500_000);
    assert.equal(loaded.czByYearAgeSex.get("2024|0-4|male"), 256_000);
    assert.equal(loaded.czByYearAgeSex.get("2024|0-4|female"), 244_000);
    assert.equal(loaded.byYearArea.get("2024|CZ")?.pop_0_19, 500_000);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("buildOnsetRatesByAgeSex computes exact textbook rates, Byar CIs, and fixed-point SDC across sex & 10-year window", () => {
  const pop = new Map<string, number>([
    ["2023|0-4|all", 500_000],
    ["2023|0-4|male", 256_000],
    ["2023|0-4|female", 244_000],
    ["2024|0-4|all", 500_000],
    ["2024|0-4|male", 256_000],
    ["2024|0-4|female", 244_000],
  ]);

  // 2023 has a complementary difference of 2 (100 - 98 = 2 in 1..4) for male -> triggers:
  // 1) primary/complementary suppression on 2023|0-4|male persistent_y0_y1
  // 2) sibling-sex pairing -> also hides 2023|0-4|female persistent_y0_y1
  // 3) 10-year window secondary suppression -> also hides 2024|0-4|male & 2024|0-4|female persistent_y0_y1
  const raw: RawAnnualOnsetBucket[] = [
    { year: 2023, age_band: "0-4", sex: "all", new_patients_y0: 200, persistent_y0_y1: 190 },
    { year: 2023, age_band: "0-4", sex: "male", new_patients_y0: 100, persistent_y0_y1: 98 },
    { year: 2023, age_band: "0-4", sex: "female", new_patients_y0: 100, persistent_y0_y1: 92 },
    { year: 2024, age_band: "0-4", sex: "all", new_patients_y0: 250, persistent_y0_y1: 240 },
    { year: 2024, age_band: "0-4", sex: "male", new_patients_y0: 128, persistent_y0_y1: 122 },
    { year: 2024, age_band: "0-4", sex: "female", new_patients_y0: 122, persistent_y0_y1: 118 },
  ];

  const rows = buildOnsetRatesByAgeSex(raw, pop);
  assert.equal(rows.length, 6);

  const all2024 = rows.find((r) => r.year === 2024 && r.sex === "all")!;
  // Textbook oracle: 250 / 500,000 * 100,000 = 50.00; 240 / 500,000 * 100,000 = 48.00
  assert.equal(all2024.csu_pop_midyear, 500_000);
  assert.equal(all2024.new_patients_y0, 250);
  assert.equal(all2024.rate_y0_per_100k, 50);
  assert.ok(all2024.rate_y0_ci_low! < 50 && all2024.rate_y0_ci_high! > 50);
  assert.equal(all2024.persistent_y0_y1, 240);
  assert.equal(all2024.rate_persistent_per_100k, 48);
  assert.equal(all2024.suppression_flag, "none");

  // Sibling sex + window secondary suppression must hide persistent_y0_y1 on both sexes in both years.
  for (const yr of [2023, 2024]) {
    for (const sex of ["male", "female"] as const) {
      const r = rows.find((x) => x.year === yr && x.sex === sex)!;
      assert.equal(r.persistent_y0_y1, null, `${yr}/${sex} persistent_y0_y1 must be hidden`);
      assert.equal(r.rate_persistent_per_100k, null, `${yr}/${sex} persistent rate must be null`);
      assert.equal(r.suppression_flag, "partial");
      assert.notEqual(r.new_patients_y0, null, `${yr}/${sex} y0 stays visible`);
    }
  }
});

test("OnsetByAgeAccumulator.rawAnnual sums cleanly to pooled raw() counts across the onset window", () => {
  const acc = new OnsetByAgeAccumulator();
  // Washout baseline years 2010..2014 + onset years 2015..2016 + follow-up 2017
  acc.add(1, 2010, { from: 10, to: 10 }, 1, true, { pump: false, cgm: false, fgm: false });
  acc.add(2, 2015, { from: 7, to: 7 }, 1, true, { pump: false, cgm: true, fgm: false });
  acc.add(2, 2016, { from: 8, to: 8 }, 1, true, { pump: false, cgm: true, fgm: false });
  acc.add(3, 2016, { from: 6, to: 6 }, 2, true, { pump: false, cgm: false, fgm: false });

  const years = [2010, 2011, 2012, 2013, 2014, 2015, 2016, 2017];
  const annual = acc.rawAnnual(years);
  const pooled = acc.raw(years)!;
  const sumY0 = annual
    .filter((r) => r.age_band === "5-9" && r.sex === "all")
    .reduce((s, r) => s + r.new_patients_y0, 0);
  const sumPers = annual
    .filter((r) => r.age_band === "5-9" && r.sex === "all")
    .reduce((s, r) => s + r.persistent_y0_y1, 0);

  assert.equal(sumY0, pooled.buckets.get("5-9|all")!.new_patients_y0);
  assert.equal(sumPers, pooled.buckets.get("5-9|all")!.persistent_y0_y1);
  assert.equal(sumY0, 2);
  assert.equal(sumPers, 1);
});

test("published codebook.csv describes the CZSO OBY02D denominator year and population for t1d-ndr-onset-rates-by-age-sex (#40)", async () => {
  const codebook = await readFile(path.join(process.cwd(), "data/processed/codebook.csv"), "utf8");
  const lines = codebook.split(/\r?\n/);
  const popRow = lines.find((l) => l.startsWith("t1d-ndr-onset-rates-by-age-sex,csu_pop_midyear,"));
  const rateRow = lines.find((l) =>
    l.startsWith("t1d-ndr-onset-rates-by-age-sex,rate_y0_per_100k,")
  );
  const persRow = lines.find((l) =>
    l.startsWith("t1d-ndr-onset-rates-by-age-sex,rate_persistent_per_100k,")
  );
  assert.ok(popRow, "codebook.csv missing csu_pop_midyear");
  assert.ok(popRow.includes("ČSÚ OBY02D") && popRow.includes("1. 7."));
  assert.match(popRow, /roku/);
  assert.ok(rateRow && rateRow.includes("csu_pop_midyear") && rateRow.includes("ČSÚ OBY02D"));
  assert.ok(persRow && persRow.includes("csu_pop_midyear") && persRow.includes("ČSÚ OBY02D"));
});
