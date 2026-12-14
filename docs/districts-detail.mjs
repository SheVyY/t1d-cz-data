// Tablet/Desktop Master-Detail split pane and Phone native <dialog> Inspector for 77 Czech LAU-1 districts.
// Joins NDR (NR-18-01), NRPZS clinics (NR-01-06), device commuting (NR-04-46), and CZSO rates (OBY02D).
// Keeps hidden (suppressed) cells visible as hidden, never as zero, and strictly avoids ranking districts.
import {
  buildCommutingBlock,
  buildComparisonStrip,
  fmtCi,
  fmtNum,
  isDistrictSheetOpen,
  openDistrictSheet,
  updateDistrictSheetBody,
} from "./districts-detail-parts.mjs";
import {
  districtHiddenLabel,
  enrichDistrictRows,
  formatClinicsPaediatric,
} from "./explorer-logic.mjs";
import { buildIndicatorTrack, clampPct } from "./mobile-districts.mjs";

export { enrichDistrictRows, isDistrictSheetOpen, openDistrictSheet, updateDistrictSheetBody };

function buildMiniTick(pct, czAvg) {
  const track = document.createElement("span");
  track.className = pct === null || pct === undefined ? "rail-tick is-sdc" : "rail-tick";
  track.setAttribute("aria-hidden", "true");
  const avg = clampPct(czAvg);
  if (avg !== null) {
    const avgMark = document.createElement("span");
    avgMark.className = "rail-tick-avg";
    avgMark.style.left = `${avg}%`;
    track.appendChild(avgMark);
  }
  const p = clampPct(pct);
  if (p !== null) {
    const fill = document.createElement("span");
    fill.className = "rail-tick-fill";
    fill.style.width = `${p}%`;
    track.appendChild(fill);
  }
  return track;
}

export function renderDistrictMasterRail({
  rows,
  selectedCode,
  benchmark,
  isEn,
  locale,
  translateRegionName,
  container,
  onSelect,
}) {
  if (!container) return;
  container.replaceChildren();

  if (!rows.length) {
    const empty = document.createElement("p");
    empty.className = "mobile-empty-row";
    empty.textContent = isEn
      ? "No districts match the search query."
      : "Žádný okres neodpovídá zadanému vyhledávání.";
    container.appendChild(empty);
    return;
  }

  // Master rail stays strictly alphabetical (never ranked).
  const alphaRows = [...rows].sort((a, b) =>
    String(a.district_name || "").localeCompare(String(b.district_name || ""), isEn ? "en" : "cs")
  );

  for (const r of alphaRows) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "district-rail-item";
    btn.setAttribute("data-district-code", r.district_code || "");
    btn.setAttribute("aria-current", r.district_code === selectedCode ? "true" : "false");

    const top = document.createElement("span");
    top.className = "district-rail-top";
    const name = document.createElement("strong");
    name.className = "district-rail-name";
    name.textContent = r.district_name || r.district_code;
    const nSpan = document.createElement("span");
    nSpan.className = "district-rail-n";
    nSpan.textContent =
      r.patients != null
        ? `n = ${Number(r.patients).toLocaleString(isEn ? "en-US" : "cs-CZ")}`
        : "< 5";
    top.append(name, nSpan);

    const region = document.createElement("span");
    region.className = "district-rail-region";
    region.textContent = translateRegionName(r.region_name || r.region_code, locale);

    const ticks = document.createElement("span");
    ticks.className = "district-rail-ticks";
    ticks.append(
      buildMiniTick(r.pct_any_sensor, benchmark?.sensor ?? null),
      buildMiniTick(r.pct_pump, benchmark?.pump ?? null)
    );

    btn.append(top, region, ticks);
    btn.addEventListener("click", () => {
      if (typeof onSelect === "function") onSelect(r.district_code);
    });
    container.appendChild(btn);
  }
}

