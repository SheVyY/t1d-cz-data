// Unit & NRPZS parity tests for the 5 guaranteed ČDS care networks (`src/cds-networks.ts`, #242).
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { CDS_CENTRES, CDS_LIST_VERIFIED_AT } from "../../src/cds-centres.ts";
import {
  aggregateCdsNetworksFromNrpzs,
  buildCdsNetworksSummary,
  CDS_NETWORK_PAGES,
  countCdsPageCards,
} from "../../src/cds-networks.ts";
import { CdsRegionNetworkRowSchema } from "../../src/contracts.ts";
import { DATASET_SCHEMAS } from "../../src/schemas.ts";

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
  assert.equal(sum("education_sites"), 46); // 48 cards minus the Jihlava and České Budějovice duplicates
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

test("CDS_CENTRES adult/paediatric counts match CDS_NETWORK_PAGES, legal-and-facts, schemas, README, METHODOLOGY, and docs (#39)", async () => {
  const adult = CDS_CENTRES.filter((c) => c.group === "adult").length;
  const paediatric = CDS_CENTRES.filter((c) => c.group === "paediatric").length;
  const total = CDS_CENTRES.length;
  assert.equal(adult + paediatric, total);
  assert.match(CDS_LIST_VERIFIED_AT, /^\d{4}-\d{2}-\d{2}$/);

  const centresPage = CDS_NETWORK_PAGES.find((p) => p.id === "centres");
  assert.ok(centresPage, "centres page missing from CDS_NETWORK_PAGES");
  assert.equal(centresPage.expectedCardCount, total);

  const legalFacts = JSON.parse(
    await readFile(path.join(ROOT, "legal-and-facts.json"), "utf8")
  ) as { externalFacts: Array<{ id: string; claimSummary: string }> };
  const centresFact = legalFacts.externalFacts.find((f) => f.id === "cds-centres-list");
  assert.ok(centresFact, "cds-centres-list missing from legal-and-facts.json");
  assert.ok(
    centresFact.claimSummary.includes(`${adult} dospělých + ${paediatric} dětských`),
    `legal-and-facts.json cds-centres-list drifted: ${centresFact.claimSummary}`
  );

  const siteTypeSpec = DATASET_SCHEMAS.find(
    (s) => s.name === "t1d-device-prescribing-by-site-type"
  );
  const networksSpec = DATASET_SCHEMAS.find((s) => s.name === "t1d-cds-networks-by-region");
  assert.ok(siteTypeSpec?.methodologyNoteCs.includes(`${total} diabetologických center ČDS`));
  assert.ok(networksSpec?.descriptionCs.includes(`${adult} dospělých + ${paediatric} dětských`));
  assert.ok(networksSpec?.methodologyNoteCs.includes(`všech ${adult} karet`));

  const [methodology, readmeCs, readmeEn, indexCs, indexEn] = await Promise.all([
    readFile(path.join(ROOT, "METHODOLOGY.md"), "utf8"),
    readFile(path.join(ROOT, "README.md"), "utf8"),
    readFile(path.join(ROOT, "README.en.md"), "utf8"),
    readFile(path.join(ROOT, "docs/index.html"), "utf8"),
    readFile(path.join(ROOT, "docs/en/index.html"), "utf8"),
  ]);

  assert.ok(methodology.includes(`${total} center`) && methodology.includes(`${adult} dospělých`));
  assert.ok(readmeCs.includes(`${adult} dospělých a ${paediatric} dětských`));
  assert.ok(readmeEn.includes(`${adult} adult & ${paediatric} tertiary pediatric`));
  assert.ok(
    indexCs.includes(`${adult} dospělých + ${paediatric}`) &&
      indexCs.includes(`${adult} dospělých a ${paediatric}`)
  );
  assert.ok(indexEn.includes(`${adult} adult + ${paediatric} tertiary pediatric`));
  for (const [label, text] of [
    ["METHODOLOGY.md", methodology],
    ["README.md", readmeCs],
    ["README.en.md", readmeEn],
    ["docs/index.html", indexCs],
    ["docs/en/index.html", indexEn],
  ] as const) {
    assert.doesNotMatch(
      text,
      /\b27\s+(?:diabetologických\s+center|center\s+ČDS|akreditovaných\s+center|centers?\s+ČDS)/i,
      `${label} still cites stale 27 ČDS centres`
    );
  }
});
