// Shared metadata, download links, lazy preview, browser tools, 4-language snippets,
// APA 7 / BibTeX citations, and schema inspector for metodika.html / en/methodology.html.
import {
  buildDatasetteLiteUrl,
  buildDuckDbQuery,
  buildPreviewJsonUrl,
  buildPreviewsBundleUrl,
  buildStarterSnippets,
  buildTableCitations,
  DUCKDB_SHELL_URL,
  PREVIEW_ROW_LIMIT,
  renderPreviewContent,
  renderPreviewError,
  SAFE_DATASET_ID,
} from "./catalog-preview.mjs";

export const CATALOG_SECTION_META = [
  {
    id: "all",
    shortCs: "Všechny",
    shortEn: "All",
    fullCs: "Všechny publikované tabulky",
    fullEn: "All published tables",
  },
  {
    id: "1",
    shortCs: "1. NDR",
    shortEn: "1. NDR",
    fullCs: "1. Epidemiologie, technologie a demografie (NDR + ČSÚ)",
    fullEn: "1. Epidemiology, Technology & Demographics (NDR + CZSO)",
  },
  {
    id: "2",
    shortCs: "2. Hospitalizace",
    shortEn: "2. Inpatient",
    fullCs: "2. Hospitalizace, DKA a ambulantní výkony (NRHOSP + NRHZS)",
    fullEn: "2. Hospitalizations, DKA & Outpatient Procedures (NRHOSP + NRHZS)",
  },
  {
    id: "3",
    shortCs: "3. Pomůcky a VZP",
    shortEn: "3. Devices & VZP",
    fullCs: "3. Zdravotnické prostředky a úhrady 7 pojišťoven (VZP + NR-04)",
    fullEn: "3. Medical Devices & 7-Insurer Spending (VZP + NR-04)",
  },
  {
    id: "4",
    shortCs: "4. Inzuliny",
    shortEn: "4. Insulins",
    fullCs: "4. Inzuliny a záchranný glukagon (NR-04-80)",
    fullEn: "4. Insulins & Rescue Glucagon (NR-04-80)",
  },
  {
    id: "5",
    shortCs: "5. Pracoviště",
    shortEn: "5. Clinics",
    fullCs: "5. Diabetologická pracoviště, sítě ČDS a preskripce (NRPZS + NR-04)",
    fullEn: "5. Diabetology Care Sites, ČDS Networks & Prescribing (NRPZS + NR-04)",
  },
  {
    id: "6",
    shortCs: "6. SÚKL",
    shortEn: "6. SÚKL",
    fullCs: "6. Výdej léčiv v lékárnách (SÚKL eRecept + DLP)",
    fullEn: "6. Pharmacy Dispensing (SÚKL eRecept + DLP)",
  },
];

const SDC_EN_MAP = new Map([
  ["Vlastní agregace (< 5 SDC)", "Custom aggregation (< 5 SDC)"],
  ["Agregováno v ÚZIS NR-04 (< 5 SDC)", "Pre-aggregated ÚZIS NR-04 (< 5 SDC)"],
  ["NR-04-77 + NR-05-01 (< 5 SDC)", "NR-04-77 + NR-05-01 (< 5 SDC)"],
  ["Katalog VZP (bez os. údajů)", "VZP catalog (no personal data)"],
  ["Agregováno v ÚZIS NR-04 (balení a Kč)", "Pre-aggregated ÚZIS NR-04 (packs & CZK)"],
  ["Agregováno v ÚZIS NR-04 (včetně buněk 1–4)", "Pre-aggregated ÚZIS NR-04 (incl. 1–4 cells)"],
  ["Součty pracovišť NRPZS", "NRPZS care-site totals"],
  ["Institucionální (GDPR čl. 6/1f)", "Institutional sites (GDPR Art. 6(1)(f))"],
  ["Součty pracovišť NRPZS + ČDS", "NRPZS + ČDS care-site totals"],
]);

