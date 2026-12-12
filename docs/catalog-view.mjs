// Interactive dataset catalog controller for metodika.html / en/methodology.html.
// Reads data/processed/summary-metrics.json on load and lazy-loads data/datapackage.json
// only when inspecting a table's column schema. Strict CSP, zero innerHTML.
import {
  buildCatalogInspector,
  buildDownloadLinks,
  CATALOG_SECTION_META,
  fmtRowsCount,
  sdcLabelFor,
  timeRangeFor,
} from "./catalog-inspector.mjs";
import { makeCloseSvg } from "./sheet-close-icon.mjs";
import { matchesCatalogQuery } from "./catalog-preview.mjs";
import { replacePageUrl } from "./page-url.mjs";

export function initCatalogExplorer({ rootPrefix = "..", isEn = false, announceStatus }) {
  const sectionEl = document.getElementById("katalog-dat");
  if (!sectionEl) return { setMeta() {} };

  const searchInput = document.getElementById("catalog-search");
  const resetBtn = document.getElementById("catalog-reset-filters");
  const countEl = document.getElementById("catalog-count");
  const tabsWrap = document.getElementById("catalog-tabs");
  const listEl = document.getElementById("catalog-list");
  const railEl = document.getElementById("catalog-rail");
  const inspectorEl = document.getElementById("catalog-inspector");

  let datasets = [];
  let activeSection = "all";
  let selectedId = "";
  let dpPromise = null;
  let dpMap = null;
  let sheetDialog = null;
  let sheetOpener = null;
  let activeSheetEntry = null;
  let citationMeta = { snapshotDate: null, version: null };
  const previewCache = new Map();
  const previewPending = new Map();
  const viewStates = new Map();
  const getViewState = (name) => viewStates.get(name) || null;
  const patchViewState = (name, patch) => {
    const prev = viewStates.get(name) || {};
    viewStates.set(name, { ...prev, ...patch });
  };
  // Each table is a tall card on a phone: show the first rows, the rest behind one button.
  const LIST_PREVIEW = 10;
  let listExpanded = false;

  const phoneQuery = window.matchMedia("(max-width: 767px)");
  const isPhone = () => phoneQuery.matches;
  const moreLabel = (n) => {
    if (isEn) return `Show ${n} more ${n === 1 ? "table" : "tables"}`;
    if (n === 1) return "Zobrazit další 1 tabulku";
    return n < 5 ? `Zobrazit další ${n} tabulky` : `Zobrazit dalších ${n} tabulek`;
  };

  const syncUrl = ({ sectionChanged = false, tableChanged = false } = {}) => {
    replacePageUrl((params) => {
      if (sectionChanged) {
        const secKey = isEn ? "section" : "sekce";
        const otherSecKey = isEn ? "sekce" : "section";
        if (activeSection === "all") params.delete(secKey);
        else params.set(secKey, activeSection);
        params.delete(otherSecKey);
      }
      if (tableChanged) {
        const tableKey = isEn ? "table" : "tabulka";
        const otherTableKey = isEn ? "tabulka" : "table";
        if (selectedId) params.set(tableKey, selectedId);
        else params.delete(tableKey);
        params.delete(otherTableKey);
      }
    });
  };

  const loadDatapackage = () => {
    if (dpMap) return Promise.resolve(dpMap);
    if (!dpPromise) {
      dpPromise = fetch(`${rootPrefix}/data/datapackage.json`)
        .then((r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return r.json();
        })
        .then((pkg) => {
          const map = new Map();
          for (const res of pkg?.resources || []) {
            if (res && res.name) map.set(res.name, res);
          }
          dpMap = map;
          return map;
        })
        .catch(() => {
          dpPromise = null;
          return null;
        });
    }
    return dpPromise;
  };

  const getFiltered = () => {
    const rawQ = searchInput ? searchInput.value : "";
    return datasets.filter((d) => {
      if (activeSection !== "all" && String(d.section) !== activeSection) return false;
      return matchesCatalogQuery(d, dpMap?.get(d.name) || null, rawQ);
    });
  };

  const renderDesktopInspector = (entry) => {
    if (!inspectorEl) return;
    if (!entry) {
      inspectorEl.replaceChildren(
        buildCatalogInspector({
          entry: null,
          resource: null,
          loadingSchema: false,
          rootPrefix,
          isEn,
          announceStatus,
        })
      );
      return;
    }
    const needLoad = !dpMap;
    const inspectorOpts = (res, loading) => ({
      entry,
      resource: res,
      loadingSchema: loading,
      rootPrefix,
      isEn,
      announceStatus,
      citationMeta,
      previewCache,
      previewPending,
      viewState: getViewState(entry.name),
      onViewStateChange: (patch) => patchViewState(entry.name, patch),
    });
    inspectorEl.replaceChildren(
      buildCatalogInspector(inspectorOpts(dpMap?.get(entry.name) || null, needLoad))
    );
    if (needLoad) {
      loadDatapackage().then((map) => {
        if (selectedId !== entry.name) return;
        inspectorEl.replaceChildren(
          buildCatalogInspector(inspectorOpts(map?.get(entry.name) || null, false))
        );
      });
    }
  };

  const openMobileInspector = (entry, triggerEl) => {
    if (!entry) return;
    activeSheetEntry = entry;
    sheetOpener = triggerEl || null;
    if (!sheetDialog) {
      const dlg = document.createElement("dialog");
      dlg.id = "catalog-inspector-sheet";
      dlg.className = "mobile-sheet catalog-sheet";
      dlg.setAttribute("aria-labelledby", "catalog-sheet-title");
      dlg.addEventListener("click", (e) => {
        if (e.target === dlg) dlg.close();
      });
      dlg.addEventListener("close", () => {
        activeSheetEntry = null;
        if (sheetOpener && typeof sheetOpener.focus === "function") sheetOpener.focus();
        sheetOpener = null;
      });
      document.body.appendChild(dlg);
      sheetDialog = dlg;
    }

    const renderSheet = (loadingSchema) => {
      const titleText = isEn ? entry.titleEn || entry.titleCs : entry.titleCs;
      const surface = document.createElement("div");
      surface.className = "sheet-surface";
      const handle = document.createElement("div");
      handle.className = "sheet-handle";
      handle.setAttribute("aria-hidden", "true");
      const header = document.createElement("div");
      header.className = "sheet-header";
      const h2 = document.createElement("h2");
      h2.id = "catalog-sheet-title";
      h2.className = "sheet-title";
      h2.textContent = titleText;
      const closeBtn = document.createElement("button");
      closeBtn.type = "button";
      closeBtn.className = "sheet-close";
      closeBtn.setAttribute("aria-label", isEn ? "Close table schema" : "Zavřít schéma tabulky");
      closeBtn.appendChild(makeCloseSvg());
      closeBtn.addEventListener("click", () => sheetDialog.close());
      header.append(h2, closeBtn);
      const body = document.createElement("div");
      body.className = "sheet-body";
      body.appendChild(
        buildCatalogInspector({
          entry,
          resource: dpMap?.get(entry.name) || null,
          loadingSchema,
          rootPrefix,
          isEn,
          announceStatus,
          hideTitle: true,
          citationMeta,
          previewCache,
          previewPending,
          viewState: getViewState(entry.name),
          onViewStateChange: (patch) => patchViewState(entry.name, patch),
        })
      );
      surface.append(handle, header, body);
      sheetDialog.replaceChildren(surface);
    };

    const needLoad = !dpMap;
    renderSheet(needLoad);
    if (!sheetDialog.open) sheetDialog.showModal();
    if (needLoad) {
      loadDatapackage().then(() => {
        if (sheetDialog.open && selectedId === entry.name) renderSheet(false);
      });
    }
  };

  const renderAll = () => {
    const filtered = getFiltered();
    const qRaw = searchInput ? searchInput.value.trim() : "";
    if (resetBtn) resetBtn.hidden = !qRaw && activeSection === "all";
    const listRows = listExpanded ? filtered : filtered.slice(0, LIST_PREVIEW);
    // The count names what is on screen: the phone list may hold fewer rows than the rail.
    const shownCount = isPhone() ? listRows.length : filtered.length;
    if (countEl) {
      countEl.textContent = isEn
        ? `Showing ${shownCount} of ${datasets.length} tables`
        : `Zobrazeno ${shownCount} ze ${datasets.length} tabulek`;
    }

    if (filtered.length > 0 && !filtered.some((d) => d.name === selectedId)) {
      selectedId = filtered[0].name;
    } else if (filtered.length === 0) {
      selectedId = "";
    }
    const activeEntry = filtered.find((d) => d.name === selectedId) || null;

    if (listEl) {
      listEl.replaceChildren();
      if (!filtered.length) {
        const li = document.createElement("li");
        li.className = "mobile-empty-row";
        li.textContent = isEn
          ? "No tables match your search."
          : "Žádná tabulka neodpovídá hledání.";
        listEl.appendChild(li);
      } else {
        for (const d of listRows) {
          const li = document.createElement("li");
          li.className = "catalog-row";
          const title = document.createElement("strong");
          title.className = "catalog-row-title";
          title.textContent = isEn ? d.titleEn || d.titleCs : d.titleCs;

          const meta = document.createElement("div");
          meta.className = "catalog-row-meta";
          const code = document.createElement("code");
          code.textContent = d.name;
          meta.append(
            code,
            document.createTextNode(
              ` · ${timeRangeFor(d, isEn)} · ${fmtRowsCount(d.rowCount, isEn)} · ${sdcLabelFor(d, isEn)}`
            )
          );

          const foot = document.createElement("div");
          foot.className = "catalog-row-foot";
          foot.appendChild(buildDownloadLinks(d, rootPrefix, isEn));

          const schemaBtn = document.createElement("button");
          schemaBtn.type = "button";
          schemaBtn.className = "catalog-schema-btn";
          schemaBtn.setAttribute("data-catalog-open", d.name);
          schemaBtn.textContent = isEn ? "Preview & code" : "Náhled a kód";
          schemaBtn.addEventListener("click", () => {
            selectedId = d.name;
            syncUrl({ tableChanged: true });
            openMobileInspector(d, schemaBtn);
          });
          foot.appendChild(schemaBtn);
          li.append(title, meta, foot);
          listEl.appendChild(li);
        }
        const rest = filtered.length - listRows.length;
        if (rest > 0) {
          const li = document.createElement("li");
          li.className = "catalog-more";
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "catalog-more-btn";
          btn.setAttribute("data-catalog-more", String(rest));
          btn.textContent = moreLabel(rest);
          btn.addEventListener("click", () => {
            listExpanded = true;
            renderAll();
            // Focus lands on the first new row so keyboard and screen reader users keep their place.
            const next = listEl.querySelectorAll(".catalog-row")[listRows.length];
            if (next) {
              next.setAttribute("tabindex", "-1");
              next.focus();
            }
          });
          li.appendChild(btn);
          listEl.appendChild(li);
        }
      }
    }

    if (railEl) {
      railEl.replaceChildren();
      if (!filtered.length) {
        const p = document.createElement("p");
        p.className = "mobile-empty-row";
        p.textContent = isEn ? "No tables match your search." : "Žádná tabulka neodpovídá hledání.";
        railEl.appendChild(p);
      } else {
        for (const d of filtered) {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "catalog-rail-item";
          btn.setAttribute("data-catalog-id", d.name);
          btn.setAttribute("aria-current", d.name === selectedId ? "true" : "false");

          const title = document.createElement("strong");
          title.className = "catalog-rail-title";
          title.textContent = isEn ? d.titleEn || d.titleCs : d.titleCs;

          const sub = document.createElement("span");
          sub.className = "catalog-rail-sub";
          const code = document.createElement("code");
          code.textContent = d.name;
          sub.append(
            code,
            document.createTextNode(
              ` · ${timeRangeFor(d, isEn)} · ${fmtRowsCount(d.rowCount, isEn)}`
            )
          );

          btn.append(title, sub);
          btn.addEventListener("click", () => {
            selectedId = d.name;
            for (const sib of railEl.querySelectorAll(".catalog-rail-item")) {
              sib.setAttribute(
                "aria-current",
                sib.getAttribute("data-catalog-id") === selectedId ? "true" : "false"
              );
            }
            syncUrl({ tableChanged: true });
            renderDesktopInspector(d);
          });
          railEl.appendChild(btn);
        }
      }
    }

    if (!isPhone()) renderDesktopInspector(activeEntry);
  };

  const buildTabs = () => {
    if (!tabsWrap) return;
    tabsWrap.replaceChildren();
    const counts = new Map([["all", datasets.length]]);
    for (const d of datasets) {
      const k = String(d.section);
      counts.set(k, (counts.get(k) || 0) + 1);
    }
    const buttons = [];
    for (const sec of CATALOG_SECTION_META) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "catalog-tab";
      btn.setAttribute("role", "tab");
      btn.setAttribute("data-catalog-section", sec.id);
      const selected = sec.id === activeSection;
      btn.setAttribute("aria-selected", selected ? "true" : "false");
      btn.setAttribute("tabindex", selected ? "0" : "-1");
      const cnt = counts.get(sec.id) || 0;
      btn.title =
        sec.id === "all"
          ? isEn
            ? `All ${cnt} published tables`
            : `Všech ${cnt} publikovaných tabulek`
          : isEn
            ? sec.fullEn
            : sec.fullCs;
      btn.textContent =
        sec.id === "all"
          ? isEn
            ? `All ${cnt}`
            : `Všech ${cnt}`
          : `${isEn ? sec.shortEn : sec.shortCs} (${cnt})`;
      tabsWrap.appendChild(btn);
      buttons.push(btn);
    }

    const selectTab = (secId) => {
      activeSection = secId;
      listExpanded = false;
      for (const b of buttons) {
        const sel = b.getAttribute("data-catalog-section") === secId;
        b.setAttribute("aria-selected", sel ? "true" : "false");
        b.setAttribute("tabindex", sel ? "0" : "-1");
      }
      syncUrl({ sectionChanged: true });
      renderAll();
    };

    buttons.forEach((btn, idx) => {
      btn.addEventListener("click", () =>
        selectTab(btn.getAttribute("data-catalog-section") || "all")
      );
      btn.addEventListener("keydown", (e) => {
        let next = null;
        if (e.key === "ArrowRight") next = (idx + 1) % buttons.length;
        else if (e.key === "ArrowLeft") next = (idx - 1 + buttons.length) % buttons.length;
        else if (e.key === "Home") next = 0;
        else if (e.key === "End") next = buttons.length - 1;
        if (next === null) return;
        e.preventDefault();
        const t = buttons[next];
        selectTab(t.getAttribute("data-catalog-section") || "all");
        t.focus();
      });
    });
  };

  // Descriptions live in datapackage.json, loaded lazily. Without this, a search such as "DKA"
  // finds nothing until someone happens to open a table, so load it on the first query.
  const onSearchInput = () => {
    listExpanded = false;
    renderAll();
    if (!dpMap && searchInput?.value.trim()) {
      loadDatapackage().then((map) => {
        if (map) renderAll();
      });
    }
  };
  if (searchInput) searchInput.addEventListener("input", onSearchInput);
  // Crossing the phone breakpoint swaps list and rail, so the count and inspector follow.
  phoneQuery.addEventListener("change", () => {
    if (datasets.length) renderAll();
  });
  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      if (searchInput) searchInput.value = "";
      activeSection = "all";
      listExpanded = false;
      if (tabsWrap) {
        for (const b of tabsWrap.querySelectorAll(".catalog-tab")) {
          const sel = b.getAttribute("data-catalog-section") === "all";
          b.setAttribute("aria-selected", sel ? "true" : "false");
          b.setAttribute("tabindex", sel ? "0" : "-1");
        }
      }
      syncUrl({ sectionChanged: true });
      renderAll();
      if (searchInput) searchInput.focus();
    });
  }

  fetch(`${rootPrefix}/data/processed/summary-metrics.json`)
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    })
    .then((summary) => {
      datasets = Array.isArray(summary?.datasets) ? summary.datasets : [];
      if (!citationMeta.snapshotDate && typeof summary?.generatedAt === "string") {
        citationMeta = { ...citationMeta, snapshotDate: summary.generatedAt.slice(0, 10) };
      }
      const params = new URLSearchParams(window.location.search);
      const reqSec =
        (isEn
          ? params.get("section") || params.get("sekce")
          : params.get("sekce") || params.get("section")) || "";
      const reqTable =
        (isEn
          ? params.get("table") || params.get("tabulka")
          : params.get("tabulka") || params.get("table")) || "";
      const validSec = CATALOG_SECTION_META.some((s) => s.id === reqSec) ? reqSec : "all";
      const matchedTable = datasets.find((d) => d.name === reqTable) || null;
      activeSection = matchedTable ? "all" : validSec;
      selectedId = matchedTable ? matchedTable.name : datasets[0]?.name || "";

      buildTabs();
      renderAll();

      if (matchedTable) {
        if (isPhone()) {
          openMobileInspector(matchedTable, null);
        } else {
          const activeBtn = railEl?.querySelector(`[data-catalog-id="${matchedTable.name}"]`);
          if (activeBtn && typeof activeBtn.scrollIntoView === "function") {
            activeBtn.scrollIntoView({ block: "nearest" });
          }
        }
      } else if (validSec !== "all" && !window.location.hash) {
        sectionEl.scrollIntoView({ block: "start" });
      }
    })
    .catch(() => {
      if (countEl) {
        countEl.textContent = isEn
          ? "Open this page over HTTP to browse all tables."
          : "Pro interaktivní katalog všech tabulek otevřete stránku přes HTTP.";
      }
    });

  const setMeta = (nextMeta) => {
    citationMeta = {
      snapshotDate: nextMeta?.snapshotDate || citationMeta.snapshotDate,
      version: nextMeta?.version || citationMeta.version,
    };
    if (sheetDialog && sheetDialog.open && activeSheetEntry) {
      openMobileInspector(activeSheetEntry, sheetOpener);
    } else if (!isPhone() && selectedId) {
      const current = datasets.find((d) => d.name === selectedId) || null;
      if (current) renderDesktopInspector(current);
    }
  };

  return { setMeta };
}
