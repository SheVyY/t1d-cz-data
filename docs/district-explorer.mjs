// The 77-district explorer (NDR + NRPZS clinics + NR-04-46 commuting + CZSO rates): data loading,
// filters, sorting, list views and CSV export.
import { syncCustomSelect } from "./custom-select.mjs";
import { downloadCsv } from "./csv-download.mjs";
import {
  createDistrictSelection,
  getActiveDistrictCohort,
  setDistrictViewMode,
} from "./district-selection.mjs";
import { renderDistrictTableRows } from "./district-table.mjs";
import { enrichDistrictRows, renderDistrictMasterRail } from "./districts-detail.mjs";
import {
  DEFAULT_DISTRICT_SORT,
  defaultDistrictSortDir,
  filterAndSortDistrictRows,
  formatExactDistrictPct,
  parseDistrictSort,
  serializeDistrictSort,
  translateRegionName,
} from "./explorer-logic.mjs";
import { renderDistrictMobileCards } from "./mobile-views.mjs";
import { decodeDistrictUrlParams, encodeDistrictUrlParams, replacePageUrl } from "./page-url.mjs";
import {
  announceStatus,
  IS_EN,
  LOCALE,
  ROOT_PREFIX,
  setStatusRow,
  updateSortAria,
} from "./page-env.mjs";

