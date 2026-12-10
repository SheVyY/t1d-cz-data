// Offline verification of legal citations, manifest integrity, and truth-checker logic:
// 1) Guarantees every Czech statute / GDPR citation across reader docs is hyperlinked and registered in legal-and-facts.json.
// 2) Negative & boundary tests for e-sbirka.cz / HTML content validators so broken laws, missing sections, or soft-404s always fail.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import {
  extractCitedLegalUrls,
  findUnlinkedStatuteCitations,
  stripHtml,
  validateEsbirkaResponse,
  validateHtmlContentClaim,
  type LegalAndFactsManifest,
} from "../../src/legal-verify.ts";

const ROOT = process.cwd();

const READER_DOCS = [
  "LEGAL.md",
  "METHODOLOGY.md",
  "DATA_CARD.md",
  "SOURCES.md",
  "GAPS.md",
  "GLOSSARY.md",
  "DATA_CHANGELOG.md",
  "README.md",
  "README.en.md",
  "DATA_CARD.en.md",
  "LEGAL.en.md",
  "GLOSSARY.en.md",
  "CONTRIBUTING.en.md",
  "docs/pro-lekare.md",
  "docs/en/for-clinicians.md",
  "docs/pro-novinare.md",
  "docs/en/for-journalists.md",
  "docs/index.html",
  "docs/pomucky.html",
  "docs/okresy.html",
  "docs/metodika.html",
  "docs/en/index.html",
  "docs/en/devices.html",
  "docs/en/districts.html",
  "docs/en/methodology.html",
];

test("every legal citation across reader docs is hyperlinked and registered in legal-and-facts.json", async () => {
  const manifest = JSON.parse(
    await readFile(path.join(ROOT, "legal-and-facts.json"), "utf8")
  ) as LegalAndFactsManifest;

  assert.ok(manifest.statutes.length >= 8, "expected >= 8 registered statutes/regulations");
  assert.ok(manifest.externalFacts.length >= 7, "expected >= 7 registered external fact sources");

  const registeredUrls = new Set(manifest.statutes.map((s) => s.url));
  assert.equal(registeredUrls.size, manifest.statutes.length, "duplicate statute URLs in manifest");

  for (const s of manifest.statutes) {
    assert.match(s.url, /^https:\/\/(?:e-sbirka\.gov\.cz\/sb\/|eur-lex\.europa\.eu\/eli\/)/);
    assert.ok(
      s.requiredContentPatterns.length >= 1,
      `statute ${s.id} must define >= 1 content truth pattern`
    );
    if (s.eSbirkaPath) {
      assert.ok(
        s.requiredSections.length >= 1,
        `e-sbirka statute ${s.id} must list >= 1 required section`
      );
    }
  }

  const unlinked: string[] = [];
  const unregisteredUrls: string[] = [];
  let totalLinksChecked = 0;

  for (const rel of READER_DOCS) {
    const content = await readFile(path.join(ROOT, rel), "utf8");
    unlinked.push(...findUnlinkedStatuteCitations(content, rel));
    for (const url of extractCitedLegalUrls(content)) {
      totalLinksChecked += 1;
      if (!registeredUrls.has(url)) {
        unregisteredUrls.push(`${rel}: ${url} is missing from legal-and-facts.json`);
      }
    }
  }

  assert.deepEqual(unlinked, [], `Found unlinked legal citations:\n${unlinked.join("\n")}`);
  assert.deepEqual(
    unregisteredUrls,
    [],
    `Found unregistered legal URLs:\n${unregisteredUrls.join("\n")}`
  );
  assert.ok(
    totalLinksChecked >= 15,
    `expected >= 15 legal links verified, got ${totalLinksChecked}`
  );

  // Regression guard: ensure Act 372/2011 Sb. cites sec. 72(1)(b) & Annex 1 (never wrong sec. 75-76 for NDR/NRHOSP).
  const legalMd = await readFile(path.join(ROOT, "LEGAL.md"), "utf8");
  assert.match(legalMd, /§ 72 odst\. 1 písm\. b\)/);
  assert.doesNotMatch(legalMd, /§§ 75–76\s*\(národní zdravotní registry/);

  // Ensure scheduled live source-truth verification workflow is hardened and invokes pnpm verify:sources.
  const verifyWf = await readFile(
    path.join(ROOT, ".github", "workflows", "verify-sources.yml"),
    "utf8"
  );
  assert.match(verifyWf, /^permissions:\s*\{\}/m);
  assert.match(verifyWf, /actions\/checkout@[a-f0-9]{40}/);
  assert.match(verifyWf, /pnpm verify:sources/);
});

