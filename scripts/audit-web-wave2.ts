// Wave 2 Playwright assertions: 42-dataset catalog, 77-district Master-Detail & Mobile Inspector,
// commuting/Wilson CI rendering, sticky tablet chart-tabs, and URL deep-linking (?okres, ?senzor, ?sekce, ?tabulka).
import assert from "node:assert/strict";
import type { AuditBrowserType, AuditPage, PageTarget } from "./audit-web-checks.ts";

export async function runWave2MobileChecks(
  page: AuditPage,
  target: PageTarget,
  vpName: string
): Promise<void> {
  if (target.kind === "districts") {
    await page.click("#district-cards .district-detail-btn");
    await page.waitForTimeout(100);
    const insp = await page.evaluate<{
      open: boolean;
      hasCommuting: boolean;
      tracks: number;
      overflow: number;
    }>(`(() => {
      const dlg = document.getElementById("district-inspector-sheet");
      return {
        open: Boolean(dlg?.open),
        hasCommuting: Boolean(dlg?.querySelector(".district-commuting")),
        tracks: dlg ? dlg.querySelectorAll(".indicator-track").length : 0,
        overflow: document.documentElement.scrollWidth - window.innerWidth,
      };
    })()`);
    assert.equal(insp.open, true, `${vpName}: district inspector <dialog> failed to open`);
    assert.equal(insp.hasCommuting, true, `${vpName}: district inspector missing commuting block`);
    assert.ok(insp.tracks >= 4, `${vpName}: expected >= 4 CI/commuting tracks, got ${insp.tracks}`);
    assert.equal(
      insp.overflow,
      0,
      `${vpName}: overflow ${insp.overflow}px with district sheet open`
    );

    await page.click("#district-inspector-sheet .district-action-btn[aria-pressed]");
    await page.waitForTimeout(80);
    const pinned = await page.evaluate<boolean>(
      'Boolean(document.querySelector("#district-inspector-sheet .district-compare-strip"))'
    );
    assert.equal(pinned, true, `${vpName}: + Compare must show comparison strip inside sheet`);
    await page.click("#district-inspector-sheet .sheet-close");
    await page.waitForTimeout(60);
  } else if (target.kind === "methodology") {
    const initialCount = await page.evaluate<number>(
      'document.querySelectorAll("#catalog-list li.catalog-row").length'
    );
    assert.equal(initialCount, 42, `${vpName}: expected 42 catalog rows on phone`);
    await page.fill("#catalog-search", "DKA");
    await page.waitForTimeout(100);
    const filteredCount = await page.evaluate<number>(
      'document.querySelectorAll("#catalog-list li.catalog-row").length'
    );
    assert.ok(
      filteredCount >= 1 && filteredCount < 15,
      `${vpName}: catalog search "DKA" expected 1..14 rows, got ${filteredCount}`
    );
    await page.click("#catalog-list button[data-catalog-open]");
    await page.waitForTimeout(300);
    const sheetState = await page.evaluate<{
      open: boolean;
      cols: number;
      hasSql: boolean;
      overflow: number;
    }>(`(() => {
      const dlg = document.getElementById("catalog-inspector-sheet");
      const sql = dlg?.querySelector(".catalog-code-pre")?.textContent || "";
      return {
        open: Boolean(dlg?.open),
        cols: dlg ? dlg.querySelectorAll(".catalog-schema-item").length : 0,
        hasSql: sql.includes("https://data.sjednickou.cz/data/parquet/"),
        overflow: document.documentElement.scrollWidth - window.innerWidth,
      };
    })()`);
    assert.equal(sheetState.open, true, `${vpName}: catalog schema <dialog> failed to open`);
    assert.ok(sheetState.cols >= 3, `${vpName}: expected >= 3 schema columns in sheet`);
    assert.equal(sheetState.hasSql, true, `${vpName}: missing DuckDB Parquet SQL in sheet`);
    assert.equal(sheetState.overflow, 0, `${vpName}: overflow with catalog sheet open`);
    await page.click("#catalog-inspector-sheet .sheet-close");
    await page.click("#catalog-reset-filters");
    await page.waitForTimeout(80);
    const restoredCount = await page.evaluate<number>(
      'document.querySelectorAll("#catalog-list li.catalog-row").length'
    );
    assert.equal(restoredCount, 42, `${vpName}: reset filter must restore all 42 catalog rows`);

    await page.click("#architektura summary");
    await page.waitForTimeout(80);
    const archState = await page.evaluate<{ steps: number; svgHidden: boolean }>(`(() => {
      const wrap = document.querySelector("#architektura .arch-wrap");
      const svgHidden = !wrap || getComputedStyle(wrap).display === "none";
      const steps = document.querySelectorAll("#architektura .arch-steps li").length;
      return { steps, svgHidden };
    })()`);
    assert.equal(archState.steps, 3, `${vpName}: expected 3 semantic mobile architecture steps`);
    assert.equal(archState.svgHidden, true, `${vpName}: wide architecture SVG must hide on phone`);
  }
}