export function fmtRowsCount(n, isEn) {
  const num = Number(n);
  if (!Number.isFinite(num)) return "–";
  const str = num.toLocaleString(isEn ? "en-US" : "cs-CZ");
  if (isEn) return `${str} ${num === 1 ? "row" : "rows"}`;
  if (num === 1) return `${str} řádek`;
  if (num >= 2 && num <= 4) return `${str} řádky`;
  return `${str} řádků`;
}

export function sdcLabelFor(entry, isEn) {
  const raw = entry.sdcModeCs || "";
  return isEn ? SDC_EN_MAP.get(raw) || raw : raw;
}

export function timeRangeFor(entry, isEn) {
  return isEn ? entry.timeRangeEn || entry.timeRange || "" : entry.timeRange || "";
}

export function copyText(text, btn, isEn, announceStatus, statusMsg) {
  const orig = btn.getAttribute("data-orig-label") || btn.textContent;
  btn.setAttribute("data-orig-label", orig || "");
  const done = () => {
    btn.textContent = isEn ? "Copied" : "Zkopírováno";
    if (typeof announceStatus === "function") announceStatus(statusMsg);
    setTimeout(() => {
      btn.textContent = orig;
    }, 1600);
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done, () => {
      window.prompt(isEn ? "Copy text:" : "Zkopírujte text:", text);
    });
  } else {
    window.prompt(isEn ? "Copy text:" : "Zkopírujte text:", text);
  }
}

