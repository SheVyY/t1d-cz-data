// Published metadata parity (Schema.org JSON-LD, sitemap, citation files), split from integrity-and-parity.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";

const ROOT = process.cwd();

test("published metadata (Schema.org JSON-LD, sitemap, CITATION.cff, .zenodo.json, package.json) stays in sync with sources.json", async () => {
  const [pkgRaw, sourcesRaw, cffRaw, zenodoRaw, sitemapRaw, docsCsHtml, docsEnHtml] =
    await Promise.all([
      readFile(path.join(ROOT, "package.json"), "utf8"),
      readFile(path.join(ROOT, "sources.json"), "utf8"),
      readFile(path.join(ROOT, "CITATION.cff"), "utf8"),
      readFile(path.join(ROOT, ".zenodo.json"), "utf8"),
      readFile(path.join(ROOT, "docs", "sitemap.xml"), "utf8"),
      readFile(path.join(ROOT, "docs", "index.html"), "utf8"),
      readFile(path.join(ROOT, "docs", "en", "index.html"), "utf8"),
    ]);

  const pkg = JSON.parse(pkgRaw) as { version: string };
  const zenodo = JSON.parse(zenodoRaw) as {
    version: string;
    related_identifiers: Array<{ identifier: string; relation: string }>;
  };
  const catalog = JSON.parse(sourcesRaw) as {
    sources: Array<{
      id: string;
      url: string;
      license: string;
      fetchPolicy: string;
      landingPageUrl?: string;
    }>;
  };

  assert.equal(zenodo.version, pkg.version, ".zenodo.json version must match package.json");
  assert.ok(
    cffRaw.includes(`version: "${pkg.version}"`),
    "CITATION.cff version must match package.json"
  );

  // Every CC BY 4.0 UZIS source in sources.json must be cited in CITATION.cff and .zenodo.json.
  const ccByUzis = catalog.sources.filter(
    (s) => s.id.startsWith("uzis-") && s.license.includes("CC BY")
  );
  const zenodoIds = new Set(zenodo.related_identifiers.map((r) => r.identifier));
  for (const s of ccByUzis) {
    assert.ok(zenodoIds.has(s.url), `.zenodo.json missing isDerivedFrom for ${s.id}`);
    if (s.landingPageUrl) {
      assert.ok(zenodoIds.has(s.landingPageUrl), `.zenodo.json missing isDocumentedBy for ${s.id}`);
      assert.ok(cffRaw.includes(s.landingPageUrl), `CITATION.cff missing citation URL for ${s.id}`);
    }
  }

  // Sitemap must expose all 8 CS/EN routes with reciprocal xhtml:link hreflang alternates.
  assert.ok(
    sitemapRaw.includes('xmlns:xhtml="http://www.w3.org/1999/xhtml"'),
    "docs/sitemap.xml must declare xmlns:xhtml"
  );
  const routePairs: ReadonlyArray<readonly [string, string]> = [
    ["https://data.sjednickou.cz/docs/", "https://data.sjednickou.cz/docs/en/"],
    [
      "https://data.sjednickou.cz/docs/pomucky.html",
      "https://data.sjednickou.cz/docs/en/devices.html",
    ],
    [
      "https://data.sjednickou.cz/docs/okresy.html",
      "https://data.sjednickou.cz/docs/en/districts.html",
    ],
    [
      "https://data.sjednickou.cz/docs/metodika.html",
      "https://data.sjednickou.cz/docs/en/methodology.html",
    ],
    ["https://data.sjednickou.cz/docs/mcp.html", "https://data.sjednickou.cz/docs/en/mcp.html"],
  ];
  const urlBlocks = [...sitemapRaw.matchAll(/<url>([\s\S]*?)<\/url>/g)].map((m) => m[1]!);
  assert.equal(
    urlBlocks.length,
    routePairs.length * 2,
    "docs/sitemap.xml must contain one URL block per page and language"
  );
  for (const [csUrl, enUrl] of routePairs) {
    for (const locUrl of [csUrl, enUrl]) {
      const block = urlBlocks.find((b) => b.includes(`<loc>${locUrl}</loc>`));
      assert.ok(block, `docs/sitemap.xml missing <url> for ${locUrl}`);
      assert.ok(
        block.includes(`<xhtml:link rel="alternate" hreflang="cs" href="${csUrl}" />`),
        `docs/sitemap.xml missing cs hreflang in ${locUrl}`
      );
      assert.ok(
        block.includes(`<xhtml:link rel="alternate" hreflang="en" href="${enUrl}" />`),
        `docs/sitemap.xml missing en hreflang in ${locUrl}`
      );
      assert.ok(
        block.includes(`<xhtml:link rel="alternate" hreflang="x-default" href="${csUrl}" />`),
        `docs/sitemap.xml missing x-default hreflang in ${locUrl}`
      );
    }
  }

  // Author website and project contact email in CITATION.cff stay in sync with published metadata.
  assert.match(
    cffRaw,
    /^\s+email:\s+"data@sjednickou\.cz"\s*$/m,
    "CITATION.cff author email must point to data@sjednickou.cz"
  );
  assert.match(
    cffRaw,
    /^\s+website:\s+"https:\/\/github\.com\/SheVyY"\s*$/m,
    "CITATION.cff author website must point to https://github.com/SheVyY"
  );

  // Both CS and EN web explorers must carry valid Schema.org Dataset JSON-LD referencing all active UZIS sources and both Excel workbooks.
  const activeUzisUrls = catalog.sources
    .filter((s) => s.id.startsWith("uzis-") && s.fetchPolicy !== "immutable")
    .map((s) => s.url);
  for (const [label, html] of [
    ["docs/index.html", docsCsHtml],
    ["docs/en/index.html", docsEnHtml],
  ] as const) {
    const m = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    assert.ok(m, `${label}: missing Schema.org JSON-LD block`);
    const ld = JSON.parse(m[1]!) as {
      "@type": string;
      creator?: { url?: string };
      isBasedOn: string[];
      distribution: Array<{ contentUrl: string }>;
    };
    assert.equal(ld["@type"], "Dataset", `${label}: JSON-LD @type must be Dataset`);
    assert.equal(
      ld.creator?.url,
      "https://github.com/SheVyY",
      `${label}: JSON-LD creator.url must match CITATION.cff author website`
    );
    for (const u of activeUzisUrls) {
      assert.ok(ld.isBasedOn.includes(u), `${label}: JSON-LD isBasedOn missing active source ${u}`);
    }
    const distUrls = ld.distribution.map((d) => d.contentUrl);
    assert.ok(
      distUrls.some((u) => u.endsWith("/data/excel/t1d-cz-prehled.xlsx")),
      `${label}: JSON-LD distribution missing t1d-cz-prehled.xlsx`
    );
    assert.ok(
      distUrls.some((u) => u.endsWith("/data/excel/t1d-cz-data.xlsx")),
      `${label}: JSON-LD distribution missing t1d-cz-data.xlsx`
    );
  }
});

test("README.md and README.en.md omit top-of-page companion links while keeping the downstream consumer note", async () => {
  for (const rel of ["README.md", "README.en.md"]) {
    const md = await readFile(path.join(ROOT, rel), "utf8");
    const firstSection = md.indexOf("\n## ");
    assert.ok(firstSection > 0, `${rel}: missing ## section heading`);
    const intro = md.slice(0, firstSection);
    const body = md.slice(firstSection);
    assert.doesNotMatch(
      intro,
      /https?:\/\/(?:www\.)?sjednickou\.cz/i,
      `${rel}: top-of-page intro must not link to sjednickou.cz`
    );
    assert.match(
      body,
      /https:\/\/sjednickou\.cz/,
      `${rel}: downstream consumer note should remain in the body`
    );
  }
});
