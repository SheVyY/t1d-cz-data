// 2026 shared UHS annual CGM limit calculator: fills its fields, keeps them in the address and
// copies the signal code and the link.
import { renderCalculatorResult } from "./cgm-calculator-result.mjs";
import { parseWearDays } from "./calculator-input.mjs";
import { syncCustomSelect } from "./custom-select.mjs";
import { isValidVzpCode } from "./devices-compare.mjs";
import {
  formatCgmDeviceOption,
  getCgmIndicationOptions,
  getCompatibleTransmittersForSensor,
  inferSensorWearDays,
  resolveCgmSignalCode,
} from "./explorer-logic.mjs";
import {
  buildCalculatorShareUrl,
  decodeCalculatorInputParams,
  decodeDeviceFilterUrlParams,
  encodeCalculatorInputParams,
  encodeDeviceFilterUrlParams,
  replacePageUrl,
} from "./page-url.mjs";
import { copyTextWithFallback, IS_EN, LOCALE } from "./page-env.mjs";

export function populateCgmCalculator({ vzpRows, devicesPane, getActiveVzpCategory }) {
  // Both buttons show "Copied" for a moment; a new result resets them early.
  const signalCopyTimerRef = { id: null };
  const calcLinkCopyTimerRef = { id: null };
  const renderCgmCalculator = () =>
    renderCalculatorResult({ vzpRows, signalCopyTimerRef, calcLinkCopyTimerRef });

  const sensorSelect = document.getElementById("calc-sensor");
  const txSelect = document.getElementById("calc-transmitter");
  const wearInput = document.getElementById("calc-wear-days");
  if (!sensorSelect || !txSelect) return;

  const sensors = vzpRows
    .filter((r) => r.category === "cgm_sensor" && (r.reimbursement_czk ?? 0) > 0)
    .map((r) => ({ row: r, fmt: formatCgmDeviceOption(r, LOCALE) }))
    .sort((a, b) => a.fmt.title.localeCompare(b.fmt.title, "cs"));
  const transmitters = vzpRows
    .filter((r) => r.category === "cgm_transmitter_receiver" && (r.reimbursement_czk ?? 0) > 0)
    .map((r) => ({ row: r, fmt: formatCgmDeviceOption(r, LOCALE) }))
    .sort((a, b) => a.fmt.title.localeCompare(b.fmt.title, "cs"));

  // No brand is preselected: the list opens on a prompt so the page never favours one maker.
  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = IS_EN ? "Choose a sensor…" : "Vyberte senzor…";
  placeholder.hidden = true;
  placeholder.disabled = true;
  placeholder.defaultSelected = true;
  sensorSelect.replaceChildren(placeholder);
  const groupOrder = ["05.02.05.01", "05.02.04.02"];
  const groupedSensors = new Map();
  for (const item of sensors) {
    const key = item.fmt.groupKey;
    if (!groupedSensors.has(key))
      groupedSensors.set(key, { label: item.fmt.groupLabel, items: [] });
    groupedSensors.get(key).items.push(item);
  }
  const orderedGroupKeys = [
    ...groupOrder.filter((k) => groupedSensors.has(k)),
    ...[...groupedSensors.keys()].filter((k) => !groupOrder.includes(k)),
  ];
  for (const key of orderedGroupKeys) {
    const grp = groupedSensors.get(key);
    const optgroup = document.createElement("optgroup");
    optgroup.label = grp.label;
    for (const { row: s, fmt } of grp.items) {
      const opt = document.createElement("option");
      opt.value = s.vzp_code;
      opt.textContent = fmt.title;
      opt.setAttribute("data-meta", fmt.meta);
      // The list filter also finds the maker and VZP's own name, which the option does not show.
      opt.setAttribute("data-search", `${s.manufacturer_name ?? ""} ${s.name ?? ""}`);
      optgroup.appendChild(opt);
    }
    sensorSelect.appendChild(optgroup);
  }
  // Honor ?senzor= / ?sensor= & ?indikace= / ?indication= deep-links; otherwise the placeholder stays selected.
  const validSensorCodes = new Set(sensors.map(({ row: s }) => s.vzp_code));
  const urlCalc = decodeDeviceFilterUrlParams(window.location.search, {
    validSensors: validSensorCodes,
  });
  if (urlCalc.sensor) {
    sensorSelect.value = urlCalc.sensor;
    if (devicesPane && window.matchMedia("(max-width: 959px)").matches) {
      devicesPane.setPane("calculator", { announce: false, scrollTop: false });
    }
  } else {
    sensorSelect.value = "";
  }

  const txCountEl = document.getElementById("calc-tx-count");
  const rawTransmitters = transmitters.map((t) => t.row);
  const syncCompatibleTransmitters = () => {
    const chosen = sensors.find(({ row: s }) => s.vzp_code === sensorSelect.value)?.row;
    const compat = getCompatibleTransmittersForSensor(chosen, rawTransmitters);
    const compatible = compat.items.map((row) => ({
      row,
      fmt: formatCgmDeviceOption(row, LOCALE),
    }));

    txSelect.replaceChildren();
    if (!chosen || compatible.length === 0) {
      const naOpt = document.createElement("option");
      naOpt.value = "";
      if (!chosen) naOpt.textContent = IS_EN ? "Choose a sensor first" : "Nejdřív vyberte senzor";
      else
        naOpt.textContent = IS_EN
          ? "No separate VZP transmitter (built-in / unlisted)"
          : "Žádný samostatný vysílač v PZT (integrovaný / bez kódu VZP)";
      txSelect.appendChild(naOpt);
      txSelect.value = "";
      txSelect.disabled = true;
      if (txCountEl) {
        txCountEl.value = "0";
        txCountEl.disabled = true;
      }
      syncCustomSelect(txSelect);
      if (txCountEl) syncCustomSelect(txCountEl);
      return;
    }

    txSelect.disabled = false;
    const noneOpt = document.createElement("option");
    noneOpt.value = "";
    noneOpt.textContent = compat.required
      ? IS_EN
        ? "Already owned (do not deduct from cap)"
        : "Již mám (neodečítat z letošního limitu)"
      : IS_EN
        ? "None (phone only / no receiver)"
        : "Žádný (stačí mobilní telefon)";
    txSelect.appendChild(noneOpt);
    for (const { row: t, fmt } of compatible) {
      const opt = document.createElement("option");
      opt.value = t.vzp_code;
      opt.textContent = fmt.title;
      opt.setAttribute("data-meta", fmt.meta);
      txSelect.appendChild(opt);
    }
    txSelect.value = compat.defaultCode;
    if (txCountEl) {
      txCountEl.value = String(compat.defaultCount);
      txCountEl.disabled = !txSelect.value;
    }
    syncCustomSelect(txSelect);
    if (txCountEl) syncCustomSelect(txCountEl);
  };

  const syncDefaultWear = () => {
    const chosen = sensors.find(({ row: s }) => s.vzp_code === sensorSelect.value)?.row;
    if (chosen && wearInput) {
      wearInput.value = String(inferSensorWearDays(chosen));
    }
  };
  const tierEl = document.getElementById("calc-tier");
  let activeIndicationGroup = "";
  const syncIndicationOptions = (preferredIndication = "") => {
    if (!tierEl) return;
    const chosen = sensors.find(({ row: s }) => s.vzp_code === sensorSelect.value)?.row;
    const uhs = String(chosen?.reimbursement_group || "");
    const options = getCgmIndicationOptions(uhs, LOCALE);
    if (!options.length) {
      activeIndicationGroup = "";
      return;
    }
    const prevValue = preferredIndication || tierEl.value || "standard";
    const mapped = resolveCgmSignalCode({
      uhsGroup: uhs,
      indication: prevValue,
      vzpRows,
      locale: LOCALE,
    });
    const nextValue = mapped ? mapped.indication : options[0].value;
    if (activeIndicationGroup === uhs) {
      if (preferredIndication && tierEl.value !== nextValue) {
        tierEl.value = nextValue;
        syncCustomSelect(tierEl);
      }
      return;
    }
    tierEl.replaceChildren();
    for (const item of options) {
      const opt = document.createElement("option");
      opt.value = item.value;
      opt.textContent = item.label;
      tierEl.appendChild(opt);
    }
    tierEl.value = nextValue;
    activeIndicationGroup = uhs;
    syncCustomSelect(tierEl);
  };
  // Wear and transmitter as the fields show them; the address keeps only what differs from the
  // sensor's defaults, the copied link carries all of it.
  const readInputs = () => ({
    wearDays: wearInput ? parseWearDays(wearInput.value) : null,
    transmitter: txSelect.value,
    transmitterCount: txSelect.disabled || !txCountEl ? null : Number(txCountEl.value),
  });
  const changedInputs = () => {
    const chosen = sensors.find(({ row: s }) => s.vzp_code === sensorSelect.value)?.row;
    const compat = getCompatibleTransmittersForSensor(chosen, rawTransmitters);
    const now = readInputs();
    const sameTransmitter =
      now.transmitter === compat.defaultCode && now.transmitterCount === compat.defaultCount;
    return {
      wearDays: chosen && now.wearDays === inferSensorWearDays(chosen) ? null : now.wearDays,
      transmitter: sameTransmitter ? "" : now.transmitter,
      transmitterCount: sameTransmitter ? null : now.transmitterCount,
    };
  };
  const syncCalculatorUrl = () => {
    const code = sensorSelect.value;
    const ind = tierEl ? tierEl.value : "standard";
    replacePageUrl((params) => {
      encodeCalculatorInputParams(params, { ...changedInputs(), locale: LOCALE });
      encodeDeviceFilterUrlParams(params, {
        sensor: code,
        indication: ind,
        locale: LOCALE,
        validSensors: validSensorCodes,
      });
    });
  };
  // A link may name the wear and the transmitter; what does not fit the sensor stays at default.
  const applyLinkedInputs = ({ wearDays, transmitter, transmitterCount }) => {
    if (!sensorSelect.value) return;
    if (wearInput && wearDays !== null) wearInput.value = String(wearDays);
    if (txSelect.disabled || !txCountEl || transmitterCount === null) return;
    const codes = [...txSelect.options].map((o) => o.value).filter(Boolean);
    if (transmitterCount === 0) txSelect.value = codes.includes(transmitter) ? transmitter : "";
    else if (codes.includes(transmitter)) txSelect.value = transmitter;
    else return;
    txCountEl.value = String(transmitterCount);
    txCountEl.disabled = !txSelect.value;
    syncCustomSelect(txSelect);
    syncCustomSelect(txCountEl);
  };
  syncCustomSelect(sensorSelect);
  syncCompatibleTransmitters();
  syncDefaultWear();
  applyLinkedInputs(decodeCalculatorInputParams(window.location.search));
  syncIndicationOptions(urlCalc.indication);
  sensorSelect.addEventListener("change", () => {
    syncCustomSelect(sensorSelect);
    syncCompatibleTransmitters();
    syncDefaultWear();
    syncIndicationOptions();
    syncCalculatorUrl();
    renderCgmCalculator();
  });
  txSelect.addEventListener("change", () => {
    if (txCountEl) {
      if (!txSelect.value) txCountEl.value = "0";
      else if (txCountEl.value === "0") txCountEl.value = "1";
      syncCustomSelect(txCountEl);
    }
    syncCustomSelect(txSelect);
    syncCalculatorUrl();
    renderCgmCalculator();
  });
  if (wearInput)
    wearInput.addEventListener("input", () => {
      syncCalculatorUrl();
      renderCgmCalculator();
    });
  if (txCountEl)
    txCountEl.addEventListener("change", () => {
      syncCustomSelect(txCountEl);
      syncCalculatorUrl();
      renderCgmCalculator();
    });
  if (tierEl)
    tierEl.addEventListener("change", () => {
      syncCustomSelect(tierEl);
      syncCalculatorUrl();
      renderCgmCalculator();
    });

  const signalCopyBtn = document.getElementById("calc-signal-copy");
  if (signalCopyBtn) {
    signalCopyBtn.addEventListener("click", () => {
      const code = signalCopyBtn.getAttribute("data-signal-code") || "";
      if (!isValidVzpCode(code)) return;
      copyTextWithFallback(code, {
        btnEl: signalCopyBtn,
        baseLabel: IS_EN ? "Copy code" : "Zkopírovat kód",
        statusMsg: IS_EN
          ? `Signal code ${code} copied to clipboard.`
          : `Signální kód ${code} zkopírován do schránky.`,
        promptLabel: IS_EN ? "Copy signal code:" : "Zkopírujte signální kód:",
        timerRef: signalCopyTimerRef,
      });
    });
  }

  const calcCopyLinkBtn = document.getElementById("calc-copy-link");
  if (calcCopyLinkBtn) {
    calcCopyLinkBtn.addEventListener("click", () => {
      const code = sensorSelect.value;
      if (!isValidVzpCode(code)) return;
      const ind = tierEl ? tierEl.value : "standard";
      const urlText = buildCalculatorShareUrl(window.location.href, {
        ...readInputs(),
        sensor: code,
        indication: ind,
        category: getActiveVzpCategory(),
        locale: LOCALE,
        validSensors: validSensorCodes,
      });
      copyTextWithFallback(urlText, {
        btnEl: calcCopyLinkBtn,
        baseLabel: IS_EN ? "Copy link" : "Zkopírovat odkaz",
        statusMsg: IS_EN
          ? `Shareable calculator link for VZP code ${code} copied.`
          : `Odkaz na výpočet pro kód VZP ${code} zkopírován do schránky.`,
        promptLabel: IS_EN ? "Copy calculator link:" : "Zkopírujte odkaz na výpočet:",
        timerRef: calcLinkCopyTimerRef,
      });
    });
  }

  renderCgmCalculator();
}