export function renderDistrictDetailContent({
  row,
  allCohortRows,
  benchmark,
  czRates,
  commutingYear,
  commutingBenchmarks,
  pinnedCodes,
  isEn,
  locale,
  formatExactDistrictPct,
  translateRegionName,
  onCopyLink,
  onTogglePin,
  onClearPins,
  onSelectDistrict,
  onPrintProfile,
  hideHeading = false,
}) {
  const frag = document.createDocumentFragment();
  if (!row) {
    const p = document.createElement("p");
    p.className = "mobile-empty-row";
    p.textContent = isEn
      ? "Select a district to inspect detailed indicators."
      : "Vyberte okres ze seznamu pro podrobný přehled ukazatelů.";
    frag.appendChild(p);
    return frag;
  }

  const sdcLabel = districtHiddenLabel(locale);
  const isYouth = row.cohort === "youth_0_19_insulin_only";
  const regionLabel = translateRegionName(row.region_name || row.region_code, locale);

  const head = document.createElement("div");
  head.className = "district-detail-head";
  const titleWrap = document.createElement("div");
  titleWrap.className = "district-detail-title-wrap";
  if (!hideHeading) {
    const h3 = document.createElement("h3");
    h3.className = "district-detail-name";
    h3.textContent = row.district_name || row.district_code;
    titleWrap.appendChild(h3);
  }
  const sub = document.createElement("p");
  sub.className = "district-detail-sub";
  const popTotal = row.rates?.pop_total != null ? fmtNum(row.rates.pop_total, isEn, 0) : null;
  sub.textContent = [
    regionLabel,
    row.district_code,
    isYouth
      ? isEn
        ? `Youth 0–19 · ${row.year}`
        : `Mládež 0–19 let · ${row.year}`
      : isEn
        ? `All insulin-only · ${row.year}`
        : `Všichni čistě na inzulinu · ${row.year}`,
    popTotal ? (isEn ? `${popTotal} residents` : `${popTotal} obyvatel`) : "",
  ]
    .filter(Boolean)
    .join(" · ");
  titleWrap.appendChild(sub);

  const actions = document.createElement("div");
  actions.className = "district-detail-actions";
  const copyBtn = document.createElement("button");
  copyBtn.type = "button";
  copyBtn.className = "district-action-btn";
  copyBtn.setAttribute("data-copy-district-link", row.district_code || "");
  copyBtn.textContent = isEn ? "Copy link" : "Zkopírovat odkaz";
  copyBtn.setAttribute(
    "aria-label",
    isEn
      ? `Copy link for ${row.district_name || row.district_code}`
      : `Zkopírovat odkaz pro okres ${row.district_name || row.district_code}`
  );
  copyBtn.addEventListener("click", () => {
    if (typeof onCopyLink === "function") onCopyLink(row.district_code, copyBtn);
  });

  const isPinned = pinnedCodes.includes(row.district_code);
  const pinBtn = document.createElement("button");
  pinBtn.type = "button";
  pinBtn.className = isPinned ? "district-action-btn is-active" : "district-action-btn";
  pinBtn.setAttribute("aria-pressed", isPinned ? "true" : "false");
  pinBtn.disabled = !isPinned && pinnedCodes.length >= 3;
  pinBtn.textContent = isPinned
    ? isEn
      ? "In comparison"
      : "V porovnání"
    : isEn
      ? "+ Compare"
      : "+ Porovnat";
  pinBtn.addEventListener("click", () => {
    if (typeof onTogglePin === "function") onTogglePin(row.district_code);
  });
  const printBtn = document.createElement("button");
  printBtn.type = "button";
  printBtn.className = "district-action-btn";
  printBtn.setAttribute("data-print-district-profile", row.district_code || "");
  printBtn.textContent = isEn ? "Print data profile (A4)" : "Vytisknout datový profil (A4)";
  printBtn.addEventListener("click", () => {
    if (typeof onPrintProfile === "function") onPrintProfile(row.district_code, printBtn);
  });
  actions.append(copyBtn, pinBtn, printBtn);
  head.append(titleWrap, actions);
  frag.appendChild(head);

  const kpiGrid = document.createElement("div");
  kpiGrid.className = "district-kpi-grid";

  const kpiSensor = document.createElement("div");
  kpiSensor.className = "district-kpi-cell";
  const sensorMeta =
    row.patients != null
      ? row.with_any_sensor != null
        ? `${fmtNum(row.with_any_sensor, isEn, 0)} / ${fmtNum(row.patients, isEn, 0)}`
        : `n = ${fmtNum(row.patients, isEn, 0)}`
      : sdcLabel;
  kpiSensor.appendChild(
    buildIndicatorTrack({
      label: isEn ? "CGM/FGM sensors" : "Senzory CGM/FGM",
      valueText:
        row.pct_any_sensor == null
          ? sdcLabel
          : formatExactDistrictPct(row.with_any_sensor, row.patients, row.pct_any_sensor, locale),
      pct: row.pct_any_sensor,
      ciLow: row.cgm_share_ci_low,
      ciHigh: row.cgm_share_ci_high,
      czAvg: benchmark?.sensor ?? null,
      isSuppressed: row.pct_any_sensor == null,
      ciText: fmtCi(row.cgm_share_ci_low, row.cgm_share_ci_high, isEn),
      extraMeta: sensorMeta,
    })
  );

  const kpiPump = document.createElement("div");
  kpiPump.className = "district-kpi-cell";
  const pumpMeta =
    row.patients != null
      ? row.with_pump != null
        ? `${fmtNum(row.with_pump, isEn, 0)} / ${fmtNum(row.patients, isEn, 0)}`
        : `n = ${fmtNum(row.patients, isEn, 0)}`
      : sdcLabel;
  kpiPump.appendChild(
    buildIndicatorTrack({
      label: isEn ? "Insulin pumps" : "Inzulinové pumpy",
      valueText:
        row.pct_pump == null
          ? sdcLabel
          : formatExactDistrictPct(row.with_pump, row.patients, row.pct_pump, locale),
      pct: row.pct_pump,
      ciLow: row.pct_pump_ci_low,
      ciHigh: row.pct_pump_ci_high,
      czAvg: benchmark?.pump ?? null,
      isSuppressed: row.pct_pump == null,
      ciText: fmtCi(row.pct_pump_ci_low, row.pct_pump_ci_high, isEn),
      extraMeta: pumpMeta,
    })
  );

  const kpiClinics = document.createElement("div");
  kpiClinics.className = "district-kpi-cell";
  const clLbl = document.createElement("span");
  clLbl.className = "district-kpi-label";
  clLbl.textContent = isEn ? "Diabetology clinics (NRPZS)" : "Diabetologické ambulance (NRPZS)";
  const clVal = document.createElement("strong");
  clVal.className = "district-kpi-big";
  clVal.textContent = row.clinics_total != null ? String(row.clinics_total) : "-";
  const clSub = document.createElement("span");
  clSub.className = "district-metric-ci";
  const clParts = [];
  if (row.clinics_total != null && Number(row.clinics_total) > 0) {
    clParts.push(formatClinicsPaediatric(row.clinics_paediatric, locale));
  }
  if (row.rates?.clinics_per_100k != null) {
    clParts.push(
      isEn
        ? `${fmtNum(row.rates.clinics_per_100k, true, 2)} / 100k (CZ ${fmtNum(czRates?.clinicsPer100k, true, 2) ?? "-"})`
        : `${fmtNum(row.rates.clinics_per_100k, false, 2)} / 100 tis. (ČR ${fmtNum(czRates?.clinicsPer100k, false, 2) ?? "-"})`
    );
  }
  clSub.textContent = clParts.join(" · ");
  kpiClinics.append(clLbl, clVal, clSub);
  if (row.clinics_paediatric === 0) {
    const cendaNote = document.createElement("p");
    cendaNote.className = "district-cenda-note";
    cendaNote.textContent = isEn
      ? "0 pediatric-specialty sites does not imply absent care: many ČENDA clinics are listed under general pediatrics or families visit a neighboring regional center."
      : "0 u dětského oboru neznamená chybějící péči: část pracovišť ČENDA je v NRPZS vedena pod obecnou pediatrií nebo rodiny dojíždějí do sousedního centra.";
    kpiClinics.appendChild(cendaNote);
  }

  const kpiRates = document.createElement("div");
  kpiRates.className = "district-kpi-cell";
  const rtLbl = document.createElement("span");
  rtLbl.className = "district-kpi-label";
  rtLbl.textContent = isYouth
    ? isEn
      ? "Youth 0–19 prevalence / 100k"
      : "Prevalence mládeže 0–19 / 100 tis."
    : isEn
      ? "Insulin-only crude rate / 100k"
      : "Hrubá míra na inzulinu / 100 tis.";
  const rawRate = isYouth
    ? row.rates?.youth_0_19_per_100k
    : row.rates?.insulin_only_all_crude_per_100k;
  const rtVal = document.createElement("strong");
  rtVal.className = rawRate != null ? "district-kpi-big" : "district-kpi-big is-sdc";
  rtVal.textContent = rawRate != null ? fmtNum(rawRate, isEn, 1) : sdcLabel;
  const rtSub = document.createElement("span");
  rtSub.className = "district-metric-ci";
  if (isYouth && row.rates) {
    const ci = fmtCi(
      row.rates.youth_0_19_per_100k_ci_low,
      row.rates.youth_0_19_per_100k_ci_high,
      isEn,
      ""
    );
    const czY = fmtNum(czRates?.youthPer100k, isEn, 1);
    rtSub.textContent = [
      ci ? `${ci} (Byar)` : "",
      czY ? (isEn ? `CZ avg: ${czY} / 100k` : `Průměr ČR: ${czY} / 100 tis.`) : "",
    ]
      .filter(Boolean)
      .join(" · ");
  } else if (row.rates) {
    const czA = fmtNum(czRates?.allCrudePer100k, isEn, 1);
    rtSub.textContent = isEn
      ? `Unstandardized crude rate · CZ avg: ${czA ?? "-"} / 100k`
      : `Nestandardizovaná hrubá míra · průměr ČR: ${czA ?? "-"} / 100 tis.`;
  }
  kpiRates.append(rtLbl, rtVal, rtSub);
  kpiGrid.append(kpiSensor, kpiPump, kpiClinics, kpiRates);
  frag.appendChild(kpiGrid);

  const commSec = document.createElement("div");
  commSec.className = "district-commuting";
  const commHead = document.createElement("h4");
  commHead.className = "district-subhead";
  commHead.textContent = isEn
    ? `Out-of-district device prescribing (${commutingYear || 2025})`
    : `Předepsáno mimo okres bydliště (${commutingYear || 2025})`;
  const commGrid = document.createElement("div");
  commGrid.className = "commuting-grid";
  commGrid.append(
    buildCommutingBlock({
      title: isEn
        ? "CGM/FGM sensors prescribed outside district"
        : "Senzory CGM/FGM předepsané mimo okres",
      entry: row.commuting?.cgm || null,
      nationalAvg: commutingBenchmarks?.cgm ?? null,
      isEn,
      sdcLabel,
      translateRegionName,
      locale,
    }),
    buildCommutingBlock({
      title: isEn
        ? "Insulin pumps prescribed outside district"
        : "Inzulinové pumpy předepsané mimo okres",
      entry: row.commuting?.pump || null,
      nationalAvg: commutingBenchmarks?.pump ?? null,
      isEn,
      sdcLabel,
      translateRegionName,
      locale,
    })
  );
  const commNote = document.createElement("p");
  commNote.className = "district-commuting-note";
  commNote.textContent = isEn
    ? "Source: ÚZIS NR-04-46 (prescribed packages across all diagnoses by patient residence vs. prescribing site). Cells < 5 and complementary cells are suppressed."
    : "Zdroj: ÚZIS NR-04-46 (objem předepsaných balení u všech diagnóz podle bydliště pacienta a okresu předepisujícího pracoviště). Buňky < 5 a doplňkové buňky jsou skryty.";
  commSec.append(commHead, commGrid, commNote);
  frag.appendChild(commSec);

  if (pinnedCodes.length > 0) {
    const byCode = new Map((allCohortRows || []).map((r) => [r.district_code, r]));
    const pinnedRows = pinnedCodes.map((c) => byCode.get(c)).filter(Boolean);
    if (pinnedRows.length > 0) {
      frag.appendChild(
        buildComparisonStrip({
          pinnedRows,
          benchmark,
          commutingBenchmarks,
          isEn,
          locale,
          formatExactDistrictPct,
          onTogglePin,
          onClearPins,
          onSelectDistrict,
        })
      );
    }
  }
  return frag;
}
