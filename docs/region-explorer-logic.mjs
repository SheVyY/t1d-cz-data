// Pure, DOM-free logic for the interactive Czech Region Explorer (`docs/region-explorer.mjs`).
// Runs identically in browsers under strict CSP (zero unsafe-eval) and in Node unit tests.
import { CATEGORICAL, DIVERGING, EMPTY, SEQUENTIAL, onFillInk } from "./chart-palette.mjs";
import { compareNullableNum, normQuery, translateRegionName } from "./explorer-logic.mjs";

// Selected regions take the shared series hues in fixed order, so the cap is the hue count:
// a sixth line would repeat a colour and two regions would look like one.
export const MAX_SELECTED_REGIONS = CATEGORICAL.length;

/** Colour of the n-th selected region; the dark variant is tuned for the dark page. */
export function regionSeriesColor(index, dark = false) {
  const hue = CATEGORICAL[index];
  if (!hue) return null;
  return dark ? hue.dark : hue.light;
}

export const DEFAULT_SELECTED_REGIONS = ["CZ010", "CZ042", "CZ064", "CZ031"];

export const REGION_ABBR_CS = {
  CZ010: "Praha",
  CZ020: "SČ",
  CZ031: "JČ",
  CZ032: "PL",
  CZ041: "KV",
  CZ042: "ÚL",
  CZ051: "LB",
  CZ052: "HK",
  CZ053: "PA",
  CZ063: "VY",
  CZ064: "JM",
  CZ071: "OL",
  CZ072: "ZL",
  CZ080: "MS",
};

export const REGION_ABBR_EN = {
  CZ010: "Prague",
  CZ020: "CB",
  CZ031: "SB",
  CZ032: "PL",
  CZ041: "KV",
  CZ042: "UL",
  CZ051: "LB",
  CZ052: "HK",
  CZ053: "PA",
  CZ063: "VY",
  CZ064: "SM",
  CZ071: "OL",
  CZ072: "ZL",
  CZ080: "MS",
};

