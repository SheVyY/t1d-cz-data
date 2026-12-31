// The calculator's result panel: verdict, numbers, notes and the signal code.
import {
  parseWearDays,
  partialPackNote,
  transmitterLifeNote,
  wearDaysError,
} from "./calculator-input.mjs";
import { syncCustomSelect } from "./custom-select.mjs";
import { deviceNoticeNode } from "./device-notices.mjs";
import {
  calculateAnnualCgmBudget,
  fmtCzk,
  formatDaysCount,
  getCompatibleTransmittersForSensor,
  resolveCgmSignalCode,
} from "./explorer-logic.mjs";
import { IS_EN, LOCALE } from "./page-env.mjs";

// Without a sensor, or with a wear the year cannot be counted from, the panel shows dashes and one
// hint, never a stale result.
function renderCgmCalculatorEmpty(tierWrap, error = "") {
  for (const id of ["calc-out-limit", "calc-out-days", "calc-out-used", "calc-out-cost"]) {
    const el = document.getElementById(id);
    if (el) el.textContent = "–";
  }
  for (const id of ["calc-out-uhs", "calc-out-packs", "calc-out-unused", "calc-out-cost-detail"]) {
    const el = document.getElementById(id);
    if (el) el.textContent = "";
  }
  if (tierWrap) tierWrap.hidden = true;
  const signalEl = document.getElementById("calc-signal");
  if (signalEl) signalEl.hidden = true;
  const shareRow = document.getElementById("calc-share-row");
  if (shareRow) shareRow.hidden = true;
  const verdictEl = document.getElementById("calc-verdict");
  if (verdictEl) {
    verdictEl.classList.toggle("is-warn", error !== "");
    verdictEl.classList.toggle("is-empty", error === "");
    verdictEl.textContent =
      error ||
      (IS_EN
        ? "Choose a sensor to see how many days of the year the limit covers."
        : "Vyberte senzor a uvidíte, kolik dní z roku pokryje limit.");
  }
}

// Under the result: what regulators say about the sensor, then why the amount is what it is.
function renderCalculatorNotes(sensor, notes) {
  const box = document.getElementById("calc-notes");
  if (!box) return;
  const nodes = notes.filter(Boolean).map((text) => {
    const p = document.createElement("p");
    p.className = "calc-result-note";
    p.textContent = text;
    return p;
  });
  const notice = deviceNoticeNode(sensor?.vzp_code, LOCALE, { open: true });
  box.replaceChildren(...(notice ? [notice, ...nodes] : nodes));
}

