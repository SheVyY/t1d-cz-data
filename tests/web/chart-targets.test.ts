// The actions under each chart (CSV, PNG, SVG, Citovat…) stay easy to hit (#60): every action is a
// link or button the size rules reach, at least 24 px for a mouse (WCAG 2.5.8) and 44 px for touch.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const ACTIONS = '<span class="chart-actions">';
const TOUCH_MEDIA = "@media (max-width: 1199px), (any-pointer: coarse)";

interface Rule {
  media: string;
  selectors: string[];
  decls: Map<string, string>;
}

// Plain rules with the @media they sit in; enough for styles.css, which nests one level at most.
function cssRules(css: string): Rule[] {
  const rules: Rule[] = [];
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  let media = "";
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === "{") {
      const prelude = text.slice(start, i).trim();
      if (prelude.startsWith("@")) {
        media = prelude;
        depth += 1;
        start = i + 1;
        continue;
      }
      const end = text.indexOf("}", i);
      const decls = new Map<string, string>();
      for (const decl of text.slice(i + 1, end).split(";")) {
        const colon = decl.indexOf(":");
        if (colon > 0) decls.set(decl.slice(0, colon).trim(), decl.slice(colon + 1).trim());
      }
      rules.push({
        media: depth ? media : "",
        selectors: prelude.split(",").map((s) => s.trim()),
        decls,
      });
      i = end;
      start = end + 1;
    } else if (text[i] === "}") {
      depth -= 1;
      media = "";
      start = i + 1;
    }
  }
  return rules;
}

function px(rules: Rule[], media: string, selector: string, prop: string): number {
  const values = rules
    .filter((r) => r.media === media && r.selectors.includes(selector) && r.decls.has(prop))
    .map((r) => Number.parseFloat(r.decls.get(prop)!));
  assert.ok(values.length, `${selector} has no ${prop} in ${media || "the base styles"}`);
  return values.at(-1)!;
}

test("every chart action is a link or a button straight inside the action row", async () => {
  for (const page of ["docs/index.html", "docs/en/index.html"]) {
    const html = await readFile(path.join(ROOT, page), "utf8");
    const rows = html
      .split(ACTIONS)
      .slice(1)
      .map((b) => b.slice(0, b.indexOf("</span>")));
    assert.ok(rows.length >= 20, `${page}: found ${rows.length} action rows`);
    for (const row of rows) {
      const tags = [...row.matchAll(/<(\w+)[\s>]/g)].map((m) => m[1]);
      assert.ok(tags.length >= 4, `${page}: an action row with ${tags.length} actions`);
      assert.deepEqual(
        tags.filter((t) => t !== "a" && t !== "button"),
        [],
        `${page}: only links and buttons, so the size rules below reach each action`
      );
    }
  }
});

test("chart actions are at least 24 px for a mouse and 44 px for a finger", async () => {
  const rules = cssRules(await readFile(path.join(ROOT, "docs/styles.css"), "utf8"));
  for (const selector of [".chart-actions a", ".chart-actions button"]) {
    assert.ok(px(rules, "", selector, "min-height") >= 24, `${selector}: mouse target`);
    assert.ok(px(rules, TOUCH_MEDIA, selector, "min-height") >= 44, `${selector}: touch height`);
    assert.ok(px(rules, TOUCH_MEDIA, selector, "min-width") >= 44, `${selector}: touch width`);
  }
});

test("the rule reader keeps each rule's @media and skips comments", () => {
  const rules = cssRules(
    "/* a { min-height: 1px } */ a, b { min-height: 24px; color: red }\n" +
      "@media (x) { a { min-height: 44px } }\nc { min-height: 2px }"
  );
  assert.equal(px(rules, "", "b", "min-height"), 24);
  assert.equal(px(rules, "@media (x)", "a", "min-height"), 44);
  assert.equal(px(rules, "", "c", "min-height"), 2);
  assert.throws(() => px(rules, "", "d", "min-height"), /d has no min-height/);
});
