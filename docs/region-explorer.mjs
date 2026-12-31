// Interactive OWID-style Czech Region Explorer (Line | Map | Table) + 4-step intro story strip
// and inline glossary popovers for data.sjednickou.cz (#283). Strict CSP-safe (zero unsafe-eval).
import { serializeSafeCsv } from "./explorer-logic.mjs";
import { isDarkTheme, onThemeChange } from "./mobile-shell.mjs";
import { replacePageUrl } from "./page-url.mjs";
import { openRegionPrintProfile } from "./print-profile.mjs";
import { composeExportSvg, serializeSvg, svgToPngBlob } from "./region-explorer-export.mjs";
import { downloadBlob } from "./browser-actions.mjs";
import {
  buildCzMapPaths,
  buildLineCsvRows,
  buildMetricSeries,
  buildRegionTableRows,
  DEFAULT_METRIC_ID,
  DEFAULT_SELECTED_REGIONS,
  EXPLORER_METRICS,
  explorerExportFilename,
  explorerLimitLine,
  explorerSourceLine,
  filterRegionsByQuery,
  formatBenchmarkDiff,
  formatMetricValue,
  parseExplorerUrlState,
  REGION_ABBR_CS,
  REGION_ABBR_EN,
  MAX_SELECTED_REGIONS,
  regionSeriesColor,
  writeExplorerUrlState,
} from "./region-explorer-logic.mjs";
import { initExplorerGlossary } from "./region-explorer-glossary.mjs";
import { renderLineView } from "./region-explorer-line.mjs";
import { renderMapView } from "./region-explorer-map.mjs";
import { renderTableView } from "./region-explorer-table.mjs";

const MAX_SELECTED = MAX_SELECTED_REGIONS;

export function initIntroStoryStepper({ onJumpToChart } = {}) {
  const root = document.getElementById("uvod-pribeh");
  if (!root) return;
  const tabs = [...root.querySelectorAll(".story-step-btn[data-step]")];
  const panels = [...root.querySelectorAll(".story-panel[data-step]")];
  const prevBtn = root.querySelector("#story-prev");
  const nextBtn = root.querySelector("#story-next");
  const counterEl = root.querySelector("#story-counter");
  if (tabs.length === 0 || panels.length === 0) return;

  let activeIdx = 0;

  function renderStep(nextIdx, focusTab = false) {
    activeIdx = Math.max(0, Math.min(tabs.length - 1, nextIdx));
    tabs.forEach((btn, i) => {
      const sel = i === activeIdx;
      btn.setAttribute("aria-selected", sel ? "true" : "false");
      btn.setAttribute("tabindex", sel ? "0" : "-1");
      if (sel && focusTab) btn.focus();
    });
    panels.forEach((panel, i) => {
      panel.hidden = i !== activeIdx;
    });
    if (prevBtn) prevBtn.disabled = activeIdx === 0;
    if (nextBtn) nextBtn.disabled = activeIdx === tabs.length - 1;
    if (counterEl) counterEl.textContent = `${activeIdx + 1} / ${tabs.length}`;
  }

  tabs.forEach((btn, idx) => {
    btn.addEventListener("click", () => renderStep(idx));
    btn.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") {
        e.preventDefault();
        renderStep((idx + 1) % tabs.length, true);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        renderStep((idx - 1 + tabs.length) % tabs.length, true);
      } else if (e.key === "Home") {
        e.preventDefault();
        renderStep(0, true);
      } else if (e.key === "End") {
        e.preventDefault();
        renderStep(tabs.length - 1, true);
      }
    });
  });

  if (prevBtn) prevBtn.addEventListener("click", () => renderStep(activeIdx - 1));
  if (nextBtn) nextBtn.addEventListener("click", () => renderStep(activeIdx + 1));

  for (const link of root.querySelectorAll("a[data-jump-group]")) {
    link.addEventListener("click", () => {
      const grp = link.getAttribute("data-jump-group");
      if (grp && typeof onJumpToChart === "function") onJumpToChart(grp);
    });
  }

  renderStep(0);
}

