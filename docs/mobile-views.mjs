// Mobile/tablet (< 960px) vertical list views for VZP catalog, VZP changelog, and SHA-256
// provenance, plus segmented Catalog/Calculator pane switching up to tablet portrait.
import { deviceNoticeNode } from "./device-notices.mjs";

export { renderDistrictMobileCards } from "./mobile-districts.mjs";

const SVG_NS = "http://www.w3.org/2000/svg";

function copyIconSvg() {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.5");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", "copy-code-icon");
  const r = document.createElementNS(SVG_NS, "rect");
  r.setAttribute("x", "5.5");
  r.setAttribute("y", "5.5");
  r.setAttribute("width", "8");
  r.setAttribute("height", "8");
  r.setAttribute("rx", "1.5");
  const p = document.createElementNS(SVG_NS, "path");
  p.setAttribute("d", "M3.5 10.5H3a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1h6.5a1 1 0 0 1 1 1v.5");
  svg.append(r, p);
  return svg;
}

export function renderVzpMobileCards({
  rows,
  container,
  isEn,
  locale,
  formatVzpTableDisplay,
  fmtCzk,
  formatVzpLimitOrTerm,
  onSelectForCalc,
  compareCodes = [],
  focusedCode = "",
  maxCompare = 3,
  onToggleCompare,
  onCopyDeviceLink,
  announceStatus,
}) {
  if (!container) return;
  container.replaceChildren();

  if (!rows.length) {
    const li = document.createElement("li");
    li.className = "mobile-empty-row";
    li.textContent = isEn
      ? "No items match the current filter."
      : "Žádná položka neodpovídá zadanému filtru.";
    container.appendChild(li);
    return;
  }

  for (const s of rows) {
    const li = document.createElement("li");
    const isFocused = Boolean(focusedCode && s.vzp_code === focusedCode);
    li.className = isFocused ? "vzp-card is-focused-device" : "vzp-card";
    if (s.vzp_code) li.setAttribute("data-vzp-code", s.vzp_code);
    const displayItem = formatVzpTableDisplay(s, locale);

    const head = document.createElement("div");
    head.className = "vzp-card-head";
    const titleWrap = document.createElement("div");
    titleWrap.className = "vzp-card-title-wrap";
    const title = document.createElement("strong");
    title.className = "vzp-card-name";
    title.textContent = displayItem.name;
    titleWrap.appendChild(title);
    if (displayItem.supplement) {
      const sub = document.createElement("span");
      sub.className = "cell-sub";
      sub.textContent = displayItem.supplement;
      titleWrap.appendChild(sub);
    }
    const notice = deviceNoticeNode(s.vzp_code, locale);
    if (notice) titleWrap.appendChild(notice);

    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "copy-code-btn";
    copyBtn.setAttribute(
      "aria-label",
      isEn ? `Copy VZP code ${s.vzp_code}` : `Kopírovat kód VZP ${s.vzp_code}`
    );
    const codeSpan = document.createElement("code");
    codeSpan.textContent = s.vzp_code;
    copyBtn.append(codeSpan, copyIconSvg());
    copyBtn.addEventListener("click", () => {
      const showCopied = () => {
        codeSpan.textContent = isEn ? "Copied" : "Zkopírováno";
        if (typeof announceStatus === "function") {
          announceStatus(
            isEn ? `VZP code ${s.vzp_code} copied.` : `Kód VZP ${s.vzp_code} zkopírován.`
          );
        }
        setTimeout(() => {
          codeSpan.textContent = s.vzp_code;
        }, 1400);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(s.vzp_code).then(showCopied).catch(showCopied);
      } else {
        showCopied();
      }
    });
    head.append(titleWrap, copyBtn);

    const meta = document.createElement("div");
    meta.className = "vzp-card-meta";
    const mfr = s.manufacturer_name || s.distributor || s.manufacturer || "-";
    const packPart =
      s.pack_size && s.pack_size > 1
        ? isEn
          ? ` · pack of ${s.pack_size} pcs`
          : ` · balení ${s.pack_size} ${s.unit || "ks"}`
        : "";
    const uhsCode = document.createElement("code");
    uhsCode.textContent = s.reimbursement_group || "-";
    meta.append(document.createTextNode(`${mfr} · `), uhsCode, document.createTextNode(packPart));

    const strip = document.createElement("div");
    strip.className = "vzp-metrics-strip";

    const unitLbl = isEn ? "pc" : s.unit || "ks";
    const reimbSub =
      s.pack_size && s.pack_size > 1 && s.unit_reimbursement_czk !== null
        ? `${fmtCzk(s.unit_reimbursement_czk, locale)} / ${unitLbl}`
        : "";
    const copaySub =
      s.pack_size && s.pack_size > 1 && s.unit_max_copay_czk !== null && s.max_copay_czk > 0
        ? `${fmtCzk(s.unit_max_copay_czk, locale)} / ${unitLbl}`
        : "";

    const cols = [
      {
        label: isEn ? "VZP cover" : "Úhrada VZP",
        val: fmtCzk(s.reimbursement_czk, locale),
        sub: reimbSub,
      },
      {
        label: isEn ? "Max copay" : "Max. doplatek",
        val: fmtCzk(s.max_copay_czk, locale),
        sub: copaySub,
      },
      {
        label: isEn ? "Limit" : "Limit",
        val: formatVzpLimitOrTerm(s, locale),
        sub: "",
      },
    ];
    for (const c of cols) {
      const cell = document.createElement("div");
      cell.className = "vzp-metric-cell";
      const lbl = document.createElement("span");
      lbl.className = "vzp-metric-label";
      lbl.textContent = c.label;
      const v = document.createElement("strong");
      v.className = "vzp-metric-val";
      v.textContent = c.val;
      cell.append(lbl, v);
      if (c.sub) {
        const sub = document.createElement("span");
        sub.className = "cell-sub";
        sub.textContent = c.sub;
        cell.appendChild(sub);
      }
      strip.appendChild(cell);
    }

    li.append(head, meta, strip);

    const actionsBar = document.createElement("div");
    actionsBar.className = "vzp-card-actions";
    if (s.category === "cgm_sensor") {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "row-calc-btn vzp-card-calc-btn";
      btn.textContent = isEn ? "Calculate annual cap →" : "Spočítat roční limit →";
      btn.addEventListener("click", () => {
        if (typeof onSelectForCalc === "function") onSelectForCalc(s.vzp_code);
      });
      actionsBar.appendChild(btn);
    }
    if (/^\d{7}$/.test(String(s.vzp_code || ""))) {
      const isCompared = compareCodes.includes(s.vzp_code);
      const atLimit = !isCompared && compareCodes.length >= maxCompare;
      const cmpBtn = document.createElement("button");
      cmpBtn.type = "button";
      cmpBtn.className = isCompared ? "vzp-card-action-btn is-active" : "vzp-card-action-btn";
      cmpBtn.setAttribute("data-compare-code", s.vzp_code);
      cmpBtn.setAttribute("aria-pressed", isCompared ? "true" : "false");
      cmpBtn.disabled = atLimit;
      if (atLimit) {
        cmpBtn.title = isEn
          ? "Up to 3 devices can be compared at once"
          : "Lze porovnat nejvýše 3 pomůcky najednou";
      }
      cmpBtn.textContent = isCompared
        ? isEn
          ? "Comparing"
          : "Ve srovnání"
        : isEn
          ? "+ Compare"
          : "+ Porovnat";
      cmpBtn.addEventListener("click", () => {
        if (typeof onToggleCompare === "function") onToggleCompare(s.vzp_code);
      });
      const linkBtn = document.createElement("button");
      linkBtn.type = "button";
      linkBtn.className = "vzp-card-action-btn";
      linkBtn.setAttribute("data-link-code", s.vzp_code);
      linkBtn.textContent = isEn ? "Link" : "Odkaz";
      linkBtn.addEventListener("click", () => {
        if (typeof onCopyDeviceLink === "function") onCopyDeviceLink(s.vzp_code, linkBtn);
      });
      actionsBar.append(cmpBtn, linkBtn);
    }
    if (actionsBar.childNodes.length > 0) li.appendChild(actionsBar);
    container.appendChild(li);
  }
}

