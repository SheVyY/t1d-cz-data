// Mobile-native (< 768px) vertical list view for all 77 Czech LAU-1 districts.
// Hidden cells (null) read "skryto, není nula" / "hidden, not zero", never as a zero value.
import { clinicsPaediatricNode } from "./clinics-paediatric-link.mjs";
import {
  districtHiddenLabel,
  formatClinicsCount,
  formatClinicsSummary,
} from "./explorer-logic.mjs";

export function clampPct(v) {
  if (v === null || v === undefined || !Number.isFinite(Number(v))) return null;
  return Math.max(0, Math.min(100, Number(v)));
}

function buildTrack({ pct, ciLow, ciHigh, czAvg, isSuppressed }) {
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
  return track;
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

  wrap.append(head, buildTrack({ pct, ciLow, ciHigh, czAvg, isSuppressed }));
  if (ciText || extraMeta) {
    const sub = document.createElement("span");
    sub.className = "district-metric-ci";
    sub.textContent = [ciText, extraMeta].filter(Boolean).join(" · ");
    wrap.appendChild(sub);
  }
  return wrap;
}

// Phone cards: one line per measure (label | track | value) so 77 cards stay short.
// The interval is read aloud from the value; sighted readers get it from the band.
export function buildIndicatorRow({
  label,
  valueText,
  srText,
  pct,
  ciLow,
  ciHigh,
  czAvg,
  isSuppressed,
}) {
  const row = document.createElement("div");
  row.className = isSuppressed
    ? "district-metric district-metric--row is-suppressed"
    : "district-metric district-metric--row";
  const lbl = document.createElement("span");
  lbl.className = "district-metric-label";
  lbl.textContent = label;
  const val = document.createElement("strong");
  val.className = isSuppressed ? "district-metric-val is-sdc" : "district-metric-val";
  val.textContent = valueText;
  if (srText) {
    const sr = document.createElement("span");
    sr.className = "sr-only";
    sr.textContent = srText;
    val.appendChild(sr);
  }
  if (isSuppressed) row.append(lbl, val);
  else row.append(lbl, buildTrack({ pct, ciLow, ciHigh, czAvg, isSuppressed }), val);
  return row;
}

function legendItem(swatchClass, text) {
  const item = document.createElement("span");
  item.className = "district-legend-item";
  const swatch = document.createElement("span");
  swatch.className = `district-legend-swatch ${swatchClass}`;
  swatch.setAttribute("aria-hidden", "true");
  item.append(swatch, document.createTextNode(text));
  return item;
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
    // Marks read the same as on the track: dot = district, band = 95% interval, tick = national average.
    // What "hidden, not zero" can mean stands on the cards that hide a share, why it is hidden in
    // the "how to read" note above, so the legend stays one line.
    const items = [
      legendItem("is-dot", isEn ? "district" : "okres"),
      legendItem("is-band", "95% interval"),
    ];
    if (benchmark && (benchmark.sensor !== null || benchmark.pump !== null)) {
      const fmt1 = (n) =>
        n === null || n === undefined
          ? "-"
          : isEn
            ? `${Number(n).toLocaleString("en-US", { maximumFractionDigits: 1 })}%`
            : `${Number(n).toLocaleString("cs-CZ", { maximumFractionDigits: 1 })} %`;
      items.push(
        legendItem(
          "is-avg",
          isEn
            ? `Czech average: sensors ${fmt1(benchmark.sensor)}, pumps ${fmt1(benchmark.pump)}`
            : `průměr ČR: senzory ${fmt1(benchmark.sensor)}, pumpy ${fmt1(benchmark.pump)}`
        )
      );
    }
    legendEl.replaceChildren(...items);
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
        ? `, 95% confidence interval ${Number(lo).toLocaleString("en-US", { maximumFractionDigits: 1 })}–${Number(hi).toLocaleString("en-US", { maximumFractionDigits: 1 })}%`
        : `, 95% interval spolehlivosti ${Number(lo).toLocaleString("cs-CZ", { maximumFractionDigits: 1 })}–${Number(hi).toLocaleString("cs-CZ", { maximumFractionDigits: 1 })} %`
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
      buildIndicatorRow({
        label: isEn ? "Sensors" : "Senzory",
        valueText: sensorTxt,
        srText: sensorSuppressed ? "" : fmtCi(r.cgm_share_ci_low, r.cgm_share_ci_high),
        pct: r.pct_any_sensor,
        ciLow: r.cgm_share_ci_low,
        ciHigh: r.cgm_share_ci_high,
        czAvg: benchmark?.sensor ?? null,
        isSuppressed: sensorSuppressed,
      }),
      buildIndicatorRow({
        label: isEn ? "Pumps" : "Pumpy",
        valueText: pumpTxt,
        srText: pumpSuppressed ? "" : fmtCi(r.pct_pump_ci_low, r.pct_pump_ci_high),
        pct: r.pct_pump,
        ciLow: r.pct_pump_ci_low,
        ciHigh: r.pct_pump_ci_high,
        czAvg: benchmark?.pump ?? null,
        isSuppressed: pumpSuppressed,
      })
    );

    // Said on the card that hides a share: above the list the note would push the first district
    // off a small phone's first screen.
    if (sensorSuppressed || pumpSuppressed) {
      const note = document.createElement("p");
      note.className = "district-card-hidden-note";
      note.textContent = isEn
        ? "A hidden share may be near 0% or near 100%."
        : "Skrytý podíl může být blízko 0 % i blízko 100 %.";
      metrics.append(note);
    }

    const foot = document.createElement("div");
    foot.className = "district-card-foot-row";
    const clinicsEl = document.createElement("span");
    clinicsEl.className = "district-card-foot";
    if (
      r.clinics_total !== null &&
      r.clinics_total !== undefined &&
      Number(r.clinics_total) > 0 &&
      Number(r.clinics_paediatric ?? 0) === 0
    ) {
      // Same target as the table: the note itself, not the top of the method box.
      clinicsEl.append(
        document.createTextNode(`${formatClinicsCount(r.clinics_total, locale)}, `),
        clinicsPaediatricNode(0, locale)
      );
    } else {
      clinicsEl.textContent = formatClinicsSummary(r.clinics_total, r.clinics_paediatric, locale);
    }

    const detailBtn = document.createElement("button");
    detailBtn.type = "button";
    detailBtn.className = "district-detail-btn";
    detailBtn.setAttribute("data-district-open", r.district_code || "");
    // The accessible name starts with the visible word, so voice control "tap Detail" works.
    detailBtn.setAttribute(
      "aria-label",
      isEn
        ? `Details for ${r.district_name || r.district_code}`
        : `Detail okresu ${r.district_name || r.district_code}`
    );
    const arrow = document.createElement("span");
    arrow.setAttribute("aria-hidden", "true");
    arrow.className = "district-detail-arrow";
    arrow.textContent = "›";
    detailBtn.append(isEn ? "Details" : "Detail", arrow);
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
