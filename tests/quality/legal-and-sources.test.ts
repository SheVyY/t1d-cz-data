// Offline verification of legal citations, manifest integrity, and truth-checker logic:
// 1) Guarantees every Czech statute / GDPR citation across reader docs is hyperlinked and registered in legal-and-facts.json.
// 2) Negative & boundary tests for e-sbirka.cz / HTML content validators so broken laws, missing sections, or soft-404s always fail.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import {
  assertVerifierUrl,
  extractCitedLegalUrls,
  findUnlinkedStatuteCitations,
  isRetryableHttpStatus,
  renderVerifyWarningsIssue,
  resolveVerifyUrl,
  safeReadBoundedText,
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
  "docs/mcp.html",
  "docs/en/index.html",
  "docs/en/devices.html",
  "docs/en/districts.html",
  "docs/en/methodology.html",
  "docs/en/mcp.html",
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
    if (s.verifyUrl) {
      assertVerifierUrl(s.verifyUrl);
    }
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

  const gdpr = manifest.statutes.find((s) => s.id === "eu-gdpr-2016-679");
  assert.ok(gdpr?.verifyUrl, "GDPR entry must define an official EU CELLAR verifyUrl");
  assert.equal(new URL(gdpr.verifyUrl).hostname, "publications.europa.eu");
  assert.equal(resolveVerifyUrl(gdpr), gdpr.verifyUrl);
  assert.equal(
    resolveVerifyUrl({ url: "https://e-sbirka.gov.cz/sb/2025/288" }),
    "https://e-sbirka.gov.cz/sb/2025/288"
  );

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

  const missingPage = validateHtmlContentClaim(
    { id: "ikem", requiredContentPatterns: ["DiaPanther"] },
    404,
    "Not Found"
  );
  assert.equal(missingPage.ok, false);
  assert.match(missingPage.errors[0]!, /HTTP 404/);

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
  if (id === "csu-oby04pric05") return ["OBY04PRIC05"];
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

