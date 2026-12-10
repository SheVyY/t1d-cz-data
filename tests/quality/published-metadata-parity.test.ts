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

  // Sitemap must expose all Czech and English web explorer routes.
  for (const route of [
    "/docs/",
    "/docs/pomucky.html",
    "/docs/okresy.html",
    "/docs/metodika.html",
    "/docs/en/",
    "/docs/en/devices.html",
    "/docs/en/districts.html",
    "/docs/en/methodology.html",
  ]) {
    assert.ok(sitemapRaw.includes(`${route}</loc>`), `docs/sitemap.xml missing ${route}`);
  }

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
      isBasedOn: string[];
      distribution: Array<{ contentUrl: string }>;
    };
    assert.equal(ld["@type"], "Dataset", `${label}: JSON-LD @type must be Dataset`);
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
