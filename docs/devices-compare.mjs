// Side-by-side factual comparison (up to 3 VZP Group 05 devices) and shareable URL state (?kod= / ?srovnat=).
// Purely factual VZP PZT & Act No. 288/2025 Sb. data: strictly insurer-neutral, brand-neutral, zero rankings.
// Strict CSP-safe DOM APIs only (createElement, textContent, replaceChildren).
import { COVERAGE_CATEGORY_LABELS } from "./coverage-logic.mjs";
import { deviceNoticeNode } from "./device-notices.mjs";
import {
  fmtCzk,
  formatVzpChangelogEntry,
  formatVzpTableDisplay,
  UHS_ANNUAL_LIMITS_2026,
} from "./explorer-logic.mjs";

export const MAX_COMPARE_DEVICES = 3;

const VZP_CODE_RE = /^\d{7}$/;
const TAB_CATEGORIES = new Set(["cgm_sensor", "cgm_transmitter_receiver", "insulin_pump"]);

const PRESCRIBER_LABELS = {
  cs: {
    DIA: "diabetolog (DIA)",
    INT: "internista (INT)",
    PRL: "praktický lékař (PRL)",
    J4: "dětský diabetolog (J4)",
  },
  en: {
    DIA: "diabetologist (DIA)",
    INT: "internist (INT)",
    PRL: "GP (PRL)",
    J4: "pediatric diabetologist (J4)",
  },
};

const CHANGELOG_FIELD_LABELS = {
  cs: {
    reimbursement_czk: "Úhrada VZP",
    max_copay_czk: "Max. doplatek",
    max_price_czk: "Max. cena",
    reimbursement_group: "ÚHS",
  },
  en: {
    reimbursement_czk: "Reimbursement",
    max_copay_czk: "Max copay",
    max_price_czk: "Max price",
    reimbursement_group: "UHS group",
  },
};

export function isValidVzpCode(raw) {
  return VZP_CODE_RE.test(String(raw ?? "").trim());
}

/**
 * Parses ?kod= / ?code=, ?srovnat= / ?compare=, and ?kat= / ?cat= from URLSearchParams.
 * Accepts both Czech and English aliases on either locale page and caps comparisons at 3.
 */
export function parseDeviceUrlState(params, validCodes = null) {
  const hasCode = (c) => isValidVzpCode(c) && (!validCodes || validCodes.has(c));
  const rawCode = (params.get("kod") || params.get("code") || "").trim();
  const focusedCode = hasCode(rawCode) ? rawCode : "";

  const rawCompare = (params.get("srovnat") || params.get("compare") || "").trim();
  const compareCodes = [];
  if (rawCompare) {
    for (const part of rawCompare.split(",")) {
      const c = part.trim();
      if (hasCode(c) && !compareCodes.includes(c)) {
        compareCodes.push(c);
        if (compareCodes.length >= MAX_COMPARE_DEVICES) break;
      }
    }
  }
  if (focusedCode && compareCodes.length === 0) {
    compareCodes.push(focusedCode);
  }

  const rawCat = (params.get("kat") || params.get("cat") || "").trim();
  const category = TAB_CATEGORIES.has(rawCat) ? rawCat : "";
  return { focusedCode, compareCodes, category };
}

/**
 * Updates URLSearchParams in place with localized keys (?kod= / ?srovnat= on CS; ?code= / ?compare= on EN)
 * without touching unrelated parameters such as ?senzor= or ?kat=.
 */
