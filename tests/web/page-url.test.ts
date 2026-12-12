// Changing the address must not blank the map legend: Vega's gradient fills point at the page URL.
// Language switcher links (a[hreflang]) also follow active query parameters across CS <-> EN.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { afterEach, test } from "node:test";
import {
  localizeLangSwitchHref,
  relinkSvgPaintRefs,
  replacePageUrl,
  syncLangSwitchLinks,
  translateSearchParamsForLang,
} from "../../docs/page-url.mjs";
import { el, FakeNode, installGlobals } from "./fake-dom.ts";

let restore: () => void = () => {};
afterEach(() => restore());

function mockRoot(nodes: FakeNode[]): { querySelectorAll: (selector: string) => FakeNode[] } {
  return {
    querySelectorAll: (selector: string) => {
      if (selector === "a[hreflang]") {
        return nodes.filter((n) => n.tagName === "a" && n.getAttribute("hreflang") !== null);
      }
      const attr = selector.includes("[fill") ? "fill" : "stroke";
      return nodes.filter((n) => n.getAttribute(attr)?.startsWith("url("));
    },
  };
}

test("absolute gradient references point back at this page", () => {
  const legend = el("rect", {
    fill: "url(https://data.sjednickou.cz/docs/?kraj=CZ010#gradient_3)",
  });
  const line = el("path", { stroke: "url(/docs/#gradient_4)", fill: "none" });
  const local = el("rect", { fill: "url(#gradient_5)" });
  const odd = el("rect", { fill: "url(no-fragment)" });
  relinkSvgPaintRefs(mockRoot([legend, line, local, odd]));
  assert.equal(legend.getAttribute("fill"), "url(#gradient_3)");
  assert.equal(line.getAttribute("stroke"), "url(#gradient_4)");
  assert.equal(local.getAttribute("fill"), "url(#gradient_5)");
  assert.equal(odd.getAttribute("fill"), "url(no-fragment)");
});

test("the query changes in place, fills are relinked, and language switch links update", () => {
  const calls: string[] = [];
  const legend = el("rect", { fill: "url(https://data.sjednickou.cz/docs/#gradient_1)" });
  const langLink = el("a", { href: "./en/methodology.html", hreflang: "en" });
  restore = installGlobals(
    {
      window: {
        location: {
          href: "https://data.sjednickou.cz/docs/metodika.html?tabulka=t1d-ndr-trends#katalog-dat",
          search: "?tabulka=t1d-ndr-trends",
        },
        history: { replaceState: (_s: unknown, _t: string, url: string) => calls.push(url) },
      },
    },
    mockRoot([legend, langLink])
  );
  replacePageUrl((params) => {
    params.set("tabulka", "t1d-ndr-by-district");
    params.set("sekce", "1");
  });
  assert.deepEqual(calls, ["/docs/metodika.html?tabulka=t1d-ndr-by-district&sekce=1#katalog-dat"]);
  assert.equal(legend.getAttribute("fill"), "url(#gradient_1)");
  assert.equal(
    langLink.getAttribute("href"),
    "./en/methodology.html?table=t1d-ndr-by-district&section=1"
  );
});

test("without the History API nothing changes", () => {
  let called = false;
  restore = installGlobals({ window: { location: { href: "https://example.org/" } } });
  replacePageUrl(() => (called = true));
  assert.equal(called, false);
});

test("translateSearchParamsForLang maps CS <-> EN paired parameters and preserves shared keys", () => {
  assert.equal(
    translateSearchParamsForLang("?tabulka=t1d-ndr-trends&sekce=3&unknown=drop", "en"),
    "table=t1d-ndr-trends&section=3"
  );
  assert.equal(
    translateSearchParamsForLang("?table=t1d-ndr-trends&section=3", "cs"),
    "tabulka=t1d-ndr-trends&sekce=3"
  );
  assert.equal(
    translateSearchParamsForLang("?okres=CZ0643&kraj=CZ064&hledat=Brno", "en"),
    "district=CZ0643&hledat=Brno&kraj=CZ064"
  );
  assert.equal(
    translateSearchParamsForLang("?district=CZ0642&razeni=patients-desc", "cs"),
    "okres=CZ0642&razeni=patients-desc"
  );
  assert.equal(translateSearchParamsForLang("?senzor=5020261", "en"), "sensor=5020261");
  assert.equal(translateSearchParamsForLang("?sensor=5020261", "cs"), "senzor=5020261");
  assert.equal(translateSearchParamsForLang("", "en"), "");
});

test("localizeLangSwitchHref allowlists target paths and syncLangSwitchLinks clears stale queries", () => {
  assert.equal(
    localizeLangSwitchHref("./en/methodology.html?table=old", "?tabulka=t1d-devices-e10", "en"),
    "./en/methodology.html?table=t1d-devices-e10"
  );
  assert.equal(
    localizeLangSwitchHref("../metodika.html?tabulka=old", "", "cs"),
    "../metodika.html"
  );
  assert.equal(localizeLangSwitchHref("./en/index.html", "?group=ndr", "en"), "./en/?group=ndr");
  assert.equal(localizeLangSwitchHref("../index.html", "?group=ndr", "cs"), "../?group=ndr");
  assert.equal(localizeLangSwitchHref("https://evil.example/", "?tabulka=x", "en"), null);
  assert.equal(localizeLangSwitchHref("javascript:alert(1)", "?tabulka=x", "en"), null);
  assert.equal(localizeLangSwitchHref("./en/methodology.html", "?tabulka=x", "de"), null);

  const navLink = el("a", { href: "./en/districts.html?district=CZ0100", hreflang: "en" });
  const footerLink = el("a", { href: "./en/districts.html", hreflang: "en" });
  syncLangSwitchLinks(mockRoot([navLink, footerLink]), "?okres=CZ0643");
  assert.equal(navLink.getAttribute("href"), "./en/districts.html?district=CZ0643");
  assert.equal(footerLink.getAttribute("href"), "./en/districts.html?district=CZ0643");
  syncLangSwitchLinks(mockRoot([navLink, footerLink]), "");
  assert.equal(navLink.getAttribute("href"), "./en/districts.html");
  assert.equal(footerLink.getAttribute("href"), "./en/districts.html");
});

test("catalog scripts compute all-table tooltips dynamically and use ?table= on English methodology", async () => {
  const root = process.cwd();
  const [inspectorSrc, viewSrc] = await Promise.all([
    readFile(path.join(root, "docs", "catalog-inspector.mjs"), "utf8"),
    readFile(path.join(root, "docs", "catalog-view.mjs"), "utf8"),
  ]);
  assert.doesNotMatch(inspectorSrc, /\b42\b/, "catalog-inspector.mjs must not hardcode 42");
  assert.doesNotMatch(viewSrc, /\b42\b/, "catalog-view.mjs must not hardcode 42");
  assert.match(
    viewSrc,
    /All \${cnt} published tables/,
    "catalog-view.mjs must compute English all-tables tooltip dynamically"
  );
  assert.match(
    viewSrc,
    /Všech \${cnt} publikovaných tabulek/,
    "catalog-view.mjs must compute Czech all-tables tooltip dynamically"
  );
  assert.match(
    viewSrc,
    /isEn \? "table" : "tabulka"/,
    "catalog-view.mjs must write ?table= on English methodology page"
  );
  assert.match(
    inspectorSrc,
    /isEn \? "table" : "tabulka"/,
    "catalog-inspector.mjs copy link must write ?table= on English methodology page"
  );
});
