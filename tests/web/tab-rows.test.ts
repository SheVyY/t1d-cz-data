// A sideways-scrolling row clips its children at its border, so a tab underline pulled over the row's
// baseline lost half its height. The topic chips wrap instead, so a phone shows every chart topic.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";

const ROOT = path.resolve(import.meta.dirname, "..", "..");

interface Rule {
  selectors: string[];
  body: string;
  /** Preludes of the at-rules around the rule, outermost first. */
  context: string[];
}

/** Flat list of style rules with their enclosing @media / @supports preludes. */
function rules(css: string): Rule[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const found: Rule[] = [];
  const stack: string[] = [];
  let start = 0;
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === "{") {
      const prelude = text.slice(start, i).trim();
      const close = text.indexOf("}", i);
      const nextOpen = text.indexOf("{", i + 1);
      if (!prelude.startsWith("@") && (nextOpen === -1 || close < nextOpen)) {
        found.push({
          selectors: prelude.split(",").map((s) => s.trim()),
          body: text.slice(i + 1, close),
          context: [...stack],
        });
        i = close;
      } else {
        stack.push(prelude);
      }
      start = i + 1;
    } else if (text[i] === "}") {
      stack.pop();
      start = i + 1;
    } else if (text[i] === ";" && stack.length === 0) {
      start = i + 1;
    }
  }
  return found;
}

const css = await readFile(path.join(ROOT, "docs/styles.css"), "utf8");
const all = rules(css);
const plain = (r: Rule) => !r.context.some((c) => /forced-colors|print/.test(c));
const ruleFor = (selector: string, filter: (r: Rule) => boolean = () => true) =>
  all.filter((r) => r.selectors.includes(selector) && filter(r));

const UNDERLINE_ROWS = [
  ".category-tabs",
  ".catalog-tabs",
  ".story-tabs",
  ".cite-tabs",
  ".catalog-snippet-tabs",
];
const UNDERLINE_TABS = [
  ".vzp-tab",
  ".catalog-tab",
  ".story-step-btn",
  ".cite-tab",
  ".catalog-snippet-tab",
];

test("underline tab rows draw their baseline inside, so the selected underline keeps both pixels", () => {
  for (const row of UNDERLINE_ROWS) {
    const screen = ruleFor(row, plain);
    assert.ok(screen.length, `no rule for ${row}`);
    assert.ok(
      screen.some((r) => /box-shadow:\s*inset 0 -1px 0 var\(--rule\)/.test(r.body)),
      `${row} needs the inset baseline`
    );
    for (const r of screen)
      assert.doesNotMatch(r.body, /border-bottom\s*:/, `${row} must not use a border baseline`);
    // Forced colors drop box-shadow; the baseline returns there as a border.
    assert.ok(
      ruleFor(row, (r) => r.context.some((c) => /forced-colors/.test(c))).some((r) =>
        /border-bottom:\s*1px solid CanvasText/.test(r.body)
      ),
      `${row} has no forced-colors baseline`
    );
  }
  for (const tab of UNDERLINE_TABS) {
    for (const r of ruleFor(tab))
      assert.doesNotMatch(r.body, /margin-bottom:\s*-/, `${tab} is pulled into the clip`);
  }
});

test("topic chips wrap on every width and stay put only where one row fits", () => {
  const row = ruleFor(".chart-tabs", (r) => r.context.length === 0);
  assert.equal(row.length, 1);
  assert.match(row[0]?.body ?? "", /flex-wrap:\s*wrap/);
  for (const r of ruleFor(".chart-tabs")) assert.doesNotMatch(r.body, /overflow-x\s*:/);
  const sticky = ruleFor(".chart-tabs").filter((r) => /position:\s*sticky/.test(r.body));
  assert.equal(sticky.length, 1, "one sticky rule for the chips");
  assert.deepEqual(sticky[0]?.context, ["@media (min-width: 1180px)"]);
});

test("a topic chip keeps one weight in every state, so selecting it never reflows the row", () => {
  const base = ruleFor(".chart-tab", (r) => r.context.length === 0);
  assert.equal(base.length, 1);
  assert.match(base[0]?.body ?? "", /font-weight:\s*600/);
  const states = all.filter((r) => r.selectors.some((s) => /^\.chart-tab[:[]/.test(s)));
  assert.ok(states.length >= 2, "hover and selected rules exist");
  for (const r of states) assert.doesNotMatch(r.body, /font-weight\s*:/, r.selectors.join(", "));
  for (const r of ruleFor(".chart-tab", plain)) {
    for (const [, weight] of r.body.matchAll(/font-weight:\s*([^;]+)/g))
      assert.equal(weight?.trim(), "600");
  }
});
