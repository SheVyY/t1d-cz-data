import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { DATA_VERSION } from "../../src/portal-constants.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

test("docs/robots.txt, all 8 HTML web pages, and pages.yml agree on search indexing mode", async () => {
  const [robotsRaw, pagesWorkflow] = await Promise.all([
    readFile(path.join(ROOT, "docs", "robots.txt"), "utf8"),
    readFile(path.join(ROOT, ".github", "workflows", "pages.yml"), "utf8"),
  ]);

  // Search engines fall under "*"; AI assistants have their own group and may read either way.
  const everyone = robotsRaw.split(/^User-agent: \*$/m)[1] ?? "";
  const blocked = /^\s*Disallow:\s*\/\s*$/m.test(everyone);
  const allowed = /^\s*Allow:\s*\/\s*$/m.test(everyone);
  assert.ok(
    !/^User-agent: (Googlebot|Bingbot|Applebot|SeznamBot)/im.test(robotsRaw),
    "search engine crawlers must not be named in the AI group"
  );
  assert.ok(blocked !== allowed, "docs/robots.txt must declare either Disallow: / or Allow: /");
  assert.ok(
    pagesWorkflow.includes("cp docs/robots.txt _site/robots.txt"),
    "pages.yml must copy docs/robots.txt into _site/robots.txt"
  );

  const htmlPages = [
    "docs/index.html",
    "docs/metodika.html",
    "docs/mcp.html",
    "docs/okresy.html",
    "docs/pomucky.html",
    "docs/en/index.html",
    "docs/en/methodology.html",
    "docs/en/mcp.html",
    "docs/en/districts.html",
    "docs/en/devices.html",
  ];

  for (const rel of htmlPages) {
    const html = await readFile(path.join(ROOT, rel), "utf8");
    const hasNoindex = /<meta\s+name="robots"\s+content="noindex,\s*nofollow"\s*\/>/i.test(html);
    assert.equal(
      hasNoindex,
      blocked,
      `${rel}: <meta name="robots" content="noindex, nofollow" /> must match docs/robots.txt (${blocked ? "blocked" : "allowed"})`
    );
  }
});

test("release metadata (package.json, DATA_VERSION, CITATION.cff, .zenodo.json, CHANGELOG.md) and release.yml stay synchronized", async () => {
  const [pkgRaw, cffRaw, zenodoRaw, changelogRaw, releaseWorkflow] = await Promise.all([
    readFile(path.join(ROOT, "package.json"), "utf8"),
    readFile(path.join(ROOT, "CITATION.cff"), "utf8"),
    readFile(path.join(ROOT, ".zenodo.json"), "utf8"),
    readFile(path.join(ROOT, "CHANGELOG.md"), "utf8"),
    readFile(path.join(ROOT, ".github", "workflows", "release.yml"), "utf8"),
  ]);

  const pkg = JSON.parse(pkgRaw) as { version?: string };
  const cffVersion = cffRaw.match(/^version:\s*"([^"]+)"/m)?.[1];
  const cffDate = cffRaw.match(/^date-released:\s*"(\d{4}-\d{2}-\d{2})"/m)?.[1];
  const zenodo = JSON.parse(zenodoRaw) as { version?: string; publication_date?: string };
  const changelogHead = changelogRaw.match(/^## \[1\.0\.0\] - (.+)$/m)?.[1];

  assert.equal(DATA_VERSION, pkg.version, "DATA_VERSION must match package.json version");
  assert.equal(zenodo.version, pkg.version, ".zenodo.json version must match package.json version");

  const releasing = process.env["GITHUB_REF"]?.startsWith("refs/tags/v") === true;
  if (!releasing && changelogHead === "zatím nevydáno") {
    // Nobody can download the version yet, so no file may say that it was released.
    assert.equal(cffVersion, undefined, "CITATION.cff must not name an unreleased version");
    assert.equal(cffDate, undefined, "CITATION.cff must not date an unreleased version");
    assert.equal(zenodo.publication_date, undefined, ".zenodo.json must not date it either");
  } else {
    assert.equal(cffVersion, pkg.version, "CITATION.cff version must match package.json version");
    assert.ok(cffDate, "CITATION.cff must declare date-released");
    assert.equal(zenodo.publication_date, cffDate, ".zenodo.json date must match CITATION.cff");
    assert.equal(changelogHead, cffDate, "CHANGELOG.md [1.0.0] date must match CITATION.cff");
  }

  for (const doc of [
    "CONTRIBUTING.md",
    "CONTRIBUTING.en.md",
    "DATA_CARD.en.md",
    "GLOSSARY.en.md",
    "LEGAL.en.md",
  ]) {
    assert.ok(
      releaseWorkflow.includes(doc),
      `release.yml Release ZIP should include bilingual doc ${doc}`
    );
  }
});

