// The close cross shared by every sheet and modal. Its own module, so a dialog that only needs the
// icon does not load the district views with it.
const SVG_NS = "http://www.w3.org/2000/svg";

export function makeCloseSvg() {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 20 20");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.6");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", "sheet-close-icon");
  for (const d of ["M5 5l10 10", "M15 5L5 15"]) {
    const p = document.createElementNS(SVG_NS, "path");
    p.setAttribute("d", d);
    svg.appendChild(p);
  }
  return svg;
}
