// Automated Playwright visual, functional, PNG export, and WCAG 2.1 AA a11y audit for docs/ (#33).
// Runs locally (`pnpm audit:web`) or in `.github/workflows/web-qa.yml` against a local ephemeral HTTP server.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import http from "node:http";
import { createRequire } from "node:module";
import path from "node:path";

const ROOT = process.cwd();
const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".csv": "text/csv; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".xml": "application/xml",
  ".woff2": "font/woff2",
};

type PageTarget = {
  label: string;
  lang: "cs" | "en";
  kind: "charts" | "devices" | "districts" | "methodology";
  path: string;
};

type PlaywrightModule = {
  chromium: {
    launch: () => Promise<{
      newPage: (opts: { viewport: { width: number; height: number } }) => Promise<{
        on: (event: string, fn: (arg: unknown) => void) => void;
        goto: (url: string, opts: { waitUntil: string; timeout?: number }) => Promise<void>;
        waitForTimeout: (ms: number) => Promise<void>;
        evaluate: <T>(expr: string) => Promise<T>;
        fill: (sel: string, val: string) => Promise<void>;
        check: (sel: string) => Promise<void>;
        uncheck: (sel: string) => Promise<void>;
        click: (sel: string) => Promise<void>;
        waitForEvent: (
          ev: string,
          opts?: { timeout?: number }
        ) => Promise<{ suggestedFilename: () => string }>;
        close: () => Promise<void>;
      }>;
      close: () => Promise<void>;
    }>;
  };
};

// Playwright stays out of package.json so a plain `pnpm install` pulls no browser. CI installs a
// pinned copy into /tmp/pw (web-qa.yml) and points PLAYWRIGHT_MODULE at it; bump the pin there.
function loadPlaywright(): PlaywrightModule {
  const req = createRequire(import.meta.url);
  const candidates = [
    process.env.PLAYWRIGHT_MODULE ? path.resolve(ROOT, process.env.PLAYWRIGHT_MODULE) : null,
    "playwright",
    path.resolve(ROOT, "node_modules/playwright"),
  ].filter((x): x is string => Boolean(x));

  for (const mod of candidates) {
    if (mod !== "playwright" && !existsSync(mod)) continue;
    try {
      return req(mod) as PlaywrightModule;
    } catch {
      // Try next candidate
    }
  }
  throw new Error(
    "Playwright není dostupný. Nainstalujte jej (např. `npm i --no-save playwright && npx playwright install chromium`) nebo nastavte PLAYWRIGHT_MODULE."
  );
}