export const EXPLORER_METRICS = [
  {
    id: "youth_sensor",
    source: "ndr",
    cohort: "youth_0_19_insulin_only",
    field: "pct_any_sensor",
    ciLow: "cgm_share_ci_low",
    ciHigh: "cgm_share_ci_high",
    patientsField: "patients",
    unit: "pct",
    scaleMode: "sequential",
    domain: [0, 100],
    labelCs: "Senzory CGM/FGM: mládež 0–19 let (%)",
    labelEn: "CGM/FGM sensors: youth 0–19 (%)",
    unitLabelCs: "Podíl mladých 0–19 let jen na inzulinu s hrazeným senzorem (%)",
    unitLabelEn: "Share of ages 0–19 on insulin only with a reimbursed sensor (%)",
  },
  {
    id: "youth_pump",
    source: "ndr",
    cohort: "youth_0_19_insulin_only",
    field: "pct_pump",
    ciLow: "pct_pump_ci_low",
    ciHigh: "pct_pump_ci_high",
    patientsField: "patients",
    unit: "pct",
    scaleMode: "sequential",
    domain: [0, 80],
    labelCs: "Inzulinové pumpy: mládež 0–19 let (%)",
    labelEn: "Insulin pumps: youth 0–19 (%)",
    unitLabelCs: "Podíl mladých 0–19 let jen na inzulinu s hrazenou pumpou (%)",
    unitLabelEn: "Share of ages 0–19 on insulin only with a reimbursed pump (%)",
  },
  {
    id: "u40_sensor",
    source: "ndr",
    cohort: "insulin_only_0_39",
    field: "pct_any_sensor",
    ciLow: "cgm_share_ci_low",
    ciHigh: "cgm_share_ci_high",
    patientsField: "patients",
    unit: "pct",
    scaleMode: "sequential",
    domain: [0, 100],
    labelCs: "Senzory CGM/FGM: věk 0–39 let (%)",
    labelEn: "CGM/FGM sensors: ages 0–39 (%)",
    unitLabelCs: "Podíl lidí 0–39 let jen na inzulinu s hrazeným senzorem (%)",
    unitLabelEn: "Share of ages 0–39 on insulin only with a reimbursed sensor (%)",
  },
  {
    id: "u40_pump",
    source: "ndr",
    cohort: "insulin_only_0_39",
    field: "pct_pump",
    ciLow: "pct_pump_ci_low",
    ciHigh: "pct_pump_ci_high",
    patientsField: "patients",
    unit: "pct",
    scaleMode: "sequential",
    domain: [0, 65],
    labelCs: "Inzulinové pumpy: věk 0–39 let (%)",
    labelEn: "Insulin pumps: ages 0–39 (%)",
    unitLabelCs: "Podíl lidí 0–39 let jen na inzulinu s hrazenou pumpou (%)",
    unitLabelEn: "Share of ages 0–39 on insulin only with a reimbursed pump (%)",
  },
  {
    id: "youth_rate",
    source: "rates",
    field: "youth_0_19_per_100k",
    ciLow: "youth_0_19_per_100k_ci_low",
    ciHigh: "youth_0_19_per_100k_ci_high",
    patientsField: "youth_0_19_patients",
    popField: "pop_0_19",
    unit: "rate",
    scaleMode: "diverging",
    domain: [100, 270],
    labelCs: "Prevalence mládeže 0–19 let (na 100 tis.)",
    labelEn: "Youth 0–19 prevalence (per 100k)",
    unitLabelCs: "Počet na 100 000 obyvatel 0–19 let (ČSÚ OBY02D)",
    unitLabelEn: "Rate per 100,000 inhabitants ages 0–19 (CZSO OBY02D)",
  },
  {
    id: "esp2013_asr",
    source: "rates",
    field: "insulin_only_all_asr_esp2013",
    ciLow: "asr_esp2013_ci_low",
    ciHigh: "asr_esp2013_ci_high",
    patientsField: "insulin_only_all_patients",
    popField: "pop_total",
    unit: "rate",
    scaleMode: "diverging",
    domain: [350, 1100],
    labelCs:
      "Všichni na inzulinu: ESP 2013 (skupina podle léčby, většinou 2. typ; ne výskyt 1. typu)",
    labelEn:
      "All insulin-only: ESP 2013 ASR (therapy-based group, mostly type 2; not type 1 incidence)",
    unitLabelCs:
      "Věkově standardizovaná míra ESP 2013 na 100 000 obyvatel (skupina podle léčby, většinou dospělí s 2. typem; ne výskyt 1. typu · referenční linie: populačně vážený průměr 14 krajů)",
    unitLabelEn:
      "ESP 2013 age-standardized rate per 100,000 inhabitants (therapy-based group, mostly adults with type 2 diabetes; not type 1 incidence · reference line: pop.-weighted mean of 14 regions)",
  },
];

export function getMetricDef(metricId) {
  return EXPLORER_METRICS.find((m) => m.id === metricId) || EXPLORER_METRICS[0];
}

