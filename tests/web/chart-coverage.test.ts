// Every dataset feeds a chart or is listed in charts.json "withoutChart" with a reason (#61).
// A new dataset without either fails here, so it cannot slip onto the site without a chart.
import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { loadChartCatalog, loadChartDataUrls } from "../../src/chart-catalog.ts";
import { chartCoverage, type PackageResource } from "../../src/chart-coverage.ts";

const ROOT = process.cwd();

async function packageResources(): Promise<PackageResource[]> {
  const pkg = JSON.parse(await readFile(path.join(ROOT, "data", "datapackage.json"), "utf8"));
  return pkg.resources.map((r: PackageResource) => ({ name: r.name, path: r.path }));
}

test("chartCoverage sorts datasets into charted, missing, stale and unknown", () => {
  const resources = ["a", "b", "c", "d"].map((name) => ({ name, path: `processed/${name}.csv` }));
  // Spec URLs are relative to visualizations/ and may take a detour; non-dataset files are ignored.
  const specUrls = ["../data/processed/a.csv", "../data/processed/x/../b.csv", "../geo/cz.json"];
  assert.deepEqual(chartCoverage(resources, specUrls, ["b", "c", "ghost"]), {
    missing: ["d"],
    stale: ["b"],
    unknown: ["ghost"],
  });
  assert.deepEqual(chartCoverage(resources, specUrls, ["c", "d"]), {
    missing: [],
    stale: [],
    unknown: [],
  });
});

test("every dataset has a chart or a reason in charts.json", async () => {
  const catalog = await loadChartCatalog(ROOT);
  const specUrls = [...(await loadChartDataUrls(ROOT, catalog)).values()].flat();
  const listed = catalog.withoutChart.map((e) => e.resource);
  const { missing, stale, unknown } = chartCoverage(await packageResources(), specUrls, listed);
  assert.deepEqual(
    missing,
    [],
    `No chart and no reason: ${missing.join(", ")}. Add a chart, or list the dataset in visualizations/charts.json "withoutChart" with a reason.`
  );
  assert.deepEqual(
    stale,
    [],
    `These have a chart now, remove them from "withoutChart": ${stale.join(", ")}`
  );
  assert.deepEqual(unknown, [], `Not in data/datapackage.json: ${unknown.join(", ")}`);
});

test("datasets listed without a chart link to files and pages that exist", async () => {
  const catalog = await loadChartCatalog(ROOT);
  const byName = new Map((await packageResources()).map((r) => [r.name, r.path]));
  const loaders = ["vzp-load.mjs", "vzp-changelog.mjs", "district-explorer.mjs"];
  const loaderJs = (
    await Promise.all(loaders.map((f) => readFile(path.join(ROOT, "docs", f), "utf8")))
  ).join("\n");
  for (const entry of catalog.withoutChart) {
    // The README links each dataset as ../data/processed/<name>.csv.
    assert.equal(byName.get(entry.resource), `processed/${entry.resource}.csv`, entry.resource);
    if (entry.status !== "page") continue;
    const page = path.join(ROOT, "docs", entry.page);
    await access(page);
    // The page shows the dataset itself, or one of its scripts loads it for that page.
    const html = await readFile(page, "utf8");
    assert.ok(
      html.includes(entry.resource) || loaderJs.includes(`/data/processed/${entry.resource}.json`),
      `${entry.resource}: docs/${entry.page} does not use this dataset`
    );
  }
});
