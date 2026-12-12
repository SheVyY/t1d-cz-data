// Shared metadata, download links, and Schema + DuckDB SQL + Citation inspector builder
// for the interactive dataset catalog on metodika.html / en/methodology.html.

const PORTAL_BASE = "https://data.sjednickou.cz";
const SAFE_DATASET_ID = /^[a-z0-9-]+$/;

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
  ["Předagregováno ÚZIS NR-04 (< 5 SDC)", "Pre-aggregated ÚZIS NR-04 (< 5 SDC)"],
  ["NR-04-77 + NR-05-01 (< 5 SDC)", "NR-04-77 + NR-05-01 (< 5 SDC)"],
  ["Katalog VZP (bez os. údajů)", "VZP catalog (no personal data)"],
  ["Předagregováno ÚZIS NR-04 (balení a Kč)", "Pre-aggregated ÚZIS NR-04 (packs & CZK)"],
  ["Předagregováno ÚZIS NR-04 (včetně buněk 1–4)", "Pre-aggregated ÚZIS NR-04 (incl. 1–4 cells)"],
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

function copyText(text, btn, isEn, announceStatus, statusMsg) {
  const orig = btn.textContent;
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

export function buildCatalogInspector({
  entry,
  resource,
  loadingSchema,
  rootPrefix,
  isEn,
  announceStatus,
  hideTitle = false,
}) {
  const frag = document.createDocumentFragment();
  if (!entry) {
    const empty = document.createElement("p");
    empty.className = "mobile-empty-row";
    empty.textContent = isEn
      ? "Select a table from the list to inspect its schema, DuckDB SQL, and citation."
      : "Vyberte tabulku ze seznamu pro zobrazení schématu, DuckDB SQL a citace.";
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
  const restText = [
    entry.timeRange,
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
  frag.appendChild(head);

  if (resource && resource.description) {
    const desc = document.createElement("p");
    desc.className = "catalog-insp-desc";
    desc.textContent = resource.description;
    frag.appendChild(desc);
  }

  // 1-tap DuckDB SQL over published Parquet
  const sqlSec = document.createElement("div");
  sqlSec.className = "catalog-insp-block";
  const sqlToolbar = document.createElement("div");
  sqlToolbar.className = "sql-toolbar";
  const sqlLbl = document.createElement("strong");
  sqlLbl.textContent = isEn ? "DuckDB SQL (Parquet over HTTPS)" : "DuckDB SQL (Parquet přes HTTPS)";
  const sqlText = `SELECT * FROM '${PORTAL_BASE}/data/parquet/${entry.name}.parquet' LIMIT 20;`;
  const sqlCopy = document.createElement("button");
  sqlCopy.type = "button";
  sqlCopy.className = "export-csv-btn";
  sqlCopy.setAttribute("data-catalog-copy-sql", entry.name);
  sqlCopy.textContent = isEn ? "Copy SQL" : "Kopírovat SQL";
  sqlCopy.addEventListener("click", () =>
    copyText(
      sqlText,
      sqlCopy,
      isEn,
      announceStatus,
      isEn ? "DuckDB SQL copied to clipboard." : "Dotaz DuckDB SQL zkopírován do schránky."
    )
  );
  sqlToolbar.append(sqlLbl, sqlCopy);
  const pre = document.createElement("pre");
  pre.className = "catalog-code-pre";
  pre.tabIndex = 0;
  const code = document.createElement("code");
  code.textContent = sqlText;
  pre.appendChild(code);
  sqlSec.append(sqlToolbar, pre);
  frag.appendChild(sqlSec);

  // 1-tap CC BY 4.0 citation
  const citeSec = document.createElement("div");
  citeSec.className = "catalog-insp-block";
  const citeToolbar = document.createElement("div");
  citeToolbar.className = "sql-toolbar";
  const citeLbl = document.createElement("strong");
  citeLbl.textContent = isEn ? "Citation (CC BY 4.0)" : "Citace tabulky (CC BY 4.0)";
  const srcList = (entry.sourceIds || []).join(", ");
  const citeText = isEn
    ? `Hozák, S. (2026). t1d-cz-data: ${titleText} [${entry.name}, ${entry.timeRange}]. ${PORTAL_BASE}/data/processed/${entry.name}.csv (CC BY 4.0; sources: ${srcList}).`
    : `Hozák, S. (2026). t1d-cz-data: ${titleText} [${entry.name}, ${entry.timeRange}]. ${PORTAL_BASE}/data/processed/${entry.name}.csv (CC BY 4.0; zdroje: ${srcList}).`;
  const citeCopy = document.createElement("button");
  citeCopy.type = "button";
  citeCopy.className = "export-csv-btn";
  citeCopy.setAttribute("data-catalog-copy-cite", entry.name);
  citeCopy.textContent = isEn ? "Copy citation" : "Kopírovat citaci";
  citeCopy.addEventListener("click", () =>
    copyText(
      citeText,
      citeCopy,
      isEn,
      announceStatus,
      isEn ? "Table citation copied to clipboard." : "Citace tabulky zkopírována do schránky."
    )
  );
  citeToolbar.append(citeLbl, citeCopy);
  const citeP = document.createElement("p");
  citeP.className = "catalog-cite-text";
  citeP.textContent = citeText;
  citeSec.append(citeToolbar, citeP);
  frag.appendChild(citeSec);

  // Column schema from lazy-loaded datapackage.json
  const schemaSec = document.createElement("div");
  schemaSec.className = "catalog-insp-block";
  const schemaHead = document.createElement("div");
  schemaHead.className = "sql-toolbar";
  const schemaLbl = document.createElement("strong");
  const fields = resource?.schema?.fields || [];
  schemaLbl.textContent = isEn
    ? `Columns (${fields.length || "…"})`
    : `Schéma sloupců (${fields.length || "…"})`;
  schemaHead.appendChild(schemaLbl);
  const pk = resource?.schema?.primaryKey;
  if (Array.isArray(pk) && pk.length > 0) {
    const pkSpan = document.createElement("span");
    pkSpan.className = "catalog-pk";
    pkSpan.textContent = `${isEn ? "Primary key" : "Primární klíč"}: ${pk.join(", ")}`;
    schemaHead.appendChild(pkSpan);
  }
  schemaSec.appendChild(schemaHead);

  if (loadingSchema) {
    const loading = document.createElement("p");
    loading.className = "catalog-schema-note";
    loading.textContent = isEn
      ? "Loading schema from data/datapackage.json…"
      : "Načítám schéma z data/datapackage.json…";
    schemaSec.appendChild(loading);
  } else if (fields.length > 0) {
    if (isEn) {
      const langNote = document.createElement("p");
      langNote.className = "catalog-schema-note";
      langNote.textContent =
        "Column definitions from Frictionless data/datapackage.json (Czech codebook descriptions).";
      schemaSec.appendChild(langNote);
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
      dd.textContent = f.description || "–";
      item.append(dt, dd);
      dl.appendChild(item);
    }
    schemaSec.appendChild(dl);
  } else {
    const err = document.createElement("p");
    err.className = "catalog-schema-note";
    err.textContent = isEn
      ? "Schema metadata unavailable offline; inspect data/datapackage.json directly."
      : "Metadata schématu nejsou offline dostupná; otevřete přímo data/datapackage.json.";
    schemaSec.appendChild(err);
  }

  frag.appendChild(schemaSec);
  return frag;
}
