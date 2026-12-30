// Draws the page's Vega-Lite charts in CSP-safe AST mode (vega-interpreter, zero unsafe-eval) and
// keeps each drawn view, so tabs, zoom and PNG work with the same chart.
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
import { resolveSpecForStrictCsp } from "./chart-spec-data.mjs";
import { isDarkTheme } from "./mobile-shell.mjs";
import { IS_EN, LOCALE, ROOT_PREFIX } from "./page-env.mjs";

export const PUBLICATION_FONT =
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

export function createChartEmbedder() {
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

  // Redraws a mounted chart after its width or the theme changed; a hidden one has no width yet.
  function redrawChart(el, { force, dark }) {
    const mount = document.querySelector(el);
    const id = el.slice(1);
    const curW = mount ? Math.round(mount.clientWidth) : 0;
    const prevMeta = chartMountedMeta.get(id);
    if (!mount || curW <= 0) return;
    if (!force && prevMeta && Math.abs(prevMeta.width - curW) < 12 && prevMeta.dark === dark) {
      return;
    }
    const spec = chartFullSpecs.get(id);
    if (spec) {
      embedChartSpec(el, spec).catch((err) => console.error(err));
    }
  }

  return {
    charts,
    embedOpts,
    chartViews,
    chartFullSpecs,
    ensureChartMounted,
    renderZoomedChart,
    redrawChart,
  };
}
