// Printed pages carry their own header and footer. These checks keep the text right and keep
// every @page edge filled, since an empty edge brings back the browser's date and local address.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import {
  buildPrintChrome,
  cssString,
  displayUrl,
  initPrintChrome,
  PRINT_CHROME_TEXT,
} from "../../docs/print-chrome.mjs";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const PAGES = [
  "docs/index.html",
  "docs/metodika.html",
  "docs/mcp.html",
  "docs/okresy.html",
  "docs/pomucky.html",
  "docs/en/index.html",
  "docs/en/methodology.html",
  "docs/en/mcp.html",
  "docs/en/districts.html",
  "docs/en/devices.html",
];
const PRINTED_AT = new Date(2026, 11, 12);

test("Czech pages print brand, heading, address, licence, print date and page label", () => {
  const props = buildPrintChrome({
    lang: "cs",
    title: "  Přehled všech 77 okresů\n   ČR (2025) ",
    url: "https://data.sjednickou.cz/docs/okresy.html",
    printedAt: PRINTED_AT,
  });
  assert.deepEqual(props, {
    "--print-brand": '"t1d-cz-data"',
    "--print-tagline": '"Otevřená data o diabetu 1. typu v Česku"',
    "--print-title": '"Přehled všech 77 okresů ČR (2025)"',
    "--print-footer": '"data.sjednickou.cz/docs/okresy.html · CC BY 4.0 · Vytištěno 12. 12. 2026"',
    "--print-page-label": '"Strana"',
  });
});

test("English pages print English labels and an English date", () => {
  const props = buildPrintChrome({
    lang: "en",
    title: "VZP Devices, Copays & Annual CGM Cap (2026)",
    url: "https://data.sjednickou.cz/docs/en/devices.html",
    printedAt: PRINTED_AT,
  });
  assert.equal(props["--print-page-label"], '"Page"');
  assert.equal(props["--print-tagline"], '"Open data on type 1 diabetes in Czechia"');
  assert.equal(
    props["--print-footer"],
    '"data.sjednickou.cz/docs/en/devices.html · CC BY 4.0 · Printed 12 December 2026"'
  );
});

test("a page without a heading or address still prints a valid header and footer", () => {
  const props = buildPrintChrome({ lang: "", title: "", url: "", printedAt: PRINTED_AT });
  assert.equal(props["--print-title"], '"t1d-cz-data"');
  assert.equal(props["--print-footer"], '"CC BY 4.0 · Vytištěno 12. 12. 2026"');
});

test("quotes and backslashes cannot break out of the CSS string", () => {
  assert.equal(cssString('Pumpa "X" \\ Y'), '"Pumpa \\"X\\" \\\\ Y"');
  assert.equal(displayUrl("http://data.sjednickou.cz/docs/"), "data.sjednickou.cz/docs/");
});

test("Czech and English print text have the same fields", () => {
  assert.deepEqual(Object.keys(PRINT_CHROME_TEXT.en), Object.keys(PRINT_CHROME_TEXT.cs));
  for (const text of Object.values(PRINT_CHROME_TEXT)) {
    for (const value of [text.brand, text.tagline, text.printed, text.pageLabel]) {
      assert.ok(value.trim().length > 0);
      assert.doesNotMatch(value, /—/);
    }
  }
});

test("initPrintChrome sets the properties on <html> and refreshes them before printing", () => {
  const set = new Map<string, string>();
  const listeners = new Map<string, () => void>();
  const doc = {
    documentElement: {
      getAttribute: (name: string) => (name === "lang" ? "cs" : null),
      style: { setProperty: (name: string, value: string) => set.set(name, value) },
    },
    querySelector: (selector: string) =>
      selector === "h1"
        ? { textContent: "Metodika, citace a datové standardy" }
        : { getAttribute: () => "https://data.sjednickou.cz/docs/metodika.html" },
  };
  const win = { addEventListener: (type: string, fn: () => void) => listeners.set(type, fn) };
  initPrintChrome(doc, win);
  assert.equal(set.get("--print-title"), '"Metodika, citace a datové standardy"');
  assert.match(set.get("--print-footer") ?? "", /^"data\.sjednickou\.cz\/docs\/metodika\.html · /);
  set.clear();
  listeners.get("beforeprint")?.();
  assert.equal(set.size, 5);
});

test("every page has one heading, a public canonical address and loads app.js", async () => {
  for (const page of PAGES) {
    const html = await readFile(path.join(ROOT, page), "utf8");
    assert.equal(html.match(/<h1[\s>]/g)?.length, 1, `${page}: exactly one <h1>`);
    assert.match(
      html,
      /<link rel="canonical" href="https:\/\/data\.sjednickou\.cz\/docs\/[^"]*"/,
      `${page}: canonical address`
    );
    assert.match(html, /<script[^>]+src="[^"]*app\.js"/, `${page}: app.js sets the print text`);
  }
});

/** Returns the body of the `@page <selector>` block, matching nested braces. */
function pageRule(css: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const head = new RegExp(`@page\\s*${escaped}\\s*\\{`).exec(css);
  assert.ok(head, `missing @page ${selector}`);
  const open = head.index + head[0].length;
  let depth = 1;
  for (let i = open; i < css.length; i += 1) {
    if (css[i] === "{") depth += 1;
    if (css[i] === "}") depth -= 1;
    if (depth === 0) return css.slice(open, i);
  }
  throw new Error(`unclosed @page ${selector}`);
}

/** Margin boxes of one edge whose content is not `none`, merged over the given @page rules. */
function filledBoxes(rules: string[], edge: "top" | "bottom"): string[] {
  const content = new Map<string, string>();
  for (const rule of rules) {
    for (const m of rule.matchAll(/@(top|bottom)-(left|center|right)\s*\{([^}]*)\}/g)) {
      if (m[1] !== edge) continue;
      const value = /content:\s*([^;]+);/.exec(m[3] ?? "")?.[1]?.trim();
      if (value) content.set(m[2] ?? "", value);
    }
  }
  return [...content.entries()].filter(([, value]) => value !== "none").map(([box]) => box);
}

test("every printed page fills its top and bottom margin, so the browser adds no header", async () => {
  const css = await readFile(path.join(ROOT, "docs/styles.css"), "utf8");
  const base = pageRule(css, "");
  const cascades = {
    "later pages": [base],
    "first page": [base, pageRule(css, ":first")],
    "A4 profile": [base, pageRule(css, ":first"), pageRule(css, "profile")],
  };
  for (const [name, rules] of Object.entries(cascades)) {
    assert.ok(filledBoxes(rules, "top").length > 0, `${name}: top edge empty`);
    assert.ok(filledBoxes(rules, "bottom").length > 0, `${name}: bottom edge empty`);
  }
  assert.match(css, /#print-profile-sheet\s*\{[^}]*\bpage:\s*profile;/);
});
