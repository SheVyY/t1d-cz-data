// The enlarged chart view (#60): the size math, and a dialog that opens on the right chart, drops
// late renders, keeps the hover tooltip visible above the page and gives focus back on close.
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { initChartZoom, zoomLayoutWidth, zoomScale } from "../../docs/chart-zoom.mjs";
import { el, FakeNode, installGlobals } from "./fake-dom.ts";

type View = { finalize(): void; finalized: number };
type RenderResult = { view: View } | null;
type Render = (
  mount: FakeNode,
  id: string,
  anchor: FakeNode,
  width: number
) => Promise<RenderResult>;

const g = globalThis as { ResizeObserver?: unknown };
let resized: Array<() => void> = [];
let restore: () => void = () => {};
let body = el("body");

class FakeResizeObserver {
  private readonly callback: () => void;
  constructor(callback: () => void) {
    this.callback = callback;
  }
  observe(): void {
    resized.push(this.callback);
  }
}

beforeEach(() => {
  resized = [];
  body = el("body");
  restore = installGlobals({}, { body, getElementById: (id: string) => findById(body, id) });
  g.ResizeObserver = FakeResizeObserver;
});
afterEach(() => {
  restore();
  delete g.ResizeObserver;
});

function findById(node: FakeNode, id: string): FakeNode | null {
  if (node.getAttribute("id") === id) return node;
  for (const child of node.children) {
    const hit = findById(child, id);
    if (hit) return hit;
  }
  return null;
}

const flush = () => new Promise((resolve) => setImmediate(resolve));

function makeView(): View {
  return {
    finalized: 0,
    finalize() {
      this.finalized++;
    },
  };
}

/** A chart section as the page has it after app.js added the figure number. */
function addSection({ fig = "Obr. 3", fallback = true } = {}): FakeNode {
  const btn = el("button", { class: "chart-zoom-btn", "data-chart-zoom": "vis-3" });
  const mount = el("div", { class: "chart-mount" });
  if (fallback) {
    mount.appendChild(
      el("img", {
        class: "chart-fallback",
        src: "../visualizations/svg/03-cgm-migration-youth.svg",
        alt: "Přechod generací CGM senzorů",
        width: "834",
        height: "598",
      })
    );
  }
  const name = el("h2");
  name.textContent = "  Přechod generací\n    CGM senzorů ";
  const section = el("section", { class: "chart-section" });
  if (fig) {
    const num = el("a", { class: "chart-fig-num" });
    num.textContent = fig;
    section.appendChild(el("div", { class: "chart-fig-row" }, [num]));
  }
  section.append(
    name,
    el("div", { class: "chart-stage" }, [el("div", { class: "chart-views" }, [btn]), mount])
  );
  body.appendChild(section);
  return btn;
}

/** A render that draws an SVG of the given size, like vega-embed does. */
function drawing(calls: unknown[][], width = 760, height = 500, view = makeView()): Render {
  return async (mount, id, anchor, layoutWidth) => {
    calls.push([mount, id, anchor, layoutWidth]);
    mount.appendChild(el("svg", { width: String(width), height: String(height) }));
    return { view };
  };
}

function parts() {
  const dialog = body.querySelector(".chart-zoom-modal")!;
  return {
    dialog,
    title: dialog.querySelector(".sheet-title")!,
    close: dialog.querySelector(".sheet-close")!,
    stage: dialog.querySelector(".chart-zoom-stage")!,
    scroll: dialog.querySelector(".chart-zoom-scroll")!,
    canvas: dialog.querySelector(".chart-zoom-canvas")!,
    status: dialog.querySelector(".chart-zoom-status")!,
    hint: dialog.querySelector(".chart-zoom-hint")!,
  };
}

function resizeTo(scroll: FakeNode, width: number, height: number): void {
  scroll.clientWidth = width;
  scroll.clientHeight = height;
  for (const callback of resized) callback();
}

