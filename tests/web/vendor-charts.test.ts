// The chart libraries we serve ourselves must be exactly what package.json installs.
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { CHART_LIBRARIES, planVendoredCharts, VENDOR_DIR } from "../../src/vendor-charts.ts";

const ROOT = process.cwd();
const HINT = "spusťte pnpm vendor:charts";

test("docs/vendor, SRI and script tags match the installed chart libraries", async () => {
  const { files, pages } = await planVendoredCharts(ROOT);
  const onDisk = await readdir(path.join(ROOT, VENDOR_DIR));
  assert.deepEqual(onDisk.sort(), [...files.keys()].sort(), `jiné soubory ve vendor, ${HINT}`);
  for (const [name, bytes] of files) {
    const actual = await readFile(path.join(ROOT, VENDOR_DIR, name));
    assert.ok(actual.equals(bytes), `${name} se liší od node_modules, ${HINT}`);
  }
  for (const [page, html] of pages) {
    assert.equal(await readFile(path.join(ROOT, page), "utf8"), html, `${page}: ${HINT}`);
  }
});

test("chart pages load scripts only from our own host, in dependency order", async () => {
  const { pages } = await planVendoredCharts(ROOT);
  for (const [page, html] of pages) {
    assert.match(html, /script-src 'self';/, `${page}: CSP must not allow another script host`);
    const loaded = [...html.matchAll(/<script\b[^>]*?\bsrc="([^"]+)"/g)].map((m) => m[1]!);
    for (const src of loaded) assert.match(src, /^\.{1,2}\//, `${page}: external script ${src}`);
    const order = loaded.flatMap((src) => src.match(/vendor\/(.+)-\d+\.\d+\.\d+\.min/)?.[1] ?? []);
    assert.deepEqual(order, [...CHART_LIBRARIES], `${page}: wrong chart library order`);
  }
});

test("licence notices name the chart libraries and the d3 code they inline", async () => {
  const notices = await readFile(path.join(ROOT, VENDOR_DIR, "LICENSES.txt"), "utf8");
  for (const name of [...CHART_LIBRARIES, "d3-scale", "d3-geo", "topojson-client"]) {
    assert.match(notices, new RegExp(`(^|, )${name}(,|$)`, "m"), `missing notice for ${name}`);
  }
  assert.match(notices, /Redistributions in binary form must reproduce/);
});
