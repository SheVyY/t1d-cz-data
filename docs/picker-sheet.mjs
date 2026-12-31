// Native <dialog class="picker-sheet"> searchable bottom sheet for long <select> lists on touch.
// Never auto-focuses the search input on touch so the iOS virtual keyboard does not cover options.

import { createTextMatcher } from "./explorer-logic.mjs";

const SVG_NS = "http://www.w3.org/2000/svg";

function sheetSvg(paths, className) {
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

const optionText = (opt) =>
  `${opt.textContent || ""} ${opt.getAttribute("data-meta") || ""} ${opt.getAttribute("data-search") || ""} ${opt.value}`;

/** Which options of a long list a typed filter keeps; the desktop list and this sheet share it. */
export function createOptionMatcher(selectEl, query) {
  const offered = Array.from(selectEl.options).filter((opt) => !opt.hidden);
  const found = createTextMatcher(query, offered.map(optionText));
  return (opt) => found(optionText(opt));
}

let activePickerDialog = null;

export function openPickerSheet({ selectEl, title, isEn, triggerEl, onSelect }) {
  if (!selectEl) return;
  if (!activePickerDialog) {
    const dlg = document.createElement("dialog");
    dlg.id = "mobile-picker-sheet";
    dlg.className = "mobile-sheet picker-sheet";
    dlg.setAttribute("aria-labelledby", "picker-sheet-title");
    document.body.appendChild(dlg);
    activePickerDialog = dlg;
  }

  const dialog = activePickerDialog;
  dialog.replaceChildren();

  const surface = document.createElement("div");
  surface.className = "sheet-surface";

  const handle = document.createElement("div");
  handle.className = "sheet-handle";
  handle.setAttribute("aria-hidden", "true");

  const header = document.createElement("div");
  header.className = "sheet-header";
  const h2 = document.createElement("h2");
  h2.id = "picker-sheet-title";
  h2.className = "sheet-title";
  h2.textContent = title || (isEn ? "Choose an option" : "Vybrat položku");

  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "sheet-close";
  closeBtn.setAttribute("aria-label", isEn ? "Close" : "Zavřít");
  closeBtn.appendChild(sheetSvg(["M5 5l10 10", "M15 5L5 15"], "sheet-close-icon"));
  closeBtn.addEventListener("click", () => dialog.close());
  header.append(h2, closeBtn);

  const searchWrap = document.createElement("div");
  searchWrap.className = "picker-sheet-search-wrap";
  const searchInput = document.createElement("input");
  searchInput.type = "search";
  searchInput.className = "filter-input picker-sheet-search";
  searchInput.placeholder = isEn ? "Filter list…" : "Filtrovat v seznamu…";
  searchInput.setAttribute(
    "aria-label",
    title ? `${isEn ? "Filter" : "Filtrovat"}: ${title}` : isEn ? "Filter options" : "Filtrovat"
  );
  searchWrap.appendChild(searchInput);

  const list = document.createElement("div");
  list.className = "sheet-body picker-sheet-list";
  list.setAttribute("role", "listbox");
  list.setAttribute("aria-label", h2.textContent);

  const renderList = (rawQuery = "") => {
    const found = createOptionMatcher(selectEl, rawQuery);
    list.replaceChildren();
    let count = 0;

    const appendOpt = (opt) => {
      if (opt.hidden) return;
      const text = (opt.textContent || "").trim();
      const meta = opt.getAttribute("data-meta") || "";
      if (!found(opt)) return;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cselect-option picker-sheet-option";
      btn.setAttribute("role", "option");
      const selected = opt.value === selectEl.value;
      btn.setAttribute("aria-selected", selected ? "true" : "false");

      const main = document.createElement("span");
      main.className = "cselect-opt-main";
      main.appendChild(sheetSvg(["M4 10.5L8 14.5L16 5.5"], "cselect-opt-check"));
      const txt = document.createElement("span");
      txt.textContent = text;
      main.appendChild(txt);
      btn.appendChild(main);

      if (meta) {
        const mEl = document.createElement("span");
        mEl.className = "cselect-opt-meta";
        mEl.textContent = meta;
        btn.appendChild(mEl);
      }
      btn.addEventListener("click", () => {
        if (typeof onSelect === "function") onSelect(opt.value);
        dialog.close();
      });
      list.appendChild(btn);
      count += 1;
    };

    for (const child of selectEl.children) {
      if (child.tagName === "OPTGROUP") {
        const grp = document.createElement("div");
        grp.className = "cselect-group-label";
        grp.textContent = child.label;
        const before = count;
        list.appendChild(grp);
        for (const opt of child.children) {
          if (opt.tagName === "OPTION") appendOpt(opt);
        }
        if (count === before) grp.remove();
      } else if (child.tagName === "OPTION") {
        appendOpt(child);
      }
    }

    if (count === 0) {
      const empty = document.createElement("p");
      empty.className = "cselect-empty";
      empty.textContent = isEn ? "No matching options." : "Žádná odpovídající položka.";
      list.appendChild(empty);
    }
  };

  searchInput.addEventListener("input", () => renderList(searchInput.value));
  renderList("");

  surface.append(handle, header, searchWrap, list);
  dialog.appendChild(surface);

  const vv = window.visualViewport;
  const syncViewportHeight = () => {
    if (!vv || !dialog.open) return;
    surface.style.maxHeight = `${Math.max(240, Math.round(vv.height - 20))}px`;
  };

  const cleanup = () => {
    if (vv) vv.removeEventListener("resize", syncViewportHeight);
    surface.style.maxHeight = "";
    dialog.removeEventListener("close", cleanup);
    if (triggerEl && typeof triggerEl.focus === "function") triggerEl.focus();
  };
  dialog.addEventListener("close", cleanup);
  dialog.onclick = (e) => {
    if (e.target === dialog) dialog.close();
  };

  dialog.showModal();
  if (vv) {
    syncViewportHeight();
    vv.addEventListener("resize", syncViewportHeight);
  }
  const selectedEl = list.querySelector('[aria-selected="true"]');
  if (selectedEl && typeof selectedEl.scrollIntoView === "function") {
    selectedEl.scrollIntoView({ block: "center" });
  }
}
