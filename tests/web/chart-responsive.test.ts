// Phone and dark-mode chart adjustments are pure spec rewrites; these pin what a 320–375 px
// reader gets (11 px text, wrapped notes, no labels on top of each other) without a browser.
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import {
  adaptChartSpecForViewport,
  buildVegaEmbedOpts,
  concatOverflowPx,
  growRowsAfterRender,
  labelChartSvg,
  narrowConcatPanels,
} from "../../docs/chart-responsive.mjs";
import { ON_FILL } from "../../docs/chart-palette.mjs";
import { el } from "./fake-dom.ts";

const YEARS = [2013, 2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025];

test("desktop keeps the spec, drops the title and fills the container", () => {
  const spec = {
    title: "Obr. 1",
    mark: "line",
    encoding: { x: { field: "year", type: "quantitative" } },
  };
  const out = adaptChartSpecForViewport(spec, 1024);
  assert.equal(out.title, undefined);
  assert.equal(out.width, "container");
  assert.equal(out.autosize, undefined);
  assert.equal(out.encoding.x.axis, undefined);
  assert.equal(spec.title, "Obr. 1", "the source spec is never edited");
});

test("a value after the longest bar gets room on every screen", () => {
  const spec = {
    layer: [
      { mark: "bar", encoding: { x: { type: "quantitative", scale: { padding: 10 } } } },
      { mark: { type: "text", align: "left" }, encoding: { x: { type: "quantitative" } } },
    ],
  };
  assert.equal(adaptChartSpecForViewport(spec, 1200).layer[0].encoding.x.scale.padding, 48);
  const noLabel = {
    layer: [{ mark: "bar", encoding: { x: { type: "quantitative", scale: { padding: 10 } } } }],
  };
  assert.equal(adaptChartSpecForViewport(noLabel, 1200).layer[0].encoding.x.scale.padding, 10);
});

test("phone notes move and wrap where the spec says, other notes stay", () => {
  const spec = {
    layer: [
      {
        data: {
          values: [
            { year: 2019, y: 99, compactWrap: 10, label: "Úhrady CGM (2019)" },
            { year: 2022, y: 64, compactY: 40, label: ["2022 (n = 754,", "důvod neuveden)"] },
            { year: 2015, y: 10, compactWrap: 30, label: "krátká" },
            { year: 2016, y: 20, label: "beze změny" },
          ],
        },
        mark: { type: "text", fontSize: 10 },
        encoding: { x: { field: "year", type: "ordinal" } },
      },
    ],
  };
  const [cgm, n2022, short, plain] = adaptChartSpecForViewport(spec, 375).layer[0].data.values;
  assert.deepEqual(cgm.label, ["Úhrady CGM", "(2019)"]);
  assert.equal(cgm.y, 99);
  assert.equal(n2022.y, 40);
  assert.deepEqual(
    n2022.label,
    ["2022 (n = 754,", "důvod neuveden)"],
    "compactY alone keeps the lines"
  );
  assert.equal(short.label, "krátká");
  assert.deepEqual(plain, { year: 2016, y: 20, label: "beze změny" });
  assert.equal(adaptChartSpecForViewport(spec, 375).layer[0].mark.fontSize, 11);
  assert.equal(
    adaptChartSpecForViewport(spec, 900).layer[0].data.values[0].label,
    "Úhrady CGM (2019)"
  );
});

test("named map labels stack into two lines on phones only", () => {
  const spec = {
    usermeta: { compactStackLabels: ["youth_lbl"] },
    transform: [
      { calculate: "datum.abbr + ' ' + format(datum.v, '.0f')", as: "youth_lbl" },
      { calculate: "datum.abbr + ' ' + datum.x", as: "other" },
    ],
    mark: "geoshape",
  };
  const out = adaptChartSpecForViewport(spec, 320);
  assert.equal(out.transform[0].calculate, "[datum.abbr, format(datum.v, '.0f')]");
  assert.equal(out.transform[1].calculate, "datum.abbr + ' ' + datum.x");
  assert.equal(
    adaptChartSpecForViewport(spec, 800).transform[0].calculate,
    spec.transform[0]!.calculate
  );
});

