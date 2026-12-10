// Responsive Vega-Lite spec adapter and dark-mode theme builder.
// Clones specs immutably so full-resolution desktop specs stay intact for 2x PNG export.
export { attachChartTapReadout, fitSvgTextsToViewport } from "./chart-touch.mjs";

const DARK_INK_SWAP = new Map([
  ["#111827", "#e9f0f2"],
  ["#1e293b", "#dce6eb"],
  ["#16181d", "#e9f0f2"],
  ["#1f2937", "#dce6eb"],
  ["#334155", "#c0ced5"],
  ["#374151", "#c0ced5"],
  ["#475569", "#a4b5be"],
  ["#4b5563", "#a4b5be"],
  ["#5d6470", "#98acb6"],
  ["#64748b", "#8fa4af"],
  ["#0f766e", "#52ccb3"],
  ["#0072b2", "#56b4e9"],
  ["#b45309", "#f6ad55"],
  ["#b8336a", "#f472b6"],
]);

function deepClone(obj) {
  if (typeof structuredClone === "function") return structuredClone(obj);
  return JSON.parse(JSON.stringify(obj));
}

function wrapLines(text, maxChars) {
  if (typeof text !== "string" || text.length <= maxChars) return text;
  const words = text.split(/\s+/);
  const lines = [];
  let cur = "";
  for (const w of words) {
    if (!cur) cur = w;
    else if (cur.length + 1 + w.length <= maxChars) cur = `${cur} ${w}`;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines.length > 1 ? lines : text;
}

function thinValues(values, maxTicks) {
  if (!Array.isArray(values) || values.length <= maxTicks) return values;
  const out = [];
  const step = Math.ceil((values.length - 1) / Math.max(2, maxTicks - 1));
  for (let i = 0; i < values.length; i += step) {
    out.push(values[i]);
  }
  const last = values[values.length - 1];
  if (out[out.length - 1] !== last) {
    if (out.length >= maxTicks) out[out.length - 1] = last;
    else out.push(last);
  }
  return out;
}

function hasNominalY(node) {
  if (!node || typeof node !== "object") return false;
  const yType = node.encoding?.y?.type;
  if (yType === "nominal" || yType === "ordinal") return true;
  if (Array.isArray(node.layer)) {
    return node.layer.some((l) => hasNominalY(l));
  }
  return false;
}

function isMapNode(node) {
  if (!node || typeof node !== "object") return false;
  if (node.projection) return true;
  if (Array.isArray(node.layer)) {
    return node.layer.some((l) => l.mark === "geoshape" || l.mark?.type === "geoshape");
  }
  return false;
}

function adaptDarkMark(node) {
  if (!node || typeof node !== "object") return;
  if (node.title && typeof node.title === "object") {
    if (typeof node.title.color === "string") {
      const mapped = DARK_INK_SWAP.get(node.title.color.toLowerCase());
      if (mapped) node.title.color = mapped;
    } else {
      node.title.color = "#e9f0f2";
    }
  }
  const mark = node.mark;
  if (mark && typeof mark === "object") {
    const mType = mark.type;
    if (mType === "geoshape" && typeof mark.stroke === "string") {
      if (mark.stroke.toLowerCase() === "#ffffff" || mark.stroke.toLowerCase() === "#faf9f6") {
        mark.stroke = "#0b141a";
      }
    }
    // Light highlight bands (e.g. 2020-21) would glare on the dark canvas and hide the lines under them.
    if (
      mType === "rect" &&
      typeof mark.color === "string" &&
      mark.color.toLowerCase() === "#e2e8f0"
    ) {
      node.mark = { ...mark, color: "#64748b", opacity: 0.35 };
    }
    if (mType === "text" || mType === "rule" || mType === "line" || mType === "point") {
      // Keep dark ink inside light choropleth polygons (#0f172a), but invert outside Prague callout labels in dark mode.
      const isPragueCallout =
        Array.isArray(node.transform) &&
        node.transform.some(
          (t) => typeof t?.filter === "string" && t.filter.includes("=== 'CZ010'")
        );
      if (
        isPragueCallout &&
        typeof mark.color === "string" &&
        mark.color.toLowerCase() === "#0f172a"
      ) {
        mark.color = "#e9f0f2";
      }
      if (typeof mark.color === "string") {
        const mapped = DARK_INK_SWAP.get(mark.color.toLowerCase());
        if (mapped) mark.color = mapped;
      }
      if (typeof mark.fill === "string") {
        const mapped = DARK_INK_SWAP.get(mark.fill.toLowerCase());
        if (mapped) mark.fill = mapped;
      }
      if (typeof mark.stroke === "string") {
        const mapped = DARK_INK_SWAP.get(mark.stroke.toLowerCase());
        if (mapped) mark.stroke = mapped;
      }
    }
  }
}

function swapConfigInk(cfg) {
  for (const [k, v] of Object.entries(cfg)) {
    if (typeof v === "string") {
      const mapped = DARK_INK_SWAP.get(v.toLowerCase());
      if (mapped && /color$/i.test(k)) cfg[k] = mapped;
    } else if (v && typeof v === "object") swapConfigInk(v);
  }
}

// Phone-only fixes for labels that are wider than the shape they sit on. Edited on the clone only,
// so desktop specs and the 2x PNG export keep their full labels (units stay in the axis title).
function shortenCompactLabels(node) {
  const mark = node.mark;
  const markType = typeof mark === "object" ? mark.type : mark;
  // Chart 18 hidden-years note sits on the 0-4 line at phone width; lift it into the empty band above.
  const note = node.data?.values;
  if (
    markType === "text" &&
    Array.isArray(note) &&
    note.length === 1 &&
    note[0].year === 2018 &&
    note[0].y === 82
  ) {
    node.data = { ...node.data, values: [{ ...note[0], y: 96 }] };
  }
  if (markType !== "text" || !Array.isArray(node.transform)) return;
  const inBar = typeof mark === "object" && String(mark.color).toLowerCase() === "#ffffff";
  const inAvgLabel = typeof mark === "object" && mark.align === "right" && mark.dy === 175;
  node.transform = node.transform.map((t) => {
    if (inBar && typeof t?.calculate === "string") {
      return { ...t, calculate: t.calculate.replace(/ \+ ' mld\.'/, "") };
    }
    // Segments under 10 % are too narrow for a printed percentage on a 375 px screen.
    if (typeof t?.filter === "string" && /datum\.share >= 0\.07/.test(t.filter)) {
      return { ...t, filter: t.filter.replace("datum.share >= 0.07", "datum.share >= 0.1") };
    }
    // Two-line callout, lifted above the first marker, so it clears the rising line and the last total.
    if (t?.as === "real_callout" && typeof t.calculate === "string") {
      return { ...t, calculate: `[${t.calculate.replace(/: ' \+ /, "', ")}]` };
    }
    // The long right-aligned average label runs over the y-axis names: split it after the colon.
    if (inAvgLabel && t?.as === "label" && typeof t.calculate === "string") {
      return { ...t, calculate: `[${t.calculate.replace(/: ' \+ /, ":', ")}]` };
    }
    // Bar-end total plus child count is too wide for the space right of the bar: break before the bracket and before the age group.
    if (t?.as === "strict_label" && typeof t.calculate === "string") {
      return {
        ...t,
        calculate: `[${t.calculate.replace(/ \+ ' \(/, ", '(").replace(/ \+ ' (děti|youth) /, ", '$1 ")}]`,
      };
    }
    return t;
  });
  if (inAvgLabel) node.mark = { ...mark, dy: mark.dy - 10 };
  if (typeof mark === "object" && mark.align === "left" && mark.dy === -14 && mark.dx === -18) {
    node.mark = { ...mark, dy: -30 };
  }
}

function adaptNodeEncoding(
  node,
  { isCompact, isDark, mountWidth, yLabelLimit, plotAvail, inLayer = false }
) {
  if (!node || typeof node !== "object") return;
  if (isDark) adaptDarkMark(node);

  const enc = node.encoding;
  if (enc && typeof enc === "object") {
    // Dark-mode neutral stroke/color scales inside lines/bars where slate grays blend into dark canvas.
    if (isDark && enc.color?.scale?.range && Array.isArray(enc.color.scale.range)) {
      enc.color.scale.range = enc.color.scale.range.map((c) => {
        if (typeof c !== "string") return c;
        const low = c.toLowerCase();
        if (low === "#334155" || low === "#475569") return "#94a3b8";
        if (low === "#1f2937" || low === "#111827" || low === "#1e293b") return "#cbd5e1";
        return c;
      });
    }

    if (isCompact) {
      // Move legends below chart in 1 clean column so plot keeps full width on phones.
      for (const ch of ["color", "strokeDash", "shape", "size", "fill", "opacity"]) {
        const channel = enc[ch];
        if (!channel || typeof channel !== "object" || channel.legend === null) continue;
        if (channel.legend && typeof channel.legend === "object") {
          if (channel.type === "quantitative") {
            channel.legend = {
              ...channel.legend,
              orient: "bottom",
              direction: "horizontal",
              gradientLength: Math.max(110, Math.min(220, mountWidth - 76)),
              titleLimit: Math.max(140, mountWidth - 38),
            };
          } else {
            channel.legend = {
              ...channel.legend,
              orient: "bottom",
              direction: "vertical",
              columns: 1,
              // Vega pushes a label that ends past the plot width back over its swatch, so cap it there.
              labelLimit: Math.max(100, Math.min(mountWidth - 44, plotAvail - 24)),
              titleLimit: Math.max(140, mountWidth - 44),
            };
          }
        }
      }

      // Bound horizontal bar / dot-plot Y labels so bars stay legible on 320-430px screens.
      if (enc.y && (enc.y.type === "nominal" || enc.y.type === "ordinal")) {
        enc.y.axis = {
          ...(enc.y.axis && typeof enc.y.axis === "object" ? enc.y.axis : {}),
          labelLimit: yLabelLimit,
          labelFontSize: 10.5,
        };
      }

      // Thin dense X axes and wrap long X-axis titles into short lines so nothing clips sideways.
      // Only modify x.axis on layers that already declare an axis (or non-layered specs) so sibling
      // overlay layers never emit Vega-Lite "Conflicting axis property" warnings.
      if (enc.x && enc.x.axis !== null) {
        const hasOwnAxis = Boolean(enc.x.axis && typeof enc.x.axis === "object");
        const hasTitle = typeof enc.x.title === "string" || typeof enc.x.axis?.title === "string";
        if (hasOwnAxis || hasTitle || !inLayer) {
          const ax = hasOwnAxis ? { ...enc.x.axis } : {};
          const titleChars = Math.max(18, Math.floor(Math.max(130, plotAvail) / 6.8));
          if (typeof enc.x.title === "string" && enc.x.title.length > titleChars) {
            enc.x.title = wrapLines(enc.x.title, titleChars);
          }
          if (typeof ax.title === "string" && ax.title.length > titleChars) {
            ax.title = wrapLines(ax.title, titleChars);
          }
          if (hasTitle || hasOwnAxis) {
            ax.titleLimit = Math.max(130, plotAvail);
            ax.titleFontSize = 10.5;
          }
          if (enc.x.type === "quantitative" || enc.x.type === "temporal") {
            ax.tickCount = Math.min(4, Number(ax.tickCount) || 4);
            ax.labelFontSize = 10.5;
            if (Array.isArray(ax.values) && ax.values.length > 5) {
              ax.values = thinValues(ax.values, 5);
            }
          } else if (enc.x.type === "ordinal") {
            ax.labelFontSize = 10;
            // Years such as 2015..2025 touch at 300 px; let Vega drop the ones that collide.
            ax.labelOverlap = "greedy";
            ax.labelSeparation = 4;
            const maxOrd = mountWidth < 360 ? 5 : 6;
            if (Array.isArray(ax.values) && ax.values.length > maxOrd) {
              ax.values = thinValues(ax.values, maxOrd);
            } else if (
              hasOwnAxis &&
              !ax.values &&
              Array.isArray(enc.x.scale?.domain) &&
              enc.x.scale.domain.length > 7
            ) {
              ax.values = thinValues(enc.x.scale.domain, maxOrd);
            }
          }
          // Six or more category headers (heatmap columns) cannot sit side by side on a phone.
          if (enc.x.type === "nominal" && Array.isArray(enc.x.sort) && enc.x.sort.length >= 5) {
            ax.labelAngle = -90;
            ax.labelAlign = ax.orient === "top" ? "left" : "right";
            ax.labelBaseline = "middle";
            ax.labelLimit = 110;
          }
          enc.x.axis = ax;
        }
      }

      shortenCompactLabels(node);

      if (node.mark && typeof node.mark === "object" && node.mark.type === "text") {
        if (typeof node.mark.fontSize === "number" && node.mark.fontSize < 10) {
          node.mark.fontSize = 10;
        }
      }
    }
  }

  if (Array.isArray(node.layer)) {
    for (const layer of node.layer) {
      adaptNodeEncoding(layer, {
        isCompact,
        isDark,
        mountWidth,
        yLabelLimit,
        plotAvail,
        inLayer: true,
      });
    }
  }
  if (Array.isArray(node.vconcat)) {
    for (const child of node.vconcat) {
      adaptNodeEncoding(child, {
        isCompact,
        isDark,
        mountWidth,
        yLabelLimit,
        plotAvail,
        inLayer: false,
      });
    }
  }
  if (Array.isArray(node.hconcat)) {
    for (const child of node.hconcat) {
      adaptNodeEncoding(child, {
        isCompact,
        isDark,
        mountWidth,
        yLabelLimit,
        plotAvail,
        inLayer: false,
      });
    }
  }
}

export function buildVegaEmbedOpts({
  expressionInterpreter,
  formatLocale,
  isDark = false,
  font,
  serifFont,
}) {
  const ink = isDark ? "#e9f0f2" : "#111827";
  const inkSub = isDark ? "#c0ced5" : "#374151";
  const inkMuted = isDark ? "#98acb6" : "#4b5563";
  const grid = isDark ? "#253844" : "#e6e3da";
  const domain = isDark ? "#354e5e" : "#b8b4a8";

  return {
    actions: false,
    renderer: "svg",
    ast: Boolean(expressionInterpreter),
    ...(expressionInterpreter ? { expr: expressionInterpreter } : {}),
    formatLocale,
    config: {
      background: "transparent",
      font,
      view: { stroke: null },
      title: {
        font: serifFont,
        fontSize: 16,
        fontWeight: 600,
        color: ink,
        subtitleFont: font,
        subtitleFontSize: 11.5,
        subtitleColor: inkMuted,
        subtitlePadding: 6,
        subtitleLineHeight: 16,
        offset: 14,
      },
      legend: {
        labelFontSize: 11.5,
        labelColor: inkSub,
        titleColor: ink,
        titleLimit: 320,
        symbolSize: 84,
        symbolStrokeWidth: 2.4,
        padding: 4,
      },
      axis: {
        domainColor: domain,
        tickColor: domain,
        labelFontSize: 11,
        labelLimit: 240,
        titleFontSize: 11.5,
        titleFontWeight: 500,
        titlePadding: 10,
        gridColor: grid,
        labelColor: inkSub,
        titleColor: ink,
      },
      axisY: {
        domain: false,
        ticks: false,
        labelPadding: 8,
        labelLimit: 240,
      },
      axisBand: {
        labelLimit: 240,
      },
      axisQuantitative: {
        gridDash: [2, 3],
        gridColor: grid,
      },
    },
  };
}

export function adaptChartSpecForViewport(spec, mountWidth, { isDark = false } = {}) {
  const clone = deepClone(spec);
  delete clone.title;
  clone.background = "transparent";

  const safeW = mountWidth > 0 ? Math.round(mountWidth) : 680;
  const isCompact = safeW < 600;
  const isVconcat = Array.isArray(clone.vconcat);
  const yLabelLimit = isCompact
    ? Math.max(82, Math.min(isVconcat ? 112 : 134, Math.round(safeW * (isVconcat ? 0.34 : 0.36))))
    : 240;
  const plotAvail = hasNominalY(clone)
    ? Math.max(120, safeW - yLabelLimit - 34)
    : Math.max(180, safeW - 64);

  adaptNodeEncoding(clone, { isCompact, isDark, mountWidth: safeW, yLabelLimit, plotAvail });
  // The spec's own axis/legend ink is dark slate and would beat the dark theme config.
  if (isDark && clone.config) swapConfigInk(clone.config);

  if (isVconcat) {
    const hasMaps = clone.vconcat.some(isMapNode);
    if (isCompact && hasMaps) {
      clone.spacing = Math.max(24, Number(clone.spacing) || 20);
    }
    const titleMaxChars = isCompact ? Math.max(22, Math.floor((safeW - 20) / 6.9)) : 82;
    clone.vconcat = clone.vconcat.map((panel) => {
      const next = { ...panel };
      if (isCompact && next.title) {
        if (typeof next.title === "string") {
          next.title = {
            text: wrapLines(next.title, titleMaxChars),
            anchor: "start",
            fontSize: 11.5,
          };
        } else if (typeof next.title === "object" && typeof next.title.text === "string") {
          next.title = {
            ...next.title,
            text: wrapLines(next.title.text, titleMaxChars),
            fontSize: Math.min(11.5, Number(next.title.fontSize) || 11.5),
            lineHeight: 15,
          };
        }
      }
      if (isMapNode(next)) {
        const mapW = Math.max(220, Math.min(580, safeW - 18));
        next.width = mapW;
        if (isCompact) {
          next.height = Math.max(166, Math.round(mapW * 0.6));
        }
      } else if (hasNominalY(next)) {
        const reservedY = isCompact ? yLabelLimit + 56 : 210;
        next.width = Math.max(110, Math.min(580, safeW - reservedY));
      } else {
        // Reserve full space for Y-axis title, ticks, and right padding so viewBox fits at 1:1 scale.
        const reservedY = isCompact ? 86 : 74;
        next.width = Math.max(168, Math.min(820, safeW - reservedY));
      }
      return next;
    });
  } else if (!Array.isArray(clone.hconcat)) {
    clone.width = "container";
    if (isCompact) {
      clone.autosize = { type: "fit-x", contains: "padding" };
    }
  }

  return clone;
}
