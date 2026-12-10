// Shared formatting, commuting block, and side-by-side comparison strip for 77 Czech districts.
// Hidden (suppressed) cells stay visible as hidden, never as zero, and districts are never ranked.
import { districtHiddenLabel } from "./explorer-logic.mjs";
import { buildIndicatorTrack } from "./mobile-districts.mjs";

const SVG_NS = "http://www.w3.org/2000/svg";

export function makeCloseSvg() {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 20 20");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.6");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", "sheet-close-icon");
  for (const d of ["M5 5l10 10", "M15 5L5 15"]) {
    const p = document.createElementNS(SVG_NS, "path");
    p.setAttribute("d", d);
    svg.appendChild(p);
  }
  return svg;
}

export function fmtNum(v, isEn, maxFrac = 1) {
  if (v === null || v === undefined || !Number.isFinite(Number(v))) return null;
  return Number(v).toLocaleString(isEn ? "en-US" : "cs-CZ", {
    maximumFractionDigits: maxFrac,
  });
}

export function fmtPctVal(v, isEn, sdcLabel) {
  const n = fmtNum(v, isEn, 1);
  if (n === null) return sdcLabel;
  return isEn ? `${n}%` : `${n} %`;
}

export function fmtCi(lo, hi, isEn, suffix = "%") {
  const loStr = fmtNum(lo, isEn, 1);
  const hiStr = fmtNum(hi, isEn, 1);
  if (loStr === null || hiStr === null) return "";
  if (!suffix) return `95% CI: ${loStr}–${hiStr}`;
  return isEn ? `95% CI: ${loStr}–${hiStr}${suffix}` : `95% CI: ${loStr}–${hiStr} ${suffix}`;
}

export function buildCommutingBlock({
  title,
  entry,
  nationalAvg,
  isEn,
  sdcLabel,
  translateRegionName,
  locale,
}) {
  const block = document.createElement("div");
  block.className = "commuting-block";
  const oodPct = entry ? entry.out_of_district_prescribing_pct : null;
  const isSuppressed = oodPct === null || oodPct === undefined;

  block.appendChild(
    buildIndicatorTrack({
      label: title,
      valueText: fmtPctVal(oodPct, isEn, sdcLabel),
      pct: oodPct,
      ciLow: null,
      ciHigh: null,
      czAvg: nationalAvg,
      isSuppressed,
      ciText:
        nationalAvg !== null
          ? isEn
            ? `CZ avg: ${fmtNum(nationalAvg, true, 1)}%`
            : `Průměr ČR: ${fmtNum(nationalAvg, false, 1)} %`
          : "",
    })
  );

  const meta = document.createElement("dl");
  meta.className = "commuting-meta";
  const addPair = (label, val, isSdc = false) => {
    const row = document.createElement("div");
    row.className = "commuting-meta-row";
    const dt = document.createElement("dt");
    dt.textContent = label;
    const dd = document.createElement("dd");
    if (isSdc) dd.className = "is-sdc";
    dd.textContent = val;
    row.append(dt, dd);
    meta.appendChild(row);
  };

  const oorPct = entry ? entry.out_of_region_prescribing_pct : null;
  addPair(
    isEn ? "Outside region" : "Mimo kraj",
    fmtPctVal(oorPct, isEn, sdcLabel),
    oorPct === null || oorPct === undefined
  );

  let destText = sdcLabel;
  let destSdc = true;
  if (entry && entry.top_dest_district_name) {
    const destName = translateRegionName(entry.top_dest_district_name, locale);
    const shareStr = fmtNum(entry.top_dest_share_pct, isEn, 1);
    destText =
      shareStr !== null
        ? isEn
          ? `${destName} (${shareStr}%)`
          : `${destName} (${shareStr} %)`
        : destName;
    destSdc = false;
  } else if (entry && entry.out_of_district_prescribed_packages === 0) {
    destText = isEn ? "None (0% outside district)" : "Žádný (0 % mimo okres)";
    destSdc = false;
  }
  addPair(isEn ? "Top destination" : "Nejčastější cíl", destText, destSdc);

  block.appendChild(meta);
  return block;
}