function toFiniteOrNull(v) {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/**
 * Extracts time-series data for all 14 NUTS-3 Czech regions plus the exact national benchmark,
 * preserving every < 5 SDC suppressed cell as null (never substituting 0 or interpolating).
 */
export function buildMetricSeries(
  metricId,
  { regionRows = [], trendRows = [], rateRows = [], locale = "cs" }
) {
  const metric = getMetricDef(metricId);
  const byRegion = new Map();
  const yearsSet = new Set();
  const czByYear = new Map();
  let benchmarkMode = "national_exact";

  if (metric.source === "ndr") {
    for (const r of regionRows) {
      if (r.cohort !== metric.cohort || !r.region_code || r.region_code === "CZ099") continue;
      const year = Number(r.year);
      if (!Number.isFinite(year)) continue;
      yearsSet.add(year);
      if (!byRegion.has(r.region_code)) {
        byRegion.set(r.region_code, {
          code: r.region_code,
          name: translateRegionName(r.region_name, locale),
          nameCs: r.region_name,
          points: new Map(),
        });
      }
      byRegion.get(r.region_code).points.set(year, {
        year,
        value: toFiniteOrNull(r[metric.field]),
        ciLow: toFiniteOrNull(r[metric.ciLow]),
        ciHigh: toFiniteOrNull(r[metric.ciHigh]),
        patients: toFiniteOrNull(r[metric.patientsField]),
        suppressed: toFiniteOrNull(r[metric.field]) === null,
      });
    }
    for (const t of trendRows) {
      if (t.cohort !== metric.cohort) continue;
      const year = Number(t.year);
      if (!Number.isFinite(year)) continue;
      czByYear.set(year, toFiniteOrNull(t[metric.field]));
    }
  } else {
    const weightedSums = new Map();
    const exactCzByYear = new Map();
    for (const r of rateRows) {
      if (!r.region_code || r.region_code === "CZ099") continue;
      const year = Number(r.year);
      if (!Number.isFinite(year)) continue;
      const val = toFiniteOrNull(r[metric.field]);
      if (r.region_code === "CZ") {
        // Use a published direct national row when present in `t1d-regional-rates-esp2013.json`.
        exactCzByYear.set(year, val);
        continue;
      }
      yearsSet.add(year);
      const pop = toFiniteOrNull(r[metric.popField]);
      const pats = toFiniteOrNull(r[metric.patientsField]);
      if (!byRegion.has(r.region_code)) {
        byRegion.set(r.region_code, {
          code: r.region_code,
          name: translateRegionName(r.region_name, locale),
          nameCs: r.region_name,
          points: new Map(),
        });
      }
      byRegion.get(r.region_code).points.set(year, {
        year,
        value: val,
        ciLow: toFiniteOrNull(r[metric.ciLow]),
        ciHigh: toFiniteOrNull(r[metric.ciHigh]),
        patients: pats,
        suppressed: val === null,
      });
      if (val !== null && pop !== null && pop > 0) {
        const cur = weightedSums.get(year) || { num: 0, den: 0 };
        if (metric.id === "youth_rate" && pats !== null) {
          cur.num += pats * 100000;
          cur.den += pop;
        } else {
          cur.num += val * pop;
          cur.den += pop;
        }
        weightedSums.set(year, cur);
      }
    }
    let usedWeightedAsrFallback = false;
    for (const year of yearsSet) {
      if (exactCzByYear.has(year)) {
        czByYear.set(year, exactCzByYear.get(year));
      } else {
        const acc = weightedSums.get(year);
        czByYear.set(year, acc && acc.den > 0 ? Math.round((acc.num / acc.den) * 100) / 100 : null);
        // Direct national ESP 2013 standardization requires 18 age strata not present in regional
        // totals, so label the population-weighted mean of 14 regional ASRs explicitly.
        if (metric.id === "esp2013_asr") usedWeightedAsrFallback = true;
      }
    }
    if (usedWeightedAsrFallback) benchmarkMode = "weighted_regional_mean";
  }

  const years = [...yearsSet].sort((a, b) => a - b);
  const latestYear = years.length > 0 ? years[years.length - 1] : 2025;
  const regions = [...byRegion.values()].sort((a, b) => a.code.localeCompare(b.code));
  return { metric, years, latestYear, czByYear, benchmarkMode, byRegion, regions };
}

/**
 * Deterministic collision-avoidance layout for right-end direct line labels.
 * Preserves top-to-bottom rank order and guarantees at least `minGap` px between labels.
 */
export function resolveDirectLabelY(items, { minY = 14, maxY = 290, minGap = 16 } = {}) {
  if (!Array.isArray(items) || items.length === 0) return [];
  const sorted = items
    .map((item) => ({
      ...item,
      labelY: Math.max(minY, Math.min(maxY, Number(item.targetY))),
    }))
    .sort((a, b) => a.targetY - b.targetY);

  // Forward pass: push overlapping labels downward.
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].labelY - sorted[i - 1].labelY < minGap) {
      sorted[i].labelY = sorted[i - 1].labelY + minGap;
    }
  }
  // If bottom overflowed, shift backward upward within [minY, maxY].
  const last = sorted[sorted.length - 1];
  if (last.labelY > maxY) {
    last.labelY = maxY;
    for (let i = sorted.length - 2; i >= 0; i--) {
      if (sorted[i + 1].labelY - sorted[i].labelY < minGap) {
        sorted[i].labelY = Math.max(minY, sorted[i + 1].labelY - minGap);
      }
    }
  }
  return sorted.map((item) => ({
    ...item,
    labelY: Math.round(item.labelY * 10) / 10,
    shifted: Math.abs(item.labelY - item.targetY) > 2.5,
  }));
}