test("legal-verify helpers catch unlinked citations, repealed acts, missing sections, changed figures, and soft-404 pages", () => {
  // 1. Unlinked vs. linked citations
  assert.equal(
    findUnlinkedStatuteCitations(
      "Podle [zákona č. 288/2025 Sb.](https://e-sbirka.gov.cz/sb/2025/288) a [GDPR (2016/679)](https://eur-lex.europa.eu/eli/reg/2016/679/oj).",
      "ok.md"
    ).length,
    0
  );
  const badCitations = findUnlinkedStatuteCitations(
    "```md\n288/2025 Sb.\n```\nHolá citace zákona č. 288/2025 Sb. bez odkazu a 2016/679.",
    "bad.md"
  );
  assert.equal(badCitations.length, 2);
  assert.ok(badCitations[0]!.startsWith("bad.md:4:"), `expected line 4, got ${badCitations[0]}`);

  // 2. e-sbirka validator positive + negative cases
  const spec = {
    id: "cz-288-2025",
    citation: "Zákon č. 288/2025 Sb.",
    url: "https://e-sbirka.gov.cz/sb/2025/288",
    eSbirkaPath: "/sb/2025/288",
    lastVerifiedEffectiveFrom: "2026-01-01",
    expectedTitlePattern: "288/2025 Sb\\..*kategorizaci",
    requiredSections: ["1"],
    requiredContentPatterns: ["32\\.530,21 Kč / 1 rok"],
    claimSummary: "test",
  };

  const pass = validateEsbirkaResponse(
    spec,
    {
      typZneni: "AKTUALNI",
      datumUcinnostiZneniOd: "2026-01-01",
      uplnaCitace: "Zákon č. 288/2025 Sb., o kategorizaci zdravotnických prostředků",
    },
    ["§ 1", "05.02.04.02 32.530,21 Kč / 1 rok"]
  );
  assert.equal(pass.ok, true);
  assert.equal(pass.warnings.length, 0);

  const amended = validateEsbirkaResponse(
    spec,
    {
      typZneni: "AKTUALNI",
      datumUcinnostiZneniOd: "2027-01-01",
      uplnaCitace: "Zákon č. 288/2025 Sb., o kategorizaci zdravotnických prostředků",
    },
    ["§ 1", "05.02.04.02 32.530,21 Kč / 1 rok"]
  );
  assert.equal(amended.ok, true);
  assert.equal(amended.warnings.length, 1);

  const broken = validateEsbirkaResponse(
    spec,
    {
      typZneni: "ZRUSENE",
      datumUcinnostiZneniOd: "2026-01-01",
      uplnaCitace: "Jiný předpis",
    },
    ["§ 2", "limit změněn na 40.000,00 Kč"]
  );
  assert.equal(broken.ok, false);
  assert.equal(broken.errors.length, 4);

  // 3. Soft-404 HTML page (HTTP 200 without expected text) must fail
  const soft404 = validateHtmlContentClaim(
    { id: "ikem", requiredContentPatterns: ["DiaPanther", "4\\s*800"] },
    200,
    "<html><body>Stránka nebyla nalezena</body></html>"
  );
  assert.equal(soft404.ok, false);
  assert.equal(soft404.errors.length, 2);

  const wafChallenge = validateHtmlContentClaim(
    { id: "eu-gdpr-2016-679", requiredContentPatterns: ["Article 89"] },
    202,
    ""
  );
  assert.equal(wafChallenge.ok, true);
  assert.equal(wafChallenge.warnings.length, 1);

  assert.equal(
    stripHtml(
      "<style>.x{}</style ><script type='text/javascript'>alert(1)</script ><p>&sect;&nbsp;73</p>"
    ),
    "§ 73"
  );
  assert.equal(stripHtml("<p>OK</p><script>unterminated"), "OK");
  assert.equal(stripHtml("<p>OK</p><style>unterminated"), "OK");
  assert.equal(stripHtml("<p>OK</p><broken"), "OK");
});

test("NZIP catalogue links in legal-and-facts.json equal the landing pages in sources.json", async () => {
  // One link per catalogue card: a second, hand-typed spelling of the NR-04-30 link once returned
  // 404 in `pnpm verify:sources` while the link in sources.json worked.
  const manifest = JSON.parse(
    await readFile(path.join(ROOT, "legal-and-facts.json"), "utf8")
  ) as LegalAndFactsManifest;
  const catalog = JSON.parse(await readFile(path.join(ROOT, "sources.json"), "utf8")) as {
    sources: Array<{ id: string; landingPageUrl?: string }>;
  };
  let checked = 0;
  for (const fact of manifest.externalFacts) {
    const m = /^nzip-(nr-\d{2}-\d{2})$/.exec(fact.id);
    if (!m) continue;
    const source = catalog.sources.find((s) => s.id === `uzis-${m[1]}`);
    assert.ok(source?.landingPageUrl, `sources.json has no landingPageUrl for uzis-${m[1]}`);
    assert.equal(fact.url, source.landingPageUrl, `${fact.id} link differs from sources.json`);
    checked += 1;
  }
  assert.ok(checked >= 4, `expected >= 4 NZIP catalogue links, checked ${checked}`);
});

