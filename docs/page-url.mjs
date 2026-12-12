// Vega writes gradient fills as url(<page address>#gradient_N). Once replaceState changes the
// query, that address names another document and the map legend bar turns blank, so every
// address change goes through here, re-points those fills at the same document, and keeps
// CS <-> EN language switcher links carrying the active selection.

const PAINT_REF = /^url\((?!#)[^#)]*(#[^)]+)\)$/;

// Allowlist of relative bilingual switch targets breaks DOM taint before writing href.
const ALLOWED_LANG_TARGETS = new Map([
  ["./en/", "./en/"],
  ["./en/index.html", "./en/"],
  ["./en/devices.html", "./en/devices.html"],
  ["./en/districts.html", "./en/districts.html"],
  ["./en/methodology.html", "./en/methodology.html"],
  ["../", "../"],
  ["../index.html", "../"],
  ["../pomucky.html", "../pomucky.html"],
  ["../okresy.html", "../okresy.html"],
  ["../metodika.html", "../metodika.html"],
]);

// Paired query parameters [csKey, enKey] translated on CS <-> EN language switch.
const LANG_PARAM_PAIRS = [
  ["tabulka", "table"],
  ["sekce", "section"],
  ["okres", "district"],
  ["senzor", "sensor"],
];

// Query parameters that share the same key in Czech and English routes.
const SHARED_LANG_PARAMS = new Set([
  "group",
  "hledat",
  "kraj",
  "kraje",
  "pohled",
  "razeni",
  "rok",
  "ukazatel",
]);

/** Translates recognized query parameters to the target language ("cs" or "en"). */
export function translateSearchParamsForLang(search, targetLang) {
  const src = new URLSearchParams(search || "");
  const out = new URLSearchParams();
  const toEn = targetLang === "en";
  for (const [csKey, enKey] of LANG_PARAM_PAIRS) {
    const val = (
      toEn ? src.get(enKey) || src.get(csKey) : src.get(csKey) || src.get(enKey)
    )?.trim();
    if (val) out.set(toEn ? enKey : csKey, val);
  }
  for (const key of SHARED_LANG_PARAMS) {
    const val = src.get(key)?.trim();
    if (val) out.set(key, val);
  }
  return out.toString();
}

/** Builds a safe relative language-switch href preserving active selections, or null if disallowed. */
export function localizeLangSwitchHref(rawHref, currentSearch, targetLang) {
  const base = String(rawHref || "")
    .split("?")[0]
    .split("#")[0];
  const safeBase = ALLOWED_LANG_TARGETS.get(base);
  if (!safeBase) return null;
  if (targetLang !== "cs" && targetLang !== "en") return null;
  const query = translateSearchParamsForLang(currentSearch, targetLang);
  return query ? `${safeBase}?${query}` : safeBase;
}

/** Syncs all language-switcher anchors (a[hreflang]) to carry translated active query parameters. */
export function syncLangSwitchLinks(root = document, search = window.location?.search ?? "") {
  for (const link of root.querySelectorAll("a[hreflang]")) {
    const lang = link.getAttribute("hreflang");
    const rawHref = link.getAttribute("href");
    const nextHref = localizeLangSwitchHref(rawHref, search, lang);
    if (nextHref && nextHref !== rawHref) {
      link.setAttribute("href", nextHref);
    }
  }
}

/** Re-point absolute SVG paint references (fill, stroke) to fragment-only ones. */
export function relinkSvgPaintRefs(root = document) {
  for (const attr of ["fill", "stroke"]) {
    for (const el of root.querySelectorAll(`svg [${attr}^="url("]`)) {
      const match = PAINT_REF.exec(el.getAttribute(attr) ?? "");
      if (match) el.setAttribute(attr, `url(${match[1]})`);
    }
  }
}

/** Change the query string in place (no new history entry), keep chart fills working, and sync lang links. */
export function replacePageUrl(mutate) {
  if (!window.history || typeof window.history.replaceState !== "function") return;
  const url = new URL(window.location.href);
  mutate(url.searchParams);
  window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  relinkSvgPaintRefs();
  syncLangSwitchLinks(document, url.search);
}
