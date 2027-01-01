// Enlarged view of one chart in a full-screen <dialog>. Dense charts keep their desktop layout:
// the chart is drawn once at a fixed width and scaled to the screen, so its text grows with it,
// and a phone pans the chart instead of squeezing it. Rotating only rescales, it never redraws.
// Also offers an in-modal Chart / Table switch and direct CSV / SVG / PNG downloads so readers can
// inspect and export numbers without leaving the zoomed view.
import { renderWebTable, webTableUrl } from "./chart-table.mjs";
import { makeCloseSvg } from "./sheet-close-icon.mjs";

export const ZOOM_LAYOUT_WIDTH = 760;
export const ZOOM_MIN_LAYOUT = 600;
export const ZOOM_MAX_SCALE = 2;
// vega-tooltip looks this id up on every hover and creates the element in <body> when it is
// missing. A modal dialog sits in the top layer above <body>, so the tooltip has to live inside it.
const TOOLTIP_ID = "vg-tooltip-element";

const TEXT = {
  cs: {
    close: "Zavřít zvětšený graf",
    loading: "Načítám graf…",
    loadingTable: "Načítám tabulku…",
    hint: "Graf posunete prstem. Otočte telefon na šířku a uvidíte víc.",
    region: "Zvětšený graf",
    failed: "Graf se nepodařilo načíst.",
    tableFailed: "Tabulku se nepodařilo načíst.",
    viewGroup: "Zobrazení ve zvětšeném okně",
    chartBtn: "Graf",
    tableBtn: "Tabulka",
    csv: "CSV",
    svg: "SVG",
    png: "PNG",
  },
  en: {
    close: "Close enlarged chart",
    loading: "Loading chart…",
    loadingTable: "Loading the table…",
    hint: "Drag to move the chart. Turn your phone sideways to see more.",
    region: "Enlarged chart",
    failed: "The chart could not be loaded.",
    tableFailed: "The table could not load.",
    viewGroup: "Enlarged modal view",
    chartBtn: "Chart",
    tableBtn: "Table",
    csv: "CSV",
    svg: "SVG",
    png: "PNG",
  },
};

async function defaultFetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

/** Width the chart is drawn at: the desktop layout, never narrower than 600 px (phones pan). */
export function zoomLayoutWidth(availableWidth) {
  const width = Number(availableWidth);
  if (!Number.isFinite(width) || width <= 0) return ZOOM_LAYOUT_WIDTH;
  return Math.round(Math.min(ZOOM_LAYOUT_WIDTH, Math.max(ZOOM_MIN_LAYOUT, width)));
}

/**
 * How much to enlarge a chart of `natural` size in the `available` box. A chart that fits the
 * height grows until one side touches; a taller one fills the width and scrolls down. Never
 * smaller than drawn (narrow screens pan) and never more than 2x.
 */
export function zoomScale(natural, available) {
  const sizes = [natural?.width, natural?.height, available?.width, available?.height].map(Number);
  if (!sizes.every((n) => Number.isFinite(n) && n > 0)) return 1;
  const [nw, nh, aw, ah] = sizes;
  const widthFit = aw / nw;
  const heightFit = ah / nh;
  const fit = heightFit >= 1 ? Math.min(widthFit, heightFit) : widthFit;
  const scale = Math.min(ZOOM_MAX_SCALE, Math.max(1, fit));
  // Rounded down, so a chart scaled to the exact width never shows a 1 px scrollbar.
  return Math.floor(scale * 1000) / 1000;
}

function sizeOf(node) {
  const width = Number(node?.getAttribute("width"));
  const height = Number(node?.getAttribute("height"));
  return width > 0 && height > 0 ? { width, height } : null;
}

function withoutClass(className, name) {
  return String(className || "")
    .split(/\s+/)
    .filter((c) => c && c !== name)
    .join(" ");
}

