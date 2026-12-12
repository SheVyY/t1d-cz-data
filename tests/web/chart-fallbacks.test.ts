// Chart fallback images keep their place before the SVG arrives (width and height from the file)
// and load only when shown (loading="lazy"), so closed chart tabs cost nothing on the first visit.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import {
  chartFallbackSrcs,
  readFallbackSizes,
  svgSize,
  syncChartFallbacks,
} from "../../src/chart-fallback-sync.ts";
import { listDocsHtml } from "../../src/meta-date-sync.ts";

const ROOT = process.cwd();

test("every chart fallback image has its SVG's size and loads lazily", async () => {
  const stale: string[] = [];
  let images = 0;
  for (const rel of await listDocsHtml(ROOT)) {
    const html = await readFile(path.join(ROOT, rel), "utf8");
    images += chartFallbackSrcs(html).length;
    const sizes = await readFallbackSizes(html, path.join(ROOT, rel));
    if (syncChartFallbacks(html, sizes) !== html) stale.push(rel);
  }
  assert.ok(images >= 56, `expected the chart images on the CS and EN pages, found ${images}`);
  assert.deepEqual(stale, [], "run `pnpm sync:docs` to copy the SVG sizes into these pages");
});

test("syncChartFallbacks writes the managed attributes once and replaces stale ones", () => {
  const sizes = new Map([["a.svg", { width: 754, height: 432 }]]);
  const page = `<p>x</p>\n<img\n  class="chart-fallback"\n  src="a.svg"\n  alt="A"\n/>\n<img src="logo.svg" alt="" />`;
  const once = syncChartFallbacks(page, sizes);
  assert.match(
    once,
    /src="a.svg" width="754" height="432" loading="lazy" decoding="async"\n {2}alt="A"/
  );
  assert.ok(once.includes('<img src="logo.svg" alt="" />'), "other images stay as they are");
  assert.equal(syncChartFallbacks(once, sizes), once);
  const resized = syncChartFallbacks(once, new Map([["a.svg", { width: 800, height: 500 }]]));
  assert.equal((resized.match(/width="/g) ?? []).length, 1);
  assert.match(resized, /width="800" height="500"/);
  assert.throws(() => syncChartFallbacks(page, new Map()), /No SVG size.*a\.svg/);
});

test("svgSize reads width and height, else the viewBox", () => {
  assert.deepEqual(svgSize('<svg width="754" height="432" viewBox="0 0 1 1">'), {
    width: 754,
    height: 432,
  });
  assert.deepEqual(svgSize('<?xml?><svg viewBox="0 0 640.4 360" stroke-width="2">'), {
    width: 640,
    height: 360,
  });
  assert.throws(() => svgSize('<svg width="100%">'), /neither width\/height nor a viewBox/);
});
