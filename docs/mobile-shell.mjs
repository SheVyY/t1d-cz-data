// Mobile/tablet shell controller for t1d-cz-data:
// - Light/dark switch: a saved choice forces it via data-theme on <html>; with nothing saved the site follows
//   the device. Only two options: a third "system" one confused people. Zero localStorage writes on load.
// - Native <dialog> "More" bottom sheet on phones (< 768px)
// - Active bottom-nav smooth scroll-to-top and mobile default collapse for long methodology blocks
import { syncLangSwitchLinks } from "./page-url.mjs";
export { openPickerSheet } from "./picker-sheet.mjs";

const THEME_KEY = "t1d-cz-data-theme";
const SVG_NS = "http://www.w3.org/2000/svg";
const DARK_MQ = () => window.matchMedia("(prefers-color-scheme: dark)");

const themeListeners = new Set();

function svgIcon(paths, className = "nav-icon") {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 20 20");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.6");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", className);
  for (const d of paths) {
    const p = document.createElementNS(SVG_NS, "path");
    p.setAttribute("d", d);
    svg.appendChild(p);
  }
  return svg;
}

function readStoredTheme() {
  try {
    const val = window.localStorage.getItem(THEME_KEY);
    return val === "light" || val === "dark" ? val : "system";
  } catch {
    return "system";
  }
}

export function getThemePreference() {
  const attr = document.documentElement.dataset.theme;
  if (attr === "light" || attr === "dark") return attr;
  return readStoredTheme();
}

export function isDarkTheme() {
  const pref = getThemePreference();
  if (pref === "dark") return true;
  if (pref === "light") return false;
  return DARK_MQ().matches;
}

function syncThemeUi(isEn) {
  const dark = isDarkTheme();
  const metaColor = dark ? "#0b141a" : "#faf9f6";

  for (const btn of document.querySelectorAll("[data-theme-toggle]")) {
    btn.setAttribute("aria-pressed", dark ? "true" : "false");
    const label = dark
      ? isEn
        ? "Switch to light mode"
        : "Přepnout na světlý režim"
      : isEn
        ? "Switch to dark mode"
        : "Přepnout na tmavý režim";
    btn.setAttribute("aria-label", label);
    btn.setAttribute("title", label);
    const sun = btn.querySelector(".icon-sun");
    const moon = btn.querySelector(".icon-moon");
    // SVGElement does not reflect the HTML `.hidden` property, so toggle the DOM attribute directly.
    if (sun) {
      if (dark) sun.removeAttribute("hidden");
      else sun.setAttribute("hidden", "");
    }
    if (moon) {
      if (dark) moon.setAttribute("hidden", "");
      else moon.removeAttribute("hidden");
    }
  }

  for (const optBtn of document.querySelectorAll("[data-theme-choice]")) {
    const choice = optBtn.getAttribute("data-theme-choice");
    optBtn.setAttribute("aria-pressed", choice === (dark ? "dark" : "light") ? "true" : "false");
  }

  // One meta colour for the browser bar, so it matches a saved choice that differs from the device.
  const metas = document.querySelectorAll('meta[name="theme-color"]');
  if (document.documentElement.dataset.theme) {
    metas.forEach((m, i) => (i === 0 ? m.setAttribute("content", metaColor) : m.remove()));
    metas[0]?.removeAttribute("media");
  }
}

function notifyThemeChange() {
  const detail = { theme: getThemePreference(), isDark: isDarkTheme() };
  for (const fn of themeListeners) {
    try {
      fn(detail);
    } catch (err) {
      console.error(err);
    }
  }
  window.dispatchEvent(new CustomEvent("t1d:themechange", { detail }));
}

export function setThemePreference(pref, { isEn = false, announceStatus } = {}) {
  const normalized = pref === "dark" ? "dark" : "light";
  try {
    window.localStorage.setItem(THEME_KEY, normalized);
  } catch {
    // Ignore storage errors in private browsing modes.
  }
  document.documentElement.dataset.theme = normalized;
  syncThemeUi(isEn);
  notifyThemeChange();
  if (typeof announceStatus === "function") {
    const msg =
      normalized === "dark"
        ? isEn
          ? "Dark theme active."
          : "Tmavý režim zapnut."
        : isEn
          ? "Light theme active."
          : "Světlý režim zapnut.";
    announceStatus(msg);
  }
}

export function onThemeChange(callback) {
  if (typeof callback !== "function") return () => {};
  themeListeners.add(callback);
  return () => themeListeners.delete(callback);
}

function attachBackdropDismiss(dialog, onClose) {
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) {
      dialog.close();
    }
  });
  if (typeof onClose === "function") {
    dialog.addEventListener("close", onClose);
  }
}

