// Unit & NRPZS parity tests for the 5 guaranteed ČDS care networks (`src/cds-networks.ts`, #242).
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import {
  aggregateCdsNetworksFromNrpzs,
  buildCdsNetworksSummary,
  CDS_NETWORK_PAGES,
  countCdsPageCards,
} from "../src/cds-networks.ts";
import { CdsRegionNetworkRowSchema } from "../src/contracts.ts";

const ROOT = process.cwd();

test("countCdsPageCards counts Detail pracoviště markers accurately and ignores surrounding HTML", () => {
  assert.equal(countCdsPageCards("<html><body><h1>Prázdná stránka</h1></body></html>"), 0);
  assert.equal(
    countCdsPageCards(
      '<div class="np-card"><a href="/pracoviste/a/">Detail pracoviště</a></div>' +
        '<div class="np-card"><a href="/pracoviste/b/">Detail&nbsp;pracoviště</a></div>'
    ),
    1 // &nbsp; is non-whitespace in raw HTML; live diab.cz uses literal space "Detail pracoviště"
  );
  assert.equal(
    countCdsPageCards(
      '<a href="/pracoviste/a/">Detail pracoviště</a><a href="/pracoviste/b/">Detail pracoviště</a>'
    ),
    2
  );
});

test("buildCdsNetworksSummary produces exact 14-region totals, deduplicates duplicate diab.cz cards, and passes Zod contract", () => {
  const summary = buildCdsNetworksSummary();
  assert.equal(summary.rows.length, 14);
  for (const row of summary.rows) {
    CdsRegionNetworkRowSchema.parse(row);
  }

  const sum = (k: keyof (typeof summary.rows)[number]) =>
    summary.rows.reduce((acc, r) => acc + Number(r[k]), 0);

  assert.equal(sum("adult_centres"), 20);
  assert.equal(sum("paediatric_centres"), 6);
  assert.equal(sum("total_centres"), 26);
  assert.equal(sum("podiatry_sites"), 45);
  assert.equal(sum("education_sites"), 46); // 47 cards minus 1 Jihlava duplicate
  assert.equal(sum("psychology_sites"), 29); // 30 cards minus 1 Ústí nad Labem duplicate
  assert.equal(sum("psychology_paediatric_sites"), 7);
  assert.equal(sum("nutrition_sites"), 11);
  assert.equal(summary.institutionalSiteNetworks.length, 69);

  // Verify regional white spots documented in GAPS.md and Chart 22.
  const zeroPsych = summary.rows.filter((r) => r.psychology_sites === 0).map((r) => r.region_code);
  assert.deepEqual(zeroPsych, ["CZ031", "CZ041", "CZ053"]);
  const withNutrition = summary.rows.filter((r) => r.nutrition_sites > 0).length;
  assert.equal(withNutrition, 6);
});

test("src/cds-networks-data.ts contains zero personal emails or academic physician titles and matches real NRPZS when cached", async () => {
  const srcText = await readFile(path.join(ROOT, "src", "cds-networks-data.ts"), "utf8");
  assert.equal(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(srcText), false);
  assert.equal(/\b(?:MUDr|PhDr|MDDr|RNDr|Mgr|prof|doc)\./i.test(srcText), false);
  assert.equal(CDS_NETWORK_PAGES.length, 5);

  const rawNrpzs = path.join(ROOT, ".local", "raw", "uzis-nr-01-06.csv");
  if (existsSync(rawNrpzs)) {
    const verified = await aggregateCdsNetworksFromNrpzs(rawNrpzs);
    assert.deepEqual(verified, buildCdsNetworksSummary());
  }

  // Tampered NRPZS entry must fail fast.
  const badIndex = new Map([
    [
      "154093",
      {
        ico: "99999999",
        regionCode: "CZ063",
        districtCode: "CZ0632",
        institutional: true,
      },
    ],
  ]);
  assert.throws(() => buildCdsNetworksSummary(badIndex), /NRPZS neshoda/);
});
