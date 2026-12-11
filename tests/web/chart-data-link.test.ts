// Every chart on the page offers its own CSV first, so a reader can check each printed number
// without opening the raw source series. The link must point at the CSV of that very chart.
import assert from "node:assert/strict";
import { access, readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const PAGES = [
  { page: "docs/index.html", data: "visualizations/data", label: "Data k tomuto grafu (CSV)" },
  {
    page: "docs/en/index.html",
    data: "visualizations/data/en",
    label: "Data for this chart (CSV)",
  },
];
const ACTIONS = '<span class="chart-actions">';

const attr = (tag: string, name: string) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];

test("each chart starts its actions with a link to its own CSV", async () => {
  const specCount = (await readdir(path.join(ROOT, "visualizations"))).filter((f) =>
    f.endsWith(".vl.json")
  ).length;
  for (const { page, data, label } of PAGES) {
    const html = await readFile(path.join(ROOT, page), "utf8");
    const blocks = html
      .split(ACTIONS)
      .slice(1)
      .map((b) => b.slice(0, b.indexOf("</span>")));
    assert.equal(blocks.length, specCount, `${page}: one action row per chart`);
    for (const block of blocks) {
      const first = /^\s*<(\w+)([^>]*)>([^<]*)</.exec(block);
      const spec = /visualizations\/(?:en\/)?([a-z0-9-]+)\.vl\.json"/.exec(block)?.[1];
      assert.ok(spec, `${page}: action row without a Vega-Lite link`);
      assert.equal(first?.[1], "a", `${page} ${spec}: the chart CSV is not the first action`);
      const tag = first![2]!;
      assert.equal(attr(tag, "class"), "chart-data-link", `${page} ${spec}`);
      assert.equal(first![3]!.trim(), label, `${page} ${spec}: visible text`);
      assert.ok(attr(tag, "aria-label")?.startsWith(`${label}: `), `${page} ${spec}: aria-label`);
      const href = attr(tag, "href") ?? "";
      const target = path.resolve(ROOT, path.dirname(page), href);
      assert.equal(target, path.join(ROOT, data, `${spec}.csv`), `${page} ${spec}: wrong CSV`);
      await access(target);
    }
  }
});