/**
 * Snyder Albers / Conic Equal-Area projection centered on Czechia
 * (lon0 = 15.5 deg E, lat0 = 49.8 deg N, standard parallels 48.8 & 50.8 deg N).
 */
const DEG = Math.PI / 180;
const LON0 = 15.5 * DEG;
const PHI0 = 49.8 * DEG;
const PHI1 = 48.8 * DEG;
const PHI2 = 50.8 * DEG;
const CONIC_N = 0.5 * (Math.sin(PHI1) + Math.sin(PHI2));
const CONIC_C = Math.cos(PHI1) ** 2 + 2 * CONIC_N * Math.sin(PHI1);
const RHO0 = Math.sqrt(CONIC_C - 2 * CONIC_N * Math.sin(PHI0)) / CONIC_N;

export function projectCzEqualArea(lon, lat) {
  const phi = lat * DEG;
  const lam = lon * DEG;
  const rho = Math.sqrt(Math.max(0, CONIC_C - 2 * CONIC_N * Math.sin(phi))) / CONIC_N;
  const theta = CONIC_N * (lam - LON0);
  return [rho * Math.sin(theta), -(RHO0 - rho * Math.cos(theta))];
}

/**
 * Projects Eurostat GISCO Czech NUTS-3 GeoJSON polygons into crisp equal-area SVG path strings
 * and label positions scaled cleanly to `(width, height)`.
 */
export function buildCzMapPaths(features, width = 640, height = 340, pad = 22) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  const ringsByFeature = features.map((feat) => {
    const geom = feat?.geometry;
    const polys =
      geom?.type === "MultiPolygon"
        ? geom.coordinates
        : geom?.type === "Polygon"
          ? [geom.coordinates]
          : [];
    const projectedPolys = polys.map((poly) =>
      poly.map((ring) =>
        ring.map(([lon, lat]) => {
          const [px, py] = projectCzEqualArea(lon, lat);
          if (px < minX) minX = px;
          if (px > maxX) maxX = px;
          if (py < minY) minY = py;
          if (py > maxY) maxY = py;
          return [px, py];
        })
      )
    );
    return { feat, projectedPolys };
  });

  const spanX = Math.max(1e-9, maxX - minX);
  const spanY = Math.max(1e-9, maxY - minY);
  const topSpace = pad + 18;
  const scale = Math.min((width - pad * 2) / spanX, (height - topSpace - pad) / spanY);
  const offsetX = (width - spanX * scale) / 2 - minX * scale;
  const offsetY = topSpace + (height - topSpace - pad - spanY * scale) / 2 - minY * scale;

  const toScreen = (px, py) => [
    Math.round((px * scale + offsetX) * 10) / 10,
    Math.round((py * scale + offsetY) * 10) / 10,
  ];
  const projectLonLat = (lon, lat) => {
    const [px, py] = projectCzEqualArea(lon, lat);
    return toScreen(px, py);
  };

  return ringsByFeature.map(({ feat, projectedPolys }) => {
    const props = feat.properties || {};
    const dParts = [];
    for (const poly of projectedPolys) {
      for (const ring of poly) {
        if (ring.length === 0) continue;
        const cmds = ring.map(([px, py], i) => {
          const [sx, sy] = toScreen(px, py);
          return `${i === 0 ? "M" : "L"}${sx},${sy}`;
        });
        dParts.push(`${cmds.join("")}Z`);
      }
    }
    const baseLon =
      props.region_code === "CZ071" ? Number(props.label_lon) + 0.12 : Number(props.label_lon);
    const [labelX, labelY] = projectLonLat(baseLon, Number(props.label_lat));
    const [calloutX, calloutY] = projectLonLat(14.32, 51.14);
    return {
      code: props.region_code,
      nameCs: props.region_name,
      nameEn: props.region_name_en,
      d: dParts.join(" "),
      labelX,
      labelY,
      calloutX,
      calloutY,
    };
  });
}

