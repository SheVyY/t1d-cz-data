// Touch-first SVG post-embed helpers for Vega-Lite charts:
// - fitSvgTextsToViewport: nudges edge-touching annotations inward on phones (< 600px) and wraps
//   any that are still wider than the chart onto more lines (never cut with "…")
// - attachChartTapReadout: CSP-safe tap-to-pin readout strip replacing hover-only tooltips

import { wrapLabelLines } from "./chart-label-wrap.mjs";

const SVG_NS = "http://www.w3.org/2000/svg";

function shiftTextX(t, shiftSvg) {
  const curTransform = t.getAttribute("transform") || "";
  const m = curTransform.match(/translate\(\s*([-\d.]+)\s*,\s*([-\d.]+)\s*\)/);
  if (m) {
    const nx = Math.round((Number(m[1]) + shiftSvg) * 10) / 10;
    t.setAttribute("transform", curTransform.replace(m[0], `translate(${nx},${m[2]})`));
  } else {
    const curX = Number(t.getAttribute("x") || 0);
    t.setAttribute("x", String(Math.round((curX + shiftSvg) * 10) / 10));
  }
}

function edgeShiftPx(r, sr) {
  let shiftPx = 0;
  if (r.right > sr.right - 2) shiftPx = -(r.right - (sr.right - 2));
  if (r.left + shiftPx < sr.left + 2) shiftPx += sr.left + 2 - (r.left + shiftPx);
  return shiftPx;
}

// Replaces a one-line SVG text with tspans, the same shape Vega emits for multi-line labels.
function wrapSvgText(t, txt, maxChars) {
  const lines = wrapLabelLines(txt, maxChars);
  if (!Array.isArray(lines) || t.querySelector("tspan")) return false;
  const x = t.getAttribute("x") || "0";
  t.textContent = "";
  lines.forEach((line, i) => {
    const span = document.createElementNS(SVG_NS, "tspan");
    span.setAttribute("x", x);
    if (i > 0) span.setAttribute("dy", "1.2em");
    span.textContent = line;
    t.appendChild(span);
  });
  return true;
}

export function fitSvgTextsToViewport(mountEl) {
  if (!mountEl || mountEl.clientWidth >= 600) return;
  const svg = mountEl.querySelector("svg");
  if (!svg) return;
  const sr = svg.getBoundingClientRect();
  if (!sr.width) return;
  const vb = (svg.getAttribute("viewBox") || "")
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  const vbW = vb.length === 4 && vb[2] > 0 ? vb[2] : sr.width;
  const pxToSvg = vbW / sr.width;

  for (const t of svg.querySelectorAll("text")) {
    const txt = (t.textContent || "").trim();
    if (!txt) continue;
    const r = t.getBoundingClientRect();
    if (!r.width || !r.height) continue;

    const shiftPx = edgeShiftPx(r, sr);
    if (Math.abs(shiftPx) < 1) continue;
    shiftTextX(t, Math.round(shiftPx * pxToSvg * 10) / 10);

    const after = t.getBoundingClientRect();
    if (after.width > sr.width - 6 && /\s/.test(txt)) {
      const maxChars = Math.floor((txt.length * (sr.width - 10)) / Math.max(1, after.width));
      if (wrapSvgText(t, txt, maxChars)) {
        const again = edgeShiftPx(t.getBoundingClientRect(), sr);
        if (Math.abs(again) >= 1) shiftTextX(t, Math.round(again * pxToSvg * 10) / 10);
      }
    }
  }
}

function formatReadoutEntries(item) {
  if (item?.tooltip && typeof item.tooltip === "object") {
    return Object.entries(item.tooltip).filter(
      ([k, v]) => k && v !== null && v !== undefined && String(v).trim() !== ""
    );
  }
  if (typeof item?.tooltip === "string" && item.tooltip.trim()) {
    return [["", item.tooltip.trim()]];
  }
  const datum = item?.datum;
  if (!datum || typeof datum !== "object") return [];
  const skip = new Set(["symbol", "geo", "properties", "type", "geometry", "id"]);
  return Object.entries(datum)
    .filter(([k, v]) => {
      if (k.startsWith("_") || skip.has(k)) return false;
      return typeof v === "string" || typeof v === "number";
    })
    .slice(0, 5)
    .map(([k, v]) => [k, String(v)]);
}

function createCloseSvg() {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.6");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", "chart-readout-close-icon");
  for (const d of ["M4 4l8 8", "M12 4l-8 8"]) {
    const p = document.createElementNS(SVG_NS, "path");
    p.setAttribute("d", d);
    svg.appendChild(p);
  }
  return svg;
}

export function attachChartTapReadout(mountEl, view, { isEn = false } = {}) {
  if (!mountEl || !view || typeof view.addEventListener !== "function") return;
  const stage = mountEl.closest(".chart-stage");
  if (!stage) return;

  let strip = stage.querySelector(".chart-readout");
  if (!strip) {
    strip = document.createElement("div");
    strip.className = "chart-readout";
    strip.setAttribute("role", "status");
    strip.setAttribute("aria-live", "polite");
    strip.hidden = true;
    stage.insertBefore(strip, mountEl);
  }

  view.addEventListener("click", (_event, item) => {
    const entries = formatReadoutEntries(item);
    if (entries.length === 0) return;

    strip.replaceChildren();
    const list = document.createElement("div");
    list.className = "chart-readout-items";
    for (const [k, v] of entries) {
      const span = document.createElement("span");
      span.className = "chart-readout-item";
      if (k) {
        const strong = document.createElement("strong");
        strong.textContent = `${k}: `;
        span.append(strong, document.createTextNode(String(v)));
      } else {
        span.textContent = String(v);
      }
      list.appendChild(span);
    }
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "chart-readout-close";
    closeBtn.setAttribute(
      "aria-label",
      isEn ? "Close selected data point" : "Zavřít detail vybraného bodu"
    );
    closeBtn.appendChild(createCloseSvg());
    closeBtn.addEventListener("click", () => {
      strip.hidden = true;
      strip.replaceChildren();
    });
    strip.append(list, closeBtn);
    strip.hidden = false;
  });
}
