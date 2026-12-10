// Responsive Vega-Lite spec adapter and dark-mode theme builder.
// Clones specs immutably so full-resolution desktop specs stay intact for 2x PNG export.
export { attachChartTapReadout, fitSvgTextsToViewport } from "./chart-touch.mjs";
import { charsForWidth, wrapLabelExpr, wrapLabelLines } from "./chart-label-wrap.mjs";

// Phones get at least 11px text everywhere (WCAG-friendly reading size on 360px screens).
const COMPACT_MIN_FONT = 11;
const COMPACT_LINE_HEIGHT = 13;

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
// A value printed after the longest bar needs pixel headroom on a phone, or it runs off the edge.
const BAR_END_LABEL_ROOM = 48;
function roomForBarEndLabels(node) {
  if (!Array.isArray(node?.layer)) return;
  const hasEndLabel = node.layer.some(
    (l) =>
      l?.mark?.type === "text" &&
      l.mark.align === "left" &&
      !l.mark.dy &&
      l.encoding?.x?.type === "quantitative"
  );
  if (!hasEndLabel) return;
  for (const l of node.layer) {
    const sc = l?.encoding?.x?.scale;
    if (sc && typeof sc.padding === "number" && sc.padding < BAR_END_LABEL_ROOM) {
      sc.padding = BAR_END_LABEL_ROOM;
    }
  }
}

function shortenCompactLabels(node) {
  const mark = node.mark;
  const markType = typeof mark === "object" ? mark.type : mark;
  // A note that collides with a line on a phone names its own spot there: compactY moves it,
  // compactWrap breaks it into lines of that many characters.
  const notes = node.data?.values;
  const placed = (row) => row?.compactY !== undefined || row?.compactWrap !== undefined;
  if (markType === "text" && Array.isArray(notes) && notes.some(placed)) {
    const values = notes.map((row) => {
      if (!placed(row)) return row;
      const text = [row.label].flat().join(" ");
      const label = row.compactWrap ? wrapLabelLines(text, row.compactWrap) : row.label;
      return { ...row, y: row.compactY ?? row.y, label };
    });
    node.data = { ...node.data, values };
  }
  if (markType !== "text" || !Array.isArray(node.transform)) return;
  const inBar = typeof mark === "object" && String(mark.color).toLowerCase() === "#ffffff";
  // Reference-line labels pinned near the bottom (charts 2 and 15) have little room on either side of their line.
  const inAvgLabel = typeof mark === "object" && Number(mark.dy) >= 140;
  let avgLines = 1;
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
    // The long average label runs past the plot edge or over the y-axis names: stack its words.
    const avgParts =
      inAvgLabel && typeof t?.calculate === "string" && t.calculate.match(/^'([^']*): ' \+ (.+)$/);
    if (avgParts) {
      const head = wrapLabelLines(`${avgParts[1]}:`, 10);
      const lines = Array.isArray(head) ? head : [head];
      avgLines = lines.length + 1;
      return {
        ...t,
        calculate: `[${lines.map((line) => `'${line}'`).join(", ")}, ${avgParts[2]}]`,
      };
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
  if (avgLines > 1) node.mark = { ...mark, dy: mark.dy - 12 * (avgLines - 1) };
  if (typeof mark === "object" && mark.align === "left" && mark.dy === -14 && mark.dx === -18) {
    node.mark = { ...mark, dy: -30 };
  }
}

// Average-line labels pinned to the bottom rows land on the dots on a phone. A spec opts in
// (usermeta.compactRefLabels = "top") when its top rows leave that strip empty.
function pinRefLabelsToTop(node) {
  for (const layer of node.layer ?? []) {
    const mark = layer.mark;
    if (
      typeof mark !== "object" ||
      mark.type !== "text" ||
      !(Number(mark.dy) >= 100) ||
      layer.encoding?.y
    )
      continue;
    layer.mark = { ...mark, dy: 2, baseline: "top" };
    layer.encoding = { ...layer.encoding, y: { value: 0 } };
  }
}