function buildMoreSheet({ isEn, rootPrefix, announceStatus }) {
  let dialog = document.getElementById("mobile-more-sheet");
  if (dialog) return dialog;

  const safeRoot = rootPrefix === "../.." ? "../.." : "..";
  const docsBase = isEn ? ".." : ".";

  dialog = document.createElement("dialog");
  dialog.id = "mobile-more-sheet";
  dialog.className = "mobile-sheet";
  dialog.setAttribute("aria-labelledby", "mobile-more-title");

  const surface = document.createElement("div");
  surface.className = "sheet-surface";

  const handle = document.createElement("div");
  handle.className = "sheet-handle";
  handle.setAttribute("aria-hidden", "true");

  const header = document.createElement("div");
  header.className = "sheet-header";
  const title = document.createElement("h2");
  title.id = "mobile-more-title";
  title.className = "sheet-title";
  title.textContent = isEn ? "More" : "Více";

  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "sheet-close";
  closeBtn.setAttribute("aria-label", isEn ? "Close menu" : "Zavřít nabídku");
  closeBtn.appendChild(svgIcon(["M5 5l10 10", "M15 5L5 15"], "sheet-close-icon"));
  closeBtn.addEventListener("click", () => dialog.close());
  header.append(title, closeBtn);

  const body = document.createElement("div");
  body.className = "sheet-body";

  // Primary links & actions first so the user reaches destinations immediately.
  const ul = document.createElement("ul");
  ul.className = "sheet-links";

  const citeLi = document.createElement("li");
  const citeRowBtn = document.createElement("button");
  citeRowBtn.type = "button";
  citeRowBtn.className = "sheet-link-row sheet-link-btn";
  citeRowBtn.setAttribute("data-cite-modal-open", "");
  const citeLeft = document.createElement("span");
  citeLeft.className = "sheet-link-main";
  const citeStrong = document.createElement("span");
  citeStrong.className = "sheet-link-title";
  citeStrong.textContent = isEn ? "Cite dataset" : "Citovat datovou sadu";
  const citeSub = document.createElement("span");
  citeSub.className = "sheet-link-meta";
  citeSub.textContent = "APA · BibTeX";
  citeLeft.append(citeStrong, citeSub);
  citeRowBtn.appendChild(citeLeft);
  citeLi.appendChild(citeRowBtn);
  ul.appendChild(citeLi);

  const items = [
    {
      href: isEn ? "./methodology.html#for-clinicians" : "./metodika.html#pro-lekare",
      label: isEn ? "For clinicians" : "Pro lékaře",
      meta: isEn ? "Clinical quick guide" : "Klinický přehled",
    },
    {
      href: isEn ? "./methodology.html#press" : "./metodika.html#pro-media",
      label: isEn ? "For media" : "Pro média",
      meta: isEn ? "Citation & independence" : "Citace a nezávislost",
    },
    {
      href: isEn ? "./methodology.html#glossary" : "./metodika.html#slovnicek",
      label: isEn ? "Glossary" : "Slovníček",
      meta: isEn ? "Terms & abbreviations" : "Pojmy a zkratky",
    },
    {
      href: "https://github.com/SheVyY/t1d-cz-data",
      label: "GitHub",
      meta: isEn ? "Code & issues" : "Kód a podněty",
      external: true,
    },
    {
      href: `${safeRoot}/data/excel/t1d-cz-prehled.xlsx`,
      label: isEn ? "Excel Overview" : "Excel přehled",
      meta: isEn ? "Main tables" : "Hlavní tabulky",
      download: true,
    },
    {
      href: `${safeRoot}/data/excel/t1d-cz-data.xlsx`,
      label: isEn ? "Full Excel" : "Kompletní Excel",
      meta: isEn ? "All tables" : "Všechny tabulky",
      download: true,
    },
    {
      href: `${docsBase}/vzp-feed.xml`,
      label: isEn ? "VZP changes RSS" : "RSS změn VZP",
      meta: isEn ? "Atom feed" : "Kanál Atom",
    },
    {
      href: `${docsBase}/llms.txt`,
      label: "llms.txt",
      meta: isEn ? "For AI" : "Pro AI",
    },
  ];

  for (const item of items) {
    const li = document.createElement("li");
    const a = document.createElement("a");
    a.className = "sheet-link-row";
    a.href = item.href;
    if (item.external) {
      a.target = "_blank";
      a.rel = "noopener noreferrer";
    }
    if (item.download) {
      a.setAttribute("download", "");
    }
    const left = document.createElement("span");
    left.className = "sheet-link-main";
    const strong = document.createElement("span");
    strong.className = "sheet-link-title";
    strong.textContent = item.external ? `${item.label} ↗` : item.label;
    const sub = document.createElement("span");
    sub.className = "sheet-link-meta";
    sub.textContent = item.meta;
    left.append(strong, sub);
    a.appendChild(left);
    a.addEventListener("click", () => {
      if (!item.external && !item.download) dialog.close();
    });
    li.appendChild(a);
    ul.appendChild(li);
  }

  // Quiet appearance light/dark selector tucked at the bottom after links.
  const themeGroup = document.createElement("div");
  themeGroup.className = "sheet-section sheet-section-theme";
  const themeLbl = document.createElement("p");
  themeLbl.className = "sheet-section-label";
  themeLbl.textContent = isEn ? "Appearance" : "Vzhled";
  const themeRow = document.createElement("div");
  themeRow.className = "sheet-theme-group";
  themeRow.setAttribute("role", "group");
  themeRow.setAttribute("aria-label", themeLbl.textContent);

  const choices = isEn
    ? [
        ["light", "Light"],
        ["dark", "Dark"],
      ]
    : [
        ["light", "Světlý"],
        ["dark", "Tmavý"],
      ];
  for (const [val, text] of choices) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "sheet-theme-btn";
    b.setAttribute("data-theme-choice", val);
    b.setAttribute("aria-pressed", "false");
    b.textContent = text;
    b.addEventListener("click", () => setThemePreference(val, { isEn, announceStatus }));
    themeRow.appendChild(b);
  }
  themeGroup.append(themeLbl, themeRow);

  body.append(ul, themeGroup);
  surface.append(handle, header, body);
  dialog.appendChild(surface);
  document.body.appendChild(dialog);
  return dialog;
}

