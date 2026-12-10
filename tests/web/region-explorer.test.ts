import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { resolveAnnualUhsLimit } from "../../docs/explorer-logic.mjs";
import {
  buildCzMapPaths,
  buildMetricSeries,
  buildRegionTableRows,
  EXPLORER_METRICS,
  filterRegionsByQuery,
  formatBenchmarkDiff,
  formatMetricValue,
  getMetricDef,
  projectCzEqualArea,
  resolveDirectLabelY,
  resolveMapFill,
} from "../../docs/region-explorer-logic.mjs";

const ROOT = path.resolve(import.meta.dirname, "..", "..");

async function loadJson(rel: string) {
  return JSON.parse(await readFile(path.join(ROOT, rel), "utf8"));
}

test("buildMetricSeries preserves < 5 SDC nulls and matches official CZ benchmarks across NDR and ESP 2013", async () => {
  const [regJson, trJson, rateJson] = await Promise.all([
    loadJson("data/processed/t1d-ndr-by-region.json"),
    loadJson("data/processed/t1d-ndr-trends.json"),
    loadJson("data/processed/t1d-regional-rates-esp2013.json"),
  ]);

  // 1. NDR metric: pediatric pumps (Karlovy Vary CZ041 is suppressed as null in 2025)
  const pumpSeries = buildMetricSeries("youth_pump", {
    regionRows: regJson.rows,
    trendRows: trJson.rows,
    rateRows: rateJson.rows,
    locale: "cs",
  });
  assert.equal(pumpSeries.regions.length, 14);
  assert.ok(pumpSeries.years.includes(2010) && pumpSeries.years.includes(2025));
  assert.equal(pumpSeries.latestYear, 2025);
  const kv2025 = pumpSeries.byRegion.get("CZ041")?.points.get(2025);
  assert.ok(kv2025, "CZ041 row must exist for 2025");
  assert.equal(kv2025.value, null, "suppressed < 5 SDC cell must stay null (never 0)");
  assert.equal(kv2025.suppressed, true);
  assert.equal(pumpSeries.czByYear.get(2025), 55.71);

  // 2. Rates metric: youth per 100k + ESP 2013 ASR with weighted CZ national benchmark
  const youthRate = buildMetricSeries("youth_rate", {
    regionRows: regJson.rows,
    trendRows: trJson.rows,
    rateRows: rateJson.rows,
    locale: "en",
  });
  assert.equal(youthRate.regions.length, 14);
  const czYouth = youthRate.czByYear.get(2025)!;
  assert.ok(czYouth > 220 && czYouth < 232, `unexpected weighted CZ youth rate: ${czYouth}`);
  assert.equal(youthRate.byRegion.get("CZ010")?.name, "Prague");

  const espAsr = buildMetricSeries("esp2013_asr", {
    regionRows: regJson.rows,
    trendRows: trJson.rows,
    rateRows: rateJson.rows,
    locale: "cs",
  });
  const czAsr = espAsr.czByYear.get(2025)!;
  assert.ok(czAsr > 600 && czAsr < 625, `unexpected weighted CZ ESP 2013 ASR: ${czAsr}`);
  assert.equal(
    espAsr.benchmarkMode,
    "weighted_regional_mean",
    "ESP 2013 ASR without a direct CZ row must flag weighted_regional_mean explicitly"
  );
  assert.ok(
    espAsr.metric.domain[1]! >= 1100,
    `esp2013_asr domain ceiling (${espAsr.metric.domain[1]}) must cover max historical rate 1065.31`
  );
  // If a direct national `CZ` row is supplied, buildMetricSeries uses it directly and keeps 14 regions.
  const espWithCz = buildMetricSeries("esp2013_asr", {
    regionRows: regJson.rows,
    trendRows: trJson.rows,
    rateRows: [
      ...rateJson.rows.filter((r: { year: number }) => r.year === 2025),
      {
        year: 2025,
        region_code: "CZ",
        region_name: "Česko",
        pop_total: 10900000,
        insulin_only_all_patients: 68109,
        insulin_only_all_asr_esp2013: 615.25,
      },
    ],
    locale: "en",
  });
  assert.equal(espWithCz.regions.length, 14);
  assert.equal(espWithCz.benchmarkMode, "national_exact");
  assert.equal(espWithCz.czByYear.get(2025), 615.25);

  // Unknown metric ID falls back cleanly to first metric
  assert.equal(getMetricDef("unknown_metric").id, EXPLORER_METRICS[0]!.id);
});

