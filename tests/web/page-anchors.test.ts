// Links to a place on a page (#id) fail silently in the browser: the page opens at the top.
// These checks catch a renamed or removed id before a reader lands in the wrong place.
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";

const ROOT = process.cwd();
const FOLDERS = ["docs", "docs/en"];

async function pagesIn(folder: string): Promise<Map<string, string>> {
  const names = (await readdir(path.join(ROOT, folder))).filter((n) => n.endsWith(".html"));
  const pages = new Map<string, string>();
  for (const name of names) pages.set(name, await readFile(path.join(ROOT, folder, name), "utf8"));
  return pages;
}

const idsOf = (html: string) => new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]!));

test("every #id link on the web pages points to an id that exists on its target page", async () => {
  const broken: string[] = [];
  let checked = 0;
  for (const folder of FOLDERS) {
    const pages = await pagesIn(folder);
    for (const [name, html] of pages) {
      for (const m of html.matchAll(/href="(?:(\.\/)([a-z-]+\.html)?)?#([^"]+)"/g)) {
        const targetPage = m[2] ?? (m[1] ? "index.html" : name);
        const targetHtml = pages.get(targetPage);
        checked += 1;
        if (!targetHtml) broken.push(`${folder}/${name}: ${m[0]} (page missing)`);
        else if (!idsOf(targetHtml).has(m[3]!)) broken.push(`${folder}/${name}: ${m[0]}`);
      }
    }
  }
  assert.ok(checked > 50, `expected many anchor links, found ${checked}`);
  assert.deepEqual(broken, []);
});

test("the hero router offers the same places in Czech and English", async () => {
  const routerHashes = async (rel: string) => {
    const html = await readFile(path.join(ROOT, rel), "utf8");
    const nav = /<nav class="audience-router"[\s\S]*?<\/nav>/.exec(html);
    assert.ok(nav, `${rel}: hero router missing`);
    // Compare places, not paths: the English page sits one folder deeper.
    return [...nav[0].matchAll(/href="([^"]+)"/g)].map(
      (m) => m[1]!.split("#")[1] ?? path.basename(m[1]!)
    );
  };
  const cs = await routerHashes("docs/index.html");
  const en = await routerHashes("docs/en/index.html");
  // The methodology anchors and subpage filenames have language-specific names; chart anchors are shared.
  const localized = new Map([
    ["okresy.html", "districts.html"],
    ["pro-media", "press"],
    ["pro-lekare", "for-clinicians"],
    ["katalog-dat", "data-catalog"],
  ]);
  assert.equal(cs.length, en.length);
  assert.deepEqual(
    cs.map((h) => localized.get(h) ?? h),
    en
  );
});

test("internal index links use canonical directory URLs instead of index.html", async () => {
  const hits: string[] = [];
  for (const folder of FOLDERS) {
    const pages = await pagesIn(folder);
    for (const [name, html] of pages) {
      for (const m of html.matchAll(/href="((?:\.{1,2}\/(?:en\/)?)index\.html(?:#[^"]*)?)"/g)) {
        hits.push(`${folder}/${name}: ${m[1]}`);
      }
    }
  }
  assert.deepEqual(hits, []);
});
