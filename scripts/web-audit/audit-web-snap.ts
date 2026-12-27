// Shared browser types and DOM snapshot evaluator for scripts/audit-web.ts (#33).
import type { AuditRoute } from "./audit-web-mcp.ts";

export type PageTarget = {
  label: string;
  lang: "cs" | "en";
  kind: "charts" | "devices" | "districts" | "methodology" | "mcp";
  path: string;
};

export type ViewportCase = {
  suffix: string;
  width: number;
  height: number;
  hasTouch: boolean;
  isMobile: boolean;
  colorScheme?: "light" | "dark";
  verifyAllCharts?: boolean;
  interactive?: "mobile" | "tablet-desktop";
  runAxe?: boolean;
};

export type AuditCounts = {
  charts: number;
  featuredCharts: number;
  datasets: number;
  districts: number;
  section3Datasets: number;
  suklDatasets: number;
  activeCgmCount: number;
  activePumpCount: number;
  sampleSensorCode: string;
  sampleSensorName: string;
};

// Minimal browser global shape for CSP-safe functions passed to Playwright waitForFunction().
export type BrowserEl = {
  id: string;
  open?: boolean;
  hidden?: boolean;
  value?: string;
  textContent?: string | null;
  getAttribute: (name: string) => string | null;
  closest: (sel: string) => BrowserEl | null;
  querySelector: (sel: string) => BrowserEl | null;
  querySelectorAll: (sel: string) => Iterable<BrowserEl> & { length: number };
};

export type BrowserEnv = {
  document: {
    documentElement: { dataset: Record<string, string | undefined> };
    getElementById: (id: string) => BrowserEl | null;
    querySelector: (sel: string) => BrowserEl | null;
    querySelectorAll: (sel: string) => Iterable<BrowserEl> & { length: number };
  };
  window: {
    localStorage: {
      length: number;
      getItem: (key: string) => string | null;
    };
  };
  getComputedStyle: (el: BrowserEl) => Record<string, string>;
};

export type AuditPage = {
  on: (event: string, fn: (arg: unknown) => void) => void;
  route: (pattern: string, handler: (route: AuditRoute) => Promise<void>) => Promise<void>;
  goto: (url: string, opts: { waitUntil: string; timeout?: number }) => Promise<void>;
  waitForFunction: <A = undefined>(
    fn: (arg: A) => unknown,
    arg?: A,
    opts?: { timeout?: number }
  ) => Promise<unknown>;
  waitForSelector: (
    sel: string,
    opts?: { state?: "attached" | "detached" | "visible" | "hidden"; timeout?: number }
  ) => Promise<unknown>;
  evaluate: <T>(expr: string) => Promise<T>;
  fill: (sel: string, val: string) => Promise<void>;
  check: (sel: string) => Promise<void>;
  uncheck: (sel: string) => Promise<void>;
  click: (sel: string) => Promise<void>;
  keyboard: { press: (key: string) => Promise<void> };
  waitForEvent: (
    ev: string,
    opts?: { timeout?: number }
  ) => Promise<{ suggestedFilename: () => string }>;
  close: () => Promise<void>;
};

