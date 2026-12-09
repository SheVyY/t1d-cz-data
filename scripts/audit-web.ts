// Automated Playwright visual, mobile/tablet, WebKit, dark-mode, PNG export, and a11y audit (#33).
// Runs locally (`pnpm audit:web`) or in `.github/workflows/web-qa.yml` against an ephemeral server.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import http from "node:http";
import { createRequire } from "node:module";
import path from "node:path";
import {
  collectAuditSnap,
  runDesktopAndTabletChecks,
  runMobileInteractiveChecks,
  type AuditBrowserType,
  type AuditPage,
  type PageTarget,
} from "./audit-web-checks.ts";
import { runWave2DeepLinkChecks } from "./audit-web-wave2.ts";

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

type PlaywrightModule = {
  chromium: AuditBrowserType;
  webkit: AuditBrowserType;
};

type ViewportCase = {
  suffix: string;
  width: number;
  height: number;
  hasTouch: boolean;
  isMobile: boolean;
  colorScheme?: "light" | "dark";
  verifyAllCharts?: boolean;
};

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
    "Playwright není dostupný. Nainstalujte jej (např. `npm i --no-save playwright && npx playwright install chromium webkit`) nebo nastavte PLAYWRIGHT_MODULE."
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

async function waitForChartsMounted(page: AuditPage, expectedCount: number): Promise<void> {
  for (let attempt = 0; attempt < 35; attempt++) {
    const readyCount = await page.evaluate<number>(`(() => {
      return [...document.querySelectorAll("section.chart-section:not([hidden]) .chart-mount")].filter((el) => {
        const svg = el.querySelector("svg");
        return svg && svg.querySelectorAll('g.role-mark path, g[aria-roledescription="bar"], g[aria-roledescription="line mark"], g[aria-roledescription="point"]').length >= 1;
      }).length;
    })()`);
    if (readyCount >= expectedCount) break;
    await page.waitForTimeout(200);
  }
}

