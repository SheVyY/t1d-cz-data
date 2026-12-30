// Interactive OWID-style Czech Region Explorer (Line | Map | Table) + 4-step intro story strip
// and inline glossary popovers for data.sjednickou.cz (#283). Strict CSP-safe (zero unsafe-eval).
import { DOMAIN, GRID, SURFACE } from "./chart-palette.mjs";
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
  explorerSourceLine,
  filterRegionsByQuery,
  formatBenchmarkDiff,
  formatMetricValue,
  parseExplorerUrlState,
  REGION_ABBR_CS,
  REGION_ABBR_EN,
  MAX_SELECTED_REGIONS,
  regionSeriesColor,
  resolveDirectLabelY,
  resolveMapFill,
  shortRegionName,
  writeExplorerUrlState,
} from "./region-explorer-logic.mjs";

const SVG_NS = "http://www.w3.org/2000/svg";
const MAX_SELECTED = MAX_SELECTED_REGIONS;

const GLOSSARY_COPY = {
  cs: {
    strict: {
      term: "Přísná kohorta (čistě na inzulinu)",
      body: "Pacienti v registru ÚZIS NDR s vykázanou léčbou inzulinem (ATC A10A) bez neinzulinových antidiabetik (A10B včetně GLP-1 RA A10BJ) a bez fixních kombinací A10AE5*. U mládeže 0–19 let jde o spolehlivý zástupný odhad DM1; u všech věků dává přísná kohorta bez jiného léku na cukrovku od roku 2010 celkem 34 294 osob.",
    },
    esp2013: {
      term: "ESP 2013 (věková standardizace)",
      body: "Přímá standardizace na Evropskou standardní populaci 2013. Odstraňuje vliv různého věkového složení krajů (např. mladší Praha vs. starší Morava), aby šlo srovnávat míry na 100 000 obyvatel férově. Ve srovnávači jde o skupinu podle léčby (všichni čistě na inzulinu), většinou dospělé s 2. typem; ne výskyt 1. typu.",
    },
    sdc: {
      term: "SDC < 5 (ochrana soukromí)",
      body: "Statistická ochrana důvěrnosti: jakákoli buňka s 1 až 4 osobami (a doplňkové buňky, ze kterých by šla dopočítat) je skryta jako null. Grafy a tabulky tyto buňky nikdy nenahrazují nulou ani nedopočítávají.",
    },
  },
  en: {
    strict: {
      term: "Strict insulin-only cohort",
      body: "Patients in the ÚZIS NDR register receiving insulin (ATC A10A) without non-insulin antidiabetics (A10B, including GLP-1 RAs A10BJ) and without fixed combinations (A10AE5*). In youth aged 0–19 this closely tracks T1D; across all ages, the strict cohort with no other diabetes medicine since 2010 yields 34,294 people.",
    },
    esp2013: {
      term: "ESP 2013 (age standardization)",
      body: "Direct standardization to the European Standard Population 2013. Removes regional age-structure differences (such as younger Prague vs. older regions) so rates per 100,000 inhabitants compare fairly. In this explorer it covers a therapy-based group (all insulin-only), mostly adults with type 2 diabetes; not type 1 incidence.",
    },
    sdc: {
      term: "SDC < 5 (disclosure control)",
      body: "Statistical disclosure control: any cell with 1 to 4 people (plus complementary cells) is published as null. Charts and tables never substitute zero or impute suppressed cells.",
    },
  },
};

