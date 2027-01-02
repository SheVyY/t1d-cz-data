import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { classifyNrpzsSite } from "../../src/clinics.ts";
import { REVIEWED_CLINICS, RUIAN_POSITIONS } from "../../src/clinics-reviewed.ts";

const [reviewed] = [...REVIEWED_CLINICS.keys()];
const GP = "Samostatná ordinace všeobecného praktického lékaře";

test("a reviewed site skips the type and name rule, never the specialty test", () => {
  const field = "endokrinologie a diabetologie";
  assert.equal(classifyNrpzsSite(field, "Léčebna", GP).include, false);
  assert.equal(classifyNrpzsSite(field, "Léčebna", GP, "not-reviewed").include, false);
  assert.deepEqual(classifyNrpzsSite(field, "Léčebna", GP, reviewed), {
    include: true,
    adult: true,
    paediatric: false,
  });
  // The day the register drops the specialty, the site leaves the dataset by itself.
  assert.equal(classifyNrpzsSite("vnitřní lékařství", "Léčebna", GP, reviewed).include, false);
});

test("every reviewed site has a dated source and no doctor's name in its address", () => {
  for (const [id, { source, read }] of REVIEWED_CLINICS) {
    assert.match(id, /^\d+$/);
    assert.match(read, /^\d{4}-\d{2}-\d{2}$/);
    if (source) assert.match(source, /^https:\/\/(?!.*(?:mudr|doktor))/i, id);
  }
});

test("the texts quote the size of the reviewed list", async () => {
  const text = (file: string) => readFile(new URL(`../../${file}`, import.meta.url), "utf8");
  const size = REVIEWED_CLINICS.size;
  for (const [file, quote] of [
    ["METHODOLOGY.md", `Přidáváme proto \`${size}\` pracovišť`],
    ["docs/index.html", `Zůstává ${size} takových`],
    ["visualizations/05-clinics-by-region.vl.json", `kromě ${size} ověřených`],
    ["visualizations/en/05-clinics-by-region.vl.json", `except ${size} checked`],
  ] as const) {
    assert.ok((await text(file)).replace(/\s+/g, " ").includes(quote), `${file}: ${quote}`);
  }
});

// A line that no longer changes anything is a leftover to delete.
test("published sites use the reviewed positions and every site has one", async () => {
  const file = JSON.parse(
    await readFile(new URL("../../data/processed/t1d-clinics-sites.json", import.meta.url), "utf8")
  ) as { rows: { site_id: string; lat: number | null; lon: number | null }[] };
  const byId = new Map(file.rows.map((row) => [row.site_id, row]));
  for (const [id, at] of RUIAN_POSITIONS) {
    const row = byId.get(id);
    assert.ok(row, `${id} is not published any more`);
    assert.ok(Math.abs(row.lat! - at.lat) < 0.01 && Math.abs(row.lon! - at.lon) < 0.01, id);
  }
  const published = [...REVIEWED_CLINICS.keys()].filter((id) => byId.has(id));
  assert.ok(published.length > 0, "no reviewed site reached the published list");
});
