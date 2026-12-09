// Shared browser assertions & DOM snapshot evaluators for scripts/audit-web.ts (#33).
import assert from "node:assert/strict";
import { runWave2MobileChecks, runWave2TabletDesktopChecks } from "./audit-web-wave2.ts";

export type PageTarget = {
  label: string;
  lang: "cs" | "en";
  kind: "charts" | "devices" | "districts" | "methodology";
  path: string;
};

export type AuditPage = {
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
};

export type AuditBrowserType = {
  launch: () => Promise<{
    newContext: (opts: {
      viewport: { width: number; height: number };
      hasTouch?: boolean;
      isMobile?: boolean;
      colorScheme?: "light" | "dark";
    }) => Promise<{
      newPage: () => Promise<AuditPage>;
      close: () => Promise<void>;
    }>;
    close: () => Promise<void>;
  }>;
};

export type AuditSnap = {
  overflow: number;
  lang: string | null;
  h1Count: number;
  hasSkipLink: boolean;
  dupIds: string[];
  unlabeledInputs: number;
  missingAlt: number;
  topBarH: number;
  bottomNavVisible: boolean;
  smallInputs: Array<{ id: string; tag: string; size: number }>;
  storageLen: number;
  bodyBg: string;
  mounts: Array<{
    id: string;
    hasSvg: boolean;
    svgW: number;
    dataMarks: number;
    minEffFont: number;
    clippedTexts: string[];
  }>;
  rexLineMinFont: number;
  rexLineClipped: string[];
  vzpRows: number;
  vzpCards: number;
  districtRows: number;
  districtCards: number;
  firstDistrictCardTop: number;
  changelogRows: number;
  provenanceRows: number;
  provenanceCards: number;
  calcText: string;
  calcCols: number;
  rexCols: number;
  editorialCols: number;
  devicesWorkspaceCols: number;
};

export function collectAuditSnap(page: AuditPage): Promise<AuditSnap> {
  return page.evaluate<AuditSnap>(`(() => {
    const isVis = (el) => {
      if (!el) return false;
      const st = getComputedStyle(el);
      if (st.display === "none" || st.visibility === "hidden") return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };
    const inspectSvgText = (svg) => {
      if (!svg || !isVis(svg)) return { minEffFont: 99, clipped: [] };
      const sr = svg.getBoundingClientRect();
      const vb = (svg.getAttribute("viewBox") || "").trim().split(/[\\s,]+/).map(Number);
      const vbW = vb.length === 4 && vb[2] > 0 ? vb[2] : sr.width || 1;
      const scale = sr.width > 0 ? sr.width / vbW : 1;
      let minEffFont = 99;
      const clipped = [];
      for (const t of svg.querySelectorAll("text")) {
        const txt = (t.textContent || "").trim();
        if (!txt || !isVis(t)) continue;
        const r = t.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        const fs = parseFloat(getComputedStyle(t).fontSize) || 10;
        const eff = fs * scale;
        if (eff < minEffFont) minEffFont = eff;
        if (r.left < sr.left - 3 || r.right > sr.right + 3) {
          clipped.push(txt + " (" + Math.round(r.left - sr.left) + "," + Math.round(r.right - sr.right) + ")");
        }
      }
      return { minEffFont: minEffFont === 99 ? 12 : Math.round(minEffFont * 10) / 10, clipped };
    };
    const mounts = [...document.querySelectorAll(".chart-mount")].map((el) => {
      const svg = el.querySelector("svg");
      const dataMarks = svg
        ? svg.querySelectorAll('g.role-mark path, g[aria-roledescription="bar"], g[aria-roledescription="line mark"], g[aria-roledescription="point"]').length
        : 0;
      const info = inspectSvgText(svg);
      return {
        id: el.id,
        hasSvg: Boolean(svg),
        svgW: svg ? Math.round(svg.getBoundingClientRect().width) : 0,
        dataMarks,
        minEffFont: info.minEffFont,
        clippedTexts: info.clipped,
      };
    });
    const rexSvg = document.querySelector("#rex-stage svg.explorer-line-svg");
    const rexInfo = inspectSvgText(rexSvg);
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
    const smallInputs = [...document.querySelectorAll("input, select, textarea")]
      .filter((el) => isVis(el) && el.type !== "checkbox" && el.type !== "radio" && el.type !== "range")
      .map((el) => ({
        id: el.id || el.className,
        tag: el.tagName,
        size: Math.round(parseFloat(getComputedStyle(el).fontSize) * 10) / 10,
      }))
      .filter((x) => x.size < 16);
    const missingAlt = [...document.querySelectorAll("img")].filter(
      (img) => !(img.getAttribute("alt") || "").trim()
    ).length;
    const gridCols = (sel) => {
      const el = document.querySelector(sel);
      if (!el || !isVis(el)) return 0;
      const gtc = getComputedStyle(el).gridTemplateColumns;
      if (!gtc || gtc === "none") return 1;
      return gtc.trim().split(/\\s+/).length;
    };
    const topBar = document.querySelector(".top-bar");
    const bottomNav = document.querySelector(".bottom-nav");
    const firstCard = document.querySelector("#district-cards li");
    return {
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      lang: document.documentElement.getAttribute("lang"),
      h1Count: document.querySelectorAll("h1").length,
      hasSkipLink: Boolean(document.querySelector('a.skip-link[href="#main"]')),
      dupIds,
      unlabeledInputs,
      missingAlt,
      topBarH: topBar ? Math.round(topBar.getBoundingClientRect().height) : 0,
      bottomNavVisible: isVis(bottomNav),
      smallInputs,
      storageLen: window.localStorage.length,
      bodyBg: getComputedStyle(document.body).backgroundColor,
      mounts,
      rexLineMinFont: rexInfo.minEffFont,
      rexLineClipped: rexInfo.clipped,
      vzpRows: document.querySelectorAll("#vzp-cgm-body tr").length,
      vzpCards: document.querySelectorAll("#vzp-cards li").length,
      districtRows: document.querySelectorAll("#district-body tr").length,
      districtCards: document.querySelectorAll("#district-cards li").length,
      firstDistrictCardTop: firstCard ? Math.round(firstCard.getBoundingClientRect().top) : 9999,
      changelogRows: document.querySelectorAll("#vzp-changelog-body tr").length,
      provenanceRows: document.querySelectorAll("#provenance-body tr").length,
      provenanceCards: document.querySelectorAll("#provenance-cards li").length,
      calcText: (document.querySelector(".calc-results")?.textContent || "").trim(),
      calcCols: gridCols(".calc-controls"),
      rexCols: gridCols(".rex-grid"),
      editorialCols: gridCols(".editorial-pair"),
      devicesWorkspaceCols: gridCols(".devices-workspace"),
    };
  })()`);
}

