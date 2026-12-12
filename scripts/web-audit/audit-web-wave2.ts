// Wave 2 Playwright assertions: dataset catalog, district Master-Detail & Mobile Inspector,
// commuting/Wilson CI rendering, and chart topic chips (wrapping on tablet, sticky on desktop).
import assert from "node:assert/strict";
import { assertOpenDialogContract, closeDialogWithEscapeAndVerifyFocus } from "./audit-web-a11y.ts";
import type { AuditCounts, AuditPage, BrowserEnv, PageTarget } from "./audit-web-snap.ts";

export async function runWave2MobileChecks(
  page: AuditPage,
  target: PageTarget,
  vpName: string,
  counts: AuditCounts
): Promise<void> {
  if (target.kind === "districts") {
    await page.click("#district-cards .district-detail-btn");
    await assertOpenDialogContract(page, "district-inspector-sheet", vpName);
    const insp = await page.evaluate<{ hasCommuting: boolean; tracks: number }>(`(() => {
      const dlg = document.getElementById("district-inspector-sheet");
      return {
        hasCommuting: Boolean(dlg?.querySelector(".district-commuting")),
        tracks: dlg ? dlg.querySelectorAll(".indicator-track").length : 0,
      };
    })()`);
    assert.equal(insp.hasCommuting, true, `${vpName}: district inspector missing commuting block`);
    assert.ok(insp.tracks >= 4, `${vpName}: expected >= 4 CI/commuting tracks, got ${insp.tracks}`);

    await page.click("#district-inspector-sheet .district-action-btn[aria-pressed]");
    await page.waitForSelector("#district-inspector-sheet .district-compare-strip", {
      state: "visible",
      timeout: 5000,
    });
    await closeDialogWithEscapeAndVerifyFocus(
      page,
      "district-inspector-sheet",
      "#district-cards .district-detail-btn",
      vpName
    );
  } else if (target.kind === "methodology") {
    // Phones show the first 10 tables; the button must name the rest and reveal them all.
    const preview = Math.min(10, counts.datasets);
    const initial = await page.evaluate<{ rows: number; more: number }>(
      '({ rows: document.querySelectorAll("#catalog-list li.catalog-row").length, more: Number(document.querySelector("#catalog-list [data-catalog-more]")?.getAttribute("data-catalog-more") || 0) })'
    );
    assert.equal(initial.rows, preview, `${vpName}: expected ${preview} catalog rows on phone`);
    assert.equal(
      initial.more,
      counts.datasets - preview,
      `${vpName}: show-more button must name the ${counts.datasets - preview} hidden tables`
    );
    if (initial.more > 0) {
      await page.click("#catalog-list [data-catalog-more]");
      const expanded = await page.evaluate<number>(
        'document.querySelectorAll("#catalog-list li.catalog-row").length'
      );
      assert.equal(expanded, counts.datasets, `${vpName}: show-more must reveal every table`);
    }
    await page.fill("#catalog-search", "DKA");
    await page.waitForFunction(
      () => {
        const n = (globalThis as unknown as BrowserEnv).document.querySelectorAll(
          "#catalog-list li.catalog-row"
        ).length;
        return n >= 1 && n < 15;
      },
      undefined,
      { timeout: 5000 }
    );
    await page.click("#catalog-list button[data-catalog-open]");
    await assertOpenDialogContract(page, "catalog-inspector-sheet", vpName);
    await page.waitForFunction(
      () =>
        (globalThis as unknown as BrowserEnv).document.querySelectorAll(
          "#catalog-inspector-sheet .catalog-schema-item"
        ).length >= 3,
      undefined,
      { timeout: 10000 }
    );
    const hasSql = await page.evaluate<boolean>(
      '(document.querySelector("#catalog-inspector-sheet .catalog-code-pre")?.textContent || "").includes("https://data.sjednickou.cz/data/parquet/")'
    );
    assert.equal(hasSql, true, `${vpName}: missing DuckDB Parquet SQL in sheet`);
    await closeDialogWithEscapeAndVerifyFocus(
      page,
      "catalog-inspector-sheet",
      "#catalog-list button[data-catalog-open]",
      vpName
    );
    // Reset goes back to the short phone list, with every other table behind the button.
    await page.click("#catalog-reset-filters");
    await page.waitForFunction(
      (expected: { rows: number; total: number }) => {
        const doc = (globalThis as unknown as BrowserEnv).document;
        const rows = doc.querySelectorAll("#catalog-list li.catalog-row").length;
        const more = Number(
          doc
            .querySelector("#catalog-list [data-catalog-more]")
            ?.getAttribute("data-catalog-more") || 0
        );
        return rows === expected.rows && rows + more === expected.total;
      },
      { rows: preview, total: counts.datasets },
      { timeout: 5000 }
    );

    await page.click("#architektura summary");
    await page.waitForFunction(
      () =>
        Boolean(
          (globalThis as unknown as BrowserEnv).document.getElementById("architektura")?.open
        ),
      undefined,
      { timeout: 5000 }
    );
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
  vpWidth: number,
  counts: AuditCounts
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
    assert.equal(
      obs.figCount,
      counts.charts,
      `${vpName}: expected ${counts.charts} figure numbers`
    );
    assert.equal(
      obs.ghLinks,
      counts.charts,
      `${vpName}: expected ${counts.charts} GitHub spec links on charts`
    );
    // From 1180 px the chips fit one row, so they stay pinned under the top bar while scrolling.
    const deskPos = await page.evaluate<string>(
      'getComputedStyle(document.querySelector(".chart-tabs")).position'
    );
    assert.equal(deskPos, "sticky", `${vpName}: .chart-tabs must be sticky on desktop`);

    await page.click("header [data-cite-modal-open]");
    await assertOpenDialogContract(page, "cite-modal", vpName);
    await page.click('#cite-modal .cite-tab[data-cite-fmt="bibtex"]');
    await page.waitForFunction(
      () =>
        /@dataset\{hozak_t1d_cz_data_\d{4}/.test(
          (globalThis as unknown as BrowserEnv).document.querySelector(
            "#cite-modal .cite-modal-pre"
          )?.textContent || ""
        ),
      undefined,
      { timeout: 5000 }
    );
    const hasAuthor = await page.evaluate<boolean>(
      '(document.querySelector("#cite-modal .cite-modal-pre")?.textContent || "").includes("Hozák, Sebastian")'
    );
    assert.equal(hasAuthor, true, `${vpName}: BibTeX tab missing author entry`);
    await closeDialogWithEscapeAndVerifyFocus(
      page,
      "cite-modal",
      "header [data-cite-modal-open]",
      vpName
    );
  } else if (target.kind === "charts" && vpWidth === 820) {
    // On tablets the chips wrap into rows; pinning them too would cover a fifth of a landscape screen.
    const tabs = await page.evaluate<{ pos: string; wrap: string }>(`(() => {
      const cs = getComputedStyle(document.querySelector(".chart-tabs"));
      return { pos: cs.position, wrap: cs.flexWrap };
    })()`);
    assert.equal(tabs.pos, "static", `${vpName}: .chart-tabs must not be sticky on tablet`);
    assert.equal(tabs.wrap, "wrap", `${vpName}: .chart-tabs must wrap on tablet`);
  } else if (target.kind === "districts") {
    if (vpWidth === 820) {
      const mode = await page.evaluate<string | null>(
        'document.getElementById("district-workspace")?.getAttribute("data-district-view")'
      );
      assert.equal(mode, "detail", `${vpName}: tablet must default to Master-Detail view`);
    } else {
      await page.click('.district-view-btn[data-district-view="detail"]');
      await page.waitForFunction(
        () =>
          (globalThis as unknown as BrowserEnv).document
            .getElementById("district-workspace")
            ?.getAttribute("data-district-view") === "detail",
        undefined,
        { timeout: 5000 }
      );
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
    assert.equal(
      detailState.railItems,
      counts.districts,
      `${vpName}: master rail expected ${counts.districts} districts`
    );
    assert.equal(detailState.cols, 2, `${vpName}: master-detail must be 2 columns`);
    assert.ok(detailState.tracks >= 4, `${vpName}: detail canvas missing Wilson/commuting tracks`);
    assert.equal(
      detailState.hasCommuting,
      true,
      `${vpName}: detail canvas missing commuting block`
    );
    assert.equal(detailState.overflow, 0, `${vpName}: overflow in district Master-Detail`);

    await page.click('#district-rail [data-district-code="CZ0642"]');
    await page.waitForFunction(
      () =>
        (
          (globalThis as unknown as BrowserEnv).document.querySelector(
            "#district-detail-panel .district-detail-name"
          )?.textContent || ""
        ).trim() === "Brno-město",
      undefined,
      { timeout: 5000 }
    );

    await page.click('.district-view-btn[data-district-view="table"]');
    await page.waitForFunction(
      () => {
        const g = globalThis as unknown as BrowserEnv;
        const wrap = g.document.querySelector("#okresy .desktop-table-wrap");
        return Boolean(wrap && g.getComputedStyle(wrap).display !== "none");
      },
      undefined,
      { timeout: 5000 }
    );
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
    assert.equal(
      catState.railCount,
      counts.datasets,
      `${vpName}: catalog rail expected ${counts.datasets} tables`
    );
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
    await page.waitForFunction(
      (expected: number) =>
        (globalThis as unknown as BrowserEnv).document.querySelectorAll(
          "#catalog-rail .catalog-rail-item"
        ).length === expected,
      counts.suklDatasets,
      { timeout: 5000 }
    );
    await page.click("#catalog-reset-filters");
    await page.waitForFunction(
      (expected: number) =>
        (globalThis as unknown as BrowserEnv).document.querySelectorAll(
          "#catalog-rail .catalog-rail-item"
        ).length === expected,
      counts.datasets,
      { timeout: 5000 }
    );
  }
}
