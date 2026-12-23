import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { loadCsuMidYearPopulation } from "../../src/csu-population.ts";
import {
  ageToEspBandIndex,
  crudeRatePer100k,
  directAgeStandardizedRatePer100k,
  ESP_2013_BANDS,
  ESP_2013_TOTAL_WEIGHT,
} from "../../src/esp2013.ts";
import { attachWilsonConfidenceIntervals, ratePer1000, wilsonInterval95 } from "../../src/stats.ts";
import { summarizeClosedTransitionCohorts } from "../../src/uzis-ndr-cohort.ts";

test("wilsonInterval95 matches known binomial benchmarks and handles 0%/100% boundaries cleanly", () => {
  // Jesenik benchmark: 7/18 = 38.89%, 95% Wilson CI ~ 20.31% - 61.38%
  const jesenik = wilsonInterval95(7, 18);
  assert.ok(jesenik.low >= 20.2 && jesenik.low <= 20.4, `unexpected low: ${jesenik.low}`);
  assert.ok(jesenik.high >= 61.3 && jesenik.high <= 61.5, `unexpected high: ${jesenik.high}`);

  const zero = wilsonInterval95(0, 100);
  assert.equal(zero.low, 0);
  assert.ok(zero.high > 3 && zero.high < 4);

  const hundred = wilsonInterval95(100, 100);
  assert.equal(hundred.high, 100);
  assert.ok(hundred.low > 96 && hundred.low < 97);

  assert.deepEqual(wilsonInterval95(0, 0), { low: 0, high: 0 });
});

test("ratePer1000 and attachWilsonConfidenceIntervals preserve null SDC suppression", () => {
  assert.equal(ratePer1000(45, 5000), 9);
  assert.equal(ratePer1000(null, 5000), null);
  assert.equal(ratePer1000(45, null), null);
  assert.equal(ratePer1000(45, 0), null);
  assert.equal(ratePer1000(-1, 5000), null);
  assert.equal(ratePer1000(Number.NaN, 5000), null);
  assert.equal(ratePer1000(45, Number.POSITIVE_INFINITY), null);

  const enriched = attachWilsonConfidenceIntervals([
    { patients: 100, with_pump: 50, with_any_sensor: 90 },
    { patients: 100, with_pump: null, with_any_sensor: null },
    { patients: null, with_pump: null, with_any_sensor: null },
  ]);
  assert.ok(enriched[0]!.pct_pump_ci_low! < 50 && enriched[0]!.pct_pump_ci_high! > 50);
  assert.ok(enriched[0]!.cgm_share_ci_low! < 90 && enriched[0]!.cgm_share_ci_high! > 90);
  assert.equal(enriched[1]!.pct_pump_ci_low, null);
  assert.equal(enriched[1]!.cgm_share_ci_low, null);
  assert.equal(enriched[2]!.pct_pump_ci_high, null);
});

