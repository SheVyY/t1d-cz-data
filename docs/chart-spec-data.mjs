// Vega-Lite specs point at CSV and GeoJSON files; this swaps them for pre-parsed JSON arrays before
// embedding. Vega then never runs d3-dsv's `new Function` parser, which strict CSP forbids.
import { ROOT_PREFIX } from "./page-env.mjs";

const jsonTableCache = new Map();
const geoJsonCache = new Map();

function loadProcessedJsonRows(csvUrl) {
  const jsonUrl = csvUrl.replace(/^(?:\.\.\/)+/, `${ROOT_PREFIX}/`).replace(/\.csv$/i, ".json");
  if (!jsonTableCache.has(jsonUrl)) {
    jsonTableCache.set(
      jsonUrl,
      fetch(jsonUrl)
        .then((r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status} for ${jsonUrl}`);
          return r.json();
        })
        .then((payload) => (Array.isArray(payload?.rows) ? payload.rows : []))
        .catch((err) => {
          jsonTableCache.delete(jsonUrl);
          throw err;
        })
    );
  }
  return jsonTableCache.get(jsonUrl);
}

function loadGeoJsonFeatures(geoUrl) {
  const normalized = geoUrl.replace(/^(?:\.\.\/)+/, "").replace(/^visualizations\//, "");
  const fullUrl = `${ROOT_PREFIX}/visualizations/${normalized}`;
  if (!geoJsonCache.has(fullUrl)) {
    geoJsonCache.set(
      fullUrl,
      fetch(fullUrl)
        .then((r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status} for ${fullUrl}`);
          return r.json();
        })
        .then((geo) => (Array.isArray(geo?.features) ? geo.features : []))
        .catch((err) => {
          geoJsonCache.delete(fullUrl);
          throw err;
        })
    );
  }
  return geoJsonCache.get(fullUrl);
}

export async function resolveSpecForStrictCsp(spec) {
  const clone = { ...spec };
  if (clone.data && typeof clone.data.url === "string" && /\.csv$/i.test(clone.data.url)) {
    const rows = await loadProcessedJsonRows(clone.data.url);
    clone.data = { values: rows };
  }
  if (Array.isArray(clone.layer)) {
    clone.layer = await Promise.all(
      clone.layer.map(async (layerSpec) => {
        if (
          layerSpec?.data &&
          typeof layerSpec.data.url === "string" &&
          /\.csv$/i.test(layerSpec.data.url)
        ) {
          const rows = await loadProcessedJsonRows(layerSpec.data.url);
          return { ...layerSpec, data: { values: rows } };
        }
        return layerSpec;
      })
    );
  }
  if (Array.isArray(clone.transform)) {
    clone.transform = await Promise.all(
      clone.transform.map(async (step) => {
        const lookupUrl = step?.from?.data?.url;
        if (typeof lookupUrl === "string" && /\.geo\.json$/i.test(lookupUrl)) {
          const features = await loadGeoJsonFeatures(lookupUrl);
          return { ...step, from: { ...step.from, data: { values: features } } };
        }
        return step;
      })
    );
  }
  return clone;
}