export function buildComparisonStrip({
  pinnedRows,
  benchmark,
  commutingBenchmarks,
  isEn,
  locale,
  formatExactDistrictPct,
  onTogglePin,
  onClearPins,
  onSelectDistrict,
}) {
  const wrap = document.createElement("div");
  wrap.className = "district-compare-strip";
  wrap.setAttribute(
    "aria-label",
    isEn ? "Pinned districts comparison" : "Porovnání vybraných okresů"
  );

  const head = document.createElement("div");
  head.className = "district-compare-head";
  const title = document.createElement("strong");
  title.textContent = isEn
    ? `Side-by-side comparison (${pinnedRows.length}/3)`
    : `Srovnání vybraných okresů (${pinnedRows.length}/3)`;
  const clearBtn = document.createElement("button");
  clearBtn.type = "button";
  clearBtn.className = "reset-filter-btn";
  clearBtn.textContent = isEn ? "Clear" : "Vymazat";
  clearBtn.addEventListener("click", () => {
    if (typeof onClearPins === "function") onClearPins();
  });
  head.append(title, clearBtn);

  const tableWrap = document.createElement("div");
  tableWrap.className = "district-compare-scroll";
  const tbl = document.createElement("table");
  tbl.className = "district-compare-table";

  const thead = document.createElement("thead");
  const hr = document.createElement("tr");
  const thMetric = document.createElement("th");
  thMetric.scope = "col";
  thMetric.textContent = isEn ? "Indicator" : "Ukazatel";
  hr.appendChild(thMetric);

  for (const r of pinnedRows) {
    const th = document.createElement("th");
    th.scope = "col";
    th.className = "num";
    const headCell = document.createElement("span");
    headCell.className = "compare-col-head";
    const nameBtn = document.createElement("button");
    nameBtn.type = "button";
    nameBtn.className = "compare-col-name";
    nameBtn.textContent = r.district_name || r.district_code;
    nameBtn.addEventListener("click", () => {
      if (typeof onSelectDistrict === "function") onSelectDistrict(r.district_code);
    });
    const rmBtn = document.createElement("button");
    rmBtn.type = "button";
    rmBtn.className = "compare-col-rm";
    rmBtn.setAttribute(
      "aria-label",
      isEn ? `Remove ${r.district_name} from comparison` : `Odebrat ${r.district_name} z porovnání`
    );
    rmBtn.textContent = "×";
    rmBtn.addEventListener("click", () => {
      if (typeof onTogglePin === "function") onTogglePin(r.district_code);
    });
    headCell.append(nameBtn, rmBtn);
    th.appendChild(headCell);
    hr.appendChild(th);
  }

  const thCz = document.createElement("th");
  thCz.scope = "col";
  thCz.className = "num";
  thCz.textContent = isEn ? "CZ avg" : "Průměr ČR";
  hr.appendChild(thCz);
  thead.appendChild(hr);

  const sdcShort = districtHiddenLabel(isEn ? "en" : "cs");
  const tbody = document.createElement("tbody");
  const rowsSpec = [
    {
      label: isEn ? "Patients (n)" : "Pacienti (n)",
      vals: pinnedRows.map((r) => (r.patients != null ? fmtNum(r.patients, isEn, 0) : sdcShort)),
      cz: "-",
    },
    {
      label: isEn ? "CGM/FGM sensors" : "Senzory CGM/FGM",
      vals: pinnedRows.map((r) =>
        formatExactDistrictPct(r.with_any_sensor, r.patients, r.pct_any_sensor, locale)
      ),
      cz: fmtPctVal(benchmark?.sensor ?? null, isEn, "-"),
    },
    {
      label: isEn ? "Insulin pumps" : "Inzulinové pumpy",
      vals: pinnedRows.map((r) =>
        formatExactDistrictPct(r.with_pump, r.patients, r.pct_pump, locale)
      ),
      cz: fmtPctVal(benchmark?.pump ?? null, isEn, "-"),
    },
    {
      label: isEn ? "Diabetology clinics" : "Ambulance",
      vals: pinnedRows.map((r) => (r.clinics_total != null ? String(r.clinics_total) : "-")),
      cz: "-",
    },
    {
      label: isEn ? "CGM prescribed outside" : "CGM mimo okres",
      vals: pinnedRows.map((r) =>
        fmtPctVal(r.commuting?.cgm?.out_of_district_prescribing_pct ?? null, isEn, sdcShort)
      ),
      cz: fmtPctVal(commutingBenchmarks?.cgm ?? null, isEn, "-"),
    },
  ];

  for (const spec of rowsSpec) {
    const tr = document.createElement("tr");
    const th = document.createElement("th");
    th.scope = "row";
    th.textContent = spec.label;
    tr.appendChild(th);
    for (const v of spec.vals) {
      const td = document.createElement("td");
      td.className = "num";
      td.textContent = v;
      tr.appendChild(td);
    }
    const tdCz = document.createElement("td");
    tdCz.className = "num compare-cz-cell";
    tdCz.textContent = spec.cz;
    tr.appendChild(tdCz);
    tbody.appendChild(tr);
  }

  tbl.append(thead, tbody);
  tableWrap.appendChild(tbl);
  wrap.append(head, tableWrap);
  return wrap;
}