test("average labels pinned low stack their words and lift by the added lines", () => {
  const spec = {
    layer: [
      {
        mark: { type: "text", dy: 150 },
        encoding: {},
        transform: [{ calculate: "'Průměr všech krajů: ' + format(datum.v, '.1f')", as: "t" }],
      },
    ],
  };
  const layer = adaptChartSpecForViewport(spec, 360).layer[0];
  assert.equal(
    layer.transform[0].calculate,
    "['Průměr', 'všech', 'krajů:', format(datum.v, '.1f')]"
  );
  assert.equal(layer.mark.dy, 150 - 12 * 3);
});

test("other phone label rewrites: bar units, thin shares, callouts, child counts", () => {
  const spec = {
    layer: [
      {
        mark: { type: "text", color: "#FFFFFF" },
        encoding: {},
        transform: [{ calculate: "format(datum.v, '.1f') + ' mld.'", as: "a" }],
      },
      { mark: { type: "text" }, encoding: {}, transform: [{ filter: "datum.share >= 0.07" }] },
      {
        mark: { type: "text" },
        encoding: {},
        transform: [{ calculate: "'Reálně: ' + datum.v", as: "real_callout" }],
      },
      {
        mark: { type: "text" },
        encoding: {},
        transform: [{ calculate: "datum.n + ' (děti ' + datum.k + ')'", as: "strict_label" }],
      },
      { mark: { type: "text", align: "left", dy: -14, dx: -18 }, encoding: {}, transform: [] },
    ],
  };
  const [bar, share, callout, strict, lifted] = adaptChartSpecForViewport(spec, 375).layer;
  assert.equal(bar.transform[0].calculate, "format(datum.v, '.1f')");
  assert.equal(share.transform[0].filter, "datum.share >= 0.1");
  assert.equal(callout.transform[0].calculate, "['Reálně', datum.v]");
  assert.equal(strict.transform[0].calculate, "[datum.n, '(děti ' + datum.k + ')']");
  assert.equal(lifted.mark.dy, -30);
});

test("legends move under the plot in one column with at least 11 px text", () => {
  const spec = {
    mark: "line",
    encoding: {
      color: { field: "s", type: "nominal", legend: { labelFontSize: 9, titleFontSize: 10 } },
      size: { field: "n", type: "quantitative", legend: {} },
      shape: { field: "k", type: "nominal", legend: null },
    },
  };
  const enc = adaptChartSpecForViewport(spec, 375).encoding;
  assert.equal(enc.color.legend.orient, "bottom");
  assert.equal(enc.color.legend.columns, 1);
  assert.equal(enc.color.legend.labelFontSize, 11);
  assert.equal(enc.color.legend.titleFontSize, 11);
  assert.match(enc.color.legend.labelExpr, /^wrapLabel\(datum\.label, \d+\)$/);
  assert.equal(enc.size.legend.direction, "horizontal");
  assert.equal(enc.shape.legend, null);
});

test("a stroke legend on the same field moves with the color legend, so they stay one legend", () => {
  const legend = { orient: "top", direction: "horizontal" };
  const spec = {
    mark: "bar",
    encoding: {
      color: { field: "rok", type: "ordinal", legend },
      stroke: { field: "rok", type: "ordinal", legend },
    },
  };
  const enc = adaptChartSpecForViewport(spec, 360).encoding;
  assert.deepEqual(enc.stroke.legend, enc.color.legend);
  assert.equal(enc.stroke.legend.orient, "bottom");
});

