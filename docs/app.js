// Client-side controller for t1d-cz-data static explorer:
// - embeds portable Vega-Lite charts in CSP-safe AST mode (vega-interpreter, zero unsafe-eval)
// - supports 1-click 2x PNG export WITH full title, subtitle, source & license preserved
// - provides live category switching (CGM sensors / transmitters / insulin pumps), diacritics-free search,
//   pack-size + supplement context, column sorting, and 2026 shared UHS annual CGM limit calculator
// - provides live 77-district Czech explorer with accurate SDC labels, sorting & cohort warning
// - validates official HTTPS allowlist before rendering provenance links (XSS / open-redirect defense)
// - wires 1-click citation buttons with aria-live status announcements
import { initCatalogExplorer } from "./catalog-view.mjs";
import {
  adaptChartSpecForViewport,
  growRowsAfterRender,
  concatOverflowPx,
  narrowConcatPanels,
  attachChartTapReadout,
  buildVegaEmbedOpts,
  fitSvgTextsToViewport,
  labelChartSvg,
} from "./chart-responsive.mjs";
import { registerWrapLabel } from "./chart-label-wrap.mjs";
import { initCitationModal } from "./cite-modal.mjs";
import { initChartTables } from "./chart-table.mjs";
import { initChartZoom } from "./chart-zoom.mjs";
import {
  parseWearDays,
  partialPackNote,
  transmitterLifeNote,
  wearDaysError,
} from "./calculator-input.mjs";
import { clinicsPaediatricNode } from "./clinics-paediatric-link.mjs";
import { deviceNoticeNode } from "./device-notices.mjs";
import { renderCgmCopayAnswer, renderCoverageSummary } from "./coverage-view.mjs";
import {
  buildDeviceShareUrl,
  isValidVzpCode,
  MAX_COMPARE_DEVICES,
  parseDeviceUrlState,
  renderDeviceCompareTray,
  toggleCompareCode,
  writeDeviceUrlState,
} from "./devices-compare.mjs";
import {
  enrichDistrictRows,
  isDistrictSheetOpen,
  openDistrictSheet,
  renderDistrictDetailContent,
  renderDistrictMasterRail,
  updateDistrictSheetBody,
} from "./districts-detail.mjs";
import {
  calculateAnnualCgmBudget,
  DEFAULT_DISTRICT_SORT,
  defaultDistrictSortDir,
  districtHiddenLabel,
  filterAndSortDistrictRows,
  filterAndSortVzpRows,
  fmtCzk,
  formatCgmDeviceOption,
  formatDaysCount,
  formatExactDistrictPct,
  formatVzpChangelogEntry,
  withEditionDates,
  formatVzpLimitOrTerm,
  formatVzpTableDisplay,
  getCgmIndicationOptions,
  getCompatibleTransmittersForSensor,
  inferSensorWearDays,
  isSafeOfficialUrl,
  parseDistrictSort,
  resolveCgmSignalCode,
  serializeDistrictSort,
  serializeSafeCsv,
  translateProvenanceField,
  translateRegionName,
} from "./explorer-logic.mjs";
import { initMobileText } from "./mobile-text.mjs";
import { initMobileShell, isDarkTheme, onThemeChange, openPickerSheet } from "./mobile-shell.mjs";
import {
  initDevicesPaneSwitcher,
  renderChangelogMobileCards,
  renderDistrictMobileCards,
  renderProvenanceMobileCards,
  renderVzpMobileCards,
  revealTablist,
} from "./mobile-views.mjs";
import {
  buildCalculatorShareUrl,
  buildDistrictShareUrl,
  decodeCalculatorInputParams,
  decodeDeviceFilterUrlParams,
  decodeDistrictUrlParams,
  encodeCalculatorInputParams,
  encodeDeviceFilterUrlParams,
  encodeDistrictUrlParams,
  replacePageUrl,
} from "./page-url.mjs";
import { initPrintChrome } from "./print-chrome.mjs";
import { createOptionMatcher } from "./picker-sheet.mjs";
import { openDistrictPrintProfile } from "./print-profile.mjs";
import { initIntroStoryStepper, initRegionExplorer } from "./region-explorer.mjs";

const IS_EN = (document.documentElement.getAttribute("lang") || "").toLowerCase().startsWith("en");
const LOCALE = IS_EN ? "en" : "cs";
const ROOT_PREFIX = document.documentElement.getAttribute("data-root-prefix") || "..";

const PUBLICATION_FONT =
  "'Geist', system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

const CZECH_FORMAT_LOCALE = IS_EN
  ? {
      decimal: ".",
      thousands: ",",
      grouping: [3],
      currency: ["", "\u00a0CZK"],
    }
  : {
      decimal: ",",
      thousands: "\u00a0",
      grouping: [3],
      currency: ["", "\u00a0Kč"],
    };

function setStatusRow(tbody, cols, message) {
  tbody.replaceChildren();
  const tr = document.createElement("tr");
  const td = document.createElement("td");
  td.colSpan = cols;
  td.textContent = message;
  tr.appendChild(td);
  tbody.appendChild(tr);
}

const liveStatus = document.getElementById("live-status");
function announceStatus(msg) {
  if (!liveStatus) return;
  liveStatus.textContent = "";
  window.requestAnimationFrame(() => {
    liveStatus.textContent = msg;
  });
}

// 1. Embed Vega-Lite visualizations in strict CSP-safe AST mode via vega-interpreter (zero unsafe-eval).
const expressionInterpreter =
  window.vega && typeof window.vega.expressionInterpreter === "object"
    ? window.vega.expressionInterpreter
    : undefined;
function getEmbedOpts(dark) {
  return {
    ...buildVegaEmbedOpts({
      expressionInterpreter,
      formatLocale: CZECH_FORMAT_LOCALE,
      isDark: dark,
      font: PUBLICATION_FONT,
    }),
    ast: Boolean(expressionInterpreter),
    ...(expressionInterpreter ? { expr: expressionInterpreter } : {}),
  };
}
// Long category names wrap onto extra lines on phones (wrapLabel inside labelExpr).
registerWrapLabel(window.vega);
const embedOpts = getEmbedOpts(false);

// The chart list comes from the page itself: each section carries its mount, its topic and a
// link to its Vega-Lite spec, so a new section needs no second list here.
const SPEC_HREF = /visualizations\/(?:en\/)?([a-z0-9-]+\.vl\.json)$/;
const charts = Array.from(
  document.querySelectorAll("#charts-panel section.chart-section"),
  (sec) => {
    const mount = sec.querySelector(".chart-mount[id]");
    const file = Array.from(sec.querySelectorAll(".chart-footer .chart-actions a[href]"), (a) =>
      (a.getAttribute("href") || "").match(SPEC_HREF)
    ).find(Boolean)?.[1];
    if (!mount || !file) return null;
    return [
      `#${mount.id}`,
      `../visualizations/${file}`,
      sec.getAttribute("data-chart-group") || "",
    ];
  }
).filter(Boolean);

const chartViews = new Map();
const chartFullSpecs = new Map();
const chartMountedMeta = new Map();
const chartLoadPromises = new Map();
const jsonTableCache = new Map();
const geoJsonCache = new Map();
let activeChartGroup = "featured";

// First, so a later failure on the page still leaves a clean printed header and footer.
initPrintChrome();
initMobileShell({ isEn: IS_EN, rootPrefix: ROOT_PREFIX, announceStatus });
initMobileText({ isEn: IS_EN });
const citationModal = initCitationModal({ isEn: IS_EN, announceStatus });
let catalogExplorer = null;
const devicesPane = initDevicesPaneSwitcher({ isEn: IS_EN, announceStatus });
// The table view needs no Vega: it is also the way to the numbers when a chart fails to draw.
// A chart embedded while hidden got no width, so showing it again re-embeds it at its real width.
initChartTables(document.getElementById("charts-panel") || document, {
  isEn: IS_EN,
  onChartShown: () => scheduleChartReembed(),
});
const chartZoom = initChartZoom(document.getElementById("charts-panel") || document, {
  isEn: IS_EN,
  render: renderZoomedChart,
});

// Progressive OWID/Lancet figure numbering (Obr. 1..25 / Fig. 1..25) and GitHub spec/methodology links.
(function enhanceChartFigures() {
  const SAFE_SPEC_FILE = /^[a-z0-9-]+\.vl\.json$/;
  const GITHUB_REPO = "https://github.com/SheVyY/t1d-cz-data";
  const sections = document.querySelectorAll("#charts-panel section.chart-section");
  sections.forEach((sec, idx) => {
    const num = idx + 1;
    const article = sec.querySelector(".chart-article");
    const h2 = article?.querySelector("h2");
    if (article && h2 && !article.querySelector(".chart-fig-row")) {
      const figRow = document.createElement("div");
      figRow.className = "chart-fig-row";
      const figLink = document.createElement("a");
      figLink.className = "chart-fig-num";
      const safeId = /^[a-z0-9-]+$/i.test(sec.id || "") ? sec.id : "";
      if (safeId) figLink.href = `#${safeId}`;
      figLink.textContent = IS_EN ? `Fig. ${num}` : `Obr. ${num}`;
      figLink.setAttribute(
        "aria-label",
        IS_EN ? `Fig. ${num}: direct link` : `Obr. ${num}: přímý odkaz`
      );
      figRow.appendChild(figLink);
      article.insertBefore(figRow, h2);
    }

    const pngBtn = sec.querySelector(".png-btn");
    if (pngBtn && (pngBtn.textContent || "").trim() === "PNG") {
      pngBtn.textContent = "PNG 2×";
      const curAria = pngBtn.getAttribute("aria-label");
      if (curAria && !curAria.includes("PNG 2×")) {
        pngBtn.setAttribute("aria-label", curAria.replace(/\bPNG\b/, "PNG 2×"));
      }
    }

    const actions = sec.querySelector(".chart-footer .chart-actions");
    if (!actions || actions.querySelector(".chart-gh-link")) return;

    // Extract validated spec filename from the existing Vega-Lite link.
    let specFile = "";
    let isEnSpec = false;
    for (const a of actions.querySelectorAll("a[href]")) {
      const href = a.getAttribute("href") || "";
      const match = href.match(/visualizations\/(en\/)?([a-z0-9-]+\.vl\.json)$/);
      if (match && SAFE_SPEC_FILE.test(match[2])) {
        isEnSpec = Boolean(match[1]);
        specFile = match[2];
        break;
      }
    }

    if (specFile) {
      const ghSpec = document.createElement("a");
      ghSpec.className = "chart-gh-link";
      ghSpec.href = isEnSpec
        ? `${GITHUB_REPO}/blob/main/visualizations/en/${specFile}`
        : `${GITHUB_REPO}/blob/main/visualizations/${specFile}`;
      ghSpec.target = "_blank";
      ghSpec.rel = "noopener noreferrer";
      ghSpec.textContent = IS_EN ? "GitHub spec ↗" : "GitHub ↗";
      ghSpec.setAttribute(
        "aria-label",
        IS_EN
          ? `GitHub spec: Figure ${num} Vega-Lite specification`
          : `GitHub: zdrojová specifikace obrázku ${num}`
      );
      const citeBtn = actions.querySelector(".cite-btn");
      // Spacing comes from the row's CSS gap, so no separator text nodes.
      actions.insertBefore(ghSpec, citeBtn);
    }
  });
})();

function loadProcessedJsonRows(csvUrl) {
  const jsonUrl = csvUrl.replace(/^(?:\.\.\/)+/, `${ROOT_PREFIX}/`).replace(/\.csv$/i, ".json");
  if (!jsonTableCache.has(jsonUrl)) {
    jsonTableCache.set(
      jsonUrl,
      fetch(jsonUrl)
        .then((r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status} for ${jsonUrl}`);
          return r.json();
        })
        .then((payload) => (Array.isArray(payload?.rows) ? payload.rows : []))
        .catch((err) => {
          jsonTableCache.delete(jsonUrl);
          throw err;
        })
    );
  }
  return jsonTableCache.get(jsonUrl);
}

function loadGeoJsonFeatures(geoUrl) {
  const normalized = geoUrl.replace(/^(?:\.\.\/)+/, "").replace(/^visualizations\//, "");
  const fullUrl = `${ROOT_PREFIX}/visualizations/${normalized}`;
  if (!geoJsonCache.has(fullUrl)) {
    geoJsonCache.set(
      fullUrl,
      fetch(fullUrl)
        .then((r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status} for ${fullUrl}`);
          return r.json();
        })
        .then((geo) => (Array.isArray(geo?.features) ? geo.features : []))
        .catch((err) => {
          geoJsonCache.delete(fullUrl);
          throw err;
        })
    );
  }
  return geoJsonCache.get(fullUrl);
}

// Replace CSV and GeoJSON data URLs with pre-parsed JSON arrays so Vega never invokes d3-dsv's
// `new Function(...)` parser or fails relative path resolution under strict CSP (zero `'unsafe-eval'`).
async function resolveSpecForStrictCsp(spec) {
  const clone = { ...spec };
  if (clone.data && typeof clone.data.url === "string" && /\.csv$/i.test(clone.data.url)) {
    const rows = await loadProcessedJsonRows(clone.data.url);
    clone.data = { values: rows };
  }
  if (Array.isArray(clone.layer)) {
    clone.layer = await Promise.all(
      clone.layer.map(async (layerSpec) => {
        if (
          layerSpec?.data &&
          typeof layerSpec.data.url === "string" &&
          /\.csv$/i.test(layerSpec.data.url)
        ) {
          const rows = await loadProcessedJsonRows(layerSpec.data.url);
          return { ...layerSpec, data: { values: rows } };
        }
        return layerSpec;
      })
    );
  }
  if (Array.isArray(clone.transform)) {
    clone.transform = await Promise.all(
      clone.transform.map(async (step) => {
        const lookupUrl = step?.from?.data?.url;
        if (typeof lookupUrl === "string" && /\.geo\.json$/i.test(lookupUrl)) {
          const features = await loadGeoJsonFeatures(lookupUrl);
          return { ...step, from: { ...step.from, data: { values: features } } };
        }
        return step;
      })
    );
  }
  return clone;
}

// Draws one chart into `mount` at `mountWidth`. The page and the enlarged view share it; only the
// page keeps the view in chartViews.
async function renderChartInto(mount, resolvedSpec, mountWidth, { readoutAnchor = mount } = {}) {
  const dark = isDarkTheme();
  const webSpec = adaptChartSpecForViewport(resolvedSpec, mountWidth, {
    isDark: dark,
    locale: LOCALE,
  });
  const embedOpts = getEmbedOpts(dark);
  let res = await window.vegaEmbed(mount, webSpec, embedOpts);
  const excess = concatOverflowPx(res?.view, webSpec, mountWidth);
  if (excess > 0) {
    res.view.finalize();
    res = await window.vegaEmbed(mount, narrowConcatPanels(webSpec, excess), embedOpts);
  }
  if (res && res.view) {
    await growRowsAfterRender(res.view, webSpec);
    attachChartTapReadout(readoutAnchor, res.view, { isEn: IS_EN });
    fitSvgTextsToViewport(mount);
    labelChartSvg(mount, resolvedSpec);
  }
  return res;
}

function embedChartSpec(el, resolvedSpec) {
  const mount = document.querySelector(el);
  if (!mount) return Promise.resolve(null);
  const mountWidth = Math.round(mount.clientWidth);
  const dark = isDarkTheme();
  const id = el.slice(1);
  return renderChartInto(mount, resolvedSpec, mountWidth).then((res) => {
    const prev = chartViews.get(id);
    if (prev && prev !== res?.view && typeof prev.finalize === "function") prev.finalize();
    if (res?.view) chartViews.set(id, res.view);
    if (mountWidth > 0) chartMountedMeta.set(id, { width: mountWidth, dark });
    return res;
  });
}

// The enlarged view draws its own copy, so the page chart keeps its size and its tap readout.
async function renderZoomedChart(mount, id, readoutAnchor, layoutWidth) {
  if (typeof window.vegaEmbed !== "function") return null;
  if (!chartFullSpecs.has(id)) {
    const entry = charts.find(([el]) => el === `#${id}`);
    if (entry) await ensureChartMounted(entry[0], entry[1]);
  }
  const spec = chartFullSpecs.get(id);
  return spec ? renderChartInto(mount, spec, layoutWidth, { readoutAnchor }) : null;
}

