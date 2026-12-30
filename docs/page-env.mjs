// What every page-level module of app.js shares: the page language, the path back to the site root
// and the live region. Import only from modules that run in the browser, it reads the DOM on load.
export const IS_EN = (document.documentElement.getAttribute("lang") || "")
  .toLowerCase()
  .startsWith("en");
export const LOCALE = IS_EN ? "en" : "cs";
export const ROOT_PREFIX = document.documentElement.getAttribute("data-root-prefix") || "..";

export function setStatusRow(tbody, cols, message) {
  tbody.replaceChildren();
  const tr = document.createElement("tr");
  const td = document.createElement("td");
  td.colSpan = cols;
  td.textContent = message;
  tr.appendChild(td);
  tbody.appendChild(tr);
}

const liveStatus = document.getElementById("live-status");
export function announceStatus(msg) {
  if (!liveStatus) return;
  liveStatus.textContent = "";
  window.requestAnimationFrame(() => {
    liveStatus.textContent = msg;
  });
}

export function updateSortAria(tableSelector, sortState) {
  for (const btn of document.querySelectorAll(`${tableSelector} th button[data-sort]`)) {
    const th = btn.closest("th");
    const key = btn.getAttribute("data-sort");
    if (!th) continue;
    if (key === sortState.key) {
      th.setAttribute("aria-sort", sortState.dir === "asc" ? "ascending" : "descending");
      btn.setAttribute("data-dir", sortState.dir);
    } else {
      th.setAttribute("aria-sort", "none");
      btn.removeAttribute("data-dir");
    }
  }
}

export function copyTextWithFallback(
  value,
  { btnEl, baseLabel, statusMsg, promptLabel, timerRef }
) {
  const onCopied = () => {
    if (timerRef.id) clearTimeout(timerRef.id);
    if (btnEl) btnEl.textContent = IS_EN ? "Copied" : "Zkopírováno";
    announceStatus(statusMsg);
    timerRef.id = setTimeout(() => {
      if (btnEl) btnEl.textContent = baseLabel;
      timerRef.id = null;
    }, 1600);
  };
  const tryLegacyCopy = () => {
    let ok = false;
    try {
      const ta = document.createElement("textarea");
      ta.value = value;
      ta.setAttribute("readonly", "");
      ta.className = "sr-only";
      document.body.appendChild(ta);
      ta.select();
      ok = typeof document.execCommand === "function" && document.execCommand("copy");
      ta.remove();
    } catch {
      ok = false;
    }
    if (ok) onCopied();
    else window.prompt(promptLabel, value);
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(value).then(onCopied, tryLegacyCopy);
  } else {
    tryLegacyCopy();
  }
}
