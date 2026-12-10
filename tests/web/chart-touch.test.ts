// After Vega draws on a phone: notes pulled back inside the chart (wrapped, never cut) and a
// tap readout that replaces hover tooltips.
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { attachChartTapReadout, fitSvgTextsToViewport } from "../../docs/chart-touch.mjs";
import { el, FakeNode, installGlobals, type Rect } from "./fake-dom.ts";

let restore: () => void = () => {};
beforeEach(() => {
  restore = installGlobals();
});
afterEach(() => restore());

const box = (left: number, right: number, height = 12): Rect => ({
  left,
  right,
  width: right - left,
  height,
});

function phoneChart(texts: FakeNode[], width = 320): { mount: FakeNode; svg: FakeNode } {
  const svg = el("svg", { viewBox: "0 0 640 400" }, texts);
  svg.rect = () => box(0, width, 400);
  const mount = el("div", {}, [svg]);
  mount.clientWidth = width;
  return { mount, svg };
}

function text(
  content: string,
  attrs: Record<string, string>,
  rect: (node: FakeNode) => Rect
): FakeNode {
  const node = el("text", attrs);
  node.textContent = content;
  node.rect = rect;
  return node;
}

test("notes touching an edge move inside the chart", () => {
  const right = text("Úhrady CGM", { transform: "translate(600, 10)" }, () => box(300, 340));
  const left = text("2013", { x: "-10" }, () => box(-5, 30));
  const inside = text("2019", { x: "100" }, () => box(50, 80));
  const { mount } = phoneChart([
    right,
    left,
    inside,
    text("  ", {}, () => box(0, 400)),
    text("skrytý", {}, () => box(0, 0, 0)),
  ]);
  fitSvgTextsToViewport(mount);
  assert.equal(right.getAttribute("transform"), "translate(556,10)");
  assert.equal(left.getAttribute("x"), "4");
  assert.equal(inside.getAttribute("x"), "100");
});

test("a note still wider than the chart wraps into lines instead of ending in …", () => {
  const long = text("Průměr všech krajů v roce 2025", { x: "5" }, (n) =>
    n.querySelector("tspan") ? box(310, 330, 30) : box(-10, 330)
  );
  const { mount } = phoneChart([long]);
  fitSvgTextsToViewport(mount);
  const spans = long.querySelectorAll("tspan");
  assert.ok(spans.length >= 2);
  assert.equal(spans.map((s) => s.textContent).join(" "), "Průměr všech krajů v roce 2025");
  assert.equal(spans[0]!.getAttribute("dy"), null);
  assert.equal(spans[1]!.getAttribute("dy"), "1.2em");
  assert.equal(spans[0]!.getAttribute("x"), "29");
  assert.equal(long.getAttribute("x"), "5", "pulled back in after wrapping");

  const already = el("text", { x: "0" }, [el("tspan")]);
  already.children[0]!.textContent = "Už zalomený dlouhý popisek grafu";
  already.rect = () => box(-10, 330);
  fitSvgTextsToViewport(phoneChart([already]).mount);
  assert.equal(already.querySelectorAll("tspan").length, 1);
});

test("desktops and empty mounts are left alone", () => {
  const t = text("2013", { x: "-10" }, () => box(-5, 30));
  const wide = phoneChart([t], 800);
  fitSvgTextsToViewport(wide.mount);
  fitSvgTextsToViewport(null);
  fitSvgTextsToViewport(Object.assign(el("div"), { clientWidth: 320 }));
  const hidden = phoneChart([t]);
  hidden.svg.rect = () => box(0, 0);
  fitSvgTextsToViewport(hidden.mount);
  const noViewBox = phoneChart([t]);
  noViewBox.svg.attrs.delete("viewBox");
  fitSvgTextsToViewport(noViewBox.mount);
  assert.equal(t.getAttribute("x"), "-3", "only the chart without a viewBox moved it, 1:1");
});

function stageWithChart(): { stage: FakeNode; mount: FakeNode } {
  const mount = el("div");
  const stage = el("div", { class: "chart-stage" }, [mount]);
  return { stage, mount };
}

function fakeView(): { view: object; tap: (item: unknown) => void } {
  let handler: (event: unknown, item: unknown) => void = () => {};
  return {
    view: { addEventListener: (_type: string, fn: typeof handler) => (handler = fn) },
    tap: (item) => handler({}, item),
  };
}

test("a tap shows the tapped values in a strip with a close button", () => {
  const { stage, mount } = stageWithChart();
  const { view, tap } = fakeView();
  attachChartTapReadout(mount, view);
  const strip = stage.querySelector(".chart-readout")!;
  assert.equal(stage.children[0], strip, "strip sits above the chart");
  assert.equal(strip.hidden, true);
  assert.equal(strip.getAttribute("role"), "status");

  tap({ tooltip: { Kraj: "Praha", Počet: 12, prázdné: " ", chybí: null } });
  assert.equal(strip.hidden, false);
  const items = strip.querySelectorAll(".chart-readout-item");
  assert.deepEqual(
    items.map((i) => i.textContent),
    ["Kraj: Praha", "Počet: 12"]
  );
  const close = strip.querySelector(".chart-readout-close")!;
  assert.equal(close.getAttribute("aria-label"), "Zavřít detail vybraného bodu");
  close.click();
  assert.equal(strip.hidden, true);
  assert.equal(strip.children.length, 0);
});

test("text tooltips, raw data and empty taps", () => {
  const { stage, mount } = stageWithChart();
  const { view, tap } = fakeView();
  attachChartTapReadout(mount, view, { isEn: true });
  attachChartTapReadout(mount, view, { isEn: true });
  assert.equal(stage.querySelectorAll(".chart-readout").length, 1, "one strip per chart");
  const strip = stage.querySelector(".chart-readout")!;

  tap({ tooltip: "  Praha 12  " });
  assert.equal(strip.querySelector(".chart-readout-item")!.textContent, "Praha 12");
  assert.equal(strip.querySelector("strong"), null);
  assert.equal(
    strip.querySelector(".chart-readout-close")!.getAttribute("aria-label"),
    "Close selected data point"
  );

  tap({
    datum: {
      _vgsid_: 1,
      id: "CZ010",
      geometry: {},
      name: "Praha",
      a: 1,
      b: 2,
      c: 3,
      d: 4,
      e: 5,
      f: 6,
    },
  });
  assert.deepEqual(
    strip.querySelectorAll(".chart-readout-item").map((i) => i.textContent),
    ["name: Praha", "a: 1", "b: 2", "c: 3", "d: 4"]
  );

  tap({});
  tap({ tooltip: " " });
  tap(null);
  assert.equal(
    strip.querySelectorAll(".chart-readout-item").length,
    5,
    "an empty tap keeps the last readout"
  );
});

test("no readout without a view that can listen or a chart stage", () => {
  const { stage, mount } = stageWithChart();
  attachChartTapReadout(mount, {});
  attachChartTapReadout(null, fakeView().view);
  attachChartTapReadout(el("div"), fakeView().view);
  assert.equal(stage.querySelector(".chart-readout"), null);
});
