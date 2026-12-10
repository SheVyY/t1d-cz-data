// Turns a live region-explorer chart into a standalone file (SVG or 2x PNG) that carries its own
// title, source and licence, so a downloaded image still says what it shows once it leaves the page.
const SVG_NS = "http://www.w3.org/2000/svg";
// Same stack as the publication PNGs in app.js; a standalone SVG cannot see the page's CSS variables.
const PUBLICATION_FONT =
  "'Geist', system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const PAPER = "#faf9f6";
const ACCENT = "#0f766e";
const RULE = "#e4e1d8";
const INK = "#111827";
const MUTED = "#5d6470";
const PAD_X = 28;

function el(tag, attrs = {}, text = null) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== null && v !== undefined) node.setAttribute(k, String(v));
  }
  if (text !== null) node.textContent = text;
  return node;
}

// Greedy wrap by character budget: good enough for one or two lines of title text.
function wrapLines(text, maxChars) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (next.length > maxChars && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = next;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

/**
 * Wraps a chart <svg> (with a viewBox) in a paper card: teal top bar, title, subtitle, divider, source.
 * Returns { svg, width, height } with explicit pixel size so PNG rasterising is deterministic.
 */
export function composeExportSvg({ chart, chartWidth, chartHeight, title, subtitle, source }) {
  const width = chartWidth + PAD_X * 2;
  const titleLines = wrapLines(title, Math.floor((width - PAD_X * 2) / 9.6));
  const subLines = subtitle ? wrapLines(subtitle, Math.floor((width - PAD_X * 2) / 6.8)) : [];
  let y = 6 + 34;
  const head = [];
  for (const line of titleLines) {
    head.push({ text: line, y, size: 18, weight: 700, fill: INK });
    y += 24;
  }
  y += subLines.length > 0 ? -2 : 0;
  for (const line of subLines) {
    head.push({ text: line, y, size: 13, weight: 400, fill: MUTED });
    y += 19;
  }
  const chartY = y + 4;
  const ruleY = chartY + chartHeight + 10;
  const height = ruleY + 38;

  const svg = el("svg", {
    xmlns: SVG_NS,
    width,
    height,
    viewBox: `0 0 ${width} ${height}`,
    "font-family": PUBLICATION_FONT,
  });
  svg.appendChild(el("rect", { x: 0, y: 0, width, height, fill: PAPER }));
  svg.appendChild(el("rect", { x: 0, y: 0, width, height: 6, fill: ACCENT }));
  for (const h of head) {
    svg.appendChild(
      el(
        "text",
        { x: PAD_X, y: h.y, "font-size": h.size, "font-weight": h.weight, fill: h.fill },
        h.text
      )
    );
  }
  chart.setAttribute("x", String(PAD_X));
  chart.setAttribute("y", String(chartY));
  chart.setAttribute("width", String(chartWidth));
  chart.setAttribute("height", String(chartHeight));
  svg.appendChild(chart);
  svg.appendChild(
    el("line", {
      x1: PAD_X,
      x2: width - PAD_X,
      y1: ruleY,
      y2: ruleY,
      stroke: RULE,
      "stroke-width": 1,
    })
  );
  svg.appendChild(el("text", { x: PAD_X, y: ruleY + 24, "font-size": 11.5, fill: MUTED }, source));
  return { svg, width, height };
}

export function serializeSvg(svg) {
  return `<?xml version="1.0" encoding="UTF-8"?>\n${new XMLSerializer().serializeToString(svg)}`;
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Safari may still be reading the blob when click() returns.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// A data: URL (not a blob: URL) keeps Safari from treating the canvas as tainted.
export function svgToPngBlob(svgText, width, height, scale = 2) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("no 2d context"));
        return;
      }
      ctx.fillStyle = PAPER;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("toBlob failed"))),
        "image/png"
      );
    };
    img.onerror = () => reject(new Error("svg image failed to load"));
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText)}`;
  });
}