export async function runWave2TabletDesktopChecks(
  page: AuditPage,
  target: PageTarget,
  vpName: string,
  vpWidth: number
): Promise<void> {
  if (target.kind === "charts" && vpWidth === 1440) {
    const obs = await page.evaluate<{
      hasPlateSvg: boolean;
      figCount: number;
      ghLinks: number;
    }>(`(() => ({
      hasPlateSvg: Boolean(document.querySelector(".hero-plate svg path.spark-line-cgm")),
      figCount: document.querySelectorAll("#charts-panel .chart-fig-num").length,
      ghLinks: document.querySelectorAll("#charts-panel .chart-gh-link").length,
    }))()`);
    assert.equal(obs.hasPlateSvg, true, `${vpName}: missing hero national snapshot sparkline`);
    assert.equal(obs.figCount, 25, `${vpName}: expected 25 figure numbers (Obr./Fig. 1..25)`);
    assert.equal(obs.ghLinks, 25, `${vpName}: expected 25 GitHub spec links on charts`);

    await page.click("header [data-cite-modal-open]");
    await page.waitForTimeout(80);
    await page.click('#cite-modal .cite-tab[data-cite-fmt="bibtex"]');
    await page.waitForTimeout(60);
    const citeState = await page.evaluate<{ open: boolean; hasBib: boolean; overflow: number }>(
      `(() => {
        const dlg = document.getElementById("cite-modal");
        return {
          open: Boolean(dlg?.open),
          hasBib: (dlg?.querySelector(".cite-modal-pre")?.textContent || "").includes("@dataset{hozak_t1d_cz_data_2026") && (dlg?.querySelector(".cite-modal-pre")?.textContent || "").includes("Hozák, Sebastian"),
          overflow: document.documentElement.scrollWidth - window.innerWidth,
        };
      })()`
    );
    assert.equal(citeState.open, true, `${vpName}: citation modal <dialog> failed to open`);
    assert.equal(citeState.hasBib, true, `${vpName}: BibTeX tab missing @dataset entry`);
    assert.equal(citeState.overflow, 0, `${vpName}: overflow with citation modal open`);
    await page.click("#cite-modal .sheet-close");
    await page.waitForTimeout(60);
  } else if (target.kind === "charts" && vpWidth === 820) {
    const pos = await page.evaluate<string>(
      'getComputedStyle(document.querySelector(".chart-tabs")).position'
    );
    assert.equal(pos, "sticky", `${vpName}: .chart-tabs must be sticky on tablet/desktop`);
  } else if (target.kind === "districts") {
    if (vpWidth === 820) {
      const mode = await page.evaluate<string | null>(
        'document.getElementById("district-workspace")?.getAttribute("data-district-view")'
      );
      assert.equal(mode, "detail", `${vpName}: tablet must default to Master-Detail view`);
    } else {
      await page.click('.district-view-btn[data-district-view="detail"]');
      await page.waitForTimeout(100);
    }
    const detailState = await page.evaluate<{
      railItems: number;
      cols: number;
      tracks: number;
      hasCommuting: boolean;
      overflow: number;
    }>(`(() => {
      const md = document.getElementById("district-master-detail");
      const gtc = md ? getComputedStyle(md).gridTemplateColumns.trim().split(/\\s+/).length : 0;
      const panel = document.getElementById("district-detail-panel");
      return {
        railItems: document.querySelectorAll("#district-rail .district-rail-item").length,
        cols: gtc,
        tracks: panel ? panel.querySelectorAll(".indicator-track").length : 0,
        hasCommuting: Boolean(panel?.querySelector(".district-commuting")),
        overflow: document.documentElement.scrollWidth - window.innerWidth,
      };
    })()`);
    assert.equal(detailState.railItems, 77, `${vpName}: master rail expected 77 districts`);
    assert.equal(detailState.cols, 2, `${vpName}: master-detail must be 2 columns`);
    assert.ok(detailState.tracks >= 4, `${vpName}: detail canvas missing Wilson/commuting tracks`);
    assert.equal(
      detailState.hasCommuting,
      true,
      `${vpName}: detail canvas missing commuting block`
    );
    assert.equal(detailState.overflow, 0, `${vpName}: overflow in district Master-Detail`);

    await page.click('#district-rail [data-district-code="CZ0642"]');
    await page.waitForTimeout(80);
    const chosenTitle = await page.evaluate<string>(
      '(document.querySelector("#district-detail-panel .district-detail-name")?.textContent || "").trim()'
    );
    assert.equal(chosenTitle, "Brno-město", `${vpName}: clicking CZ0642 must show Brno-město`);

    await page.click('.district-view-btn[data-district-view="table"]');
    await page.waitForTimeout(80);
    const tableVisible = await page.evaluate<boolean>(
      'getComputedStyle(document.querySelector("#okresy .desktop-table-wrap")).display !== "none"'
    );
    assert.equal(tableVisible, true, `${vpName}: switching to Full table must show table`);
  } else if (target.kind === "methodology") {
    const catState = await page.evaluate<{
      railCount: number;
      cols: number;
      schemaCols: number;
      hasSql: boolean;
      overflow: number;
      tabsClip: number;
      archiveTracks: number;
      docHeight: number;
    }>(`(() => {
      const layout = document.querySelector(".catalog-layout");
      const cols = layout ? getComputedStyle(layout).gridTemplateColumns.trim().split(/\\s+/).length : 0;
      const insp = document.getElementById("catalog-inspector");
      const sql = insp?.querySelector(".catalog-code-pre")?.textContent || "";
      const tabs = document.getElementById("catalog-tabs");
      return {
        railCount: document.querySelectorAll("#catalog-rail .catalog-rail-item").length,
        cols,
        schemaCols: insp ? insp.querySelectorAll(".catalog-schema-item").length : 0,
        hasSql: sql.includes("https://data.sjednickou.cz/data/parquet/"),
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        tabsClip: tabs ? Math.max(0, tabs.scrollWidth - tabs.clientWidth) : 0,
        archiveTracks: document.querySelectorAll(".archive-track").length,
        docHeight: document.documentElement.scrollHeight,
      };
    })()`);
    assert.equal(catState.railCount, 42, `${vpName}: catalog rail expected 42 tables`);
    assert.equal(catState.cols, 2, `${vpName}: catalog master-detail must be 2 columns`);
    assert.ok(catState.schemaCols >= 3, `${vpName}: catalog inspector missing schema columns`);
    assert.equal(catState.hasSql, true, `${vpName}: catalog inspector missing DuckDB SQL`);
    assert.equal(catState.overflow, 0, `${vpName}: overflow in catalog Master-Detail`);
    assert.equal(catState.archiveTracks, 4, `${vpName}: expected 4 GitHub archive audience tracks`);
    if (vpWidth === 1440) {
      assert.ok(
        catState.tabsClip <= 2,
        `${vpName}: .catalog-tabs clipped by ${catState.tabsClip}px at 1440px`
      );
      assert.ok(
        catState.docHeight < 5000,
        `${vpName}: methodology page height ${catState.docHeight}px >= 5000px`
      );
    }

    await page.fill("#catalog-search", "sukl");
    await page.waitForTimeout(100);
    const suklCount = await page.evaluate<number>(
      'document.querySelectorAll("#catalog-rail .catalog-rail-item").length'
    );
    assert.equal(suklCount, 2, `${vpName}: catalog search "sukl" expected 2 tables`);
    await page.click("#catalog-reset-filters");
    await page.waitForTimeout(80);
  }
}