export type AuditBrowserType = {
  launch: (opts?: { args?: string[] }) => Promise<{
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
  topBarPosition: string | null;
  chartTabsPosition: string | null;
  topStickyChromeH: number;
  topStickyEls: string[];
  bottomNavVisible: boolean;
  smallInputs: Array<{ id: string; tag: string; size: number }>;
  smallTouchTargets: Array<{ sel: string; w: number; h: number }>;
  tabStripClips: Array<{ sel: string; clip: number }>;
  storageLen: number;
  bodyBg: string;
  bodyColor: string;
  mounts: Array<{
    id: string;
    hasSvg: boolean;
    svgW: number;
    dataMarks: number;
    minEffFont: number;
    clippedTexts: string[];
    truncatedTexts: string[];
    overlappingTexts: string[];
    svgRole: string;
    svgLabel: string;
  }>;
  rexLineMinFont: number;
  rexLineClipped: string[];
  rexLineTextIssues: string[];
  vzpRows: number;
  vzpCards: number;
  districtRows: number;
  districtCards: number;
  firstDistrictCardTop: number;
  changelogRows: number;
  provenanceRows: number;
  provenanceCards: number;
  calcText: string;
  calcVerdict: string;
  calcSensor: string;
  calcCols: number;
  rexCols: number;
  editorialCols: number;
  devicesWorkspaceCols: number;
  devicesPaneSwitchVisible: boolean;
};

/** Evaluates geometry, SVG legibility, sticky chrome, touch targets, and tab clipping on the active page. */
export function collectAuditSnap(page: AuditPage): Promise<AuditSnap> {
  return page.evaluate<AuditSnap>(`(() => {
    const isVis = (el) => {
      if (!el) return false;
      const st = getComputedStyle(el);
      if (st.display === "none" || st.visibility === "hidden") return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };
    // Vega keeps labels it hides for overlap in the DOM at opacity 0; only what a reader sees counts.
    const shown = (t, svg) => {
      for (let n = t; n && n !== svg; n = n.parentElement) {
        const cs = getComputedStyle(n);
        if (cs.display === "none" || cs.visibility === "hidden" || cs.opacity === "0") return false;
        if (n.getAttribute("opacity") === "0" || n.getAttribute("fill-opacity") === "0") return false;
      }
      return true;
    };
    const inspectSvgText = (svg) => {
      const empty = { minEffFont: 99, clipped: [], truncated: [], overlaps: [] };
      if (!svg || !isVis(svg)) return empty;
      const sr = svg.getBoundingClientRect();
      const vb = (svg.getAttribute("viewBox") || "").trim().split(/[\\s,]+/).map(Number);
      const vbW = vb.length === 4 && vb[2] > 0 ? vb[2] : sr.width || 1;
      const scale = sr.width > 0 ? sr.width / vbW : 1;
      let minEffFont = 99;
      const clipped = [];
      const truncated = [];
      const boxes = [];
      for (const t of svg.querySelectorAll("text")) {
        const txt = (t.textContent || "").trim();
        if (!txt || !shown(t, svg)) continue;
        const r = t.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        const fs = parseFloat(getComputedStyle(t).fontSize) || 10;
        const eff = fs * scale;
        if (eff < minEffFont) minEffFont = eff;
        if (r.left < sr.left - 3 || r.right > sr.right + 3) {
          clipped.push(txt + " (" + Math.round(r.left - sr.left) + "," + Math.round(r.right - sr.right) + ")");
        }
        if (txt.includes("\u2026")) truncated.push(txt);
        boxes.push({ txt, r });
      }
      // A label drawn twice (map halo under its white text) overlaps itself on purpose.
      const overlaps = [];
      for (let a = 0; a < boxes.length; a++) {
        for (let b = a + 1; b < boxes.length; b++) {
          const A = boxes[a].r;
          const B = boxes[b].r;
          const ox = Math.min(A.right, B.right) - Math.max(A.left, B.left);
          const oy = Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top);
          if (ox > 2 && oy > 3 && boxes[a].txt !== boxes[b].txt) overlaps.push(boxes[a].txt + " × " + boxes[b].txt);
        }
      }
      const minFont = minEffFont === 99 ? 12 : Math.round(minEffFont * 10) / 10;
      return { minEffFont: minFont, clipped, truncated, overlaps };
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
        truncatedTexts: info.truncated,
        overlappingTexts: info.overlaps,
        svgRole: svg ? svg.getAttribute("role") || "" : "",
        svgLabel: svg ? (svg.getAttribute("aria-label") || "").trim() : "",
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
    const chartTabs = document.querySelector(".chart-tabs");
    const bottomNav = document.querySelector(".bottom-nav");
    const firstCard = document.querySelector("#district-cards li");

    const topStickyEls = [];
    let topStickyChromeH = 0;
    for (const el of document.querySelectorAll("header, nav, div, section, ul, aside")) {
      if (!isVis(el) || el.closest("dialog")) continue;
      const pos = getComputedStyle(el).position;
      if (pos !== "sticky" && pos !== "fixed") continue;
      const r = el.getBoundingClientRect();
      if (r.top < window.innerHeight * 0.5 && r.height > 0 && r.width > window.innerWidth * 0.5) {
        const lbl = (el.className || el.tagName).toString().trim().split(/\\s+/)[0] || el.tagName;
        topStickyEls.push(lbl + ":" + Math.round(r.height));
        topStickyChromeH += Math.round(r.height);
      }
    }

    const primarySel = [
      ".bottom-nav a",
      ".top-bar button",
      ".top-bar a",
      ".chart-tab",
      ".vzp-tab",
      ".catalog-tab",
      ".btn-primary",
      ".mobile-pane-btn",
      ".cselect-trigger",
      ".vzp-card-calc-btn",
      ".vzp-card-copy-btn",
      ".district-detail-btn",
      ".catalog-schema-btn",
      ".story-step-btn",
      ".rex-view-tab",
      ".sheet-close",
      ".sheet-theme-btn",
      ".sheet-link-row",
      ".chart-actions a",
      ".chart-actions button",
      ".finding-jump",
      ".mcp-question",
      ".mcp-playground .filter-select",
      ".mcp-playground .filter-input",
    ].join(", ");
    const smallTouchTargets = [];
    for (const el of document.querySelectorAll(primarySel)) {
      if (!isVis(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 43.5 || r.height < 43.5) {
        const cls = (el.className || "").toString().trim().split(/\\s+/).join(".");
        smallTouchTargets.push({
          sel: el.tagName.toLowerCase() + (cls ? "." + cls : "") + "(" + (el.textContent || "").trim().slice(0, 20) + ")",
          w: Math.round(r.width),
          h: Math.round(r.height),
        });
      }
    }

    const tabStripClips = [".chart-tabs", ".category-tabs", "#catalog-tabs"]
      .map((sel) => {
        const el = document.querySelector(sel);
        if (!el || !isVis(el)) return null;
        return { sel, clip: Math.max(0, Math.round(el.scrollWidth - el.clientWidth)) };
      })
      .filter(Boolean);

    const bodyStyle = getComputedStyle(document.body);
    return {
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      lang: document.documentElement.getAttribute("lang"),
      h1Count: document.querySelectorAll("h1").length,
      hasSkipLink: Boolean(document.querySelector('a.skip-link[href="#main"]')),
      dupIds,
      unlabeledInputs,
      missingAlt,
      topBarH: topBar ? Math.round(topBar.getBoundingClientRect().height) : 0,
      topBarPosition: topBar && isVis(topBar) ? getComputedStyle(topBar).position : null,
      chartTabsPosition: chartTabs && isVis(chartTabs) ? getComputedStyle(chartTabs).position : null,
      topStickyChromeH,
      topStickyEls,
      bottomNavVisible: isVis(bottomNav),
      smallInputs,
      smallTouchTargets,
      tabStripClips,
      storageLen: window.localStorage.length,
      bodyBg: bodyStyle.backgroundColor,
      bodyColor: bodyStyle.color,
      mounts,
      rexLineMinFont: rexInfo.minEffFont,
      rexLineClipped: rexInfo.clipped,
      rexLineTextIssues: [...rexInfo.truncated, ...rexInfo.overlaps],
      vzpRows: document.querySelectorAll("#vzp-cgm-body tr").length,
      vzpCards: document.querySelectorAll("#vzp-cards li").length,
      districtRows: document.querySelectorAll("#district-body tr").length,
      districtCards: document.querySelectorAll("#district-cards li").length,
      firstDistrictCardTop: firstCard ? Math.round(firstCard.getBoundingClientRect().top) : 9999,
      changelogRows: document.querySelectorAll("#vzp-changelog-body tr").length,
      provenanceRows: document.querySelectorAll("#provenance-body tr").length,
      provenanceCards: document.querySelectorAll("#provenance-cards li").length,
      calcText: (document.querySelector(".calc-results")?.textContent || "").trim(),
      calcVerdict: (document.getElementById("calc-verdict")?.textContent || "").trim(),
      calcSensor: document.getElementById("calc-sensor")?.value ?? "",
      calcCols: gridCols(".calc-controls"),
      rexCols: gridCols(".rex-grid"),
      editorialCols: gridCols(".editorial-pair"),
      devicesWorkspaceCols: gridCols(".devices-workspace"),
      devicesPaneSwitchVisible: isVis(document.querySelector(".devices-pane-switch")),
    };
  })()`);
}
