// The chart section tabs: which charts show, the jump list, landing on a #hash, and redrawing the
// shown charts when the size or theme changes.
import { onThemeChange, isDarkTheme } from "./mobile-shell.mjs";
import { replacePageUrl } from "./page-url.mjs";
import { announceStatus, IS_EN } from "./page-env.mjs";

export const VALID_CHART_GROUPS = new Set([
  "featured",
  "ndr",
  "pomucky",
  "hospitalizace",
  "pracoviste",
  "all",
]);

export function initChartGroups({ charts, ensureChartMounted, redrawChart, chartZoom }) {
  let activeChartGroup = "featured";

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
      if (
        e.defaultPrevented ||
        e.button !== 0 ||
        e.metaKey ||
        e.ctrlKey ||
        e.shiftKey ||
        e.altKey
      ) {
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
      if (
        e.defaultPrevented ||
        e.button !== 0 ||
        e.metaKey ||
        e.ctrlKey ||
        e.shiftKey ||
        e.altKey
      ) {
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
      redrawChart(el, { force, dark });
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

  return {
    scheduleChartReembed,
    showChartGroup: (group) => applyChartGroup(group, { syncUrl: true, announce: true }),
  };
}