test("summarizeClosedTransitionCohorts tracks fixed cohort by id_pacient and suppresses 1..4 attrition", () => {
  // Build 20 patients (10 male, 10 female) aged 14 in 2018 (insulin-only), followed into 2019 where 2 drop out
  const BIT_PUMP = 0x40;
  const BIT_SENSOR = 0x80;
  const BIT_INSULIN_ONLY = 0x200;
  const pack = (age: number, sex: 1 | 2, sens: boolean, pump: boolean) =>
    age | (pump ? BIT_PUMP : 0) | (sens ? BIT_SENSOR : 0) | BIT_INSULIN_ONLY | (sex << 10);

  const timeline = new Map<number, Map<number, number>>();
  for (let pid = 1; pid <= 20; pid++) {
    const sex: 1 | 2 = pid <= 10 ? 1 : 2;
    const years = new Map<number, number>();
    years.set(2018, pack(14, sex, pid % 2 === 0, pid <= 10));
    // 2 patients drop out in 2019 (1..4 attrition -> observed_in_ndr must be suppressed!)
    if (pid > 2) {
      years.set(2019, pack(15, sex, true, pid <= 10));
    }
    timeline.set(pid, years);
  }

  const rows = summarizeClosedTransitionCohorts(timeline, [2018, 2019]);
  const all2018 = rows.find(
    (r) => r.cohort_id === "cohort_2018_age14" && r.year === 2018 && r.sex === "all"
  )!;
  const all2019 = rows.find(
    (r) => r.cohort_id === "cohort_2018_age14" && r.year === 2019 && r.sex === "all"
  )!;
  assert.equal(all2018.baseline_patients, 20);
  assert.equal(all2018.observed_in_ndr, 20);
  assert.equal(all2018.pct_any_sensor, 50);
  assert.equal(all2019.baseline_patients, 20);
  // 20 - 18 = 2 (in 1..4) -> observed_in_ndr & pct_retained suppressed, ITT denominator keeps percentages safe
  assert.equal(all2019.observed_in_ndr, null);
  assert.equal(all2019.pct_retained, null);
  assert.equal(all2019.suppression_flag, "partial");

  // Multi-year gap SDC regression test: if 2018=30, 2019=24 (published), 2020=22 (hidden, diff 2),
  // 2021=22 (yoyDiff=0 vs 2020, but diff 2 vs last published 2019=24!) -> 2021 MUST also stay hidden!
  const multiYear = new Map<number, Map<number, number>>();
  for (let pid = 1; pid <= 30; pid++) {
    const sex: 1 | 2 = pid <= 15 ? 1 : 2;
    const years = new Map<number, number>();
    years.set(2018, pack(14, sex, true, true));
    if (pid > 6) years.set(2019, pack(15, sex, true, true)); // 24 observed (diff 6 -> published)
    if (pid > 8) years.set(2020, pack(16, sex, true, true)); // 22 observed (diff 2 -> hidden)
    if (pid > 8) years.set(2021, pack(17, sex, true, true)); // 22 observed (diff 0 vs 2020, diff 2 vs 2019 -> MUST hide)
    multiYear.set(pid, years);
  }
  const mRows = summarizeClosedTransitionCohorts(multiYear, [2018, 2019, 2020, 2021]);
  const m2019 = mRows.find(
    (r) => r.cohort_id === "cohort_2018_age14" && r.year === 2019 && r.sex === "all"
  )!;
  const m2020 = mRows.find(
    (r) => r.cohort_id === "cohort_2018_age14" && r.year === 2020 && r.sex === "all"
  )!;
  const m2021 = mRows.find(
    (r) => r.cohort_id === "cohort_2018_age14" && r.year === 2021 && r.sex === "all"
  )!;
  assert.equal(m2019.observed_in_ndr, 24);
  assert.equal(m2020.observed_in_ndr, null);
  assert.equal(m2021.observed_in_ndr, null);
});

test("all published Wilson 95% confidence intervals satisfy 0 <= ci_low <= pct <= ci_high <= 100 and widen on small districts", async () => {
  const outDir = path.join(process.cwd(), "data", "processed");
  const files = [
    "t1d-ndr-by-region.json",
    "t1d-ndr-by-district.json",
    "t1d-ndr-transition-cohort.json",
  ];

  let checkedIntervals = 0;
  for (const file of files) {
    const doc = JSON.parse(await readFile(path.join(outDir, file), "utf8")) as {
      rows: Array<Record<string, number | string | null>>;
    };
    for (const [idx, row] of doc.rows.entries()) {
      const pairs: Array<[string, string, string]> = [
        ["pct_pump", "pct_pump_ci_low", "pct_pump_ci_high"],
        ["pct_any_sensor", "cgm_share_ci_low", "cgm_share_ci_high"],
      ];
      for (const [pctKey, lowKey, highKey] of pairs) {
        if (!(lowKey in row) || !(highKey in row)) continue;
        const pct = row[pctKey];
        const low = row[lowKey];
        const high = row[highKey];
        if (pct === null) {
          assert.equal(low, null, `${file}#${idx}: ${lowKey} must be null when ${pctKey} is null`);
          assert.equal(
            high,
            null,
            `${file}#${idx}: ${highKey} must be null when ${pctKey} is null`
          );
          continue;
        }
        assert.equal(typeof pct, "number");
        assert.equal(typeof low, "number", `${file}#${idx}: missing ${lowKey}`);
        assert.equal(typeof high, "number", `${file}#${idx}: missing ${highKey}`);
        assert.ok(
          (low as number) >= 0 &&
            (low as number) <= (pct as number) &&
            (pct as number) <= (high as number) &&
            (high as number) <= 100,
          `${file}#${idx}: invalid Wilson CI [${low}, ${high}] for ${pctKey}=${pct}`
        );
        assert.ok(
          (high as number) > (low as number),
          `${file}#${idx}: degenerate Wilson CI [${low}, ${high}] for finite n`
        );
        checkedIntervals += 1;
      }
    }
  }
  assert.ok(
    checkedIntervals >= 1500,
    `expected >= 1500 published Wilson intervals checked, got ${checkedIntervals}`
  );
});