function lerpHex(hexA, hexB, t) {
  const clamped = Math.max(0, Math.min(1, t));
  const a = parseInt(hexA.slice(1), 16);
  const b = parseInt(hexB.slice(1), 16);
  const r = Math.round(((a >> 16) & 255) + (((b >> 16) & 255) - ((a >> 16) & 255)) * clamped);
  const g = Math.round(((a >> 8) & 255) + (((b >> 8) & 255) - ((a >> 8) & 255)) * clamped);
  const bl = Math.round((a & 255) + ((b & 255) - (a & 255)) * clamped);
  return `#${((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1)}`;
}

/** Walks a light-to-dark list of stops, so the map uses the same steps as the static charts. */
function rampHex(stops, t) {
  const clamped = Math.max(0, Math.min(1, t));
  const pos = clamped * (stops.length - 1);
  const i = Math.min(Math.floor(pos), stops.length - 2);
  return lerpHex(stops[i], stops[i + 1], pos - i);
}

/**
 * Returns fill color and high-contrast label color for a Czech region polygon on the map.
 * Null (< 5 SDC) values render in the shared "no data" fill, never 0.
 * Label ink is picked by contrast, so it stays readable on every step in both themes.
 */
export function resolveMapFill(value, benchmark, metric, dark = false) {
  const mode = dark ? "dark" : "light";
  if (value === null || value === undefined || !Number.isFinite(Number(value))) {
    const fill = EMPTY[mode];
    return { fill, ink: onFillInk(fill), suppressed: true };
  }
  let fill;
  if (metric.scaleMode === "diverging" && benchmark && benchmark > 0) {
    const relPct = ((value - benchmark) / benchmark) * 100;
    const clamped = Math.max(-35, Math.min(35, relPct));
    const [below, middle, above] = DIVERGING[mode];
    fill = lerpHex(middle, clamped < 0 ? below : above, Math.abs(clamped) / 35);
  } else {
    const [lo, hi] = metric.domain || [0, 100];
    fill = rampHex(SEQUENTIAL[mode], hi > lo ? (value - lo) / (hi - lo) : 0);
  }
  return { fill, ink: onFillInk(fill), suppressed: false };
}