export function writeDeviceUrlState(
  params,
  { focusedCode = "", compareCodes = [], locale = "cs" } = {}
) {
  const isEn = locale === "en";
  const codeKey = isEn ? "code" : "kod";
  const otherCodeKey = isEn ? "kod" : "code";
  const compareKey = isEn ? "compare" : "srovnat";
  const otherCompareKey = isEn ? "srovnat" : "compare";

  params.delete(otherCodeKey);
  params.delete(otherCompareKey);

  const cleanFocus = isValidVzpCode(focusedCode) ? String(focusedCode).trim() : "";
  const cleanCompare = [];
  for (const raw of compareCodes || []) {
    const c = String(raw ?? "").trim();
    if (isValidVzpCode(c) && !cleanCompare.includes(c)) {
      cleanCompare.push(c);
      if (cleanCompare.length >= MAX_COMPARE_DEVICES) break;
    }
  }

  if (cleanCompare.length >= 2) {
    params.set(compareKey, cleanCompare.join(","));
    if (cleanFocus) params.set(codeKey, cleanFocus);
    else params.delete(codeKey);
  } else if (cleanCompare.length === 1) {
    if (cleanFocus && cleanFocus === cleanCompare[0]) {
      params.set(codeKey, cleanFocus);
      params.delete(compareKey);
    } else {
      params.set(compareKey, cleanCompare[0]);
      params.delete(codeKey);
    }
  } else {
    params.delete(compareKey);
    if (cleanFocus) params.set(codeKey, cleanFocus);
    else params.delete(codeKey);
  }
}

/** Builds a clean absolute share URL for one VZP code or a comparison list. */
export function buildDeviceShareUrl(
  baseHref,
  { code = "", compareCodes = [], locale = "cs" } = {}
) {
  const u = new URL(baseHref);
  const cleanCode = isValidVzpCode(code) ? String(code).trim() : "";
  const cleanCompare = [];
  for (const raw of compareCodes || []) {
    const c = String(raw ?? "").trim();
    if (isValidVzpCode(c) && !cleanCompare.includes(c)) {
      cleanCompare.push(c);
      if (cleanCompare.length >= MAX_COMPARE_DEVICES) break;
    }
  }
  if (cleanCode) {
    writeDeviceUrlState(u.searchParams, {
      focusedCode: cleanCode,
      compareCodes: [cleanCode],
      locale,
    });
  } else if (cleanCompare.length === 1) {
    writeDeviceUrlState(u.searchParams, {
      focusedCode: cleanCompare[0],
      compareCodes: cleanCompare,
      locale,
    });
  } else {
    writeDeviceUrlState(u.searchParams, {
      focusedCode: "",
      compareCodes: cleanCompare,
      locale,
    });
  }
  return u.toString();
}

/** Pure toggle helper enforcing the 3-device comparison cap. */
export function toggleCompareCode(currentCodes, code, max = MAX_COMPARE_DEVICES) {
  const clean = String(code ?? "").trim();
  const base = Array.isArray(currentCodes) ? [...currentCodes] : [];
  if (!isValidVzpCode(clean)) {
    return { codes: base, changed: false, action: "invalid", limitReached: false };
  }
  if (base.includes(clean)) {
    return {
      codes: base.filter((c) => c !== clean),
      changed: true,
      action: "removed",
      limitReached: false,
    };
  }
  if (base.length >= max) {
    return { codes: base, changed: false, action: "limit", limitReached: true };
  }
  return {
    codes: [...base, clean],
    changed: true,
    action: "added",
    limitReached: false,
  };
}

/** Returns all tracked monthly changelog entries for an exact 7-digit VZP code, newest first. */
export function matchDeviceChangelog(vzpCode, changelogRows) {
  const clean = String(vzpCode ?? "").trim();
  if (!isValidVzpCode(clean) || !Array.isArray(changelogRows)) return [];
  return changelogRows
    .filter((r) => String(r?.vzp_code ?? "").trim() === clean)
    .sort((a, b) => {
      const verDiff = Number(b.current_version ?? 0) - Number(a.current_version ?? 0);
      if (verDiff !== 0) return verDiff;
      return String(b.effective_date ?? "").localeCompare(String(a.effective_date ?? ""));
    });
}