async function auditTargetViewport(
  browser: Awaited<ReturnType<AuditBrowserType["launch"]>>,
  engineName: string,
  baseUrl: string,
  target: PageTarget,
  vp: ViewportCase,
  expectedCharts: number
): Promise<void> {
  const name = `${engineName}/${target.label}/${vp.suffix}`;
  const context = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    hasTouch: vp.hasTouch,
    isMobile: vp.isMobile,
    colorScheme: vp.colorScheme ?? "light",
  });
  const page = await context.newPage();
  const errors: string[] = [];

  page.on("console", (m) => {
    const msg = m as { type: () => string; text: () => string };
    const text = msg.text();
    if (msg.type() === "error") errors.push(`CONSOLE_ERR: ${text}`);
    if (msg.type() === "warning") errors.push(`CONSOLE_WARN: ${text}`);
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

  try {
    await page.goto(`${baseUrl}${target.path}`, { waitUntil: "networkidle", timeout: 30000 });

    if (target.kind === "charts") {
      const expectedFeatured = await page.evaluate<number>(
        'document.querySelectorAll("section.chart-section[data-featured]").length'
      );
      assert.equal(expectedFeatured, 6, `${name}: expected 6 featured charts`);
      const initialVisible = await page.evaluate<number>(
        'document.querySelectorAll("section.chart-section:not([hidden])").length'
      );
      assert.equal(initialVisible, expectedFeatured, `${name}: expected 6 visible featured charts`);
      await waitForChartsMounted(page, expectedFeatured);

      if (vp.verifyAllCharts) {
        await page.click('.chart-tab[data-chart-group="ndr"]');
        await page.waitForTimeout(120);
        const expectedNdr = await page.evaluate<number>(
          "document.querySelectorAll('section.chart-section[data-chart-group=\"ndr\"]').length"
        );
        const ndrVisible = await page.evaluate<number>(
          'document.querySelectorAll("section.chart-section:not([hidden])").length'
        );
        assert.equal(ndrVisible, expectedNdr, `${name}: NDR tab count mismatch`);

        await page.click('.chart-tab[data-chart-group="all"]');
        await waitForChartsMounted(page, expectedCharts);
        const allVisible = await page.evaluate<number>(
          'document.querySelectorAll("section.chart-section:not([hidden])").length'
        );
        assert.equal(allVisible, expectedCharts, `${name}: expected all ${expectedCharts} charts`);
      }
    } else {
      await page.waitForTimeout(350);
    }

    const snap = await collectAuditSnap(page);
    assert.equal(errors.length, 0, `${name}: browser issues: ${errors.join("; ")}`);
    assert.equal(snap.overflow, 0, `${name}: horizontal overflow ${snap.overflow}px`);
    assert.equal(snap.lang, target.lang, `${name}: expected lang="${target.lang}"`);
    assert.equal(snap.h1Count, 1, `${name}: expected 1 <h1>`);
    assert.equal(snap.hasSkipLink, true, `${name}: missing skip-link`);
    assert.deepEqual(snap.dupIds, [], `${name}: duplicate DOM IDs`);
    assert.equal(snap.unlabeledInputs, 0, `${name}: unlabeled inputs`);
    assert.equal(snap.missingAlt, 0, `${name}: images missing alt`);
    assert.ok(
      snap.topBarH > 0 && snap.topBarH <= 64,
      `${name}: .top-bar height ${snap.topBarH}px > 64px`
    );
    assert.equal(
      snap.bottomNavVisible,
      vp.width < 768,
      `${name}: .bottom-nav visibility mismatch at ${vp.width}px`
    );
    assert.deepEqual(snap.smallInputs, [], `${name}: inputs with font-size < 16px`);
    assert.equal(snap.storageLen, 0, `${name}: passive localStorage write detected`);
    if (vp.colorScheme === "dark") {
      assert.equal(snap.bodyBg, "rgb(11, 20, 26)", `${name}: dark mode body background mismatch`);
    }

    if (target.kind === "charts") {
      const checkedMounts = vp.verifyAllCharts
        ? snap.mounts
        : snap.mounts.filter((m) => m.hasSvg && m.svgW > 0);
      assert.ok(
        checkedMounts.length >= (vp.verifyAllCharts ? expectedCharts : 6),
        `${name}: insufficient rendered charts (${checkedMounts.length})`
      );
      const minSvgW = vp.width < 360 ? 220 : 240;
      for (const m of checkedMounts) {
        assert.ok(
          m.hasSvg && m.svgW >= minSvgW && m.dataMarks >= 1,
          `${name}: chart #${m.id} invalid (svgW=${m.svgW}, marks=${m.dataMarks})`
        );
        assert.ok(
          m.minEffFont >= 9.5,
          `${name}: chart #${m.id} effective font ${m.minEffFont}px < 9.5px`
        );
        assert.deepEqual(
          m.clippedTexts,
          [],
          `${name}: chart #${m.id} clipped SVG text: ${m.clippedTexts.join(", ")}`
        );
      }
      assert.ok(
        snap.rexLineMinFont >= 9.5,
        `${name}: region explorer effective font ${snap.rexLineMinFont}px < 9.5px`
      );
      assert.deepEqual(snap.rexLineClipped, [], `${name}: region explorer clipped SVG text`);
      if (vp.width >= 768) {
        assert.equal(snap.rexCols, 2, `${name}: .rex-grid should be 2 columns from 768px`);
      }
    } else if (target.kind === "devices") {
      assert.ok(snap.vzpRows >= 15, `${name}: expected >= 15 VZP rows`);
      assert.ok(snap.changelogRows >= 1, `${name}: expected VZP changelog rows`);
      const expectedCur = target.lang === "en" ? "CZK" : "Kč";
      assert.ok(snap.calcText.includes(expectedCur), `${name}: calc missing ${expectedCur}`);
      if (vp.width < 768) {
        assert.ok(snap.vzpCards >= 15, `${name}: expected >= 15 mobile VZP cards`);
      } else if (vp.width >= 768 && vp.width < 960) {
        assert.equal(
          snap.calcCols,
          2,
          `${name}: tablet portrait .calc-controls should be 2 columns`
        );
      } else if (vp.width >= 960) {
        assert.equal(
          snap.devicesWorkspaceCols,
          2,
          `${name}: >= 960px devices workspace should be 2 columns`
        );
      }
    } else if (target.kind === "districts") {
      assert.equal(snap.districtRows, 77, `${name}: expected 77 district table rows`);
      if (vp.width < 768) {
        assert.equal(snap.districtCards, 77, `${name}: expected 77 mobile district cards`);
        if (vp.width >= 375) {
          assert.ok(
            snap.firstDistrictCardTop < vp.height,
            `${name}: first district card top=${snap.firstDistrictCardTop}px not visible on first screen`
          );
        }
      }
    } else if (target.kind === "methodology") {
      assert.ok(snap.provenanceRows >= 8, `${name}: expected >= 8 provenance rows`);
      if (vp.width >= 768) {
        assert.equal(
          snap.editorialCols,
          2,
          `${name}: .editorial-pair should be 2 columns from 768px`
        );
      }
    }

    if (vp.colorScheme !== "dark") {
      if (vp.width === 375 && engineName === "chromium") {
        await runMobileInteractiveChecks(page, target, name);
      } else if ((vp.width === 1440 || vp.width === 820) && engineName === "chromium") {
        await runDesktopAndTabletChecks(page, target, name, vp.width);
      }
    }

    assert.equal(errors.length, 0, `${name}: errors after interactions: ${errors.join("; ")}`);
    console.log(`[audit:web] ${name}: PASS (overflow=0, topBar=${snap.topBarH}px, warnings=0)`);
  } finally {
    await context.close();
  }
}

async function main() {
  const expectedCharts = (await readdir(path.join(ROOT, "visualizations"))).filter((f) =>
    f.endsWith(".vl.json")
  ).length;
  const { chromium, webkit } = loadPlaywright();
  const { server, baseUrl } = await startStaticServer();

  const targets: PageTarget[] = [
    { label: "cs/index", lang: "cs", kind: "charts", path: "/docs/index.html" },
    { label: "cs/pomucky", lang: "cs", kind: "devices", path: "/docs/pomucky.html" },
    { label: "cs/okresy", lang: "cs", kind: "districts", path: "/docs/okresy.html" },
    { label: "cs/metodika", lang: "cs", kind: "methodology", path: "/docs/metodika.html" },
    { label: "en/index", lang: "en", kind: "charts", path: "/docs/en/index.html" },
    { label: "en/devices", lang: "en", kind: "devices", path: "/docs/en/devices.html" },
    { label: "en/districts", lang: "en", kind: "districts", path: "/docs/en/districts.html" },
    { label: "en/methodology", lang: "en", kind: "methodology", path: "/docs/en/methodology.html" },
  ];

  const chromiumViewports: ViewportCase[] = [
    {
      suffix: "1440",
      width: 1440,
      height: 900,
      hasTouch: false,
      isMobile: false,
      verifyAllCharts: true,
    },
    { suffix: "1024", width: 1024, height: 768, hasTouch: true, isMobile: false },
    { suffix: "820", width: 820, height: 1180, hasTouch: true, isMobile: true },
    { suffix: "768", width: 768, height: 1024, hasTouch: true, isMobile: true },
    { suffix: "430", width: 430, height: 932, hasTouch: true, isMobile: true },
    {
      suffix: "375",
      width: 375,
      height: 812,
      hasTouch: true,
      isMobile: true,
      verifyAllCharts: true,
    },
    { suffix: "320", width: 320, height: 844, hasTouch: true, isMobile: true },
  ];

  const chromiumBrowser = await chromium.launch();
  try {
    for (const target of targets) {
      for (const vp of chromiumViewports) {
        await auditTargetViewport(chromiumBrowser, "chromium", baseUrl, target, vp, expectedCharts);
      }
    }
    // Dark-mode pass across representative CS + EN routes on phone, tablet, and desktop.
    for (const target of targets) {
      await auditTargetViewport(
        chromiumBrowser,
        "chromium",
        baseUrl,
        target,
        {
          suffix: "375-dark",
          width: 375,
          height: 812,
          hasTouch: true,
          isMobile: true,
          colorScheme: "dark",
        },
        expectedCharts
      );
    }
    await auditTargetViewport(
      chromiumBrowser,
      "chromium",
      baseUrl,
      targets[0]!,
      {
        suffix: "1440-dark",
        width: 1440,
        height: 900,
        hasTouch: false,
        isMobile: false,
        colorScheme: "dark",
      },
      expectedCharts
    );
    await runWave2DeepLinkChecks(chromiumBrowser, baseUrl);
  } finally {
    await chromiumBrowser.close();
  }

  // Real WebKit pass (iPhone 390x844 + iPad Air 820x1180 + dark mode).
  const webkitBrowser = await webkit.launch();
  try {
    const wkViewports: ViewportCase[] = [
      { suffix: "390", width: 390, height: 844, hasTouch: true, isMobile: true },
      { suffix: "820", width: 820, height: 1180, hasTouch: true, isMobile: true },
    ];
    for (const target of targets) {
      for (const vp of wkViewports) {
        await auditTargetViewport(webkitBrowser, "webkit", baseUrl, target, vp, expectedCharts);
      }
    }
    await auditTargetViewport(
      webkitBrowser,
      "webkit",
      baseUrl,
      targets[0]!,
      {
        suffix: "390-dark",
        width: 390,
        height: 844,
        hasTouch: true,
        isMobile: true,
        colorScheme: "dark",
      },
      expectedCharts
    );
  } finally {
    await webkitBrowser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error("[audit:web] FAIL:", err instanceof Error ? err.message : err);
  process.exit(1);
});
