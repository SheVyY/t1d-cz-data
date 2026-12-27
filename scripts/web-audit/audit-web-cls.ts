// Layout-shift guard for scripts/audit-web.ts. Every page loads with its data and web fonts held
// back, as on a slow phone, and the layout shift while they arrive must stay under Google's 0.1.
// Pages come from docs/ itself, so a new page is checked without editing this file.
import assert from "node:assert/strict";
import { listDocsHtml } from "../../src/meta-date-sync.ts";
import { answerMcpLocally, type AuditRoute } from "./audit-web-mcp.ts";
import type { AuditBrowserType, AuditPage } from "./audit-web-snap.ts";

const CLS_LIMIT = 0.1;
// Data first, fonts later: both land after the first paint, which is when a missing reserve shows.
const DATA_DELAY_MS = 700;
const FONT_DELAY_MS = 1400;
// A page counts as loaded after one settle window with no request starting or finishing.
const SETTLE_MS = 1200;
const MAX_SETTLE_ROUNDS = 8;

const VIEWPORTS = [
  { label: "412x823", width: 412, height: 823, hasTouch: true, isMobile: true },
  { label: "820x1180", width: 820, height: 1180, hasTouch: true, isMobile: true },
  { label: "1350x940", width: 1350, height: 940, hasTouch: false, isMobile: false },
];

type Route = AuditRoute & { continue: () => Promise<void> };
type ClsContext = {
  route: (pattern: string, handler: (route: Route) => Promise<void>) => Promise<void>;
  on: (event: "requestfinished" | "requestfailed", listener: (request: unknown) => void) => void;
  addInitScript: (script: { content: string }) => Promise<void>;
  newPage: () => Promise<AuditPage>;
  close: () => Promise<void>;
};
type ClsResult = { cls: number; worst: string[] };

// Runs in the page before any script: CLS as Google counts it, the largest session window
// (shifts less than 1 s apart, at most 5 s long), plus where the biggest shifts came from.
const OBSERVE = `(() => {
  const s = (window.__cls = { cls: 0, cur: 0, first: 0, last: 0, entries: [] });
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) {
      if (e.hadRecentInput) continue;
      const join = s.cur > 0 && e.startTime - s.last < 1000 && e.startTime - s.first < 5000;
      s.cur = join ? s.cur + e.value : e.value;
      if (!join) s.first = e.startTime;
      s.last = e.startTime;
      s.cls = Math.max(s.cls, s.cur);
      const moved = e.sources.map((src) => {
        const n = src.node;
        const name = n && n.nodeType === 1 ? n.tagName.toLowerCase() + (n.id ? "#" + n.id : n.className ? "." + String(n.className).split(" ")[0] : "") : "text";
        return name + " y" + Math.round(src.previousRect.y) + "→" + Math.round(src.currentRect.y);
      });
      s.entries.push({ v: e.value, t: Math.round(e.startTime), moved });
    }
  }).observe({ type: "layout-shift", buffered: true });
})();`;

const READ = `(() => {
  const s = window.__cls;
  const worst = [...s.entries].sort((a, b) => b.v - a.v).slice(0, 3)
    .map((e) => e.v.toFixed(3) + " @" + e.t + "ms " + e.moved.join(", "));
  return { cls: s.cls, worst };
})()`;

/** Requests in flight and a counter that moves on every start or end, for the settle check.
 *  A set, not a number: requests the route never saw (data: URLs) must not unbalance it. */
type Traffic = { open: Set<unknown>; events: number };

async function hold(ctx: ClsContext): Promise<Traffic> {
  const traffic: Traffic = { open: new Set(), events: 0 };
  const settled = (request: unknown) => {
    if (traffic.open.delete(request)) traffic.events += 1;
  };
  ctx.on("requestfinished", settled);
  ctx.on("requestfailed", settled);
  await ctx.route("**/*", async (route) => {
    const request = route.request();
    traffic.open.add(request);
    traffic.events += 1;
    const url = request.url();
    const delay = url.endsWith(".woff2")
      ? FONT_DELAY_MS
      : /\/(data|visualizations)\//.test(url)
        ? DATA_DELAY_MS
        : 0;
    if (delay) await new Promise((r) => setTimeout(r, delay));
    await route.continue();
  });
  return traffic;
}

/** Waits for a full settle window in which no request starts or ends (instead of networkidle,
 *  which the audit avoids): data, charts drawn from it and fonts have then all arrived. */
async function settle(page: AuditPage, traffic: Traffic, label: string): Promise<void> {
  for (let round = 0; round < MAX_SETTLE_ROUNDS; round += 1) {
    const before = traffic.events;
    await page.evaluate(
      `document.fonts.ready.then(() => new Promise((r) => setTimeout(r, ${SETTLE_MS})))`
    );
    if (traffic.open.size === 0 && traffic.events === before) return;
  }
  throw new Error(`${label}: requests still loading after ${MAX_SETTLE_ROUNDS} settle windows`);
}

/** Loads every docs page on a phone, a tablet and a desktop and checks its layout shift. */
export async function runLayoutShiftChecks(
  chromium: AuditBrowserType,
  baseUrl: string,
  root: string
): Promise<void> {
  const pages = await listDocsHtml(root);
  // Headless Chromium on Linux (CI) rounds glyph widths to whole pixels, so lines wrap unlike in a
  // desktop browser and the guard fails on shifts no reader sees. Unhinted text measures like macOS.
  const browser = await chromium.launch({ args: ["--font-render-hinting=none"] });
  try {
    await checkEveryPage(browser, baseUrl, pages);
  } finally {
    await browser.close();
  }
}

async function checkEveryPage(
  browser: Awaited<ReturnType<AuditBrowserType["launch"]>>,
  baseUrl: string,
  pages: string[]
): Promise<void> {
  for (const vp of VIEWPORTS) {
    for (const file of pages) {
      const label = `cls /${file} ${vp.label}`;
      const ctx = (await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        hasTouch: vp.hasTouch,
        isMobile: vp.isMobile,
      })) as unknown as ClsContext;
      try {
        const traffic = await hold(ctx);
        await answerMcpLocally(ctx);
        await ctx.addInitScript({ content: OBSERVE });
        const page = await ctx.newPage();
        await page.goto(`${baseUrl}/${file}`, { waitUntil: "load", timeout: 30000 });
        await settle(page, traffic, label);
        const { cls, worst } = await page.evaluate<ClsResult>(READ);
        assert.ok(
          cls < CLS_LIMIT,
          `${label}: layout shift ${cls.toFixed(3)} ≥ ${CLS_LIMIT}; largest: ${worst.join(" | ")}`
        );
        console.log(`[audit:web] ${label}: PASS (CLS=${cls.toFixed(3)})`);
      } finally {
        await ctx.close();
      }
    }
  }
}