let districtSheetDialog = null;

export function openDistrictSheet({ title, content, isEn, triggerEl, onClose }) {
  if (!districtSheetDialog) {
    const dlg = document.createElement("dialog");
    dlg.id = "district-inspector-sheet";
    dlg.className = "mobile-sheet district-sheet";
    dlg.setAttribute("aria-labelledby", "district-sheet-title");
    dlg.addEventListener("click", (e) => {
      if (e.target === dlg) dlg.close();
    });
    document.body.appendChild(dlg);
    districtSheetDialog = dlg;
  }

  const dialog = districtSheetDialog;
  dialog.replaceChildren();
  const surface = document.createElement("div");
  surface.className = "sheet-surface";
  const handle = document.createElement("div");
  handle.className = "sheet-handle";
  handle.setAttribute("aria-hidden", "true");
  const header = document.createElement("div");
  header.className = "sheet-header";
  const h2 = document.createElement("h2");
  h2.id = "district-sheet-title";
  h2.className = "sheet-title";
  h2.textContent = title || (isEn ? "District detail" : "Detail okresu");
  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "sheet-close";
  closeBtn.setAttribute("aria-label", isEn ? "Close district detail" : "Zavřít detail okresu");
  closeBtn.appendChild(makeCloseSvg());
  closeBtn.addEventListener("click", () => dialog.close());
  header.append(h2, closeBtn);

  const body = document.createElement("div");
  body.className = "sheet-body district-sheet-body";
  body.appendChild(content);
  surface.append(handle, header, body);
  dialog.appendChild(surface);

  const cleanup = () => {
    dialog.removeEventListener("close", cleanup);
    if (typeof onClose === "function") onClose();
    if (triggerEl && typeof triggerEl.focus === "function") triggerEl.focus();
  };
  dialog.addEventListener("close", cleanup);
  if (!dialog.open) dialog.showModal();
  return dialog;
}

export function isDistrictSheetOpen() {
  return Boolean(districtSheetDialog && districtSheetDialog.open);
}

export function updateDistrictSheetBody(title, content) {
  if (!districtSheetDialog || !districtSheetDialog.open) return;
  const h2 = districtSheetDialog.querySelector("#district-sheet-title");
  if (h2 && title) h2.textContent = title;
  const body = districtSheetDialog.querySelector(".district-sheet-body");
  if (body) body.replaceChildren(content);
}