function ensureChartMounted(el, specUrl) {
  if (typeof window.vegaEmbed !== "function") return Promise.resolve();
  const mount = document.querySelector(el);
  if (!mount) return Promise.resolve();
  const id = el.slice(1);
  const dark = isDarkTheme();
  const curW = Math.round(mount.clientWidth);
  if (chartFullSpecs.has(id)) {
    const prevMeta = chartMountedMeta.get(id);
    if (
      curW > 0 &&
      prevMeta &&
      Math.abs(prevMeta.width - curW) < 12 &&
      prevMeta.dark === dark &&
      mount.querySelector("svg")
    ) {
      return Promise.resolve();
    }
    const spec = chartFullSpecs.get(id);
    return embedChartSpec(el, spec);
  }
  if (chartLoadPromises.has(id)) return chartLoadPromises.get(id);
  const localizedSpecUrl = IS_EN
    ? specUrl.replace(/^\.\.\/visualizations\//, "../visualizations/en/")
    : specUrl;
  const resolvedUrl =
    ROOT_PREFIX === ".."
      ? localizedSpecUrl
      : localizedSpecUrl.replace(/^\.\.\//, `${ROOT_PREFIX}/`);
  const p = fetch(resolvedUrl)
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    })
    .then((spec) => resolveSpecForStrictCsp(spec))
    .then((resolvedSpec) => {
      chartFullSpecs.set(id, resolvedSpec);
      return embedChartSpec(el, resolvedSpec);
    })
    .catch((err) => {
      chartLoadPromises.delete(id);
      // Keep the pre-rendered <img class="chart-fallback"> SVG visible if live Vega-Embed fails.
      console.error(err);
    });
  chartLoadPromises.set(id, p);
  return p;
}

const VALID_CHART_GROUPS = new Set([
  "featured",
  "ndr",
  "pomucky",
  "hospitalizace",
  "pracoviste",
  "all",
]);

function isChartVisibleForGroup(el, chartGroup, group) {
  if (group === "all") return true;
  if (group === "featured") {
    const sec = document.querySelector(el)?.closest("section.chart-section");
    return Boolean(sec && sec.hasAttribute("data-featured"));
  }
  return chartGroup === group;
}

// Settles when every chart of the shown group has rendered; jumps wait for it (see settleOnTarget).
let chartGroupReady = Promise.resolve();

// Charts above an anchor grow when they render, so the browser's own jump lands too early.
// Once they are drawn, place the target under the sticky bars again, unless the reader scrolled.
function settleOnTarget(target) {
  let cancelled = false;
  const cancel = () => {
    cancelled = true;
  };
  const events = ["wheel", "touchstart", "keydown", "pointerdown"];
  for (const ev of events) window.addEventListener(ev, cancel, { passive: true });
  chartGroupReady
    .then(() => new Promise((resolve) => window.requestAnimationFrame(resolve)))
    .then(() => {
      for (const ev of events) window.removeEventListener(ev, cancel);
      if (!cancelled) target.scrollIntoView({ block: "start", behavior: "instant" });
    });
}

function syncChartJumpIndex(visibleSections) {
  const detailsEl = document.getElementById("chart-jump-index");
  const summaryEl = document.getElementById("chart-jump-summary");
  const listEl = document.getElementById("chart-jump-list");
  if (!detailsEl || !summaryEl || !listEl) return;
  if (visibleSections.length <= 6) {
    detailsEl.hidden = true;
    detailsEl.open = false;
    listEl.replaceChildren();
    return;
  }
  summaryEl.textContent = IS_EN
    ? `Charts in this view (${visibleSections.length})`
    : `Seznam grafů v této sekci (${visibleSections.length})`;
  const frag = document.createDocumentFragment();
  for (const sec of visibleSections) {
    const safeId = /^[a-z0-9-]+$/i.test(sec.id || "") ? sec.id : "";
    if (!safeId) continue;
    const h2 = sec.querySelector(".chart-article h2");
    const figNum = sec.querySelector(".chart-fig-num");
    const titleText = (h2?.textContent || "").replace(/\s+/g, " ").trim();
    if (!titleText) continue;
    const li = document.createElement("li");
    const a = document.createElement("a");
    a.href = `#${safeId}`;
    if (figNum && figNum.textContent) {
      const numSpan = document.createElement("span");
      numSpan.className = "chart-jump-num";
      numSpan.textContent = figNum.textContent.trim();
      a.appendChild(numSpan);
    }
    const titleSpan = document.createElement("span");
    titleSpan.className = "chart-jump-title";
    titleSpan.textContent = titleText;
    a.appendChild(titleSpan);
    a.addEventListener("click", () => {
      detailsEl.open = false;
    });
    li.appendChild(a);
    frag.appendChild(li);
  }
  listEl.replaceChildren(frag);
  detailsEl.hidden = listEl.childNodes.length <= 6;
}

function applyChartGroup(group, opts = {}) {
  const safeGroup = VALID_CHART_GROUPS.has(group) ? group : "featured";
  activeChartGroup = safeGroup;
  let activeTabLabel = "";
  const visibleSections = [];
  for (const tab of document.querySelectorAll(".chart-tab[data-chart-group]")) {
    const selected = tab.getAttribute("data-chart-group") === safeGroup;
    tab.setAttribute("aria-selected", selected ? "true" : "false");
    tab.setAttribute("tabindex", selected ? "0" : "-1");
    if (selected) activeTabLabel = (tab.textContent || "").trim();
  }
  for (const sec of document.querySelectorAll("section.chart-section[data-chart-group]")) {
    const secGroup = sec.getAttribute("data-chart-group");
    const show =
      safeGroup === "all" ||
      (safeGroup === "featured" ? sec.hasAttribute("data-featured") : secGroup === safeGroup);
    sec.hidden = !show;
    if (show) visibleSections.push(sec);
  }
  const visibleCount = visibleSections.length;
  syncChartJumpIndex(visibleSections);
  const mounts = [];
  for (const [el, specUrl, chartGroup] of charts) {
    if (isChartVisibleForGroup(el, chartGroup, safeGroup)) {
      mounts.push(ensureChartMounted(el, specUrl));
    }
  }
  chartGroupReady = Promise.allSettled(mounts);
  if (opts.syncUrl) {
    replacePageUrl((params) => {
      if (safeGroup === "featured") params.delete("group");
      else params.set("group", safeGroup);
    });
  }
  if (opts.announce && activeTabLabel) {
    const countPhrase = IS_EN
      ? `${visibleCount} ${visibleCount === 1 ? "chart" : "charts"}`
      : visibleCount === 1
        ? "1 graf"
        : visibleCount >= 2 && visibleCount <= 4
          ? `${visibleCount} grafy`
          : `${visibleCount} grafů`;
    announceStatus(
      IS_EN
        ? `Showing chart section: ${activeTabLabel} (${countPhrase}).`
        : `Zobrazena sekce grafů: ${activeTabLabel} (${countPhrase}).`
    );
  }
}

function hashTarget(hash) {
  if (!hash || hash.length < 2) return null;
  try {
    return document.getElementById(decodeURIComponent(hash.slice(1)));
  } catch {
    return null;
  }
}

function resolveGroupForHash(hash) {
  const target = hashTarget(hash);
  const sec = target ? target.closest("section.chart-section[data-chart-group]") : null;
  return sec ? { group: sec.getAttribute("data-chart-group"), target } : null;
}

const chartTabButtons = [...document.querySelectorAll(".chart-tab[data-chart-group]")];
if (chartTabButtons.length > 0) {
  chartTabButtons.forEach((tab, idx) => {
    tab.addEventListener("click", () => {
      const grp = tab.getAttribute("data-chart-group") || "ndr";
      applyChartGroup(grp, { syncUrl: true, announce: true });
    });
    tab.addEventListener("keydown", (e) => {
      let nextIdx = null;
      if (e.key === "ArrowRight") nextIdx = (idx + 1) % chartTabButtons.length;
      else if (e.key === "ArrowLeft")
        nextIdx = (idx - 1 + chartTabButtons.length) % chartTabButtons.length;
      else if (e.key === "Home") nextIdx = 0;
      else if (e.key === "End") nextIdx = chartTabButtons.length - 1;
      if (nextIdx === null) return;
      e.preventDefault();
      const nextTab = chartTabButtons[nextIdx];
      const grp = nextTab.getAttribute("data-chart-group") || "ndr";
      applyChartGroup(grp, { syncUrl: true, announce: true });
      nextTab.focus();
    });
  });

  const urlGroup = new URLSearchParams(window.location.search).get("group");
  const hashMatch = resolveGroupForHash(window.location.hash);
  let initialGroup = "featured";
  if (urlGroup && VALID_CHART_GROUPS.has(urlGroup)) {
    initialGroup = urlGroup;
  } else if (hashMatch && hashMatch.group) {
    const sec = hashMatch.target?.closest("section.chart-section");
    if (sec && !sec.hasAttribute("data-featured")) {
      initialGroup = hashMatch.group;
    }
  }
  applyChartGroup(initialGroup, { syncUrl: false, announce: false });
  const initialTarget = hashTarget(window.location.hash);
  if (initialTarget) settleOnTarget(initialTarget);

  window.addEventListener("hashchange", () => {
    const m = resolveGroupForHash(window.location.hash);
    if (m && m.target) {
      const hiddenSec = m.target.closest("section.chart-section");
      if (hiddenSec && hiddenSec.hidden && m.group) {
        applyChartGroup(m.group, { syncUrl: true, announce: true });
      }
    }
    const target = hashTarget(window.location.hash);
    if (target) settleOnTarget(target);
  });

  // A link to the hash already in the URL fires no hashchange, so a chart hidden by a later
  // tab switch would stay hidden. Show its group and land on it here instead.
  document.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
      return;
    }
    const link = e.target instanceof Element ? e.target.closest('a[href^="#"]') : null;
    if (!link || link.getAttribute("href") !== window.location.hash) return;
    const m = resolveGroupForHash(window.location.hash);
    if (!m) return;
    const sec = m.target.closest("section.chart-section");
    if (sec && sec.hidden && m.group) applyChartGroup(m.group, { syncUrl: true, announce: true });
    settleOnTarget(m.target);
  });
} else {
  chartGroupReady = Promise.allSettled(
    charts.map(([el, specUrl]) => ensureChartMounted(el, specUrl))
  );

  // Source codes in the texts link to glossary terms inside a closed <details>. Open every
  // closed ancestor and land on the term once the charts above it have grown.
  const landOnHash = () => {
    const target = hashTarget(window.location.hash);
    if (!target) return;
    for (let d = target.closest("details:not([open])"); d; d = d.closest("details:not([open])")) {
      d.open = true;
    }
    settleOnTarget(target);
  };
  landOnHash();
  window.addEventListener("hashchange", landOnHash);
  // A link to the hash already in the URL fires no hashchange, e.g. after closing the glossary.
  document.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
      return;
    }
    const link = e.target instanceof Element ? e.target.closest('a[href^="#"]') : null;
    if (link && link.getAttribute("href") === window.location.hash) landOnHash();
  });
}

// Re-embed ALL visible charts on container resize / orientation change or theme switch.
function reembedVisibleCharts(force = false) {
  if (typeof window.vegaEmbed !== "function") return;
  const dark = isDarkTheme();
  for (const [el, , chartGroup] of charts) {
    if (!isChartVisibleForGroup(el, chartGroup, activeChartGroup)) continue;
    const mount = document.querySelector(el);
    const id = el.slice(1);
    const curW = mount ? Math.round(mount.clientWidth) : 0;
    const prevMeta = chartMountedMeta.get(id);
    if (!mount || curW <= 0) continue;
    if (!force && prevMeta && Math.abs(prevMeta.width - curW) < 12 && prevMeta.dark === dark) {
      continue;
    }
    const spec = chartFullSpecs.get(id);
    if (spec) {
      embedChartSpec(el, spec).catch((err) => console.error(err));
    }
  }
}

let resizeTimer = null;
const scheduleChartReembed = () => {
  if (resizeTimer) clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => reembedVisibleCharts(false), 180);
};
window.addEventListener("resize", scheduleChartReembed);
if (typeof ResizeObserver === "function") {
  const chartDeck = document.getElementById("charts");
  if (chartDeck) {
    const ro = new ResizeObserver(scheduleChartReembed);
    ro.observe(chartDeck);
  }
}
onThemeChange(() => {
  reembedVisibleCharts(true);
  chartZoom.refresh();
});

// 1b. Wire 1-click 2x PNG download buttons preserving full title, subtitle, source & CC BY 4.0 license.
for (const btn of document.querySelectorAll(".png-btn")) {
  btn.addEventListener("click", () => {
    const targetId = btn.getAttribute("data-png-target") || "";
    const filename = btn.getAttribute("data-png-name") || (IS_EN ? "chart.png" : "graf.png");
    const fullSpec = chartFullSpecs.get(targetId);
    const liveView = chartViews.get(targetId);
    if (!fullSpec && (!liveView || typeof liveView.toImageURL !== "function")) {
      announceStatus(
        IS_EN
          ? "PNG export requires an active rendered chart; please use the direct SVG link."
          : "Export PNG vyžaduje aktivní vykreslení grafu; použijte prosím přímý odkaz SVG vedle tlačítka."
      );
      return;
    }

    const origLabel = btn.textContent;
    btn.textContent = IS_EN ? "Saving…" : "Ukládám…";
    btn.disabled = true;
    const restoreBtn = (labelOverride) => {
      btn.disabled = false;
      if (labelOverride) {
        btn.textContent = labelOverride;
        setTimeout(() => {
          btn.textContent = origLabel;
        }, 1600);
      } else {
        btn.textContent = origLabel;
      }
    };
    const triggerDownload = (url) => {
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      restoreBtn(IS_EN ? "Saved" : "Staženo");
      announceStatus(
        IS_EN ? `Chart ${filename} downloaded as PNG.` : `Graf ${filename} byl stažen jako PNG.`
      );
    };

    if (fullSpec && typeof window.vegaEmbed === "function") {
      const rawSubs = Array.isArray(fullSpec.title?.subtitle)
        ? fullSpec.title.subtitle
        : fullSpec.title?.subtitle
          ? [fullSpec.title.subtitle]
          : [];
      const srcParts = [];
      const topSubs = [];
      for (const raw of rawSubs) {
        const parts = String(raw)
          .split(" · ")
          .map((p) => p.trim())
          .filter((p) => p && !/^CC BY 4\.0$/i.test(p));
        const kept = [];
        for (const p of parts) {
          if (/^(ÚZIS|VZP|ČDS|Czech Diabetes Society)/i.test(p)) srcParts.push(p);
          else kept.push(p);
        }
        if (kept.length > 0) topSubs.push(kept.join(" · "));
      }
      const footerText = `${IS_EN ? "Source: " : "Zdroj: "}${srcParts.join(" · ")} · CC BY 4.0 · data.sjednickou.cz`;
      const exportSpec = {
        ...fullSpec,
        ...(fullSpec.title
          ? { title: { ...fullSpec.title, subtitle: topSubs.length > 0 ? topSubs : undefined } }
          : {}),
        background: "#faf9f6",
        padding: { left: 20, top: 24, right: 24, bottom: 16 },
      };
      if (exportSpec.width === "container") exportSpec.width = 680;
      if (Array.isArray(exportSpec.vconcat)) {
        exportSpec.vconcat = exportSpec.vconcat.map((panel) => ({ ...panel, width: 640 }));
      }
      const scratch = document.createElement("div");
      scratch.style.cssText =
        "position:fixed;left:-99999px;top:0;width:760px;visibility:hidden;pointer-events:none;";
      document.body.appendChild(scratch);
      let scratchView = null;
      const failExport = () => {
        announceStatus(
          IS_EN
            ? "PNG export could not complete; please use the direct SVG link."
            : "Export PNG se nepodařilo dokončit; použijte prosím přímý odkaz SVG vedle tlačítka."
        );
        restoreBtn();
      };
      window
        .vegaEmbed(scratch, exportSpec, { ...embedOpts, renderer: "canvas" })
        .then((res) => {
          scratchView = res?.view ?? null;
          return res.view.toCanvas(2);
        })
        .then((chartCanvas) => {
          const footerPx = 64;
          const out = document.createElement("canvas");
          out.width = chartCanvas.width;
          out.height = chartCanvas.height + footerPx;
          const ctx = out.getContext("2d");
          if (!ctx) return chartCanvas.toDataURL("image/png");
          ctx.fillStyle = "#faf9f6";
          ctx.fillRect(0, 0, out.width, out.height);
          ctx.drawImage(chartCanvas, 0, 0);
          ctx.fillStyle = "#0f766e";
          ctx.fillRect(0, 0, out.width, 6);
          ctx.strokeStyle = "#e4e1d8";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(36, chartCanvas.height + 6);
          ctx.lineTo(out.width - 36, chartCanvas.height + 6);
          ctx.stroke();
          ctx.fillStyle = "#5d6470";
          ctx.font = `20px ${PUBLICATION_FONT}`;
          ctx.fillText(footerText, 36, chartCanvas.height + 40, out.width - 72);
          return out.toDataURL("image/png");
        })
        .then(triggerDownload)
        .catch(() => {
          if (liveView && typeof liveView.toImageURL === "function") {
            return liveView.toImageURL("png", 2).then(triggerDownload).catch(failExport);
          }
          failExport();
        })
        .finally(() => {
          if (scratchView && typeof scratchView.finalize === "function") scratchView.finalize();
          scratch.remove();
        });
      return;
    }

    liveView
      .toImageURL("png", 2)
      .then(triggerDownload)
      .catch((err) => {
        console.error(err);
        restoreBtn();
      });
  });
}

