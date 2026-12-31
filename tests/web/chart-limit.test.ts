import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { CHART_LIMIT_RE, chartLimit, syncChartLimits } from "../../src/chart-limit-sync.ts";
const ROOT = process.cwd();

const VIS = path.join(ROOT, "visualizations");
// A longer sentence takes over the picture; a reader skips it.
const MAX_CHARS = 130;

async function limits(dir: string): Promise<[string, string][]> {
  const files = (await readdir(dir)).filter((f) => f.endsWith(".vl.json")).sort();
  return Promise.all(
    files.map(async (f): Promise<[string, string]> => {
      return [f, chartLimit(JSON.parse(await readFile(path.join(dir, f), "utf8")), f)];
    })
  );
}

const words = (svg: string) =>
  svg
    .replace(/<[^>]+>/g, " ")
    .replaceAll("&gt;", ">")
    .replaceAll("&lt;", "<")
    .replaceAll("&amp;", "&")
    .replace(/\s+/g, " ");

for (const [lang, specs, svgs] of [
  ["cs", VIS, path.join(VIS, "svg")],
  ["en", path.join(VIS, "en"), path.join(VIS, "svg", "en")],
] as const) {
  test(`every ${lang} chart says in its picture what it does not show`, async () => {
    const all = await limits(specs);
    assert.ok(all.length >= 35);
    for (const [file, limit] of all) {
      assert.ok(limit.length <= MAX_CHARS, `${file}: ${limit.length} characters`);
      const svg = words(await readFile(path.join(svgs, file.replace(".vl.json", ".svg")), "utf8"));
      assert.ok(svg.includes(limit), `${file}: the sentence is missing in the SVG`);
    }
  });
}

test("every chart picture names its source", async () => {
  for (const dir of [path.join(VIS, "svg"), path.join(VIS, "svg", "en")]) {
    for (const f of (await readdir(dir)).filter((x) => x.endsWith(".svg"))) {
      const svg = words(await readFile(path.join(dir, f), "utf8"));
      assert.match(svg, /(?:Zdroj|Source): ?(?:ÚZIS|VZP|SÚKL|ČDS|Czech)/, f);
    }
  }
});

test("both pages carry the sentence right under each chart", async () => {
  for (const rel of ["docs/index.html", "docs/en/index.html"]) {
    const html = await readFile(path.join(ROOT, rel), "utf8");
    const shown = [...html.matchAll(/<p class="chart-limit">([\s\S]*?)<\/p>/g)];
    assert.equal(shown.length, (html.match(/class="chart-mount"/g) ?? []).length, rel);
    for (const [, text = ""] of shown) assert.match(text.trim(), CHART_LIMIT_RE);
  }
});

test("syncChartLimits adds, updates and keeps the sentence", () => {
  const mount = '<div class="chart-mount" id="v"><img class="chart-fallback" src="a.svg" /></div>';
  const map = new Map([["a.svg", "Not shown: a < b."]]);
  const once = syncChartLimits(mount, map);
  assert.equal(once, `${mount}<p class="chart-limit">Not shown: a &lt; b.</p>`);
  assert.equal(syncChartLimits(once, map), once);
  assert.match(syncChartLimits(once, new Map([["a.svg", "Not shown: c."]])), /Not shown: c\./);
  assert.throws(() => syncChartLimits(mount, new Map()), /No limit sentence/);
  assert.throws(() => chartLimit({ title: { subtitle: ["Zdroj"] } }, "x"), /does not show/);
});
