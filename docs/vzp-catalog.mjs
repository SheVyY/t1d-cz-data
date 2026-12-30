// The VZP device catalog: category tabs, filters, sorting, comparison tray and CSV export.
import { copyOrPrompt } from "./browser-actions.mjs";
import { downloadCsv } from "./csv-download.mjs";
import {
  buildDeviceShareUrl,
  isValidVzpCode,
  MAX_COMPARE_DEVICES,
  parseDeviceUrlState,
  renderDeviceCompareTray,
  toggleCompareCode,
  writeDeviceUrlState,
} from "./devices-compare.mjs";
import {
  filterAndSortVzpRows,
  fmtCzk,
  formatVzpLimitOrTerm,
  formatVzpTableDisplay,
} from "./explorer-logic.mjs";
import { renderVzpMobileCards, revealTablist } from "./mobile-views.mjs";
import {
  decodeDeviceFilterUrlParams,
  encodeDeviceFilterUrlParams,
  replacePageUrl,
} from "./page-url.mjs";
import { announceStatus, IS_EN, LOCALE, setStatusRow, updateSortAria } from "./page-env.mjs";
import { buildVzpRow } from "./vzp-row.mjs";

export function createVzpCatalog({ devicesPane }) {
  let allVzpRows = [];
  let allVzpChangelogRows = [];
  let vzpLoaded = false;
  let vzpSort = { key: "reimbursement_group", dir: "asc" };
  let vzpCompareCodes = [];
  let vzpFocusedCode = "";

  const VZP_CATEGORY_NOUNS = IS_EN
    ? {
        cgm_sensor: "sensors",
        cgm_transmitter_receiver: "transmitters & receivers",
        insulin_pump: "insulin pumps",
      }
    : {
        cgm_sensor: "senzorů",
        cgm_transmitter_receiver: "vysílačů a přijímačů",
        insulin_pump: "inzulinových pump",
      };

  let activeVzpCategory = "cgm_sensor";

  function getActiveVzpCategory() {
    const catEl = document.getElementById("vzp-category");
    if (catEl && catEl.value) return catEl.value;
    return activeVzpCategory;
  }

  function selectSensorInCalculator(vzpCode) {
    const sensorSelect = document.getElementById("calc-sensor");
    const calcPanel = document.getElementById("cgm-kalkulacka");
    if (sensorSelect) {
      sensorSelect.value = vzpCode;
      sensorSelect.dispatchEvent(new Event("change"));
    }
    if (devicesPane && window.matchMedia("(max-width: 959px)").matches) {
      devicesPane.setPane("calculator", { announce: true, scrollTop: true });
    } else if (calcPanel) {
      const rect = calcPanel.getBoundingClientRect();
      const alreadyInView = rect.top >= 48 && rect.top < window.innerHeight * 0.55;
      if (!alreadyInView) {
        const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        calcPanel.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "start" });
      }
    }
    if (calcPanel) {
      calcPanel.classList.add("is-highlighted");
      setTimeout(() => calcPanel.classList.remove("is-highlighted"), 1200);
    }
  }

  function syncVzpCompareUrl() {
    replacePageUrl((params) =>
      writeDeviceUrlState(params, {
        focusedCode: vzpFocusedCode,
        compareCodes: vzpCompareCodes,
        locale: LOCALE,
      })
    );
  }

  function copyVzpShareUrl(urlText, btnEl, statusMsg) {
    if (!urlText) return;
    const orig = btnEl ? btnEl.textContent : "";
    const done = () => {
      if (btnEl) {
        btnEl.textContent = IS_EN ? "Copied" : "Zkopírováno";
        setTimeout(() => {
          btnEl.textContent = orig;
        }, 1600);
      }
      announceStatus(statusMsg);
    };
    copyOrPrompt(urlText, IS_EN ? "Copy device link:" : "Zkopírujte odkaz na pomůcku:", done);
  }

  function copySingleVzpDeviceLink(code, btnEl) {
    if (!isValidVzpCode(code)) return;
    const urlText = buildDeviceShareUrl(window.location.href, { code, locale: LOCALE });
    copyVzpShareUrl(
      urlText,
      btnEl,
      IS_EN
        ? "Direct link to VZP code " + code + " copied."
        : "Přímý odkaz na kód VZP " + code + " zkopírován do schránky."
    );
  }

  function renderVzpCompare() {
    const tray = document.getElementById("vzp-compare-tray");
    if (!tray || !vzpLoaded) return;
    const byCode = new Map(allVzpRows.map((r) => [r.vzp_code, r]));
    const selectedDevices = vzpCompareCodes.map((c) => byCode.get(c)).filter(Boolean);
    renderDeviceCompareTray({
      container: tray,
      devices: selectedDevices,
      changelogRows: allVzpChangelogRows,
      locale: LOCALE,
      onRemove: (code) => handleToggleVzpCompare(code),
      onClear: () => {
        vzpCompareCodes = [];
        vzpFocusedCode = "";
        syncVzpCompareUrl();
        renderVzpCompare();
        renderVzpRows();
        announceStatus(IS_EN ? "Comparison cleared." : "Srovnání pomůcek vymazáno.");
      },
      onCopyCompareLink: (btnEl) => {
        const urlText = buildDeviceShareUrl(window.location.href, {
          compareCodes: vzpCompareCodes,
          locale: LOCALE,
        });
        copyVzpShareUrl(
          urlText,
          btnEl,
          IS_EN
            ? "Comparison link copied to clipboard."
            : "Odkaz na srovnání pomůcek zkopírován do schránky."
        );
      },
      onSelectForCalc: selectSensorInCalculator,
    });
  }

  function handleToggleVzpCompare(code) {
    const res = toggleCompareCode(vzpCompareCodes, code, MAX_COMPARE_DEVICES);
    if (res.limitReached) {
      announceStatus(
        IS_EN
          ? "Maximum of 3 devices can be compared at once."
          : "Lze porovnat nejvýše 3 pomůcky najednou."
      );
      return;
    }
    if (!res.changed) return;
    vzpCompareCodes = res.codes;
    if (res.action === "removed" && vzpFocusedCode === code) {
      vzpFocusedCode = "";
    }
    syncVzpCompareUrl();
    renderVzpCompare();
    renderVzpRows();
    announceStatus(
      res.action === "added"
        ? IS_EN
          ? "Added VZP code " + code + " to comparison (" + vzpCompareCodes.length + "/3)."
          : "Kód VZP " + code + " přidán do srovnání (" + vzpCompareCodes.length + "/3)."
        : IS_EN
          ? "Removed VZP code " + code + " from comparison."
          : "Kód VZP " + code + " odebrán ze srovnání."
    );
  }

  function renderVzpRows() {
    const tbody = document.getElementById("vzp-cgm-body");
    if (!tbody) return;
    if (!vzpLoaded) return;

    const searchEl = document.getElementById("vzp-search");
    const zeroOnlyEl = document.getElementById("vzp-zero-only");
    const countEl = document.getElementById("vzp-count");
    const cat = getActiveVzpCategory();
    const query = searchEl && searchEl.value ? searchEl.value : "";
    const zeroOnly = Boolean(zeroOnlyEl && zeroOnlyEl.checked);

    const { inCategoryCount, rows: filtered } = filterAndSortVzpRows(allVzpRows, {
      category: cat,
      query,
      zeroOnly,
      sort: vzpSort,
      locale: LOCALE,
    });
    lastFilteredVzpRows = filtered;

    updateSortAria("#senzory-vzp table", vzpSort);

    const resetBtn = document.getElementById("vzp-reset-filters");
    if (resetBtn) resetBtn.hidden = !query.trim() && !zeroOnly;
    const noun = VZP_CATEGORY_NOUNS[cat] || (IS_EN ? "items" : "položek");
    if (countEl) {
      countEl.textContent = IS_EN
        ? `Showing ${filtered.length} of ${inCategoryCount} ${noun}`
        : `Zobrazeno ${filtered.length} z ${inCategoryCount} ${noun}`;
    }
    renderVzpMobileCards({
      rows: filtered,
      container: document.getElementById("vzp-cards"),
      isEn: IS_EN,
      locale: LOCALE,
      formatVzpTableDisplay,
      fmtCzk,
      formatVzpLimitOrTerm,
      onSelectForCalc: selectSensorInCalculator,
      compareCodes: vzpCompareCodes,
      focusedCode: vzpFocusedCode,
      maxCompare: MAX_COMPARE_DEVICES,
      onToggleCompare: handleToggleVzpCompare,
      onCopyDeviceLink: copySingleVzpDeviceLink,
      announceStatus,
    });
    if (filtered.length === 0) {
      setStatusRow(
        tbody,
        7,
        IS_EN ? "No items match the current filter." : "Žádná položka neodpovídá zadanému filtru."
      );
      return;
    }

    tbody.replaceChildren();
    for (const s of filtered) {
      tbody.appendChild(
        buildVzpRow(s, {
          focusedCode: vzpFocusedCode,
          compareCodes: vzpCompareCodes,
          onSelectForCalc: selectSensorInCalculator,
          onToggleCompare: handleToggleVzpCompare,
          onCopyDeviceLink: copySingleVzpDeviceLink,
        })
      );
    }
  }

  let lastFilteredVzpRows = [];

  const vzpCategorySelect = document.getElementById("vzp-category");
  const vzpTabButtons = [...document.querySelectorAll(".vzp-tab[data-vzp-category]")];
  const searchInput = document.getElementById("vzp-search");
  const zeroCheckbox = document.getElementById("vzp-zero-only");
  const vzpExportBtn = document.getElementById("vzp-export-csv");

  function selectVzpCategory(cat, opts = {}) {
    activeVzpCategory = cat;
    const vzpPanel = document.getElementById("vzp-catalog-panel");
    for (const tab of vzpTabButtons) {
      const selected = tab.getAttribute("data-vzp-category") === cat;
      tab.setAttribute("aria-selected", selected ? "true" : "false");
      tab.setAttribute("tabindex", selected ? "0" : "-1");
      if (selected && vzpPanel && tab.id) {
        vzpPanel.setAttribute("aria-labelledby", tab.id);
      }
    }
    if (vzpCategorySelect) vzpCategorySelect.value = cat;
    renderVzpRows();
    if (opts.syncUrl) {
      replacePageUrl((params) =>
        encodeDeviceFilterUrlParams(params, { category: cat, locale: LOCALE })
      );
    }
    if (opts.reveal) revealTablist(document.querySelector(".category-tabs"));
    if (opts.announce) {
      const noun = VZP_CATEGORY_NOUNS[cat] || cat;
      announceStatus(
        IS_EN ? `Showing VZP category: ${noun}.` : `Zobrazena kategorie VZP: ${noun}.`
      );
    }
  }

  if (vzpTabButtons.length > 0) {
    vzpTabButtons.forEach((tab, idx) => {
      tab.addEventListener("click", () => {
        selectVzpCategory(tab.getAttribute("data-vzp-category") || "cgm_sensor", {
          announce: true,
          reveal: true,
          syncUrl: true,
        });
      });
      tab.addEventListener("keydown", (e) => {
        let nextIdx = null;
        if (e.key === "ArrowRight") nextIdx = (idx + 1) % vzpTabButtons.length;
        else if (e.key === "ArrowLeft")
          nextIdx = (idx - 1 + vzpTabButtons.length) % vzpTabButtons.length;
        else if (e.key === "Home") nextIdx = 0;
        else if (e.key === "End") nextIdx = vzpTabButtons.length - 1;
        if (nextIdx === null) return;
        e.preventDefault();
        const nextTab = vzpTabButtons[nextIdx];
        selectVzpCategory(nextTab.getAttribute("data-vzp-category") || "cgm_sensor", {
          announce: true,
          reveal: true,
          syncUrl: true,
        });
        nextTab.focus({ preventScroll: true });
      });
    });
  }
  if (vzpCategorySelect) {
    vzpCategorySelect.addEventListener("change", () =>
      selectVzpCategory(vzpCategorySelect.value, { syncUrl: true })
    );
  }
  if (searchInput) searchInput.addEventListener("input", renderVzpRows);
  if (zeroCheckbox) zeroCheckbox.addEventListener("change", renderVzpRows);
  const vzpResetBtn = document.getElementById("vzp-reset-filters");
  if (vzpResetBtn) {
    vzpResetBtn.addEventListener("click", () => {
      if (searchInput) searchInput.value = "";
      if (zeroCheckbox) zeroCheckbox.checked = false;
      renderVzpRows();
      if (searchInput) searchInput.focus();
    });
  }
  if (vzpExportBtn) {
    vzpExportBtn.addEventListener("click", () => {
      if (!lastFilteredVzpRows.length) return;
      const cat = getActiveVzpCategory() || "vzp";
      downloadCsv(
        `t1d-vzp-${cat}.csv`,
        [
          { key: "vzp_code", label: "vzp_code" },
          { key: "name", label: "name" },
          { key: "supplement", label: "supplement" },
          { key: "manufacturer_name", label: "manufacturer_name" },
          { key: "reimbursement_group", label: "reimbursement_group" },
          { key: "pack_size", label: "pack_size" },
          { key: "reimbursement_czk", label: "reimbursement_czk" },
          { key: "max_copay_czk", label: "max_copay_czk" },
          { key: "annual_uhs_limit_czk", label: "annual_uhs_limit_czk" },
        ],
        lastFilteredVzpRows
      );
      announceStatus(
        IS_EN
          ? `Exported ${lastFilteredVzpRows.length} VZP rows to CSV.`
          : `Exportováno ${lastFilteredVzpRows.length} položek VZP do CSV.`
      );
    });
  }

  for (const btn of document.querySelectorAll("#senzory-vzp th button[data-sort]")) {
    btn.addEventListener("click", () => {
      const key = btn.getAttribute("data-sort") || "name";
      vzpSort =
        vzpSort.key === key
          ? { key, dir: vzpSort.dir === "asc" ? "desc" : "asc" }
          : { key, dir: key.endsWith("_czk") ? "desc" : "asc" };
      renderVzpRows();
    });
  }

  // The address may name a category, one device or a comparison; read it once the codes are known.
  function showRows(rows) {
    allVzpRows = rows;
    vzpLoaded = true;
    const validCodes = new Set(allVzpRows.map((r) => r.vzp_code).filter(Boolean));
    const searchParams = new URLSearchParams(window.location.search);
    const urlDev = parseDeviceUrlState(searchParams, validCodes);
    const urlFilters = decodeDeviceFilterUrlParams(searchParams, { validSensors: validCodes });
    vzpFocusedCode = urlDev.focusedCode;
    vzpCompareCodes = urlDev.compareCodes;
    let targetCat = urlFilters.category || urlDev.category;
    if (!targetCat && vzpFocusedCode) {
      const matchedDev = allVzpRows.find((r) => r.vzp_code === vzpFocusedCode);
      if (
        matchedDev &&
        ["cgm_sensor", "cgm_transmitter_receiver", "insulin_pump"].includes(matchedDev.category)
      ) {
        targetCat = matchedDev.category;
      }
    }
    if (targetCat && targetCat !== activeVzpCategory) {
      selectVzpCategory(targetCat, { announce: false, reveal: false });
    } else {
      renderVzpRows();
    }
    renderVzpCompare();
    return { focusedCode: vzpFocusedCode };
  }

  function setChangelogRows(rows) {
    allVzpChangelogRows = rows;
    renderVzpCompare();
  }

  return { showRows, setChangelogRows, getActiveVzpCategory };
}