// 2. Wire 1-click citation buttons with screen-reader aria-live confirmation
// The static data-cite text names the chart; the link and access date are added on click so the
// citation points at this exact chart and records the day it was read.
function chartCitation(btn) {
  const base = (btn.getAttribute("data-cite") || "").replace(/\s*https?:\/\/\S+$/, "");
  if (!base) return "";
  const canonical = document.querySelector('link[rel="canonical"]')?.href || location.href;
  const page = canonical.split("#")[0];
  const id = btn.closest("section.chart-section")?.id || "";
  const url = /^[a-z0-9-]+$/i.test(id) ? `${page}#${id}` : page;
  const today = new Intl.DateTimeFormat("sv-SE").format(new Date());
  return IS_EN ? `${base} ${url} (accessed ${today})` : `${base} ${url} (cit. ${today})`;
}

for (const btn of document.querySelectorAll(".cite-btn")) {
  btn.addEventListener("click", () => {
    const text = chartCitation(btn);
    if (!text) return;
    const orig = btn.textContent;
    const announce = () => {
      btn.textContent = IS_EN ? "Copied" : "Zkopírováno";
      announceStatus(
        IS_EN ? "Chart citation copied to clipboard." : "Citace grafu byla zkopírována do schránky."
      );
      setTimeout(() => {
        btn.textContent = orig;
      }, 1600);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(text)
        .then(announce)
        .catch(() => {
          window.prompt(IS_EN ? "Copy citation:" : "Zkopírujte citaci:", text);
        });
    } else {
      window.prompt(IS_EN ? "Copy citation:" : "Zkopírujte citaci:", text);
    }
  });
}

// 3. Load live VZP 2026 Group 05 table (CGM sensors, transmitters/receivers, insulin pumps)
let allVzpRows = [];
let allVzpChangelogRows = [];
let vzpLoaded = false;
let vzpSort = { key: "reimbursement_group", dir: "asc" };
let vzpCompareCodes = [];
let vzpFocusedCode = "";

const VZP_CATEGORY_NOUNS = IS_EN
  ? {
      cgm_sensor: "sensors",
      cgm_transmitter_receiver: "transmitters & receivers",
      insulin_pump: "insulin pumps",
    }
  : {
      cgm_sensor: "senzorů",
      cgm_transmitter_receiver: "vysílačů a přijímačů",
      insulin_pump: "inzulinových pump",
    };

function updateSortAria(tableSelector, sortState) {
  for (const btn of document.querySelectorAll(`${tableSelector} th button[data-sort]`)) {
    const th = btn.closest("th");
    const key = btn.getAttribute("data-sort");
    if (!th) continue;
    if (key === sortState.key) {
      th.setAttribute("aria-sort", sortState.dir === "asc" ? "ascending" : "descending");
      btn.setAttribute("data-dir", sortState.dir);
    } else {
      th.setAttribute("aria-sort", "none");
      btn.removeAttribute("data-dir");
    }
  }
}

let activeVzpCategory = "cgm_sensor";

function getActiveVzpCategory() {
  const catEl = document.getElementById("vzp-category");
  if (catEl && catEl.value) return catEl.value;
  return activeVzpCategory;
}

function selectSensorInCalculator(vzpCode) {
  const sensorSelect = document.getElementById("calc-sensor");
  const calcPanel = document.getElementById("cgm-kalkulacka");
  if (sensorSelect) {
    sensorSelect.value = vzpCode;
    sensorSelect.dispatchEvent(new Event("change"));
  }
  if (devicesPane && window.matchMedia("(max-width: 959px)").matches) {
    devicesPane.setPane("calculator", { announce: true, scrollTop: true });
  } else if (calcPanel) {
    const rect = calcPanel.getBoundingClientRect();
    const alreadyInView = rect.top >= 48 && rect.top < window.innerHeight * 0.55;
    if (!alreadyInView) {
      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      calcPanel.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "start" });
    }
  }
  if (calcPanel) {
    calcPanel.classList.add("is-highlighted");
    setTimeout(() => calcPanel.classList.remove("is-highlighted"), 1200);
  }
}

function syncVzpCompareUrl() {
  replacePageUrl((params) =>
    writeDeviceUrlState(params, {
      focusedCode: vzpFocusedCode,
      compareCodes: vzpCompareCodes,
      locale: LOCALE,
    })
  );
}

function copyVzpShareUrl(urlText, btnEl, statusMsg) {
  if (!urlText) return;
  const orig = btnEl ? btnEl.textContent : "";
  const done = () => {
    if (btnEl) {
      btnEl.textContent = IS_EN ? "Copied" : "Zkopírováno";
      setTimeout(() => {
        btnEl.textContent = orig;
      }, 1600);
    }
    announceStatus(statusMsg);
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(urlText).then(done, () => {
      window.prompt(IS_EN ? "Copy device link:" : "Zkopírujte odkaz na pomůcku:", urlText);
    });
  } else {
    window.prompt(IS_EN ? "Copy device link:" : "Zkopírujte odkaz na pomůcku:", urlText);
  }
}

function copySingleVzpDeviceLink(code, btnEl) {
  if (!isValidVzpCode(code)) return;
  const urlText = buildDeviceShareUrl(window.location.href, { code, locale: LOCALE });
  copyVzpShareUrl(
    urlText,
    btnEl,
    IS_EN
      ? "Direct link to VZP code " + code + " copied."
      : "Přímý odkaz na kód VZP " + code + " zkopírován do schránky."
  );
}

function renderVzpCompare() {
  const tray = document.getElementById("vzp-compare-tray");
  if (!tray || !vzpLoaded) return;
  const byCode = new Map(allVzpRows.map((r) => [r.vzp_code, r]));
  const selectedDevices = vzpCompareCodes.map((c) => byCode.get(c)).filter(Boolean);
  renderDeviceCompareTray({
    container: tray,
    devices: selectedDevices,
    changelogRows: allVzpChangelogRows,
    locale: LOCALE,
    onRemove: (code) => handleToggleVzpCompare(code),
    onClear: () => {
      vzpCompareCodes = [];
      vzpFocusedCode = "";
      syncVzpCompareUrl();
      renderVzpCompare();
      renderVzpRows();
      announceStatus(IS_EN ? "Comparison cleared." : "Srovnání pomůcek vymazáno.");
    },
    onCopyCompareLink: (btnEl) => {
      const urlText = buildDeviceShareUrl(window.location.href, {
        compareCodes: vzpCompareCodes,
        locale: LOCALE,
      });
      copyVzpShareUrl(
        urlText,
        btnEl,
        IS_EN
          ? "Comparison link copied to clipboard."
          : "Odkaz na srovnání pomůcek zkopírován do schránky."
      );
    },
    onSelectForCalc: selectSensorInCalculator,
  });
}

function handleToggleVzpCompare(code) {
  const res = toggleCompareCode(vzpCompareCodes, code, MAX_COMPARE_DEVICES);
  if (res.limitReached) {
    announceStatus(
      IS_EN
        ? "Maximum of 3 devices can be compared at once."
        : "Lze porovnat nejvýše 3 pomůcky najednou."
    );
    return;
  }
  if (!res.changed) return;
  vzpCompareCodes = res.codes;
  if (res.action === "removed" && vzpFocusedCode === code) {
    vzpFocusedCode = "";
  }
  syncVzpCompareUrl();
  renderVzpCompare();
  renderVzpRows();
  announceStatus(
    res.action === "added"
      ? IS_EN
        ? "Added VZP code " + code + " to comparison (" + vzpCompareCodes.length + "/3)."
        : "Kód VZP " + code + " přidán do srovnání (" + vzpCompareCodes.length + "/3)."
      : IS_EN
        ? "Removed VZP code " + code + " from comparison."
        : "Kód VZP " + code + " odebrán ze srovnání."
  );
}

function renderVzpRows() {
  const tbody = document.getElementById("vzp-cgm-body");
  if (!tbody) return;
  if (!vzpLoaded) return;

  const searchEl = document.getElementById("vzp-search");
  const zeroOnlyEl = document.getElementById("vzp-zero-only");
  const countEl = document.getElementById("vzp-count");
  const cat = getActiveVzpCategory();
  const query = searchEl && searchEl.value ? searchEl.value : "";
  const zeroOnly = Boolean(zeroOnlyEl && zeroOnlyEl.checked);

  const { inCategoryCount, rows: filtered } = filterAndSortVzpRows(allVzpRows, {
    category: cat,
    query,
    zeroOnly,
    sort: vzpSort,
    locale: LOCALE,
  });
  lastFilteredVzpRows = filtered;

  updateSortAria("#senzory-vzp table", vzpSort);

  const resetBtn = document.getElementById("vzp-reset-filters");
  if (resetBtn) resetBtn.hidden = !query.trim() && !zeroOnly;
  const noun = VZP_CATEGORY_NOUNS[cat] || (IS_EN ? "items" : "položek");
  if (countEl) {
    countEl.textContent = IS_EN
      ? `Showing ${filtered.length} of ${inCategoryCount} ${noun}`
      : `Zobrazeno ${filtered.length} z ${inCategoryCount} ${noun}`;
  }
  renderVzpMobileCards({
    rows: filtered,
    container: document.getElementById("vzp-cards"),
    isEn: IS_EN,
    locale: LOCALE,
    formatVzpTableDisplay,
    fmtCzk,
    formatVzpLimitOrTerm,
    onSelectForCalc: selectSensorInCalculator,
    compareCodes: vzpCompareCodes,
    focusedCode: vzpFocusedCode,
    maxCompare: MAX_COMPARE_DEVICES,
    onToggleCompare: handleToggleVzpCompare,
    onCopyDeviceLink: copySingleVzpDeviceLink,
    announceStatus,
  });
  if (filtered.length === 0) {
    setStatusRow(
      tbody,
      7,
      IS_EN ? "No items match the current filter." : "Žádná položka neodpovídá zadanému filtru."
    );
    return;
  }

  tbody.replaceChildren();
  for (const s of filtered) {
    const tr = document.createElement("tr");
    if (s.vzp_code) tr.setAttribute("data-vzp-code", s.vzp_code);
    if (vzpFocusedCode && s.vzp_code === vzpFocusedCode) tr.className = "is-focused-device";

    // 1. Name + supplement first so readers scan product names immediately (especially on mobile)
    const tdName = document.createElement("td");
    const displayItem = formatVzpTableDisplay(s, LOCALE);
    const titleSpan = document.createElement("span");
    titleSpan.className = "cell-primary";
    titleSpan.textContent = displayItem.name;
    tdName.appendChild(titleSpan);
    if (displayItem.supplement) {
      const subSpan = document.createElement("span");
      subSpan.className = "cell-sub";
      subSpan.textContent = displayItem.supplement;
      tdName.appendChild(subSpan);
    }
    const notice = deviceNoticeNode(s.vzp_code, LOCALE);
    if (notice) tdName.appendChild(notice);
    const rowActions = document.createElement("div");
    rowActions.className = "vzp-row-actions";
    if (s.category === "cgm_sensor") {
      const calcBtn = document.createElement("button");
      calcBtn.type = "button";
      calcBtn.className = "row-calc-btn";
      calcBtn.textContent = IS_EN ? "Calculate annual cap →" : "Spočítat roční limit →";
      calcBtn.addEventListener("click", () => selectSensorInCalculator(s.vzp_code));
      rowActions.appendChild(calcBtn);
    }
    if (isValidVzpCode(s.vzp_code)) {
      const isCompared = vzpCompareCodes.includes(s.vzp_code);
      const atLimit = !isCompared && vzpCompareCodes.length >= MAX_COMPARE_DEVICES;
      const cmpBtn = document.createElement("button");
      cmpBtn.type = "button";
      cmpBtn.className = isCompared ? "row-action-btn is-active" : "row-action-btn";
      cmpBtn.setAttribute("data-compare-code", s.vzp_code);
      cmpBtn.setAttribute("aria-pressed", isCompared ? "true" : "false");
      cmpBtn.disabled = atLimit;
      if (atLimit) {
        cmpBtn.title = IS_EN
          ? "Up to 3 devices can be compared at once"
          : "Lze porovnat nejvýše 3 pomůcky najednou";
      }
      cmpBtn.textContent = isCompared
        ? IS_EN
          ? "Comparing"
          : "Ve srovnání"
        : IS_EN
          ? "+ Compare"
          : "+ Porovnat";
      cmpBtn.addEventListener("click", () => handleToggleVzpCompare(s.vzp_code));

      const linkBtn = document.createElement("button");
      linkBtn.type = "button";
      linkBtn.className = "row-action-btn";
      linkBtn.setAttribute("data-link-code", s.vzp_code);
      linkBtn.textContent = IS_EN ? "Link" : "Odkaz";
      linkBtn.addEventListener("click", () => copySingleVzpDeviceLink(s.vzp_code, linkBtn));

      rowActions.append(cmpBtn, linkBtn);
    }
    if (rowActions.childNodes.length > 0) tdName.appendChild(rowActions);
    tr.appendChild(tdName);

    // 2. VZP code
    const tdCode = document.createElement("td");
    const codeEl = document.createElement("code");
    codeEl.textContent = s.vzp_code;
    tdCode.appendChild(codeEl);
    tr.appendChild(tdCode);

    // 3. Manufacturer / distributor
    const tdMfr = document.createElement("td");
    const mfrPrimary = document.createElement("span");
    mfrPrimary.className = "cell-primary";
    mfrPrimary.textContent = s.manufacturer_name || s.distributor || s.manufacturer || "-";
    tdMfr.appendChild(mfrPrimary);
    if (s.distributor && s.manufacturer_name && s.distributor !== s.manufacturer_name) {
      const distSub = document.createElement("span");
      distSub.className = "cell-sub";
      distSub.textContent = s.distributor;
      tdMfr.appendChild(distSub);
    }
    tr.appendChild(tdMfr);

    // 4. UHS + pack size
    const tdUhs = document.createElement("td");
    const uhsEl = document.createElement("code");
    uhsEl.textContent = s.reimbursement_group || "-";
    tdUhs.appendChild(uhsEl);
    if (s.pack_size && s.pack_size > 1) {
      const packSub = document.createElement("span");
      packSub.className = "cell-sub";
      const unitLabel = IS_EN ? "pcs" : s.unit || "ks";
      packSub.textContent = IS_EN
        ? `pack of ${s.pack_size} ${unitLabel}`
        : `balení ${s.pack_size} ${unitLabel}`;
      tdUhs.appendChild(packSub);
    }
    tr.appendChild(tdUhs);

    // 5. Reimbursement (pack + per-unit when MJD > 1)
    const tdReimb = document.createElement("td");
    tdReimb.className = "num";
    const reimbMain = document.createElement("span");
    reimbMain.className = "cell-primary";
    reimbMain.textContent = fmtCzk(s.reimbursement_czk, LOCALE);
    tdReimb.appendChild(reimbMain);
    if (s.pack_size && s.pack_size > 1 && s.unit_reimbursement_czk !== null) {
      const reimbUnit = document.createElement("span");
      reimbUnit.className = "cell-sub";
      const unitLabel = IS_EN ? "pc" : s.unit || "ks";
      reimbUnit.textContent = `${fmtCzk(s.unit_reimbursement_czk, LOCALE)} / ${unitLabel}`;
      tdReimb.appendChild(reimbUnit);
    }
    tr.appendChild(tdReimb);

    // 6. Max statutory copay (pack + per-unit when MJD > 1)
    const tdCopay = document.createElement("td");
    tdCopay.className = "num";
    const copayMain = document.createElement("span");
    copayMain.className = "cell-primary";
    copayMain.textContent = fmtCzk(s.max_copay_czk, LOCALE);
    tdCopay.appendChild(copayMain);
    if (s.pack_size && s.pack_size > 1 && s.unit_max_copay_czk !== null && s.max_copay_czk > 0) {
      const copayUnit = document.createElement("span");
      copayUnit.className = "cell-sub";
      const unitLabel = IS_EN ? "pc" : s.unit || "ks";
      copayUnit.textContent = `${fmtCzk(s.unit_max_copay_czk, LOCALE)} / ${unitLabel}`;
      tdCopay.appendChild(copayUnit);
    }
    tr.appendChild(tdCopay);

    // 7. Annual UHS limit or pump warranty / RL note
    const tdLimit = document.createElement("td");
    tdLimit.className = "num";
    tdLimit.textContent = formatVzpLimitOrTerm(s, LOCALE);
    tr.appendChild(tdLimit);

    tbody.appendChild(tr);
  }
}

