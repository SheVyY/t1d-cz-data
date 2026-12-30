// Accessible dropdowns that enhance <select class="filter-select">; the native select stays the
// source of the value.
// On phones (< 768px) or coarse pointers: keep native OS <select> for short lists (< 10 options)
// and open a native <dialog class="picker-sheet"> bottom sheet for long searchable lists.
import { openPickerSheet } from "./mobile-shell.mjs";
import { createOptionMatcher } from "./picker-sheet.mjs";
import { IS_EN } from "./page-env.mjs";

const customSelectRegistry = new WeakMap();
let openCustomSelectCloser = null;
const TOUCH_OR_SMALL_MQ = () => window.matchMedia("(max-width: 767px), (pointer: coarse)");

export function syncCustomSelect(selectEl) {
  const api = selectEl ? customSelectRegistry.get(selectEl) : null;
  if (api) api.sync();
}

function createSvgIcon(pathD, className) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("fill", "none");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", className);
  const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
  p.setAttribute("d", pathD);
  p.setAttribute("stroke", "currentColor");
  p.setAttribute("stroke-width", "1.6");
  p.setAttribute("stroke-linecap", "round");
  p.setAttribute("stroke-linejoin", "round");
  svg.appendChild(p);
  return svg;
}

function enhanceCustomSelect(selectEl) {
  if (!selectEl || customSelectRegistry.has(selectEl)) return;
  const wrapper = document.createElement("div");
  wrapper.className = "cselect";
  selectEl.parentNode.insertBefore(wrapper, selectEl);
  wrapper.appendChild(selectEl);

  const cselectBaseId = selectEl.id || `cselect-${Math.random().toString(36).slice(2, 8)}`;

  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.className = "cselect-trigger";
  trigger.setAttribute("aria-haspopup", "listbox");
  trigger.setAttribute("aria-expanded", "false");

  const labelEl =
    (selectEl.id && document.querySelector(`label[for="${selectEl.id}"]`)) ||
    selectEl.closest("label")?.querySelector("span");
  const accessibleName = labelEl ? (labelEl.textContent || "").trim() : "";

  const labelWrap = document.createElement("span");
  labelWrap.className = "cselect-trigger-label";
  labelWrap.id = `${cselectBaseId}-value`;
  const titleSpan = document.createElement("span");
  titleSpan.className = "cselect-trigger-title";
  const metaSpan = document.createElement("span");
  metaSpan.className = "cselect-trigger-meta";
  labelWrap.append(titleSpan, document.createTextNode(" "), metaSpan);
  trigger.append(labelWrap, createSvgIcon("M4.25 6.25L8 10L11.75 6.25", "cselect-chevron"));

  if (labelEl && accessibleName) {
    if (!labelEl.id) labelEl.id = `${cselectBaseId}-label`;
    trigger.setAttribute("aria-labelledby", `${labelEl.id} ${labelWrap.id}`);
  }

  const popover = document.createElement("div");
  popover.className = "cselect-popover";
  popover.hidden = true;

  const searchWrap = document.createElement("div");
  searchWrap.className = "cselect-search-wrap";
  const searchBox = document.createElement("input");
  searchBox.type = "search";
  searchBox.className = "cselect-search";
  searchBox.placeholder = IS_EN ? "Filter options…" : "Filtrovat v seznamu…";
  searchBox.setAttribute(
    "aria-label",
    accessibleName
      ? `${IS_EN ? "Filter" : "Filtrovat"}: ${accessibleName}`
      : IS_EN
        ? "Filter dropdown options"
        : "Filtrovat položky seznamu"
  );
  searchWrap.appendChild(searchBox);

  const list = document.createElement("div");
  list.className = "cselect-list";
  list.setAttribute("role", "listbox");
  if (accessibleName) list.setAttribute("aria-label", accessibleName);

  popover.append(searchWrap, list);
  wrapper.append(trigger, popover);

  let activeIndex = -1;
  let visibleButtons = [];
  let useNativeMode = false;

  const isLongSearchable = () =>
    selectEl.options.length >= 10 ||
    selectEl.id === "calc-sensor" ||
    selectEl.id === "district-region";

  const closeMenu = (restoreFocus = false) => {
    if (popover.hidden) return;
    popover.hidden = true;
    popover.classList.remove("open-up");
    wrapper.classList.remove("is-open");
    trigger.setAttribute("aria-expanded", "false");
    if (openCustomSelectCloser === closeMenu) openCustomSelectCloser = null;
    if (restoreFocus) trigger.focus();
  };

  const setActive = (idx, moveFocus = false) => {
    if (visibleButtons.length === 0) {
      activeIndex = -1;
      searchBox.removeAttribute("aria-activedescendant");
      return;
    }
    activeIndex = (idx + visibleButtons.length) % visibleButtons.length;
    visibleButtons.forEach((b, i) => b.classList.toggle("is-active", i === activeIndex));
    const activeBtn = visibleButtons[activeIndex];
    if (activeBtn) {
      activeBtn.scrollIntoView({ block: "nearest" });
      if (!searchWrap.hidden) {
        searchBox.setAttribute("aria-activedescendant", activeBtn.id);
      } else if (moveFocus) {
        activeBtn.focus();
      }
    }
  };

  const applySelection = (val) => {
    if (selectEl.value !== val) {
      selectEl.value = val;
      selectEl.dispatchEvent(new Event("change", { bubbles: true }));
    }
    sync();
  };

  const renderOptions = (filterText = "") => {
    const found = createOptionMatcher(selectEl, filterText);
    const totalOptions = selectEl.options.length;
    searchWrap.hidden = totalOptions < 10;
    list.replaceChildren();
    visibleButtons = [];

    const appendOptionBtn = (opt) => {
      if (opt.hidden) return false;
      const text = (opt.textContent || "").trim();
      const meta = opt.getAttribute("data-meta") || "";
      if (!found(opt)) return false;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.id = `${cselectBaseId}-opt-${visibleButtons.length}`;
      btn.className = "cselect-option";
      btn.setAttribute("role", "option");
      const isSelected = opt.value === selectEl.value;
      btn.setAttribute("aria-selected", isSelected ? "true" : "false");
      btn.setAttribute("data-value", opt.value);

      const main = document.createElement("span");
      main.className = "cselect-opt-main";
      main.appendChild(createSvgIcon("M3.25 8.5L6.5 11.75L12.75 4.75", "cselect-opt-check"));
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
        applySelection(opt.value);
        closeMenu(true);
      });
      list.appendChild(btn);
      visibleButtons.push(btn);
      return true;
    };

    for (const child of selectEl.children) {
      if (child.tagName === "OPTGROUP") {
        const grpLabel = document.createElement("div");
        grpLabel.className = "cselect-group-label";
        grpLabel.textContent = child.label;
        const startCount = visibleButtons.length;
        list.appendChild(grpLabel);
        for (const opt of child.children) {
          if (opt.tagName === "OPTION") appendOptionBtn(opt);
        }
        if (visibleButtons.length === startCount) grpLabel.remove();
      } else if (child.tagName === "OPTION") {
        appendOptionBtn(child);
      }
    }

    if (visibleButtons.length === 0) {
      const empty = document.createElement("div");
      empty.className = "cselect-empty";
      empty.textContent = IS_EN ? "No matching options." : "Žádná odpovídající položka.";
      list.appendChild(empty);
      activeIndex = -1;
    } else {
      const selIdx = visibleButtons.findIndex((b) => b.getAttribute("aria-selected") === "true");
      setActive(selIdx >= 0 ? selIdx : 0);
    }
  };

  const syncMode = () => {
    const touchOrSmall = TOUCH_OR_SMALL_MQ().matches;
    useNativeMode = touchOrSmall && !isLongSearchable();
    if (useNativeMode) {
      closeMenu(false);
      selectEl.classList.remove("cselect-native");
      selectEl.removeAttribute("tabindex");
      selectEl.removeAttribute("aria-hidden");
      trigger.hidden = true;
    } else {
      selectEl.classList.add("cselect-native");
      selectEl.setAttribute("tabindex", "-1");
      selectEl.setAttribute("aria-hidden", "true");
      trigger.hidden = false;
      trigger.setAttribute("aria-haspopup", touchOrSmall ? "dialog" : "listbox");
    }
  };

  const sync = () => {
    syncMode();
    const selectedOpt = selectEl.options[selectEl.selectedIndex] || selectEl.options[0];
    const selectedTitle = selectedOpt ? (selectedOpt.textContent || "").trim() : "";
    const selectedMeta = selectedOpt ? selectedOpt.getAttribute("data-meta") || "" : "";
    titleSpan.textContent = selectedTitle;
    metaSpan.textContent = selectedMeta;
    trigger.disabled = Boolean(selectEl.disabled);
    if (!popover.hidden) renderOptions(searchBox.value);
  };

  const openMenu = () => {
    if (trigger.disabled) return;
    if (TOUCH_OR_SMALL_MQ().matches && isLongSearchable()) {
      openPickerSheet({
        selectEl,
        title: accessibleName,
        isEn: IS_EN,
        triggerEl: trigger,
        onSelect: applySelection,
      });
      return;
    }
    if (openCustomSelectCloser && openCustomSelectCloser !== closeMenu) {
      openCustomSelectCloser(false);
    }
    searchBox.value = "";
    renderOptions("");
    popover.hidden = false;
    wrapper.classList.add("is-open");
    trigger.setAttribute("aria-expanded", "true");
    // Flip horizontal alignment & vertical direction when close to viewport edges.
    popover.classList.remove("align-right", "open-up");
    const trigRect = trigger.getBoundingClientRect();
    const popRect = popover.getBoundingClientRect();
    if (popRect.right > window.innerWidth - 12) popover.classList.add("align-right");
    const spaceBelow = window.innerHeight - trigRect.bottom - 12;
    const spaceAbove = trigRect.top - 64;
    if (spaceBelow < Math.min(260, popRect.height) && spaceAbove > spaceBelow) {
      popover.classList.add("open-up");
    }
    openCustomSelectCloser = closeMenu;
    if (!searchWrap.hidden) {
      searchBox.focus();
    } else {
      visibleButtons[Math.max(0, activeIndex)]?.focus();
    }
  };

  trigger.addEventListener("click", (e) => {
    e.preventDefault();
    if (popover.hidden) openMenu();
    else closeMenu(false);
  });

  const handleNavKeys = (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      closeMenu(true);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (popover.hidden) openMenu();
      else setActive(activeIndex + 1, searchWrap.hidden);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (popover.hidden) openMenu();
      else setActive(activeIndex - 1, searchWrap.hidden);
    } else if (
      (e.key === "Enter" || (e.key === " " && e.target !== searchBox)) &&
      !popover.hidden &&
      activeIndex >= 0
    ) {
      e.preventDefault();
      visibleButtons[activeIndex]?.click();
    }
  };
  trigger.addEventListener("keydown", handleNavKeys);
  searchBox.addEventListener("keydown", handleNavKeys);
  list.addEventListener("keydown", handleNavKeys);
  searchBox.addEventListener("input", () => renderOptions(searchBox.value));

  document.addEventListener("click", (e) => {
    if (!popover.hidden && !wrapper.contains(e.target)) closeMenu(false);
  });

  const mq = TOUCH_OR_SMALL_MQ();
  if (typeof mq.addEventListener === "function") {
    mq.addEventListener("change", syncMode);
  }

  customSelectRegistry.set(selectEl, { sync, closeMenu });
  sync();
}

export function initCustomSelects() {
  for (const sel of document.querySelectorAll("select.filter-select")) {
    enhanceCustomSelect(sel);
  }
}
