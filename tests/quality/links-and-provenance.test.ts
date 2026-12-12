// End-to-end trust & integrity tests:
// - zero broken internal links in Markdown docs and docs/index.html
// - 100% direct provenance linking from every published JSON dataset to an allowlisted official HTTPS URL
// - 100% sources.json <-> provenance.json SHA-256 parity
// - docs/index.html pinned SRI hashes & zero inline executable JS
// - anti-god-module line-count guard across src/
import assert from "node:assert/strict";
import { access, readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { assertAllowedUrl } from "../../src/safe-fetch.ts";

const ROOT = process.cwd();

async function assertFileExists(filePath: string, context: string) {
  try {
    await access(filePath);
  } catch {
    assert.fail(`Broken internal link (${context}): target does not exist -> ${filePath}`);
  }
}

test("all relative internal links in Markdown documentation and docs/index.html resolve to existing files", async () => {
  const mdFiles = [
    "README.md",
    "README.en.md",
    "SOURCES.md",
    "METHODOLOGY.md",
    "GAPS.md",
    "DATA_CARD.md",
    "LEGAL.md",
    "GLOSSARY.md",
    "CONTRIBUTING.md",
    "DATA_CARD.en.md",
    "LEGAL.en.md",
    "GLOSSARY.en.md",
    "CONTRIBUTING.en.md",
    "docs/pro-lekare.md",
    "docs/en/for-clinicians.md",
    "docs/pro-novinare.md",
    "docs/en/for-journalists.md",
  ];

  for (const relMd of mdFiles) {
    const fullMd = path.join(ROOT, relMd);
    const content = await readFile(fullMd, "utf8");
    for (const m of content.matchAll(/\]\(([^)]+)\)/g)) {
      const target = m[1]!.split(/\s+/)[0]!;
      if (
        !target ||
        target.startsWith("http://") ||
        target.startsWith("https://") ||
        target.startsWith("mailto:") ||
        target.startsWith("#")
      ) {
        continue;
      }
      const clean = target.split("#")[0]!.split("?")[0]!;
      if (!clean) continue;
      if ((relMd === "README.md" || relMd === "README.en.md") && clean.endsWith(".xlsx")) {
        assert.fail(
          `${relMd}: link Excel workbooks via raw.githubusercontent.com for 1-click download, not relative '${target}'`
        );
      }
      await assertFileExists(path.resolve(path.dirname(fullMd), clean), `${relMd} -> ${target}`);
    }
  }

  for (const relHtml of [
    "docs/index.html",
    "docs/pomucky.html",
    "docs/okresy.html",
    "docs/metodika.html",
    "docs/en/index.html",
    "docs/en/devices.html",
    "docs/en/districts.html",
    "docs/en/methodology.html",
  ]) {
    const docsHtmlPath = path.join(ROOT, relHtml);
    const html = await readFile(docsHtmlPath, "utf8");
    for (const m of html.matchAll(/\b(?:href|src)="([^"]+)"/g)) {
      const target = m[1]!;
      if (
        target.startsWith("http://") ||
        target.startsWith("https://") ||
        target.startsWith("mailto:") ||
        target.startsWith("#")
      ) {
        continue;
      }
      const clean = target.split("#")[0]!.split("?")[0]!;
      if (!clean) continue;
      await assertFileExists(
        path.resolve(path.dirname(docsHtmlPath), clean),
        `${relHtml} -> ${target}`
      );
    }
  }
});