test("resolveDirectLabelY prevents overlapping right-end labels while respecting plot bounds", () => {
  assert.deepEqual(resolveDirectLabelY([]), []);
  const cramped = resolveDirectLabelY(
    [
      { id: "A", targetY: 280 },
      { id: "B", targetY: 282 },
      { id: "C", targetY: 286 },
      { id: "D", targetY: 289 },
    ],
    { minY: 14, maxY: 290, minGap: 16 }
  );
  assert.equal(cramped.length, 4);
  for (let i = 1; i < cramped.length; i++) {
    assert.ok(
      cramped[i]!.labelY - cramped[i - 1]!.labelY >= 15.9,
      `labels ${cramped[i - 1]!.id} and ${cramped[i]!.id} overlapped`
    );
  }
  assert.ok(cramped[0]!.labelY >= 14 && cramped[cramped.length - 1]!.labelY <= 290);
  assert.ok(cramped.some((item) => item.shifted));
});

test("projectCzEqualArea and buildCzMapPaths project all 14 Czech NUTS-3 regions cleanly", async () => {
  const geo = await loadJson("visualizations/geo/cz-regions-nuts3.geo.json");
  const [x1, y1] = projectCzEqualArea(14.44, 50.07);
  const [x2, y2] = projectCzEqualArea(18.16, 49.82);
  assert.ok(x2 > x1, "Ostrava must project east of Prague");
  assert.ok(y2 > y1, "Ostrava (49.82N) must project south of Prague (50.07N) in SVG y-down coords");

  const paths = buildCzMapPaths(geo.features, 640, 350, 22);
  assert.equal(paths.length, 14);
  for (const p of paths) {
    assert.ok(p.d.startsWith("M") && p.d.endsWith("Z"), `${p.code}: valid closed SVG path`);
    assert.ok(p.labelX >= 0 && p.labelX <= 640, `${p.code}: labelX inside viewport`);
    assert.ok(p.labelY >= 0 && p.labelY <= 350, `${p.code}: labelY inside viewport`);
  }

  // Polygon geometry (non-MultiPolygon) and empty ring fallback
  const singlePoly = buildCzMapPaths([
    {
      properties: { region_code: "TEST", region_name: "Test", label_lon: 15, label_lat: 50 },
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [14, 49],
            [16, 49],
            [16, 51],
            [14, 49],
          ],
          [],
        ],
      },
    },
  ]);
  assert.equal(singlePoly.length, 1);
  assert.ok(singlePoly[0]!.d.startsWith("M"));
});