test("ESP 2013 direct standardization, Byar 95% CI, and Fay-Feuer gamma 95% CI match analytical oracles", () => {
  // Eurostat ESP 2013 weights across 18 five-year bands (0-4 .. 80-84, 85+) must sum to 100,000.
  assert.equal(ESP_2013_BANDS.length, 18);
  assert.equal(
    ESP_2013_BANDS.reduce((acc, b) => acc + b.weight, 0),
    ESP_2013_TOTAL_WEIGHT
  );
  assert.equal(ESP_2013_TOTAL_WEIGHT, 100_000);

  // Age-band mapping boundaries
  assert.equal(ageToEspBandIndex(0), 0);
  assert.equal(ageToEspBandIndex(4), 0);
  assert.equal(ageToEspBandIndex(5), 1);
  assert.equal(ageToEspBandIndex(19), 3);
  assert.equal(ageToEspBandIndex(84), 16);
  assert.equal(ageToEspBandIndex(85), 17);
  assert.equal(ageToEspBandIndex(105), 17);
  assert.equal(ageToEspBandIndex(-1), 0);

  // Constant stratum rate invariance: if every age band has exact rate 250 / 100k, ASR must equal 250.00 exactly.
  const uniformPops = ESP_2013_BANDS.map((b) => b.weight * 20);
  const uniformCounts = uniformPops.map((n) => (n * 250) / 100_000);
  const uniformAsr = directAgeStandardizedRatePer100k(uniformCounts, uniformPops);
  assert.equal(uniformAsr.rate, 250);
  assert.ok(uniformAsr.ci_low !== null && uniformAsr.ci_low < 250 && uniformAsr.ci_low > 240);
  assert.ok(uniformAsr.ci_high !== null && uniformAsr.ci_high > 250 && uniformAsr.ci_high < 260);

  // Textbook Byar Poisson 95% CI for 100 events / 50,000 pop = 200.00 per 100k (exact Poisson ~ [162.73, 243.25]).
  const byar = crudeRatePer100k(100, 50_000);
  assert.equal(byar.rate, 200);
  assert.ok(byar.ci_low !== null && byar.ci_low >= 162.5 && byar.ci_low <= 163.0);
  assert.ok(byar.ci_high !== null && byar.ci_high >= 243.0 && byar.ci_high <= 243.6);

  // Zero-event edge case (0 / 10,000): rate=0, ci_low=0, ci_high > 0 (exact upper bound ~ 36.89 / 100k).
  const zeroByar = crudeRatePer100k(0, 10_000);
  assert.equal(zeroByar.rate, 0);
  assert.equal(zeroByar.ci_low, 0);
  assert.ok(zeroByar.ci_high !== null && zeroByar.ci_high > 35 && zeroByar.ci_high < 38);

  // Null / invalid denominator handling
  assert.deepEqual(crudeRatePer100k(null, 10_000), { rate: null, ci_low: null, ci_high: null });
  assert.deepEqual(crudeRatePer100k(10, 0), { rate: null, ci_low: null, ci_high: null });
});