test("every published dataset links directly to an allowlisted official HTTPS source and matches sources.json", async () => {
  const sourcesJson = JSON.parse(await readFile(path.join(ROOT, "sources.json"), "utf8")) as {
    sources: { id: string; url: string; license: string }[];
  };
  const outDir = path.join(ROOT, "data", "processed");
  const prov = JSON.parse(await readFile(path.join(outDir, "provenance.json"), "utf8")) as {
    sources: Record<string, { finalUrl: string; sha256: string; license: string }>;
  };

  for (const s of sourcesJson.sources) {
    assertAllowedUrl(s.url);
    // Yearly sources (#236) are recorded per year as '<id>-YYYY'.
    const keys = Object.keys(prov.sources).filter(
      (k) => k === s.id || new RegExp(`^${s.id}-\\d{4}$`).test(k)
    );
    assert.ok(keys.length > 0, `source '${s.id}' missing from provenance.json`);
    for (const key of keys) {
      const entry = prov.sources[key]!;
      assertAllowedUrl(entry.finalUrl);
      assert.match(entry.sha256, /^[a-f0-9]{64}$/, `invalid SHA-256 for '${key}'`);
      assert.equal(
        entry.license,
        s.license,
        `source '${key}' license in provenance.json drifted from sources.json`
      );
    }
  }

  // Ensure Release ZIP workflow always packages core governance and changelog files.
  const releaseYml = await readFile(path.join(ROOT, ".github", "workflows", "release.yml"), "utf8");
  for (const requiredFile of ["CHANGELOG.md", "SECURITY.md", "LICENSE", "LEGAL.md", "data/"]) {
    assert.ok(
      releaseYml.includes(requiredFile),
      `.github/workflows/release.yml must include '${requiredFile}' in Release ZIP`
    );
  }

  const jsonFiles = (await readdir(outDir)).filter(
    (f) =>
      f.endsWith(".json") &&
      !f.endsWith(".csv-metadata.json") &&
      f !== "provenance.json" &&
      f !== "vzp-monthly-diff.json"
  );
  assert.ok(jsonFiles.length >= 18, `expected >= 18 dataset JSONs, got ${jsonFiles.length}`);

  for (const file of jsonFiles) {
    const doc = JSON.parse(await readFile(path.join(outDir, file), "utf8")) as {
      source?: string;
      generatedAt?: string;
    };
    assert.ok(doc.generatedAt, `${file}: missing generatedAt`);
    assert.ok(doc.source, `${file}: missing direct official source URL`);
    assertAllowedUrl(doc.source);
  }
});