test("the chart is drawn at the desktop width, never narrower than 600 px", () => {
  assert.equal(zoomLayoutWidth(0), 760);
  assert.equal(zoomLayoutWidth(Number.NaN), 760);
  assert.equal(zoomLayoutWidth(390), 600);
  assert.equal(zoomLayoutWidth(700.4), 700);
  assert.equal(zoomLayoutWidth(1200), 760);
});

test("the chart grows to the first side it touches, up to 2x, and never shrinks", () => {
  assert.equal(zoomScale(null, { width: 100, height: 100 }), 1);
  assert.equal(zoomScale({ width: 0, height: 500 }, { width: 100, height: 100 }), 1);
  // A phone: the chart keeps its size and pans.
  assert.equal(zoomScale({ width: 760, height: 550 }, { width: 366, height: 600 }), 1);
  // A wide screen: the height stops it.
  assert.equal(zoomScale({ width: 760, height: 500 }, { width: 1200, height: 600 }), 1.2);
  // Taller than the screen: it fills the width and scrolls down, rounded down to avoid a scrollbar.
  assert.equal(zoomScale({ width: 760, height: 900 }, { width: 1100, height: 700 }), 1.447);
  assert.equal(zoomScale({ width: 760, height: 400 }, { width: 1000, height: 10000 }), 1.315);
  assert.equal(zoomScale({ width: 300, height: 100 }, { width: 2000, height: 2000 }), 2);
});

test("the button opens the dialog with the figure number and the chart drawn at 760 px", async () => {
  const btn = addSection();
  const calls: unknown[][] = [];
  initChartZoom(body, { render: drawing(calls) });
  btn.click();
  await flush();

  const { dialog, title, close, scroll, canvas, status } = parts();
  assert.equal(dialog.open, true);
  assert.equal(dialog.parent, body);
  assert.equal(dialog.getAttribute("aria-labelledby"), title.getAttribute("id"));
  assert.equal(title.textContent, "Obr. 3 Přechod generací CGM senzorů");
  assert.equal(title.querySelector(".chart-zoom-fig")?.textContent, "Obr. 3");
  assert.equal(close.getAttribute("aria-label"), "Zavřít zvětšený graf");
  assert.equal(scroll.getAttribute("aria-label"), "Zvětšený graf: Přechod generací CGM senzorů");
  const mount = canvas.querySelector(".chart-zoom-mount")!;
  assert.deepEqual(calls, [[mount, "vis-3", scroll, 760]]);
  assert.equal(mount.style.width, "760px");
  assert.equal(status.hidden, true);
});

test("closing finalizes the chart, clears the dialog and gives focus back to the button", async () => {
  const btn = addSection();
  const view = makeView();
  initChartZoom(body, { render: drawing([], 760, 500, view) });
  btn.click();
  await flush();
  const { dialog, close, stage, canvas } = parts();
  stage.appendChild(el("div", { class: "chart-readout" }));

  close.click();
  assert.equal(dialog.open, false);
  assert.equal(view.finalized, 1);
  assert.equal(canvas.children.length, 0);
  assert.equal(stage.querySelector(".chart-readout"), null);
  assert.deepEqual(btn.focusCalls, [{ preventScroll: true }]);
});

test("a click on the backdrop closes the dialog", async () => {
  const btn = addSection();
  initChartZoom(body, { render: drawing([]) });
  btn.click();
  await flush();
  const { dialog } = parts();
  dialog.click();
  assert.equal(dialog.open, false);
});

test("the hover tooltip moves into the dialog while it is open, hidden, and back on close", async () => {
  const btn = addSection();
  const tip = el("div", { id: "vg-tooltip-element", class: "vg-tooltip visible dark-theme" });
  body.appendChild(tip);
  initChartZoom(body, { render: drawing([]) });
  btn.click();
  await flush();
  const { dialog, close } = parts();
  assert.equal(tip.parent, dialog);
  assert.equal(tip.className, "vg-tooltip dark-theme");

  close.click();
  assert.equal(tip.parent, body);
});