let lastFilteredVzpRows = [];

function triggerCsvDownload(filename, columns, rows) {
  const csv = serializeSafeCsv(columns, rows);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const vzpCategorySelect = document.getElementById("vzp-category");
const vzpTabButtons = [...document.querySelectorAll(".vzp-tab[data-vzp-category]")];
const searchInput = document.getElementById("vzp-search");
const zeroCheckbox = document.getElementById("vzp-zero-only");
const vzpExportBtn = document.getElementById("vzp-export-csv");

function selectVzpCategory(cat, opts = {}) {
  activeVzpCategory = cat;
  const vzpPanel = document.getElementById("vzp-catalog-panel");
  for (const tab of vzpTabButtons) {
    const selected = tab.getAttribute("data-vzp-category") === cat;
    tab.setAttribute("aria-selected", selected ? "true" : "false");
    tab.setAttribute("tabindex", selected ? "0" : "-1");
    if (selected && vzpPanel && tab.id) {
      vzpPanel.setAttribute("aria-labelledby", tab.id);
    }
  }
  if (vzpCategorySelect) vzpCategorySelect.value = cat;
  renderVzpRows();
  if (opts.syncUrl) {
    replacePageUrl((params) =>
      encodeDeviceFilterUrlParams(params, { category: cat, locale: LOCALE })
    );
  }
  if (opts.reveal) revealTablist(document.querySelector(".category-tabs"));
  if (opts.announce) {
    const noun = VZP_CATEGORY_NOUNS[cat] || cat;
    announceStatus(IS_EN ? `Showing VZP category: ${noun}.` : `Zobrazena kategorie VZP: ${noun}.`);
  }
}

if (vzpTabButtons.length > 0) {
  vzpTabButtons.forEach((tab, idx) => {
    tab.addEventListener("click", () => {
      selectVzpCategory(tab.getAttribute("data-vzp-category") || "cgm_sensor", {
        announce: true,
        reveal: true,
        syncUrl: true,
      });
    });
    tab.addEventListener("keydown", (e) => {
      let nextIdx = null;
      if (e.key === "ArrowRight") nextIdx = (idx + 1) % vzpTabButtons.length;
      else if (e.key === "ArrowLeft")
        nextIdx = (idx - 1 + vzpTabButtons.length) % vzpTabButtons.length;
      else if (e.key === "Home") nextIdx = 0;
      else if (e.key === "End") nextIdx = vzpTabButtons.length - 1;
      if (nextIdx === null) return;
      e.preventDefault();
      const nextTab = vzpTabButtons[nextIdx];
      selectVzpCategory(nextTab.getAttribute("data-vzp-category") || "cgm_sensor", {
        announce: true,
        reveal: true,
        syncUrl: true,
      });
      nextTab.focus({ preventScroll: true });
    });
  });
}
if (vzpCategorySelect) {
  vzpCategorySelect.addEventListener("change", () =>
    selectVzpCategory(vzpCategorySelect.value, { syncUrl: true })
  );
}
if (searchInput) searchInput.addEventListener("input", renderVzpRows);
if (zeroCheckbox) zeroCheckbox.addEventListener("change", renderVzpRows);
const vzpResetBtn = document.getElementById("vzp-reset-filters");
if (vzpResetBtn) {
  vzpResetBtn.addEventListener("click", () => {
    if (searchInput) searchInput.value = "";
    if (zeroCheckbox) zeroCheckbox.checked = false;
    renderVzpRows();
    if (searchInput) searchInput.focus();
  });
}
if (vzpExportBtn) {
  vzpExportBtn.addEventListener("click", () => {
    if (!lastFilteredVzpRows.length) return;
    const cat = getActiveVzpCategory() || "vzp";
    triggerCsvDownload(
      `t1d-vzp-${cat}.csv`,
      [
        { key: "vzp_code", label: "vzp_code" },
        { key: "name", label: "name" },
        { key: "supplement", label: "supplement" },
        { key: "manufacturer_name", label: "manufacturer_name" },
        { key: "reimbursement_group", label: "reimbursement_group" },
        { key: "pack_size", label: "pack_size" },
        { key: "reimbursement_czk", label: "reimbursement_czk" },
        { key: "max_copay_czk", label: "max_copay_czk" },
        { key: "annual_uhs_limit_czk", label: "annual_uhs_limit_czk" },
      ],
      lastFilteredVzpRows
    );
    announceStatus(
      IS_EN
        ? `Exported ${lastFilteredVzpRows.length} VZP rows to CSV.`
        : `Exportováno ${lastFilteredVzpRows.length} položek VZP do CSV.`
    );
  });
}

for (const btn of document.querySelectorAll("#senzory-vzp th button[data-sort]")) {
  btn.addEventListener("click", () => {
    const key = btn.getAttribute("data-sort") || "name";
    vzpSort =
      vzpSort.key === key
        ? { key, dir: vzpSort.dir === "asc" ? "desc" : "asc" }
        : { key, dir: key.endsWith("_czk") ? "desc" : "asc" };
    renderVzpRows();
  });
}

// 3b. Interactive 2026 shared UHS annual CGM limit calculator
function populateCgmCalculator() {
  const sensorSelect = document.getElementById("calc-sensor");
  const txSelect = document.getElementById("calc-transmitter");
  const wearInput = document.getElementById("calc-wear-days");
  if (!sensorSelect || !txSelect) return;

  const sensors = allVzpRows
    .filter((r) => r.category === "cgm_sensor" && (r.reimbursement_czk ?? 0) > 0)
    .map((r) => ({ row: r, fmt: formatCgmDeviceOption(r, LOCALE) }))
    .sort((a, b) => a.fmt.title.localeCompare(b.fmt.title, "cs"));
  const transmitters = allVzpRows
    .filter((r) => r.category === "cgm_transmitter_receiver" && (r.reimbursement_czk ?? 0) > 0)
    .map((r) => ({ row: r, fmt: formatCgmDeviceOption(r, LOCALE) }))
    .sort((a, b) => a.fmt.title.localeCompare(b.fmt.title, "cs"));

  // No brand is preselected: the list opens on a prompt so the page never favours one maker.
  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = IS_EN ? "Choose a sensor…" : "Vyberte senzor…";
  placeholder.hidden = true;
  placeholder.disabled = true;
  placeholder.defaultSelected = true;
  sensorSelect.replaceChildren(placeholder);
  const groupOrder = ["05.02.05.01", "05.02.04.02"];
  const groupedSensors = new Map();
  for (const item of sensors) {
    const key = item.fmt.groupKey;
    if (!groupedSensors.has(key))
      groupedSensors.set(key, { label: item.fmt.groupLabel, items: [] });
    groupedSensors.get(key).items.push(item);
  }
  const orderedGroupKeys = [
    ...groupOrder.filter((k) => groupedSensors.has(k)),
    ...[...groupedSensors.keys()].filter((k) => !groupOrder.includes(k)),
  ];
  for (const key of orderedGroupKeys) {
    const grp = groupedSensors.get(key);
    const optgroup = document.createElement("optgroup");
    optgroup.label = grp.label;
    for (const { row: s, fmt } of grp.items) {
      const opt = document.createElement("option");
      opt.value = s.vzp_code;
      opt.textContent = fmt.title;
      opt.setAttribute("data-meta", fmt.meta);
      // The list filter also finds the maker and VZP's own name, which the option does not show.
      opt.setAttribute("data-search", `${s.manufacturer_name ?? ""} ${s.name ?? ""}`);
      optgroup.appendChild(opt);
    }
    sensorSelect.appendChild(optgroup);
  }
  // Honor ?senzor= / ?sensor= & ?indikace= / ?indication= deep-links; otherwise the placeholder stays selected.
  const validSensorCodes = new Set(sensors.map(({ row: s }) => s.vzp_code));
  const urlCalc = decodeDeviceFilterUrlParams(window.location.search, {
    validSensors: validSensorCodes,
  });
  if (urlCalc.sensor) {
    sensorSelect.value = urlCalc.sensor;
    if (devicesPane && window.matchMedia("(max-width: 959px)").matches) {
      devicesPane.setPane("calculator", { announce: false, scrollTop: false });
    }
  } else {
    sensorSelect.value = "";
  }

  const txCountEl = document.getElementById("calc-tx-count");
  const rawTransmitters = transmitters.map((t) => t.row);
  const syncCompatibleTransmitters = () => {
    const chosen = sensors.find(({ row: s }) => s.vzp_code === sensorSelect.value)?.row;
    const compat = getCompatibleTransmittersForSensor(chosen, rawTransmitters);
    const compatible = compat.items.map((row) => ({
      row,
      fmt: formatCgmDeviceOption(row, LOCALE),
    }));

    txSelect.replaceChildren();
    if (!chosen || compatible.length === 0) {
      const naOpt = document.createElement("option");
      naOpt.value = "";
      if (!chosen) naOpt.textContent = IS_EN ? "Choose a sensor first" : "Nejdřív vyberte senzor";
      else
        naOpt.textContent = IS_EN
          ? "No separate VZP transmitter (built-in / unlisted)"
          : "Žádný samostatný vysílač v PZT (integrovaný / bez kódu VZP)";
      txSelect.appendChild(naOpt);
      txSelect.value = "";
      txSelect.disabled = true;
      if (txCountEl) {
        txCountEl.value = "0";
        txCountEl.disabled = true;
      }
      syncCustomSelect(txSelect);
      if (txCountEl) syncCustomSelect(txCountEl);
      return;
    }

    txSelect.disabled = false;
    const noneOpt = document.createElement("option");
    noneOpt.value = "";
    noneOpt.textContent = compat.required
      ? IS_EN
        ? "Already owned (do not deduct from cap)"
        : "Již mám (neodečítat z letošního limitu)"
      : IS_EN
        ? "None (phone only / no receiver)"
        : "Žádný (stačí mobilní telefon)";
    txSelect.appendChild(noneOpt);
    for (const { row: t, fmt } of compatible) {
      const opt = document.createElement("option");
      opt.value = t.vzp_code;
      opt.textContent = fmt.title;
      opt.setAttribute("data-meta", fmt.meta);
      txSelect.appendChild(opt);
    }
    txSelect.value = compat.defaultCode;
    if (txCountEl) {
      txCountEl.value = String(compat.defaultCount);
      txCountEl.disabled = !txSelect.value;
    }
    syncCustomSelect(txSelect);
    if (txCountEl) syncCustomSelect(txCountEl);
  };

  const syncDefaultWear = () => {
    const chosen = sensors.find(({ row: s }) => s.vzp_code === sensorSelect.value)?.row;
    if (chosen && wearInput) {
      wearInput.value = String(inferSensorWearDays(chosen));
    }
  };
  const tierEl = document.getElementById("calc-tier");
  let activeIndicationGroup = "";
  const syncIndicationOptions = (preferredIndication = "") => {
    if (!tierEl) return;
    const chosen = sensors.find(({ row: s }) => s.vzp_code === sensorSelect.value)?.row;
    const uhs = String(chosen?.reimbursement_group || "");
    const options = getCgmIndicationOptions(uhs, LOCALE);
    if (!options.length) {
      activeIndicationGroup = "";
      return;
    }
    const prevValue = preferredIndication || tierEl.value || "standard";
    const mapped = resolveCgmSignalCode({
      uhsGroup: uhs,
      indication: prevValue,
      vzpRows: allVzpRows,
      locale: LOCALE,
    });
    const nextValue = mapped ? mapped.indication : options[0].value;
    if (activeIndicationGroup === uhs) {
      if (preferredIndication && tierEl.value !== nextValue) {
        tierEl.value = nextValue;
        syncCustomSelect(tierEl);
      }
      return;
    }
    tierEl.replaceChildren();
    for (const item of options) {
      const opt = document.createElement("option");
      opt.value = item.value;
      opt.textContent = item.label;
      tierEl.appendChild(opt);
    }
    tierEl.value = nextValue;
    activeIndicationGroup = uhs;
    syncCustomSelect(tierEl);
  };
  // Wear and transmitter as the fields show them; the address keeps only what differs from the
  // sensor's defaults, the copied link carries all of it.
  const readInputs = () => ({
    wearDays: wearInput ? parseWearDays(wearInput.value) : null,
    transmitter: txSelect.value,
    transmitterCount: txSelect.disabled || !txCountEl ? null : Number(txCountEl.value),
  });
  const changedInputs = () => {
    const chosen = sensors.find(({ row: s }) => s.vzp_code === sensorSelect.value)?.row;
    const compat = getCompatibleTransmittersForSensor(chosen, rawTransmitters);
    const now = readInputs();
    const sameTransmitter =
      now.transmitter === compat.defaultCode && now.transmitterCount === compat.defaultCount;
    return {
      wearDays: chosen && now.wearDays === inferSensorWearDays(chosen) ? null : now.wearDays,
      transmitter: sameTransmitter ? "" : now.transmitter,
      transmitterCount: sameTransmitter ? null : now.transmitterCount,
    };
  };
  const syncCalculatorUrl = () => {
    const code = sensorSelect.value;
    const ind = tierEl ? tierEl.value : "standard";
    replacePageUrl((params) => {
      encodeCalculatorInputParams(params, { ...changedInputs(), locale: LOCALE });
      encodeDeviceFilterUrlParams(params, {
        sensor: code,
        indication: ind,
        locale: LOCALE,
        validSensors: validSensorCodes,
      });
    });
  };
  // A link may name the wear and the transmitter; what does not fit the sensor stays at default.
  const applyLinkedInputs = ({ wearDays, transmitter, transmitterCount }) => {
    if (!sensorSelect.value) return;
    if (wearInput && wearDays !== null) wearInput.value = String(wearDays);
    if (txSelect.disabled || !txCountEl || transmitterCount === null) return;
    const codes = [...txSelect.options].map((o) => o.value).filter(Boolean);
    if (transmitterCount === 0) txSelect.value = codes.includes(transmitter) ? transmitter : "";
    else if (codes.includes(transmitter)) txSelect.value = transmitter;
    else return;
    txCountEl.value = String(transmitterCount);
    txCountEl.disabled = !txSelect.value;
    syncCustomSelect(txSelect);
    syncCustomSelect(txCountEl);
  };
  syncCustomSelect(sensorSelect);
  syncCompatibleTransmitters();
  syncDefaultWear();
  applyLinkedInputs(decodeCalculatorInputParams(window.location.search));
  syncIndicationOptions(urlCalc.indication);
  sensorSelect.addEventListener("change", () => {
    syncCustomSelect(sensorSelect);
    syncCompatibleTransmitters();
    syncDefaultWear();
    syncIndicationOptions();
    syncCalculatorUrl();
    renderCgmCalculator();
  });
  txSelect.addEventListener("change", () => {
    if (txCountEl) {
      if (!txSelect.value) txCountEl.value = "0";
      else if (txCountEl.value === "0") txCountEl.value = "1";
      syncCustomSelect(txCountEl);
    }
    syncCustomSelect(txSelect);
    syncCalculatorUrl();
    renderCgmCalculator();
  });
  if (wearInput)
    wearInput.addEventListener("input", () => {
      syncCalculatorUrl();
      renderCgmCalculator();
    });
  if (txCountEl)
    txCountEl.addEventListener("change", () => {
      syncCustomSelect(txCountEl);
      syncCalculatorUrl();
      renderCgmCalculator();
    });
  if (tierEl)
    tierEl.addEventListener("change", () => {
      syncCustomSelect(tierEl);
      syncCalculatorUrl();
      renderCgmCalculator();
    });

  const signalCopyBtn = document.getElementById("calc-signal-copy");
  if (signalCopyBtn) {
    signalCopyBtn.addEventListener("click", () => {
      const code = signalCopyBtn.getAttribute("data-signal-code") || "";
      if (!isValidVzpCode(code)) return;
      copyTextWithFallback(code, {
        btnEl: signalCopyBtn,
        baseLabel: IS_EN ? "Copy code" : "Zkopírovat kód",
        statusMsg: IS_EN
          ? `Signal code ${code} copied to clipboard.`
          : `Signální kód ${code} zkopírován do schránky.`,
        promptLabel: IS_EN ? "Copy signal code:" : "Zkopírujte signální kód:",
        timerRef: signalCopyTimerRef,
      });
    });
  }

  const calcCopyLinkBtn = document.getElementById("calc-copy-link");
  if (calcCopyLinkBtn) {
    calcCopyLinkBtn.addEventListener("click", () => {
      const code = sensorSelect.value;
      if (!isValidVzpCode(code)) return;
      const ind = tierEl ? tierEl.value : "standard";
      const urlText = buildCalculatorShareUrl(window.location.href, {
        ...readInputs(),
        sensor: code,
        indication: ind,
        category: getActiveVzpCategory(),
        locale: LOCALE,
        validSensors: validSensorCodes,
      });
      copyTextWithFallback(urlText, {
        btnEl: calcCopyLinkBtn,
        baseLabel: IS_EN ? "Copy link" : "Zkopírovat odkaz",
        statusMsg: IS_EN
          ? `Shareable calculator link for VZP code ${code} copied.`
          : `Odkaz na výpočet pro kód VZP ${code} zkopírován do schránky.`,
        promptLabel: IS_EN ? "Copy calculator link:" : "Zkopírujte odkaz na výpočet:",
        timerRef: calcLinkCopyTimerRef,
      });
    });
  }

  renderCgmCalculator();
}

const signalCopyTimerRef = { id: null };
const calcLinkCopyTimerRef = { id: null };
const districtCopyLinkTimerRef = { id: null };

function copyTextWithFallback(value, { btnEl, baseLabel, statusMsg, promptLabel, timerRef }) {
  const onCopied = () => {
    if (timerRef.id) clearTimeout(timerRef.id);
    if (btnEl) btnEl.textContent = IS_EN ? "Copied" : "Zkopírováno";
    announceStatus(statusMsg);
    timerRef.id = setTimeout(() => {
      if (btnEl) btnEl.textContent = baseLabel;
      timerRef.id = null;
    }, 1600);
  };
  const tryLegacyCopy = () => {
    let ok = false;
    try {
      const ta = document.createElement("textarea");
      ta.value = value;
      ta.setAttribute("readonly", "");
      ta.className = "sr-only";
      document.body.appendChild(ta);
      ta.select();
      ok = typeof document.execCommand === "function" && document.execCommand("copy");
      ta.remove();
    } catch {
      ok = false;
    }
    if (ok) onCopied();
    else window.prompt(promptLabel, value);
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(value).then(onCopied, tryLegacyCopy);
  } else {
    tryLegacyCopy();
  }
}

// Without a sensor, or with a wear the year cannot be counted from, the panel shows dashes and one
// hint, never a stale result.
function renderCgmCalculatorEmpty(tierWrap, error = "") {
  for (const id of ["calc-out-limit", "calc-out-days", "calc-out-used", "calc-out-cost"]) {
    const el = document.getElementById(id);
    if (el) el.textContent = "–";
  }
  for (const id of ["calc-out-uhs", "calc-out-packs", "calc-out-unused", "calc-out-cost-detail"]) {
    const el = document.getElementById(id);
    if (el) el.textContent = "";
  }
  if (tierWrap) tierWrap.hidden = true;
  const signalEl = document.getElementById("calc-signal");
  if (signalEl) signalEl.hidden = true;
  const shareRow = document.getElementById("calc-share-row");
  if (shareRow) shareRow.hidden = true;
  const verdictEl = document.getElementById("calc-verdict");
  if (verdictEl) {
    verdictEl.classList.toggle("is-warn", error !== "");
    verdictEl.classList.toggle("is-empty", error === "");
    verdictEl.textContent =
      error ||
      (IS_EN
        ? "Choose a sensor to see how many days of the year the limit covers."
        : "Vyberte senzor a uvidíte, kolik dní z roku pokryje limit.");
  }
}

// Under the result: what regulators say about the sensor, then why the amount is what it is.
function renderCalculatorNotes(sensor, notes) {
  const box = document.getElementById("calc-notes");
  if (!box) return;
  const nodes = notes.filter(Boolean).map((text) => {
    const p = document.createElement("p");
    p.className = "calc-result-note";
    p.textContent = text;
    return p;
  });
  const notice = deviceNoticeNode(sensor?.vzp_code, LOCALE, { open: true });
  box.replaceChildren(...(notice ? [notice, ...nodes] : nodes));
}

function renderCgmCalculator() {
  const sensorSelect = document.getElementById("calc-sensor");
  const txSelect = document.getElementById("calc-transmitter");
  const txCountEl = document.getElementById("calc-tx-count");
  const tierEl = document.getElementById("calc-tier");
  const tierWrap = document.getElementById("calc-tier-wrap");
  const wearInput = document.getElementById("calc-wear-days");
  if (!sensorSelect) return;

  const sensor = allVzpRows.find((r) => r.vzp_code === sensorSelect.value);
  const wearDays = parseWearDays(wearInput ? wearInput.value : "");
  const wearError = sensor && wearDays === null ? wearDaysError(LOCALE) : "";
  if (wearInput) {
    wearInput.setAttribute("aria-invalid", wearError ? "true" : "false");
    if (wearError) wearInput.setAttribute("aria-describedby", "calc-verdict");
    else wearInput.removeAttribute("aria-describedby");
  }
  renderCalculatorNotes(sensor, []);
  if (!sensor || wearError) {
    renderCgmCalculatorEmpty(sensor ? null : tierWrap, wearError);
    return;
  }
  const transmitter =
    txSelect && txSelect.value
      ? allVzpRows.find((r) => r.vzp_code === txSelect.value) || null
      : null;
  if (txCountEl) {
    txCountEl.disabled = !transmitter;
    syncCustomSelect(txCountEl);
  }
  const txCount = transmitter ? Number(txCountEl ? txCountEl.value : 1) : 0;
  const rawIndication = tierEl ? tierEl.value : "standard";
  const signal = resolveCgmSignalCode({
    uhsGroup: sensor.reimbursement_group,
    indication: rawIndication,
    vzpRows: allVzpRows,
    locale: LOCALE,
  });
  const tier = signal ? signal.budgetTier : "standard";
  if (tierWrap) {
    tierWrap.hidden = !signal;
  }

  const res = calculateAnnualCgmBudget({
    sensor,
    transmitter,
    transmitterCountPerYear: txCount,
    indicationTier: tier,
    wearDays,
  });
  const compat = getCompatibleTransmittersForSensor(
    sensor,
    allVzpRows.filter((r) => r.category === "cgm_transmitter_receiver")
  );
  renderCalculatorNotes(sensor, [
    partialPackNote(res, LOCALE),
    transmitterLifeNote(compat, txCount, LOCALE),
  ]);

  const setText = (id, text) => {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  };
  const monthlyAvg =
    res.totalAnnualPatientCostCzk > 0 ? Math.round(res.totalAnnualPatientCostCzk / 12) : 0;
  const verdictEl = document.getElementById("calc-verdict");
  if (verdictEl) {
    verdictEl.classList.remove("is-empty");
    verdictEl.classList.toggle("is-warn", !res.coversFullYear || res.totalAnnualPatientCostCzk > 0);
    if (res.coversFullYear && res.totalAnnualPatientCostCzk === 0) {
      verdictEl.textContent = IS_EN
        ? "Covers the full 365-day year · estimated patient out-of-pocket cost: 0 CZK"
        : "Pokryje celý rok (365 dní) · horní odhad doplatku: 0 Kč";
    } else if (res.coversFullYear) {
      verdictEl.textContent = IS_EN
        ? `Covers the full year · estimated max copay: ${fmtCzk(res.totalAnnualPatientCostCzk, LOCALE)}/yr (approx. ${fmtCzk(monthlyAvg, LOCALE)}/mo)`
        : `Pokryje celý rok · odhad max. doplatku: ${fmtCzk(res.totalAnnualPatientCostCzk, LOCALE)}/rok (zhruba ${fmtCzk(monthlyAvg, LOCALE)} / měsíc)`;
    } else {
      const uncoveredLabel = formatDaysCount(res.uncoveredDays, LOCALE);
      verdictEl.textContent = IS_EN
        ? `Covers ${res.coveredDays} of 365 days · ${uncoveredLabel} uncovered (~${fmtCzk(monthlyAvg, LOCALE)}/mo, ${fmtCzk(res.totalAnnualPatientCostCzk, LOCALE)}/yr)`
        : `Pokryje ${res.coveredDays} z 365 dní · chybí ${uncoveredLabel} (zhruba ${fmtCzk(monthlyAvg, LOCALE)} / měsíc, tj. ${fmtCzk(res.totalAnnualPatientCostCzk, LOCALE)}/rok)`;
    }
  }
  setText("calc-out-limit", fmtCzk(res.annualLimitCzk, LOCALE));
  setText("calc-out-uhs", IS_EN ? `UHS group ${res.uhsGroup}` : `Skupina ÚHS ${res.uhsGroup}`);
  setText(
    "calc-out-days",
    res.coversFullYear
      ? IS_EN
        ? "365 days (full year)"
        : "365 dní (celý rok)"
      : IS_EN
        ? `${res.coveredDays} of 365 days`
        : `${res.coveredDays} z 365 dní`
  );
  setText(
    "calc-out-packs",
    IS_EN
      ? `${res.reimbursedPacks} of ${res.neededPacksFor365} packs/yr (${res.daysPerPack} days/pack)`
      : `${res.reimbursedPacks} z ${res.neededPacksFor365} balení/rok (${res.daysPerPack} dní/balení)`
  );
  setText("calc-out-used", fmtCzk(res.reimbursedUsedCzk, LOCALE));
  setText(
    "calc-out-unused",
    res.transmitterReimbTotal > 0
      ? IS_EN
        ? `incl. ${fmtCzk(res.transmitterReimbTotal, LOCALE)} for transmitter/receiver · ${fmtCzk(res.unusedLimitCzk, LOCALE)} unused`
        : `vč. ${fmtCzk(res.transmitterReimbTotal, LOCALE)} za vysílač/přijímač · zbývá ${fmtCzk(res.unusedLimitCzk, LOCALE)}`
      : IS_EN
        ? `${fmtCzk(res.unusedLimitCzk, LOCALE)} unused`
        : `zbývá nevyčerpáno ${fmtCzk(res.unusedLimitCzk, LOCALE)}`
  );
  setText("calc-out-cost", fmtCzk(res.totalAnnualPatientCostCzk, LOCALE));
  const monthlyNote =
    monthlyAvg > 0
      ? IS_EN
        ? ` · approx. ${fmtCzk(monthlyAvg, LOCALE)}/mo`
        : ` · zhruba ${fmtCzk(monthlyAvg, LOCALE)} / měsíc`
      : "";
  const uncoveredDaysText = formatDaysCount(res.uncoveredDays, LOCALE);
  setText(
    "calc-out-cost-detail",
    res.uncoveredPacks > 0
      ? IS_EN
        ? `${res.uncoveredPacks} ${res.uncoveredPacks === 1 ? "pack" : "packs"} above cap (${uncoveredDaysText} self-paid)${monthlyNote}`
        : `${res.uncoveredPacks} balení nad limit (${uncoveredDaysText} bez úhrady)${monthlyNote}`
      : IS_EN
        ? `all required packs fit within the annual statutory cap${monthlyNote}`
        : `všechna potřebná balení se vejdou do ročního limitu${monthlyNote}`
  );

  const shareRow = document.getElementById("calc-share-row");
  if (shareRow) shareRow.hidden = false;
  const calcCopyBtn = document.getElementById("calc-copy-link");
  if (calcCopyBtn) {
    if (calcLinkCopyTimerRef.id) {
      clearTimeout(calcLinkCopyTimerRef.id);
      calcLinkCopyTimerRef.id = null;
    }
    calcCopyBtn.textContent = IS_EN ? "Copy link" : "Zkopírovat odkaz";
  }

  const signalEl = document.getElementById("calc-signal");
  if (signalEl) {
    if (!signal) {
      signalEl.hidden = true;
    } else {
      signalEl.hidden = false;
      setText("calc-signal-code", signal.code);
      const nameEl = document.getElementById("calc-signal-name");
      if (nameEl) {
        nameEl.textContent = signal.shortLabel;
        if (IS_EN && signal.officialName) nameEl.title = signal.officialName;
        else nameEl.removeAttribute("title");
      }
      const regimeEl = document.getElementById("calc-signal-regime");
      if (regimeEl) {
        regimeEl.textContent = signal.approvalLabel;
        regimeEl.classList.toggle("is-warn", signal.approvalRegime !== "none");
      }
      const copyBtn = document.getElementById("calc-signal-copy");
      if (copyBtn) {
        if (signalCopyTimerRef.id) {
          clearTimeout(signalCopyTimerRef.id);
          signalCopyTimerRef.id = null;
        }
        copyBtn.setAttribute("data-signal-code", signal.code);
        copyBtn.textContent = IS_EN ? "Copy code" : "Zkopírovat kód";
        copyBtn.setAttribute(
          "aria-label",
          IS_EN ? `Copy signal code ${signal.code}` : `Zkopírovat signální kód ${signal.code}`
        );
      }
      const contEl = document.getElementById("calc-signal-cont");
      if (contEl) {
        contEl.replaceChildren();
        if (signal.isContinuation) {
          contEl.textContent = IS_EN
            ? "One-time code for continuing therapy or switching health insurers."
            : "Jednorázový kód pro stávající uživatele nebo při změně zdravotní pojišťovny.";
        } else {
          const contCode = document.createElement("code");
          contCode.textContent = signal.continuation.code;
          const contApproval = signal.continuation.approvalLabel;
          const contApprovalInline = contApproval
            ? contApproval.charAt(0).toLowerCase() + contApproval.slice(1)
            : "";
          contEl.append(
            document.createTextNode(
              IS_EN ? "Continuation / insurer switch: " : "Pokračování v léčbě / přechod: "
            ),
            contCode,
            document.createTextNode(contApprovalInline ? ` (${contApprovalInline})` : "")
          );
        }
      }
    }
  }
}

const coverageRoot = document.querySelector("[data-coverage-summary]");
if (
  document.getElementById("vzp-cgm-body") ||
  document.getElementById("calc-sensor") ||
  coverageRoot
) {
  fetch(`${ROOT_PREFIX}/data/processed/vzp-diabetes-devices.json`)
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    })
    .then((vzp) => {
      if (!Array.isArray(vzp.rows)) return;
      allVzpRows = vzp.rows;
      vzpLoaded = true;
      // The summary is extra: if it fails, the catalog and calculator below must still render.
      if (coverageRoot) {
        try {
          renderCoverageSummary(coverageRoot, vzp.rows, IS_EN ? "en" : "cs");
        } catch (err) {
          console.error(err);
        }
      }
      try {
        renderCgmCopayAnswer(
          document.querySelector("[data-cgm-copay-answer]"),
          vzp.rows,
          IS_EN ? "en" : "cs"
        );
      } catch (err) {
        console.error(err);
      }
      const validCodes = new Set(allVzpRows.map((r) => r.vzp_code).filter(Boolean));
      const searchParams = new URLSearchParams(window.location.search);
      const urlDev = parseDeviceUrlState(searchParams, validCodes);
      const urlFilters = decodeDeviceFilterUrlParams(searchParams, { validSensors: validCodes });
      vzpFocusedCode = urlDev.focusedCode;
      vzpCompareCodes = urlDev.compareCodes;
      let targetCat = urlFilters.category || urlDev.category;
      if (!targetCat && vzpFocusedCode) {
        const matchedDev = allVzpRows.find((r) => r.vzp_code === vzpFocusedCode);
        if (
          matchedDev &&
          ["cgm_sensor", "cgm_transmitter_receiver", "insulin_pump"].includes(matchedDev.category)
        ) {
          targetCat = matchedDev.category;
        }
      }
      if (targetCat && targetCat !== activeVzpCategory) {
        selectVzpCategory(targetCat, { announce: false, reveal: false });
      } else {
        renderVzpRows();
      }
      renderVzpCompare();
      populateCgmCalculator();
      if (vzpFocusedCode) {
        const tray = document.getElementById("vzp-compare-tray");
        if (tray && !tray.hidden && typeof tray.scrollIntoView === "function") {
          const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
          tray.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "nearest" });
        }
      }
    })
    .catch(() => {
      const tbody = document.getElementById("vzp-cgm-body");
      if (tbody) {
        setStatusRow(
          tbody,
          7,
          IS_EN
            ? "Open this page over HTTP / GitHub Pages or download data/processed/vzp-diabetes-devices.csv directly."
            : "Tabulku otevřete přes HTTP / GitHub Pages nebo si stáhněte přímo data/processed/vzp-diabetes-devices.csv."
        );
      }
      const uhsEl = document.getElementById("calc-out-uhs");
      if (uhsEl) {
        uhsEl.textContent = IS_EN
          ? "Calculator requires loading the VZP catalog over HTTP / GitHub Pages."
          : "Kalkulačka vyžaduje načtení katalogu VZP přes HTTP / GitHub Pages.";
      }
    });
}