function make(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function findSectionSvgHref(section) {
  if (!section) return "";
  for (const a of section.querySelectorAll("a")) {
    const href = a.getAttribute("href") || "";
    if (href.endsWith(".svg")) return href;
  }
  return "";
}

/**
 * Wires every `.chart-zoom-btn` under `root`. `render(mount, id, readoutAnchor, layoutWidth)`
 * draws the chart into `mount` and resolves to the vega-embed result, or null when it cannot.
 */
export function initChartZoom(root, { isEn = false, render, fetchJson = defaultFetchJson } = {}) {
  const t = isEn ? TEXT.en : TEXT.cs;
  // The pre-rendered SVG is captured now: once Vega draws, the page mount no longer holds it.
  const fallbacks = new Map();
  const tableCache = new Map();
  let dialog = null;
  let ui = null;
  let opener = null;
  let currentId = "";
  let currentName = "";
  let currentCsvHref = "";
  let currentPngBtn = null;
  let currentMode = "chart";
  let view = null;
  let drawToken = 0;

  function finalizeView() {
    if (view && typeof view.finalize === "function") view.finalize();
    view = null;
  }

  function moveTooltip(into) {
    let tip = document.getElementById(TOOLTIP_ID);
    if (!tip) {
      if (!into) return;
      tip = make("div", "vg-tooltip");
      tip.setAttribute("id", TOOLTIP_ID);
    }
    tip.className = withoutClass(tip.className, "visible");
    (into || document.body).appendChild(tip);
  }

  function fit() {
    if (!dialog?.open || currentMode !== "chart") return;
    const { scroll, canvas, hint } = ui;
    const mount = canvas.querySelector(".chart-zoom-mount");
    const natural = sizeOf(mount?.querySelector("svg")) || sizeOf(mount?.querySelector("img"));
    if (!natural) return;
    const available = { width: scroll.clientWidth, height: scroll.clientHeight };
    const scale = zoomScale(natural, available);
    mount.style.transform = scale === 1 ? "" : `scale(${scale})`;
    canvas.style.width = `${Math.ceil(natural.width * scale)}px`;
    canvas.style.height = `${Math.ceil(natural.height * scale)}px`;
    hint.hidden = natural.width * scale <= available.width + 1;
  }

  function showFallback(mount) {
    const data = fallbacks.get(currentId);
    if (!data) return false;
    const img = make("img", "chart-zoom-fallback");
    for (const [name, value] of Object.entries(data)) img.setAttribute(name, value);
    mount.appendChild(img);
    return true;
  }

  function syncToolbarMode() {
    const { chartBtn, tableBtn, scroll, tableWrap, hint } = ui;
    const isTable = currentMode === "table";
    chartBtn.setAttribute("aria-pressed", String(!isTable));
    tableBtn.setAttribute("aria-pressed", String(isTable));
    scroll.hidden = isTable;
    tableWrap.hidden = !isTable;
    if (isTable) hint.hidden = true;
  }

  async function draw() {
    const token = ++drawToken;
    const { stage, scroll, canvas, status, hint } = ui;
    finalizeView();
    stage.querySelector(".chart-readout")?.remove();
    const width = zoomLayoutWidth(scroll.clientWidth);
    // A fresh mount per draw: a render that finishes late lands in a detached node.
    const mount = make("div", "chart-zoom-mount");
    mount.style.width = `${width}px`;
    canvas.style.width = "";
    canvas.style.height = "";
    canvas.replaceChildren(mount);
    hint.hidden = true;
    status.textContent = t.loading;
    status.hidden = false;
    let res = null;
    try {
      res = await render(mount, currentId, scroll, width);
    } catch (err) {
      console.error(err);
    }
    if (token !== drawToken) {
      if (res?.view && typeof res.view.finalize === "function") res.view.finalize();
      return;
    }
    if (res?.view) view = res.view;
    else if (!showFallback(mount)) {
      status.textContent = t.failed;
      return;
    }
    status.hidden = true;
    fit();
  }

  async function showTable() {
    const token = ++drawToken;
    const { stage, canvas, tableWrap, status } = ui;
    finalizeView();
    canvas.replaceChildren();
    stage.querySelector(".chart-readout")?.remove();
    if (!currentCsvHref) return;
    const cached = tableCache.get(currentCsvHref);
    if (cached) {
      status.hidden = true;
      tableWrap.replaceChildren(renderWebTable(cached, { caption: currentName, isEn }));
      return;
    }
    tableWrap.replaceChildren();
    status.textContent = t.loadingTable;
    status.hidden = false;
    try {
      const data = await fetchJson(webTableUrl(currentCsvHref));
      if (token !== drawToken) return;
      tableCache.set(currentCsvHref, data);
      status.hidden = true;
      tableWrap.replaceChildren(renderWebTable(data, { caption: currentName, isEn }));
    } catch (err) {
      if (token !== drawToken) return;
      status.textContent = t.tableFailed;
      status.hidden = false;
      console.error(err);
    }
  }

  function setMode(mode) {
    currentMode = mode === "table" && currentCsvHref ? "table" : "chart";
    syncToolbarMode();
    return currentMode === "table" ? showTable() : draw();
  }

  function configureToolbar(section) {
    const { toolbar, viewSwitch, exportsWrap, csvLink, svgLink, pngBtn } = ui;
    currentCsvHref = section?.querySelector(".chart-data-link")?.getAttribute("href") || "";
    const svgHref = findSectionSvgHref(section);
    currentPngBtn = section?.querySelector(".png-btn") || null;

    viewSwitch.hidden = !currentCsvHref;
    csvLink.hidden = !currentCsvHref;
    if (currentCsvHref) csvLink.setAttribute("href", currentCsvHref);

    svgLink.hidden = !svgHref;
    if (svgHref) svgLink.setAttribute("href", svgHref);

    pngBtn.hidden = !currentPngBtn;

    const hasExports = Boolean(currentCsvHref || svgHref || currentPngBtn);
    exportsWrap.hidden = !hasExports;
    toolbar.hidden = !currentCsvHref && !hasExports;
  }

  function build() {
    dialog = make("dialog", "mobile-sheet chart-zoom-modal");
    dialog.setAttribute("aria-labelledby", "chart-zoom-title");
    const surface = make("div", "sheet-surface");
    const header = make("div", "sheet-header");
    const title = make("h2", "sheet-title");
    title.setAttribute("id", "chart-zoom-title");
    const close = make("button", "sheet-close");
    close.type = "button";
    close.setAttribute("aria-label", t.close);
    close.appendChild(makeCloseSvg());
    close.addEventListener("click", () => dialog.close());
    header.append(title, close);

    // .chart-stage, so the tap readout of chart-touch.mjs finds its place here too.
    const stage = make("div", "chart-stage chart-zoom-stage");

    const toolbar = make("div", "chart-zoom-toolbar");
    toolbar.hidden = true;
    const viewSwitch = make("div", "chart-view-switch chart-zoom-view-switch");
    viewSwitch.setAttribute("role", "group");
    viewSwitch.setAttribute("aria-label", t.viewGroup);
    const chartBtn = make("button", "chart-view-btn", t.chartBtn);
    chartBtn.type = "button";
    chartBtn.setAttribute("data-zoom-view", "chart");
    chartBtn.setAttribute("aria-pressed", "true");
    chartBtn.addEventListener("click", () => {
      if (currentMode !== "chart") setMode("chart").catch((err) => console.error(err));
    });
    const tableBtn = make("button", "chart-view-btn", t.tableBtn);
    tableBtn.type = "button";
    tableBtn.setAttribute("data-zoom-view", "table");
    tableBtn.setAttribute("aria-pressed", "false");
    tableBtn.addEventListener("click", () => {
      if (currentMode !== "table") setMode("table").catch((err) => console.error(err));
    });
    viewSwitch.append(chartBtn, tableBtn);

    const exportsWrap = make("div", "chart-zoom-exports");
    const csvLink = make("a", "chart-zoom-export-link", t.csv);
    csvLink.setAttribute("download", "");
    const svgLink = make("a", "chart-zoom-export-link", t.svg);
    svgLink.setAttribute("download", "");
    const pngBtn = make("button", "chart-zoom-export-btn", t.png);
    pngBtn.type = "button";
    pngBtn.addEventListener("click", () => {
      if (currentPngBtn && typeof currentPngBtn.click === "function") currentPngBtn.click();
    });
    exportsWrap.append(csvLink, svgLink, pngBtn);
    toolbar.append(viewSwitch, exportsWrap);

    const hint = make("p", "chart-zoom-hint", t.hint);
    hint.hidden = true;
    const status = make("p", "chart-zoom-status");
    status.setAttribute("role", "status");
    const scroll = make("div", "chart-zoom-scroll");
    scroll.setAttribute("tabindex", "0");
    scroll.setAttribute("role", "region");
    const canvas = make("div", "chart-zoom-canvas");
    scroll.appendChild(canvas);
    const tableWrap = make("div", "chart-zoom-table");
    tableWrap.hidden = true;
    const limit = make("p", "chart-limit");
    stage.append(toolbar, hint, status, scroll, tableWrap, limit);
    surface.append(header, stage);
    dialog.appendChild(surface);
    ui = {
      title,
      limit,
      stage,
      toolbar,
      viewSwitch,
      chartBtn,
      tableBtn,
      exportsWrap,
      csvLink,
      svgLink,
      pngBtn,
      scroll,
      canvas,
      tableWrap,
      status,
      hint,
    };

    // A click on the backdrop lands on the dialog itself; one inside the surface does not.
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });
    dialog.addEventListener("close", () => {
      drawToken++;
      finalizeView();
      canvas.replaceChildren();
      tableWrap.replaceChildren();
      stage.querySelector(".chart-readout")?.remove();
      moveTooltip(null);
      currentMode = "chart";
      opener?.focus({ preventScroll: true });
    });
    // The surface, not the scroll box: the readout strip appearing on a tap must not rescale.
    if (typeof ResizeObserver === "function") new ResizeObserver(() => fit()).observe(surface);
    document.body.appendChild(dialog);
  }

  function open(btn) {
    if (!dialog) build();
    opener = btn;
    currentId = btn.getAttribute("data-chart-zoom") || "";
    const section = btn.closest(".chart-section");
    const stageEl = btn.closest(".chart-stage");
    currentName = (section?.querySelector("h2")?.textContent || "").replace(/\s+/g, " ").trim();
    const fig = (section?.querySelector(".chart-fig-num")?.textContent || "").trim();
    ui.title.replaceChildren();
    if (fig) ui.title.appendChild(make("span", "chart-zoom-fig", fig));
    ui.title.appendChild(document.createTextNode(fig ? ` ${currentName}` : currentName));
    ui.scroll.setAttribute("aria-label", currentName ? `${t.region}: ${currentName}` : t.region);
    ui.limit.textContent = stageEl?.querySelector(".chart-limit")?.textContent || "";
    configureToolbar(section);
    moveTooltip(dialog);
    dialog.showModal();
    const initialMode =
      stageEl?.getAttribute("data-view") === "table" && currentCsvHref ? "table" : "chart";
    return setMode(initialMode);
  }

  for (const btn of root.querySelectorAll(".chart-zoom-btn")) {
    const id = btn.getAttribute("data-chart-zoom") || "";
    const img = btn.closest(".chart-stage")?.querySelector(".chart-fallback");
    const src = img?.getAttribute("src");
    if (id && src) {
      fallbacks.set(id, {
        src,
        alt: img.getAttribute("alt") || "",
        width: img.getAttribute("width") || "",
        height: img.getAttribute("height") || "",
      });
    }
    btn.addEventListener("click", () => {
      open(btn).catch((err) => console.error(err));
    });
  }

  return {
    /** Redraws the open chart, e.g. after a theme switch. */
    refresh() {
      return dialog?.open && currentMode === "chart" ? draw() : Promise.resolve();
    },
  };
}