function formatPrescribers(raw, isEn) {
  const map = isEn ? PRESCRIBER_LABELS.en : PRESCRIBER_LABELS.cs;
  const codes = String(raw ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (codes.length === 0) return "";
  return codes.map((c) => map[c] || c).join(", ");
}

function describeCategoryAndGroup(row, isEn) {
  const lang = isEn ? "en" : "cs";
  const catBase = COVERAGE_CATEGORY_LABELS[lang][row.category] || row.category || "-";
  const group = row.reimbursement_group || "";
  let subtype = "";
  if (group === "05.02.05.01") {
    subtype = isEn ? "real-time CGM (rtCGM)" : "plnohodnotné rtCGM";
  } else if (group === "05.02.04.02") {
    subtype = isEn ? "basic CGM / FGM (isCGM)" : "základní CGM / FGM (isCGM)";
  } else if (group === "05.03.03.04") {
    subtype = isEn
      ? "patch pump (annual all-inclusive lump sum)"
      : "náplasťová pumpa (roční paušál vč. spotřebního materiálu)";
  } else if (/^05\.03\.03\.0[1-3]$/.test(group)) {
    const months = row.period_months || 48;
    subtype = isEn
      ? "tubed pump (" + months + "-month pump body)"
      : "hadičková pumpa (tělo na " + months + " měsíců)";
  }
  const parts = [catBase];
  if (group) parts.push((isEn ? "UHS " : "ÚHS ") + group);
  if (subtype) parts.push(subtype);
  return parts.join(" · ");
}

function describeReimbursement(row, isEn) {
  const locale = isEn ? "en" : "cs";
  if (row.reimbursement_czk === null || row.reimbursement_czk === undefined) return "-";
  const parts = [fmtCzk(row.reimbursement_czk, locale)];
  if (row.pack_size && row.pack_size > 1) {
    const unitPlural = isEn ? "pcs" : row.unit || "ks";
    const unitSingle = isEn ? "pc" : row.unit || "ks";
    const packText = isEn
      ? "pack of " + row.pack_size + " " + unitPlural
      : "balení " + row.pack_size + " " + unitPlural;
    const unitText =
      row.unit_reimbursement_czk !== null && row.unit_reimbursement_czk !== undefined
        ? " (" + fmtCzk(row.unit_reimbursement_czk, locale) + " / " + unitSingle + ")"
        : "";
    parts.push(packText + unitText);
  }
  if (row.reimbursement_tier2_czk !== null && row.reimbursement_tier2_czk !== undefined) {
    const tierLabel =
      row.reimbursement_group === "05.03.03.04"
        ? isEn
          ? "years 2–4: " + fmtCzk(row.reimbursement_tier2_czk, locale) + "/yr"
          : "2.–4. rok: " + fmtCzk(row.reimbursement_tier2_czk, locale) + "/rok"
        : isEn
          ? "tier 2: " + fmtCzk(row.reimbursement_tier2_czk, locale)
          : "2. pásmo úhrady: " + fmtCzk(row.reimbursement_tier2_czk, locale);
    parts.push(tierLabel);
  }
  return parts.join(" · ");
}

function describePriceAndCopay(row, isEn) {
  const locale = isEn ? "en" : "cs";
  const hasPrice = row.max_price_czk !== null && row.max_price_czk !== undefined;
  const hasCopay = row.max_copay_czk !== null && row.max_copay_czk !== undefined;
  if (!hasPrice && !hasCopay) return "-";
  const parts = [];
  if (hasCopay) {
    let copayStr = (isEn ? "max copay " : "max. doplatek ") + fmtCzk(row.max_copay_czk, locale);
    if (
      row.pack_size &&
      row.pack_size > 1 &&
      row.unit_max_copay_czk !== null &&
      row.unit_max_copay_czk !== undefined &&
      row.max_copay_czk > 0
    ) {
      const unitSingle = isEn ? "pc" : row.unit || "ks";
      copayStr += " (" + fmtCzk(row.unit_max_copay_czk, locale) + " / " + unitSingle + ")";
    }
    parts.push(copayStr);
  }
  if (hasPrice) {
    parts.push((isEn ? "max price " : "max. cena ") + fmtCzk(row.max_price_czk, locale));
  }
  return parts.join(" · ");
}

function describeCapAndStrips(row, isEn) {
  const locale = isEn ? "en" : "cs";
  const group = row.reimbursement_group || "";
  if (row.category === "cgm_sensor" || row.category === "cgm_transmitter_receiver") {
    if (group === "05.02.05.01") {
      const cap = fmtCzk(UHS_ANNUAL_LIMITS_2026["05.02.05.01"], locale);
      const lower = fmtCzk(UHS_ANNUAL_LIMITS_2026["05.02.05.01_lower"], locale);
      return isEn
        ? cap +
            "/yr incl. VAT (T1D, rows 7–10; " +
            lower +
            " non-T1D, rows 11–14); no T1D test-strip reduction (1,500 adult / 2,500 pediatric strips/yr; Act No. 288/2025 Sb.)"
        : cap +
            " / rok s DPH (T1D, ř. 7–10; " +
            lower +
            " mimo T1D, ř. 11–14); bez krácení testovacích proužků pro T1D (1 500 dosp. / 2 500 děti ks/rok; zákon č. 288/2025 Sb.)";
    }
    if (group === "05.02.04.02") {
      const cap = fmtCzk(UHS_ANNUAL_LIMITS_2026["05.02.04.02"], locale);
      return isEn
        ? cap +
            "/yr incl. VAT (shared cap); reduces T1D test strips to 100/yr (adults 19+) and 300/yr (children up to 18; Act No. 288/2025 Sb.)"
        : cap +
            " / rok s DPH (sdružený limit); krátí testovací proužky u T1D na 100 ks/rok (dospělí 19+) a 300 ks/rok (děti do 18 let; zákon č. 288/2025 Sb.)";
    }
    if (row.annual_uhs_limit_czk) {
      return fmtCzk(row.annual_uhs_limit_czk, locale) + (isEn ? "/yr" : " / rok");
    }
  }
  if (row.category === "insulin_pump") {
    if (group === "05.03.03.04") {
      return isEn
        ? "Annual renewal within 48-month cycle (year 1 + years 2–4 separately incl. consumables)"
        : "Roční obnova v 48měsíčním cyklu (1. rok + 2.–4. rok zvlášť vč. spotřebního materiálu)";
    }
    const months = row.period_months || 48;
    return isEn
      ? "1 per " + months + " mo. (pump body; infusion sets and reservoirs covered separately)"
      : "1× / " + months + " měs. (tělo pumpy; infuzní sety a zásobníky se hradí zvlášť)";
  }
  if (row.quantity_limit && row.period_months) {
    const unit = isEn ? (row.unit === "ks" ? "pcs" : row.unit || "pcs") : row.unit || "ks";
    return row.quantity_limit + " " + unit + " / " + row.period_months + (isEn ? " mo." : " měs.");
  }
  if (row.annual_uhs_limit_czk) {
    return fmtCzk(row.annual_uhs_limit_czk, locale) + (isEn ? "/yr" : " / rok");
  }
  return "-";
}

function describePriorAuth(row, isEn) {
  const parts = [];
  const group = row.reimbursement_group || "";
  if (row.approval_flag === "Z") {
    if (group === "05.03.03.04" || row.prescription_limit_tier2) {
      parts.push(
        isEn
          ? "LIM1 = Z and LIM2 = Z (insurer medical-reviewer prior authorization at start and annual renewals)"
          : "LIM1 = Z i LIM2 = Z (souhlas revizního lékaře při zahájení i ročních obnovách)"
      );
    } else {
      parts.push(
        isEn
          ? "LIM1 = Z (requires insurer medical-reviewer prior authorization)"
          : "LIM1 = Z (vyžaduje souhlas revizního lékaře)"
      );
    }
  } else if (row.category === "cgm_sensor" || row.category === "cgm_transmitter_receiver") {
    if (group === "05.02.05.01") {
      parts.push(
        isEn
          ? "Group signal code (LIM1 = Z): adult T1D needs initial prior authorization; continuation and pediatric/pregnant T1D need none"
          : "Signální kód skupiny (LIM1 = Z): dospělí s T1D první preskripce se souhlasem RL; pokračování a děti/těhotné s T1D bez RL"
      );
    } else if (group === "05.02.04.02") {
      parts.push(
        isEn
          ? "Group signal code: no prior authorization for T1D (non-T1D requires review after month 8)"
          : "Signální kód skupiny: pro T1D bez souhlasu RL (mimo T1D po 8. měsíci se souhlasem RL)"
      );
    }
  }
  const presc = formatPrescribers(row.prescription_limit, isEn);
  if (presc) {
    parts.push((isEn ? "Prescriber: " : "Předepisuje: ") + presc);
  }
  return parts.length > 0 ? parts.join(" · ") : "-";
}

function describeChangelogEntries(row, changelogRows, isEn) {
  const locale = isEn ? "en" : "cs";
  const matches = matchDeviceChangelog(row.vzp_code, changelogRows);
  if (matches.length === 0) {
    return [
      isEn
        ? "No recorded change in tracked editions"
        : "Bez zaznamenané změny ve sledovaných vydáních",
    ];
  }
  const fieldMap = isEn ? CHANGELOG_FIELD_LABELS.en : CHANGELOG_FIELD_LABELS.cs;
  return matches.map((entry) => {
    const fmt = formatVzpChangelogEntry(entry, locale);
    const niceDetail = fmt.detail.replace(
      /^(reimbursement_czk|max_copay_czk|max_price_czk|reimbursement_group):/,
      (_, k) => (fieldMap[k] || k) + ":"
    );
    return (
      fmt.versionRange + " (" + fmt.effectiveDate + "): " + fmt.changeLabel + " · " + niceDetail
    );
  });
}

/** Builds purely factual comparison table rows for 1 to 3 VZP Group 05 devices. */
export function buildDeviceComparisonRows(devices, changelogRows = [], locale = "cs") {
  const isEn = locale === "en";
  const list = Array.isArray(devices) ? devices.slice(0, MAX_COMPARE_DEVICES) : [];
  return [
    {
      key: "vzp_code",
      label: isEn ? "VZP code" : "Kód VZP",
      isCode: true,
      values: list.map((d) =>
        d.effective_date
          ? d.vzp_code + (isEn ? " (effective " : " (platnost od ") + d.effective_date + ")"
          : d.vzp_code
      ),
    },
    {
      key: "manufacturer",
      label: isEn ? "Manufacturer / distributor" : "Výrobce / distributor",
      values: list.map((d) => {
        const primary = d.manufacturer_name || d.distributor || d.manufacturer || "-";
        if (d.distributor && d.manufacturer_name && d.distributor !== d.manufacturer_name) {
          return primary + " (" + d.distributor + ")";
        }
        return primary;
      }),
    },
    {
      key: "category_uhs",
      label: isEn ? "Category & UHS group" : "Kategorie a skupina ÚHS",
      values: list.map((d) => describeCategoryAndGroup(d, isEn)),
    },
    {
      key: "reimbursement",
      label: isEn ? "Statutory reimbursement & pack" : "Úhrada VZP a balení",
      values: list.map((d) => describeReimbursement(d, isEn)),
    },
    {
      key: "price_copay",
      label: isEn ? "Upper-bound copay & price" : "Horní odhad doplatku a cena",
      values: list.map((d) => describePriceAndCopay(d, isEn)),
    },
    {
      key: "cap_strips",
      label: isEn ? "Annual cap, cycle & test strips" : "Roční limit ÚHS, cyklus a proužky",
      values: list.map((d) => describeCapAndStrips(d, isEn)),
    },
    {
      key: "prior_auth",
      label: isEn ? "Prior authorization & prescriber" : "Revizní lékař a preskripce",
      values: list.map((d) => describePriorAuth(d, isEn)),
    },
    {
      key: "changelog",
      label: isEn ? "VZP changelog history" : "Historie změn VZP",
      isList: true,
      values: list.map((d) => describeChangelogEntries(d, changelogRows, isEn)),
    },
  ];
}

/**
 * Renders the bare-hairline editorial comparison tray inside `container` using strict CSP-safe DOM APIs.
 * Returns true when rendered, false when empty/hidden.
 */
export function renderDeviceCompareTray({
  container,
  devices,
  changelogRows = [],
  locale = "cs",
  onRemove,
  onClear,
  onCopyCompareLink,
  onSelectForCalc,
}) {
  if (!container) return false;
  const list = Array.isArray(devices) ? devices.slice(0, MAX_COMPARE_DEVICES) : [];
  if (list.length === 0) {
    container.hidden = true;
    container.replaceChildren();
    return false;
  }

  const isEn = locale === "en";
  container.hidden = false;

  const head = document.createElement("div");
  head.className = "vzp-compare-head";

  const titleWrap = document.createElement("div");
  titleWrap.className = "vzp-compare-title-wrap";
  const title = document.createElement("strong");
  title.className = "vzp-compare-title";
  title.textContent =
    list.length === 1
      ? isEn
        ? "Selected VZP device (1/3)"
        : "Vybraná pomůcka VZP (1/3)"
      : isEn
        ? "Side-by-side VZP comparison (" + list.length + "/" + MAX_COMPARE_DEVICES + ")"
        : "Srovnání pomůcek VZP (" + list.length + "/" + MAX_COMPARE_DEVICES + ")";
  titleWrap.appendChild(title);

  if (list.length >= MAX_COMPARE_DEVICES) {
    const capNote = document.createElement("span");
    capNote.className = "vzp-compare-limit";
    capNote.textContent = isEn
      ? "Maximum of 3 devices reached. Remove one to add another."
      : "Vybrány 3 ze 3 pomůcek. Pro přidání další jednu odeberte.";
    titleWrap.appendChild(capNote);
  }

  const headActions = document.createElement("div");
  headActions.className = "vzp-compare-actions";

  const copyBtn = document.createElement("button");
  copyBtn.type = "button";
  copyBtn.className = "district-action-btn vzp-compare-copy-btn";
  copyBtn.textContent =
    list.length === 1
      ? isEn
        ? "Copy device link"
        : "Kopírovat odkaz"
      : isEn
        ? "Copy comparison link"
        : "Kopírovat odkaz na srovnání";
  copyBtn.addEventListener("click", () => {
    if (typeof onCopyCompareLink === "function") onCopyCompareLink(copyBtn);
  });

  const clearBtn = document.createElement("button");
  clearBtn.type = "button";
  clearBtn.className = "reset-filter-btn";
  clearBtn.textContent = isEn ? "Clear" : "Vymazat";
  clearBtn.addEventListener("click", () => {
    if (typeof onClear === "function") onClear();
  });

  headActions.append(copyBtn, clearBtn);
  head.append(titleWrap, headActions);

  const scrollWrap = document.createElement("div");
  scrollWrap.className = "district-compare-scroll vzp-compare-scroll";

  const table = document.createElement("table");
  table.className = "district-compare-table vzp-compare-table";

  const thead = document.createElement("thead");
  const hr = document.createElement("tr");
  const thLabel = document.createElement("th");
  thLabel.scope = "col";
  thLabel.textContent = isEn ? "Parameter" : "Parametr";
  hr.appendChild(thLabel);

  for (const d of list) {
    const th = document.createElement("th");
    th.scope = "col";
    const display = formatVzpTableDisplay(d, locale);
    const colHead = document.createElement("div");
    colHead.className = "vzp-compare-col-head";

    const nameBlock = document.createElement("div");
    nameBlock.className = "vzp-compare-col-title";
    const strongName = document.createElement("strong");
    strongName.textContent = display.name;
    nameBlock.appendChild(strongName);
    const notice = deviceNoticeNode(d.vzp_code, locale);
    if (notice) nameBlock.appendChild(notice);
    if (d.category === "cgm_sensor" && typeof onSelectForCalc === "function") {
      const calcLink = document.createElement("button");
      calcLink.type = "button";
      calcLink.className = "row-calc-btn";
      calcLink.textContent = isEn ? "Open in calculator →" : "Do kalkulačky →";
      calcLink.addEventListener("click", () => onSelectForCalc(d.vzp_code));
      nameBlock.appendChild(calcLink);
    }

    const rmBtn = document.createElement("button");
    rmBtn.type = "button";
    rmBtn.className = "compare-col-rm";
    rmBtn.setAttribute(
      "aria-label",
      isEn
        ? "Remove " + display.name + " from comparison"
        : "Odebrat " + display.name + " ze srovnání"
    );
    rmBtn.textContent = "×";
    rmBtn.addEventListener("click", () => {
      if (typeof onRemove === "function") onRemove(d.vzp_code);
    });

    colHead.append(nameBlock, rmBtn);
    th.appendChild(colHead);
    hr.appendChild(th);
  }
  thead.appendChild(hr);

  const SHARED_PROSE_KEYS = new Set(["cap_strips", "prior_auth"]);
  const tbody = document.createElement("tbody");
  const specRows = buildDeviceComparisonRows(list, changelogRows, locale);
  for (const row of specRows) {
    const tr = document.createElement("tr");
    const th = document.createElement("th");
    th.scope = "row";
    th.textContent = row.label;
    tr.appendChild(th);

    const canCollapseShared =
      list.length >= 2 &&
      SHARED_PROSE_KEYS.has(row.key) &&
      row.values.every((v) => typeof v === "string" && v === row.values[0] && v !== "-");

    if (canCollapseShared) {
      const td = document.createElement("td");
      td.setAttribute("colspan", String(list.length));
      td.className = "vzp-compare-shared";
      const badge = document.createElement("span");
      badge.className = "vzp-compare-shared-label";
      badge.textContent = isEn ? "Same for all selected: " : "Stejné pro všechny vybrané: ";
      td.append(badge, document.createTextNode(String(row.values[0])));
      tr.appendChild(td);
      tbody.appendChild(tr);
      continue;
    }

    for (const val of row.values) {
      const td = document.createElement("td");
      if (row.isCode) {
        const codeStr = String(val);
        const spaceIdx = codeStr.indexOf(" ");
        const codeEl = document.createElement("code");
        if (spaceIdx > 0) {
          codeEl.textContent = codeStr.slice(0, spaceIdx);
          const metaSpan = document.createElement("span");
          metaSpan.className = "cell-sub";
          metaSpan.textContent = codeStr.slice(spaceIdx + 1);
          td.append(codeEl, metaSpan);
        } else {
          codeEl.textContent = codeStr;
          td.appendChild(codeEl);
        }
      } else if (row.isList && Array.isArray(val)) {
        if (val.length === 1) {
          td.textContent = val[0];
        } else {
          const ul = document.createElement("ul");
          ul.className = "vzp-compare-history-list";
          for (const item of val) {
            const li = document.createElement("li");
            li.textContent = item;
            ul.appendChild(li);
          }
          td.appendChild(ul);
        }
      } else {
        td.textContent = String(val);
      }
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }

  table.append(thead, tbody);
  scrollWrap.appendChild(table);

  const note = document.createElement("p");
  note.className = "vzp-compare-note";
  note.textContent = isEn
    ? "Factual comparison from the VZP ČR Group 05 catalog (no rankings or recommendations). Statutory limits apply uniformly across all 7 Czech public health insurers; verify coverage with your diabetologist and insurer."
    : "Faktické srovnání z číselníku VZP ČR (skupina 05) bez žebříčků a doporučení. Zákonné limity platí shodně u všech 7 zdravotních pojišťoven; konkrétní nárok ověřte u svého diabetologa a pojišťovny.";

  container.replaceChildren(head, scrollWrap, note);
  return true;
}