// 4. Load interactive 77-district Czech explorer (NDR + NRPZS clinics + NR-04-46 commuting + CZSO rates)
let allDistrictRows = [];
let rawDistrictTrendRows = [];
let rawDistrictClinicRows = [];
let rawDistrictCommutingRows = [];
let provenanceSnapshotDate = "";
let lastFilteredDistrictRows = [];
let districtsLoaded = false;
let districtSort = { ...DEFAULT_DISTRICT_SORT };
const districtBenchmarks = new Map();
let districtCzRates = null;
let districtCommutingYear = 2025;
let districtCommutingBenchmarks = { cgm: null, pump: null };
let selectedDistrictCode = "";
let pinnedDistrictCodes = [];
let districtViewMode = window.matchMedia("(min-width: 768px) and (max-width: 1199px)").matches
  ? "detail"
  : "table";

// Search, region, cohort and sort live in the address so a shared or reloaded link shows the same list (#67, #126).
function syncDistrictListUrl({ query, region, cohort }) {
  replacePageUrl((params) => {
    const q = query.trim();
    if (q) params.set("hledat", q);
    else params.delete("hledat");
    encodeDistrictUrlParams(params, { region, cohort, locale: LOCALE });
    const sort = serializeDistrictSort(districtSort);
    if (sort) params.set("razeni", sort);
    else params.delete("razeni");
  });
}