async function startStaticServer(): Promise<{ server: http.Server; baseUrl: string }> {
  const server = http.createServer(async (request, res) => {
    const rawPath = decodeURIComponent((request.url || "/").split("?")[0] ?? "/");
    let rel = rawPath === "/" ? "docs/index.html" : rawPath.replace(/^\/+/, "");
    if (rel.endsWith("/")) rel = `${rel}index.html`;
    const full = path.resolve(ROOT, rel);
    if (!full.startsWith(`${path.resolve(ROOT)}${path.sep}`)) {
      res.writeHead(403);
      res.end("Forbidden");
      return;
    }
    try {
      const data = await readFile(full);
      res.writeHead(200, {
        "Content-Type": MIME[path.extname(full)] ?? "application/octet-stream",
      });
      res.end(data);
    } catch {
      res.writeHead(404);
      res.end("Not found");
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  if (!addr || typeof addr === "string") throw new Error("Nepodařilo se otevřít lokální port.");
  return { server, baseUrl: `http://127.0.0.1:${addr.port}` };
}

async function main() {
  const expectedCharts = (await readdir(path.join(ROOT, "visualizations"))).filter((f) =>
    f.endsWith(".vl.json")
  ).length;
  const { chromium } = loadPlaywright();
  const { server, baseUrl } = await startStaticServer();
  const browser = await chromium.launch();

  try {
    const targets: PageTarget[] = [
      { label: "cs/index", lang: "cs", kind: "charts", path: "/docs/index.html" },
      { label: "cs/pomucky", lang: "cs", kind: "devices", path: "/docs/pomucky.html" },
      { label: "cs/okresy", lang: "cs", kind: "districts", path: "/docs/okresy.html" },
      { label: "cs/metodika", lang: "cs", kind: "methodology", path: "/docs/metodika.html" },
      { label: "en/index", lang: "en", kind: "charts", path: "/docs/en/index.html" },
      { label: "en/devices", lang: "en", kind: "devices", path: "/docs/en/devices.html" },
      { label: "en/districts", lang: "en", kind: "districts", path: "/docs/en/districts.html" },
      {
        label: "en/methodology",
        lang: "en",
        kind: "methodology",
        path: "/docs/en/methodology.html",
      },
    ];

    for (const target of targets) {
      for (const vp of [
        { name: `${target.label}/1440`, width: 1440, height: 900 },
        { name: `${target.label}/375`, width: 375, height: 812 },
        { name: `${target.label}/320`, width: 320, height: 844 },
      ]) {
        const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
        const errors: string[] = [];
        page.on("console", (m) => {
          const msg = m as { type: () => string; text: () => string };
          const text = msg.text();
          if (msg.type() === "error") errors.push(`CONSOLE: ${text}`);
          if (
            msg.type() === "warning" &&
            /Data ingestion failed|EvalError|Content Security Policy|Infinite extent/i.test(text)
          ) {
            errors.push(`CONSOLE_WARN: ${text}`);
          }
        });
        page.on("pageerror", (e) => errors.push(`PAGEERR: ${(e as Error).message}`));
        page.on("response", (r) => {
          const resp = r as { status: () => number; url: () => string };
          if (resp.status() >= 400 && !resp.url().endsWith("favicon.ico")) {
            errors.push(`HTTP ${resp.status()}: ${resp.url()}`);
          }
          if (/fonts\.googleapis\.com|fonts\.gstatic\.com/i.test(resp.url())) {
            errors.push(`EXTERNAL_FONT: ${resp.url()}`);
          }
        });

        await page.goto(`${baseUrl}${target.path}`, { waitUntil: "networkidle", timeout: 30000 });
        if (target.kind === "charts") {
          // 1. Default Featured tab shows 6 selected charts.
          const expectedFeatured = await page.evaluate<number>(
            'document.querySelectorAll("section.chart-section[data-featured]").length'
          );
          assert.equal(expectedFeatured, 6, `${vp.name}: expected 6 featured charts in markup`);
          const initialVisible = await page.evaluate<number>(
            'document.querySelectorAll("section.chart-section:not([hidden])").length'
          );
          assert.equal(
            initialVisible,
            expectedFeatured,
            `${vp.name}: expected ${expectedFeatured} visible charts on default Featured tab`
          );

          // 2. Filter to NDR group and confirm exact count.
          await page.click('.chart-tab[data-chart-group="ndr"]');
          await page.waitForTimeout(150);
          const expectedNdr = await page.evaluate<number>(
            "document.querySelectorAll('section.chart-section[data-chart-group=\"ndr\"]').length"
          );
          assert.ok(
            expectedNdr >= 10,
            `${vp.name}: expected >= 10 NDR chart sections in markup, got ${expectedNdr}`
          );
          const ndrVisible = await page.evaluate<number>(
            'document.querySelectorAll("section.chart-section:not([hidden])").length'
          );
          assert.equal(
            ndrVisible,
            expectedNdr,
            `${vp.name}: expected ${expectedNdr} visible NDR charts when filtering`
          );

          // 3. Switch to All tab and verify ALL 25 charts mount with live SVG data marks.
          await page.click('.chart-tab[data-chart-group="all"]');
          for (let attempt = 0; attempt < 30; attempt++) {
            const readyCount = await page.evaluate<number>(`(() => {
              return [...document.querySelectorAll(".chart-mount")].filter((el) => {
                const svg = el.querySelector("svg");
                return svg && svg.querySelectorAll('g.role-mark path, g[aria-roledescription="bar"], g[aria-roledescription="line mark"], g[aria-roledescription="point"]').length >= 1;
              }).length;
            })()`);
            if (readyCount >= expectedCharts) break;
            await page.waitForTimeout(200);
          }
          const allVisible = await page.evaluate<number>(
            'document.querySelectorAll("section.chart-section:not([hidden])").length'
          );
          assert.equal(
            allVisible,
            expectedCharts,
            `${vp.name}: expected all ${expectedCharts} charts visible on All tab`
          );
        } else {
          await page.waitForTimeout(350);
        }

        const snap = await page.evaluate<{
          overflow: number;
          lang: string | null;
          h1Count: number;
          hasSkipLink: boolean;
          dupIds: string[];
          unlabeledInputs: number;
          missingAlt: number;
          mounts: Array<{ id: string; hasSvg: boolean; svgW: number; dataMarks: number }>;
          vzpRows: number;
          districtRows: number;
          changelogRows: number;
          provenanceRows: number;
          calcText: string;
        }>(`(() => {
          const mounts = [...document.querySelectorAll(".chart-mount")].map((el) => {
            const svg = el.querySelector("svg");
            const dataMarks = svg
              ? svg.querySelectorAll('g.role-mark path, g[aria-roledescription="bar"], g[aria-roledescription="line mark"], g[aria-roledescription="point"]').length
              : 0;
            return {
              id: el.id,
              hasSvg: Boolean(svg),
              svgW: svg ? Math.round(svg.getBoundingClientRect().width) : 0,
              dataMarks,
            };
          });
          const ids = [...document.querySelectorAll("[id]")].map((e) => e.id);
          const dupIds = ids.filter((id, i) => ids.indexOf(id) !== i);
          const unlabeledInputs = [...document.querySelectorAll("input, select")].filter((el) => {
            const id = el.getAttribute("id");
            const hasLabel =
              el.hasAttribute("aria-label") ||
              Boolean(el.closest("label")) ||
              Boolean(id && document.querySelector('label[for="' + id + '"]'));
            return !hasLabel;
          }).length;
          const missingAlt = [...document.querySelectorAll("img")].filter(
            (img) => !(img.getAttribute("alt") || "").trim()
          ).length;
          return {
            overflow: document.documentElement.scrollWidth - window.innerWidth,
            lang: document.documentElement.getAttribute("lang"),
            h1Count: document.querySelectorAll("h1").length,
            hasSkipLink: Boolean(document.querySelector('a.skip-link[href="#main"]')),
            dupIds,
            unlabeledInputs,
            missingAlt,
            mounts,
            vzpRows: document.querySelectorAll("#vzp-cgm-body tr").length,
            districtRows: document.querySelectorAll("#district-body tr").length,
            changelogRows: document.querySelectorAll("#vzp-changelog-body tr").length,
            provenanceRows: document.querySelectorAll("#provenance-body tr").length,
            calcText: (document.querySelector(".calc-results")?.textContent || "").trim(),
          };
        })()`);

        assert.equal(errors.length, 0, `${vp.name}: browser errors: ${errors.join("; ")}`);
        assert.equal(snap.overflow, 0, `${vp.name}: horizontal overflow ${snap.overflow}px`);
        assert.equal(snap.lang, target.lang, `${vp.name}: expected lang="${target.lang}"`);
        assert.equal(snap.h1Count, 1, `${vp.name}: expected exactly 1 <h1>`);
        assert.equal(snap.hasSkipLink, true, `${vp.name}: missing skip-link`);
        assert.deepEqual(snap.dupIds, [], `${vp.name}: duplicate DOM IDs`);
        assert.equal(snap.unlabeledInputs, 0, `${vp.name}: unlabeled form controls`);
        assert.equal(snap.missingAlt, 0, `${vp.name}: images missing alt`);

        if (target.kind === "charts") {
          assert.equal(snap.mounts.length, expectedCharts, `${vp.name}: chart mount count`);
          for (const m of snap.mounts) {
            assert.ok(
              m.hasSvg && m.svgW >= 250 && m.dataMarks >= 1,
              `${vp.name}: chart #${m.id} missing data marks (svgW=${m.svgW}, marks=${m.dataMarks})`
            );
          }
          if (vp.width === 1440) {
            // 4. Verify 4-step intro story stepper + interactive Region Explorer (Line | Map | Table) + glossary.
            await page.click('.story-step-btn[data-step="2"]');
            const step2Open = await page.evaluate<boolean>(
              '!document.getElementById("story-panel-2").hidden'
            );
            assert.equal(step2Open, true, `${vp.name}: intro story step 2 failed to open`);

            const linePaths = await page.evaluate<number>(
              'document.querySelectorAll("#rex-stage svg.explorer-svg path").length'
            );
            assert.ok(linePaths >= 4, `${vp.name}: region explorer line view missing paths`);

            await page.click('.rex-view-tab[data-view="map"]');
            await page.waitForTimeout(100);
            const mapRegions = await page.evaluate<number>(
              'document.querySelectorAll("#rex-stage .rex-map-region:not(.rex-map-callout)").length'
            );
            assert.equal(mapRegions, 14, `${vp.name}: region explorer map expected 14 regions`);
            const pragueCallouts = await page.evaluate<number>(
              'document.querySelectorAll("#rex-stage .rex-map-callout").length'
            );
            assert.equal(
              pragueCallouts,
              1,
              `${vp.name}: region explorer map expected 1 Prague callout`
            );

            await page.click('.rex-view-tab[data-view="table"]');
            await page.waitForTimeout(100);
            const tableRows = await page.evaluate<number>(
              'document.querySelectorAll("#rex-stage tbody tr").length'
            );
            assert.equal(tableRows, 14, `${vp.name}: region explorer table expected 14 rows`);

            await page.click('.glossary-term[data-glossary-key="esp2013"]');
            const glossOpen = await page.evaluate<boolean>(
              '!document.getElementById("rex-glossary-panel").hidden'
            );
            assert.equal(glossOpen, true, `${vp.name}: inline glossary popover failed to open`);
            await page.click(".rex-glossary-close");

            const dlPromise = page.waitForEvent("download", { timeout: 15000 });
            await page.click('.png-btn[data-png-target="vis-1"]');
            const dl = await dlPromise;
            assert.equal(dl.suggestedFilename(), "01-ndr-tech-adoption-15y.png");
          }
        } else if (target.kind === "devices") {
          assert.ok(snap.vzpRows >= 15, `${vp.name}: expected >= 15 VZP rows, got ${snap.vzpRows}`);
          assert.ok(snap.changelogRows >= 1, `${vp.name}: expected VZP changelog rows`);
          const expectedCur = target.lang === "en" ? "CZK" : "Kč";
          assert.ok(snap.calcText.includes(expectedCur), `${vp.name}: calc missing ${expectedCur}`);
          if (vp.width === 1440) {
            await page.fill("#vzp-search", "Dexcom");
            await page.waitForTimeout(120);
            const dexcomCount = await page.evaluate<number>(
              'document.querySelectorAll("#vzp-cgm-body tr").length'
            );
            assert.ok(dexcomCount >= 1 && dexcomCount < snap.vzpRows, `${vp.name}: search failed`);
            await page.check("#vzp-zero-only");
            await page.uncheck("#vzp-zero-only");
            await page.fill("#vzp-search", "");
            await page.click('.vzp-tab[data-vzp-category="insulin_pump"]');
            await page.waitForTimeout(120);
            const pumpCount = await page.evaluate<number>(
              'document.querySelectorAll("#vzp-cgm-body tr").length'
            );
            assert.ok(pumpCount >= 6, `${vp.name}: expected >= 6 insulin pumps, got ${pumpCount}`);
          }
        } else if (target.kind === "districts") {
          assert.equal(snap.districtRows, 77, `${vp.name}: expected 77 districts`);
        } else if (target.kind === "methodology") {
          assert.ok(snap.provenanceRows >= 8, `${vp.name}: expected >= 8 provenance sources`);
        }

        console.log(`[audit:web] ${vp.name}: PASS (overflow=0, errors=0)`);
        await page.close();
      }
    }
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error("[audit:web] FAIL:", err instanceof Error ? err.message : err);
  process.exit(1);
});
