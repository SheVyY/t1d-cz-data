// Deterministic mobile, tablet, and desktop interactive Playwright checks for scripts/audit-web.ts (#33).
import assert from "node:assert/strict";
import { assertOpenDialogContract, closeDialogWithEscapeAndVerifyFocus } from "./audit-web-a11y.ts";
import { assertSnapContract } from "./audit-web-contracts.ts";
import {
  collectAuditSnap,
  type AuditBrowserType,
  type AuditCounts,
  type AuditPage,
  type BrowserEnv,
  type PageTarget,
  type ViewportCase,
} from "./audit-web-snap.ts";
import { runWave2MobileChecks, runWave2TabletDesktopChecks } from "./audit-web-wave2.ts";

export {
  assertSnapContract,
  collectAuditSnap,
  type AuditBrowserType,
  type AuditCounts,
  type AuditPage,
  type PageTarget,
  type ViewportCase,
};

type RevealEnv = {
  innerHeight: number;
  document: {
    querySelector: (sel: string) => {
      getAttribute: (name: string) => string | null;
      getBoundingClientRect: () => { top: number; bottom: number };
    } | null;
  };
};

// A tab switch from low on the page must bring the tab row back under the top bar, or the
// reader lands in the middle of the new pane (#66).
async function assertPaneSwitchReveals(
  page: AuditPage,
  pane: "catalog" | "calculator",
  vpName: string
): Promise<void> {
  await page.evaluate<void>(
    '(() => { const t = document.querySelector(".devices-pane-switch"); window.scrollBy(0, t.getBoundingClientRect().top - innerHeight * 0.85); })()'
  );
  await page.click(`.devices-pane-switch [data-devices-pane="${pane}"]`);
  try {
    await page.waitForFunction(
      (want: string) => {
        const g = globalThis as unknown as RevealEnv;
        const doc = g.document;
        const barBottom = doc.querySelector(".top-bar")?.getBoundingClientRect().bottom ?? 0;
        const top = doc.querySelector(".devices-pane-switch")?.getBoundingClientRect().top ?? -1;
        return (
          doc.querySelector(".devices-workspace")?.getAttribute("data-mobile-pane") === want &&
          top >= barBottom - 1 &&
          top <= g.innerHeight * 0.5
        );
      },
      pane,
      { timeout: 5000 }
    );
  } catch {
    assert.fail(`${vpName}: after switching to ${pane}, the tab row must sit under the top bar`);
  }
}