test("docs/index.html enforces pinned SRI hashes, zero inline executable JS, and citation buttons on all published charts", async () => {
  const html = await readFile(path.join(ROOT, "docs", "index.html"), "utf8");

  assert.match(
    html,
    /<meta\s+http-equiv="Content-Security-Policy"\s+content="[^"]*default-src 'self'[^"]*"/i,
    "docs/index.html must declare a strict Content-Security-Policy meta tag (#122)"
  );

  // Verify pinned CDN Vega / Vega-Lite versions match package.json so Dependabot keeps web CDN patched (#122).
  const pkg = JSON.parse(await readFile(path.join(ROOT, "package.json"), "utf8")) as {
    devDependencies?: Record<string, string>;
  };
  const expectedVega = (pkg.devDependencies?.vega ?? "").replace(/^[^\d]*/, "");
  const expectedVegaLite = (pkg.devDependencies?.["vega-lite"] ?? "").replace(/^[^\d]*/, "");
  assert.ok(
    expectedVega && html.includes(`vega@${expectedVega}/build/vega.min.js`),
    `docs/index.html CDN vega version must match package.json (${expectedVega})`
  );
  assert.ok(
    expectedVegaLite && html.includes(`vega-lite@${expectedVegaLite}/build/vega-lite.min.js`),
    `docs/index.html CDN vega-lite version must match package.json (${expectedVegaLite})`
  );
  assert.ok(
    html.includes("vega-interpreter@1.2.1/build/vega-interpreter.min.js"),
    "docs/index.html must load vega-interpreter with SRI so Vega charts run under strict CSP without unsafe-eval"
  );
  const appJs = await readFile(path.join(ROOT, "docs", "app.js"), "utf8");
  assert.ok(
    appJs.includes("expressionInterpreter") &&
      appJs.includes("ast: Boolean(expressionInterpreter)"),
    "docs/app.js must enable AST expressionInterpreter mode for strict CSP compatibility"
  );

  // External CDN scripts must pin exact semver (x.y.z) and declare sha384 SRI + crossorigin="anonymous"
  const lowerHtml = html.toLowerCase();
  const scriptTags: Array<{ attrs: string; body: string }> = [];
  for (const open of html.matchAll(/<script\b([^>]*)>/gi)) {
    const bodyStart = open.index + open[0].length;
    const closeIdx = lowerHtml.indexOf("</script", bodyStart);
    assert.ok(closeIdx !== -1, "unclosed <script> tag in docs/index.html");
    scriptTags.push({ attrs: open[1] ?? "", body: html.slice(bodyStart, closeIdx) });
  }
  assert.ok(scriptTags.length >= 4);
  for (const { attrs, body } of scriptTags) {
    const isJsonLd = /type="application\/ld\+json"/i.test(attrs);
    const srcMatch = attrs.match(/src="([^"]+)"/i);
    if (isJsonLd) {
      JSON.parse(body); // must be valid Schema.org JSON-LD
      continue;
    }
    assert.ok(
      srcMatch,
      "inline executable <script> is disallowed in docs/index.html (use docs/app.js)"
    );
    assert.equal(body.trim(), "", "script tag with src must not contain inline code");
    const src = srcMatch[1]!;
    if (src.startsWith("https://")) {
      assert.match(src, /@\d+\.\d+\.\d+\//, `CDN script must pin exact semver: ${src}`);
      assert.match(attrs, /integrity="sha384-[A-Za-z0-9+/=]+"/, `missing sha384 SRI on ${src}`);
      assert.match(attrs, /crossorigin="anonymous"/, `missing crossorigin="anonymous" on ${src}`);
      assert.match(
        attrs,
        /referrerpolicy="no-referrer"/,
        `missing referrerpolicy="no-referrer" on ${src}`
      );
    }
  }

  // Every Vega-Lite chart in visualizations/ must have a 1-click citation button with CC BY 4.0 attribution.
  const specFiles = (await readdir(path.join(ROOT, "visualizations"))).filter((f) =>
    f.endsWith(".vl.json")
  );
  const citeButtons = [...html.matchAll(/class="cite-btn"[^>]*data-cite="([^"]+)"/g)];
  assert.equal(
    citeButtons.length,
    specFiles.length,
    `every one of the ${specFiles.length} charts must include a Citovat button`
  );
  // Also verify English web explorer (docs/en/index.html) enforces identical SRI, zero inline JS, and citation parity (#37).
  const enHtml = await readFile(path.join(ROOT, "docs", "en", "index.html"), "utf8");
  const lowerEn = enHtml.toLowerCase();
  assert.ok(
    enHtml.includes(`vega@${expectedVega}/build/vega.min.js`),
    "docs/en/index.html vega CDN drift"
  );
  assert.ok(
    enHtml.includes(`vega-lite@${expectedVegaLite}/build/vega-lite.min.js`),
    "docs/en/index.html vega-lite CDN drift"
  );
  for (const open of enHtml.matchAll(/<script\b([^>]*)>/gi)) {
    const attrs = open[1] ?? "";
    const bodyStart = open.index + open[0].length;
    const closeIdx = lowerEn.indexOf("</script", bodyStart);
    assert.ok(closeIdx !== -1, "unclosed <script> tag in docs/en/index.html");
    const body = enHtml.slice(bodyStart, closeIdx);
    if (/type="application\/ld\+json"/i.test(attrs)) {
      assert.doesNotThrow(() => JSON.parse(body), "invalid JSON-LD metadata in docs/en/index.html");
      continue;
    }
    const srcMatch = attrs.match(/src="([^"]+)"/i);
    assert.ok(srcMatch, "inline executable <script> is disallowed in docs/en/index.html");
    assert.equal(
      body.trim(),
      "",
      "script tag with src must not contain inline code in docs/en/index.html"
    );
    if (srcMatch[1]!.startsWith("https://")) {
      assert.match(
        attrs,
        /integrity="sha384-[A-Za-z0-9+/=]+"/,
        `missing sha384 SRI on ${srcMatch[1]} in docs/en/index.html`
      );
    }
  }
  const enCiteButtons = [...enHtml.matchAll(/class="cite-btn"[^>]*data-cite="([^"]+)"/g)];
  assert.equal(
    enCiteButtons.length,
    specFiles.length,
    `docs/en/index.html must include Cite buttons for all ${specFiles.length} charts`
  );
  // Bilingual OpenGraph social preview cards must exist at 1200x630 and match each language's meta tags.
  const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const [ogRel, expectedUrl, pageHtml] of [
    ["docs/og.png", "https://data.sjednickou.cz/docs/og.png", html],
    ["docs/en/og.png", "https://data.sjednickou.cz/docs/en/og.png", enHtml],
  ] as const) {
    const buf = await readFile(path.join(ROOT, ogRel));
    assert.ok(buf.length > 24 && buf.subarray(0, 8).equals(PNG_SIG), `${ogRel}: invalid PNG`);
    assert.equal(buf.readUInt32BE(16), 1200, `${ogRel}: expected width 1200`);
    assert.equal(buf.readUInt32BE(20), 630, `${ogRel}: expected height 630`);
    assert.ok(
      pageHtml.includes(`<meta property="og:image" content="${expectedUrl}" />`),
      `${ogRel}: missing og:image=${expectedUrl}`
    );
    assert.ok(
      pageHtml.includes(`<meta name="twitter:image" content="${expectedUrl}" />`),
      `${ogRel}: missing twitter:image=${expectedUrl}`
    );
  }
  for (const [, citeText] of enCiteButtons) {
    assert.match(citeText!, /CC BY 4\.0/, "EN citation text must state CC BY 4.0");
    assert.match(
      citeText!,
      /ÚZIS|UZIS|VZP/,
      "EN citation text must attribute primary Czech source"
    );
  }
  // All dedicated utility & methodology subpages must also enforce strict CSP and zero inline JS.
  for (const relSub of [
    "docs/pomucky.html",
    "docs/okresy.html",
    "docs/metodika.html",
    "docs/en/devices.html",
    "docs/en/districts.html",
    "docs/en/methodology.html",
  ]) {
    const subHtml = await readFile(path.join(ROOT, relSub), "utf8");
    const lowerSub = subHtml.toLowerCase();
    assert.match(
      subHtml,
      /<meta\s+http-equiv="Content-Security-Policy"\s+content="[^"]*default-src 'self'[^"]*"/i,
      `${relSub} must declare strict Content-Security-Policy`
    );
    for (const open of subHtml.matchAll(/<script\b([^>]*)>/gi)) {
      const attrs = open[1] ?? "";
      const bodyStart = open.index + open[0].length;
      const closeIdx = lowerSub.indexOf("</script", bodyStart);
      assert.ok(closeIdx !== -1, `unclosed <script> in ${relSub}`);
      const body = subHtml.slice(bodyStart, closeIdx);
      if (/type="application\/ld\+json"/i.test(attrs)) {
        assert.doesNotThrow(() => JSON.parse(body), `invalid JSON-LD metadata in ${relSub}`);
        continue;
      }
      const srcMatch = attrs.match(/src="([^"]+)"/i);
      assert.ok(srcMatch, `inline executable <script> disallowed in ${relSub}`);
      assert.equal(body.trim(), "", `non-empty script body in ${relSub}`);
    }
  }
});