test("phone axes: wrapped category names, thinned years and values, rotated headers", () => {
  const bars = {
    height: 40,
    mark: "bar",
    encoding: {
      y: { field: "kraj", type: "nominal", sort: ["Hlavní město Praha", "Královéhradecký kraj"] },
      x: {
        field: "v",
        type: "quantitative",
        title: "Počet lidí s diabetem 1. typu na 100 000 obyvatel",
        axis: { values: [0, 1, 2, 3, 4, 5, 6] },
      },
    },
  };
  const out = adaptChartSpecForViewport(bars, 320);
  assert.equal(out.encoding.y.axis.labelFontSize, 11);
  assert.match(out.encoding.y.axis.labelExpr, /^wrapLabel/);
  assert.ok(out.height > 40, "rows grow for wrapped names");
  assert.ok(out.usermeta.wrapRowsChars > 0);
  assert.ok(Array.isArray(out.encoding.x.title));
  assert.equal(out.encoding.x.axis.tickCount, 4);
  assert.ok(out.encoding.x.axis.values.length <= 5);
  assert.deepEqual(out.autosize, { type: "fit-x", contains: "padding" });

  const years = {
    mark: "line",
    encoding: { x: { field: "year", type: "ordinal", scale: { domain: YEARS }, axis: {} } },
  };
  const yx = adaptChartSpecForViewport(years, 320).encoding.x.axis;
  assert.equal(yx.labelOverlap, "greedy");
  assert.equal(yx.values.length, 5);
  assert.equal(yx.values.at(-1), 2025);
  const listed = { mark: "line", encoding: { x: { type: "ordinal", axis: { values: YEARS } } } };
  assert.ok(adaptChartSpecForViewport(listed, 400).encoding.x.axis.values.length <= 6);

  const heat = {
    mark: "rect",
    encoding: {
      x: { field: "m", type: "nominal", sort: ["a", "b", "c", "d", "e"], axis: { orient: "top" } },
    },
  };
  const hx = adaptChartSpecForViewport(heat, 375).encoding.x.axis;
  assert.equal(hx.labelAngle, -90);
  assert.equal(hx.labelAlign, "left");
});

test("overlay layers without their own x axis are left alone", () => {
  const spec = {
    layer: [
      {
        mark: "line",
        encoding: { x: { field: "year", type: "quantitative", axis: { title: "Rok" } } },
      },
      { mark: "rule", encoding: { x: { field: "year", type: "quantitative" } } },
    ],
  };
  const [line, rule] = adaptChartSpecForViewport(spec, 375).layer;
  assert.equal(line.encoding.x.axis.titleFontSize, 11);
  assert.equal(rule.encoding.x.axis, undefined);
});

test("average labels move to the top strip when the spec asks", () => {
  const spec = {
    usermeta: { compactRefLabels: "top" },
    layer: [
      { mark: { type: "text", dy: 120 }, encoding: { x: { datum: 5 } } },
      { mark: { type: "text", dy: 120 }, encoding: { y: { field: "v" } } },
      { mark: "point" },
    ],
  };
  const [ref, keep] = adaptChartSpecForViewport(spec, 360).layer;
  assert.equal(ref.mark.dy, 2);
  assert.equal(ref.mark.baseline, "top");
  assert.deepEqual(ref.encoding.y, { value: 0 });
  assert.equal(keep.mark.dy, 120);
});

test("white map labels get a dark halo layer underneath on phones", () => {
  const spec = {
    vconcat: [
      {
        title: "Podíl mladých lidí s diabetem 1. typu podle krajů v roce 2025",
        projection: { type: "mercator" },
        layer: [
          { mark: { type: "geoshape", stroke: "#ffffff" } },
          { mark: { type: "text", color: "#FFFFFF" }, encoding: { text: { field: "t" } } },
          { mark: { type: "text", color: "#0f172a" } },
        ],
      },
      { title: { text: "Krátký titulek" }, mark: "bar", encoding: { y: { type: "nominal" } } },
      { mark: "line" },
    ],
  };
  const out = adaptChartSpecForViewport(spec, 320);
  const [map, bars, line] = out.vconcat;
  assert.equal(map.layer.length, 4);
  assert.equal(map.layer[1].mark.stroke, ON_FILL.dark);
  assert.equal(map.layer[1].encoding.tooltip, null);
  assert.equal(map.layer[2].mark.color, "#FFFFFF");
  assert.ok(Array.isArray(map.title.text), "long panel titles wrap");
  assert.equal(map.width, 302);
  assert.equal(map.height, 181);
  assert.equal(out.spacing, 24);
  assert.equal(bars.title.lineHeight, 15);
  assert.ok(bars.width >= 110);
  assert.equal(line.width, 320 - 86);

  const desk = adaptChartSpecForViewport(spec, 1200);
  assert.equal(desk.vconcat[0].layer.length, 3);
  assert.equal(desk.vconcat[0].title, spec.vconcat[0]!.title);
  assert.equal(desk.vconcat[0].width, 580);
});

test("stacked panels with short row labels use the width that long names would need", () => {
  const panel = { mark: "point", encoding: { y: { type: "nominal" } } };
  const wide = { usermeta: { shortRowLabels: true }, vconcat: [panel, panel] };
  assert.equal(adaptChartSpecForViewport(wide, 320).vconcat[0].width, 320 - 84);
  assert.equal(adaptChartSpecForViewport(wide, 800).vconcat[1].width, 800 - 84);
  assert.equal(adaptChartSpecForViewport({ vconcat: [panel] }, 800).vconcat[0].width, 580);
});