function syncDistrictUrl(code) {
  replacePageUrl((params) => {
    encodeDistrictUrlParams(params, {
      district: code,
      cohort: getActiveDistrictCohort(),
      locale: LOCALE,
    });
  });
}

function setDistrictViewMode(mode, { announce = false } = {}) {
  const safe = mode === "detail" ? "detail" : "table";
  districtViewMode = safe;
  const workspace = document.getElementById("district-workspace");
  if (workspace) workspace.setAttribute("data-district-view", safe);
  for (const btn of document.querySelectorAll(".district-view-btn[data-district-view]")) {
    const selected = btn.getAttribute("data-district-view") === safe;
    btn.setAttribute("aria-selected", selected ? "true" : "false");
    btn.setAttribute("tabindex", selected ? "0" : "-1");
  }
  if (announce) {
    announceStatus(
      safe === "detail"
        ? IS_EN
          ? "Showing district detail split view."
          : "Zobrazen detail okresu vedle seznamu."
        : IS_EN
          ? "Showing full 77-district table."
          : "Zobrazena celá tabulka 77 okresů."
    );
  }
}

function copyDistrictShareLink(code, btnEl) {
  if (!code) return;
  const regionEl = document.getElementById("district-region");
  const urlText = buildDistrictShareUrl(window.location.href, {
    district: code,
    cohort: getActiveDistrictCohort(),
    region: regionEl && regionEl.value ? regionEl.value : "",
    locale: LOCALE,
  });
  copyTextWithFallback(urlText, {
    btnEl,
    baseLabel: IS_EN ? "Copy link" : "Zkopírovat odkaz",
    statusMsg: IS_EN
      ? `Link to district ${code} copied.`
      : `Odkaz na okres ${code} zkopírován do schránky.`,
    promptLabel: IS_EN ? "Copy district link:" : "Zkopírujte odkaz na okres:",
    timerRef: districtCopyLinkTimerRef,
  });
}

// The cohort is a two-option radio switch (#district-cohort fieldset), not a select.
function getActiveDistrictCohort() {
  const checked = document.querySelector('input[name="district-cohort"]:checked');
  return checked && checked.value ? checked.value : "youth_0_19_insulin_only";
}

function buildSelectedDistrictNode(code, { hideHeading = false } = {}) {
  const cohort = getActiveDistrictCohort();
  const allCohortRows = allDistrictRows.filter((r) => r.cohort === cohort);
  const row = allCohortRows.find((r) => r.district_code === code) || null;
  return {
    row,
    content: renderDistrictDetailContent({
      row,
      allCohortRows,
      benchmark: districtBenchmarks.get(cohort) || null,
      czRates: districtCzRates,
      commutingYear: districtCommutingYear,
      commutingBenchmarks: districtCommutingBenchmarks,
      pinnedCodes: pinnedDistrictCodes,
      isEn: IS_EN,
      locale: LOCALE,
      formatExactDistrictPct,
      translateRegionName,
      onCopyLink: copyDistrictShareLink,
      onTogglePin: (pinCode) => {
        if (pinnedDistrictCodes.includes(pinCode)) {
          pinnedDistrictCodes = pinnedDistrictCodes.filter((c) => c !== pinCode);
        } else if (pinnedDistrictCodes.length < 3) {
          pinnedDistrictCodes = [...pinnedDistrictCodes, pinCode];
        }
        renderDistrictDetailSurfaces();
      },
      onClearPins: () => {
        pinnedDistrictCodes = [];
        renderDistrictDetailSurfaces();
      },
      onSelectDistrict: (targetCode) => {
        selectDistrictCode(targetCode, { syncUrl: true, openSheetIfMobile: isDistrictSheetOpen() });
      },
      onPrintProfile: async (targetCode, btnEl) => {
        if (!targetCode || !btnEl || btnEl.disabled) return;
        const orig = btnEl.textContent;
        btnEl.disabled = true;
        btnEl.textContent = IS_EN ? "Preparing…" : "Připravuji…";
        try {
          await openDistrictPrintProfile({
            districtCode: targetCode,
            rootPrefix: ROOT_PREFIX,
            locale: LOCALE,
            ndrDistrictRows: allDistrictRows,
            ndrTrendRows: rawDistrictTrendRows,
            clinicDistrictRows: rawDistrictClinicRows,
            commutingRows: rawDistrictCommutingRows,
            snapshotDate: provenanceSnapshotDate,
            announceStatus,
          });
        } catch (err) {
          console.error(err);
          announceStatus(
            IS_EN
              ? "Could not prepare the printable district profile."
              : "Tiskový profil okresu se nepodařilo připravit."
          );
        } finally {
          btnEl.textContent = orig;
          btnEl.disabled = false;
        }
      },
      hideHeading,
    }),
  };
}

function renderDistrictDetailSurfaces() {
  const detailPanel = document.getElementById("district-detail-panel");
  if (detailPanel) {
    const { content } = buildSelectedDistrictNode(selectedDistrictCode, { hideHeading: false });
    detailPanel.replaceChildren(content);
  }
  const railEl = document.getElementById("district-rail");
  if (railEl) {
    for (const item of railEl.querySelectorAll(".district-rail-item")) {
      item.setAttribute(
        "aria-current",
        item.getAttribute("data-district-code") === selectedDistrictCode ? "true" : "false"
      );
    }
  }
  if (isDistrictSheetOpen()) {
    const { row, content } = buildSelectedDistrictNode(selectedDistrictCode, { hideHeading: true });
    updateDistrictSheetBody(row ? row.district_name || row.district_code : "", content);
  }
}

function openMobileDistrictInspector(code, triggerEl, { syncUrl = true } = {}) {
  selectedDistrictCode = code;
  if (syncUrl) syncDistrictUrl(code);
  const { row, content } = buildSelectedDistrictNode(code, { hideHeading: true });
  if (!row) return;
  openDistrictSheet({
    title: row.district_name || row.district_code,
    content,
    isEn: IS_EN,
    triggerEl,
    onClose: () => {
      syncDistrictUrl("");
    },
  });
}

function selectDistrictCode(
  code,
  { syncUrl = true, openSheetIfMobile = false, triggerEl = null } = {}
) {
  if (!code) return;
  selectedDistrictCode = code;
  if (syncUrl) syncDistrictUrl(code);
  if (openSheetIfMobile && window.matchMedia("(max-width: 767px)").matches) {
    openMobileDistrictInspector(code, triggerEl, { syncUrl: false });
    return;
  }
  renderDistrictDetailSurfaces();
}

