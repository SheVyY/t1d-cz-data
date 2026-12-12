// Every chart offers its table (#60): the switch sits on the chart, points at its own hidden slot,
// and the JSON the slot loads exists beside the chart's CSV.
import assert from "node:assert/strict";
import { access, readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { chartViewsMarkup, syncChartViews } from "../../src/chart-views-sync.ts";
import { listDocsHtml, pageLang } from "../../src/meta-date-sync.ts";
import { webTableUrl } from "../../docs/chart-table.mjs";

const ROOT = process.cwd();
const attr = (tag: string, name: string) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];

test("every chart stage has its switch, its hidden table slot and a table file", async () => {
  const specCount = (await readdir(path.join(ROOT, "visualizations"))).filter((f) =>
    f.endsWith(".vl.json")
  ).length;
  let pagesWithCharts = 0;
  for (const rel of await listDocsHtml(ROOT)) {
    const html = await readFile(path.join(ROOT, rel), "utf8");
    assert.equal(syncChartViews(html, pageLang(rel)), html, `${rel}: run \`pnpm sync:docs\``);
    const stages = html.split('<div class="chart-stage">').slice(1);
    if (!stages.length) continue;
    pagesWithCharts += 1;
    assert.equal(stages.length, specCount, `${rel}: one chart stage per chart`);
    for (const stage of stages) {
      const id = /<div class="chart-mount" id="(vis-\d+)">/.exec(stage)?.[1];
      assert.ok(id, `${rel}: chart stage without a mount`);
      const before = stage.slice(0, stage.indexOf('<div class="chart-mount"'));
      const tableBtn = /<button\b[^>]*data-chart-view="table"[^>]*>/.exec(before)?.[0] ?? "";
      assert.equal(attr(tableBtn, "aria-controls"), `${id}-table`, `${rel} ${id}: aria-controls`);
      const zoomBtn = /<button\b[^>]*class="chart-zoom-btn"[^>]*>/.exec(before)?.[0] ?? "";
      assert.equal(attr(zoomBtn, "data-chart-zoom"), id, `${rel} ${id}: Enlarge button`);
      assert.equal(attr(zoomBtn, "aria-haspopup"), "dialog", `${rel} ${id}: opens a dialog`);
      assert.match(before, new RegExp(`<div class="chart-table" id="${id}-table" hidden></div>`));
      const csv = attr(/<a\b[^>]*class="chart-data-link"[^>]*>/.exec(stage)?.[0] ?? "", "href");
      assert.ok(csv, `${rel} ${id}: no CSV link`);
      const json = path.resolve(ROOT, path.dirname(rel), webTableUrl(csv));
      await assert.doesNotReject(
        access(json),
        `${rel} ${id}: missing ${path.relative(ROOT, json)}`
      );
    }
  }
  assert.equal(pagesWithCharts, 2, "the CS and EN chart pages");
});

const section = (between: string, label = "Data k tomuto grafu (CSV): Přechod") =>
  `<section class="chart-section"><div class="chart-stage">${between}<div class="chart-mount" id="vis-6"></div></div>` +
  `<a class="chart-data-link" href="a.csv" aria-label="${label}">CSV</a></section>`;

test("syncChartViews writes the block once and keeps a formatted copy as it is", () => {
  const once = syncChartViews(section(""), "cs");
  assert.ok(once.includes(chartViewsMarkup("vis-6", "Přechod", "cs")));
  assert.match(once, /aria-label="Zobrazení: Přechod"/);
  assert.equal(syncChartViews(once, "cs"), once);

  const formatted = section(
    `\n  ${chartViewsMarkup("vis-6", "Přechod", "cs").replace(/ (?=[a-z-]+=")/g, "\n    ")}\n  `
  );
  assert.equal(syncChartViews(formatted, "cs"), formatted, "line breaks alone change nothing");

  const stale = syncChartViews(once.replace("Zobrazení: Přechod", "Zobrazení: Starý"), "cs");
  assert.equal(stale, once, "a stale block is replaced, not doubled");
});

test("syncChartViews speaks the page language and refuses a chart without its CSV name", () => {
  const en = syncChartViews(section("", "Data for this chart (CSV): Transition"), "en");
  assert.match(en, /aria-label="View: Transition"/);
  assert.match(en, />Chart<\/button>/);
  assert.match(en, />Table<\/button>/);
  assert.match(en, /aria-label="Enlarge chart: Transition"/);
  assert.match(en, /<span>Enlarge<\/span><\/button>/);
  assert.throws(
    () => syncChartViews(section("", "Data k tomuto grafu (CSV)"), "cs"),
    /No CSV link name for chart vis-6/
  );
  const orphan = `<div class="chart-stage"></section><div class="chart-mount" id="vis-1">`;
  assert.throws(() => syncChartViews(orphan, "cs"), /without its own mount before vis-1/);
});