/**
 * Counts logical source lines of code (SLOC), ignoring blank lines and comment-only lines
 * (matching ESLint `max-lines` with `skipBlankLines` + `skipComments`) so thorough TSDoc
 * and "why" comments are rewarded rather than penalized.
 */
function countLogicalLines(source: string): number {
  let count = 0;
  let inBlockComment = false;
  for (const rawLine of source.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    if (inBlockComment) {
      if (line.includes("*/")) inBlockComment = false;
      continue;
    }
    if (line.startsWith("//")) continue;
    if (line.startsWith("/*")) {
      if (!line.includes("*/")) inBlockComment = true;
      continue;
    }
    count += 1;
  }
  return count;
}

async function collectTsFiles(baseDir: string, relPrefix = ""): Promise<string[]> {
  const entries = await readdir(path.join(baseDir, relPrefix), { withFileTypes: true });
  const out: string[] = [];
  for (const e of entries) {
    const rel = relPrefix ? `${relPrefix}/${e.name}` : e.name;
    if (e.isDirectory()) {
      out.push(...(await collectTsFiles(baseDir, rel)));
    } else if (e.name.endsWith(".ts")) {
      out.push(rel);
    }
  }
  return out.sort();
}

test("src/ modules (<= 580 SLOC), scripts/ CLI orchestrators (<= 400 SLOC), and tests/ suites (<= 550 SLOC) stay compact and modular (#161)", async () => {
  const srcDir = path.join(ROOT, "src");
  const srcFiles = await collectTsFiles(srcDir);
  for (const file of srcFiles) {
    const sloc = countLogicalLines(await readFile(path.join(srcDir, file), "utf8"));
    assert.ok(
      sloc <= 580,
      `src/${file} has ${sloc} logical lines (limit 580 SLOC): split into smaller single-purpose modules`
    );
  }
  const scriptsDir = path.join(ROOT, "scripts");
  const scriptFiles = await collectTsFiles(scriptsDir);
  for (const file of scriptFiles) {
    const sloc = countLogicalLines(await readFile(path.join(scriptsDir, file), "utf8"));
    assert.ok(
      sloc <= 400,
      `scripts/${file} has ${sloc} logical lines (limit 400 SLOC): keep CLI orchestrators thin`
    );
  }
  const testsDir = path.join(ROOT, "tests");
  const testFiles = await collectTsFiles(testsDir);
  for (const file of testFiles) {
    const sloc = countLogicalLines(await readFile(path.join(testsDir, file), "utf8"));
    assert.ok(
      sloc <= 550,
      `tests/${file} has ${sloc} logical lines (limit 550 SLOC): split into focused test suites`
    );
  }
});

