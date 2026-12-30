// Single-page A4 printable editorial data profiles for Czech LAU-1 districts and NUTS-3 regions.
// Preserves < 5 SDC null suppression explicitly, never ranks districts or regions, excludes all
// natural-person doctor names (aggregate counts only), and uses strict CSP-safe DOM APIs only.
import { buildDistrictPrintModel } from "./print-profile-district.mjs";
import { buildRegionPrintModel } from "./print-profile-region.mjs";
import { ensurePrintSheetContainer, renderPrintProfileSheet } from "./print-profile-sheet.mjs";

// The builders, renderer and suppression label stay part of this module's public API.
export { buildDistrictPrintModel, buildRegionPrintModel };
export { ensurePrintSheetContainer, renderPrintProfileSheet };
export { PRINT_SUPPRESSED_LABEL } from "./print-profile-format.mjs";

const EXTRA_DATA_FILES = {
  clinicsSites: "t1d-clinics-sites.json",
  cdsNetworks: "t1d-cds-networks-by-region.json",
  hospitalizations: "t1d-hospitalizations-by-region.json",
  clinicsRegion: "t1d-clinics-by-region.json",
  prescribingRegion: "t1d-device-prescribing-by-region.json",
  provenance: "provenance.json",
};

const fetchCache = new Map();

function resolveSafeRoot(rootPrefix) {
  return rootPrefix === "../.." ? "../.." : "..";
}

async function fetchCachedJson(rootPrefix, filename) {
  const safeRoot = resolveSafeRoot(rootPrefix);
  const key = safeRoot + "/" + filename;
  if (fetchCache.has(key)) return fetchCache.get(key);
  const promise = fetch(safeRoot + "/data/processed/" + filename)
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
  fetchCache.set(key, promise);
  return promise;
}

function invokeBrowserPrint(model, announceStatus) {
  const container = ensurePrintSheetContainer(document);
  renderPrintProfileSheet(model, container);
  if (document.body) {
    document.body.classList.add("print-profile-mode");
    const cleanup = () => {
      document.body.classList.remove("print-profile-mode");
    };
    window.addEventListener("afterprint", cleanup, { once: true });
  }
  if (typeof announceStatus === "function") {
    announceStatus(
      model.locale === "en"
        ? "Prepared printable A4 data profile for " + model.title + "."
        : "Připraven tiskový datový profil A4 pro: " + model.title + "."
    );
  }
  if (typeof window.print === "function") {
    window.print();
  }
}

/** Lazy-loads supplementary JSONs, builds the District A4 profile, renders `#print-profile-sheet`, and prints. */
export async function openDistrictPrintProfile({
  districtCode,
  rootPrefix = "..",
  locale = "cs",
  ndrDistrictRows = [],
  ndrTrendRows = [],
  clinicDistrictRows = [],
  commutingRows = [],
  snapshotDate = "",
  announceStatus,
}) {
  const [sitesJson, cdsJson, hospJson, provJson] = await Promise.all([
    fetchCachedJson(rootPrefix, EXTRA_DATA_FILES.clinicsSites),
    fetchCachedJson(rootPrefix, EXTRA_DATA_FILES.cdsNetworks),
    fetchCachedJson(rootPrefix, EXTRA_DATA_FILES.hospitalizations),
    snapshotDate ? Promise.resolve(null) : fetchCachedJson(rootPrefix, EXTRA_DATA_FILES.provenance),
  ]);
  const resolvedDate =
    snapshotDate || (provJson?.generatedAt ? String(provJson.generatedAt).slice(0, 10) : "");
  const model = buildDistrictPrintModel({
    districtCode,
    ndrDistrictRows,
    ndrTrendRows,
    clinicDistrictRows,
    clinicSiteRows: Array.isArray(sitesJson?.rows) ? sitesJson.rows : null,
    commutingRows,
    cdsRegionRows: Array.isArray(cdsJson?.rows) ? cdsJson.rows : [],
    hospRegionRows: Array.isArray(hospJson?.rows) ? hospJson.rows : [],
    snapshotDate: resolvedDate,
    locale,
  });
  if (!model) return false;
  invokeBrowserPrint(model, announceStatus);
  return true;
}

/** Lazy-loads supplementary JSONs, builds the Region A4 profile, renders `#print-profile-sheet`, and prints. */
export async function openRegionPrintProfile({
  regionCode,
  rootPrefix = "..",
  locale = "cs",
  ndrRegionRows = [],
  ndrTrendRows = [],
  snapshotDate = "",
  announceStatus,
}) {
  const [clinicsRegJson, sitesJson, cdsJson, hospJson, prescJson, provJson] = await Promise.all([
    fetchCachedJson(rootPrefix, EXTRA_DATA_FILES.clinicsRegion),
    fetchCachedJson(rootPrefix, EXTRA_DATA_FILES.clinicsSites),
    fetchCachedJson(rootPrefix, EXTRA_DATA_FILES.cdsNetworks),
    fetchCachedJson(rootPrefix, EXTRA_DATA_FILES.hospitalizations),
    fetchCachedJson(rootPrefix, EXTRA_DATA_FILES.prescribingRegion),
    snapshotDate ? Promise.resolve(null) : fetchCachedJson(rootPrefix, EXTRA_DATA_FILES.provenance),
  ]);
  const resolvedDate =
    snapshotDate || (provJson?.generatedAt ? String(provJson.generatedAt).slice(0, 10) : "");
  const model = buildRegionPrintModel({
    regionCode,
    ndrRegionRows,
    ndrTrendRows,
    clinicRegionRows: Array.isArray(clinicsRegJson?.rows) ? clinicsRegJson.rows : [],
    clinicSiteRows: Array.isArray(sitesJson?.rows) ? sitesJson.rows : null,
    cdsRegionRows: Array.isArray(cdsJson?.rows) ? cdsJson.rows : [],
    hospRegionRows: Array.isArray(hospJson?.rows) ? hospJson.rows : [],
    prescribingRegionRows: Array.isArray(prescJson?.rows) ? prescJson.rows : [],
    snapshotDate: resolvedDate,
    locale,
  });
  if (!model) return false;
  invokeBrowserPrint(model, announceStatus);
  return true;
}