test("map labels that switch ink with the fill get the switched ink as halo", () => {
  const cond = { test: "contrast(scale('c', datum.v), '#ffffff') >= 4.5", value: "#ffffff" };
  const spec = {
    projection: { type: "mercator" },
    layer: [
      { mark: { type: "geoshape" } },
      { mark: { type: "text" }, encoding: { color: { condition: cond, value: ON_FILL.dark } } },
      { mark: { type: "text" }, encoding: { color: { condition: [cond], value: ON_FILL.dark } } },
      { mark: { type: "text" }, encoding: { color: { condition: cond, value: "#e9f0f2" } } },
      { mark: "text" },
    ],
  };
  const out = adaptChartSpecForViewport(spec, 320);
  assert.equal(out.layer.length, 6, "only the label with two on-fill inks gets a halo");
  const [, halo, label] = out.layer;
  assert.deepEqual(halo.encoding.color, {
    condition: { ...cond, value: ON_FILL.dark },
    value: "#ffffff",
  });
  assert.deepEqual(halo.encoding.stroke, halo.encoding.color);
  assert.equal(halo.encoding.tooltip, null);
  assert.equal(halo.mark.strokeWidth, 2.5);
  assert.deepEqual(label.encoding.color, spec.layer[1]!.encoding!.color);
});

test("dark mode gives each palette colour its dark step and leaves the rest alone", () => {
  const spec = {
    title: { text: "x" },
    config: {
      axis: { labelColor: "#475569", labelFont: "Inter" },
      legend: { titleColor: "#111827" },
    },
    data: { values: [{ hex: "#0072b2" }] },
    layer: [
      {
        title: { text: "a", color: "#334155" },
        mark: { type: "text", color: "#475569", fill: "#64748b", stroke: "#111827" },
      },
      { mark: { type: "rect", color: "#E2E8F0" } },
      {
        mark: { type: "geoshape", stroke: "#FAF9F6" },
        encoding: { color: { scale: { range: ["#0072b2", "#f5f4ef", "#b45309"] } } },
      },
      {
        mark: "line",
        encoding: {
          color: { scale: { range: ["#0072B2", "#b45309", "#a8adb4", "#123456", 3] } },
        },
      },
      { mark: { type: "text", color: "#ffffff" } },
    ],
  };
  const out = adaptChartSpecForViewport(spec, 1024, { isDark: true });
  const [text, band, map, line, onFill] = out.layer;
  assert.equal(text.title.color, "#c0ced5");
  assert.deepEqual(
    [text.mark.color, text.mark.fill, text.mark.stroke],
    ["#a4b5be", "#8fa4af", "#e9f0f2"]
  );
  assert.deepEqual(band.mark, { type: "rect", color: "#2f3d4b" });
  assert.equal(map.mark.stroke, "#132028");
  assert.deepEqual(map.encoding.color.scale.range, ["#0072b2", "#f5f4ef", "#b45309"]);
  assert.deepEqual(line.encoding.color.scale.range, [
    "#3d9ee0",
    "#e07f2c",
    "#5b656c",
    "#123456",
    3,
  ]);
  assert.equal(onFill.mark.color, "#ffffff", "label ink on a fill is chosen by the fill");
  assert.deepEqual(out.data, spec.data, "rows are data, not colours");
  assert.equal(out.config.axis.labelColor, "#a4b5be");
  assert.equal(out.config.axis.labelFont, "Inter");
  assert.equal(out.config.legend.titleColor, "#e9f0f2");
  assert.equal(
    (spec.layer[1]!.mark as { color: string }).color,
    "#E2E8F0",
    "the source spec stays light"
  );
});

test("a horizontal concat keeps its own widths", () => {
  const out = adaptChartSpecForViewport({ hconcat: [{ mark: "bar" }, { mark: "bar" }] }, 0);
  assert.equal(out.width, undefined);
});