export async function runWave2DeepLinkChecks(
  browser: Awaited<ReturnType<AuditBrowserType["launch"]>>,
  baseUrl: string
): Promise<void> {
  const cases = [
    {
      label: "deeplink/okres-820",
      url: `${baseUrl}/docs/okresy.html?okres=CZ0643`,
      vp: { width: 820, height: 1180, hasTouch: true, isMobile: true },
      assertFn: async (page: AuditPage) => {
        const res = await page.evaluate<{ title: string; mode: string | null; hasDest: boolean }>(
          `(() => ({
            title: (document.querySelector("#district-detail-panel .district-detail-name")?.textContent || "").trim(),
            mode: document.getElementById("district-workspace")?.getAttribute("data-district-view"),
            hasDest: (document.getElementById("district-detail-panel")?.textContent || "").includes("Brno-město"),
          }))()`
        );
        assert.equal(res.mode, "detail", "okres deep-link must switch to detail view");
        assert.equal(res.title, "Brno-venkov", "CZ0643 must select Brno-venkov");
        assert.equal(res.hasDest, true, "CZ0643 commuting must show Brno-město destination");
      },
    },
    {
      label: "deeplink/okres-375",
      url: `${baseUrl}/docs/en/districts.html?okres=CZ0642`,
      vp: { width: 375, height: 812, hasTouch: true, isMobile: true },
      assertFn: async (page: AuditPage) => {
        const res = await page.evaluate<{ open: boolean; title: string }>(
          `(() => ({
            open: Boolean(document.getElementById("district-inspector-sheet")?.open),
            title: (document.getElementById("district-sheet-title")?.textContent || "").trim(),
          }))()`
        );
        assert.equal(res.open, true, "okres deep-link on phone must open district sheet");
        assert.equal(res.title, "Brno-město", "CZ0642 deep-link must show Brno-město");
      },
    },
    {
      label: "deeplink/senzor-375",
      url: `${baseUrl}/docs/pomucky.html?senzor=5018758`,
      vp: { width: 375, height: 812, hasTouch: true, isMobile: true },
      assertFn: async (page: AuditPage) => {
        const res = await page.evaluate<{ val: string; pane: string | null }>(
          `(() => ({
            val: document.getElementById("calc-sensor")?.value || "",
            pane: document.querySelector(".devices-workspace")?.getAttribute("data-mobile-pane"),
          }))()`
        );
        assert.equal(res.val, "5018758", "?senzor=5018758 must select FreeStyle Libre 2 Plus");
        assert.equal(res.pane, "calculator", "?senzor= must switch mobile pane to calculator");
      },
    },
    {
      label: "deeplink/metodika-tabulka-375",
      url: `${baseUrl}/docs/metodika.html?tabulka=t1d-ndr-by-district`,
      vp: { width: 375, height: 812, hasTouch: true, isMobile: true },
      assertFn: async (page: AuditPage) => {
        await page.waitForTimeout(250);
        const res = await page.evaluate<{ open: boolean; hasSlug: boolean }>(
          `(() => ({
            open: Boolean(document.getElementById("catalog-inspector-sheet")?.open),
            hasSlug: (document.getElementById("catalog-inspector-sheet")?.textContent || "").includes("t1d-ndr-by-district"),
          }))()`
        );
        assert.equal(res.open, true, "?tabulka= on phone must open catalog sheet");
        assert.equal(res.hasSlug, true, "catalog sheet must render requested table");
      },
    },
    {
      label: "deeplink/methodology-sekce-820",
      url: `${baseUrl}/docs/en/methodology.html?sekce=3`,
      vp: { width: 820, height: 1180, hasTouch: true, isMobile: true },
      assertFn: async (page: AuditPage) => {
        const res = await page.evaluate<{ selected: string | null; count: number }>(
          `(() => ({
            selected: document.querySelector('.catalog-tab[data-catalog-section="3"]')?.getAttribute("aria-selected"),
            count: document.querySelectorAll("#catalog-rail .catalog-rail-item").length,
          }))()`
        );
        assert.equal(res.selected, "true", "?sekce=3 must select section 3 tab");
        assert.ok(res.count >= 4 && res.count < 42, `expected section 3 subset, got ${res.count}`);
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
      await page.goto(c.url, { waitUntil: "networkidle", timeout: 30000 });
      await page.waitForTimeout(350);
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