test("resolveMapFill, formatters, search filter, and NULLS LAST table sorting handle SDC cells", async () => {
  const pumpMetric = getMetricDef("youth_pump");
  const asrMetric = getMetricDef("esp2013_asr");

  assert.equal(resolveMapFill(null, 55.7, pumpMetric).suppressed, true);
  assert.equal(resolveMapFill(null, 55.7, pumpMetric).fill, "#e5e7eb");
  assert.equal(resolveMapFill(70, 55.7, pumpMetric).ink, "#ffffff");
  assert.equal(resolveMapFill(15, 55.7, pumpMetric).ink, "#0f172a");
  assert.equal(resolveMapFill(441, 611, asrMetric).ink, "#ffffff");
  assert.equal(resolveMapFill(755, 611, asrMetric).ink, "#ffffff");
  assert.equal(resolveMapFill(620, 611, asrMetric).ink, "#0f172a");

  assert.equal(formatMetricValue(null, "pct", "cs"), "skryto (ochrana soukromí)");
  assert.equal(formatMetricValue(null, "pct", "en"), "suppressed (privacy)");
  assert.equal(formatMetricValue(69.83, "pct", "cs"), "69,8 %");
  assert.equal(formatMetricValue(69.83, "pct", "en"), "69.8%");
  assert.equal(formatMetricValue(226.04, "rate", "en"), "226.0");

  assert.equal(formatBenchmarkDiff(null, 55.7, "pct", "cs"), "-");
  assert.equal(formatBenchmarkDiff(70, 55.7, "pct", "cs"), "+14,3 p. b.");
  assert.equal(formatBenchmarkDiff(40, 55.7, "pct", "en"), "-15.7 pp");
  assert.equal(formatBenchmarkDiff(755, 611, "rate", "en"), "+23.6%");
  assert.equal(formatBenchmarkDiff(441, 611, "rate", "cs"), "-27,8 %");
  assert.equal(formatBenchmarkDiff(441, 0, "rate", "cs"), "-");

  const [regJson, trJson] = await Promise.all([
    loadJson("data/processed/t1d-ndr-by-region.json"),
    loadJson("data/processed/t1d-ndr-trends.json"),
  ]);
  const series = buildMetricSeries("youth_pump", {
    regionRows: regJson.rows,
    trendRows: trJson.rows,
    locale: "cs",
  });
  assert.equal(filterRegionsByQuery(series.regions, "").length, 14);
  assert.equal(filterRegionsByQuery(series.regions, "ustecky").length, 1);

  const descRows = buildRegionTableRows(series, 2025, { key: "value", dir: "desc" }, "cs");
  assert.equal(descRows[0]!.code, "CZ042");
  assert.equal(descRows[0]!.year, 2025);
  assert.ok(descRows[0]!.ciLow !== null && descRows[0]!.ciHigh !== null);
  assert.equal(
    descRows[descRows.length - 1]!.code,
    "CZ041",
    "suppressed null must sort last (desc)"
  );
  const ascRows = buildRegionTableRows(series, 2025, { key: "value", dir: "asc" }, "cs");
  assert.equal(ascRows[0]!.code, "CZ031");
  assert.equal(ascRows[ascRows.length - 1]!.code, "CZ041", "suppressed null must sort last (asc)");
  const nameRows = buildRegionTableRows(series, 2025, { key: "name", dir: "desc" }, "cs");
  assert.equal(nameRows.length, 14);
});

test("resolveAnnualUhsLimit reads live VZP annual_uhs_limit_czk ahead of hardcoded 2026 fallbacks", () => {
  // Live value from future VZP codebook takes precedence over 2026 constant
  assert.equal(
    resolveAnnualUhsLimit({ reimbursement_group: "05.02.05.01", annual_uhs_limit_czk: 56000 }),
    56000
  );
  assert.equal(
    resolveAnnualUhsLimit({ reimbursement_group: "05.02.04.02", annual_uhs_limit_czk: 39000 }),
    39000
  );
  // Explicit lower indication tier still uses statutory lower cap
  assert.equal(
    resolveAnnualUhsLimit(
      { reimbursement_group: "05.02.05.01", annual_uhs_limit_czk: 56000 },
      "lower_11_14"
    ),
    38959.84
  );
  // Missing live value falls back cleanly to 2026 statutory default
  assert.equal(resolveAnnualUhsLimit({ reimbursement_group: "05.02.05.01" }), 53144);
});

test("Region Explorer and chart tabs expose required WAI-ARIA tabpanel controls and sort attributes", async () => {
  for (const rel of ["docs/index.html", "docs/en/index.html"]) {
    const html = await readFile(path.join(ROOT, rel), "utf8");
    assert.match(
      html,
      /id="rex-stage"[^>]*role="tabpanel"/,
      `${rel}: #rex-stage needs role=tabpanel`
    );
    assert.match(
      html,
      /class="rex-view-tab"[^>]*aria-controls="rex-stage"/,
      `${rel}: .rex-view-tab needs aria-controls="rex-stage"`
    );
    assert.match(
      html,
      /class="chart-tab"[^>]*aria-controls="charts-panel"/,
      `${rel}: .chart-tab needs aria-controls="charts-panel"`
    );
    assert.match(
      html,
      /id="charts-panel"[^>]*role="tabpanel"/,
      `${rel}: #charts-panel needs role=tabpanel`
    );
  }
  const rexJs = await readFile(path.join(ROOT, "docs", "region-explorer.mjs"), "utf8");
  assert.ok(
    rexJs.includes('th.setAttribute(\n        "aria-sort"') || rexJs.includes('"aria-sort"')
  );
  assert.ok(rexJs.includes("sourceCheckbox.checked = true"));
});