function renderDistrictRows() {
  const tbody = document.getElementById("district-body");
  if (!tbody) return;
  if (!districtsLoaded) return;

  const searchEl = document.getElementById("district-search");
  const regionEl = document.getElementById("district-region");
  const countEl = document.getElementById("district-count");
  const warnEl = document.getElementById("district-cohort-warning");
  const query = searchEl && searchEl.value ? searchEl.value : "";
  const region = regionEl && regionEl.value ? regionEl.value : "";
  const cohort = getActiveDistrictCohort();

  if (warnEl) {
    warnEl.hidden = cohort !== "insulin_only_all";
  }
  const patientsHeading = document.getElementById("district-patients-heading");
  if (patientsHeading) {
    patientsHeading.textContent =
      cohort === "insulin_only_all"
        ? IS_EN
          ? "Patients (all ages, insulin-only)"
          : "Pacienti (všechny věky, jen inzulin)"
        : IS_EN
          ? "Patients 0–19 (insulin-only)"
          : "Pacienti 0–19 let (jen inzulin)";
  }

  const { cohortCount, rows: filtered } = filterAndSortDistrictRows(allDistrictRows, {
    cohort,
    query,
    region,
    sort: districtSort,
    locale: LOCALE,
  });
  lastFilteredDistrictRows = filtered;

  if (filtered.length > 0 && !filtered.some((r) => r.district_code === selectedDistrictCode)) {
    const firstAlpha = [...filtered].sort((a, b) =>
      String(a.district_name || "").localeCompare(
        String(b.district_name || ""),
        IS_EN ? "en" : "cs"
      )
    )[0];
    selectedDistrictCode = firstAlpha ? firstAlpha.district_code : "";
  } else if (filtered.length === 0) {
    selectedDistrictCode = "";
  }

  updateSortAria("#okresy table", districtSort);
  const sortSelect = document.getElementById("district-sort");
  const sortValue = `${districtSort.key}-${districtSort.dir}`;
  if (sortSelect && [...sortSelect.options].some((o) => o.value === sortValue)) {
    sortSelect.value = sortValue;
    syncCustomSelect(sortSelect);
  }
  syncDistrictListUrl({ query, region, cohort });

  const districtResetBtn = document.getElementById("district-reset-filters");
  if (districtResetBtn) {
    districtResetBtn.hidden = !query.trim() && !region && cohort === "youth_0_19_insulin_only";
  }
  if (countEl) {
    countEl.textContent = IS_EN
      ? `Showing ${filtered.length} of ${cohortCount} districts`
      : `Zobrazeno ${filtered.length} z ${cohortCount} okresů`;
  }
  renderDistrictMobileCards({
    rows: filtered,
    container: document.getElementById("district-cards"),
    legendEl: document.getElementById("district-benchmark-legend"),
    benchmark: districtBenchmarks.get(cohort) || null,
    isEn: IS_EN,
    locale: LOCALE,
    formatExactDistrictPct,
    translateRegionName,
    onOpenDistrict: (code, triggerEl) =>
      openMobileDistrictInspector(code, triggerEl, { syncUrl: true }),
  });
  renderDistrictMasterRail({
    rows: filtered,
    selectedCode: selectedDistrictCode,
    benchmark: districtBenchmarks.get(cohort) || null,
    isEn: IS_EN,
    locale: LOCALE,
    translateRegionName,
    container: document.getElementById("district-rail"),
    onSelect: (code) => selectDistrictCode(code, { syncUrl: true }),
  });
  renderDistrictDetailSurfaces();
  if (filtered.length === 0) {
    setStatusRow(
      tbody,
      6,
      IS_EN
        ? "No districts match the search query."
        : "Žádný okres neodpovídá zadanému vyhledávání."
    );
    return;
  }

  tbody.replaceChildren();
  const sdcHiddenLabel = districtHiddenLabel(LOCALE);
  for (const r of filtered) {
    const tr = document.createElement("tr");
    const fmtCi = (lo, hi) =>
      lo !== null && lo !== undefined && hi !== null && hi !== undefined
        ? IS_EN
          ? `95% CI: ${Number(lo).toLocaleString("en-US", { maximumFractionDigits: 1 })}–${Number(hi).toLocaleString("en-US", { maximumFractionDigits: 1 })}%`
          : `95% CI: ${Number(lo).toLocaleString("cs-CZ", { maximumFractionDigits: 1 })}–${Number(hi).toLocaleString("cs-CZ", { maximumFractionDigits: 1 })} %`
        : "";
    const hasClinics = r.clinics_total !== null && r.clinics_total !== undefined;
    const clinicsSub =
      hasClinics && Number(r.clinics_total) > 0
        ? clinicsPaediatricNode(r.clinics_paediatric, LOCALE)
        : "";
    const cells = [
      { text: r.district_name || r.district_code, districtCode: r.district_code },
      { text: translateRegionName(r.region_name || r.region_code, LOCALE) },
      {
        text:
          r.patients !== null && r.patients !== undefined
            ? Number(r.patients).toLocaleString(IS_EN ? "en-US" : "cs-CZ")
            : sdcHiddenLabel,
        num: true,
      },
      {
        text: formatExactDistrictPct(r.with_any_sensor, r.patients, r.pct_any_sensor, LOCALE),
        sub: fmtCi(r.cgm_share_ci_low, r.cgm_share_ci_high),
        num: true,
      },
      {
        text: formatExactDistrictPct(r.with_pump, r.patients, r.pct_pump, LOCALE),
        sub: fmtCi(r.pct_pump_ci_low, r.pct_pump_ci_high),
        num: true,
      },
      {
        text: hasClinics ? String(r.clinics_total) : "-",
        sub: clinicsSub,
        num: true,
      },
    ];
    for (const c of cells) {
      const td = document.createElement("td");
      if (c.num) td.className = "num";
      if (c.districtCode) {
        const nameBtn = document.createElement("button");
        nameBtn.type = "button";
        nameBtn.className = "table-district-btn";
        nameBtn.textContent = c.text;
        nameBtn.addEventListener("click", () => {
          setDistrictViewMode("detail", { announce: true });
          selectDistrictCode(c.districtCode, { syncUrl: true });
        });
        td.appendChild(nameBtn);
      } else if (c.sub) {
        const primary = document.createElement("span");
        primary.className = "cell-primary";
        primary.textContent = c.text;
        const sub = document.createElement("span");
        sub.className = "cell-sub";
        // A sub is text or, for the clinics column, a node that links a 0 to the note.
        sub.append(c.sub);
        td.append(primary, sub);
      } else {
        td.textContent = c.text;
      }
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }
}

const districtViewBtns = [...document.querySelectorAll(".district-view-btn[data-district-view]")];
if (districtViewBtns.length > 0) {
  districtViewBtns.forEach((btn, idx) => {
    btn.addEventListener("click", () => {
      setDistrictViewMode(btn.getAttribute("data-district-view") || "table", { announce: true });
    });
    btn.addEventListener("keydown", (e) => {
      let next = null;
      if (e.key === "ArrowRight") next = (idx + 1) % districtViewBtns.length;
      else if (e.key === "ArrowLeft")
        next = (idx - 1 + districtViewBtns.length) % districtViewBtns.length;
      else if (e.key === "Home") next = 0;
      else if (e.key === "End") next = districtViewBtns.length - 1;
      if (next === null) return;
      e.preventDefault();
      const target = districtViewBtns[next];
      setDistrictViewMode(target.getAttribute("data-district-view") || "table", { announce: true });
      target.focus();
    });
  });
  setDistrictViewMode(districtViewMode, { announce: false });
}

const districtSearchInput = document.getElementById("district-search");
const districtRegionSelect = document.getElementById("district-region");
const districtCohortSwitch = document.getElementById("district-cohort");
const districtExportBtn = document.getElementById("district-export-csv");
if (districtSearchInput) districtSearchInput.addEventListener("input", renderDistrictRows);
if (districtRegionSelect) districtRegionSelect.addEventListener("change", renderDistrictRows);
if (districtCohortSwitch) districtCohortSwitch.addEventListener("change", renderDistrictRows);
const districtSortSelect = document.getElementById("district-sort");
if (districtSortSelect) {
  districtSortSelect.addEventListener("change", () => {
    districtSort = parseDistrictSort(districtSortSelect.value);
    renderDistrictRows();
  });
}
const districtResetBtn = document.getElementById("district-reset-filters");
if (districtResetBtn) {
  districtResetBtn.addEventListener("click", () => {
    if (districtSearchInput) districtSearchInput.value = "";
    if (districtRegionSelect) {
      districtRegionSelect.value = "";
      syncCustomSelect(districtRegionSelect);
    }
    const youthRadio = document.querySelector(
      'input[name="district-cohort"][value="youth_0_19_insulin_only"]'
    );
    if (youthRadio) youthRadio.checked = true;
    renderDistrictRows();
    if (districtSearchInput) districtSearchInput.focus();
  });
}
if (districtExportBtn) {
  districtExportBtn.addEventListener("click", () => {
    if (!lastFilteredDistrictRows.length) return;
    triggerCsvDownload(
      IS_EN ? "t1d-districts-selection.csv" : "t1d-okresy-vyber.csv",
      [
        { key: "district_code", label: "district_code" },
        { key: "district_name", label: "district_name" },
        { key: "region_code", label: "region_code" },
        { key: "region_name", label: "region_name" },
        { key: "cohort", label: "cohort" },
        { key: "patients", label: "patients" },
        { key: "pct_any_sensor", label: "pct_any_sensor" },
        { key: "pct_pump", label: "pct_pump" },
        { key: "clinics_total", label: "clinics_total" },
        { key: "clinics_adult", label: "clinics_adult" },
        { key: "clinics_paediatric", label: "clinics_paediatric" },
      ],
      lastFilteredDistrictRows
    );
    announceStatus(
      IS_EN
        ? `Exported ${lastFilteredDistrictRows.length} districts to CSV.`
        : `Exportováno ${lastFilteredDistrictRows.length} okresů do CSV.`
    );
  });
}

for (const btn of document.querySelectorAll("#okresy th button[data-sort]")) {
  btn.addEventListener("click", () => {
    const key = btn.getAttribute("data-sort") || "district_name";
    districtSort =
      districtSort.key === key
        ? { key, dir: districtSort.dir === "asc" ? "desc" : "asc" }
        : { key, dir: defaultDistrictSortDir(key) };
    renderDistrictRows();
  });
}

if (document.getElementById("district-body")) {
  Promise.all([
    fetch(`${ROOT_PREFIX}/data/processed/t1d-ndr-by-district.json`).then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    }),
    fetch(`${ROOT_PREFIX}/data/processed/t1d-clinics-by-district.json`)
      .then((r) => (r.ok ? r.json() : { rows: [] }))
      .catch(() => ({ rows: [] })),
    fetch(`${ROOT_PREFIX}/data/processed/t1d-device-commuting-by-district.json`)
      .then((r) => (r.ok ? r.json() : { rows: [] }))
      .catch(() => ({ rows: [] })),
    fetch(`${ROOT_PREFIX}/data/processed/t1d-district-rates.json`)
      .then((r) => (r.ok ? r.json() : { rows: [] }))
      .catch(() => ({ rows: [] })),
    fetch(`${ROOT_PREFIX}/data/processed/t1d-ndr-trends.json`)
      .then((r) => (r.ok ? r.json() : { rows: [] }))
      .catch(() => ({ rows: [] })),
  ])
    .then(([dist, clinicsDist, commutingDist, ratesDist, trendsData]) => {
      if (!Array.isArray(dist.rows)) return;
      const trendRows = Array.isArray(trendsData?.rows) ? trendsData.rows : [];
      for (const coh of ["youth_0_19_insulin_only", "insulin_only_all"]) {
        const latest = trendRows
          .filter((tr) => tr.cohort === coh)
          .sort((a, b) => Number(b.year) - Number(a.year))[0];
        if (latest) {
          districtBenchmarks.set(coh, {
            sensor: latest.pct_any_sensor ?? null,
            pump: latest.pct_pump ?? null,
          });
        }
      }
      const enriched = enrichDistrictRows(
        dist.rows,
        clinicsDist.rows || [],
        commutingDist.rows || [],
        ratesDist.rows || []
      );
      rawDistrictTrendRows = trendRows;
      rawDistrictClinicRows = clinicsDist.rows || [];
      rawDistrictCommutingRows = commutingDist.rows || [];
      allDistrictRows = enriched.rows;
      districtCzRates = enriched.czRates;
      districtCommutingYear = enriched.commutingYear || 2025;
      districtCommutingBenchmarks = enriched.commutingBenchmarks;

      if (districtRegionSelect) {
        const regions = new Map();
        for (const r of allDistrictRows) {
          if (r.region_code && r.region_name) regions.set(r.region_code, r.region_name);
        }
        for (const [code, name] of [...regions.entries()]
          .map(([c, n]) => [c, translateRegionName(n, LOCALE)])
          .sort((a, b) => a[1].localeCompare(b[1], IS_EN ? "en" : "cs"))) {
          const opt = document.createElement("option");
          opt.value = code;
          opt.textContent = name;
          districtRegionSelect.appendChild(opt);
        }
        syncCustomSelect(districtRegionSelect);
      }

      const params = new URLSearchParams(window.location.search);
      const validDistrictCodes = new Set(
        allDistrictRows.map((r) => String(r.district_code || "").toUpperCase()).filter(Boolean)
      );
      const validRegionCodes = new Set(
        allDistrictRows.map((r) => String(r.region_code || "").toUpperCase()).filter(Boolean)
      );
      const urlDistrictState = decodeDistrictUrlParams(params, {
        validDistricts: validDistrictCodes,
        validRegions: validRegionCodes,
      });
      const urlQuery = (params.get("hledat") || "").trim();
      if (urlQuery && districtSearchInput) districtSearchInput.value = urlQuery.slice(0, 80);
      if (urlDistrictState.region && districtRegionSelect) {
        districtRegionSelect.value = urlDistrictState.region;
        syncCustomSelect(districtRegionSelect);
      }
      const cohortRadio = document.querySelector(
        `input[name="district-cohort"][value="${urlDistrictState.cohort}"]`
      );
      if (cohortRadio) cohortRadio.checked = true;
      districtSort = parseDistrictSort(params.get("razeni"));
      const matched = urlDistrictState.district
        ? allDistrictRows.find(
            (r) => String(r.district_code || "").toUpperCase() === urlDistrictState.district
          )
        : null;
      if (matched) {
        selectedDistrictCode = matched.district_code;
        setDistrictViewMode("detail", { announce: false });
      }

      districtsLoaded = true;
      renderDistrictRows();

      if (matched) {
        if (window.matchMedia("(max-width: 767px)").matches) {
          openMobileDistrictInspector(matched.district_code, null, { syncUrl: false });
        } else {
          const activeBtn = document.querySelector(
            `#district-rail [data-district-code="${matched.district_code}"]`
          );
          if (activeBtn && typeof activeBtn.scrollIntoView === "function") {
            activeBtn.scrollIntoView({ block: "nearest" });
          }
        }
      }
    })
    .catch(() => {
      const tbody = document.getElementById("district-body");
      if (tbody) {
        setStatusRow(
          tbody,
          6,
          IS_EN
            ? "Open this page over HTTP / GitHub Pages or download data/processed/t1d-ndr-by-district.csv."
            : "Tabulku 77 okresů otevřete přes HTTP / GitHub Pages nebo stáhněte data/processed/t1d-ndr-by-district.csv."
        );
      }
    });
}

// Register snapshots (e.g. NRPZS) change monthly, so the "as of" date under a chart comes from
// the source's own publication date in provenance.json, never from text that would go stale.
function fillSourceDates(sources) {
  if (!sources) return;
  const fmt = new Intl.DateTimeFormat(IS_EN ? "en-GB" : "cs-CZ", {
    day: "numeric",
    month: IS_EN ? "short" : "numeric",
    year: "numeric",
    timeZone: "Europe/Prague",
  });
  for (const el of document.querySelectorAll("[data-source-date]")) {
    const src = sources[el.getAttribute("data-source-date")];
    const when = src && new Date(src.lastModified || src.fetchedAt);
    if (!when || Number.isNaN(when.getTime())) continue;
    el.textContent = IS_EN ? `(as of ${fmt.format(when)})` : `(stav k ${fmt.format(when)})`;
  }
}

// 5. Load live SHA-256 provenance table with strict HTTPS allowlist check
if (
  document.getElementById("meta-date") ||
  document.getElementById("provenance-body") ||
  document.querySelector("[data-source-date]")
) {
  fetch(`${ROOT_PREFIX}/data/processed/provenance.json`)
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    })
    .then((prov) => {
      if (prov.generatedAt) provenanceSnapshotDate = String(prov.generatedAt).slice(0, 10);
      const strip = document.getElementById("meta-date");
      if (strip && prov.generatedAt) {
        strip.textContent = IS_EN
          ? `Data snapshot: ${prov.generatedAt.slice(0, 10)}`
          : `Data k: ${prov.generatedAt.slice(0, 10)}`;
      }
      fillSourceDates(prov.sources);
      if (prov.generatedAt || prov.pipelineVersion) {
        const citeMeta = {
          snapshotDate: prov.generatedAt ? prov.generatedAt.slice(0, 10) : null,
          version: prov.pipelineVersion || null,
        };
        citationModal.setMeta(citeMeta);
        if (catalogExplorer) catalogExplorer.setMeta(citeMeta);
      }
      const tbody = document.getElementById("provenance-body");
      if (!tbody || !prov.sources) return;
      tbody.replaceChildren();
      const mobileProvEntries = [];
      for (const [id, s] of Object.entries(prov.sources)) {
        const tr = document.createElement("tr");
        const parsedMod = s.lastModified ? Date.parse(s.lastModified) : Number.NaN;
        const cleanMod = Number.isFinite(parsedMod)
          ? new Date(parsedMod).toISOString().slice(0, 10)
          : s.lastModified || (IS_EN ? "n/a" : "neuvedeno");
        const publisher = translateProvenanceField(s.publisher, LOCALE);
        const license = translateProvenanceField(s.license, LOCALE);
        const shaPrefix = (s.sha256 || "").slice(0, 16);
        mobileProvEntries.push({
          id,
          publisher,
          license,
          lastModified: cleanMod,
          shaPrefix,
          url: s.finalUrl,
        });
        const cols = [
          { code: id },
          { text: publisher },
          { text: license },
          { text: cleanMod },
          { code: shaPrefix },
          { url: s.finalUrl, id },
        ];
        for (const c of cols) {
          const td = document.createElement("td");
          if (c.code) {
            const el = document.createElement("code");
            el.textContent = c.code;
            td.appendChild(el);
          } else if (c.url) {
            if (isSafeOfficialUrl(c.url)) {
              const a = document.createElement("a");
              a.href = c.url;
              a.target = "_blank";
              a.rel = "noopener noreferrer";
              a.setAttribute(
                "aria-label",
                IS_EN
                  ? `Open official source file ${c.id}`
                  : `Otevřít oficiální soubor zdroje ${c.id}`
              );
              a.textContent = IS_EN ? "Open official file" : "Otevřít oficiální soubor";
              td.appendChild(a);
            } else {
              td.textContent = IS_EN ? "Unverified URL" : "Neověřená URL";
            }
          } else {
            td.textContent = c.text;
          }
          tr.appendChild(td);
        }
        tbody.appendChild(tr);
      }
      renderProvenanceMobileCards({
        entries: mobileProvEntries,
        container: document.getElementById("provenance-cards"),
        isEn: IS_EN,
        isSafeOfficialUrl,
      });
    })
    .catch(() => {
      const tbody = document.getElementById("provenance-body");
      if (tbody) {
        setStatusRow(
          tbody,
          6,
          IS_EN
            ? "Open this page over HTTP / GitHub Pages or inspect data/processed/provenance.json."
            : "Pro živé načtení tabulky otevřete stránku přes HTTP / GitHub Pages nebo zobrazte data/processed/provenance.json."
        );
      }
    });
}