export function renderChangelogMobileCards({
  rows,
  container,
  isEn,
  locale,
  formatVzpChangelogEntry,
  formatVzpTableDisplay,
  fieldLabelMap,
}) {
  if (!container) return;
  container.replaceChildren();
  if (!rows.length) {
    const li = document.createElement("li");
    li.className = "mobile-empty-row";
    li.textContent = isEn
      ? "No monthly changes recorded in watched categories yet."
      : "Zatím nebyly zaznamenány žádné měsíční změny ve sledovaných kategoriích.";
    container.appendChild(li);
    return;
  }

  for (const row of rows) {
    const fmt = formatVzpChangelogEntry(row, locale);
    const niceDetail = fmt.detail.replace(
      /^(reimbursement_czk|max_copay_czk|max_price_czk|reimbursement_group):/,
      (_, k) => `${fieldLabelMap[k] || k}:`
    );
    const li = document.createElement("li");
    li.className = "changelog-card";

    const head = document.createElement("div");
    head.className = "changelog-card-head";
    const meta = document.createElement("span");
    meta.className = "changelog-card-meta";
    meta.textContent = `${fmt.effectiveDate} · ${fmt.changeLabel} · ${fmt.categoryLabel}`;
    const ver = document.createElement("code");
    ver.textContent = fmt.versionRange;
    head.append(meta, ver);

    const title = document.createElement("div");
    title.className = "changelog-card-title";
    const displayName = formatVzpTableDisplay(row, locale).name;
    const nameStrong = document.createElement("strong");
    nameStrong.textContent = row.manufacturer_name
      ? `${displayName} (${row.manufacturer_name})`
      : displayName || "-";
    const code = document.createElement("code");
    code.textContent = row.vzp_code || "-";
    title.append(nameStrong, document.createTextNode(" "), code);

    const detail = document.createElement("div");
    detail.className = "changelog-card-detail";
    detail.textContent = `${niceDetail} · ${isEn ? "Cover" : "Úhrada"}: ${fmt.reimbursementText} · ${isEn ? "Max copay" : "Doplatek"}: ${fmt.copayText}`;

    li.append(head, title, detail);
    container.appendChild(li);
  }
}