export function initMobileShell({ isEn = false, rootPrefix = "..", announceStatus } = {}) {
  // Passive read only: NEVER write to localStorage on page load.
  const stored = readStoredTheme();
  if (stored === "light" || stored === "dark") {
    document.documentElement.dataset.theme = stored;
  }
  syncThemeUi(isEn);

  const mq = DARK_MQ();
  const handleSystemChange = () => {
    if (!document.documentElement.dataset.theme) {
      syncThemeUi(isEn);
      notifyThemeChange();
    }
  };
  if (typeof mq.addEventListener === "function") {
    mq.addEventListener("change", handleSystemChange);
  }

  for (const btn of document.querySelectorAll("[data-theme-toggle]")) {
    btn.addEventListener("click", () => {
      const next = isDarkTheme() ? "light" : "dark";
      setThemePreference(next, { isEn, announceStatus });
    });
  }

  const moreBtn = document.querySelector("[data-mobile-sheet-open]");
  if (moreBtn) {
    const sheet = buildMoreSheet({ isEn, rootPrefix, announceStatus });
    syncThemeUi(isEn);
    let opener = null;
    attachBackdropDismiss(sheet, () => {
      moreBtn.setAttribute("aria-expanded", "false");
      if (opener && typeof opener.focus === "function") opener.focus();
      opener = null;
    });
    moreBtn.addEventListener("click", () => {
      opener = moreBtn;
      syncThemeUi(isEn);
      moreBtn.setAttribute("aria-expanded", "true");
      if (!sheet.open) sheet.showModal();
    });
  }

  // Tapping active tab in mobile bottom nav smoothly scrolls back to top.
  const activeBottomTab = document.querySelector('.bottom-nav a[aria-current="page"]');
  if (activeBottomTab) {
    activeBottomTab.addEventListener("click", (e) => {
      e.preventDefault();
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
    });
  }

  // Auto-open any enclosing or nested <details> when a hash targets an anchor inside it.
  const openDetailsById = (hashId) => {
    if (!hashId) return;
    const target = document.getElementById(hashId);
    if (!target) return;
    if (target.tagName === "DETAILS") {
      target.open = true;
      return;
    }
    const parentDetails = target.closest("details");
    if (parentDetails) parentDetails.open = true;
    const childDetails = target.querySelector("details");
    if (childDetails) childDetails.open = true;
  };
  const openDetailsForHash = () => {
    openDetailsById((window.location.hash || "").replace(/^#/, ""));
  };
  openDetailsForHash();
  window.addEventListener("hashchange", openDetailsForHash);
  // Repeat clicks on the same in-page #details anchor do not fire hashchange.
  document.addEventListener("click", (e) => {
    const link = e.target && e.target.closest ? e.target.closest('a[href^="#"]') : null;
    if (!link) return;
    const id = (link.getAttribute("href") || "").slice(1);
    if (id) openDetailsById(id);
  });

  // Keep CS <-> EN switcher links carrying active query parameters (?tabulka/?table, ?okres/?district, etc.).
  syncLangSwitchLinks();
  window.addEventListener("popstate", () => syncLangSwitchLinks());
}
