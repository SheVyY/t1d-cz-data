// The snapshot date line is in the page HTML so the header keeps its height when app.js loads
// provenance.json. If the HTML and provenance disagree, the line changes after load and the page jumps.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import {
  listDocsHtml,
  pageLang,
  readMetaDate,
  snapshotLabel,
  syncMetaDate,
} from "../../src/meta-date-sync.ts";

const ROOT = process.cwd();

test("every page shows the snapshot date from provenance.json before scripts run", async () => {
  const prov = JSON.parse(
    await readFile(path.join(ROOT, "data/processed/provenance.json"), "utf8")
  ) as { generatedAt: string };
  const stale: string[] = [];
  let pages = 0;
  for (const rel of await listDocsHtml(ROOT)) {
    const text = readMetaDate(await readFile(path.join(ROOT, rel), "utf8"));
    if (text === null) continue;
    pages += 1;
    const expected = snapshotLabel(prov.generatedAt, pageLang(rel));
    if (text !== expected) stale.push(`${rel}: "${text}" (expected "${expected}")`);
  }
  assert.ok(pages >= 8, `expected the date line on CS and EN pages, found ${pages}`);
  assert.deepEqual(stale, [], "run `pnpm sync:docs`");
});

test("source-provenance.mjs writes the same wording as the HTML, so confirming the date changes nothing", async () => {
  const script = await readFile(path.join(ROOT, "docs/source-provenance.mjs"), "utf8");
  const day = "${prov.generatedAt.slice(0, 10)}";
  for (const lang of ["cs", "en"] as const) {
    const template = "`" + snapshotLabel("2000-01-01", lang).replace("2000-01-01", day) + "`";
    assert.ok(script.includes(template), `source-provenance.mjs no longer writes ${template}`);
  }
});

test("syncMetaDate replaces only the date line, including a line split by the formatter", () => {
  const html = `<p><span id="meta-date"\n  >Updated from registers</span\n  > · CC BY 4.0</p>`;
  const next = syncMetaDate(html, "2026-12-01T06:05:59.000Z", "en");
  assert.equal(readMetaDate(next), "Data snapshot: 2026-12-01");
  assert.ok(next.endsWith(" · CC BY 4.0</p>"));
  assert.equal(syncMetaDate("<p>no line</p>", "2026-12-01", "cs"), "<p>no line</p>");
  assert.equal(readMetaDate("<p>no line</p>"), null);
});

test("snapshotLabel follows the page language and rejects a broken timestamp", () => {
  assert.equal(
    snapshotLabel("2026-12-01T06:05:59.000Z", pageLang("docs/okresy.html")),
    "Data k: 2026-12-01"
  );
  assert.equal(pageLang("docs/en/districts.html"), "en");
  assert.throws(() => snapshotLabel("unknown", "cs"), /Invalid generatedAt/);
});
