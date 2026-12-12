// On screen the wide tables scroll sideways; paper cannot, so the print stylesheet must undo the
// scroll clip or the right-hand columns are cut off in every PDF.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";

const ROOT = path.resolve(import.meta.dirname, "..", "..");

/** Returns the body of the first `@media print` block, matching nested braces. */
function printBlock(css: string): string {
  const head = /@media print\s*\{/.exec(css);
  assert.ok(head, "missing @media print");
  const open = head.index + head[0].length;
  let depth = 1;
  for (let i = open; i < css.length; i += 1) {
    if (css[i] === "{") depth += 1;
    if (css[i] === "}") depth -= 1;
    if (depth === 0) return css.slice(open, i);
  }
  throw new Error("unclosed @media print");
}

/** Declarations of a top-level rule in the block whose selector is exactly `selector`. */
function declarations(block: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const rule = new RegExp(`(?:^|[;}/])\\s*${escaped}\\s*\\{([^}]*)\\}`).exec(block);
  assert.ok(rule, `@media print has no rule for ${selector}`);
  return rule[1] ?? "";
}

test("printed tables show every column, repeat their header text and keep rows whole", async () => {
  const block = printBlock(await readFile(path.join(ROOT, "docs/styles.css"), "utf8"));
  assert.match(declarations(block, ".table-wrap"), /overflow:\s*visible/);
  assert.match(declarations(block, ".scroll-hint"), /display:\s*none/);
  assert.match(declarations(block, "th,\n  td"), /position:\s*static/);
  assert.match(declarations(block, "tr"), /break-inside:\s*avoid/);
  // Any other display leaves the label out of the header row repeated on later pages.
  assert.match(declarations(block, ".sort-btn"), /display:\s*contents/);
  assert.match(declarations(block, ".sort-btn::after"), /content:\s*none/);
});