export function formatMetricValue(val, unit, locale = "cs") {
  const isEn = locale === "en";
  if (val === null || val === undefined || !Number.isFinite(Number(val))) {
    return isEn ? "suppressed (privacy)" : "skryto (ochrana soukromí)";
  }
  const n = Number(val);
  if (unit === "pct") {
    return isEn
      ? `${n.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`
      : `${n.toLocaleString("cs-CZ", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`;
  }
  return n.toLocaleString(isEn ? "en-US" : "cs-CZ", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
}

// Percentage-point gaps are spelled out ("p. b." confused readers, issue #65). A table puts the unit
// in its column header and passes { withUnit: false } so each cell stays a bare signed number.
export function formatBenchmarkDiff(val, benchmark, unit, locale = "cs", { withUnit = true } = {}) {
  const isEn = locale === "en";
  if (
    val === null ||
    val === undefined ||
    benchmark === null ||
    benchmark === undefined ||
    !Number.isFinite(Number(val)) ||
    !Number.isFinite(Number(benchmark))
  ) {
    return "-";
  }
  if (unit === "pct") {
    const diff = Number(val) - Number(benchmark);
    const sign = diff > 0 ? "+" : diff < 0 ? "-" : "";
    const abs = Math.abs(diff).toLocaleString(isEn ? "en-US" : "cs-CZ", {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    });
    if (!withUnit) return `${sign}${abs}`;
    // Czech decimals take the genitive singular: "14,3 procentního bodu".
    return `${sign}${abs} ${isEn ? "percentage points" : "procentního bodu"}`;
  }
  if (Number(benchmark) === 0) return "-";
  const rel = ((Number(val) - Number(benchmark)) / Number(benchmark)) * 100;
  const sign = rel > 0 ? "+" : rel < 0 ? "-" : "";
  const abs = Math.abs(rel).toLocaleString(isEn ? "en-US" : "cs-CZ", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  return isEn ? `${sign}${abs}%` : `${sign}${abs} %`;
}

export function filterRegionsByQuery(regions, query) {
  const q = normQuery(query);
  if (!q) return regions;
  return regions.filter((r) => normQuery(`${r.name} ${r.nameCs} ${r.code}`).includes(q));
}

export function buildRegionTableRows(
  seriesData,
  year,
  sort = { key: "value", dir: "desc" },
  locale = "cs"
) {
  const czVal = seriesData.czByYear.get(year) ?? null;
  const rows = seriesData.regions.map((r) => {
    const pt = r.points.get(year);
    const value = pt ? pt.value : null;
    const diff =
      value !== null && czVal !== null
        ? seriesData.metric.unit === "pct"
          ? value - czVal
          : czVal > 0
            ? ((value - czVal) / czVal) * 100
            : null
        : null;
    return {
      year,
      code: r.code,
      name: r.name,
      value,
      diff,
      ciLow: pt ? pt.ciLow : null,
      ciHigh: pt ? pt.ciHigh : null,
      patients: pt ? pt.patients : null,
      suppressed: value === null,
    };
  });
  const cmpLocale = locale === "en" ? "en" : "cs";
  rows.sort((a, b) => {
    if (sort.key === "name") {
      const c = a.name.localeCompare(b.name, cmpLocale);
      return sort.dir === "desc" ? -c : c;
    }
    const c = compareNullableNum(a[sort.key], b[sort.key], sort.dir);
    return c !== 0 ? c : a.name.localeCompare(b.name, cmpLocale);
  });
  return rows;
}

// Shareable explorer state lives in the query (issue #65), so a view can be sent to a colleague.
// Czech keys match the page's other filters (hledat, kraj, razeni); defaults are left out.
export const DEFAULT_METRIC_ID = "youth_pump";
const VIEW_TO_PARAM = { map: "mapa", table: "tabulka" };
const PARAM_TO_VIEW = { mapa: "map", tabulka: "table" };

export function parseExplorerUrlState(params, { maxSelected = MAX_SELECTED_REGIONS } = {}) {
  const out = {};
  const metricId = params.get("ukazatel");
  if (metricId && EXPLORER_METRICS.some((m) => m.id === metricId)) out.metricId = metricId;
  const view = PARAM_TO_VIEW[params.get("pohled") ?? ""];
  if (view) out.view = view;
  const codes = [];
  for (const raw of (params.get("kraje") ?? "").split(",")) {
    const code = raw.trim().toUpperCase();
    if (REGION_ABBR_CS[code] && !codes.includes(code)) codes.push(code);
  }
  if (codes.length > 0) out.selected = codes.slice(0, maxSelected);
  const year = Number(params.get("rok"));
  if (Number.isInteger(year) && year >= 2000 && year <= 2100) out.year = year;
  return out;
}

export function writeExplorerUrlState(params, { metricId, view, selected, year, latestYear }) {
  const put = (key, value) => (value ? params.set(key, value) : params.delete(key));
  put("ukazatel", metricId !== DEFAULT_METRIC_ID ? metricId : null);
  put("pohled", VIEW_TO_PARAM[view] ?? null);
  const isDefaultSelection =
    selected.length === DEFAULT_SELECTED_REGIONS.length &&
    selected.every((code, i) => code === DEFAULT_SELECTED_REGIONS[i]);
  put("kraje", isDefaultSelection ? null : selected.join(","));
  // The year slider only exists in the map and table views.
  put("rok", view !== "line" && year !== latestYear ? String(year) : null);
}

// Exported charts have room for full names, so they drop only the generic part ("kraj").
export function shortRegionName(name) {
  return String(name)
    .replace(/^Hlavní město /, "")
    .replace(/^Kraj /, "")
    .replace(/ kraj$/, "");
}

export function explorerSourceLine(metric, locale = "cs") {
  const isEn = locale === "en";
  const sources =
    metric.source === "rates"
      ? `ÚZIS NDR (NR-18-01), ${isEn ? "CZSO" : "ČSÚ"} OBY02D`
      : "ÚZIS NDR (NR-18-01)";
  return `${isEn ? "Source" : "Zdroj"}: ${sources} · CC BY 4.0 · data.sjednickou.cz`;
}

/** What an exported picture does not show; it travels with the file, so it cannot stay on the page. */
export function explorerLimitLine(metric, locale = "cs") {
  const isEn = locale === "en";
  if (metric.source === "rates") {
    return isEn
      ? "Not shown: type 1 alone or why regions differ. It is not a ranking."
      : "Graf neukazuje samotný 1. typ ani důvod rozdílů. Nejde o pořadí krajů.";
  }
  return isEn
    ? "Not shown: treatment results (HbA1c, time in range) or devices people buy themselves. It is not a ranking."
    : "Graf neukazuje výsledky léčby (HbA1c, čas v cílovém rozmezí) ani pomůcky koupené za vlastní. Nejde o pořadí krajů.";
}

export function explorerExportFilename(metricId, view, { years = [], year }, ext) {
  if (view === "line" && years.length > 0) {
    return `t1d-regions-${metricId}-${years[0]}-${years[years.length - 1]}.${ext}`;
  }
  return `t1d-regions-${metricId}${view === "map" ? "-map" : ""}-${year}.${ext}`;
}

// Long format grouped by region (benchmark first), so each block reads top to bottom in a sheet.
export function buildLineCsvRows(seriesData, selectedCodes, benchmarkName) {
  const benchmarkCode = seriesData.benchmarkMode === "weighted_regional_mean" ? "CZ_MEAN_14" : "CZ";
  const rows = seriesData.years.map((year) => ({
    year,
    code: benchmarkCode,
    name: benchmarkName,
    value: seriesData.czByYear.get(year) ?? null,
    ciLow: null,
    ciHigh: null,
    patients: null,
  }));
  for (const code of selectedCodes) {
    const reg = seriesData.byRegion.get(code);
    if (!reg) continue;
    for (const year of seriesData.years) {
      const pt = reg.points.get(year);
      rows.push({
        year,
        code,
        name: reg.name,
        value: pt ? pt.value : null,
        ciLow: pt ? pt.ciLow : null,
        ciHigh: pt ? pt.ciHigh : null,
        patients: pt ? pt.patients : null,
      });
    }
  }
  return rows;
}