test("rows grow after render when the data brings longer category names", async () => {
  let height = 100;
  let runs = 0;
  const view = (domain: string[]) => ({
    scale: () => ({ bandwidth: () => 10, domain: () => domain }),
    height: (h?: number) => (h === undefined ? height : (height = h)),
    runAsync: async () => {
      runs += 1;
    },
  });
  const spec = { usermeta: { wrapRowsChars: 10 } };
  const long = ["Moravskoslezský kraj a okolí", "Praha", "Brno", "Ostrava", "Plzeň", "Liberec"];
  assert.equal(await growRowsAfterRender(view(long), spec), true);
  assert.equal(height, 6 * (3 * 13 + 10));
  assert.equal(runs, 1);
  assert.equal(await growRowsAfterRender(view(["a"]), spec), false);
  assert.equal(await growRowsAfterRender(view(long), {}), false);
  assert.equal(await growRowsAfterRender(null, spec), false);
  const throwing = {
    scale: () => {
      throw new Error("no y");
    },
  };
  assert.equal(await growRowsAfterRender(throwing, spec), false);
  assert.equal(await growRowsAfterRender({ scale: () => ({}) }, spec), false);
});

test("stacked panels narrow by the pixels they stick out on a phone or tablet", () => {
  const view = (width: string) => ({
    container: () => ({ querySelector: () => ({ getAttribute: () => width }) }),
  });
  const spec = { vconcat: [{ width: 300 }, { width: 120 }, { mark: "line" }] };
  assert.equal(concatOverflowPx(view("350"), spec, 320), 34);
  assert.equal(concatOverflowPx(view("300"), spec, 320), 0);
  assert.equal(concatOverflowPx(view("678"), spec, 674), 8, "tablets are corrected too");
  assert.equal(
    concatOverflowPx(view("900"), spec, 914),
    0,
    "a desktop chart that fits stays as it is"
  );
  assert.equal(concatOverflowPx(view("900"), { mark: "bar" }, 320), 0);
  assert.equal(concatOverflowPx(null, spec, 320), 0);
  const narrowed = narrowConcatPanels(spec, 34);
  assert.deepEqual(
    narrowed.vconcat.map((p: { width?: number }) => p.width),
    [266, 100, undefined]
  );
  assert.equal(spec.vconcat[0]!.width, 300);
});

test("embed options follow the colour scheme and the CSP-safe interpreter", () => {
  const light = buildVegaEmbedOpts({ font: "Inter" });
  assert.equal(
    light.config.title.font,
    "Inter",
    "panel titles stay sans like the rest of the chart"
  );
  assert.equal(light.config.title.color, "#111827");
  assert.equal(light.ast, false);
  assert.equal("expr" in light, false);
  const interp = {};
  const dark = buildVegaEmbedOpts({ isDark: true, expressionInterpreter: interp });
  assert.equal(dark.config.axis.labelColor, "#c0ced5");
  assert.equal(dark.config.axis.gridColor, "#253844");
  assert.equal(dark.config.range.category[0], "#3d9ee0");
  assert.equal(light.config.range.category[0], "#0072b2");
  assert.equal("axisQuantitative" in dark.config, false, "solid grid, no dashes");
  assert.equal(dark.ast, true);
  assert.equal(dark.expr, interp);
});

test("every drawn chart is one image named by its spec on both pages (#60)", async () => {
  const root = path.resolve(import.meta.dirname, "..", "..");
  let checked = 0;
  for (const dir of ["visualizations", "visualizations/en"]) {
    for (const name of await readdir(path.join(root, dir))) {
      if (!name.endsWith(".vl.json")) continue;
      const spec = JSON.parse(await readFile(path.join(root, dir, name), "utf8"));
      const svg = el("svg");
      labelChartSvg(el("div", {}, [svg]), spec);
      assert.equal(svg.getAttribute("role"), "img", `${dir}/${name}: role`);
      assert.equal(svg.getAttribute("aria-label"), spec.description.trim(), `${dir}/${name}`);
      checked += 1;
    }
  }
  assert.ok(checked >= 40, `expected CS and EN specs, found ${checked}`);
});

test("a chart without a drawing or a description is left unnamed", () => {
  const svg = el("svg");
  labelChartSvg(el("div", {}, [svg]), { description: "   " });
  labelChartSvg(el("div", {}, [svg]), {});
  assert.equal(svg.getAttribute("role"), null);
  assert.doesNotThrow(() => labelChartSvg(el("div"), { description: "Graf" }));
  assert.doesNotThrow(() => labelChartSvg(null, null));
});
