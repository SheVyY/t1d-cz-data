// Vega writes gradient fills as url(<page address>#gradient_N). Once replaceState changes the
// query, that address names another document and the map legend bar turns blank, so every
// address change goes through here, re-points those fills at the same document, and keeps
// CS <-> EN language switcher links carrying the active selection.

import { parseWearDays } from "./calculator-input.mjs";

const PAINT_REF = /^url\((?!#)[^#)]*(#[^)]+)\)$/;

// Allowlist of relative bilingual switch targets breaks DOM taint before writing href.
const ALLOWED_LANG_TARGETS = new Map([
  ["./en/", "./en/"],
  ["./en/index.html", "./en/"],
  ["./en/devices.html", "./en/devices.html"],
  ["./en/districts.html", "./en/districts.html"],
  ["./en/mcp.html", "./en/mcp.html"],
  ["./en/methodology.html", "./en/methodology.html"],
  ["../", "../"],
  ["../index.html", "../"],
  ["../pomucky.html", "../pomucky.html"],
  ["../okresy.html", "../okresy.html"],
  ["../mcp.html", "../mcp.html"],
  ["../metodika.html", "../metodika.html"],
]);

// Paired query parameters [csKey, enKey] translated on CS <-> EN language switch.
const LANG_PARAM_PAIRS = [
  ["tabulka", "table"],
  ["sekce", "section"],
  ["okres", "district"],
  ["skupina", "cohort"],
  ["kraj", "region"],
  ["senzor", "sensor"],
  ["indikace", "indication"],
  ["vydrz", "wear"],
  ["vysilac", "transmitter"],
  ["ks", "count"],
  ["kategorie", "category"],
  ["kod", "code"],
  ["srovnat", "compare"],
  ["kat", "cat"],
];

// Query parameters that share the same key in Czech and English routes.
const SHARED_LANG_PARAMS = new Set([
  "group",
  "hledat",
  "kraje",
  "pohled",
  "razeni",
  "rok",
  "ukazatel",
]);

// Strict allowlists for shareable filter query parameters (#126).
const LAU1_CODE_RE = /^CZ0[1-8]\d[0-9A-C]$/;
const VZP_CODE_RE = /^\d{7}$/;
const ALLOWED_TRANSMITTER_COUNTS = new Set(["0", "1", "4"]);
const DEFAULT_DISTRICT_COHORT = "youth_0_19_insulin_only";

const ALLOWED_REGION_CODES = new Set([
  "CZ010",
  "CZ020",
  "CZ031",
  "CZ032",
  "CZ041",
  "CZ042",
  "CZ051",
  "CZ052",
  "CZ053",
  "CZ063",
  "CZ064",
  "CZ071",
  "CZ072",
  "CZ080",
]);

const DISTRICT_COHORT_ALIASES = new Map([
  ["youth_0_19_insulin_only", "youth_0_19_insulin_only"],
  ["0-19", "youth_0_19_insulin_only"],
  ["youth", "youth_0_19_insulin_only"],
  ["insulin_only_all", "insulin_only_all"],
  ["vse", "insulin_only_all"],
  ["all", "insulin_only_all"],
]);

const ALLOWED_DEVICE_INDICATIONS = new Set([
  "standard",
  "dm1_child_pregnant",
  "transplant",
  "non_dm1_child_pregnant",
  "lower_11_14",
  "continuation",
]);

const ALLOWED_DEVICE_CATEGORIES = new Set([
  "cgm_sensor",
  "cgm_transmitter_receiver",
  "insulin_pump",
]);

function toSearchParams(input) {
  if (input instanceof URLSearchParams) return input;
  return new URLSearchParams(String(input || ""));
}

function pickAllowed(params, keys, normalize, isAllowed) {
  for (const key of keys) {
    const raw = params.get(key);
    if (raw === null) continue;
    const val = normalize(raw);
    if (val && isAllowed(val)) return val;
  }
  return "";
}

/** Decodes and strictly whitelists district explorer query params (?okres/?district, ?skupina/?cohort, ?kraj/?region). */
export function decodeDistrictUrlParams(
  searchOrParams,
  { validDistricts = null, validRegions = ALLOWED_REGION_CODES } = {}
) {
  const params = toSearchParams(searchOrParams);
  const district = pickAllowed(
    params,
    ["okres", "district"],
    (v) => v.trim().toUpperCase(),
    (v) => LAU1_CODE_RE.test(v) && (!validDistricts || validDistricts.has(v))
  );
  const rawCohort = pickAllowed(
    params,
    ["skupina", "cohort"],
    (v) => v.trim().toLowerCase(),
    (v) => DISTRICT_COHORT_ALIASES.has(v)
  );
  const cohort = DISTRICT_COHORT_ALIASES.get(rawCohort) || DEFAULT_DISTRICT_COHORT;
  const allowedRegions = validRegions || ALLOWED_REGION_CODES;
  const region = pickAllowed(
    params,
    ["kraj", "region"],
    (v) => v.trim().toUpperCase(),
    (v) => allowedRegions.has(v)
  );
  return { district, cohort, region };
}

/** Encodes validated district filter state into URLSearchParams in place (omitting default cohort unless requested). */
export function encodeDistrictUrlParams(
  params,
  {
    district,
    cohort,
    region,
    locale = "cs",
    validDistricts = null,
    validRegions = ALLOWED_REGION_CODES,
    includeDefaultCohort = false,
  } = {}
) {
  const isEn = locale === "en";
  if (district !== undefined) {
    const key = isEn ? "district" : "okres";
    const other = isEn ? "okres" : "district";
    params.delete(other);
    const clean = String(district ?? "")
      .trim()
      .toUpperCase();
    if (LAU1_CODE_RE.test(clean) && (!validDistricts || validDistricts.has(clean))) {
      params.set(key, clean);
    } else {
      params.delete(key);
    }
  }
  if (cohort !== undefined) {
    const key = isEn ? "cohort" : "skupina";
    const other = isEn ? "skupina" : "cohort";
    params.delete(other);
    const canonical =
      DISTRICT_COHORT_ALIASES.get(
        String(cohort ?? "")
          .trim()
          .toLowerCase()
      ) || "";
    if (canonical === "insulin_only_all") {
      params.set(key, isEn ? "all" : "vse");
    } else if (canonical === DEFAULT_DISTRICT_COHORT && includeDefaultCohort) {
      params.set(key, "0-19");
    } else {
      params.delete(key);
    }
  }
  if (region !== undefined) {
    const key = isEn ? "region" : "kraj";
    const other = isEn ? "kraj" : "region";
    params.delete(other);
    const clean = String(region ?? "")
      .trim()
      .toUpperCase();
    const allowedRegions = validRegions || ALLOWED_REGION_CODES;
    if (allowedRegions.has(clean)) params.set(key, clean);
    else params.delete(key);
  }
}

/** Builds a clean absolute shareable URL for the selected district and active filters. */
export function buildDistrictShareUrl(baseHref, state = {}) {
  const u = new URL(baseHref);
  u.hash = "";
  encodeDistrictUrlParams(u.searchParams, state);
  return u.toString();
}

/** Decodes and strictly whitelists device/calculator query params (?senzor/?sensor, ?indikace/?indication, ?kategorie/?category). */
export function decodeDeviceFilterUrlParams(searchOrParams, { validSensors = null } = {}) {
  const params = toSearchParams(searchOrParams);
  const sensor = pickAllowed(
    params,
    ["senzor", "sensor"],
    (v) => v.trim(),
    (v) => VZP_CODE_RE.test(v) && (!validSensors || validSensors.has(v))
  );
  const indication = pickAllowed(
    params,
    ["indikace", "indication"],
    (v) => v.trim().toLowerCase(),
    (v) => ALLOWED_DEVICE_INDICATIONS.has(v)
  );
  const category = pickAllowed(
    params,
    ["kategorie", "category", "kat", "cat"],
    (v) => v.trim().toLowerCase(),
    (v) => ALLOWED_DEVICE_CATEGORIES.has(v)
  );
  return { sensor, indication, category };
}

/**
 * Decodes the calculator fields a reader changed: wear in days (1–30), transmitter code and pieces
 * a year (the choices the page offers). Null or "" means the link does not say.
 */
export function decodeCalculatorInputParams(searchOrParams) {
  const params = toSearchParams(searchOrParams);
  const read = (keys, isAllowed) => pickAllowed(params, keys, (v) => v.trim(), isAllowed);
  const count = read(["ks", "count"], (v) => ALLOWED_TRANSMITTER_COUNTS.has(v));
  return {
    wearDays: parseWearDays(read(["vydrz", "wear"], (v) => parseWearDays(v) !== null)),
    transmitter: read(["vysilac", "transmitter"], (v) => VZP_CODE_RE.test(v)),
    transmitterCount: count === "" ? null : Number(count),
  };
}

/** Writes the calculator fields in place; a missing or invalid one is removed from the address. */
export function encodeCalculatorInputParams(
  params,
  { wearDays = null, transmitter = "", transmitterCount = null, locale = "cs" } = {}
) {
  const isEn = locale === "en";
  const write = (csKey, enKey, value) => {
    params.delete(csKey);
    params.delete(enKey);
    if (value) params.set(isEn ? enKey : csKey, value);
  };
  const count = String(transmitterCount ?? "");
  write("vydrz", "wear", String(parseWearDays(wearDays) ?? ""));
  write("vysilac", "transmitter", VZP_CODE_RE.test(transmitter) ? transmitter : "");
  write("ks", "count", ALLOWED_TRANSMITTER_COUNTS.has(count) ? count : "");
}

/** Encodes validated calculator/catalog filter state into URLSearchParams in place. */
export function encodeDeviceFilterUrlParams(
  params,
  {
    sensor,
    indication,
    category,
    locale = "cs",
    validSensors = null,
    includeDefaultIndication = false,
  } = {}
) {
  const isEn = locale === "en";
  let hasValidSensor = false;
  if (sensor !== undefined) {
    const key = isEn ? "sensor" : "senzor";
    const other = isEn ? "senzor" : "sensor";
    params.delete(other);
    const clean = String(sensor ?? "").trim();
    if (VZP_CODE_RE.test(clean) && (!validSensors || validSensors.has(clean))) {
      params.set(key, clean);
      hasValidSensor = true;
    } else {
      params.delete(key);
    }
  } else {
    const existing = (params.get("senzor") || params.get("sensor") || "").trim();
    hasValidSensor = VZP_CODE_RE.test(existing) && (!validSensors || validSensors.has(existing));
  }

  if (indication !== undefined || (sensor !== undefined && !hasValidSensor)) {
    const key = isEn ? "indication" : "indikace";
    const other = isEn ? "indikace" : "indication";
    params.delete(other);
    const clean = String(indication ?? "")
      .trim()
      .toLowerCase();
    if (
      hasValidSensor &&
      ALLOWED_DEVICE_INDICATIONS.has(clean) &&
      (clean !== "standard" || includeDefaultIndication)
    ) {
      params.set(key, clean);
    } else {
      params.delete(key);
    }
  }

  if (category !== undefined) {
    const key = isEn ? "category" : "kategorie";
    for (const alias of ["kategorie", "category", "kat", "cat"]) {
      if (alias !== key) params.delete(alias);
    }
    const clean = String(category ?? "")
      .trim()
      .toLowerCase();
    if (ALLOWED_DEVICE_CATEGORIES.has(clean) && clean !== "cgm_sensor") {
      params.set(key, clean);
    } else {
      params.delete(key);
    }
  }
}

/** Builds a clean absolute shareable URL that opens the CGM calculator with the same result. */
export function buildCalculatorShareUrl(baseHref, state = {}) {
  const u = new URL(baseHref);
  u.hash = "";
  encodeCalculatorInputParams(u.searchParams, state);
  encodeDeviceFilterUrlParams(u.searchParams, {
    ...state,
    includeDefaultIndication: Boolean(state?.sensor),
  });
  return u.toString();
}

/** Translates recognized query parameters to the target language ("cs" or "en"). */
export function translateSearchParamsForLang(search, targetLang) {
  const src = new URLSearchParams(search || "");
  const out = new URLSearchParams();
  const toEn = targetLang === "en";
  for (const [csKey, enKey] of LANG_PARAM_PAIRS) {
    const val = (
      toEn ? src.get(enKey) || src.get(csKey) : src.get(csKey) || src.get(enKey)
    )?.trim();
    if (val) {
      let nextVal = val;
      if (csKey === "skupina") {
        const lower = val.toLowerCase();
        if (toEn && lower === "vse") nextVal = "all";
        else if (!toEn && lower === "all") nextVal = "vse";
      }
      out.set(toEn ? enKey : csKey, nextVal);
    }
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
