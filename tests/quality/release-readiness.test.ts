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

  const blocked = /^\s*Disallow:\s*\/\s*$/m.test(robotsRaw);
  const allowed = /^\s*Allow:\s*\/\s*$/m.test(robotsRaw);
  assert.ok(blocked !== allowed, "docs/robots.txt must declare either Disallow: / or Allow: /");
  assert.ok(
    pagesWorkflow.includes("cp docs/robots.txt _site/robots.txt"),
    "pages.yml must copy docs/robots.txt into _site/robots.txt"
  );

  const htmlPages = [
    "docs/index.html",
    "docs/metodika.html",
    "docs/okresy.html",
    "docs/pomucky.html",
    "docs/en/index.html",
    "docs/en/methodology.html",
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
  const changelogDate = changelogRaw.match(/^## \[1\.0\.0\] - (\d{4}-\d{2}-\d{2})/m)?.[1];

  assert.equal(DATA_VERSION, pkg.version, "DATA_VERSION must match package.json version");
  assert.equal(cffVersion, pkg.version, "CITATION.cff version must match package.json version");
  assert.equal(zenodo.version, pkg.version, ".zenodo.json version must match package.json version");
  assert.ok(cffDate, "CITATION.cff must declare date-released");
  assert.equal(
    zenodo.publication_date,
    cffDate,
    ".zenodo.json publication_date must match CITATION.cff date-released"
  );
  assert.equal(
    changelogDate,
    cffDate,
    "CHANGELOG.md [1.0.0] date must match CITATION.cff date-released"
  );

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

test("root redirect page CSP allows its own favicon", async () => {
  const workflow = await readFile(path.join(ROOT, ".github", "workflows", "pages.yml"), "utf8");
  const csp = /http-equiv="Content-Security-Policy"\s+content="([^"]+)"/.exec(workflow)?.[1] ?? "";
  assert.match(workflow, /<link rel="icon"[^>]+href="\.\/favicon\.svg"/);
  // default-src 'none' blocks images too, so the favicon needs an explicit img-src.
  assert.match(csp, /img-src 'self'/);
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