function svgEl(tag, attrs = {}, text = null) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== null && v !== undefined) el.setAttribute(k, String(v));
  }
  if (text !== null) el.textContent = text;
  return el;
}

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

  // Wire inline dashed-underline glossary popovers (přísná kohorta, ESP 2013, SDC < 5).
  let openGlossaryKey = null;
  function renderGlossary(key) {
    openGlossaryKey = key;
    glossaryBtns.forEach((b) => {
      b.setAttribute(
        "aria-expanded",
        b.getAttribute("data-glossary-key") === key ? "true" : "false"
      );
    });
    if (!glossaryPanel) return;
    if (!key || !GLOSSARY_COPY[locale]?.[key]) {
      glossaryPanel.hidden = true;
      glossaryPanel.replaceChildren();
      return;
    }
    const item = GLOSSARY_COPY[locale][key];
    glossaryPanel.hidden = false;
    glossaryPanel.replaceChildren();
    const head = document.createElement("div");
    head.className = "rex-glossary-head";
    const strong = document.createElement("strong");
    strong.textContent = item.term;
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "rex-glossary-close";
    closeBtn.textContent = isEn ? "Close" : "Zavřít";
    closeBtn.addEventListener("click", () => renderGlossary(null));
    head.append(strong, closeBtn);
    const p = document.createElement("p");
    p.textContent = item.body;
    glossaryPanel.append(head, p);
  }
  glossaryBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const k = btn.getAttribute("data-glossary-key");
      renderGlossary(openGlossaryKey === k ? null : k);
    });
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && openGlossaryKey) renderGlossary(null);
  });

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

  // forExport draws a light, static copy at a fixed width with full names, for PNG/SVG files.
  function renderLineView(series, { forExport = false } = {}) {
    const dark = forExport ? false : isDarkTheme();
    const measuredW = forExport ? 760 : Math.round(stageEl.clientWidth || 0);
    const isCompact = measuredW > 0 && measuredW < 600;
    // Drawn at the stage width so an 11 px label stays 11 px; a wider viewBox would be scaled down.
    const W = forExport ? 760 : measuredW > 0 ? Math.max(240, Math.min(720, measuredW)) : 680;
    const H = isCompact ? Math.max(236, Math.min(280, Math.round(W * 0.72))) : 340;
    const padL = isCompact ? 42 : 52;
    const padR = forExport ? 210 : isCompact ? 14 : 148;
    const padT = 18;
    const padB = 32;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const years = series.years;
    const [yMin, yMax] = series.metric.domain;

    const mode = dark ? "dark" : "light";
    const palette = {
      axisLine: DOMAIN[mode],
      gridLine: GRID[mode],
      axisText: dark ? "#a4b5be" : "#4b5563",
      crosshair: dark ? "#537388" : "#cbd5e1",
      bench: dark ? "#c0ced5" : "#334155",
      label: dark ? "#dce6eb" : "#1f2937",
      dotStroke: SURFACE[mode],
    };

    const xForYear = (yr) => {
      const i = years.indexOf(yr);
      if (years.length <= 1) return padL + plotW / 2;
      return padL + (i / (years.length - 1)) * plotW;
    };
    const yForVal = (val) => padT + plotH - ((val - yMin) / Math.max(1e-9, yMax - yMin)) * plotH;

    const svg = svgEl("svg", {
      class: forExport ? null : "explorer-svg explorer-line-svg",
      viewBox: `0 0 ${W} ${H}`,
      role: "img",
      "aria-label": isEn ? series.metric.labelEn : series.metric.labelCs,
    });

    // Subtle dotted horizontal gridlines (OWID / Economist style, zero vertical Y-axis line).
    const tickCount = 4;
    for (let i = 0; i <= tickCount; i++) {
      const v = yMin + ((yMax - yMin) * i) / tickCount;
      const y = Math.round(yForVal(v) * 10) / 10;
      svg.appendChild(
        svgEl("line", {
          x1: padL,
          x2: W - padR,
          y1: y,
          y2: y,
          stroke: i === 0 ? palette.axisLine : palette.gridLine,
          "stroke-width": 1,
          "stroke-dasharray": i === 0 ? null : "2 3",
        })
      );
      const tickLabel =
        series.metric.unit === "pct"
          ? isEn
            ? `${Math.round(v)}%`
            : `${Math.round(v)} %`
          : String(Math.round(v));
      svg.appendChild(
        svgEl(
          "text",
          {
            x: padL - 7,
            y: y + 4,
            "text-anchor": "end",
            fill: palette.axisText,
            "font-size": 11,
          },
          tickLabel
        )
      );
    }

    // X-axis year labels (adapt density cleanly on narrow phone viewports).
    const xStep = isCompact ? (W < 360 ? 4 : 3) : years.length > 10 ? 2 : 1;
    years.forEach((yr, idx) => {
      const isLast = idx === years.length - 1;
      if (!isLast && (idx % xStep !== 0 || years.length - 1 - idx < xStep * 0.6)) {
        return;
      }
      const x = Math.round(xForYear(yr) * 10) / 10;
      const anchor = idx === 0 && isCompact ? "start" : isLast && isCompact ? "end" : "middle";
      svg.appendChild(
        svgEl(
          "text",
          {
            x,
            y: H - 10,
            "text-anchor": anchor,
            fill: palette.axisText,
            "font-size": 11,
          },
          String(yr)
        )
      );
    });

    // Focus-year subtle vertical hairline (updated in-place during scrubbing/hover).
    const focusX = Math.round(xForYear(state.focusYear) * 10) / 10;
    const focusLine = svgEl("line", {
      x1: focusX,
      x2: focusX,
      y1: padT,
      y2: padT + plotH,
      stroke: palette.crosshair,
      "stroke-width": 1.2,
      "stroke-dasharray": "3 3",
    });
    if (!forExport) svg.appendChild(focusLine);

    // Helper to split polyline into clean contiguous segments (never bridges null < 5 SDC gaps).
    function drawSeriesPath(getVal, stroke, dash, widthPx) {
      const segs = [];
      let cur = [];
      for (const yr of years) {
        const val = getVal(yr);
        if (val === null || val === undefined) {
          if (cur.length > 0) {
            segs.push(cur);
            cur = [];
          }
        } else {
          cur.push([Math.round(xForYear(yr) * 10) / 10, Math.round(yForVal(val) * 10) / 10]);
        }
      }
      if (cur.length > 0) segs.push(cur);
      for (const seg of segs) {
        if (seg.length === 1) {
          svg.appendChild(svgEl("circle", { cx: seg[0][0], cy: seg[0][1], r: 3, fill: stroke }));
          continue;
        }
        const d = seg.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x},${y}`).join(" ");
        svg.appendChild(
          svgEl("path", {
            d,
            fill: "none",
            stroke,
            "stroke-width": widthPx,
            "stroke-dasharray": dash || null,
            "stroke-linejoin": "round",
            "stroke-linecap": "round",
          })
        );
      }
    }

    // Official CZ national average benchmark (dashed line).
    drawSeriesPath((yr) => series.czByYear.get(yr) ?? null, palette.bench, "5 4", 1.8);

    // Selected regions + track focus-year dots for zero-DOM-rebuild in-place scrubbing.
    const focusDots = [];
    const endLabelInputs = [];
    const czLast = series.czByYear.get(series.latestYear);
    if (!isCompact && czLast !== null && czLast !== undefined) {
      endLabelInputs.push({
        id: "CZ",
        targetY: yForVal(czLast),
        color: palette.bench,
        text: `${benchmarkLabel(series, !forExport)}: ${formatMetricValue(czLast, series.metric.unit, locale)}`,
        isBenchmark: true,
      });
    }

    for (const code of state.selected) {
      const reg = series.byRegion.get(code);
      if (!reg) continue;
      const color = colorForRegion(code, dark);
      drawSeriesPath((yr) => reg.points.get(yr)?.value ?? null, color, null, 2.5);
      if (!forExport) {
        const fPt = reg.points.get(state.focusYear);
        const hasVal = Boolean(fPt && fPt.value !== null);
        const dot = svgEl("circle", {
          cx: focusX,
          cy: hasVal ? Math.round(yForVal(fPt.value) * 10) / 10 : padT,
          r: 4.5,
          fill: color,
          stroke: palette.dotStroke,
          "stroke-width": 1.6,
          visibility: hasVal ? "visible" : "hidden",
        });
        svg.appendChild(dot);
        focusDots.push({ reg, dot });
      }

      if (!isCompact) {
        let lastPt = null;
        for (let i = years.length - 1; i >= 0; i--) {
          const pt = reg.points.get(years[i]);
          if (pt && pt.value !== null) {
            lastPt = pt;
            break;
          }
        }
        if (lastPt) {
          const latestIsHidden = reg.points.get(series.latestYear)?.value === null;
          const shortName = forExport ? shortRegionName(reg.name) : abbrMap[code] || reg.name;
          const valText = latestIsHidden
            ? `${shortName} (${lastPt.year}: ${formatMetricValue(lastPt.value, series.metric.unit, locale)})`
            : `${shortName}: ${formatMetricValue(lastPt.value, series.metric.unit, locale)}`;
          endLabelInputs.push({
            id: code,
            targetY: yForVal(lastPt.value),
            anchorX: xForYear(lastPt.year),
            color,
            text: valText,
            isBenchmark: false,
          });
        }
      }
    }

    // Non-overlapping right-end direct labels on tablet/desktop (>= 600px).
    // On phones (< 600px) values live in .rex-readout above so plot text stays true 11px.
    if (!isCompact && endLabelInputs.length > 0) {
      const resolvedLabels = resolveDirectLabelY(endLabelInputs, {
        minY: padT + 4,
        maxY: padT + plotH - 4,
        minGap: 16,
      });
      const labelStartX = W - padR + 10;
      for (const lbl of resolvedLabels) {
        const startX = lbl.anchorX ?? W - padR;
        if (lbl.shifted || startX < W - padR - 2) {
          svg.appendChild(
            svgEl("path", {
              d: `M${Math.round(startX) + 3},${Math.round(lbl.targetY * 10) / 10} L${labelStartX - 3},${lbl.labelY}`,
              fill: "none",
              stroke: lbl.color,
              "stroke-opacity": 0.45,
              "stroke-width": 1,
            })
          );
        }
        // The dot carries the series colour; the words stay in ink so they read on any surface.
        if (!lbl.isBenchmark) {
          svg.appendChild(
            svgEl("circle", { cx: labelStartX + 2.5, cy: lbl.labelY, r: 3, fill: lbl.color })
          );
        }
        svg.appendChild(
          svgEl(
            "text",
            {
              x: labelStartX + 9,
              y: lbl.labelY + 4,
              fill: lbl.isBenchmark ? palette.bench : palette.label,
              "font-size": lbl.isBenchmark ? 11 : 11.5,
              "font-weight": lbl.isBenchmark ? 600 : 700,
            },
            lbl.text
          )
        );
      }
    }

    if (forExport) return { svg, width: W, height: H };

    const updateFocusInPlace = (nextYr) => {
      if (state.focusYear === nextYr) return;
      state.focusYear = nextYr;
      const nx = Math.round(xForYear(nextYr) * 10) / 10;
      focusLine.setAttribute("x1", String(nx));
      focusLine.setAttribute("x2", String(nx));
      for (const { reg, dot } of focusDots) {
        const pt = reg.points.get(nextYr);
        if (pt && pt.value !== null) {
          dot.setAttribute("cx", String(nx));
          dot.setAttribute("cy", String(Math.round(yForVal(pt.value) * 10) / 10));
          dot.setAttribute("visibility", "visible");
        } else {
          dot.setAttribute("visibility", "hidden");
        }
      }
      renderReadout(series);
    };

    const yearFromClientX = (clientX) => {
      const rect = svg.getBoundingClientRect();
      if (!rect.width || years.length === 0) return state.focusYear;
      const svgX = ((clientX - rect.left) / rect.width) * W;
      const ratio = Math.max(0, Math.min(1, (svgX - padL) / Math.max(1, plotW)));
      const idx = Math.round(ratio * (years.length - 1));
      return years[Math.max(0, Math.min(years.length - 1, idx))];
    };

    // Single transparent interaction overlay: in-place hover on fine pointers + gesture-locked
    // horizontal touch scrubbing (leaves vertical scroll and 20px Safari edge-swipe intact).
    const hitLayer = svgEl("rect", {
      x: padL,
      y: padT,
      width: plotW,
      height: plotH,
      fill: "transparent",
      class: "rex-scrub-hit",
    });

    let dragState = null;
    hitLayer.addEventListener("pointerdown", (e) => {
      // Preserve iOS Safari edge back-swipe within 20px of screen borders.
      if (e.pointerType === "touch" && (e.clientX < 20 || e.clientX > window.innerWidth - 20)) {
        return;
      }
      dragState = {
        id: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        locked: e.pointerType !== "touch",
      };
      updateFocusInPlace(yearFromClientX(e.clientX));
    });
    hitLayer.addEventListener("pointermove", (e) => {
      if (e.pointerType === "mouse" && !dragState) {
        updateFocusInPlace(yearFromClientX(e.clientX));
        return;
      }
      if (!dragState || e.pointerId !== dragState.id) return;
      const dx = Math.abs(e.clientX - dragState.startX);
      const dy = Math.abs(e.clientY - dragState.startY);
      if (!dragState.locked) {
        if (dy > dx + 8) {
          dragState = null;
          return;
        }
        if (dx > dy + 8) {
          dragState.locked = true;
          try {
            hitLayer.setPointerCapture(e.pointerId);
          } catch {
            // Ignore capture errors on synthetic pointers.
          }
        } else {
          return;
        }
      }
      updateFocusInPlace(yearFromClientX(e.clientX));
    });
    const endDrag = (e) => {
      if (dragState && e.pointerId === dragState.id) {
        dragState = null;
      }
    };
    hitLayer.addEventListener("pointerup", endDrag);
    hitLayer.addEventListener("pointercancel", endDrag);
    svg.appendChild(hitLayer);

    stageEl.replaceChildren(svg);
    return null;
  }

  // forExport returns a light, static copy without selection outlines or handlers.
  function renderMapView(series, { forExport = false } = {}) {
    if (!state.mapPaths) return null;
    const dark = forExport ? false : isDarkTheme();
    const W = 640;
    const H = 374;
    const yr = state.year;
    const czVal = series.czByYear.get(yr) ?? null;

    const svg = svgEl("svg", {
      class: forExport ? null : "explorer-svg explorer-map-svg",
      viewBox: `0 0 ${W} ${H}`,
      role: "group",
      "aria-label": `${isEn ? series.metric.labelEn : series.metric.labelCs} (${yr})`,
    });

    const pragueInfo = state.mapPaths.find((p) => p.code === "CZ010");

    for (const item of state.mapPaths) {
      const reg = series.byRegion.get(item.code);
      const pt = reg?.points.get(yr);
      const val = pt ? pt.value : null;
      const { fill, ink, suppressed } = resolveMapFill(val, czVal, series.metric, dark);
      const isSelected = !forExport && state.selected.includes(item.code);

      const g = forExport
        ? svgEl("g")
        : svgEl("g", {
            class: "rex-map-region",
            tabindex: "0",
            role: "button",
            "aria-pressed": isSelected ? "true" : "false",
            "aria-label": `${isEn ? item.nameEn : item.nameCs}: ${formatMetricValue(val, series.metric.unit, locale)}`,
          });
      g.appendChild(
        svgEl("path", {
          d: item.d,
          fill,
          stroke: isSelected ? (dark ? "#e9f0f2" : "#111827") : dark ? "#0b141a" : "#ffffff",
          "stroke-width": isSelected ? 2.2 : 1.3,
        })
      );

      if (item.code !== "CZ010") {
        const shortVal = suppressed
          ? "< 5"
          : series.metric.unit === "pct"
            ? isEn
              ? `${Math.round(val)}%`
              : `${Math.round(val)} %`
            : String(Math.round(val));
        g.appendChild(
          svgEl(
            "text",
            {
              x: item.labelX,
              y: item.labelY + 3,
              "text-anchor": "middle",
              fill: ink,
              "font-size": 10,
              "font-weight": 700,
              "pointer-events": "none",
            },
            `${abbrMap[item.code] || item.code} ${shortVal}`
          )
        );
      }

      if (!forExport) {
        const setHover = () => {
          state.hoverRegion = item.code;
          renderReadout(series);
        };
        g.addEventListener("mouseenter", setHover);
        g.addEventListener("focus", setHover);
        g.addEventListener("click", () => toggleRegion(item.code));
        g.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            toggleRegion(item.code);
          }
        });
      }
      svg.appendChild(g);
    }

    // Interactive Prague callout leader line outside NW border (mirrors Chart 14) so Prague is
    // easy to select even though its map polygon is small.
    if (pragueInfo) {
      const pt = series.byRegion.get("CZ010")?.points.get(yr);
      const val = pt ? pt.value : null;
      const isSelected = !forExport && state.selected.includes("CZ010");
      const prgVal =
        val === null
          ? "< 5"
          : series.metric.unit === "pct"
            ? isEn
              ? `${Math.round(val)}%`
              : `${Math.round(val)} %`
            : String(Math.round(val));
      svg.appendChild(
        svgEl("line", {
          x1: pragueInfo.labelX,
          y1: pragueInfo.labelY,
          x2: pragueInfo.calloutX,
          y2: pragueInfo.calloutY,
          stroke: dark ? "#98acb6" : "#475569",
          "stroke-width": 1,
          "pointer-events": "none",
        })
      );
      const calloutG = forExport
        ? svgEl("g")
        : svgEl("g", {
            class: "rex-map-region rex-map-callout",
            tabindex: "0",
            role: "button",
            "aria-pressed": isSelected ? "true" : "false",
            "aria-label": `${isEn ? pragueInfo.nameEn : pragueInfo.nameCs}: ${formatMetricValue(val, series.metric.unit, locale)}`,
            style: "cursor:pointer",
          });
      calloutG.appendChild(
        svgEl("rect", {
          x: pragueInfo.calloutX - 42,
          y: pragueInfo.calloutY - 19,
          width: 84,
          height: 18,
          rx: 4,
          fill: isSelected ? (dark ? "#1e3240" : "#f1f5f9") : "transparent",
          stroke: isSelected ? (dark ? "#e9f0f2" : "#111827") : "none",
          "stroke-width": isSelected ? 1.2 : 0,
        })
      );
      calloutG.appendChild(
        svgEl(
          "text",
          {
            x: pragueInfo.calloutX,
            y: pragueInfo.calloutY - 6,
            "text-anchor": "middle",
            fill: dark ? "#e9f0f2" : "#0f172a",
            "font-size": 10.5,
            "font-weight": 700,
          },
          `${isEn ? "Prague" : "Praha"} ${prgVal}`
        )
      );
      if (!forExport) {
        const setPragueHover = () => {
          state.hoverRegion = "CZ010";
          renderReadout(series);
        };
        calloutG.addEventListener("mouseenter", setPragueHover);
        calloutG.addEventListener("focus", setPragueHover);
        calloutG.addEventListener("click", () => toggleRegion("CZ010"));
        calloutG.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            toggleRegion("CZ010");
          }
        });
      }
      svg.appendChild(calloutG);
    }

    // Minimal bottom legend bar cleanly below the southern map border.
    const legendY = H - 10;
    const legendLabel =
      series.metric.scaleMode === "diverging"
        ? isEn
          ? "Blue = below CZ avg · Orange = above CZ avg · Gray = suppressed (< 5 SDC)"
          : "Modrá = pod průměrem ČR · Oranžová = nad průměrem ČR · Šedá = skryto (< 5 SDC)"
        : dark
          ? isEn
            ? "Darker = lower share · Lighter = higher share · Gray = suppressed (< 5 SDC)"
            : "Tmavší = nižší podíl · Světlejší = vyšší podíl · Šedá = skryto (< 5 SDC)"
          : isEn
            ? "Lighter = lower share · Darker = higher share · Gray = suppressed (< 5 SDC)"
            : "Světlejší = nižší podíl · Tmavší = vyšší podíl · Šedá = skryto (< 5 SDC)";
    svg.appendChild(
      svgEl(
        "text",
        {
          x: 16,
          y: legendY,
          fill: dark ? "#98acb6" : "#5d6470",
          "font-size": 10.5,
        },
        legendLabel
      )
    );

    if (forExport) return { svg, width: W, height: H };
    stageEl.replaceChildren(svg);
    return null;
  }

  function renderTableView(series) {
    const yr = state.year;
    const czVal = series.czByYear.get(yr) ?? null;
    const rows = buildRegionTableRows(series, yr, state.tableSort, locale);

    const wrap = document.createElement("div");
    wrap.className = "rex-table-shell";

    const bar = document.createElement("div");
    bar.className = "rex-table-toolbar";
    const info = document.createElement("span");
    info.className = "rex-table-meta";
    info.textContent = `${yr} · ${benchmarkLabel(series)}: ${formatMetricValue(czVal, series.metric.unit, locale)}`;
    bar.append(info);

    const tableWrap = document.createElement("div");
    tableWrap.className = "table-wrap";
    const table = document.createElement("table");
    const thead = document.createElement("thead");
    const headRow = document.createElement("tr");
    const headers = [
      { key: "name", label: isEn ? "Region" : "Kraj", num: false, sortable: true },
      { key: "year", label: isEn ? "Year" : "Rok", num: true, sortable: false },
      { key: "value", label: isEn ? "Value" : "Hodnota", num: true, sortable: true },
      { key: "ci", label: "95% CI", num: true, sortable: false },
      {
        key: "diff",
        label:
          series.benchmarkMode === "weighted_regional_mean"
            ? isEn
              ? "vs. 14-reg. mean"
              : "Oproti průměru krajů"
            : isEn
              ? "vs. CZ avg"
              : "Oproti ČR",
        // Differences of percentages are percentage points; the unit sits once in the header.
        unitNote:
          series.metric.unit === "pct" ? (isEn ? "percentage points" : "procentní body") : null,
        num: true,
        sortable: true,
      },
      { key: "patients", label: isEn ? "Patients (n)" : "Pacienti (n)", num: true, sortable: true },
    ];
    for (const h of headers) {
      const th = document.createElement("th");
      th.setAttribute("scope", "col");
      if (h.num) th.className = "num";
      if (!h.sortable) {
        th.textContent = h.label;
        headRow.appendChild(th);
        continue;
      }
      th.setAttribute(
        "aria-sort",
        state.tableSort.key === h.key
          ? state.tableSort.dir === "asc"
            ? "ascending"
            : "descending"
          : "none"
      );
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "sort-btn";
      btn.textContent = h.unitNote ? `${h.label} (${h.unitNote})` : h.label;
      if (state.tableSort.key === h.key) btn.setAttribute("data-dir", state.tableSort.dir);
      btn.addEventListener("click", () => {
        if (state.tableSort.key === h.key) {
          state.tableSort.dir = state.tableSort.dir === "desc" ? "asc" : "desc";
        } else {
          state.tableSort = { key: h.key, dir: h.key === "name" ? "asc" : "desc" };
        }
        renderTableView(series);
      });
      th.appendChild(btn);
      headRow.appendChild(th);
    }
    thead.appendChild(headRow);

    const tbody = document.createElement("tbody");
    for (const r of rows) {
      const tr = document.createElement("tr");
      const tdName = document.createElement("td");
      tdName.textContent = r.name;
      const tdYear = document.createElement("td");
      tdYear.className = "num";
      tdYear.textContent = String(r.year);
      const tdVal = document.createElement("td");
      tdVal.className = "num";
      tdVal.textContent = formatMetricValue(r.value, series.metric.unit, locale);
      const tdCi = document.createElement("td");
      tdCi.className = "num";
      tdCi.textContent =
        r.ciLow !== null && r.ciHigh !== null
          ? `${formatMetricValue(r.ciLow, series.metric.unit, locale)}–${formatMetricValue(r.ciHigh, series.metric.unit, locale)}`
          : "-";
      const tdDiff = document.createElement("td");
      tdDiff.className = "num";
      tdDiff.textContent = formatBenchmarkDiff(r.value, czVal, series.metric.unit, locale, {
        withUnit: series.metric.unit !== "pct",
      });
      const tdPat = document.createElement("td");
      tdPat.className = "num";
      tdPat.textContent =
        r.patients === null
          ? isEn
            ? "suppressed (privacy)"
            : "skryto (ochrana soukromí)"
          : Number(r.patients).toLocaleString(isEn ? "en-US" : "cs-CZ");
      tr.append(tdName, tdYear, tdVal, tdCi, tdDiff, tdPat);
      tbody.appendChild(tr);
    }
    table.append(thead, tbody);
    tableWrap.appendChild(table);
    wrap.append(bar, tableWrap);
    stageEl.replaceChildren(wrap);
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
        ? renderMapView(series, { forExport: true })
        : renderLineView(series, { forExport: true });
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

    if (state.view === "line") renderLineView(series);
    else if (state.view === "map") renderMapView(series);
    else renderTableView(series);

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
          if (series) renderLineView(series);
        }
      }, 140);
    });
    ro.observe(stageEl);
  }
}