export function renderCalculatorResult({ vzpRows, signalCopyTimerRef, calcLinkCopyTimerRef }) {
  const sensorSelect = document.getElementById("calc-sensor");
  const txSelect = document.getElementById("calc-transmitter");
  const txCountEl = document.getElementById("calc-tx-count");
  const tierEl = document.getElementById("calc-tier");
  const tierWrap = document.getElementById("calc-tier-wrap");
  const wearInput = document.getElementById("calc-wear-days");
  if (!sensorSelect) return;

  const sensor = vzpRows.find((r) => r.vzp_code === sensorSelect.value);
  const wearDays = parseWearDays(wearInput ? wearInput.value : "");
  const wearError = sensor && wearDays === null ? wearDaysError(LOCALE) : "";
  if (wearInput) {
    wearInput.setAttribute("aria-invalid", wearError ? "true" : "false");
    if (wearError) wearInput.setAttribute("aria-describedby", "calc-verdict");
    else wearInput.removeAttribute("aria-describedby");
  }
  renderCalculatorNotes(sensor, []);
  if (!sensor || wearError) {
    renderCgmCalculatorEmpty(sensor ? null : tierWrap, wearError);
    return;
  }
  const transmitter =
    txSelect && txSelect.value ? vzpRows.find((r) => r.vzp_code === txSelect.value) || null : null;
  if (txCountEl) {
    txCountEl.disabled = !transmitter;
    syncCustomSelect(txCountEl);
  }
  const txCount = transmitter ? Number(txCountEl ? txCountEl.value : 1) : 0;
  const rawIndication = tierEl ? tierEl.value : "standard";
  const signal = resolveCgmSignalCode({
    uhsGroup: sensor.reimbursement_group,
    indication: rawIndication,
    vzpRows,
    locale: LOCALE,
  });
  const tier = signal ? signal.budgetTier : "standard";
  if (tierWrap) {
    tierWrap.hidden = !signal;
  }

  const res = calculateAnnualCgmBudget({
    sensor,
    transmitter,
    transmitterCountPerYear: txCount,
    indicationTier: tier,
    wearDays,
  });
  const compat = getCompatibleTransmittersForSensor(
    sensor,
    vzpRows.filter((r) => r.category === "cgm_transmitter_receiver")
  );
  renderCalculatorNotes(sensor, [
    partialPackNote(res, LOCALE),
    transmitterLifeNote(compat, txCount, LOCALE),
  ]);

  const setText = (id, text) => {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  };
  const monthlyAvg =
    res.totalAnnualPatientCostCzk > 0 ? Math.round(res.totalAnnualPatientCostCzk / 12) : 0;
  const verdictEl = document.getElementById("calc-verdict");
  if (verdictEl) {
    verdictEl.classList.remove("is-empty");
    verdictEl.classList.toggle("is-warn", !res.coversFullYear || res.totalAnnualPatientCostCzk > 0);
    if (res.coversFullYear && res.totalAnnualPatientCostCzk === 0) {
      verdictEl.textContent = IS_EN
        ? "Covers the full 365-day year · estimated patient out-of-pocket cost: 0 CZK"
        : "Pokryje celý rok (365 dní) · horní odhad doplatku: 0 Kč";
    } else if (res.coversFullYear) {
      verdictEl.textContent = IS_EN
        ? `Covers the full year · estimated max copay: ${fmtCzk(res.totalAnnualPatientCostCzk, LOCALE)}/yr (approx. ${fmtCzk(monthlyAvg, LOCALE)}/mo)`
        : `Pokryje celý rok · odhad max. doplatku: ${fmtCzk(res.totalAnnualPatientCostCzk, LOCALE)}/rok (zhruba ${fmtCzk(monthlyAvg, LOCALE)} / měsíc)`;
    } else {
      const uncoveredLabel = formatDaysCount(res.uncoveredDays, LOCALE);
      verdictEl.textContent = IS_EN
        ? `Covers ${res.coveredDays} of 365 days · ${uncoveredLabel} uncovered (~${fmtCzk(monthlyAvg, LOCALE)}/mo, ${fmtCzk(res.totalAnnualPatientCostCzk, LOCALE)}/yr)`
        : `Pokryje ${res.coveredDays} z 365 dní · chybí ${uncoveredLabel} (zhruba ${fmtCzk(monthlyAvg, LOCALE)} / měsíc, tj. ${fmtCzk(res.totalAnnualPatientCostCzk, LOCALE)}/rok)`;
    }
  }
  setText("calc-out-limit", fmtCzk(res.annualLimitCzk, LOCALE));
  setText("calc-out-uhs", IS_EN ? `UHS group ${res.uhsGroup}` : `Skupina ÚHS ${res.uhsGroup}`);
  setText(
    "calc-out-days",
    res.coversFullYear
      ? IS_EN
        ? "365 days (full year)"
        : "365 dní (celý rok)"
      : IS_EN
        ? `${res.coveredDays} of 365 days`
        : `${res.coveredDays} z 365 dní`
  );
  setText(
    "calc-out-packs",
    IS_EN
      ? `${res.reimbursedPacks} of ${res.neededPacksFor365} packs/yr (${res.daysPerPack} days/pack)`
      : `${res.reimbursedPacks} z ${res.neededPacksFor365} balení/rok (${res.daysPerPack} dní/balení)`
  );
  setText("calc-out-used", fmtCzk(res.reimbursedUsedCzk, LOCALE));
  setText(
    "calc-out-unused",
    res.transmitterReimbTotal > 0
      ? IS_EN
        ? `incl. ${fmtCzk(res.transmitterReimbTotal, LOCALE)} for transmitter/receiver · ${fmtCzk(res.unusedLimitCzk, LOCALE)} unused`
        : `vč. ${fmtCzk(res.transmitterReimbTotal, LOCALE)} za vysílač/přijímač · zbývá ${fmtCzk(res.unusedLimitCzk, LOCALE)}`
      : IS_EN
        ? `${fmtCzk(res.unusedLimitCzk, LOCALE)} unused`
        : `zbývá nevyčerpáno ${fmtCzk(res.unusedLimitCzk, LOCALE)}`
  );
  setText("calc-out-cost", fmtCzk(res.totalAnnualPatientCostCzk, LOCALE));
  const monthlyNote =
    monthlyAvg > 0
      ? IS_EN
        ? ` · approx. ${fmtCzk(monthlyAvg, LOCALE)}/mo`
        : ` · zhruba ${fmtCzk(monthlyAvg, LOCALE)} / měsíc`
      : "";
  const uncoveredDaysText = formatDaysCount(res.uncoveredDays, LOCALE);
  setText(
    "calc-out-cost-detail",
    res.uncoveredPacks > 0
      ? IS_EN
        ? `${res.uncoveredPacks} ${res.uncoveredPacks === 1 ? "pack" : "packs"} above cap (${uncoveredDaysText} self-paid)${monthlyNote}`
        : `${res.uncoveredPacks} balení nad limit (${uncoveredDaysText} bez úhrady)${monthlyNote}`
      : IS_EN
        ? `all required packs fit within the annual statutory cap${monthlyNote}`
        : `všechna potřebná balení se vejdou do ročního limitu${monthlyNote}`
  );

  const shareRow = document.getElementById("calc-share-row");
  if (shareRow) shareRow.hidden = false;
  const calcCopyBtn = document.getElementById("calc-copy-link");
  if (calcCopyBtn) {
    if (calcLinkCopyTimerRef.id) {
      clearTimeout(calcLinkCopyTimerRef.id);
      calcLinkCopyTimerRef.id = null;
    }
    calcCopyBtn.textContent = IS_EN ? "Copy link" : "Zkopírovat odkaz";
  }

  const signalEl = document.getElementById("calc-signal");
  if (signalEl) {
    if (!signal) {
      signalEl.hidden = true;
    } else {
      signalEl.hidden = false;
      setText("calc-signal-code", signal.code);
      const nameEl = document.getElementById("calc-signal-name");
      if (nameEl) {
        nameEl.textContent = signal.shortLabel;
        if (IS_EN && signal.officialName) nameEl.title = signal.officialName;
        else nameEl.removeAttribute("title");
      }
      const regimeEl = document.getElementById("calc-signal-regime");
      if (regimeEl) {
        regimeEl.textContent = signal.approvalLabel;
        regimeEl.classList.toggle("is-warn", signal.approvalRegime !== "none");
      }
      const copyBtn = document.getElementById("calc-signal-copy");
      if (copyBtn) {
        if (signalCopyTimerRef.id) {
          clearTimeout(signalCopyTimerRef.id);
          signalCopyTimerRef.id = null;
        }
        copyBtn.setAttribute("data-signal-code", signal.code);
        copyBtn.textContent = IS_EN ? "Copy code" : "Zkopírovat kód";
        copyBtn.setAttribute(
          "aria-label",
          IS_EN ? `Copy signal code ${signal.code}` : `Zkopírovat signální kód ${signal.code}`
        );
      }
      const contEl = document.getElementById("calc-signal-cont");
      if (contEl) {
        contEl.replaceChildren();
        if (signal.isContinuation) {
          contEl.textContent = IS_EN
            ? "One-time code for continuing therapy or switching health insurers."
            : "Jednorázový kód pro stávající uživatele nebo při změně zdravotní pojišťovny.";
        } else {
          const contCode = document.createElement("code");
          contCode.textContent = signal.continuation.code;
          const contApproval = signal.continuation.approvalLabel;
          const contApprovalInline = contApproval
            ? contApproval.charAt(0).toLowerCase() + contApproval.slice(1)
            : "";
          contEl.append(
            document.createTextNode(
              IS_EN ? "Continuation / insurer switch: " : "Pokračování v léčbě / přechod: "
            ),
            contCode,
            document.createTextNode(contApprovalInline ? ` (${contApprovalInline})` : "")
          );
        }
      }
    }
  }
}