test("safeReadBoundedText retries transient 5xx/network errors with backoff and never retries 4xx or allowlist failures", async () => {
  assert.equal(
    assertVerifierUrl("https://e-sbirka.gov.cz/sb/2025/288").hostname,
    "e-sbirka.gov.cz"
  );
  assert.throws(() => assertVerifierUrl("http://e-sbirka.gov.cz/sb/2025/288"), /Only HTTPS/);
  assert.throws(() => assertVerifierUrl("https://user:pass@e-sbirka.gov.cz/"), /credentials\/port/);
  assert.throws(() => assertVerifierUrl("https://e-sbirka.gov.cz:8443/"), /credentials\/port/);
  assert.throws(() => assertVerifierUrl("https://evil.example/"), /not in verifier allowlist/);

  assert.equal(isRetryableHttpStatus(408), true);
  assert.equal(isRetryableHttpStatus(429), true);
  assert.equal(isRetryableHttpStatus(503), true);
  assert.equal(isRetryableHttpStatus(400), false);
  assert.equal(isRetryableHttpStatus(404), false);
  assert.equal(isRetryableHttpStatus(200), false);

  const delays: number[] = [];
  const sleepImpl = async (ms: number) => {
    delays.push(ms);
  };
  const url = "https://e-sbirka.gov.cz/sbr-cache/dokumenty-sbirky/%2Fsb%2F2025%2F288";

  // 1. Retries on 503 then network error, succeeds on attempt 3 (with exponential backoff 500, 1000).
  let calls = 0;
  const retries: string[] = [];
  const recovered = await safeReadBoundedText(url, "application/json", {
    userAgent: "test-agent",
    maxRetries: 2,
    baseDelayMs: 500,
    sleepImpl,
    onRetry: (info) => retries.push(`${info.attempt}:${info.reason}:${info.delayMs}`),
    fetchImpl: async () => {
      calls += 1;
      if (calls === 1) return new Response("unavailable", { status: 503 });
      if (calls === 2) throw new TypeError("fetch failed");
      return new Response('{"typZneni":"AKTUALNI"}', { status: 200 });
    },
  });
  assert.equal(recovered.status, 200);
  assert.match(recovered.body, /AKTUALNI/);
  assert.equal(calls, 3);
  assert.deepEqual(delays, [500, 1000]);
  assert.deepEqual(retries, ["1:HTTP 503:500", "2:fetch failed:1000"]);

  // 2. Exhausts retries on persistent 503 and returns final HTTP status and body.
  calls = 0;
  const exhausted503 = await safeReadBoundedText(url, "application/json", {
    userAgent: "test-agent",
    maxRetries: 2,
    baseDelayMs: 10,
    sleepImpl: async () => {},
    fetchImpl: async () => {
      calls += 1;
      return new Response("upstream down", { status: 503 });
    },
  });
  assert.equal(calls, 3);
  assert.equal(exhausted503.status, 503);
  assert.equal(exhausted503.body, "upstream down");

  // 3. Exhausts retries on persistent non-Error / timeout throw (using default sleepImpl at 0 ms) and rethrows.
  calls = 0;
  await assert.rejects(
    () =>
      safeReadBoundedText(url, "application/json", {
        userAgent: "test-agent",
        maxRetries: 1,
        baseDelayMs: 0,
        fetchImpl: async () => {
          calls += 1;
          throw "socket hang up";
        },
      }),
    /socket hang up/
  );
  assert.equal(calls, 2);

  // 4. Never retries 404 or 400.
  for (const status of [400, 404]) {
    calls = 0;
    const res = await safeReadBoundedText(url, "*/*", {
      userAgent: "test-agent",
      sleepImpl: async () => {},
      fetchImpl: async () => {
        calls += 1;
        return new Response("not found", { status });
      },
    });
    assert.equal(res.status, status);
    assert.equal(calls, 1, `HTTP ${status} must not be retried`);
  }

  // 5. Follows allowlisted redirect and handles empty body (null).
  calls = 0;
  const redirected = await safeReadBoundedText(url, "*/*", {
    userAgent: "test-agent",
    sleepImpl: async () => {},
    fetchImpl: async (input) => {
      calls += 1;
      if (String(input) === url) {
        return new Response(null, {
          status: 302,
          headers: { location: "https://e-sbirka.gov.cz/final" },
        });
      }
      return new Response(null, { status: 202 });
    },
  });
  assert.equal(calls, 2);
  assert.deepEqual(redirected, { status: 202, body: "" });

  // 6. Never retries permanent errors: missing Location, redirect loop, maxBytes cap, disallowed redirect.
  calls = 0;
  await assert.rejects(
    () =>
      safeReadBoundedText(url, "*/*", {
        userAgent: "test-agent",
        sleepImpl: async () => {},
        fetchImpl: async () => {
          calls += 1;
          return new Response(null, { status: 302 });
        },
      }),
    /Redirect without Location/
  );
  assert.equal(calls, 1);

  calls = 0;
  await assert.rejects(
    () =>
      safeReadBoundedText(url, "*/*", {
        userAgent: "test-agent",
        sleepImpl: async () => {},
        fetchImpl: async () => {
          calls += 1;
          return new Response(null, { status: 302, headers: { location: url } });
        },
      }),
    /Too many redirects/
  );
  assert.equal(calls, 6);

  calls = 0;
  await assert.rejects(
    () =>
      safeReadBoundedText(url, "*/*", {
        userAgent: "test-agent",
        maxBytes: 4,
        sleepImpl: async () => {},
        fetchImpl: async () => {
          calls += 1;
          return new Response("0123456789", { status: 200 });
        },
      }),
    /Response exceeded 4 bytes/
  );
  assert.equal(calls, 1);

  // 7. The default cap lets through the largest real page (Decree 134/1998, 5.2 MiB).
  const large = "x".repeat(6 * 1024 * 1024);
  const { body: largeBody } = await safeReadBoundedText(url, "*/*", {
    userAgent: "test-agent",
    fetchImpl: async () => new Response(large, { status: 200 }),
  });
  assert.equal(largeBody.length, large.length);
});

test("renderVerifyWarningsIssue renders a deterministic Czech checklist and sanitizes upstream text", () => {
  assert.equal(renderVerifyWarningsIssue([]), null);
  const body = renderVerifyWarningsIssue([
    {
      id: "cz-288-2025",
      label: "Zákon č. 288/2025 Sb.",
      url: "https://e-sbirka.gov.cz/sb/2025/288",
      message:
        "newer amendment effective from `2027-01-01`\n(last verified 2026-01-01); review cited clauses",
    },
  ]);
  assert.ok(body);
  assert.match(body, /## Nalezená upozornění/);
  assert.match(body, /`cz-288-2025`/);
  assert.match(body, /2027-01-01/);
  assert.match(body, /- \[ \] /);
  assert.doesNotMatch(body, /`2027-01-01`/);
  assert.ok(!body.includes("\u2014"));
});