test("pages.yml deduplicates sitemap.xml and generates hardened CS and EN redirect stubs", async () => {
  const workflow = await readFile(path.join(ROOT, ".github", "workflows", "pages.yml"), "utf8");
  assert.ok(
    workflow.includes("rm -f _site/docs/sitemap.xml"),
    "pages.yml must delete _site/docs/sitemap.xml so no duplicate sitemap is served"
  );
  assert.ok(
    workflow.includes("cp docs/sitemap.xml _site/sitemap.xml"),
    "pages.yml must copy docs/sitemap.xml to _site/sitemap.xml when indexing is enabled"
  );
  assert.ok(
    workflow.includes("cat > _site/en/index.html <<EOF"),
    "pages.yml must generate _site/en/index.html redirecting /en/ to /docs/en/"
  );
  assert.match(workflow, /<meta http-equiv="refresh" content="0; url=\.\.\/docs\/en\/" \/>/);
  assert.match(
    workflow,
    /<link rel="canonical" href="https:\/\/data\.sjednickou\.cz\/docs\/en\/" \/>/
  );
  assert.match(workflow, /<link rel="icon"[^>]+href="\.\/favicon\.svg"/);
  assert.match(workflow, /<link rel="icon"[^>]+href="\.\.\/favicon\.svg"/);

  const csps = [...workflow.matchAll(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/g)];
  assert.equal(csps.length, 2, "both root and /en/ redirect stubs must declare CSP");
  for (const m of csps) {
    // default-src 'none' blocks images too, so the favicon needs an explicit img-src.
    assert.match(m[1]!, /img-src 'self'/);
  }
  const referrers = [...workflow.matchAll(/<meta name="referrer" content="no-referrer" \/>/g)];
  assert.equal(referrers.length, 2, "both root and /en/ redirect stubs must set no-referrer");
});

test("docs/.well-known/security.txt follows RFC 9116 with Expires within 365 days", async () => {
  const [secRaw, workflow] = await Promise.all([
    readFile(path.join(ROOT, "docs", ".well-known", "security.txt"), "utf8"),
    readFile(path.join(ROOT, ".github", "workflows", "pages.yml"), "utf8"),
  ]);
  const expiresMatch = /^Expires:\s+(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z)$/m.exec(
    secRaw
  );
  assert.ok(expiresMatch, "security.txt must declare a valid RFC 3339 UTC Expires timestamp");
  const expiresMs = Date.parse(expiresMatch[1]!);
  assert.ok(Number.isFinite(expiresMs), "security.txt Expires must parse as a valid date");
  const deltaMs = expiresMs - Date.now();
  const maxWindowMs = 365 * 24 * 60 * 60 * 1000;
  assert.ok(deltaMs > 0, `security.txt Expires (${expiresMatch[1]}) must be in the future`);
  assert.ok(
    deltaMs <= maxWindowMs,
    `security.txt Expires (${expiresMatch[1]}) must be <= 365 days ahead per RFC 9116 §2.5.5`
  );
  assert.match(
    secRaw,
    /^Canonical:\s+https:\/\/data\.sjednickou\.cz\/\.well-known\/security\.txt$/m
  );
  assert.match(secRaw, /^Contact:\s+/m);
  assert.ok(
    workflow.includes("cp docs/.well-known/security.txt _site/.well-known/security.txt") &&
      workflow.includes("include-hidden-files: true"),
    "pages.yml must stage .well-known/security.txt with include-hidden-files: true"
  );
});

test("the data site carries no promotional or donation links", async () => {
  // Professionals read this site; a link to a sister site in the hero, footer or menu reads as an advert.
  const docs = path.join(ROOT, "docs");
  const files = [
    ...(await readdir(docs)).map((f) => path.join(docs, f)),
    ...(await readdir(path.join(docs, "en"))).map((f) => path.join(docs, "en", f)),
  ].filter((f) => /\.(html|mjs|js)$/.test(f));
  assert.ok(files.length >= 8, "expected the web pages and scripts under docs/");
  for (const file of files) {
    const text = await readFile(file, "utf8");
    const hits = text.match(/https?:\/\/(?:www\.)?sjednickou\.cz[^\s"'<)]*/g) ?? [];
    assert.deepEqual(hits, [], `${path.relative(ROOT, file)} links to sjednickou.cz`);
    // Donations, if any, live on GitHub only; a donate button on the site reads as fundraising.
    const donate =
      text.match(
        /https?:\/\/(?:www\.)?(?:github\.com\/sponsors|ko-fi\.com|patreon\.com|buymeacoffee\.com|paypal\.me|darujme\.cz|opencollective\.com)[^\s"'<)]*/gi
      ) ?? [];
    assert.deepEqual(donate, [], `${path.relative(ROOT, file)} links to a donation page`);
  }
});

test("a missing address gets the site's own page, with absolute links that exist", async () => {
  const workflow = await readFile(path.join(ROOT, ".github", "workflows", "pages.yml"), "utf8");
  assert.ok(
    workflow.includes("mv _site/docs/404.html _site/404.html"),
    "GitHub Pages reads 404.html only from the site root"
  );
  const html = await readFile(path.join(ROOT, "docs", "404.html"), "utf8");
  const targets = [...html.matchAll(/(?:href|src)="([^"]+)"/g)].map((m) => m[1]!);
  assert.ok(targets.includes("/docs/") && targets.includes("/docs/en/"));
  for (const target of targets) {
    assert.ok(target.startsWith("/docs/"), `${target}: a relative link breaks on a deeper address`);
    const file = target.endsWith("/") ? `${target}index.html` : target;
    await readFile(path.join(ROOT, file));
  }
});