export async function runMobileInteractiveChecks(
  page: AuditPage,
  target: PageTarget,
  vpName: string,
  counts: AuditCounts
): Promise<void> {
  // 1. Mobile More sheet + scroll-lock + theme toggle + back to light + Escape focus return.
  await page.click("[data-mobile-sheet-open]");
  await assertOpenDialogContract(page, "mobile-more-sheet", vpName);
  await page.click('[data-theme-choice="dark"]');
  await page.waitForFunction(
    () => {
      const g = globalThis as unknown as BrowserEnv;
      return (
        g.window.localStorage.getItem("t1d-cz-data-theme") === "dark" &&
        g.document.documentElement.dataset.theme === "dark"
      );
    },
    undefined,
    { timeout: 5000 }
  );
  await page.click('[data-theme-choice="light"]');
  await page.waitForFunction(
    () => {
      const g = globalThis as unknown as BrowserEnv;
      return (
        g.window.localStorage.getItem("t1d-cz-data-theme") === "light" &&
        g.document.documentElement.dataset.theme === "light"
      );
    },
    undefined,
    { timeout: 5000 }
  );
  await closeDialogWithEscapeAndVerifyFocus(
    page,
    "mobile-more-sheet",
    "[data-mobile-sheet-open]",
    vpName
  );

  if (target.kind === "charts") {
    await page.click('#vis-25 g.layer_2_marks path[aria-roledescription="bar"]');
    await page.waitForFunction(
      () => {
        const el = (globalThis as unknown as BrowserEnv).document
          .querySelector("#vis-25")
          ?.closest(".chart-stage")
          ?.querySelector(".chart-readout");
        return Boolean(el && !el.hidden && (el.textContent || "").trim().length > 4);
      },
      undefined,
      { timeout: 5000 }
    );
    await page.click(".chart-readout:not([hidden]) .chart-readout-close");
    await page.waitForFunction(
      () =>
        Boolean(
          (globalThis as unknown as BrowserEnv).document
            .querySelector("#vis-25")
            ?.closest(".chart-stage")
            ?.querySelector(".chart-readout")?.hidden
        ),
      undefined,
      { timeout: 5000 }
    );
  } else if (target.kind === "devices") {
    const txNative = await page.evaluate<boolean>(
      '!document.getElementById("calc-tx-count")?.classList.contains("cselect-native")'
    );
    assert.equal(txNative, true, `${vpName}: short <select> must stay native on mobile/touch`);
    await page.click("#vzp-cards .vzp-card-calc-btn");
    await page.waitForFunction(
      () =>
        (globalThis as unknown as BrowserEnv).document
          .querySelector(".devices-workspace")
          ?.getAttribute("data-mobile-pane") === "calculator",
      undefined,
      { timeout: 5000 }
    );
    await page.click("#cgm-kalkulacka .cselect-trigger");
    await assertOpenDialogContract(page, "mobile-picker-sheet", vpName);
    const searchFocused = await page.evaluate<boolean>(
      'document.activeElement?.classList.contains("picker-sheet-search") || false'
    );
    assert.equal(
      searchFocused,
      false,
      `${vpName}: picker sheet must not force-focus search on touch`
    );
    await closeDialogWithEscapeAndVerifyFocus(
      page,
      "mobile-picker-sheet",
      "#cgm-kalkulacka .cselect-trigger",
      vpName
    );
    await assertPaneSwitchReveals(page, "catalog", vpName);
    await assertPaneSwitchReveals(page, "calculator", vpName);
  } else if (target.kind === "districts") {
    // The cohort is a two-option radio switch: "all ages" must swap the rows and show the warning.
    const firstN = '(document.querySelector(".district-card .district-card-n")?.textContent || "")';
    const youthN = await page.evaluate<string>(firstN);
    await page.click('input[name="district-cohort"][value="insulin_only_all"]');
    await page.waitForFunction(
      (before: string) => {
        const doc = (globalThis as unknown as BrowserEnv).document;
        const n = doc.querySelector(".district-card .district-card-n")?.textContent || "";
        return doc.getElementById("district-cohort-warning")?.hidden === false && n !== before;
      },
      youthN,
      { timeout: 5000 }
    );
    const checkedCount = await page.evaluate<number>(
      "document.querySelectorAll('input[name=\"district-cohort\"]:checked').length"
    );
    assert.equal(checkedCount, 1, `${vpName}: exactly one district cohort must be checked`);
    await page.click('input[name="district-cohort"][value="youth_0_19_insulin_only"]');
    await page.waitForFunction(
      () =>
        (globalThis as unknown as BrowserEnv).document.getElementById("district-cohort-warning")
          ?.hidden === true,
      undefined,
      { timeout: 5000 }
    );
    await page.click("#okresy .cselect-trigger");
    await assertOpenDialogContract(page, "mobile-picker-sheet", vpName);
    await closeDialogWithEscapeAndVerifyFocus(
      page,
      "mobile-picker-sheet",
      "#okresy .cselect-trigger",
      vpName
    );
  } else if (target.kind === "methodology") {
    const collapsed = await page.evaluate<boolean>(
      '!document.getElementById("puvod")?.open && !(document.getElementById("opravy") || document.getElementById("corrections"))?.open'
    );
    assert.equal(
      collapsed,
      true,
      `${vpName}: #puvod and #opravy/#corrections must start collapsed on mobile`
    );
    await page.click("#puvod summary");
    await page.waitForFunction(
      () => {
        const doc = (globalThis as unknown as BrowserEnv).document;
        return (
          Boolean(doc.getElementById("puvod")?.open) &&
          doc.querySelectorAll("#provenance-cards li").length >= 8
        );
      },
      undefined,
      { timeout: 5000 }
    );
  }
  await runWave2MobileChecks(page, target, vpName, counts);
}

