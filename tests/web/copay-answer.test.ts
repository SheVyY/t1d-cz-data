// The copay sentence is in the devices page HTML so the page does not jump when app.js fills it.
// If the HTML and the VZP catalog disagree, the sentence changes after load and moves the page.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { cgmCopayAnswer, summarizeCgmAnnualCopay } from "../../docs/cgm-copay-summary.mjs";
import type { VzpDeviceRow } from "../../docs/explorer-logic.mjs";
import { copayAnswerHtml, readCopayAnswer, syncCopayAnswer } from "../../src/copay-answer-sync.ts";
import { listDocsHtml, pageLang } from "../../src/meta-date-sync.ts";

const ROOT = process.cwd();
const loadRows = async () =>
  (
    JSON.parse(
      await readFile(path.join(ROOT, "data/processed/vzp-diabetes-devices.json"), "utf8")
    ) as { rows: VzpDeviceRow[] }
  ).rows;

test("the devices pages show the copay answer from the VZP catalog before scripts run", async () => {
  const rows = await loadRows();
  const withSlot: string[] = [];
  const stale: string[] = [];
  for (const rel of await listDocsHtml(ROOT)) {
    const html = await readFile(path.join(ROOT, rel), "utf8");
    if (readCopayAnswer(html) === null) continue;
    withSlot.push(rel);
    if (syncCopayAnswer(html, rows, pageLang(rel)) !== html) stale.push(rel);
  }
  assert.deepEqual(withSlot.sort(), ["docs/en/devices.html", "docs/pomucky.html"]);
  assert.deepEqual(stale, [], "run `pnpm sync:docs` to write the current copay answer");
});

test("syncCopayAnswer writes the same parts the browser renders, once", async () => {
  const rows = await loadRows();
  const page = `<main><p class="coverage-answer" data-cgm-copay-answer>
        <strong>Fallback.</strong> Old text.</p><p>Other</p></main>`;
  const synced = syncCopayAnswer(page, rows, "cs");
  const parts = cgmCopayAnswer(summarizeCgmAnnualCopay(rows), "cs");
  assert.ok(parts, "the real catalog yields an answer");
  assert.ok(synced.includes(`<strong>${parts.lead}</strong> ${parts.body} ${parts.before}<a`));
  assert.ok(synced.includes(`<a href="#cgm-kalkulacka">${parts.link}</a>${parts.after}</p>`));
  assert.ok(synced.endsWith("<p>Other</p></main>"), "only the answer paragraph changes");
  assert.equal(syncCopayAnswer(synced, rows, "cs"), synced, "idempotent");

  // The formatter wraps the paragraph and moves whitespace into the tags; that is not a change.
  const wrapped = synced
    .replace("<strong>", "<strong\n          >")
    .replace("</strong>", "</strong\n        >\n       ")
    .replace(` ${parts.before}`, `\n        ${parts.before}`);
  assert.equal(syncCopayAnswer(wrapped, rows, "cs"), wrapped);
});

test("syncCopayAnswer leaves pages without the slot and keeps the fallback for an empty catalog", async () => {
  const rows = await loadRows();
  const other = "<main><p>No answer here.</p></main>";
  assert.equal(syncCopayAnswer(other, rows, "en"), other);
  const fallback = "<p data-cgm-copay-answer><strong>Static.</strong></p>";
  assert.equal(syncCopayAnswer(fallback, [], "cs"), fallback);
  assert.equal(copayAnswerHtml([], "en"), null);
  // A plain space where the catalog gives a no-break space ("1 012") is a real difference.
  const synced = syncCopayAnswer(fallback, rows, "cs");
  assert.match(synced, / /);
  const plain = synced.replace(/ /g, " ");
  assert.equal(syncCopayAnswer(plain, rows, "cs"), synced);
});
