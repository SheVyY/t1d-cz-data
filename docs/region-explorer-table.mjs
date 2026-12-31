// Sortable table view of the region explorer for one year.
import {
  buildRegionTableRows,
  formatBenchmarkDiff,
  formatMetricValue,
} from "./region-explorer-logic.mjs";

export function renderTableView(ctx, series) {
  const { state, locale, isEn, stageEl, benchmarkLabel } = ctx;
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
      renderTableView(ctx, series);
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
