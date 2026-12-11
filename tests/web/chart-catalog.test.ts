// The chart catalog (visualizations/charts.json) is the one list of charts. These checks keep the
// files, both web pages, the tab labels and the README table in step with it.
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import {
  collectSpecDataUrls,
  loadChartCatalog,
  parseChartCatalog,
  README_AUTO_END,
  README_AUTO_START,
  renderChartsReadmeBlock,
  replaceAutoBlock,
  syncChartTabLabels,
  webCharts,
  type ChartCatalog,
} from "../../src/chart-catalog.ts";
import { formatForRepo } from "../../src/format-output.ts";

const ROOT = process.cwd();
const VIS = path.join(ROOT, "visualizations");

const stems = async (dir: string, ext: string) =>
  (await readdir(dir))
    .filter((f) => f.endsWith(ext))
    .map((f) => f.slice(0, -ext.length))
    .sort();

/** Chart sections of a page in DOM order: spec stem, topic and the featured flag. */
function pageSections(html: string) {
  const opens = [...html.matchAll(/<section\b[^>]*class="chart-section"[^>]*>/g)];
  return opens.map((m, i) => {
    const body = html.slice(m.index, opens[i + 1]?.index ?? html.length);
    const spec = /visualizations\/(?:en\/)?([a-z0-9-]+)\.vl\.json"/.exec(body)?.[1] ?? "";
    return {
      file: spec,
      topic: /data-chart-group="([^"]+)"/.exec(m[0])?.[1] ?? "",
      featured: /\bdata-featured="true"/.test(m[0]),
      mount: /class="chart-mount" id="vis-[\w-]+"/.test(body),
    };
  });
}

const sample = (): ChartCatalog => ({
  topics: [
    { id: "a", cs: "Téma A & B", en: "Topic A & B" },
    { id: "b", cs: "Téma B", en: "Topic B" },
  ],
  charts: [
    {
      file: "01-first",
      topic: "a",
      name: "První | graf",
      form: "Pruhy",
      why: "Proč.",
      featured: true,
      status: "web",
      svgWidth: 560,
    },
    {
      file: "02-second",
      topic: "b",
      name: "Druhý",
      form: "Čáry",
      why: "Proč.",
      featured: false,
      status: "svg",
      svgWidth: 560,
    },
  ],
});

test("chart catalog rejects broken entries", () => {
  assert.doesNotThrow(() => parseChartCatalog(sample()));
  const broken: Array<[string, (c: ChartCatalog) => void, RegExp]> = [
    ["unknown topic", (c) => (c.charts[0]!.topic = "x"), /unknown topic/],
    ["topic order", (c) => c.charts.reverse(), /out of order/],
    ["duplicate topic", (c) => c.topics.push({ id: "a", cs: "x", en: "x" }), /duplicate topic/],
    ["duplicate file", (c) => c.charts.push({ ...c.charts[1]! }), /duplicate chart/],
    ["duplicate number", (c) => (c.charts[1]!.file = "01-other"), /used twice/],
    ["featured off web", (c) => (c.charts[0]!.status = "svg"), /featured but not on web/],
  ];
  for (const [label, breakIt, message] of broken) {
    const catalog = sample();
    breakIt(catalog);
    assert.throws(() => parseChartCatalog(catalog), message, label);
  }
});

