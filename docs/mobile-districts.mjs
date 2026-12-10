// Mobile-native (< 768px) vertical list view for all 77 Czech LAU-1 districts.
// Hidden cells (null) read "skryto, není nula" / "hidden, not zero", never as a zero value.
import { districtHiddenLabel, formatClinicsSummary } from "./explorer-logic.mjs";

export function clampPct(v) {
  if (v === null || v === undefined || !Number.isFinite(Number(v))) return null;
  return Math.max(0, Math.min(100, Number(v)));
}

export function buildIndicatorTrack({
  label,
  valueText,
  pct,
  ciLow,
  ciHigh,
  czAvg,
  isSuppressed,
  ciText,
  extraMeta,
}) {
  const wrap = document.createElement("div");
  wrap.className = "district-metric";

  const head = document.createElement("div");
  head.className = "district-metric-head";
  const lbl = document.createElement("span");
  lbl.className = "district-metric-label";
  lbl.textContent = label;
  const val = document.createElement("strong");
  val.className = isSuppressed ? "district-metric-val is-sdc" : "district-metric-val";
  val.textContent = valueText;
  head.append(lbl, val);

  const track = document.createElement("div");
  track.className = isSuppressed ? "indicator-track is-suppressed" : "indicator-track";
  track.setAttribute("aria-hidden", "true");

  const avg = clampPct(czAvg);
  if (avg !== null) {
    const tick = document.createElement("span");
    tick.className = "indicator-avg";
    tick.style.left = `${avg}%`;
    track.appendChild(tick);
  }

  if (!isSuppressed) {
    const lo = clampPct(ciLow);
    const hi = clampPct(ciHigh);
    if (lo !== null && hi !== null && hi >= lo) {
      const band = document.createElement("span");
      band.className = "indicator-ci";
      band.style.left = `${lo}%`;
      band.style.width = `${Math.max(1.2, hi - lo)}%`;
      track.appendChild(band);
    }
    const p = clampPct(pct);
    if (p !== null) {
      const dot = document.createElement("span");
      dot.className = "indicator-dot";
      dot.style.left = `${p}%`;
      track.appendChild(dot);
    }
  }

  wrap.append(head, track);
  if (ciText || extraMeta) {
    const sub = document.createElement("span");
    sub.className = "district-metric-ci";
    sub.textContent = [ciText, extraMeta].filter(Boolean).join(" · ");
    wrap.appendChild(sub);
  }
  return wrap;
}