export async function runMobileInteractiveChecks(
  page: AuditPage,
  target: PageTarget,
  vpName: string
): Promise<void> {
  // 1. Mobile More sheet + theme toggle + return to System (clears localStorage).
  await page.click("[data-mobile-sheet-open]");
  await page.waitForTimeout(80);
  const sheetOpen = await page.evaluate<boolean>(
    'Boolean(document.getElementById("mobile-more-sheet")?.open)'
  );
  assert.equal(sheetOpen, true, `${vpName}: mobile More sheet failed to open`);
  await page.click('[data-theme-choice="dark"]');
  await page.waitForTimeout(80);
  const darkStored = await page.evaluate<string | null>(
    'window.localStorage.getItem("t1d-cz-data-theme")'
  );
  assert.equal(darkStored, "dark", `${vpName}: clicking Dark should persist preference`);
  await page.click('[data-theme-choice="system"]');
  await page.waitForTimeout(80);
  const clearedLen = await page.evaluate<number>("window.localStorage.length");
  assert.equal(clearedLen, 0, `${vpName}: clicking System should clear localStorage`);
  await page.click("#mobile-more-sheet .sheet-close");
  await page.waitForTimeout(80);

  if (target.kind === "charts") {
    // Verify CSP-safe tap-to-pin chart datum readout strip appears on bar tap and closes cleanly.
    await page.click('#vis-25 g.layer_2_marks path[aria-roledescription="bar"]');
    await page.waitForTimeout(80);
    const readoutVisible = await page.evaluate<boolean>(
      '(() => { const el = document.querySelector("#vis-25")?.closest(".chart-stage")?.querySelector(".chart-readout"); return Boolean(el && !el.hidden && (el.textContent || "").trim().length > 4); })()'
    );
    assert.equal(readoutVisible, true, `${vpName}: tapping #vis-25 bar must show .chart-readout`);
    await page.click(".chart-readout:not([hidden]) .chart-readout-close");
    await page.waitForTimeout(60);
    const readoutClosed = await page.evaluate<boolean>(
      'Boolean(document.querySelector("#vis-25")?.closest(".chart-stage")?.querySelector(".chart-readout")?.hidden)'
    );
    assert.equal(readoutClosed, true, `${vpName}: closing .chart-readout failed`);
  } else if (target.kind === "devices") {
    // Segmented switch + sensor -> calculator jump + searchable picker sheet + native short select.
    const txNative = await page.evaluate<boolean>(
      '!document.getElementById("calc-tx-count")?.classList.contains("cselect-native")'
    );
    assert.equal(txNative, true, `${vpName}: short <select> must stay native on mobile/touch`);
    await page.click("#vzp-cards .vzp-card-calc-btn");
    await page.waitForTimeout(120);
    const pane = await page.evaluate<string | null>(
      'document.querySelector(".devices-workspace")?.getAttribute("data-mobile-pane")'
    );
    assert.equal(
      pane,
      "calculator",
      `${vpName}: sensor button must switch mobile pane to calculator`
    );
    await page.click("#cgm-kalkulacka .cselect-trigger");
    await page.waitForTimeout(80);
    const pickerOpen = await page.evaluate<boolean>(
      'Boolean(document.getElementById("mobile-picker-sheet")?.open)'
    );
    assert.equal(
      pickerOpen,
      true,
      `${vpName}: #calc-sensor must open picker bottom sheet on touch`
    );
    const searchFocused = await page.evaluate<boolean>(
      'document.activeElement?.classList.contains("picker-sheet-search") || false'
    );
    assert.equal(
      searchFocused,
      false,
      `${vpName}: picker sheet must not force-focus search on touch`
    );
    await page.click("#mobile-picker-sheet .sheet-close");
  } else if (target.kind === "districts") {
    const cohortNative = await page.evaluate<boolean>(
      '!document.getElementById("district-cohort")?.classList.contains("cselect-native")'
    );
    assert.equal(cohortNative, true, `${vpName}: short district cohort select must stay native`);
    await page.click("#okresy .cselect-trigger");
    await page.waitForTimeout(80);
    const pickerOpen = await page.evaluate<boolean>(
      'Boolean(document.getElementById("mobile-picker-sheet")?.open)'
    );
    assert.equal(pickerOpen, true, `${vpName}: #district-region must open picker bottom sheet`);
    await page.click("#mobile-picker-sheet .sheet-close");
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
    await page.waitForTimeout(80);
    const provCards = await page.evaluate<number>(
      'document.querySelectorAll("#provenance-cards li").length'
    );
    assert.ok(
      provCards >= 8,
      `${vpName}: expected >= 8 mobile provenance records, got ${provCards}`
    );
  }
  await runWave2MobileChecks(page, target, vpName);
}