test("without a tooltip yet, the dialog brings its own for vega-tooltip to find", async () => {
  const btn = addSection();
  initChartZoom(body, { render: drawing([]) });
  btn.click();
  await flush();
  const tip = findById(body, "vg-tooltip-element");
  assert.equal(tip?.parent, parts().dialog);
  assert.equal(tip?.className, "vg-tooltip");
});

test("the chart pans on a phone and scales up on a wide screen", async () => {
  const btn = addSection();
  initChartZoom(body, { render: drawing([], 760, 500) });
  btn.click();
  await flush();
  const { scroll, canvas, hint } = parts();
  const mount = canvas.querySelector(".chart-zoom-mount")!;

  resizeTo(scroll, 366, 600);
  assert.equal(mount.style.transform, "");
  assert.equal(canvas.style.width, "760px");
  assert.equal(hint.hidden, false);
  assert.match(hint.textContent, /Otočte telefon na šířku/);

  resizeTo(scroll, 1200, 600);
  assert.equal(mount.style.transform, "scale(1.2)");
  assert.equal(canvas.style.width, "912px");
  assert.equal(canvas.style.height, "600px");
  assert.equal(hint.hidden, true);
});

test("a render that finishes after the dialog closed is thrown away", async () => {
  const btn = addSection();
  const view = makeView();
  let finish: (res: RenderResult) => void = () => {};
  initChartZoom(body, { render: () => new Promise<RenderResult>((r) => (finish = r)) });
  btn.click();
  await flush();
  const { close, canvas } = parts();
  close.click();
  finish({ view });
  await flush();
  assert.equal(view.finalized, 1);
  assert.equal(canvas.children.length, 0);
});

test("a redraw (theme switch) wins over a draw still in progress", async () => {
  const btn = addSection();
  const first = makeView();
  const second = makeView();
  const finishers: Array<(res: RenderResult) => void> = [];
  const zoom = initChartZoom(body, {
    render: () => new Promise<RenderResult>((r) => finishers.push(r)),
  });
  btn.click();
  await flush();
  const done = zoom.refresh();
  finishers[1]!({ view: second });
  await done;
  finishers[0]!({ view: first });
  await flush();
  assert.equal(first.finalized, 1);
  assert.equal(second.finalized, 0);

  parts().close.click();
  assert.equal(second.finalized, 1);
});

test("a chart that cannot be drawn shows its pre-rendered picture, scaled the same way", async () => {
  const btn = addSection();
  initChartZoom(body, { render: async () => null });
  btn.click();
  await flush();
  const { scroll, canvas, status } = parts();
  const img = canvas.querySelector(".chart-zoom-fallback")!;
  assert.equal(img.getAttribute("src"), "../visualizations/svg/03-cgm-migration-youth.svg");
  assert.equal(img.getAttribute("alt"), "Přechod generací CGM senzorů");
  assert.equal(status.hidden, true);

  resizeTo(scroll, 1200, 700);
  assert.equal(canvas.querySelector(".chart-zoom-mount")!.style.transform, "scale(1.17)");
  assert.equal(canvas.style.width, "976px");
  assert.equal(canvas.style.height, "700px");
});

test("with no chart and no picture the dialog says so", async (t) => {
  const error = t.mock.method(console, "error", () => {});
  const btn = addSection({ fallback: false });
  initChartZoom(body, {
    render: async () => {
      throw new Error("offline");
    },
  });
  btn.click();
  await flush();
  const { status } = parts();
  assert.equal(status.hidden, false);
  assert.equal(status.textContent, "Graf se nepodařilo načíst.");
  assert.equal(error.mock.callCount(), 1);
});

test("a redraw while the dialog is closed does nothing", async () => {
  addSection();
  const calls: unknown[][] = [];
  const zoom = initChartZoom(body, { render: drawing(calls) });
  await zoom.refresh();
  assert.equal(calls.length, 0);
  assert.equal(body.querySelector(".chart-zoom-modal"), null);
});

