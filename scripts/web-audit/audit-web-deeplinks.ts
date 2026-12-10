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
