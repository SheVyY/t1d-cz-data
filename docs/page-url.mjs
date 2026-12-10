// Vega writes gradient fills as url(<page address>#gradient_N). Once replaceState changes the
// query, that address names another document and the map legend bar turns blank, so every
// address change goes through here and re-points those fills at the same document.

const PAINT_REF = /^url\((?!#)[^#)]*(#[^)]+)\)$/;

/** Re-point absolute SVG paint references (fill, stroke) to fragment-only ones. */
export function relinkSvgPaintRefs(root = document) {
  for (const attr of ["fill", "stroke"]) {
    for (const el of root.querySelectorAll(`svg [${attr}^="url("]`)) {
      const match = PAINT_REF.exec(el.getAttribute(attr) ?? "");
      if (match) el.setAttribute(attr, `url(${match[1]})`);
    }
  }
}

/** Change the query string in place (no new history entry) and keep chart fills working. */
export function replacePageUrl(mutate) {
  if (!window.history || typeof window.history.replaceState !== "function") return;
  const url = new URL(window.location.href);
  mutate(url.searchParams);
  window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  relinkSvgPaintRefs();
}