test("the English page gets English labels and works without ResizeObserver", async () => {
  delete g.ResizeObserver;
  const btn = addSection({ fig: "" });
  initChartZoom(body, { isEn: true, render: drawing([]) });
  btn.click();
  await flush();
  const { title, close, scroll, hint } = parts();
  assert.equal(title.textContent, "Přechod generací CGM senzorů");
  assert.equal(close.getAttribute("aria-label"), "Close enlarged chart");
  assert.equal(scroll.getAttribute("aria-label"), "Enlarged chart: Přechod generací CGM senzorů");
  assert.match(hint.textContent, /Turn your phone sideways/);
});

test("enlarged modal offers Chart/Table switching, opens in Table mode when stage is in Table view, and exposes CSV/SVG/PNG exports", async (t) => {
  const error = t.mock.method(console, "error", () => {});
  const btn = addSection();
  const section = btn.closest(".chart-section")!;
  const stage = btn.closest(".chart-stage")!;
  stage.setAttribute("data-view", "table");

  const csvLink = el("a", {
    class: "chart-data-link",
    href: "../visualizations/data/03-cgm-migration-youth.csv",
  });
  const svgLink = el("a", { href: "../visualizations/svg/03-cgm-migration-youth.svg" });
  const pngBtn = el("button", { class: "png-btn" });
  let pngClicks = 0;
  pngBtn.addEventListener("click", () => {
    pngClicks++;
  });
  section.appendChild(el("div", { class: "chart-footer" }, [csvLink, svgLink, pngBtn]));

  const fetchedUrls: string[] = [];
  const tableData = {
    columns: ["Rok", "Počet"],
    numeric: [false, true],
    rows: [["2025", "5 193"]],
  };
  let failOnce = true;
  const fetchJson = async (url: string) => {
    fetchedUrls.push(url);
    if (failOnce) {
      failOnce = false;
      throw new Error("offline");
    }
    return tableData;
  };
  const calls: unknown[][] = [];
  const zoom = initChartZoom(body, { render: drawing(calls), fetchJson });

  btn.click();
  await flush();

  const { dialog, status, scroll } = parts();
  const toolbar = dialog.querySelector(".chart-zoom-toolbar")!;
  const tableWrap = dialog.querySelector(".chart-zoom-table")!;
  const [chartModeBtn, tableModeBtn] = dialog.querySelectorAll(".chart-view-btn");
  assert.equal(toolbar.hidden, false);
  assert.equal(scroll.hidden, true);
  assert.equal(tableWrap.hidden, false);
  assert.equal(tableModeBtn!.getAttribute("aria-pressed"), "true");
  assert.equal(status.textContent, "Tabulku se nepodařilo načíst.");
  assert.equal(error.mock.callCount(), 1);

  // Refresh while in table mode is a no-op (does not render chart on top of table).
  await zoom.refresh();
  assert.equal(calls.length, 0);

  // Switch to Chart mode, then back to Table mode (which now loads & caches the table).
  chartModeBtn!.click();
  await flush();
  assert.equal(calls.length, 1);
  assert.equal(scroll.hidden, false);
  assert.equal(tableWrap.hidden, true);

  tableModeBtn!.click();
  await flush();
  assert.equal(fetchedUrls.length, 2);
  assert.ok(fetchedUrls[1]!.endsWith("03-cgm-migration-youth.json"));
  assert.ok(tableWrap.textContent.includes("5 193"));

  // Cached hit when reopening in Table mode.
  parts().close.click();
  btn.click();
  await flush();
  assert.equal(fetchedUrls.length, 2);
  assert.ok(tableWrap.textContent.includes("5 193"));

  // Export links and PNG button forward cleanly.
  const exportLinks = dialog.querySelectorAll(".chart-zoom-export-link");
  assert.equal(
    exportLinks[0]!.getAttribute("href"),
    "../visualizations/data/03-cgm-migration-youth.csv"
  );
  assert.equal(
    exportLinks[1]!.getAttribute("href"),
    "../visualizations/svg/03-cgm-migration-youth.svg"
  );
  dialog.querySelector(".chart-zoom-export-btn")!.click();
  assert.equal(pngClicks, 1);
});