export function renderDistrictMobileCards({
  rows,
  container,
  legendEl,
  benchmark,
  isEn,
  locale,
  formatExactDistrictPct,
  translateRegionName,
  onOpenDistrict,
}) {
  if (!container) return;
  container.replaceChildren();

  if (legendEl) {
    // The privacy line shows even without a benchmark: "skryto" is the label people misread (#67).
    const hiddenNote = isEn
      ? "“Hidden, not zero” protects privacy: a small number could point to specific people."
      : "„Skryto, není nula“ chrání soukromí: malé číslo by mohlo ukázat na konkrétní lidi.";
    if (benchmark && (benchmark.sensor !== null || benchmark.pump !== null)) {
      const fmt1 = (n) =>
        n === null || n === undefined
          ? "-"
          : isEn
            ? `${Number(n).toLocaleString("en-US", { maximumFractionDigits: 1 })}%`
            : `${Number(n).toLocaleString("cs-CZ", { maximumFractionDigits: 1 })} %`;
      legendEl.textContent = isEn
        ? `Vertical tick = Czech national average (sensors ${fmt1(benchmark.sensor)} · pumps ${fmt1(benchmark.pump)}). Shaded bar = 95% Wilson CI. ${hiddenNote}`
        : `Svislá značka = průměr ČR (senzory ${fmt1(benchmark.sensor)} · pumpy ${fmt1(benchmark.pump)}). Pruh = 95% Wilsonův interval. ${hiddenNote}`;
    } else {
      legendEl.textContent = hiddenNote;
    }
    legendEl.hidden = false;
  }

  if (!rows.length) {
    const li = document.createElement("li");
    li.className = "mobile-empty-row";
    li.textContent = isEn
      ? "No districts match the search query."
      : "Žádný okres neodpovídá zadanému vyhledávání.";
    container.appendChild(li);
    return;
  }

  const sdcLabel = districtHiddenLabel(locale);
  const fmtCi = (lo, hi) =>
    lo !== null && lo !== undefined && hi !== null && hi !== undefined
      ? isEn
        ? `95% CI: ${Number(lo).toLocaleString("en-US", { maximumFractionDigits: 1 })}–${Number(hi).toLocaleString("en-US", { maximumFractionDigits: 1 })}%`
        : `95% CI: ${Number(lo).toLocaleString("cs-CZ", { maximumFractionDigits: 1 })}–${Number(hi).toLocaleString("cs-CZ", { maximumFractionDigits: 1 })} %`
      : "";

  for (const r of rows) {
    const li = document.createElement("li");
    li.className = "district-card";
    li.setAttribute("data-district-code", r.district_code || "");

    const top = document.createElement("div");
    top.className = "district-card-head";
    const place = document.createElement("div");
    place.className = "district-card-place";
    const name = document.createElement("strong");
    name.className = "district-card-name";
    name.textContent = r.district_name || r.district_code;
    const reg = document.createElement("span");
    reg.className = "district-card-region";
    reg.textContent = translateRegionName(r.region_name || r.region_code, locale);
    place.append(name, reg);

    const nEl = document.createElement("span");
    nEl.className =
      r.patients !== null && r.patients !== undefined
        ? "district-card-n"
        : "district-card-n is-sdc";
    nEl.textContent =
      r.patients !== null && r.patients !== undefined
        ? `n = ${Number(r.patients).toLocaleString(isEn ? "en-US" : "cs-CZ")}`
        : sdcLabel;
    top.append(place, nEl);

    const sensorTxt = formatExactDistrictPct(
      r.with_any_sensor,
      r.patients,
      r.pct_any_sensor,
      locale
    );
    const pumpTxt = formatExactDistrictPct(r.with_pump, r.patients, r.pct_pump, locale);
    const sensorSuppressed = r.pct_any_sensor === null || r.pct_any_sensor === undefined;
    const pumpSuppressed = r.pct_pump === null || r.pct_pump === undefined;

    const metrics = document.createElement("div");
    metrics.className = "district-card-metrics";
    metrics.append(
      buildIndicatorTrack({
        label: isEn ? "CGM/FGM sensors" : "Senzory CGM/FGM",
        valueText: sensorTxt,
        pct: r.pct_any_sensor,
        ciLow: r.cgm_share_ci_low,
        ciHigh: r.cgm_share_ci_high,
        czAvg: benchmark?.sensor ?? null,
        isSuppressed: sensorSuppressed,
        ciText: fmtCi(r.cgm_share_ci_low, r.cgm_share_ci_high),
      }),
      buildIndicatorTrack({
        label: isEn ? "Insulin pumps" : "Inzulinové pumpy",
        valueText: pumpTxt,
        pct: r.pct_pump,
        ciLow: r.pct_pump_ci_low,
        ciHigh: r.pct_pump_ci_high,
        czAvg: benchmark?.pump ?? null,
        isSuppressed: pumpSuppressed,
        ciText: fmtCi(r.pct_pump_ci_low, r.pct_pump_ci_high),
      })
    );

    const foot = document.createElement("div");
    foot.className = "district-card-foot-row";
    const clinicsEl = document.createElement("span");
    clinicsEl.className = "district-card-foot";
    clinicsEl.textContent = formatClinicsSummary(r.clinics_total, r.clinics_paediatric, locale);

    const detailBtn = document.createElement("button");
    detailBtn.type = "button";
    detailBtn.className = "district-detail-btn";
    detailBtn.setAttribute("data-district-open", r.district_code || "");
    detailBtn.setAttribute(
      "aria-label",
      isEn
        ? `District detail: ${r.district_name || r.district_code}`
        : `Detail okresu: ${r.district_name || r.district_code}`
    );
    detailBtn.textContent = isEn ? "District detail →" : "Detail okresu →";
    detailBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (typeof onOpenDistrict === "function") onOpenDistrict(r.district_code, detailBtn);
    });

    foot.append(clinicsEl, detailBtn);

    // Let users tap anywhere on the row without double-firing the button or nesting interactive elements.
    li.addEventListener("click", (e) => {
      if (e.target && e.target.closest && e.target.closest("button, a")) return;
      if (typeof onOpenDistrict === "function") onOpenDistrict(r.district_code, detailBtn);
    });

    li.append(top, metrics, foot);
    container.appendChild(li);
  }
}
