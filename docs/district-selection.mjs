// The chosen district: detail panel, phone sheet, pins, share link, print profile and the view
// switch. `state` belongs to district-explorer.mjs and is changed here in place.
import {
  isDistrictSheetOpen,
  openDistrictSheet,
  renderDistrictDetailContent,
  updateDistrictSheetBody,
} from "./districts-detail.mjs";
import { formatExactDistrictPct, translateRegionName } from "./explorer-logic.mjs";
import { buildDistrictShareUrl, encodeDistrictUrlParams, replacePageUrl } from "./page-url.mjs";
import { openDistrictPrintProfile } from "./print-profile.mjs";
import { announceStatus, copyTextWithFallback, IS_EN, LOCALE, ROOT_PREFIX } from "./page-env.mjs";

// The cohort is a two-option radio switch (#district-cohort fieldset), not a select.
export function getActiveDistrictCohort() {
  const checked = document.querySelector('input[name="district-cohort"]:checked');
  return checked && checked.value ? checked.value : "youth_0_19_insulin_only";
}

export function setDistrictViewMode(mode, { announce = false } = {}) {
  const safe = mode === "detail" ? "detail" : "table";
  const workspace = document.getElementById("district-workspace");
  if (workspace) workspace.setAttribute("data-district-view", safe);
  for (const btn of document.querySelectorAll(".district-view-btn[data-district-view]")) {
    const selected = btn.getAttribute("data-district-view") === safe;
    btn.setAttribute("aria-selected", selected ? "true" : "false");
    btn.setAttribute("tabindex", selected ? "0" : "-1");
  }
  if (announce) {
    announceStatus(
      safe === "detail"
        ? IS_EN
          ? "Showing district detail split view."
          : "Zobrazen detail okresu vedle seznamu."
        : IS_EN
          ? "Showing full 77-district table."
          : "Zobrazena celá tabulka 77 okresů."
    );
  }
}

export function createDistrictSelection(state) {
  const districtCopyLinkTimerRef = { id: null };

  function syncDistrictUrl(code) {
    replacePageUrl((params) => {
      encodeDistrictUrlParams(params, {
        district: code,
        cohort: getActiveDistrictCohort(),
        locale: LOCALE,
      });
    });
  }

  function copyDistrictShareLink(code, btnEl) {
    if (!code) return;
    const regionEl = document.getElementById("district-region");
    const urlText = buildDistrictShareUrl(window.location.href, {
      district: code,
      cohort: getActiveDistrictCohort(),
      region: regionEl && regionEl.value ? regionEl.value : "",
      locale: LOCALE,
    });
    copyTextWithFallback(urlText, {
      btnEl,
      baseLabel: IS_EN ? "Copy link" : "Zkopírovat odkaz",
      statusMsg: IS_EN
        ? `Link to district ${code} copied.`
        : `Odkaz na okres ${code} zkopírován do schránky.`,
      promptLabel: IS_EN ? "Copy district link:" : "Zkopírujte odkaz na okres:",
      timerRef: districtCopyLinkTimerRef,
    });
  }

  function buildSelectedDistrictNode(code, { hideHeading = false } = {}) {
    const cohort = getActiveDistrictCohort();
    const allCohortRows = state.rows.filter((r) => r.cohort === cohort);
    const row = allCohortRows.find((r) => r.district_code === code) || null;
    return {
      row,
      content: renderDistrictDetailContent({
        row,
        allCohortRows,
        benchmark: state.benchmarks.get(cohort) || null,
        czRates: state.czRates,
        commutingYear: state.commutingYear,
        commutingBenchmarks: state.commutingBenchmarks,
        pinnedCodes: state.pinnedCodes,
        isEn: IS_EN,
        locale: LOCALE,
        formatExactDistrictPct,
        translateRegionName,
        onCopyLink: copyDistrictShareLink,
        onTogglePin: (pinCode) => {
          if (state.pinnedCodes.includes(pinCode)) {
            state.pinnedCodes = state.pinnedCodes.filter((c) => c !== pinCode);
          } else if (state.pinnedCodes.length < 3) {
            state.pinnedCodes = [...state.pinnedCodes, pinCode];
          }
          renderDistrictDetailSurfaces();
        },
        onClearPins: () => {
          state.pinnedCodes = [];
          renderDistrictDetailSurfaces();
        },
        onSelectDistrict: (targetCode) => {
          selectDistrictCode(targetCode, {
            syncUrl: true,
            openSheetIfMobile: isDistrictSheetOpen(),
          });
        },
        onPrintProfile: async (targetCode, btnEl) => {
          if (!targetCode || !btnEl || btnEl.disabled) return;
          const orig = btnEl.textContent;
          btnEl.disabled = true;
          btnEl.textContent = IS_EN ? "Preparing…" : "Připravuji…";
          try {
            await openDistrictPrintProfile({
              districtCode: targetCode,
              rootPrefix: ROOT_PREFIX,
              locale: LOCALE,
              ndrDistrictRows: state.rows,
              ndrTrendRows: state.trendRows,
              clinicDistrictRows: state.clinicRows,
              commutingRows: state.commutingRows,
              snapshotDate: state.snapshotDate,
              announceStatus,
            });
          } catch (err) {
            console.error(err);
            announceStatus(
              IS_EN
                ? "Could not prepare the printable district profile."
                : "Tiskový profil okresu se nepodařilo připravit."
            );
          } finally {
            btnEl.textContent = orig;
            btnEl.disabled = false;
          }
        },
        hideHeading,
      }),
    };
  }

  function renderDistrictDetailSurfaces() {
    const detailPanel = document.getElementById("district-detail-panel");
    if (detailPanel) {
      const { content } = buildSelectedDistrictNode(state.selectedCode, { hideHeading: false });
      detailPanel.replaceChildren(content);
    }
    const railEl = document.getElementById("district-rail");
    if (railEl) {
      for (const item of railEl.querySelectorAll(".district-rail-item")) {
        item.setAttribute(
          "aria-current",
          item.getAttribute("data-district-code") === state.selectedCode ? "true" : "false"
        );
      }
    }
    if (isDistrictSheetOpen()) {
      const { row, content } = buildSelectedDistrictNode(state.selectedCode, { hideHeading: true });
      updateDistrictSheetBody(row ? row.district_name || row.district_code : "", content);
    }
  }

  function openMobileDistrictInspector(code, triggerEl, { syncUrl = true } = {}) {
    state.selectedCode = code;
    if (syncUrl) syncDistrictUrl(code);
    const { row, content } = buildSelectedDistrictNode(code, { hideHeading: true });
    if (!row) return;
    openDistrictSheet({
      title: row.district_name || row.district_code,
      content,
      isEn: IS_EN,
      triggerEl,
      onClose: () => {
        syncDistrictUrl("");
      },
    });
  }

  function selectDistrictCode(
    code,
    { syncUrl = true, openSheetIfMobile = false, triggerEl = null } = {}
  ) {
    if (!code) return;
    state.selectedCode = code;
    if (syncUrl) syncDistrictUrl(code);
    if (openSheetIfMobile && window.matchMedia("(max-width: 767px)").matches) {
      openMobileDistrictInspector(code, triggerEl, { syncUrl: false });
      return;
    }
    renderDistrictDetailSurfaces();
  }

  return { renderDistrictDetailSurfaces, openMobileDistrictInspector, selectDistrictCode };
}