async function defaultFetchJson(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

export function buildDownloadLinks(entry, rootPrefix, isEn) {
  const wrap = document.createElement("div");
  wrap.className = "catalog-dl-links";
  if (!SAFE_DATASET_ID.test(entry.name)) return wrap;

  const safeRoot = rootPrefix === "../.." ? "../.." : "..";
  const links = [
    { label: "CSV", href: `${safeRoot}/data/processed/${entry.name}.csv` },
    { label: "JSON", href: `${safeRoot}/data/processed/${entry.name}.json` },
    { label: "Parquet", href: `${safeRoot}/data/parquet/${entry.name}.parquet` },
  ];
  links.forEach((item, idx) => {
    if (idx > 0) {
      const dot = document.createElement("span");
      dot.className = "catalog-dot";
      dot.setAttribute("aria-hidden", "true");
      dot.textContent = "·";
      wrap.appendChild(dot);
    }
    const a = document.createElement("a");
    a.className = "catalog-dl-link";
    a.href = item.href;
    a.setAttribute("download", "");
    a.setAttribute(
      "aria-label",
      isEn ? `${item.label}, download ${entry.name}` : `${item.label}, stáhnout ${entry.name}`
    );
    a.textContent = item.label;
    wrap.appendChild(a);
  });
  return wrap;
}

function buildBrowserToolsRow({ entry, isEn, announceStatus }) {
  const datasetteUrl = buildDatasetteLiteUrl(entry.name);
  const sqlQuery = buildDuckDbQuery(entry.name);
  if (!datasetteUrl || !sqlQuery) return null;

  const row = document.createElement("div");
  row.className = "catalog-tools-row";

  const label = document.createElement("span");
  label.className = "catalog-tools-label";
  label.textContent = isEn ? "Open in browser:" : "Otevřít v prohlížeči:";

  const linksGroup = document.createElement("div");
  linksGroup.className = "catalog-tools-links";

  const dsLink = document.createElement("a");
  dsLink.className = "catalog-tool-link";
  dsLink.href = datasetteUrl;
  dsLink.target = "_blank";
  dsLink.rel = "noopener noreferrer";
  dsLink.setAttribute("data-catalog-datasette", entry.name);
  dsLink.textContent = "Datasette Lite ↗";

  const dot = document.createElement("span");
  dot.className = "catalog-dot";
  dot.setAttribute("aria-hidden", "true");
  dot.textContent = "·";

  const duckLink = document.createElement("a");
  duckLink.className = "catalog-tool-link";
  duckLink.href = DUCKDB_SHELL_URL;
  duckLink.target = "_blank";
  duckLink.rel = "noopener noreferrer";
  duckLink.setAttribute("data-catalog-duckdb-shell", entry.name);
  duckLink.textContent = "DuckDB Wasm Shell ↗";

  const copySqlBtn = document.createElement("button");
  copySqlBtn.type = "button";
  copySqlBtn.className = "catalog-tool-btn";
  copySqlBtn.setAttribute("data-catalog-copy-duckdb-shell", entry.name);
  copySqlBtn.textContent = isEn ? "Copy SQL for DuckDB Shell" : "Zkopírovat SQL pro DuckDB Shell";
  copySqlBtn.addEventListener("click", () =>
    copyText(
      sqlQuery,
      copySqlBtn,
      isEn,
      announceStatus,
      isEn
        ? "DuckDB SQL copied; paste into DuckDB Wasm Shell."
        : "Dotaz DuckDB SQL zkopírován; vložte jej do DuckDB Wasm Shell."
    )
  );

  linksGroup.append(dsLink, dot, duckLink, copySqlBtn);
  row.append(label, linksGroup);
  return row;
}

function buildPreviewSection({
  entry,
  resource,
  rootPrefix,
  isEn,
  announceStatus,
  hideTitle,
  previewCache,
  previewPending,
  viewState,
  onViewStateChange,
  fetchJson,
}) {
  const jsonUrl = buildPreviewJsonUrl(entry.name, rootPrefix);
  if (!jsonUrl) return null;

  const sec = document.createElement("div");
  sec.className = "catalog-insp-block catalog-preview-block";

  const toolbar = document.createElement("div");
  toolbar.className = "sql-toolbar";
  const lbl = document.createElement("strong");
  lbl.textContent = isEn ? "Table preview" : "Náhled tabulky";

  const rowCap =
    Number.isFinite(Number(entry.rowCount)) && Number(entry.rowCount) > 0
      ? Math.min(PREVIEW_ROW_LIMIT, Number(entry.rowCount))
      : PREVIEW_ROW_LIMIT;
  const openLabel = isEn
    ? `Preview first ${rowCap} rows`
    : `Zobrazit náhled (prvních ${rowCap} řádků)`;
  const closeLabel = isEn ? "Hide preview" : "Skrýt náhled";

  const panelId = `catalog-preview-${hideTitle ? "sheet" : "desk"}-${entry.name}`;
  const toggleBtn = document.createElement("button");
  toggleBtn.type = "button";
  toggleBtn.className = "district-action-btn catalog-preview-btn";
  toggleBtn.setAttribute("data-catalog-preview-toggle", entry.name);
  toggleBtn.setAttribute("aria-controls", panelId);

  const panel = document.createElement("div");
  panel.id = panelId;
  panel.className = "catalog-preview-panel";

  let isOpen = Boolean(viewState?.previewOpen);
  let activeReq = 0;
  const cache = previewCache || new Map();
  const pending = previewPending || new Map();
  const hasCustomFetcher = typeof fetchJson === "function";
  const loadJson = hasCustomFetcher ? fetchJson : defaultFetchJson;
  const bundleUrl = buildPreviewsBundleUrl(rootPrefix);

  const loadTablePreview = () => {
    if (hasCustomFetcher) return loadJson(jsonUrl);
    let bundlePromise = pending.get("__previews_bundle__");
    if (!bundlePromise) {
      bundlePromise = defaultFetchJson(bundleUrl)
        .then((bundle) => {
          const tables = bundle && typeof bundle.tables === "object" ? bundle.tables : null;
          if (tables) {
            for (const [name, slice] of Object.entries(tables)) {
              if (slice && !cache.has(name)) cache.set(name, slice);
            }
          }
          return tables;
        })
        .catch(() => null);
      pending.set("__previews_bundle__", bundlePromise);
    }
    return bundlePromise.then((tables) => {
      if (tables && tables[entry.name]) return tables[entry.name];
      return defaultFetchJson(jsonUrl);
    });
  };

  const syncToggleUi = () => {
    toggleBtn.setAttribute("aria-expanded", isOpen ? "true" : "false");
    toggleBtn.textContent = isOpen ? closeLabel : openLabel;
    panel.hidden = !isOpen;
  };

  const showPreview = (announce = false) => {
    if (cache.has(entry.name)) {
      const payload = cache.get(entry.name);
      panel.replaceChildren(
        renderPreviewContent({ entry, payload, resource, isEn, limit: PREVIEW_ROW_LIMIT })
      );
      if (announce && typeof announceStatus === "function") {
        announceStatus(
          isEn ? `Loaded preview for ${entry.name}.` : `Náhled tabulky ${entry.name} načten.`
        );
      }
      return;
    }

    const loadingP = document.createElement("p");
    loadingP.className = "catalog-preview-status";
    loadingP.textContent = isEn ? "Loading preview…" : "Načítám náhled…";
    panel.replaceChildren(loadingP);

    const reqId = ++activeReq;
    let promise = pending.get(entry.name);
    if (!promise) {
      promise = Promise.resolve()
        .then(() => loadTablePreview())
        .then((payload) => {
          cache.set(entry.name, payload);
          pending.delete(entry.name);
          return payload;
        })
        .catch((err) => {
          pending.delete(entry.name);
          throw err;
        });
      pending.set(entry.name, promise);
    }

    promise
      .then((payload) => {
        if (!isOpen || reqId !== activeReq) return;
        panel.replaceChildren(
          renderPreviewContent({ entry, payload, resource, isEn, limit: PREVIEW_ROW_LIMIT })
        );
        if (announce && typeof announceStatus === "function") {
          announceStatus(
            isEn ? `Loaded preview for ${entry.name}.` : `Náhled tabulky ${entry.name} načten.`
          );
        }
      })
      .catch(() => {
        if (!isOpen || reqId !== activeReq) return;
        panel.replaceChildren(renderPreviewError(isEn));
      });
  };

  toggleBtn.addEventListener("click", () => {
    isOpen = !isOpen;
    if (typeof onViewStateChange === "function") onViewStateChange({ previewOpen: isOpen });
    syncToggleUi();
    if (isOpen) showPreview(true);
  });

  syncToggleUi();
  if (isOpen) showPreview(false);

  toolbar.append(lbl, toggleBtn);
  sec.append(toolbar, panel);
  return sec;
}

function buildSnippetsSection({ entry, isEn, announceStatus, viewState, onViewStateChange }) {
  const snippets = buildStarterSnippets(entry.name);
  if (snippets.length === 0) return null;

  const sec = document.createElement("div");
  sec.className = "catalog-insp-block catalog-snippets-block";

  const toolbar = document.createElement("div");
  toolbar.className = "sql-toolbar";
  const lbl = document.createElement("strong");
  lbl.textContent = isEn
    ? "Starter code (Parquet / CSV over HTTPS)"
    : "Ukázkový kód (Parquet / CSV přes HTTPS)";

  let activeLang = snippets.some((s) => s.id === viewState?.snippetLang)
    ? viewState.snippetLang
    : "duckdb";

  const copyBtn = document.createElement("button");
  copyBtn.type = "button";
  copyBtn.className = "export-csv-btn";
  copyBtn.setAttribute("data-catalog-copy-snippet", entry.name);
  copyBtn.textContent = isEn ? "Copy" : "Kopírovat";

  const tabList = document.createElement("div");
  tabList.className = "catalog-snippet-tabs";
  tabList.setAttribute("role", "tablist");
  tabList.setAttribute("aria-label", isEn ? "Code language" : "Jazyk ukázkového kódu");

  const pre = document.createElement("pre");
  pre.className = "catalog-code-pre";
  pre.tabIndex = 0;
  const code = document.createElement("code");
  pre.appendChild(code);

  const tabButtons = [];
  const syncSnippet = () => {
    const current = snippets.find((s) => s.id === activeLang) || snippets[0];
    for (const btn of tabButtons) {
      const sel = btn.getAttribute("data-snippet-lang") === current.id;
      btn.setAttribute("aria-selected", sel ? "true" : "false");
      btn.setAttribute("tabindex", sel ? "0" : "-1");
    }
    code.textContent = current.code;
  };

  snippets.forEach((item, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "catalog-snippet-tab";
    btn.setAttribute("role", "tab");
    btn.setAttribute("data-snippet-lang", item.id);
    btn.textContent = item.label;
    btn.addEventListener("click", () => {
      activeLang = item.id;
      if (typeof onViewStateChange === "function") onViewStateChange({ snippetLang: activeLang });
      syncSnippet();
    });
    btn.addEventListener("keydown", (e) => {
      let next = null;
      if (e.key === "ArrowRight") next = (idx + 1) % snippets.length;
      else if (e.key === "ArrowLeft") next = (idx - 1 + snippets.length) % snippets.length;
      else if (e.key === "Home") next = 0;
      else if (e.key === "End") next = snippets.length - 1;
      if (next === null) return;
      e.preventDefault();
      activeLang = snippets[next].id;
      if (typeof onViewStateChange === "function") onViewStateChange({ snippetLang: activeLang });
      syncSnippet();
      tabButtons[next].focus();
    });
    tabList.appendChild(btn);
    tabButtons.push(btn);
  });

  copyBtn.addEventListener("click", () => {
    const current = snippets.find((s) => s.id === activeLang) || snippets[0];
    copyText(
      current.code,
      copyBtn,
      isEn,
      announceStatus,
      isEn
        ? `${current.label} snippet copied to clipboard.`
        : `Kód (${current.label}) zkopírován do schránky.`
    );
  });

  syncSnippet();
  toolbar.append(lbl, copyBtn);
  sec.append(toolbar, tabList, pre);
  return sec;
}

function buildCitationSection({
  entry,
  isEn,
  announceStatus,
  citationMeta,
  viewState,
  onViewStateChange,
}) {
  const citations = buildTableCitations(entry, {
    isEn,
    snapshotDate: citationMeta?.snapshotDate || null,
    version: citationMeta?.version || null,
  });
  if (!citations.apa) return null;

  const sec = document.createElement("div");
  sec.className = "catalog-insp-block catalog-cite-block";

  const toolbar = document.createElement("div");
  toolbar.className = "sql-toolbar";
  const lbl = document.createElement("strong");
  lbl.textContent = isEn ? "Table citation (CC BY 4.0)" : "Citace tabulky (CC BY 4.0)";

  let activeFmt = viewState?.citeFormat === "bibtex" ? "bibtex" : "apa";

  const btnGroup = document.createElement("div");
  btnGroup.className = "catalog-cite-actions";

  const apaBtn = document.createElement("button");
  apaBtn.type = "button";
  apaBtn.className = "export-csv-btn";
  apaBtn.setAttribute("data-catalog-copy-cite", "apa");
  apaBtn.textContent = isEn ? "Copy APA 7" : "Kopírovat APA 7";

  const bibBtn = document.createElement("button");
  bibBtn.type = "button";
  bibBtn.className = "export-csv-btn";
  bibBtn.setAttribute("data-catalog-copy-cite", "bibtex");
  bibBtn.textContent = isEn ? "Copy BibTeX" : "Kopírovat BibTeX";

  const citePre = document.createElement("pre");
  citePre.className = "catalog-cite-pre";
  citePre.tabIndex = 0;
  const citeCode = document.createElement("code");
  citePre.appendChild(citeCode);

  const syncCite = () => {
    const isBib = activeFmt === "bibtex";
    citeCode.textContent = isBib ? citations.bibtex : citations.apa;
    citePre.classList.toggle("is-prose", !isBib);
    apaBtn.setAttribute("aria-pressed", isBib ? "false" : "true");
    bibBtn.setAttribute("aria-pressed", isBib ? "true" : "false");
  };

  apaBtn.addEventListener("click", () => {
    activeFmt = "apa";
    if (typeof onViewStateChange === "function") onViewStateChange({ citeFormat: activeFmt });
    syncCite();
    copyText(
      citations.apa,
      apaBtn,
      isEn,
      announceStatus,
      isEn ? "APA 7 citation copied to clipboard." : "Citace APA 7 zkopírována do schránky."
    );
  });

  bibBtn.addEventListener("click", () => {
    activeFmt = "bibtex";
    if (typeof onViewStateChange === "function") onViewStateChange({ citeFormat: activeFmt });
    syncCite();
    copyText(
      citations.bibtex,
      bibBtn,
      isEn,
      announceStatus,
      isEn ? "BibTeX citation copied to clipboard." : "Citace BibTeX zkopírována do schránky."
    );
  });

  syncCite();
  btnGroup.append(apaBtn, bibBtn);
  toolbar.append(lbl, btnGroup);
  sec.append(toolbar, citePre);
  return sec;
}

export function buildCatalogInspector({
  entry,
  resource,
  loadingSchema,
  rootPrefix,
  isEn,
  announceStatus,
  hideTitle = false,
  citationMeta = null,
  previewCache = null,
  previewPending = null,
  viewState = null,
  onViewStateChange = null,
  fetchJson = null,
}) {
  const frag = document.createDocumentFragment();
  if (!entry) {
    const empty = document.createElement("p");
    empty.className = "mobile-empty-row";
    empty.textContent = isEn
      ? "Select a table from the list to inspect its preview, starter code, schema, and citation."
      : "Vyberte tabulku ze seznamu pro zobrazení náhledu, kódu, schématu a citace.";
    frag.appendChild(empty);
    return frag;
  }

  const titleText = isEn ? entry.titleEn || entry.titleCs : entry.titleCs;
  const secObj = CATALOG_SECTION_META.find((s) => s.id === String(entry.section));

  const head = document.createElement("div");
  head.className = "catalog-insp-head";
  if (!hideTitle) {
    const h3 = document.createElement("h3");
    h3.className = "catalog-insp-title";
    h3.textContent = titleText;
    head.appendChild(h3);
  }
  const metaLine = document.createElement("p");
  metaLine.className = "catalog-insp-meta";
  const slugCode = document.createElement("code");
  slugCode.textContent = entry.name;
  const periodText = timeRangeFor(entry, isEn);
  const restText = [
    periodText,
    fmtRowsCount(entry.rowCount, isEn),
    sdcLabelFor(entry, isEn),
    entry.excelSheetName ? `${isEn ? "Excel sheet" : "List Excel"}: ${entry.excelSheetName}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
  metaLine.append(slugCode, document.createTextNode(` · ${restText}`));
  head.appendChild(metaLine);

  if (secObj) {
    const secLine = document.createElement("p");
    secLine.className = "catalog-insp-sec";
    secLine.textContent = isEn ? secObj.fullEn : secObj.fullCs;
    head.appendChild(secLine);
  }

  const actionBar = document.createElement("div");
  actionBar.className = "catalog-insp-actions";
  actionBar.appendChild(buildDownloadLinks(entry, rootPrefix, isEn));

  const linkBtn = document.createElement("button");
  linkBtn.type = "button";
  linkBtn.className = "district-action-btn";
  linkBtn.textContent = isEn ? "Copy table link" : "Kopírovat odkaz";
  linkBtn.addEventListener("click", () => {
    const u = new URL(window.location.href);
    u.searchParams.set(isEn ? "table" : "tabulka", entry.name);
    u.searchParams.delete(isEn ? "tabulka" : "table");
    u.hash = "katalog-dat";
    copyText(
      u.toString(),
      linkBtn,
      isEn,
      announceStatus,
      isEn ? `Link to ${entry.name} copied.` : `Odkaz na tabulku ${entry.name} zkopírován.`
    );
  });
  actionBar.appendChild(linkBtn);
  head.appendChild(actionBar);

  const toolsRow = buildBrowserToolsRow({ entry, isEn, announceStatus });
  if (toolsRow) head.appendChild(toolsRow);
  frag.appendChild(head);

  const descText = isEn
    ? resource?.description_en || entry.descriptionEn || resource?.description || ""
    : resource?.description || "";
  if (descText) {
    const desc = document.createElement("p");
    desc.className = "catalog-insp-desc";
    desc.textContent = descText;
    frag.appendChild(desc);
  }

  const previewSec = buildPreviewSection({
    entry,
    resource,
    rootPrefix,
    isEn,
    announceStatus,
    hideTitle,
    previewCache,
    previewPending,
    viewState,
    onViewStateChange,
    fetchJson,
  });
  if (previewSec) frag.appendChild(previewSec);

  const snippetsSec = buildSnippetsSection({
    entry,
    isEn,
    announceStatus,
    viewState,
    onViewStateChange,
  });
  if (snippetsSec) frag.appendChild(snippetsSec);

  const citeSec = buildCitationSection({
    entry,
    isEn,
    announceStatus,
    citationMeta,
    viewState,
    onViewStateChange,
  });
  if (citeSec) frag.appendChild(citeSec);

  // Column schema from lazy-loaded datapackage.json, collapsed by default so the inspector stays
  // unclipped without pushing the methodology page past its vertical budget on initial load.
  const schemaSec = document.createElement("div");
  schemaSec.className = "catalog-insp-block";
  const fields = resource?.schema?.fields || [];
  const pk = resource?.schema?.primaryKey;
  const schemaDetails = document.createElement("details");
  schemaDetails.className = "catalog-schema-details";
  if (viewState?.schemaOpen) schemaDetails.open = true;
  schemaDetails.addEventListener("toggle", () => {
    if (typeof onViewStateChange === "function") {
      onViewStateChange({ schemaOpen: Boolean(schemaDetails.open) });
    }
  });

  const schemaSummary = document.createElement("summary");
  schemaSummary.className = "catalog-schema-summary";
  const schemaLbl = document.createElement("strong");
  schemaLbl.textContent = isEn
    ? `Columns (${fields.length || "…"})`
    : `Schéma sloupců (${fields.length || "…"})`;
  schemaSummary.appendChild(schemaLbl);
  if (Array.isArray(pk) && pk.length > 0) {
    const pkSpan = document.createElement("span");
    pkSpan.className = "catalog-pk";
    pkSpan.textContent = `${isEn ? "Primary key" : "Primární klíč"}: ${pk.join(", ")}`;
    schemaSummary.appendChild(pkSpan);
  }
  schemaDetails.appendChild(schemaSummary);

  const schemaBody = document.createElement("div");
  schemaBody.className = "catalog-schema-body";
  if (loadingSchema) {
    const loading = document.createElement("p");
    loading.className = "catalog-schema-note";
    loading.textContent = isEn
      ? "Loading schema from data/datapackage.json…"
      : "Načítám schéma z data/datapackage.json…";
    schemaBody.appendChild(loading);
  } else if (fields.length > 0) {
    if (isEn && fields.some((f) => !f.description_en)) {
      const langNote = document.createElement("p");
      langNote.className = "catalog-schema-note";
      langNote.textContent =
        "Some column definitions fall back to Czech codebook descriptions from data/datapackage.json.";
      schemaBody.appendChild(langNote);
    }
    const dl = document.createElement("dl");
    dl.className = "catalog-schema-list";
    for (const f of fields) {
      const item = document.createElement("div");
      item.className = "catalog-schema-item";
      const dt = document.createElement("dt");
      const nameCode = document.createElement("code");
      nameCode.textContent = f.name;
      const typeSpan = document.createElement("span");
      typeSpan.className = "catalog-col-type";
      const req = f.constraints?.required
        ? isEn
          ? "required"
          : "povinné"
        : isEn
          ? "nullable"
          : "nepovinné";
      typeSpan.textContent = `${f.type || "string"} · ${req}`;
      dt.append(nameCode, typeSpan);
      const dd = document.createElement("dd");
      dd.textContent = (isEn ? f.description_en || f.description : f.description) || "–";
      item.append(dt, dd);
      dl.appendChild(item);
    }
    schemaBody.appendChild(dl);
  } else {
    const err = document.createElement("p");
    err.className = "catalog-schema-note";
    err.textContent = isEn
      ? "Schema metadata unavailable offline; inspect data/datapackage.json directly."
      : "Metadata schématu nejsou offline dostupná; otevřete přímo data/datapackage.json.";
    schemaBody.appendChild(err);
  }

  schemaDetails.appendChild(schemaBody);
  schemaSec.appendChild(schemaDetails);
  frag.appendChild(schemaSec);
  return frag;
}