test("public repository files contain zero links to other private repositories under the owner namespace (#123)", async () => {
  const dirsToScan = [
    ROOT,
    path.join(ROOT, "src"),
    path.join(ROOT, "scripts"),
    path.join(ROOT, "tests"),
    path.join(ROOT, "docs"),
    path.join(ROOT, "reports"),
    path.join(ROOT, ".agents"),
  ];
  const checkedFiles: string[] = [];

  const collect = async (dir: string, recursive: boolean) => {
    const entries = await readdir(dir, { withFileTypes: true });
    for (const e of entries) {
      if (e.name.startsWith(".") && e.name !== ".agents") continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (recursive && e.name !== "node_modules") await collect(full, true);
      } else if (/\.(md|ts|js|mjs|html|json|yml|yaml|cff)$/i.test(e.name)) {
        checkedFiles.push(full);
      }
    }
  };

  await collect(ROOT, false);
  for (const dir of dirsToScan.slice(1)) await collect(dir, true);

  for (const file of checkedFiles) {
    const text = await readFile(file, "utf8");
    const rel = path.relative(ROOT, file);
    for (const m of text.matchAll(/https:\/\/github\.com\/SheVyY\/([A-Za-z0-9._-]+)/gi)) {
      const repoSlug = m[1]!.replace(/\.+$/, "").replace(/\.git$/i, "");
      assert.equal(
        repoSlug,
        "t1d-cz-data",
        `${rel}: links to external/private owner repo '${repoSlug}' (may return 404 to public readers, #123)`
      );
    }
  }
});

test("test suite hygiene: zero test.skip or test.only left behind in tests/**/*.test.ts", async () => {
  const testsDir = path.join(ROOT, "tests");
  const files = (await collectTsFiles(testsDir)).filter((f) => f.endsWith(".test.ts"));
  assert.ok(files.length >= 20, `expected >= 20 test files, got ${files.length}`);
  for (const file of files) {
    const content = await readFile(path.join(testsDir, file), "utf8");
    const lines = content.split("\n");
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]!;
      // Strip comments/string-only mentions of the guard itself.
      if (/^\s*\/\//.test(line)) continue;
      if (file.endsWith("links-and-provenance.test.ts") && line.includes("test.skip")) continue;
      assert.equal(
        /\b(?:test|it|describe)\.(?:skip|only)\s*\(/.test(line),
        false,
        `tests/${file}:${i + 1}: forbidden .skip() or .only() left in test suite`
      );
    }
  }
});

test("src/*.ts module import graph is strictly acyclic (zero circular dependencies)", async () => {
  const srcDir = path.join(ROOT, "src");
  const files = (await readdir(srcDir)).filter((f) => f.endsWith(".ts")).sort();
  const adj = new Map<string, string[]>();
  const importRe = /(?:import|export)\s+(?:type\s+)?[\s\S]*?\bfrom\s+["']\.\/([^"']+\.ts)["']/g;
  for (const file of files) {
    const content = await readFile(path.join(srcDir, file), "utf8");
    const deps: string[] = [];
    for (const m of content.matchAll(importRe)) {
      if (m[1]) deps.push(m[1]);
    }
    adj.set(file, deps);
  }

  const state = new Map<string, 0 | 1 | 2>();
  const stack: string[] = [];
  const cycles: string[] = [];
  const dfs = (node: string): void => {
    state.set(node, 1);
    stack.push(node);
    for (const dep of adj.get(node) ?? []) {
      const depState = state.get(dep) ?? 0;
      if (depState === 1) {
        const idx = stack.indexOf(dep);
        cycles.push([...stack.slice(idx), dep].join(" -> "));
      } else if (depState === 0 && adj.has(dep)) {
        dfs(dep);
      }
    }
    stack.pop();
    state.set(node, 2);
  };
  for (const file of files) {
    if ((state.get(file) ?? 0) === 0) dfs(file);
  }
  assert.deepEqual(cycles, [], `circular dependencies detected in src/: ${cycles.join("; ")}`);
});
