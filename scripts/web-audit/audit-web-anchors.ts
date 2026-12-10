// In-page jump checks for scripts/audit-web.ts: every "Zobrazit graf ↓" style link must land with its
// heading visible below the sticky bars, also when the target chart group was hidden before the jump.
import assert from "node:assert/strict";
import type { AuditBrowserType, AuditPage } from "./audit-web-snap.ts";

type JumpResult = { href: string; headTop: number; headBottom: number; barsBottom: number };

const VIEWPORTS = [
  { label: "1280x800", width: 1280, height: 800, hasTouch: false, isMobile: false },
  { label: "390x844", width: 390, height: 844, hasTouch: true, isMobile: true },
];

// Runs in the page: optionally jump to one hash from the top, wait until scrolling settles,
// then measure the target heading against the sticky bars.
const MEASURE_JUMP = `async (href, jump) => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  if (jump) {
    history.replaceState(null, "", location.pathname + location.search);
    window.scrollTo({ top: 0, behavior: "instant" });
    await wait(150);
    location.hash = href;
  }
  let last = -1;
  for (let i = 0, still = 0; i < 60 && still < 4; i += 1) {
    await wait(200);
    still = Math.round(window.scrollY) === last ? still + 1 : 0;
    last = Math.round(window.scrollY);
  }
  const target = document.getElementById(href.slice(1));
  const head = target.querySelector("h2, h3") || target;
  const r = head.getBoundingClientRect();
  const barsBottom = Math.max(0, ...[...document.querySelectorAll("body *")]
    .filter((el) => /sticky|fixed/.test(getComputedStyle(el).position))
    .map((el) => el.getBoundingClientRect())
    .filter((b) => b.height > 0 && b.height < 200 && b.top >= 0 && b.top < 120)
    .map((b) => b.bottom));
  return { href, headTop: Math.round(r.top), headBottom: Math.round(r.bottom), barsBottom: Math.round(barsBottom) };
}`;

function assertVisible(label: string, j: JumpResult, innerHeight: number): void {
  assert.ok(
    j.headTop >= j.barsBottom && j.headBottom <= innerHeight,
    `${label} ${j.href}: heading at ${j.headTop}-${j.headBottom}px, sticky bars end at ${j.barsBottom}px`
  );
}

/** Opens every in-page section link on both home pages and checks where the reader lands. */
export async function runAnchorJumpChecks(
  browser: Awaited<ReturnType<AuditBrowserType["launch"]>>,
  baseUrl: string
): Promise<void> {
  for (const vp of VIEWPORTS) {
    for (const path of ["/docs/", "/docs/en/"]) {
      const label = `anchors${path}${vp.label}`;
      const ctx = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        hasTouch: vp.hasTouch,
        isMobile: vp.isMobile,
      });
      const page: AuditPage = await ctx.newPage();
      try {
        await page.goto(`${baseUrl}${path}`, { waitUntil: "load", timeout: 30000 });
        // Links come from the page itself, so a new finding card is checked without editing this file.
        const hrefs = await page.evaluate<string[]>(
          `[...new Set([...document.querySelectorAll('a.finding-jump[href^="#"], a.chart-fig-num[href^="#"], a[href^="#sekce-"]')].map((a) => a.getAttribute("href")))].filter((h) => document.getElementById(h.slice(1)))`
        );
        assert.ok(hrefs.length >= 3, `${label}: expected section links, found ${hrefs.length}`);
        for (const href of hrefs) {
          const j = await page.evaluate<JumpResult>(
            `(${MEASURE_JUMP})(${JSON.stringify(href)}, true)`
          );
          assertVisible(label, j, vp.height);
        }
        // A shared link straight into a hidden chart group must land the same way.
        await page.goto(`${baseUrl}${path}?group=ndr#sekce-kraje`, {
          waitUntil: "load",
          timeout: 30000,
        });
        const fresh = await page.evaluate<JumpResult>(`(${MEASURE_JUMP})("#sekce-kraje", false)`);
        assertVisible(`${label} fresh`, fresh, vp.height);
        console.log(`[audit:web] ${label}: PASS (${hrefs.length} section links + fresh deep link)`);
      } finally {
        await ctx.close();
      }
    }
  }
}