test("chart catalog helpers render the README block and tab labels", () => {
  const catalog = parseChartCatalog(sample());
  assert.deepEqual(
    collectSpecDataUrls({
      data: { url: "../a.csv" },
      vconcat: [{ data: { url: "../b.csv" } }, { layer: [{ data: { url: "../a.csv" } }] }],
    }),
    ["../a.csv", "../b.csv"]
  );
  const block = renderChartsReadmeBlock(catalog, new Map([["01-first", ["../x/a.csv"]]]));
  assert.match(block, /### Téma A & B \(1\)/);
  assert.match(block, /První \\\| graf/);
  assert.match(block, /\[`a\.csv`\]\(\.\.\/x\/a\.csv\)/);
  assert.match(block, /Druhý _\(jen SVG, na webu není\)_ \| \*\*Čáry\.\*\* Proč\. \| – \|/);
  // A backslash right before a pipe must stay literal, or the pipe would split the cell.
  const slashed = sample();
  slashed.charts[0]!.name = "Před \\| po";
  const slashedBlock = renderChartsReadmeBlock(parseChartCatalog(slashed), new Map());
  assert.ok(slashedBlock.includes("Před \\\\\\| po"), slashedBlock);

  assert.equal(
    replaceAutoBlock("x<!--s-->old<!--e-->y", "<!--s-->", "<!--e-->", "new"),
    "x<!--s-->\n\nnew\n\n<!--e-->y"
  );
  assert.throws(() => replaceAutoBlock("x", "<!--s-->", "<!--e-->", "new"), /missing/);
  assert.throws(
    () => replaceAutoBlock("<!--s--><!--s--><!--e-->", "<!--s-->", "<!--e-->", ""),
    /repeated/
  );

  const tab = (group: string, label: string) =>
    `<button type="button" class="chart-tab" data-chart-group="${group}">\n  ${label}\n</button>`;
  const html = [tab("featured", "Hlavní (9)"), tab("all", "Vše (9)"), tab("a", "Staré (9)")].join(
    ""
  );
  const synced = syncChartTabLabels(html, catalog, "en");
  assert.match(synced, />\n {2}Hlavní \(1\)\n<\/button>/);
  assert.match(synced, />\n {2}Vše \(1\)\n<\/button>/);
  assert.match(synced, />\n {2}Topic A &amp; B \(1\)\n<\/button>/);
  assert.throws(() => syncChartTabLabels(tab("zzz", "X (1)"), catalog, "cs"), /not a catalog/);
  assert.throws(() => syncChartTabLabels(tab("all", "Vše"), catalog, "cs"), /no \(N\) count/);
  assert.throws(() => syncChartTabLabels(tab("all", "Vše (1)"), catalog, "cs"), /no tab for topic/);
});

test("every chart file is in the catalog and every catalog entry has all four files", async () => {
  const catalog = await loadChartCatalog(ROOT);
  const listed = catalog.charts.map((c) => c.file).sort();
  const sets: Array<[string, string, string]> = [
    ["visualizations/*.vl.json", VIS, ".vl.json"],
    ["visualizations/en/*.vl.json", path.join(VIS, "en"), ".vl.json"],
    ["visualizations/svg/*.svg", path.join(VIS, "svg"), ".svg"],
    ["visualizations/svg/en/*.svg", path.join(VIS, "svg", "en"), ".svg"],
  ];
  for (const [label, dir, ext] of sets) {
    assert.deepEqual(await stems(dir, ext), listed, `${label} differs from charts.json`);
  }
});

test("both web pages show the catalog's charts in catalog order, under the right tab", async () => {
  const catalog = await loadChartCatalog(ROOT);
  const expected = webCharts(catalog).map((c) => ({
    file: c.file,
    topic: c.topic,
    featured: c.featured,
    mount: true,
  }));
  for (const rel of ["docs/index.html", "docs/en/index.html"]) {
    const html = await readFile(path.join(ROOT, rel), "utf8");
    assert.deepEqual(
      pageSections(html),
      expected,
      `${rel}: chart sections differ from charts.json`
    );
    assert.equal(
      syncChartTabLabels(html, catalog, rel.includes("/en/") ? "en" : "cs"),
      html,
      `${rel}: tab labels or counts are stale, run pnpm sync:docs`
    );
  }
});

test("visualizations/README.md table is generated from the catalog", async () => {
  const catalog = await loadChartCatalog(ROOT);
  const dataByFile = new Map<string, string[]>();
  for (const chart of catalog.charts) {
    const spec = JSON.parse(await readFile(path.join(VIS, `${chart.file}.vl.json`), "utf8"));
    const urls = collectSpecDataUrls(spec);
    assert.ok(urls.length, `${chart.file}: spec loads no data`);
    dataByFile.set(chart.file, urls);
  }
  const rel = "visualizations/README.md";
  const readme = await readFile(path.join(ROOT, rel), "utf8");
  const block = renderChartsReadmeBlock(catalog, dataByFile);
  const expected = await formatForRepo(
    replaceAutoBlock(readme, README_AUTO_START, README_AUTO_END, block),
    rel
  );
  assert.equal(readme, expected, `${rel}: chart table is stale, run pnpm sync:docs`);
});