// "OL 224" beside "MS 229" is wider than the gap between neighbouring regions on a 320 px map.
// The spec names the labels (usermeta.compactStackLabels); each `a + ' ' + b` becomes two lines.
function stackCompactLabels(node, fields) {
  if (!Array.isArray(node?.transform)) return;
  node.transform = node.transform.map((t) => {
    const parts = fields.includes(t?.as) && String(t.calculate).match(/^(.+?) \+ ' ' \+ (.+)$/);
    return parts ? { ...t, calculate: `[${parts[1]}, ${parts[2]}]` } : t;
  });
}

// White region codes spill past small dark regions on a phone map and vanish on the light ones.
// A dark copy with a stroke goes underneath; Vega paints stroke over fill, so it has to be a layer.
function haloMapWhiteLabels(node) {
  if (!isMapNode(node) || !Array.isArray(node.layer)) return;
  node.layer = node.layer.flatMap((layer) => {
    const mark = layer.mark;
    if (typeof mark !== "object" || mark.type !== "text") return [layer];
    if (String(mark.color).toLowerCase() !== "#ffffff") return [layer];
    const halo = {
      ...mark,
      color: "#0f172a",
      stroke: "#0f172a",
      strokeWidth: 2.5,
      strokeJoin: "round",
    };
    return [{ ...layer, mark: halo, encoding: { ...layer.encoding, tooltip: null } }, layer];
  });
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
              // Wrap long names onto extra lines; the limit only backstops a single unbreakable word.
              labelLimit: Math.max(100, Math.min(mountWidth - 44, plotAvail - 24)),
              labelExpr: wrapLabelExpr(
                channel.legend.labelExpr,
                charsForWidth(Math.max(100, Math.min(mountWidth - 44, plotAvail - 24)) - 8)
              ),
              titleLimit: Math.max(140, mountWidth - 44),
            };
          }
          for (const key of ["titleFontSize", "labelFontSize"]) {
            if (Number(channel.legend[key]) < COMPACT_MIN_FONT)
              channel.legend[key] = COMPACT_MIN_FONT;
          }
        }
      }

      // Category names on horizontal bars wrap onto up to a few lines instead of ending in "…".
      if (enc.y && (enc.y.type === "nominal" || enc.y.type === "ordinal") && enc.y.axis !== null) {
        const yAxis = enc.y.axis && typeof enc.y.axis === "object" ? enc.y.axis : {};
        enc.y.axis = {
          ...yAxis,
          labelLimit: yLabelLimit,
          labelFontSize: COMPACT_MIN_FONT,
          labelLineHeight: COMPACT_LINE_HEIGHT,
          labelExpr: wrapLabelExpr(yAxis.labelExpr, charsForWidth(yLabelLimit)),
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
            enc.x.title = wrapLabelLines(enc.x.title, titleChars);
          }
          if (typeof ax.title === "string" && ax.title.length > titleChars) {
            ax.title = wrapLabelLines(ax.title, titleChars);
          }
          if (hasTitle || hasOwnAxis) {
            ax.titleLimit = Math.max(130, plotAvail);
            ax.titleFontSize = COMPACT_MIN_FONT;
          }
          if (enc.x.type === "quantitative" || enc.x.type === "temporal") {
            ax.tickCount = Math.min(4, Number(ax.tickCount) || 4);
            ax.labelFontSize = COMPACT_MIN_FONT;
            // Nice-rounded domains can still yield touching numbers; drop the colliding ones.
            ax.labelOverlap = ax.labelOverlap ?? "greedy";
            ax.labelSeparation = ax.labelSeparation ?? 6;
            if (Array.isArray(ax.values) && ax.values.length > 5) {
              ax.values = thinValues(ax.values, 5);
            }
          } else if (enc.x.type === "ordinal") {
            ax.labelFontSize = COMPACT_MIN_FONT;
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
        if (typeof node.mark.fontSize === "number" && node.mark.fontSize < COMPACT_MIN_FONT) {
          node.mark.fontSize = COMPACT_MIN_FONT;
        }
      }
    }
  }

  roomForBarEndLabels(node);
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

// Band rows share one height, so the label with the most lines sets it for every row.
function rowsHeightFor(values, maxChars) {
  const maxLines = values.reduce((most, value) => {
    const lines = wrapLabelLines(value, maxChars);
    return Math.max(most, Array.isArray(lines) ? lines.length : 1);
  }, 1);
  return values.length * (maxLines * COMPACT_LINE_HEIGHT + 10);
}

