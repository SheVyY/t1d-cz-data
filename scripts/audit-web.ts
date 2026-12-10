// Automated Playwright visual, mobile/tablet, WebKit, dark-mode, PNG export, and WCAG 2.2 AA audit (#33).
// Runs locally (`pnpm audit:web`) or in `.github/workflows/web-qa.yml` against an ephemeral server.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import http from "node:http";
import { createRequire } from "node:module";
import path from "node:path";
import { DATASET_SCHEMAS } from "../src/schemas.ts";
import {
  loadAxeBuilder,
  runAxeWcagAudit,
  waitForChartsMounted,
  waitForTargetReady,
  type AxeBuilderCtor,
} from "./web-audit/audit-web-a11y.ts";
import {
  assertSnapContract,
  collectAuditSnap,
  runDesktopAndTabletChecks,
  runMobileInteractiveChecks,
  type AuditBrowserType,
  type AuditCounts,
  type PageTarget,
  type ViewportCase,
} from "./web-audit/audit-web-checks.ts";
import type { BrowserEnv } from "./web-audit/audit-web-snap.ts";
import { runWave2DeepLinkChecks } from "./web-audit/audit-web-deeplinks.ts";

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

/** Derives all expected chart, dataset, district, and VZP counts dynamically from published files. */
async function loadAuditCounts(): Promise<AuditCounts> {
  const [visFiles, vzpRaw, distRaw, summaryRaw, indexHtml] = await Promise.all([
    readdir(path.join(ROOT, "visualizations")),
    readFile(path.join(ROOT, "data", "processed", "vzp-diabetes-devices.json"), "utf8"),
    readFile(path.join(ROOT, "data", "processed", "t1d-ndr-by-district.json"), "utf8"),
    readFile(path.join(ROOT, "data", "processed", "summary-metrics.json"), "utf8"),
    readFile(path.join(ROOT, "docs", "index.html"), "utf8"),
  ]);
  const charts = visFiles.filter((f) => f.endsWith(".vl.json")).length;
  const featuredCharts = (indexHtml.match(/class="chart-section"[^>]*data-featured/g) ?? []).length;
  const summary = JSON.parse(summaryRaw) as {
    datasets: Array<{ name: string; section: string }>;
  };
  assert.equal(
    summary.datasets.length,
    DATASET_SCHEMAS.length,
    "summary-metrics.json dataset count drifted from DATASET_SCHEMAS"
  );
  const vzpRows = (
    JSON.parse(vzpRaw) as {
      rows: Array<{
        vzp_code: string;
        name: string;
        category: string;
        reimbursement_czk: number | null;
        annual_uhs_limit_czk: number | null;
        reimbursement_group: string | null;
      }>;
    }
  ).rows;
  const activeCgm = vzpRows.filter(
    (r) => r.category === "cgm_sensor" && (r.reimbursement_czk ?? 0) > 0
  );
  const activePumps = vzpRows.filter(
    (r) => r.category === "insulin_pump" && (r.reimbursement_czk ?? 0) > 0
  );
  // Pick a non-first active reimbursed CGM sensor so ?senzor= deep-link proves it overrides default index 0.
  const sampleSensor =
    activeCgm.find((r) => r.reimbursement_group === "05.02.04.02") ??
    activeCgm[activeCgm.length - 1];
  assert.ok(sampleSensor, "vzp-diabetes-devices.json must contain at least one active CGM sensor");

  const distRows = (JSON.parse(distRaw) as { rows: Array<{ cohort: string }> }).rows;
  const districts = distRows.filter((r) => r.cohort === "youth_0_19_insulin_only").length;

  return {
    charts,
    featuredCharts: featuredCharts || 6,
    datasets: DATASET_SCHEMAS.length,
    districts,
    section3Datasets: summary.datasets.filter((s) => String(s.section) === "3").length,
    suklDatasets: DATASET_SCHEMAS.filter((s) => s.name.includes("sukl")).length,
    activeCgmCount: activeCgm.length,
    activePumpCount: activePumps.length,
    sampleSensorCode: sampleSensor.vzp_code,
    sampleSensorName: sampleSensor.name,
  };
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

async function auditTargetViewport(
  browser: Awaited<ReturnType<AuditBrowserType["launch"]>>,
  engineName: string,
  baseUrl: string,
  target: PageTarget,
  vp: ViewportCase,
  counts: AuditCounts,
  AxeBuilder: AxeBuilderCtor | null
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
    await page.goto(`${baseUrl}${target.path}`, { waitUntil: "load", timeout: 30000 });
    await waitForTargetReady(page, target, vp, counts, name);

    if (target.kind === "charts" && vp.verifyAllCharts) {
      await page.click('.chart-tab[data-chart-group="ndr"]');
      const expectedNdr = await page.evaluate<number>(
        "document.querySelectorAll('section.chart-section[data-chart-group=\"ndr\"]').length"
      );
      await page.waitForFunction(
        (expected: number) =>
          (globalThis as unknown as BrowserEnv).document.querySelectorAll(
            "section.chart-section:not([hidden])"
          ).length === expected,
        expectedNdr,
        { timeout: 8000 }
      );
      await page.click('.chart-tab[data-chart-group="all"]');
      await page.waitForFunction(
        (expected: number) =>
          (globalThis as unknown as BrowserEnv).document.querySelectorAll(
            "section.chart-section:not([hidden])"
          ).length === expected,
        counts.charts,
        { timeout: 8000 }
      );
      await waitForChartsMounted(page, counts.charts, name);
    }

    const snap = await collectAuditSnap(page);
    assert.equal(errors.length, 0, `${name}: browser issues: ${errors.join("; ")}`);
    assertSnapContract(snap, target, vp, counts, name);

    if (vp.runAxe) {
      await runAxeWcagAudit(AxeBuilder, page, name);
    }

    if (vp.colorScheme !== "dark") {
      if (vp.interactive === "mobile") {
        await runMobileInteractiveChecks(page, target, name, counts);
      } else if (vp.interactive === "tablet-desktop") {
        await runDesktopAndTabletChecks(page, target, name, vp.width, counts);
      }
    }

    assert.equal(errors.length, 0, `${name}: errors after interactions: ${errors.join("; ")}`);
    const axeTag = vp.runAxe && AxeBuilder ? ", axe=0" : "";
    console.log(
      `[audit:web] ${name}: PASS (overflow=0, topBar=${snap.topBarH}px, stickyTop=${snap.topStickyChromeH}px${axeTag}, warnings=0)`
    );
  } finally {
    await context.close();
  }
}