export function initDistrictExplorer() {
  const initialViewMode = window.matchMedia("(min-width: 768px) and (max-width: 1199px)").matches
    ? "detail"
    : "table";
  const state = {
    rows: [],
    trendRows: [],
    clinicRows: [],
    commutingRows: [],
    snapshotDate: "",
    benchmarks: new Map(),
    czRates: null,
    commutingYear: 2025,
    commutingBenchmarks: { cgm: null, pump: null },
    selectedCode: "",
    pinnedCodes: [],
  };
  let lastFilteredDistrictRows = [];
  let districtsLoaded = false;
  let districtSort = { ...DEFAULT_DISTRICT_SORT };
  const { renderDistrictDetailSurfaces, openMobileDistrictInspector, selectDistrictCode } =
    createDistrictSelection(state);

  // Search, region, cohort and sort live in the address so a shared or reloaded link shows the same list (#67, #126).
  function syncDistrictListUrl({ query, region, cohort }) {
    replacePageUrl((params) => {
      const q = query.trim();
      if (q) params.set("hledat", q);
      else params.delete("hledat");
      encodeDistrictUrlParams(params, { region, cohort, locale: LOCALE });
      const sort = serializeDistrictSort(districtSort);
      if (sort) params.set("razeni", sort);
      else params.delete("razeni");
    });
  }

  function renderDistrictRows() {
    const tbody = document.getElementById("district-body");
    if (!tbody) return;
    if (!districtsLoaded) return;

    const searchEl = document.getElementById("district-search");
    const regionEl = document.getElementById("district-region");
    const countEl = document.getElementById("district-count");
    const warnEl = document.getElementById("district-cohort-warning");
    const query = searchEl && searchEl.value ? searchEl.value : "";
    const region = regionEl && regionEl.value ? regionEl.value : "";
    const cohort = getActiveDistrictCohort();

    if (warnEl) {
      warnEl.hidden = cohort !== "insulin_only_all";
    }
    const patientsHeading = document.getElementById("district-patients-heading");
    if (patientsHeading) {
      patientsHeading.textContent =
        cohort === "insulin_only_all"
          ? IS_EN
            ? "Patients (all ages, insulin-only)"
            : "Pacienti (všechny věky, jen inzulin)"
          : IS_EN
            ? "Patients 0–19 (insulin-only)"
            : "Pacienti 0–19 let (jen inzulin)";
    }

    const { cohortCount, rows: filtered } = filterAndSortDistrictRows(state.rows, {
      cohort,
      query,
      region,
      sort: districtSort,
      locale: LOCALE,
    });
    lastFilteredDistrictRows = filtered;

    if (filtered.length > 0 && !filtered.some((r) => r.district_code === state.selectedCode)) {
      const firstAlpha = [...filtered].sort((a, b) =>
        String(a.district_name || "").localeCompare(
          String(b.district_name || ""),
          IS_EN ? "en" : "cs"
        )
      )[0];
      state.selectedCode = firstAlpha ? firstAlpha.district_code : "";
    } else if (filtered.length === 0) {
      state.selectedCode = "";
    }

    updateSortAria("#okresy table", districtSort);
    const sortSelect = document.getElementById("district-sort");
    const sortValue = `${districtSort.key}-${districtSort.dir}`;
    if (sortSelect && [...sortSelect.options].some((o) => o.value === sortValue)) {
      sortSelect.value = sortValue;
      syncCustomSelect(sortSelect);
    }
    syncDistrictListUrl({ query, region, cohort });

    const districtResetBtn = document.getElementById("district-reset-filters");
    if (districtResetBtn) {
      districtResetBtn.hidden = !query.trim() && !region && cohort === "youth_0_19_insulin_only";
    }
    if (countEl) {
      countEl.textContent = IS_EN
        ? `Showing ${filtered.length} of ${cohortCount} districts`
        : `Zobrazeno ${filtered.length} z ${cohortCount} okresů`;
    }
    renderDistrictMobileCards({
      rows: filtered,
      container: document.getElementById("district-cards"),
      legendEl: document.getElementById("district-benchmark-legend"),
      benchmark: state.benchmarks.get(cohort) || null,
      isEn: IS_EN,
      locale: LOCALE,
      formatExactDistrictPct,
      translateRegionName,
      onOpenDistrict: (code, triggerEl) =>
        openMobileDistrictInspector(code, triggerEl, { syncUrl: true }),
    });
    renderDistrictMasterRail({
      rows: filtered,
      selectedCode: state.selectedCode,
      benchmark: state.benchmarks.get(cohort) || null,
      isEn: IS_EN,
      locale: LOCALE,
      translateRegionName,
      container: document.getElementById("district-rail"),
      onSelect: (code) => selectDistrictCode(code, { syncUrl: true }),
    });
    renderDistrictDetailSurfaces();
    if (filtered.length === 0) {
      setStatusRow(
        tbody,
        6,
        IS_EN
          ? "No districts match the search query."
          : "Žádný okres neodpovídá zadanému vyhledávání."
      );
      return;
    }

    renderDistrictTableRows(tbody, filtered, {
      onOpenDistrict: (code) => {
        setDistrictViewMode("detail", { announce: true });
        selectDistrictCode(code, { syncUrl: true });
      },
    });
  }

  const districtViewBtns = [...document.querySelectorAll(".district-view-btn[data-district-view]")];
  if (districtViewBtns.length > 0) {
    districtViewBtns.forEach((btn, idx) => {
      btn.addEventListener("click", () => {
        setDistrictViewMode(btn.getAttribute("data-district-view") || "table", { announce: true });
      });
      btn.addEventListener("keydown", (e) => {
        let next = null;
        if (e.key === "ArrowRight") next = (idx + 1) % districtViewBtns.length;
        else if (e.key === "ArrowLeft")
          next = (idx - 1 + districtViewBtns.length) % districtViewBtns.length;
        else if (e.key === "Home") next = 0;
        else if (e.key === "End") next = districtViewBtns.length - 1;
        if (next === null) return;
        e.preventDefault();
        const target = districtViewBtns[next];
        setDistrictViewMode(target.getAttribute("data-district-view") || "table", {
          announce: true,
        });
        target.focus();
      });
    });
    setDistrictViewMode(initialViewMode, { announce: false });
  }

  const districtSearchInput = document.getElementById("district-search");
  const districtRegionSelect = document.getElementById("district-region");
  const districtCohortSwitch = document.getElementById("district-cohort");
  const districtExportBtn = document.getElementById("district-export-csv");
  if (districtSearchInput) districtSearchInput.addEventListener("input", renderDistrictRows);
  if (districtRegionSelect) districtRegionSelect.addEventListener("change", renderDistrictRows);
  if (districtCohortSwitch) districtCohortSwitch.addEventListener("change", renderDistrictRows);
  const districtSortSelect = document.getElementById("district-sort");
  if (districtSortSelect) {
    districtSortSelect.addEventListener("change", () => {
      districtSort = parseDistrictSort(districtSortSelect.value);
      renderDistrictRows();
    });
  }
  const districtResetBtn = document.getElementById("district-reset-filters");
  if (districtResetBtn) {
    districtResetBtn.addEventListener("click", () => {
      if (districtSearchInput) districtSearchInput.value = "";
      if (districtRegionSelect) {
        districtRegionSelect.value = "";
        syncCustomSelect(districtRegionSelect);
      }
      const youthRadio = document.querySelector(
        'input[name="district-cohort"][value="youth_0_19_insulin_only"]'
      );
      if (youthRadio) youthRadio.checked = true;
      renderDistrictRows();
      if (districtSearchInput) districtSearchInput.focus();
    });
  }
  if (districtExportBtn) {
    districtExportBtn.addEventListener("click", () => {
      if (!lastFilteredDistrictRows.length) return;
      downloadCsv(
        IS_EN ? "t1d-districts-selection.csv" : "t1d-okresy-vyber.csv",
        [
          { key: "district_code", label: "district_code" },
          { key: "district_name", label: "district_name" },
          { key: "region_code", label: "region_code" },
          { key: "region_name", label: "region_name" },
          { key: "cohort", label: "cohort" },
          { key: "patients", label: "patients" },
          { key: "pct_any_sensor", label: "pct_any_sensor" },
          { key: "pct_pump", label: "pct_pump" },
          { key: "clinics_total", label: "clinics_total" },
          { key: "clinics_adult", label: "clinics_adult" },
          { key: "clinics_paediatric", label: "clinics_paediatric" },
        ],
        lastFilteredDistrictRows
      );
      announceStatus(
        IS_EN
          ? `Exported ${lastFilteredDistrictRows.length} districts to CSV.`
          : `Exportováno ${lastFilteredDistrictRows.length} okresů do CSV.`
      );
    });
  }

  for (const btn of document.querySelectorAll("#okresy th button[data-sort]")) {
    btn.addEventListener("click", () => {
      const key = btn.getAttribute("data-sort") || "district_name";
      districtSort =
        districtSort.key === key
          ? { key, dir: districtSort.dir === "asc" ? "desc" : "asc" }
          : { key, dir: defaultDistrictSortDir(key) };
      renderDistrictRows();
    });
  }

  if (document.getElementById("district-body")) {
    Promise.all([
      fetch(`${ROOT_PREFIX}/data/processed/t1d-ndr-by-district.json`).then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      }),
      fetch(`${ROOT_PREFIX}/data/processed/t1d-clinics-by-district.json`)
        .then((r) => (r.ok ? r.json() : { rows: [] }))
        .catch(() => ({ rows: [] })),
      fetch(`${ROOT_PREFIX}/data/processed/t1d-device-commuting-by-district.json`)
        .then((r) => (r.ok ? r.json() : { rows: [] }))
        .catch(() => ({ rows: [] })),
      fetch(`${ROOT_PREFIX}/data/processed/t1d-district-rates.json`)
        .then((r) => (r.ok ? r.json() : { rows: [] }))
        .catch(() => ({ rows: [] })),
      fetch(`${ROOT_PREFIX}/data/processed/t1d-ndr-trends.json`)
        .then((r) => (r.ok ? r.json() : { rows: [] }))
        .catch(() => ({ rows: [] })),
    ])
      .then(([dist, clinicsDist, commutingDist, ratesDist, trendsData]) => {
        if (!Array.isArray(dist.rows)) return;
        const trendRows = Array.isArray(trendsData?.rows) ? trendsData.rows : [];
        for (const coh of ["youth_0_19_insulin_only", "insulin_only_all"]) {
          const latest = trendRows
            .filter((tr) => tr.cohort === coh)
            .sort((a, b) => Number(b.year) - Number(a.year))[0];
          if (latest) {
            state.benchmarks.set(coh, {
              sensor: latest.pct_any_sensor ?? null,
              pump: latest.pct_pump ?? null,
            });
          }
        }
        const enriched = enrichDistrictRows(
          dist.rows,
          clinicsDist.rows || [],
          commutingDist.rows || [],
          ratesDist.rows || []
        );
        state.trendRows = trendRows;
        state.clinicRows = clinicsDist.rows || [];
        state.commutingRows = commutingDist.rows || [];
        state.rows = enriched.rows;
        state.czRates = enriched.czRates;
        state.commutingYear = enriched.commutingYear || 2025;
        state.commutingBenchmarks = enriched.commutingBenchmarks;

        if (districtRegionSelect) {
          const regions = new Map();
          for (const r of state.rows) {
            if (r.region_code && r.region_name) regions.set(r.region_code, r.region_name);
          }
          for (const [code, name] of [...regions.entries()]
            .map(([c, n]) => [c, translateRegionName(n, LOCALE)])
            .sort((a, b) => a[1].localeCompare(b[1], IS_EN ? "en" : "cs"))) {
            const opt = document.createElement("option");
            opt.value = code;
            opt.textContent = name;
            districtRegionSelect.appendChild(opt);
          }
          syncCustomSelect(districtRegionSelect);
        }

        const params = new URLSearchParams(window.location.search);
        const validDistrictCodes = new Set(
          state.rows.map((r) => String(r.district_code || "").toUpperCase()).filter(Boolean)
        );
        const validRegionCodes = new Set(
          state.rows.map((r) => String(r.region_code || "").toUpperCase()).filter(Boolean)
        );
        const urlDistrictState = decodeDistrictUrlParams(params, {
          validDistricts: validDistrictCodes,
          validRegions: validRegionCodes,
        });
        const urlQuery = (params.get("hledat") || "").trim();
        if (urlQuery && districtSearchInput) districtSearchInput.value = urlQuery.slice(0, 80);
        if (urlDistrictState.region && districtRegionSelect) {
          districtRegionSelect.value = urlDistrictState.region;
          syncCustomSelect(districtRegionSelect);
        }
        const cohortRadio = document.querySelector(
          `input[name="district-cohort"][value="${urlDistrictState.cohort}"]`
        );
        if (cohortRadio) cohortRadio.checked = true;
        districtSort = parseDistrictSort(params.get("razeni"));
        const matched = urlDistrictState.district
          ? state.rows.find(
              (r) => String(r.district_code || "").toUpperCase() === urlDistrictState.district
            )
          : null;
        if (matched) {
          state.selectedCode = matched.district_code;
          setDistrictViewMode("detail", { announce: false });
        }

        districtsLoaded = true;
        renderDistrictRows();

        if (matched) {
          if (window.matchMedia("(max-width: 767px)").matches) {
            openMobileDistrictInspector(matched.district_code, null, { syncUrl: false });
          } else {
            const activeBtn = document.querySelector(
              `#district-rail [data-district-code="${matched.district_code}"]`
            );
            if (activeBtn && typeof activeBtn.scrollIntoView === "function") {
              activeBtn.scrollIntoView({ block: "nearest" });
            }
          }
        }
      })
      .catch(() => {
        const tbody = document.getElementById("district-body");
        if (tbody) {
          setStatusRow(
            tbody,
            6,
            IS_EN
              ? "Open this page over HTTP / GitHub Pages or download data/processed/t1d-ndr-by-district.csv."
              : "Tabulku 77 okresů otevřete přes HTTP / GitHub Pages nebo stáhněte data/processed/t1d-ndr-by-district.csv."
          );
        }
      });
  }

  return {
    setSnapshotDate: (date) => {
      state.snapshotDate = date;
    },
  };
}