export function initRegionExplorer({ rootPrefix, locale = "cs", announceStatus = () => {} }) {
  const root = document.getElementById("srovnavac-kraju");
  if (!root) return;
  const isEn = locale === "en";
  const abbrMap = isEn ? REGION_ABBR_EN : REGION_ABBR_CS;

  const metricSelect = root.querySelector("#rex-metric");
  const viewTabs = [...root.querySelectorAll(".rex-view-tab[data-view]")];
  const stageEl = root.querySelector("#rex-stage");
  const readoutEl = root.querySelector("#rex-readout");
  const searchInput = root.querySelector("#rex-search");
  const pickerList = root.querySelector("#rex-picker-list");
  const resetBtn = root.querySelector("#rex-reset");
  const yearWrap = root.querySelector("#rex-year-wrap");
  const yearSlider = root.querySelector("#rex-year");
  const yearValEl = root.querySelector("#rex-year-val");
  const metricNoteEl = root.querySelector("#rex-metric-note");
  const glossaryPanel = root.querySelector("#rex-glossary-panel");
  const glossaryBtns = [...root.querySelectorAll(".glossary-term[data-glossary-key]")];
  const exportBtns = [...root.querySelectorAll(".rex-export-btn[data-format]")];

  if (!metricSelect || !stageEl || !pickerList) return;

  initExplorerGlossary({ glossaryPanel, glossaryBtns, locale, isEn });

  // Populate metric selector cleanly.
  metricSelect.replaceChildren();
  for (const m of EXPLORER_METRICS) {
    const opt = document.createElement("option");
    opt.value = m.id;
    opt.textContent = isEn ? m.labelEn : m.labelCs;
    metricSelect.appendChild(opt);
  }

  const state = {
    metricId: DEFAULT_METRIC_ID,
    view: "line",
    selected: [...DEFAULT_SELECTED_REGIONS],
    activeProfileRegion: DEFAULT_SELECTED_REGIONS[0],
    year: 2025,
    focusYear: 2025,
    hoverRegion: null,
    search: "",
    tableSort: { key: "value", dir: "desc" },
    raw: null,
    mapPaths: null,
  };
  // A shared link opens the same metric, view, regions and year (validated, unknown values dropped).
  const urlState = parseExplorerUrlState(new URLSearchParams(window.location.search), {
    maxSelected: MAX_SELECTED,
  });
  const restoredFromUrl = Object.keys(urlState).length > 0;
  if (urlState.metricId) state.metricId = urlState.metricId;
  if (urlState.view) state.view = urlState.view;
  if (urlState.selected) {
    state.selected = urlState.selected;
    state.activeProfileRegion = urlState.selected[0] || DEFAULT_SELECTED_REGIONS[0];
  }
  if (urlState.year) state.year = urlState.year;
  metricSelect.value = state.metricId;

  function syncUrl() {
    const series = getSeries();
    if (!series) return;
    replacePageUrl((params) =>
      writeExplorerUrlState(params, {
        metricId: state.metricId,
        view: state.view,
        selected: state.selected,
        year: state.year,
        latestYear: series.latestYear,
      })
    );
  }

  function colorForRegion(code, dark = isDarkTheme()) {
    return regionSeriesColor(state.selected.indexOf(code), dark) ?? "#94a3b8";
  }

  function getSeries() {
    if (!state.raw) return null;
    return buildMetricSeries(state.metricId, { ...state.raw, locale });
  }

  const viewContext = {
    state,
    locale,
    isEn,
    abbrMap,
    stageEl,
    colorForRegion,
    benchmarkLabel,
    renderReadout,
    toggleRegion,
  };

  const limitNote = document.createElement("p");
  limitNote.className = "rex-limit-note";
  limitNote.textContent = isEn
    ? `${MAX_SELECTED} of ${MAX_SELECTED} regions selected. Remove one to add another.`
    : `Vybráno ${MAX_SELECTED} krajů z ${MAX_SELECTED}. Další přidáte, až některý odeberete.`;

  // Right above the place that was clicked: the list, or the map and the table.
  function showLimitNote(beforeEl) {
    beforeEl.before(limitNote);
    announceStatus(limitNote.textContent);
  }

  function toggleRegion(code, sourceCheckbox = null) {
    const idx = state.selected.indexOf(code);
    if (idx >= 0) {
      if (state.selected.length <= 1) {
        if (sourceCheckbox) sourceCheckbox.checked = true;
        announceStatus(
          isEn
            ? "At least one region must remain selected."
            : "Alespoň jeden kraj musí zůstat vybraný."
        );
        return;
      }
      state.selected = state.selected.filter((c) => c !== code);
      if (state.activeProfileRegion === code) {
        state.activeProfileRegion = state.selected[0] || DEFAULT_SELECTED_REGIONS[0];
      }
    } else if (state.selected.length >= MAX_SELECTED) {
      // A full selection stays as it is: dropping the first region would change it unasked.
      if (sourceCheckbox) sourceCheckbox.checked = false;
      showLimitNote(sourceCheckbox ? pickerList : stageEl);
      return;
    } else {
      state.activeProfileRegion = code;
      state.selected = [...state.selected, code];
    }
    renderAll();
    syncUrl();
  }

  function benchmarkLabel(series, short = false) {
    const isWeighted = series.benchmarkMode === "weighted_regional_mean";
    if (short) {
      if (isWeighted) return isEn ? "14-reg. mean" : "Váž. průměr";
      return isEn ? "CZ avg" : "ČR";
    }
    if (isWeighted) return isEn ? "Weighted 14-region mean" : "Vážený průměr 14 krajů";
    return isEn ? "CZ average" : "Průměr ČR";
  }

  function renderReadout(series) {
    if (!readoutEl) return;
    readoutEl.replaceChildren();
    const yr = state.view === "line" ? state.focusYear : state.year;
    const czVal = series.czByYear.get(yr) ?? null;
    const vsLabel =
      series.benchmarkMode === "weighted_regional_mean"
        ? isEn
          ? "vs. 14-reg. mean"
          : "oproti průměru krajů"
        : isEn
          ? "vs. CZ avg"
          : "oproti ČR";

    if (state.view === "map" && state.hoverRegion) {
      const reg = series.byRegion.get(state.hoverRegion);
      const pt = reg?.points.get(yr);
      const valTxt = formatMetricValue(pt ? pt.value : null, series.metric.unit, locale);
      const diffTxt = formatBenchmarkDiff(pt ? pt.value : null, czVal, series.metric.unit, locale);
      const ciTxt =
        pt && pt.ciLow !== null && pt.ciHigh !== null
          ? ` (95% CI: ${formatMetricValue(pt.ciLow, series.metric.unit, locale)}–${formatMetricValue(pt.ciHigh, series.metric.unit, locale)})`
          : "";
      const summary = document.createElement("span");
      summary.textContent = `${reg ? reg.name : state.hoverRegion} (${yr}): ${valTxt}${ciTxt} · ${vsLabel}: ${diffTxt}`;
      readoutEl.appendChild(summary);
      return;
    }

    const head = document.createElement("span");
    head.className = "rex-readout-year";
    head.textContent = `${yr} · ${benchmarkLabel(series)}: ${formatMetricValue(czVal, series.metric.unit, locale)}`;
    readoutEl.appendChild(head);

    for (const code of state.selected) {
      const reg = series.byRegion.get(code);
      if (!reg) continue;
      const pt = reg.points.get(yr);
      const chip = document.createElement("span");
      chip.className = "rex-readout-item";
      const dot = document.createElement("span");
      dot.className = "rex-swatch";
      dot.style.backgroundColor = colorForRegion(code);
      const txt = document.createElement("span");
      txt.textContent = `${reg.name}: ${formatMetricValue(pt ? pt.value : null, series.metric.unit, locale)}`;
      chip.append(dot, txt);
      readoutEl.appendChild(chip);
    }
  }

  function renderPicker(series) {
    const filtered = filterRegionsByQuery(series.regions, state.search);
    const refYear = state.view === "line" ? series.latestYear : state.year;
    pickerList.replaceChildren();
    for (const reg of filtered) {
      const pt = reg.points.get(refYear);
      const val = pt ? pt.value : null;
      const isSelected = state.selected.includes(reg.code);
      const row = document.createElement("label");
      row.className = isSelected ? "rex-picker-row is-selected" : "rex-picker-row";
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = isSelected;
      cb.addEventListener("change", () => toggleRegion(reg.code, cb));
      const sw = document.createElement("span");
      sw.className = "rex-swatch";
      sw.style.backgroundColor = isSelected ? colorForRegion(reg.code) : "transparent";
      sw.style.borderColor = isSelected ? colorForRegion(reg.code) : "#cbd5e1";
      const name = document.createElement("span");
      name.className = "rex-picker-name";
      name.textContent = reg.name;
      const valEl = document.createElement("span");
      valEl.className = val === null ? "rex-picker-val is-sdc" : "rex-picker-val";
      if (val === null) {
        valEl.textContent = isEn ? "suppressed (SDC)" : "skryto (SDC)";
        valEl.title = isEn
          ? "Suppressed for disclosure control (primary 1–4 or complementary suppression; not zero)"
          : "Skryto kvůli ochraně důvěrnosti (primární 1–4 nebo doplňkové potlačení; nejde o nulu)";
      } else {
        valEl.textContent = formatMetricValue(val, series.metric.unit, locale);
      }
      row.append(cb, sw, name, valEl);
      pickerList.appendChild(row);
    }
  }

  function exportCsv(series) {
    const metric = series.metric;
    const base = [
      { key: "year", label: "year" },
      { key: "code", label: "region_code" },
      { key: "name", label: isEn ? "region" : "kraj" },
      { key: "value", label: metric.field },
      { key: "ciLow", label: metric.ciLow },
      { key: "ciHigh", label: metric.ciHigh },
    ];
    // The line view exports every year of the chosen regions; map and table export one year, all regions.
    if (state.view === "line") {
      const rows = buildLineCsvRows(series, state.selected, benchmarkLabel(series));
      return serializeSafeCsv([...base, { key: "patients", label: "patients" }], rows);
    }
    // The difference is computed from two floats; round it so the CSV shows 4.77, not 4.769999999999996.
    const rows = buildRegionTableRows(series, state.year, state.tableSort, locale).map((row) => ({
      ...row,
      diff: Number.isFinite(row.diff) ? Math.round(row.diff * 100) / 100 : row.diff,
    }));
    const diffLabel =
      series.benchmarkMode === "weighted_regional_mean"
        ? "diff_vs_weighted_regional_mean"
        : "diff_vs_cz";
    return serializeSafeCsv(
      [...base, { key: "diff", label: diffLabel }, { key: "patients", label: "patients" }],
      rows
    );
  }

  function exportChartSvg(series) {
    const metric = series.metric;
    const drawn =
      state.view === "map"
        ? renderMapView(viewContext, series, { forExport: true })
        : renderLineView(viewContext, series, { forExport: true });
    if (!drawn) return null;
    const first = series.years[0];
    const last = series.years[series.years.length - 1];
    const subtitle =
      state.view === "map"
        ? `${isEn ? "Regions" : "Kraje"}, ${state.year}`
        : `${isEn ? "Regions" : "Kraje"}, ${first}–${last} · ${isEn ? "dashed line" : "přerušovaná čára"}: ${benchmarkLabel(series)}`;
    return composeExportSvg({
      chart: drawn.svg,
      chartWidth: drawn.width,
      chartHeight: drawn.height,
      title: isEn ? metric.unitLabelEn : metric.unitLabelCs,
      subtitle,
      limit: explorerLimitLine(metric, locale),
      source: explorerSourceLine(metric, locale),
    });
  }

  async function handleExport(btn) {
    const series = getSeries();
    if (!series || btn.disabled) return;
    const format = btn.getAttribute("data-format");
    const filename = explorerExportFilename(
      series.metric.id,
      state.view,
      { years: series.years, year: state.year },
      format
    );
    const origLabel = btn.textContent;
    btn.textContent = isEn ? "Saving…" : "Ukládám…";
    btn.disabled = true;
    try {
      if (format === "csv") {
        downloadBlob(new Blob([exportCsv(series)], { type: "text/csv;charset=utf-8" }), filename);
      } else {
        const composed = exportChartSvg(series);
        if (!composed) throw new Error("nothing to export");
        const text = serializeSvg(composed.svg);
        const blob =
          format === "png"
            ? await svgToPngBlob(text, composed.width, composed.height)
            : new Blob([text], { type: "image/svg+xml;charset=utf-8" });
        downloadBlob(blob, filename);
      }
      btn.textContent = isEn ? "Saved" : "Staženo";
      setTimeout(() => {
        btn.textContent = origLabel;
      }, 1600);
      announceStatus(isEn ? `Downloaded ${filename}.` : `Staženo: ${filename}.`);
    } catch (err) {
      console.error(err);
      btn.textContent = origLabel;
      announceStatus(
        isEn
          ? "The download did not work. Please try again."
          : "Stažení se nepovedlo. Zkuste to prosím znovu."
      );
    } finally {
      btn.disabled = false;
    }
  }
  for (const btn of exportBtns) btn.addEventListener("click", () => handleExport(btn));

  // Mount printable A4 region profile button beside PNG/SVG/CSV (no HTML edits needed on index.html).
  const actionsRow = root.querySelector(".rex-actions");
  let printProfileBtn = null;
  if (actionsRow) {
    printProfileBtn = document.createElement("button");
    printProfileBtn.type = "button";
    printProfileBtn.className = "rex-export-btn rex-print-btn";
    printProfileBtn.textContent = isEn
      ? "Print region profile (A4)"
      : "Vytisknout profil kraje (A4)";
    printProfileBtn.addEventListener("click", async () => {
      if (!state.raw || printProfileBtn.disabled) return;
      const targetCode =
        state.activeProfileRegion || state.selected[0] || DEFAULT_SELECTED_REGIONS[0];
      const orig = printProfileBtn.textContent;
      printProfileBtn.disabled = true;
      printProfileBtn.textContent = isEn ? "Preparing…" : "Připravuji…";
      try {
        await openRegionPrintProfile({
          regionCode: targetCode,
          rootPrefix,
          locale,
          ndrRegionRows: state.raw.regionRows,
          ndrTrendRows: state.raw.trendRows,
          announceStatus,
        });
      } catch (err) {
        console.error(err);
        announceStatus(
          isEn
            ? "Could not prepare the printable region profile."
            : "Tiskový profil kraje se nepodařilo připravit."
        );
      } finally {
        printProfileBtn.textContent = orig;
        printProfileBtn.disabled = false;
      }
    });
    actionsRow.appendChild(printProfileBtn);
  }

  function renderAll() {
    const series = getSeries();
    if (!series) return;
    limitNote.remove();
    if (!series.years.includes(state.year)) state.year = series.latestYear;
    if (!series.years.includes(state.focusYear)) state.focusYear = series.latestYear;

    if (yearSlider && yearWrap) {
      yearWrap.hidden = state.view === "line";
      yearSlider.min = String(series.years[0] ?? 2010);
      yearSlider.max = String(series.latestYear);
      yearSlider.value = String(state.year);
      if (yearValEl) yearValEl.textContent = String(state.year);
    }
    if (metricNoteEl) {
      metricNoteEl.textContent = isEn ? series.metric.unitLabelEn : series.metric.unitLabelCs;
    }
    viewTabs.forEach((tab) => {
      const sel = tab.getAttribute("data-view") === state.view;
      tab.setAttribute("aria-selected", sel ? "true" : "false");
      tab.setAttribute("tabindex", sel ? "0" : "-1");
      if (sel && tab.id) stageEl.setAttribute("aria-labelledby", tab.id);
    });
    // The table is already the data, so it offers only CSV.
    for (const btn of exportBtns) {
      btn.hidden = state.view === "table" && btn.getAttribute("data-format") !== "csv";
    }
    if (printProfileBtn) {
      const targetCode =
        state.activeProfileRegion || state.selected[0] || DEFAULT_SELECTED_REGIONS[0];
      const regInfo = series.regions.find((r) => r.code === targetCode);
      const regName = regInfo ? regInfo.name : targetCode;
      printProfileBtn.setAttribute("data-print-region", targetCode);
      printProfileBtn.setAttribute(
        "aria-label",
        isEn ? "Print region profile (A4): " + regName : "Vytisknout profil kraje (A4): " + regName
      );
      printProfileBtn.title = regName;
    }

    if (state.view === "line") renderLineView(viewContext, series);
    else if (state.view === "map") renderMapView(viewContext, series);
    else renderTableView(viewContext, series);

    renderReadout(series);
    renderPicker(series);
  }

  // Wire controls.
  metricSelect.addEventListener("change", () => {
    state.metricId = metricSelect.value;
    state.hoverRegion = null;
    renderAll();
    syncUrl();
  });

  viewTabs.forEach((tab, idx) => {
    tab.addEventListener("click", () => {
      state.view = tab.getAttribute("data-view") || "line";
      state.hoverRegion = null;
      renderAll();
      syncUrl();
    });
    tab.addEventListener("keydown", (e) => {
      let next = null;
      if (e.key === "ArrowRight") next = (idx + 1) % viewTabs.length;
      else if (e.key === "ArrowLeft") next = (idx - 1 + viewTabs.length) % viewTabs.length;
      if (next === null) return;
      e.preventDefault();
      state.view = viewTabs[next].getAttribute("data-view") || "line";
      state.hoverRegion = null;
      viewTabs[next].focus();
      renderAll();
      syncUrl();
    });
  });

  if (yearSlider) {
    yearSlider.addEventListener("input", () => {
      state.year = Number(yearSlider.value);
      state.hoverRegion = null;
      renderAll();
    });
    // Written once the thumb is released, not on every step of a drag.
    yearSlider.addEventListener("change", syncUrl);
  }
  if (searchInput) {
    searchInput.addEventListener("input", () => {
      state.search = searchInput.value;
      const series = getSeries();
      if (series) renderPicker(series);
    });
  }
  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      state.selected = [...DEFAULT_SELECTED_REGIONS];
      state.activeProfileRegion = DEFAULT_SELECTED_REGIONS[0];
      state.search = "";
      if (searchInput) searchInput.value = "";
      renderAll();
      syncUrl();
    });
  }

  // Load local processed JSONs and GeoJSON (zero external network calls).
  Promise.all([
    fetch(`${rootPrefix}/data/processed/t1d-ndr-by-region.json`).then((r) => r.json()),
    fetch(`${rootPrefix}/data/processed/t1d-ndr-trends.json`).then((r) => r.json()),
    fetch(`${rootPrefix}/data/processed/t1d-regional-rates-esp2013.json`).then((r) => r.json()),
    fetch(`${rootPrefix}/visualizations/geo/cz-regions-nuts3.geo.json`).then((r) => r.json()),
  ])
    .then(([regJson, trJson, rateJson, geoJson]) => {
      state.raw = {
        regionRows: Array.isArray(regJson?.rows) ? regJson.rows : [],
        trendRows: Array.isArray(trJson?.rows) ? trJson.rows : [],
        rateRows: Array.isArray(rateJson?.rows) ? rateJson.rows : [],
      };
      state.mapPaths = buildCzMapPaths(
        Array.isArray(geoJson?.features) ? geoJson.features : [],
        640,
        344,
        22
      );
      renderAll();
      // A shared link without its own anchor still lands on the explorer.
      if (restoredFromUrl && !window.location.hash) {
        root.scrollIntoView({ block: "start", behavior: "instant" });
      }
    })
    .catch((err) => {
      console.error(err);
      const errP = document.createElement("p");
      errP.className = "editorial-note";
      errP.textContent = isEn
        ? "Could not load regional data tables."
        : "Krajské datové tabulky se nepodařilo načíst.";
      stageEl.replaceChildren(errP);
    });

  // Re-render on theme toggle or container resize / tablet rotation.
  onThemeChange(() => {
    if (state.raw) renderAll();
  });
  if (typeof ResizeObserver === "function") {
    let lastStageW = Math.round(stageEl.clientWidth || 0);
    let rexResizeTimer = null;
    const ro = new ResizeObserver(() => {
      const nextW = Math.round(stageEl.clientWidth || 0);
      if (nextW <= 0 || Math.abs(nextW - lastStageW) < 12) return;
      lastStageW = nextW;
      if (rexResizeTimer) clearTimeout(rexResizeTimer);
      rexResizeTimer = setTimeout(() => {
        if (state.raw && state.view === "line") {
          const series = getSeries();
          if (series) renderLineView(viewContext, series);
        }
      }, 140);
    });
    ro.observe(stageEl);
  }
}
