// Deterministic URL deep-link Playwright checks (?okres, ?senzor, ?sekce, ?tabulka) for scripts/audit-web.ts.
import assert from "node:assert/strict";
import { assertOpenDialogContract } from "./audit-web-a11y.ts";
import type { AuditBrowserType, AuditCounts, AuditPage, BrowserEnv } from "./audit-web-snap.ts";

/** Verifies URL deep-link hydration, sheet open contracts, and zero overflow/console errors. */
export async function runWave2DeepLinkChecks(
  browser: Awaited<ReturnType<AuditBrowserType["launch"]>>,
  baseUrl: string,
  counts: AuditCounts
): Promise<void> {
  const cases = [
    {
      label: "deeplink/okres-820",
      url: `${baseUrl}/docs/okresy.html?okres=CZ0643`,
      vp: { width: 820, height: 1180, hasTouch: true, isMobile: true },
      assertFn: async (page: AuditPage) => {
        await page.waitForFunction(
          () => {
            const doc = (globalThis as unknown as BrowserEnv).document;
            return (
              doc.getElementById("district-workspace")?.getAttribute("data-district-view") ===
                "detail" &&
              (
                doc.querySelector("#district-detail-panel .district-detail-name")?.textContent || ""
              ).trim() === "Brno-venkov"
            );
          },
          undefined,
          { timeout: 15000 }
        );
        const hasDest = await page.evaluate<boolean>(
          '(document.getElementById("district-detail-panel")?.textContent || "").includes("Brno-město")'
        );
        assert.equal(hasDest, true, "CZ0643 commuting must show Brno-město destination");
        const enDistrictHref = await page.evaluate<string>(
          'document.querySelector(".nav-lang")?.getAttribute("href") || ""'
        );
        assert.equal(
          enDistrictHref,
          "./en/districts.html?district=CZ0643",
          "okresy language switch link must preserve ?okres= as ?district="
        );
      },
    },
    {
      label: "deeplink/okres-375x635",
      url: `${baseUrl}/docs/en/districts.html?okres=CZ0642`,
      vp: { width: 375, height: 635, hasTouch: true, isMobile: true },
      assertFn: async (page: AuditPage) => {
        await assertOpenDialogContract(page, "district-inspector-sheet", "deeplink/okres-375x635");
        await page.waitForFunction(
          () =>
            (
              (globalThis as unknown as BrowserEnv).document.getElementById("district-sheet-title")
                ?.textContent || ""
            ).trim() === "Brno-město",
          undefined,
          { timeout: 10000 }
        );
      },
    },
    {
      label: "deeplink/senzor-375x635",
      url: `${baseUrl}/docs/pomucky.html?senzor=${counts.sampleSensorCode}`,
      vp: { width: 375, height: 635, hasTouch: true, isMobile: true },
      assertFn: async (page: AuditPage) => {
        await page.waitForFunction(
          (code: string) => {
            const doc = (globalThis as unknown as BrowserEnv).document;
            return (
              doc.getElementById("calc-sensor")?.value === code &&
              (doc.querySelector(".calc-results")?.textContent || "").includes("Kč") &&
              doc.querySelector(".devices-workspace")?.getAttribute("data-mobile-pane") ===
                "calculator"
            );
          },
          counts.sampleSensorCode,
          { timeout: 15000 }
        );
      },
    },
    {
      label: "deeplink/metodika-tabulka-375x635",
      url: `${baseUrl}/docs/metodika.html?tabulka=t1d-ndr-by-district`,
      vp: { width: 375, height: 635, hasTouch: true, isMobile: true },
      assertFn: async (page: AuditPage) => {
        await assertOpenDialogContract(
          page,
          "catalog-inspector-sheet",
          "deeplink/metodika-tabulka-375x635"
        );
        await page.waitForFunction(
          () => {
            const doc = (globalThis as unknown as BrowserEnv).document;
            return (
              (doc.getElementById("catalog-inspector-sheet")?.textContent || "").includes(
                "t1d-ndr-by-district"
              ) && doc.querySelectorAll("#catalog-inspector-sheet .catalog-schema-item").length >= 3
            );
          },
          undefined,
          { timeout: 15000 }
        );
      },
    },
    {
      // The hero router links to charts outside the default tab; a repeat click on the same
      // hash fires no hashchange, so it is checked after the tab hid the chart again.
      label: "router/hidden-tab-390x844",
      url: `${baseUrl}/docs/index.html`,
      vp: { width: 390, height: 844, hasTouch: true, isMobile: true },
      assertFn: async (page: AuditPage) => {
        // Runs in the browser, so it takes its input as an argument, not from a closure.
        const sectionShown = (want: boolean) => {
          const doc = (globalThis as unknown as BrowserEnv).document;
          const sec = doc.getElementById("rychlost-zachyt")?.closest("section.chart-section");
          return Boolean(sec) && !(sec as unknown as { hidden: boolean }).hidden === want;
        };
        // Wrapped router links must not cover each other, or a tap opens the neighbour.
        const routerIssues = await page.evaluate<string[]>(`(() => {
          const boxes = [...document.querySelectorAll("nav.audience-router a")].map((a) => ({
            t: a.textContent.trim().slice(0, 24),
            r: a.getBoundingClientRect(),
          }));
          const out = [];
          for (const [i, a] of boxes.entries()) {
            if (a.r.height < 43.5) out.push(a.t + " h=" + Math.round(a.r.height));
            for (const b of boxes.slice(i + 1)) {
              const x = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
              const y = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
              if (x > 0.5 && y > 0.5) out.push(a.t + " / " + b.t);
            }
          }
          return out;
        })()`);
        assert.deepEqual(routerIssues, [], "router links: small or overlapping tap areas");
        const link = 'nav.audience-router a[href="#rychlost-zachyt"]';
        await page.click(link);
        await page.waitForFunction(sectionShown, true, { timeout: 10000 });
        await page.click('.chart-tab[data-chart-group="featured"]');
        await page.waitForFunction(sectionShown, false, { timeout: 5000 });
        await page.click(link);
        await page.waitForFunction(sectionShown, true, { timeout: 10000 });
      },
    },
    {
      label: "deeplink/methodology-sekce-820",
      url: `${baseUrl}/docs/en/methodology.html?sekce=3`,
      vp: { width: 820, height: 1180, hasTouch: true, isMobile: true },
      assertFn: async (page: AuditPage) => {
        await page.waitForFunction(
          (expected: number) => {
            const doc = (globalThis as unknown as BrowserEnv).document;
            return (
              doc
                .querySelector('.catalog-tab[data-catalog-section="3"]')
                ?.getAttribute("aria-selected") === "true" &&
              doc.querySelectorAll("#catalog-rail .catalog-rail-item").length === expected
            );
          },
          counts.section3Datasets,
          { timeout: 15000 }
        );
      },
    },
    {
      label: "deeplink/lang-switch-table-1280",
      url: `${baseUrl}/docs/metodika.html?tabulka=t1d-ndr-by-district`,
      vp: { width: 1280, height: 800, hasTouch: false, isMobile: false },
      assertFn: async (page: AuditPage) => {
        await page.waitForFunction(
          (expectedTitle: string) => {
            const doc = (globalThis as unknown as BrowserEnv).document;
            const allTab = doc.querySelector('.catalog-tab[data-catalog-section="all"]');
            const langHref = doc.querySelector(".nav-lang")?.getAttribute("href") || "";
            return (
              allTab?.getAttribute("title") === expectedTitle &&
              langHref === "./en/methodology.html?table=t1d-ndr-by-district"
            );
          },
          `Všech ${counts.datasets} publikovaných tabulek`,
          { timeout: 15000 }
        );
        await page.click(".nav-lang");
        await page.waitForFunction(
          (expectedTitle: string) => {
            const doc = (globalThis as unknown as BrowserEnv).document;
            const allTab = doc.querySelector('.catalog-tab[data-catalog-section="all"]');
            const active = doc.querySelector(
              '#catalog-rail [data-catalog-id="t1d-ndr-by-district"]'
            );
            return (
              allTab?.getAttribute("title") === expectedTitle &&
              active?.getAttribute("aria-current") === "true"
            );
          },
          `All ${counts.datasets} published tables`,
          { timeout: 15000 }
        );
        await page.click('#catalog-rail [data-catalog-id="t1d-devices-e10"]');
        const urlState = await page.evaluate<{ search: string; csHref: string }>(
          '({ search: window.location.search, csHref: document.querySelector(".nav-lang")?.getAttribute("href") || "" })'
        );
        assert.equal(urlState.search, "?table=t1d-devices-e10");
        assert.equal(urlState.csHref, "../metodika.html?tabulka=t1d-devices-e10");
      },
    },
  ];

  for (const c of cases) {
    const ctx = await browser.newContext({
      viewport: { width: c.vp.width, height: c.vp.height },
      hasTouch: c.vp.hasTouch,
      isMobile: c.vp.isMobile,
    });
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on("console", (m) => {
      const msg = m as { type: () => string; text: () => string };
      if (msg.type() === "error" || msg.type() === "warning") {
        errors.push(`${msg.type()}: ${msg.text()}`);
      }
    });
    page.on("pageerror", (e) => errors.push(`PAGEERR: ${(e as Error).message}`));
    try {
      await page.goto(c.url, { waitUntil: "load", timeout: 30000 });
      await c.assertFn(page);
      const overflow = await page.evaluate<number>(
        "document.documentElement.scrollWidth - window.innerWidth"
      );
      assert.equal(overflow, 0, `${c.label}: horizontal overflow ${overflow}px`);
      assert.equal(errors.length, 0, `${c.label}: console errors: ${errors.join("; ")}`);
      console.log(`[audit:web] ${c.label}: PASS (overflow=0, warnings=0)`);
    } finally {
      await ctx.close();
    }
  }
}
