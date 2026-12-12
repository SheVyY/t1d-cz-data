// Enlarged view of one chart in a full-screen <dialog>. Dense charts keep their desktop layout:
// the chart is drawn once at a fixed width and scaled to the screen, so its text grows with it,
// and a phone pans the chart instead of squeezing it. Rotating only rescales, it never redraws.
import { makeCloseSvg } from "./districts-detail-parts.mjs";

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
    hint: "Graf posunete prstem. Otočte telefon na šířku a uvidíte víc.",
    region: "Zvětšený graf",
    failed: "Graf se nepodařilo načíst.",
  },
  en: {
    close: "Close enlarged chart",
    loading: "Loading chart…",
    hint: "Drag to move the chart. Turn your phone sideways to see more.",
    region: "Enlarged chart",
    failed: "The chart could not be loaded.",
  },
};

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

/**
 * Wires every `.chart-zoom-btn` under `root`. `render(mount, id, readoutAnchor, layoutWidth)`
 * draws the chart into `mount` and resolves to the vega-embed result, or null when it cannot.
 */
export function initChartZoom(root, { isEn = false, render } = {}) {
  const t = isEn ? TEXT.en : TEXT.cs;
  // The pre-rendered SVG is captured now: once Vega draws, the page mount no longer holds it.
  const fallbacks = new Map();
  let dialog = null;
  let ui = null;
  let opener = null;
  let currentId = "";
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
    if (!dialog?.open) return;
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
    const hint = make("p", "chart-zoom-hint", t.hint);
    hint.hidden = true;
    const status = make("p", "chart-zoom-status");
    status.setAttribute("role", "status");
    const scroll = make("div", "chart-zoom-scroll");
    scroll.setAttribute("tabindex", "0");
    scroll.setAttribute("role", "region");
    const canvas = make("div", "chart-zoom-canvas");
    scroll.appendChild(canvas);
    stage.append(hint, status, scroll);
    surface.append(header, stage);
    dialog.appendChild(surface);
    ui = { title, stage, scroll, canvas, status, hint };

    // A click on the backdrop lands on the dialog itself; one inside the surface does not.
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });
    dialog.addEventListener("close", () => {
      drawToken++;
      finalizeView();
      canvas.replaceChildren();
      stage.querySelector(".chart-readout")?.remove();
      moveTooltip(null);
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
    const name = (section?.querySelector("h2")?.textContent || "").replace(/\s+/g, " ").trim();
    const fig = (section?.querySelector(".chart-fig-num")?.textContent || "").trim();
    ui.title.replaceChildren();
    if (fig) ui.title.appendChild(make("span", "chart-zoom-fig", fig));
    ui.title.appendChild(document.createTextNode(fig ? ` ${name}` : name));
    ui.scroll.setAttribute("aria-label", name ? `${t.region}: ${name}` : t.region);
    moveTooltip(dialog);
    dialog.showModal();
    return draw();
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
      return dialog?.open ? draw() : Promise.resolve();
    },
  };
}