async function main() {
  const counts = await loadAuditCounts();
  const { chromium, webkit } = loadPlaywright();
  const AxeBuilder = loadAxeBuilder(ROOT);
  if (!AxeBuilder) {
    console.warn(
      "[audit:web] WARN: @axe-core/playwright not found, skipping axe WCAG 2.2 AA check"
    );
  }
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
      interactive: "tablet-desktop",
      runAxe: true,
    },
    { suffix: "1280", width: 1280, height: 860, hasTouch: false, isMobile: false },
    { suffix: "1024", width: 1024, height: 768, hasTouch: true, isMobile: false },
    {
      suffix: "820",
      width: 820,
      height: 1180,
      hasTouch: true,
      isMobile: true,
      interactive: "tablet-desktop",
      runAxe: true,
    },
    { suffix: "768", width: 768, height: 1024, hasTouch: true, isMobile: true },
    { suffix: "720x265", width: 720, height: 265, hasTouch: true, isMobile: true },
    { suffix: "430", width: 430, height: 932, hasTouch: true, isMobile: true },
    {
      suffix: "375x635",
      width: 375,
      height: 635,
      hasTouch: true,
      isMobile: true,
      verifyAllCharts: true,
      interactive: "mobile",
      runAxe: true,
    },
    { suffix: "320", width: 320, height: 844, hasTouch: true, isMobile: true },
  ];

  const chromiumBrowser = await chromium.launch();
  try {
    for (const target of targets) {
      for (const vp of chromiumViewports) {
        await auditTargetViewport(
          chromiumBrowser,
          "chromium",
          baseUrl,
          target,
          vp,
          counts,
          AxeBuilder
        );
      }
    }
    for (const target of targets) {
      await auditTargetViewport(
        chromiumBrowser,
        "chromium",
        baseUrl,
        target,
        {
          suffix: "375x635-dark",
          width: 375,
          height: 635,
          hasTouch: true,
          isMobile: true,
          colorScheme: "dark",
          runAxe: true,
        },
        counts,
        AxeBuilder
      );
    }
    for (const idxTarget of [targets[0]!, targets[4]!]) {
      await auditTargetViewport(
        chromiumBrowser,
        "chromium",
        baseUrl,
        idxTarget,
        {
          suffix: "1440-dark",
          width: 1440,
          height: 900,
          hasTouch: false,
          isMobile: false,
          colorScheme: "dark",
          runAxe: true,
        },
        counts,
        AxeBuilder
      );
    }
    await runWave2DeepLinkChecks(chromiumBrowser, baseUrl, counts);
  } finally {
    await chromiumBrowser.close();
  }

  // Real WebKit pass: 375x635 (all charts + mobile interactive), 390, 720x265 landscape, 820 interactive, dark mode.
  const webkitBrowser = await webkit.launch();
  try {
    const wkViewports: ViewportCase[] = [
      {
        suffix: "375x635",
        width: 375,
        height: 635,
        hasTouch: true,
        isMobile: true,
        verifyAllCharts: true,
        interactive: "mobile",
      },
      { suffix: "390", width: 390, height: 844, hasTouch: true, isMobile: true },
      { suffix: "720x265", width: 720, height: 265, hasTouch: true, isMobile: true },
      {
        suffix: "820",
        width: 820,
        height: 1180,
        hasTouch: true,
        isMobile: true,
        interactive: "tablet-desktop",
      },
    ];
    for (const target of targets) {
      for (const vp of wkViewports) {
        await auditTargetViewport(webkitBrowser, "webkit", baseUrl, target, vp, counts, null);
      }
    }
    for (const idxTarget of [targets[0]!, targets[4]!]) {
      await auditTargetViewport(
        webkitBrowser,
        "webkit",
        baseUrl,
        idxTarget,
        {
          suffix: "375x635-dark",
          width: 375,
          height: 635,
          hasTouch: true,
          isMobile: true,
          colorScheme: "dark",
        },
        counts,
        null
      );
    }
  } finally {
    await webkitBrowser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error("[audit:web] FAIL:", err instanceof Error ? err.message : err);
  process.exit(1);
});