export async function runDesktopAndTabletChecks(
  page: AuditPage,
  target: PageTarget,
  vpName: string,
  vpWidth: number
): Promise<void> {
  if (target.kind === "charts") {
    await page.click('.story-step-btn[data-step="2"]');
    const step2Open = await page.evaluate<boolean>(
      '!document.getElementById("story-panel-2").hidden'
    );
    assert.equal(step2Open, true, `${vpName}: intro story step 2 failed to open`);
    const linePaths = await page.evaluate<number>(
      'document.querySelectorAll("#rex-stage svg.explorer-svg path").length'
    );
    assert.ok(linePaths >= 4, `${vpName}: region explorer line view missing paths`);

    await page.click('.rex-view-tab[data-view="map"]');
    await page.waitForTimeout(100);
    const mapRegions = await page.evaluate<number>(
      'document.querySelectorAll("#rex-stage .rex-map-region:not(.rex-map-callout)").length'
    );
    assert.equal(mapRegions, 14, `${vpName}: region explorer map expected 14 regions`);
    const pragueCallouts = await page.evaluate<number>(
      'document.querySelectorAll("#rex-stage .rex-map-callout").length'
    );
    assert.equal(pragueCallouts, 1, `${vpName}: region explorer map expected 1 Prague callout`);

    await page.click('.rex-view-tab[data-view="table"]');
    await page.waitForTimeout(100);
    const tableRows = await page.evaluate<number>(
      'document.querySelectorAll("#rex-stage tbody tr").length'
    );
    assert.equal(tableRows, 14, `${vpName}: region explorer table expected 14 rows`);

    await page.click('.glossary-term[data-glossary-key="esp2013"]');
    const glossOpen = await page.evaluate<boolean>(
      '!document.getElementById("rex-glossary-panel").hidden'
    );
    assert.equal(glossOpen, true, `${vpName}: inline glossary popover failed to open`);
    await page.click(".rex-glossary-close");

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
    await page.waitForTimeout(120);
    const dexcomCount = await page.evaluate<number>(
      'document.querySelectorAll("#vzp-cgm-body tr").length'
    );
    assert.ok(dexcomCount >= 1 && dexcomCount < initialRows, `${vpName}: search failed`);
    await page.check("#vzp-zero-only");
    await page.uncheck("#vzp-zero-only");
    await page.fill("#vzp-search", "");
    await page.click('.vzp-tab[data-vzp-category="insulin_pump"]');
    await page.waitForTimeout(120);
    const pumpCount = await page.evaluate<number>(
      'document.querySelectorAll("#vzp-cgm-body tr").length'
    );
    assert.ok(pumpCount >= 6, `${vpName}: expected >= 6 insulin pumps, got ${pumpCount}`);
  }
  await runWave2TabletDesktopChecks(page, target, vpName, vpWidth);
}