export function renderProvenanceMobileCards({ entries, container, isEn, isSafeOfficialUrl }) {
  if (!container) return;
  container.replaceChildren();
  for (const entry of entries) {
    const li = document.createElement("li");
    li.className = "provenance-card";

    const head = document.createElement("div");
    head.className = "provenance-card-head";
    const idCode = document.createElement("code");
    idCode.textContent = entry.id;
    const mod = document.createElement("span");
    mod.className = "provenance-card-date";
    mod.textContent = entry.lastModified;
    head.append(idCode, mod);

    const meta = document.createElement("p");
    meta.className = "provenance-card-meta";
    meta.textContent = `${entry.publisher} · ${entry.license}`;

    const hashLine = document.createElement("p");
    hashLine.className = "provenance-card-hash";
    const hashLbl = document.createElement("span");
    hashLbl.textContent = "SHA-256: ";
    const hashCode = document.createElement("code");
    hashCode.textContent = entry.shaPrefix || "-";
    hashLine.append(hashLbl, hashCode);

    li.append(head, meta, hashLine);
    if (isSafeOfficialUrl(entry.url)) {
      const a = document.createElement("a");
      a.className = "provenance-card-link";
      a.href = entry.url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.textContent = isEn ? "Open official source file ↗" : "Otevřít oficiální soubor ↗";
      li.appendChild(a);
    }
    container.appendChild(li);
  }
}

// Switching a tab can shrink the page so the browser clamps the scroll and the
// reader lands mid-block; bring the tab row back to the top so the new content starts in view.
export function revealTablist(tablist) {
  if (!tablist) return;
  const bar = document.querySelector(".top-bar");
  const barBottom = bar ? bar.getBoundingClientRect().bottom : 0;
  const top = tablist.getBoundingClientRect().top;
  if (top >= barBottom && top <= window.innerHeight * 0.5) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  tablist.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
}

export function initDevicesPaneSwitcher({ isEn = false, announceStatus } = {}) {
  const workspace = document.querySelector(".devices-workspace");
  const buttons = [...document.querySelectorAll("[data-devices-pane]")];
  const tablist = document.querySelector(".devices-pane-switch");
  if (!workspace || buttons.length === 0) return null;

  const setPane = (pane, { announce = false, scrollTop = false, reveal = false } = {}) => {
    const safe = pane === "calculator" ? "calculator" : "catalog";
    workspace.setAttribute("data-mobile-pane", safe);
    for (const btn of buttons) {
      const selected = btn.getAttribute("data-devices-pane") === safe;
      btn.setAttribute("aria-selected", selected ? "true" : "false");
      btn.setAttribute("tabindex", selected ? "0" : "-1");
    }
    if (scrollTop && window.matchMedia("(max-width: 959px)").matches) {
      workspace.scrollIntoView({ behavior: "smooth", block: "start" });
    } else if (reveal) {
      revealTablist(tablist);
    }
    if (announce && typeof announceStatus === "function") {
      announceStatus(
        safe === "calculator"
          ? isEn
            ? "Showing 2026 annual CGM cap calculator."
            : "Zobrazena kalkulačka ročního limitu CGM."
          : isEn
            ? "Showing VZP device catalog."
            : "Zobrazen katalog pomůcek VZP."
      );
    }
  };

  buttons.forEach((btn, idx) => {
    btn.addEventListener("click", () => {
      setPane(btn.getAttribute("data-devices-pane"), { announce: true, reveal: true });
    });
    btn.addEventListener("keydown", (e) => {
      let next = null;
      if (e.key === "ArrowRight") next = (idx + 1) % buttons.length;
      else if (e.key === "ArrowLeft") next = (idx - 1 + buttons.length) % buttons.length;
      if (next === null) return;
      e.preventDefault();
      const target = buttons[next];
      setPane(target.getAttribute("data-devices-pane"), { announce: true, reveal: true });
      target.focus({ preventScroll: true });
    });
  });

  if (window.location.hash === "#cgm-kalkulacka") {
    setPane("calculator");
  }
  // On phones the calculator pane is hidden; show it before the browser scrolls to the link target.
  document.addEventListener("click", (e) => {
    const link = e.target instanceof Element ? e.target.closest('a[href="#cgm-kalkulacka"]') : null;
    if (link) setPane("calculator");
  });

  return { setPane };
}