// Reusers copy attribution from these three files, so every source in sources.json must be named
// in each. A new source fails here until creditKeys() says how it is credited.
function creditKeys(id: string): string[] {
  const uzis = /^uzis-(nr-\d{2}-\d{2})/.exec(id);
  if (uzis) return [uzis[1]!.toUpperCase()];
  if (id === "csu-oby02d") return ["OBY02D"];
  if (id === "csu-oby04bcr") return ["OBY04BCR"];
  if (id.startsWith("vzp-pzt-")) return ["VZP ČR", "skupina 05"];
  if (id === "sukl-erecept-vydej") return ["SÚKL", "eRecept"];
  if (id === "sukl-dlp") return ["SÚKL", "DLP"];
  throw new Error(`${id}: add how this source is credited to creditKeys()`);
}

test("every source in sources.json is credited in data/LICENSE.md, CITATION.cff and .zenodo.json", async () => {
  const catalog = JSON.parse(await readFile(path.join(ROOT, "sources.json"), "utf8")) as {
    sources: Array<{ id: string }>;
  };
  const files = ["data/LICENSE.md", "CITATION.cff", ".zenodo.json"];
  const texts = await Promise.all(files.map((f) => readFile(path.join(ROOT, f), "utf8")));
  const missing: string[] = [];
  for (const { id } of catalog.sources) {
    for (const key of creditKeys(id)) {
      files.forEach((file, i) => {
        if (!texts[i]!.includes(key)) missing.push(`${file} lacks "${key}" (${id})`);
      });
    }
  }
  assert.ok(catalog.sources.length >= 20, `expected >= 20 sources, got ${catalog.sources.length}`);
  assert.deepEqual(missing, []);
});

test("six-table SDC exemption states review date and review triggers in CZ/EN LEGAL and DATA_CARD (#37)", async () => {
  for (const rel of ["LEGAL.md", "DATA_CARD.md"]) {
    const text = await readFile(path.join(ROOT, rel), "utf8");
    assert.match(text, /Poslední posouzení výjimky:\s*\*\*\d{4}-\d{2}-\d{2}\*\*/, rel);
    assert.match(text, /NR-04-82.*NR-04-80.*licenc.*pravidel zveřejňování ÚZIS/i, rel);
  }
  for (const rel of ["LEGAL.en.md", "DATA_CARD.en.md"]) {
    const text = await readFile(path.join(ROOT, rel), "utf8");
    assert.match(text, /Last reviewed:\s*\*\*\d{4}-\d{2}-\d{2}\*\*/, rel);
    assert.match(text, /NR-04-82.*NR-04-80.*license.*publication rules/i, rel);
  }
});

test("GDPR Art. 14 archiving, categories, recipients, removal steps, and CSVW dc:rights contact stay aligned (#38)", async () => {
  const legalCs = await readFile(path.join(ROOT, "LEGAL.md"), "utf8");
  const legalEn = await readFile(path.join(ROOT, "LEGAL.en.md"), "utf8");

  assert.doesNotMatch(legalCs, /bez archivace osobních profilů/i);
  assert.doesNotMatch(legalEn, /no archive of personal profiles/i);
  assert.match(legalCs, /kategorie údajů/i);
  assert.match(legalCs, /příjemci údajů/i);
  assert.match(legalCs, /historii Gitu.*GitHubu.*Zenodo/i);
  assert.match(legalEn, /categories of data/i);
  assert.match(legalEn, /recipients/i);
  assert.match(legalEn, /Git history.*GitHub Releases.*Zenodo/i);

  const clinicsCsvw = JSON.parse(
    await readFile(path.join(ROOT, "data/processed/t1d-clinics-sites.csv-metadata.json"), "utf8")
  ) as { "dc:rights"?: string };
  assert.match(clinicsCsvw["dc:rights"] ?? "", /data@sjednickou\.cz/);
  assert.match(clinicsCsvw["dc:rights"] ?? "", /GitHub Security Advisories/);
});

test("legacy nzip.cz/clanek and www.e-sbirka.cz URLs are replaced with canonical URLs (#49)", async () => {
  const filesToCheck = [
    "CITATION.cff",
    ".zenodo.json",
    "legal-and-facts.json",
    "sources.json",
    "data/LICENSE.md",
    ...READER_DOCS,
  ];
  const stale: string[] = [];
  for (const rel of filesToCheck) {
    const text = await readFile(path.join(ROOT, rel), "utf8");
    if (text.includes("www.e-sbirka.cz")) stale.push(`${rel}: contains www.e-sbirka.cz`);
    if (text.includes("nzip.cz/clanek/")) stale.push(`${rel}: contains nzip.cz/clanek/`);
  }
  assert.deepEqual(stale, []);
});