// Wrapped category labels need taller rows; grow a fixed-height panel when its categories are known.
function wrappedRowsHeight(node, maxChars) {
  let need = 0;
  const visit = (n) => {
    const y = n?.encoding?.y;
    if (y && (y.type === "nominal" || y.type === "ordinal") && y.axis !== null) {
      const domain = Array.isArray(y.sort) ? y.sort : y.scale?.domain;
      if (Array.isArray(domain)) need = Math.max(need, rowsHeightFor(domain, maxChars));
    }
    if (Array.isArray(n?.layer)) n.layer.forEach(visit);
  };
  visit(node);
  return need;
}

function growForWrappedRows(node, maxChars) {
  if (!node || typeof node !== "object") return;
  if (typeof node.height === "number") {
    node.height = Math.max(node.height, wrappedRowsHeight(node, maxChars));
  }
  for (const key of ["layer", "vconcat", "hconcat"]) {
    if (Array.isArray(node[key])) node[key].forEach((child) => growForWrappedRows(child, maxChars));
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
  if (isCompact) {
    if (clone.usermeta?.compactRefLabels === "top") pinRefLabelsToTop(clone);
    const stacked = clone.usermeta?.compactStackLabels;
    if (Array.isArray(stacked))
      for (const n of [clone, ...(clone.vconcat ?? [])]) stackCompactLabels(n, stacked);
    for (const panel of clone.vconcat ?? [clone]) haloMapWhiteLabels(panel);
    growForWrappedRows(clone, charsForWidth(yLabelLimit));
    // Categories that come from the data are only known after loading; growRowsAfterRender reads this.
    if (!isVconcat && !Array.isArray(clone.hconcat) && hasNominalY(clone)) {
      clone.usermeta = { ...clone.usermeta, wrapRowsChars: charsForWidth(yLabelLimit) };
    }
  }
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
            text: wrapLabelLines(next.title, titleMaxChars),
            anchor: "start",
            fontSize: 11.5,
          };
        } else if (typeof next.title === "object" && typeof next.title.text === "string") {
          next.title = {
            ...next.title,
            text: wrapLabelLines(next.title.text, titleMaxChars),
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

/**
 * Grows a rendered single-panel chart so every wrapped category row has room, using the categories
 * the data actually produced. Returns true when the view was resized.
 * @param {any} view Vega view
 * @param {any} spec the adapted spec (reads usermeta.wrapRowsChars)
 */
export async function growRowsAfterRender(view, spec) {
  const maxChars = spec?.usermeta?.wrapRowsChars;
  if (!view || !(maxChars > 0) || typeof view.scale !== "function") return false;
  let scale;
  try {
    scale = view.scale("y");
  } catch {
    return false;
  }
  if (!scale || typeof scale.bandwidth !== "function") return false;
  const need = rowsHeightFor(scale.domain(), maxChars);
  if (need <= view.height()) return false;
  view.height(need);
  await view.runAsync();
  return true;
}

/**
 * How many pixels a rendered stacked chart sticks out of the phone column. The browser would
 * otherwise scale the whole SVG down and every label would drop under 11 px.
 * @param {any} view Vega view
 * @param {any} spec the adapted spec
 * @param {number} mountWidth
 */
export function concatOverflowPx(view, spec, mountWidth) {
  if (!view || !Array.isArray(spec?.vconcat) || !(mountWidth > 0) || mountWidth >= 600) return 0;
  const svg = view.container?.()?.querySelector?.("svg");
  const excess = Math.ceil(Number(svg?.getAttribute("width")) - mountWidth);
  // A few spare pixels: labels anchored to the right edge move less than the panel shrinks.
  return excess > 0 ? excess + 4 : 0;
}

/**
 * Copy of the spec with every fixed-width panel narrowed by the measured overflow.
 * @param {any} spec
 * @param {number} excess
 */
export function narrowConcatPanels(spec, excess) {
  return {
    ...spec,
    vconcat: spec.vconcat.map((panel) =>
      typeof panel.width === "number"
        ? { ...panel, width: Math.max(100, panel.width - excess) }
        : panel
    ),
  };
}