// 6. Load cumulative monthly VZP reimbursement changelog (#160)
if (document.getElementById("vzp-changelog-body")) {
  fetch(`${ROOT_PREFIX}/data/processed/vzp-reimbursement-changelog.json`)
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    })
    .then((data) => {
      const tbody = document.getElementById("vzp-changelog-body");
      if (!tbody) return;
      allVzpChangelogRows = withEditionDates(data);
      renderVzpCompare();
      const rows = allVzpChangelogRows.slice(0, 60);
      const headingEl = document.getElementById("vzp-historie-heading");
      if (headingEl && rows.length > 0) {
        // The table shows the newest 60; the heading counts every recorded change.
        const total = allVzpChangelogRows.length;
        const latestDate = rows[0]?.edition_date || "";
        const entryPhrase = IS_EN
          ? `${total} ${total === 1 ? "entry" : "entries"}`
          : total === 1
            ? "1 záznam"
            : total >= 2 && total <= 4
              ? `${total} záznamy`
              : `${total} záznamů`;
        headingEl.textContent = IS_EN
          ? `Monthly VZP reimbursement changelog (${entryPhrase}${latestDate ? `, latest ${latestDate}` : ""})`
          : `Historie měsíčních změn úhrad VZP (${entryPhrase}${latestDate ? `, nejnovější ${latestDate}` : ""})`;
      }
      if (rows.length === 0) {
        setStatusRow(
          tbody,
          9,
          IS_EN
            ? "No monthly changes recorded in watched categories yet."
            : "Zatím nebyly zaznamenány žádné měsíční změny ve sledovaných kategoriích."
        );
        return;
      }
      const fieldLabelMap = IS_EN
        ? {
            reimbursement_czk: "Reimbursement",
            max_copay_czk: "Max copay",
            max_price_czk: "Max price",
            reimbursement_group: "UHS group",
          }
        : {
            reimbursement_czk: "Úhrada VZP",
            max_copay_czk: "Max. doplatek",
            max_price_czk: "Max. cena",
            reimbursement_group: "ÚHS",
          };
      tbody.replaceChildren();
      renderChangelogMobileCards({
        rows,
        container: document.getElementById("vzp-changelog-cards"),
        isEn: IS_EN,
        locale: LOCALE,
        formatVzpChangelogEntry,
        formatVzpTableDisplay,
        fieldLabelMap,
      });
      for (const row of rows) {
        const fmt = formatVzpChangelogEntry(row, LOCALE);
        const niceDetail = fmt.detail.replace(
          /^(reimbursement_czk|max_copay_czk|max_price_czk|reimbursement_group):/,
          (_, k) => `${fieldLabelMap[k] || k}:`
        );
        const tr = document.createElement("tr");
        const cells = [
          { code: fmt.versionRange },
          { text: fmt.effectiveDate },
          { text: fmt.changeLabel },
          { code: row.vzp_code || "-" },
          { text: fmt.categoryLabel },
          {
            text: (() => {
              const displayName = formatVzpTableDisplay(row, LOCALE).name;
              return row.manufacturer_name
                ? `${displayName} (${row.manufacturer_name})`
                : displayName || "-";
            })(),
          },
          { text: niceDetail },
          { text: fmt.reimbursementText, num: true },
          { text: fmt.copayText, num: true },
        ];
        for (const c of cells) {
          const td = document.createElement("td");
          if (c.num) td.className = "num";
          if (c.code) {
            const el = document.createElement("code");
            el.textContent = c.code;
            td.appendChild(el);
          } else {
            td.textContent = c.text;
          }
          tr.appendChild(td);
        }
        tbody.appendChild(tr);
      }
    })
    .catch(() => {
      const tbody = document.getElementById("vzp-changelog-body");
      if (tbody) {
        setStatusRow(
          tbody,
          9,
          IS_EN
            ? "Open this page over HTTP / GitHub Pages or inspect data/processed/vzp-reimbursement-changelog.csv."
            : "Pro živé načtení historie změn otevřete stránku přes HTTP / GitHub Pages nebo zobrazte data/processed/vzp-reimbursement-changelog.csv."
        );
      }
    });
}

// 7. Wire 1-click Copy buttons for SQL / citation snippets and subtle back-to-top shortcut
for (const copyBtn of document.querySelectorAll("[data-copy-target]")) {
  copyBtn.addEventListener("click", () => {
    const sel = copyBtn.getAttribute("data-copy-target");
    const target = sel ? document.querySelector(sel) : null;
    let text = "";
    if (target) {
      const isCode = target.tagName === "CODE" || target.tagName === "PRE";
      if (isCode) {
        text = (target.textContent || "").trim();
      } else {
        const paras = [...target.querySelectorAll("p")];
        text =
          paras.length > 0
            ? paras
                .map((p) => (p.textContent || "").replace(/\s+/g, " ").trim())
                .filter(Boolean)
                .join("\n")
            : (target.textContent || "").replace(/\s+/g, " ").trim();
      }
    }
    if (!text) return;
    const orig = copyBtn.textContent;
    const done = () => {
      copyBtn.textContent = IS_EN ? "Copied" : "Zkopírováno";
      announceStatus(IS_EN ? "Snippet copied to clipboard." : "Text zkopírován do schránky.");
      setTimeout(() => {
        copyBtn.textContent = orig;
      }, 1800);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, () => {
        window.prompt(IS_EN ? "Copy snippet:" : "Zkopírujte text:", text);
      });
    } else {
      window.prompt(IS_EN ? "Copy snippet:" : "Zkopírujte text:", text);
    }
  });
}

const backToTopEl = document.getElementById("back-to-top");
if (backToTopEl) {
  const syncBackToTop = () => {
    backToTopEl.hidden = window.scrollY < 700;
  };
  window.addEventListener("scroll", syncBackToTop, { passive: true });
  syncBackToTop();
}

// 8. Progressive custom accessible editorial dropdowns for <select class="filter-select">.
// On phones (< 768px) or coarse pointers: keep native OS <select> for short lists (< 10 options)
// and open a native <dialog class="picker-sheet"> bottom sheet for long searchable lists.
const customSelectRegistry = new WeakMap();
let openCustomSelectCloser = null;
const TOUCH_OR_SMALL_MQ = () => window.matchMedia("(max-width: 767px), (pointer: coarse)");

function syncCustomSelect(selectEl) {
  const api = selectEl ? customSelectRegistry.get(selectEl) : null;
  if (api) api.sync();
}

function createSvgIcon(pathD, className) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("fill", "none");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", className);
  const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
  p.setAttribute("d", pathD);
  p.setAttribute("stroke", "currentColor");
  p.setAttribute("stroke-width", "1.6");
  p.setAttribute("stroke-linecap", "round");
  p.setAttribute("stroke-linejoin", "round");
  svg.appendChild(p);
  return svg;
}

function enhanceCustomSelect(selectEl) {
  if (!selectEl || customSelectRegistry.has(selectEl)) return;
  const wrapper = document.createElement("div");
  wrapper.className = "cselect";
  selectEl.parentNode.insertBefore(wrapper, selectEl);
  wrapper.appendChild(selectEl);

  const cselectBaseId = selectEl.id || `cselect-${Math.random().toString(36).slice(2, 8)}`;

  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.className = "cselect-trigger";
  trigger.setAttribute("aria-haspopup", "listbox");
  trigger.setAttribute("aria-expanded", "false");

  const labelEl =
    (selectEl.id && document.querySelector(`label[for="${selectEl.id}"]`)) ||
    selectEl.closest("label")?.querySelector("span");
  const accessibleName = labelEl ? (labelEl.textContent || "").trim() : "";

  const labelWrap = document.createElement("span");
  labelWrap.className = "cselect-trigger-label";
  labelWrap.id = `${cselectBaseId}-value`;
  const titleSpan = document.createElement("span");
  titleSpan.className = "cselect-trigger-title";
  const metaSpan = document.createElement("span");
  metaSpan.className = "cselect-trigger-meta";
  labelWrap.append(titleSpan, document.createTextNode(" "), metaSpan);
  trigger.append(labelWrap, createSvgIcon("M4.25 6.25L8 10L11.75 6.25", "cselect-chevron"));

  if (labelEl && accessibleName) {
    if (!labelEl.id) labelEl.id = `${cselectBaseId}-label`;
    trigger.setAttribute("aria-labelledby", `${labelEl.id} ${labelWrap.id}`);
  }

  const popover = document.createElement("div");
  popover.className = "cselect-popover";
  popover.hidden = true;

  const searchWrap = document.createElement("div");
  searchWrap.className = "cselect-search-wrap";
  const searchBox = document.createElement("input");
  searchBox.type = "search";
  searchBox.className = "cselect-search";
  searchBox.placeholder = IS_EN ? "Filter options…" : "Filtrovat v seznamu…";
  searchBox.setAttribute(
    "aria-label",
    accessibleName
      ? `${IS_EN ? "Filter" : "Filtrovat"}: ${accessibleName}`
      : IS_EN
        ? "Filter dropdown options"
        : "Filtrovat položky seznamu"
  );
  searchWrap.appendChild(searchBox);

  const list = document.createElement("div");
  list.className = "cselect-list";
  list.setAttribute("role", "listbox");
  if (accessibleName) list.setAttribute("aria-label", accessibleName);

  popover.append(searchWrap, list);
  wrapper.append(trigger, popover);

  let activeIndex = -1;
  let visibleButtons = [];
  let useNativeMode = false;

  const isLongSearchable = () =>
    selectEl.options.length >= 10 ||
    selectEl.id === "calc-sensor" ||
    selectEl.id === "district-region";

  const closeMenu = (restoreFocus = false) => {
    if (popover.hidden) return;
    popover.hidden = true;
    popover.classList.remove("open-up");
    wrapper.classList.remove("is-open");
    trigger.setAttribute("aria-expanded", "false");
    if (openCustomSelectCloser === closeMenu) openCustomSelectCloser = null;
    if (restoreFocus) trigger.focus();
  };

  const setActive = (idx, moveFocus = false) => {
    if (visibleButtons.length === 0) {
      activeIndex = -1;
      searchBox.removeAttribute("aria-activedescendant");
      return;
    }
    activeIndex = (idx + visibleButtons.length) % visibleButtons.length;
    visibleButtons.forEach((b, i) => b.classList.toggle("is-active", i === activeIndex));
    const activeBtn = visibleButtons[activeIndex];
    if (activeBtn) {
      activeBtn.scrollIntoView({ block: "nearest" });
      if (!searchWrap.hidden) {
        searchBox.setAttribute("aria-activedescendant", activeBtn.id);
      } else if (moveFocus) {
        activeBtn.focus();
      }
    }
  };

  const applySelection = (val) => {
    if (selectEl.value !== val) {
      selectEl.value = val;
      selectEl.dispatchEvent(new Event("change", { bubbles: true }));
    }
    sync();
  };

  const renderOptions = (filterText = "") => {
    const found = createOptionMatcher(selectEl, filterText);
    const totalOptions = selectEl.options.length;
    searchWrap.hidden = totalOptions < 10;
    list.replaceChildren();
    visibleButtons = [];

    const appendOptionBtn = (opt) => {
      if (opt.hidden) return false;
      const text = (opt.textContent || "").trim();
      const meta = opt.getAttribute("data-meta") || "";
      if (!found(opt)) return false;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.id = `${cselectBaseId}-opt-${visibleButtons.length}`;
      btn.className = "cselect-option";
      btn.setAttribute("role", "option");
      const isSelected = opt.value === selectEl.value;
      btn.setAttribute("aria-selected", isSelected ? "true" : "false");
      btn.setAttribute("data-value", opt.value);

      const main = document.createElement("span");
      main.className = "cselect-opt-main";
      main.appendChild(createSvgIcon("M3.25 8.5L6.5 11.75L12.75 4.75", "cselect-opt-check"));
      const txt = document.createElement("span");
      txt.textContent = text;
      main.appendChild(txt);
      btn.appendChild(main);

      if (meta) {
        const mEl = document.createElement("span");
        mEl.className = "cselect-opt-meta";
        mEl.textContent = meta;
        btn.appendChild(mEl);
      }
      btn.addEventListener("click", () => {
        applySelection(opt.value);
        closeMenu(true);
      });
      list.appendChild(btn);
      visibleButtons.push(btn);
      return true;
    };

    for (const child of selectEl.children) {
      if (child.tagName === "OPTGROUP") {
        const grpLabel = document.createElement("div");
        grpLabel.className = "cselect-group-label";
        grpLabel.textContent = child.label;
        const startCount = visibleButtons.length;
        list.appendChild(grpLabel);
        for (const opt of child.children) {
          if (opt.tagName === "OPTION") appendOptionBtn(opt);
        }
        if (visibleButtons.length === startCount) grpLabel.remove();
      } else if (child.tagName === "OPTION") {
        appendOptionBtn(child);
      }
    }

    if (visibleButtons.length === 0) {
      const empty = document.createElement("div");
      empty.className = "cselect-empty";
      empty.textContent = IS_EN ? "No matching options." : "Žádná odpovídající položka.";
      list.appendChild(empty);
      activeIndex = -1;
    } else {
      const selIdx = visibleButtons.findIndex((b) => b.getAttribute("aria-selected") === "true");
      setActive(selIdx >= 0 ? selIdx : 0);
    }
  };

  const syncMode = () => {
    const touchOrSmall = TOUCH_OR_SMALL_MQ().matches;
    useNativeMode = touchOrSmall && !isLongSearchable();
    if (useNativeMode) {
      closeMenu(false);
      selectEl.classList.remove("cselect-native");
      selectEl.removeAttribute("tabindex");
      selectEl.removeAttribute("aria-hidden");
      trigger.hidden = true;
    } else {
      selectEl.classList.add("cselect-native");
      selectEl.setAttribute("tabindex", "-1");
      selectEl.setAttribute("aria-hidden", "true");
      trigger.hidden = false;
      trigger.setAttribute("aria-haspopup", touchOrSmall ? "dialog" : "listbox");
    }
  };

  const sync = () => {
    syncMode();
    const selectedOpt = selectEl.options[selectEl.selectedIndex] || selectEl.options[0];
    const selectedTitle = selectedOpt ? (selectedOpt.textContent || "").trim() : "";
    const selectedMeta = selectedOpt ? selectedOpt.getAttribute("data-meta") || "" : "";
    titleSpan.textContent = selectedTitle;
    metaSpan.textContent = selectedMeta;
    trigger.disabled = Boolean(selectEl.disabled);
    if (!popover.hidden) renderOptions(searchBox.value);
  };

  const openMenu = () => {
    if (trigger.disabled) return;
    if (TOUCH_OR_SMALL_MQ().matches && isLongSearchable()) {
      openPickerSheet({
        selectEl,
        title: accessibleName,
        isEn: IS_EN,
        triggerEl: trigger,
        onSelect: applySelection,
      });
      return;
    }
    if (openCustomSelectCloser && openCustomSelectCloser !== closeMenu) {
      openCustomSelectCloser(false);
    }
    searchBox.value = "";
    renderOptions("");
    popover.hidden = false;
    wrapper.classList.add("is-open");
    trigger.setAttribute("aria-expanded", "true");
    // Flip horizontal alignment & vertical direction when close to viewport edges.
    popover.classList.remove("align-right", "open-up");
    const trigRect = trigger.getBoundingClientRect();
    const popRect = popover.getBoundingClientRect();
    if (popRect.right > window.innerWidth - 12) popover.classList.add("align-right");
    const spaceBelow = window.innerHeight - trigRect.bottom - 12;
    const spaceAbove = trigRect.top - 64;
    if (spaceBelow < Math.min(260, popRect.height) && spaceAbove > spaceBelow) {
      popover.classList.add("open-up");
    }
    openCustomSelectCloser = closeMenu;
    if (!searchWrap.hidden) {
      searchBox.focus();
    } else {
      visibleButtons[Math.max(0, activeIndex)]?.focus();
    }
  };

  trigger.addEventListener("click", (e) => {
    e.preventDefault();
    if (popover.hidden) openMenu();
    else closeMenu(false);
  });

  const handleNavKeys = (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      closeMenu(true);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (popover.hidden) openMenu();
      else setActive(activeIndex + 1, searchWrap.hidden);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (popover.hidden) openMenu();
      else setActive(activeIndex - 1, searchWrap.hidden);
    } else if (
      (e.key === "Enter" || (e.key === " " && e.target !== searchBox)) &&
      !popover.hidden &&
      activeIndex >= 0
    ) {
      e.preventDefault();
      visibleButtons[activeIndex]?.click();
    }
  };
  trigger.addEventListener("keydown", handleNavKeys);
  searchBox.addEventListener("keydown", handleNavKeys);
  list.addEventListener("keydown", handleNavKeys);
  searchBox.addEventListener("input", () => renderOptions(searchBox.value));

  document.addEventListener("click", (e) => {
    if (!popover.hidden && !wrapper.contains(e.target)) closeMenu(false);
  });

  const mq = TOUCH_OR_SMALL_MQ();
  if (typeof mq.addEventListener === "function") {
    mq.addEventListener("change", syncMode);
  }

  customSelectRegistry.set(selectEl, { sync, closeMenu });
  sync();
}

for (const sel of document.querySelectorAll("select.filter-select")) {
  enhanceCustomSelect(sel);
}

initIntroStoryStepper({
  onJumpToChart: (grp) => {
    if (VALID_CHART_GROUPS.has(grp)) {
      applyChartGroup(grp, { syncUrl: true, announce: true });
    }
  },
});

initRegionExplorer({
  rootPrefix: ROOT_PREFIX,
  locale: LOCALE,
  announceStatus,
});

catalogExplorer = initCatalogExplorer({
  rootPrefix: ROOT_PREFIX,
  isEn: IS_EN,
  announceStatus,
});