export async function runDesktopAndTabletChecks(
  page: AuditPage,
  target: PageTarget,
  vpName: string,
  vpWidth: number,
  counts: AuditCounts
): Promise<void> {
  if (target.kind === "charts") {
    await page.click('.story-step-btn[data-step="2"]');
    await page.waitForFunction(
      () => !(globalThis as unknown as BrowserEnv).document.getElementById("story-panel-2")?.hidden,
      undefined,
      { timeout: 5000 }
    );
    const linePaths = await page.evaluate<number>(
      'document.querySelectorAll("#rex-stage svg.explorer-svg path").length'
    );
    assert.ok(linePaths >= 4, `${vpName}: region explorer line view missing paths`);

    await page.click('.rex-view-tab[data-view="map"]');
    await page.waitForFunction(
      () =>
        (globalThis as unknown as BrowserEnv).document.querySelectorAll(
          "#rex-stage .rex-map-region:not(.rex-map-callout)"
        ).length === 14,
      undefined,
      { timeout: 5000 }
    );
    const pragueCallouts = await page.evaluate<number>(
      'document.querySelectorAll("#rex-stage .rex-map-callout").length'
    );
    assert.equal(pragueCallouts, 1, `${vpName}: region explorer map expected 1 Prague callout`);

    await page.click('.rex-view-tab[data-view="table"]');
    await page.waitForFunction(
      () =>
        (globalThis as unknown as BrowserEnv).document.querySelectorAll("#rex-stage tbody tr")
          .length === 14,
      undefined,
      { timeout: 5000 }
    );

    await page.click('.glossary-term[data-glossary-key="esp2013"]');
    await page.waitForFunction(
      () =>
        !(globalThis as unknown as BrowserEnv).document.getElementById("rex-glossary-panel")
          ?.hidden,
      undefined,
      { timeout: 5000 }
    );
    await page.click(".rex-glossary-close");
    await page.waitForFunction(
      () =>
        Boolean(
          (globalThis as unknown as BrowserEnv).document.getElementById("rex-glossary-panel")
            ?.hidden
        ),
      undefined,
      { timeout: 5000 }
    );

    if (vpWidth === 1440) {
      const dlPromise = page.waitForEvent("download", { timeout: 15000 });
      await page.click('.png-btn[data-png-target="vis-1"]');
      const dl = await dlPromise;
      assert.equal(dl.suggestedFilename(), "01-ndr-tech-adoption-15y.png");
    }
  } else if (target.kind === "devices") {
    const initialRows = await page.evaluate<number>(
      'document.querySelectorAll("#vzp-cgm-body tr").length'
    );
    await page.fill("#vzp-search", "Dexcom");
    await page.waitForFunction(
      (maxRows: number) => {
        const n = (globalThis as unknown as BrowserEnv).document.querySelectorAll(
          "#vzp-cgm-body tr"
        ).length;
        return n >= 1 && n < maxRows;
      },
      initialRows,
      { timeout: 5000 }
    );
    await page.check("#vzp-zero-only");
    await page.uncheck("#vzp-zero-only");
    await page.fill("#vzp-search", "");
    await page.waitForFunction(
      (expected: number) =>
        (globalThis as unknown as BrowserEnv).document.querySelectorAll("#vzp-cgm-body tr")
          .length === expected,
      initialRows,
      { timeout: 5000 }
    );
    await page.click('.vzp-tab[data-vzp-category="insulin_pump"]');
    await page.waitForFunction(
      (expectedPumps: number) => {
        const doc = (globalThis as unknown as BrowserEnv).document;
        return (
          doc
            .querySelector('.vzp-tab[data-vzp-category="insulin_pump"]')
            ?.getAttribute("aria-selected") === "true" &&
          doc.querySelectorAll("#vzp-cgm-body tr").length === expectedPumps
        );
      },
      counts.activePumpCount,
      { timeout: 5000 }
    );
    if (vpWidth < 960) {
      await page.click('.devices-pane-switch [data-devices-pane="calculator"]');
      await page.waitForFunction(
        () => {
          const doc = (globalThis as unknown as BrowserEnv).document;
          const el = doc.querySelector(".calc-controls");
          if (!el) return false;
          const cols = (globalThis as unknown as BrowserEnv)
            .getComputedStyle(el)
            .gridTemplateColumns?.trim()
            .split(/\s+/).length;
          return (
            doc.querySelector(".devices-workspace")?.getAttribute("data-mobile-pane") ===
              "calculator" && cols === 2
          );
        },
        undefined,
        { timeout: 5000 }
      );
      await page.click('.devices-pane-switch [data-devices-pane="catalog"]');
    }
  }
  await runWave2TabletDesktopChecks(page, target, vpName, vpWidth, counts);
}