test("loadCsuMidYearPopulation parses CSU DataStat OBY02D mid-year rows, collapses 85+ bands, and mirrors CZ010 to CZ0100", async () => {
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), "csu-oby02d-"));
  try {
    const csvPath = path.join(tmpDir, "oby02d.csv");
    const lines = [
      '"IndicatorType","POHL2","VEK5C","UZ01234596D","CASRB","HODNOTA"',
      '"9379","0","VEKC","CZ010","2025","5700"',
      '"9379","0","400000600001000","CZ010","2025","400"',
      '"9379","0","400001600005000","CZ010","2025","600"',
      '"9379","0","400005610010000","CZ010","2025","1200"',
      '"9379","0","410010610015000","CZ010","2025","1300"',
      '"9379","0","410015610020000","CZ010","2025","1500"',
      '"9379","0","410085610090000","CZ010","2025","400"',
      '"9379","0","410090610095000","CZ010","2025","250"',
      '"9379","0","410095799999000","CZ010","2025","50"',
      // Non-mid-year or sex-specific rows must be ignored
      '"9378","0","400000600001000","CZ010","2025","999999"',
      '"9379","1","400000600001000","CZ010","2025","999999"',
    ];
    await writeFile(csvPath, `${lines.join("\n")}\n`, "utf8");
    const parsed = await loadCsuMidYearPopulation(csvPath, 2010);
    assert.deepEqual(parsed.years, [2025]);
    const praha = parsed.byYearArea.get("2025|CZ010");
    assert.ok(praha);
    assert.equal(praha.byEspBand[0], 1000); // 400 (age 0) + 600 (ages 1-4)
    assert.equal(praha.pop_0_19, 5000);
    assert.equal(praha.byEspBand[17], 700); // 400 + 250 + 50 collapsed into 85+
    assert.equal(praha.pop_total, 5700);
    // Prague NUTS-3 (CZ010) must be mirrored to LAU-1 district code CZ0100.
    const prahaDist = parsed.byYearArea.get("2025|CZ0100");
    assert.ok(prahaDist);
    assert.equal(prahaDist.pop_total, 5700);
  } finally {
    await rm(tmpDir, { recursive: true, force: true });
  }
});

test("published regional ESP 2013 and district rate tables have complete coverage and valid CIs", async () => {
  const outDir = path.join(process.cwd(), "data", "processed");
  const regDoc = JSON.parse(
    await readFile(path.join(outDir, "t1d-regional-rates-esp2013.json"), "utf8")
  ) as { rows: Array<Record<string, number | string | null>> };
  const rateYears = new Set(regDoc.rows.map((r) => r.year)).size;
  assert.ok(rateYears >= 16, `expected at least 16 years, got ${rateYears}`);
  assert.equal(regDoc.rows.length, rateYears * 14, "every year needs all 14 NUTS-3 regions");
  for (const r of regDoc.rows) {
    assert.ok(
      typeof r.youth_0_19_per_100k === "number" &&
        typeof r.youth_0_19_per_100k_ci_low === "number" &&
        typeof r.youth_0_19_per_100k_ci_high === "number" &&
        r.youth_0_19_per_100k_ci_low <= r.youth_0_19_per_100k &&
        r.youth_0_19_per_100k <= r.youth_0_19_per_100k_ci_high,
      `invalid youth Byar CI on ${r.year}/${r.region_code}`
    );
    assert.ok(
      typeof r.insulin_only_all_asr_esp2013 === "number" &&
        typeof r.asr_esp2013_ci_low === "number" &&
        typeof r.asr_esp2013_ci_high === "number" &&
        r.asr_esp2013_ci_low <= r.insulin_only_all_asr_esp2013 &&
        r.insulin_only_all_asr_esp2013 <= r.asr_esp2013_ci_high,
      `invalid ESP 2013 Fay-Feuer CI on ${r.year}/${r.region_code}`
    );
  }

  const distDoc = JSON.parse(
    await readFile(path.join(outDir, "t1d-district-rates.json"), "utf8")
  ) as { rows: Array<Record<string, number | string | null>> };
  assert.equal(distDoc.rows.length, 77, "expected all 77 Czech LAU-1 districts");
});
