// Pure helpers for the metodika.html / en/methodology.html catalog inspector (#103):
// - lazy in-browser preview table rendering with explicit < 5 SDC privacy labels
// - pre-loaded Datasette Lite deep links and DuckDB Wasm Shell SQL helper
// - 4-language starter snippets (DuckDB SQL, Python, R, curl) and APA 7 / BibTeX citations
// - diacritic-insensitive Czech/English stem, column-name, and domain-synonym catalog search

export const PORTAL_BASE = "https://data.sjednickou.cz";
export const DUCKDB_SHELL_URL = "https://shell.duckdb.org/";
export const PREVIEW_ROW_LIMIT = 15;
export const SAFE_DATASET_ID = /^[a-z0-9-]+$/;

// Three SDC-protected tables that publish suppressed nulls without a suppression_flag column.
const IMPLICIT_SDC_TABLES = new Set([
  "t1d-ndr-trends",
  "t1d-ndr-transition",
  "t1d-hospitalizations-e10",
]);

// Numeric columns whose raw values are identifiers, calendar parts, or coordinates (no grouping).
const RAW_NUMBER_COLUMNS = new Set([
  "year",
  "entry_year",
  "month",
  "quarter",
  "max_month",
  "max_quarter",
  "months_covered",
  "age",
  "entry_age",
  "age_from",
  "prior_history_years",
  "previous_version",
  "current_version",
  "lat",
  "lon",
]);

/** Returns a pre-loaded Datasette Lite URL for a validated dataset ID, or null. */
export function buildDatasetteLiteUrl(datasetName) {
  const id = String(datasetName || "");
  if (!SAFE_DATASET_ID.test(id)) return null;
  const csvUrl = `${PORTAL_BASE}/data/processed/${id}.csv`;
  const url = new URL("https://lite.datasette.io/");
  url.searchParams.set("csv", csvUrl);
  return url.toString();
}

/** Returns the relative static JSON path for lazy row preview under an allowlisted root prefix. */
export function buildPreviewJsonUrl(datasetName, rootPrefix) {
  const id = String(datasetName || "");
  if (!SAFE_DATASET_ID.test(id)) return null;
  const safeRoot = rootPrefix === "../.." ? "../.." : "..";
  return `${safeRoot}/data/processed/${id}.json`;
}

/** Returns the relative URL of the compact pre-sliced 15-row catalog preview bundle. */
export function buildPreviewsBundleUrl(rootPrefix) {
  const safeRoot = rootPrefix === "../.." ? "../.." : "..";
  return `${safeRoot}/docs/catalog-previews.json`;
}

/** Returns a ready-to-run DuckDB SQL query over the published HTTPS Parquet file. */
export function buildDuckDbQuery(datasetName) {
  const id = String(datasetName || "");
  if (!SAFE_DATASET_ID.test(id)) return "";
  return `SELECT * FROM read_parquet('${PORTAL_BASE}/data/parquet/${id}.parquet') LIMIT 20;`;
}

/** Returns the 4-tab starter snippets (DuckDB SQL, Python, R, curl) for a validated table ID. */
export function buildStarterSnippets(datasetName) {
  const id = String(datasetName || "");
  if (!SAFE_DATASET_ID.test(id)) return [];
  const parquetUrl = `${PORTAL_BASE}/data/parquet/${id}.parquet`;
  const csvUrl = `${PORTAL_BASE}/data/processed/${id}.csv`;
  return [
    {
      id: "duckdb",
      label: "DuckDB SQL",
      code: buildDuckDbQuery(id),
    },
    {
      id: "python",
      label: "Python",
      code: `import pandas as pd\n\ndf = pd.read_parquet("${parquetUrl}")\nprint(df.head(15))`,
    },
    {
      id: "r",
      label: "R",
      code: `library(arrow)\n\ndf <- read_parquet("${parquetUrl}")\nhead(df, 15)`,
    },
    {
      id: "curl",
      label: "curl",
      code: `curl -sL "${csvUrl}" | head -n 20`,
    },
  ];
}

/** Builds per-table APA 7 and BibTeX citations hydrated from provenance.json metadata. */
export function buildTableCitations(
  entry,
  { isEn = false, snapshotDate = null, version = null, accessDate = null } = {}
) {
  const id = String(entry?.name || "");
  if (!SAFE_DATASET_ID.test(id)) return { apa: "", bibtex: "" };
  const today =
    accessDate instanceof Date && !Number.isNaN(accessDate.getTime()) ? accessDate : new Date();
  const todayIso = new Intl.DateTimeFormat("sv-SE").format(today);
  const todayText = new Intl.DateTimeFormat(isEn ? "en-US" : "cs-CZ", {
    day: "numeric",
    month: isEn ? "long" : "numeric",
    year: "numeric",
  }).format(today);
  const effectiveSnapshot =
    typeof snapshotDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(snapshotDate)
      ? snapshotDate
      : todayIso;
  const year = effectiveSnapshot.slice(0, 4);
  const effectiveVersion = version || "1.0.0";
  const title = (isEn ? entry.titleEn || entry.titleCs : entry.titleCs) || id;
  const cleanBibTitle = String(title).replace(/[{}]/g, "");
  const csvUrl = `${PORTAL_BASE}/data/processed/${id}.csv`;
  const srcList = Array.isArray(entry.sourceIds) ? entry.sourceIds.join(", ") : "";
  const timePart = entry.timeRange ? `, ${entry.timeRange}` : "";
  const srcEn = srcList ? `; sources: ${srcList}` : "";
  const srcCs = srcList ? `; zdroje: ${srcList}` : "";
  const bibKey = `hozak_${id.replace(/-/g, "_")}_${year}`;

  const apa = isEn
    ? `Hozák, S. (${year}). t1d-cz-data: ${title} (${id}${timePart}; Version ${effectiveVersion}, snapshot ${effectiveSnapshot}) [Data set]. Retrieved ${todayText}, from ${csvUrl} (CC BY 4.0${srcEn}).`
    : `Hozák, S. (${year}). t1d-cz-data: ${title} (${id}${timePart}; verze ${effectiveVersion}, stav dat ${effectiveSnapshot}) [datová sada]. Získáno ${todayText} z ${csvUrl} (CC BY 4.0${srcCs}).`;

  const timeParen = entry.timeRange ? ` (${entry.timeRange})` : "";
  const bibNote = isEn
    ? `Table ${id}${timeParen}${srcEn}; CC BY 4.0`
    : `Tabulka ${id}${timeParen}${srcCs}; CC BY 4.0`;

  const bibtex = [
    `@dataset{${bibKey},`,
    "  author    = {Hozák, Sebastian},",
    `  title     = {t1d-cz-data: ${cleanBibTitle}},`,
    `  year      = {${year}},`,
    `  date      = {${effectiveSnapshot}},`,
    `  version   = {${effectiveVersion}},`,
    `  url       = {${csvUrl}},`,
    `  urldate   = {${todayIso}},`,
    `  note      = {${bibNote}}`,
    "}",
  ].join("\n");

  return { apa, bibtex };
}

/** Extracts total row count and the first N rows from a published JSON object, preview slice, or array. */
export function extractPreviewRows(payload, limit = PREVIEW_ROW_LIMIT) {
  const all = Array.isArray(payload) ? payload : Array.isArray(payload?.rows) ? payload.rows : [];
  const cap = Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : PREVIEW_ROW_LIMIT;
  const declaredTotal =
    !Array.isArray(payload) && Number.isFinite(Number(payload?.totalRows))
      ? Math.max(all.length, Math.floor(Number(payload.totalRows)))
      : all.length;
  return { totalRows: declaredTotal, rows: all.slice(0, cap) };
}

/** Returns true when a null cell in this row represents < 5 SDC privacy suppression. */
export function isSdcSuppressedCell(row, colName, entry) {
  if (!entry || !String(entry.sdcModeCs || "").includes("< 5 SDC")) return false;
  if (colName === "suppression_flag") return false;
  if (row && typeof row.suppression_flag === "string") {
    return row.suppression_flag !== "none";
  }
  return IMPLICIT_SDC_TABLES.has(entry.name);
}

function isRawNumericColumn(colName) {
  const c = String(colName || "");
  return RAW_NUMBER_COLUMNS.has(c) || c.endsWith("_code") || c.endsWith("_id") || c === "postcode";
}

/** Formats one preview cell while preserving explicit < 5 SDC privacy labels and numeric readability. */
export function formatPreviewCell(value, colName, row, entry, isEn = false) {
  if (value === null || value === undefined || value === "") {
    if (isSdcSuppressedCell(row, colName, entry)) {
      return {
        text: isEn ? "suppressed (SDC)" : "skryto (SDC)",
        isSdc: true,
        isEmpty: false,
      };
    }
    return { text: "-", isSdc: false, isEmpty: true };
  }
  if (typeof value === "boolean") {
    return { text: value ? "true" : "false", isSdc: false, isEmpty: false };
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return { text: "-", isSdc: false, isEmpty: true };
    if (isRawNumericColumn(colName)) {
      return { text: String(value), isSdc: false, isEmpty: false };
    }
    return {
      text: value.toLocaleString(isEn ? "en-US" : "cs-CZ", { maximumFractionDigits: 4 }),
      isSdc: false,
      isEmpty: false,
    };
  }
  return { text: String(value), isSdc: false, isEmpty: false };
}

/** Renders a CSP-safe horizontal-scroll preview table for the first rows of a dataset. */
export function renderPreviewContent({
  entry,
  payload,
  resource = null,
  isEn = false,
  limit = PREVIEW_ROW_LIMIT,
}) {
  const wrap = document.createElement("div");
  wrap.className = "catalog-preview-body";
  const { totalRows, rows } = extractPreviewRows(payload, limit);
  if (rows.length === 0) {
    const empty = document.createElement("p");
    empty.className = "catalog-preview-status";
    empty.textContent = isEn ? "This table contains no rows." : "Tabulka neobsahuje žádné řádky.";
    wrap.appendChild(empty);
    return wrap;
  }

  const schemaFields = Array.isArray(resource?.schema?.fields) ? resource.schema.fields : [];
  const fieldTypes = new Map(schemaFields.map((f) => [f.name, f.type]));
  const cols = [];
  const seen = new Set();
  for (const f of schemaFields) {
    if (f && f.name && !seen.has(f.name)) {
      seen.add(f.name);
      cols.push(f.name);
    }
  }
  for (const r of rows) {
    if (!r || typeof r !== "object") continue;
    for (const k of Object.keys(r)) {
      if (!seen.has(k)) {
        seen.add(k);
        cols.push(k);
      }
    }
  }

  const numericCols = cols.map((c) => {
    const t = fieldTypes.get(c);
    if (t === "integer" || t === "number") return true;
    if (t) return false;
    return rows.some((r) => typeof r?.[c] === "number");
  });

  const meta = document.createElement("p");
  meta.className = "catalog-preview-meta";
  const totalStr = totalRows.toLocaleString(isEn ? "en-US" : "cs-CZ");
  meta.textContent = isEn
    ? `Showing ${rows.length} of ${totalStr} rows`
    : `Zobrazeno ${rows.length} z ${totalStr} řádků`;
  wrap.appendChild(meta);

  const titleText = (isEn ? entry.titleEn || entry.titleCs : entry.titleCs) || entry.name;
  const scroll = document.createElement("div");
  scroll.className = "catalog-preview-scroll";
  scroll.setAttribute("role", "region");
  scroll.setAttribute("tabindex", "0");
  scroll.setAttribute(
    "aria-label",
    isEn ? `Data preview: ${entry.name}` : `Náhled dat: ${entry.name}`
  );

  const table = document.createElement("table");
  table.className = "catalog-preview-table";
  const caption = document.createElement("caption");
  caption.className = "sr-only";
  caption.textContent = isEn ? `Preview: ${titleText}` : `Náhled: ${titleText}`;

  const thead = document.createElement("thead");
  const headTr = document.createElement("tr");
  cols.forEach((col, i) => {
    const th = document.createElement("th");
    th.setAttribute("scope", "col");
    if (numericCols[i]) th.className = "num";
    const code = document.createElement("code");
    code.textContent = col;
    th.appendChild(code);
    headTr.appendChild(th);
  });
  thead.appendChild(headTr);

  const tbody = document.createElement("tbody");
  let hasSuppressed = false;
  const sdcTitle = isEn
    ? "Suppressed under small-cell privacy (< 5 SDC, incl. complementary suppression); not zero"
    : "Skryto kvůli ochraně malých buněk (< 5 SDC, včetně doplňkového potlačení); nejde o nulu";

  for (const row of rows) {
    const tr = document.createElement("tr");
    cols.forEach((col, i) => {
      const cell = document.createElement(i === 0 ? "th" : "td");
      if (i === 0) cell.setAttribute("scope", "row");
      const fmt = formatPreviewCell(row?.[col], col, row, entry, isEn);
      cell.textContent = fmt.text;
      const cls = [];
      if (numericCols[i]) cls.push("num");
      if (fmt.isSdc) {
        hasSuppressed = true;
        cls.push("is-sdc");
        cell.setAttribute("title", sdcTitle);
      } else if (fmt.isEmpty) {
        cls.push("is-empty");
      }
      if (cls.length) cell.className = cls.join(" ");
      tr.appendChild(cell);
    });
    tbody.appendChild(tr);
  }

  table.append(caption, thead, tbody);
  scroll.appendChild(table);
  wrap.appendChild(scroll);

  if (hasSuppressed) {
    const note = document.createElement("p");
    note.className = "catalog-preview-sdc-note";
    note.textContent = isEn
      ? "suppressed (SDC): cell hidden for statistical disclosure control (primary 1–4 or complementary suppression; not zero)."
      : "skryto (SDC): buňka skryta kvůli ochraně důvěrnosti (primární 1–4 nebo doplňkové potlačení; nejde o nulu).";
    wrap.appendChild(note);
  }
  return wrap;
}

/** Renders a calm fallback message when lazy JSON preview loading fails. */
export function renderPreviewError(isEn = false) {
  const p = document.createElement("p");
  p.className = "catalog-preview-error";
  p.setAttribute("role", "status");
  p.textContent = isEn
    ? "Preview could not be loaded. Open this page over HTTP or download the CSV / JSON file above."
    : "Náhled se nepodařilo načíst. Otevřete stránku přes HTTP nebo stáhněte soubor CSV / JSON výše.";
  return p;
}

// Domain/brand keywords mapped to exact dataset IDs so searches for real device/drug brands,
// Czech inflections, and English clinical terms match before or after datapackage.json loads.
const DEVICE_BRAND_KEYWORDS =
  "dexcom g6 g7 one libre freestyle abbott medtronic minimed guardian simplera ypsopump mylife tandem tslim controliq dana accuchek medtrum touchcare camaps eversense glunovo sibionics contour onetouch wellion cgm fgm senzor senzory sensor sensors pumpa pumpy pump pumps vysilac transmitter prouzky strips glukometr glucometer jehly needles lancety pomucky devices uhrada uhrady reimbursement doplatek copay limit uhs";

const INSULIN_BRAND_KEYWORDS =
  "fiasp novorapid humalog lyumjev apidra tresiba toujeo lantus abasaglar levemir novomix xultophy suliqua inzulin inzuliny insulin insulins a10a";

const GLUCAGON_BRAND_KEYWORDS =
  "baqsimi glucagen glukagen glukagon glucagon nosni nasal injekcni injection h04aa01";

const TABLE_KEYWORDS = new Map([
  ["vzp-diabetes-devices", DEVICE_BRAND_KEYWORDS + " vzp pojistovna pojistovny insurer"],
  [
    "vzp-reimbursement-changelog",
    DEVICE_BRAND_KEYWORDS + " zmeny changelog vzp pojistovna pojistovny insurer",
  ],
  ["t1d-devices-by-age", DEVICE_BRAND_KEYWORDS + " vek age deti pediatric"],
  ["t1d-devices-quarterly", DEVICE_BRAND_KEYWORDS + " ctvrtletni quarterly deti pediatric"],
  ["t1d-devices-e10", DEVICE_BRAND_KEYWORDS + " e10"],
  [
    "t1d-insulins-by-insurer",
    INSULIN_BRAND_KEYWORDS +
      " pojistovna pojistovny insurer vzp uhrada uhrady naklady vydaje spending glukagon glucagon",
  ],
  [
    "t1d-devices-by-insurer",
    "pojistovna pojistovny pojistoven insurer insurers insurance payer vzp vozp cpzp ozp zpmv rbp zps 111 201 205 207 209 211 213 uhrada uhrady reimbursement spending vydaje naklady pomucky devices cgm senzor pumpa",
  ],
  [
    "t1d-devices-monthly",
    "mesicni monthly pomucky devices uhrada uhrady reimbursement spending vydaje cgm senzor pumpa",
  ],
  [
    "t1d-insulins-products-by-age",
    INSULIN_BRAND_KEYWORDS + " " + GLUCAGON_BRAND_KEYWORDS + " vek age deti pediatric",
  ],
  ["t1d-insulins-e10", INSULIN_BRAND_KEYWORDS + " " + GLUCAGON_BRAND_KEYWORDS + " e10"],
  [
    "t1d-insulins-by-age",
    "inzulin inzuliny insulin insulins glukagon glucagon a10a h04aa01 atc vek age deti pediatric",
  ],
  [
    "sukl-insulin-dispensing-by-region",
    INSULIN_BRAND_KEYWORDS +
      " lekarna lekarny pharmacy erecept vydej dispensing pero pen cartridge vial kraj region",
  ],
  [
    "sukl-glucagon-dispensing-by-region",
    GLUCAGON_BRAND_KEYWORDS + " lekarna lekarny pharmacy erecept vydej dispensing kraj region",
  ],
  [
    "t1d-hospitalizations-e10-subcodes",
    "dka ketoacidoza ketoacidosis koma coma hypoglykemie hypoglycemia hospitalizace hospitalization nemocnice inpatient e10",
  ],
  [
    "t1d-hospitalizations-e10",
    "hospitalizace hospitalization nemocnice inpatient urgentni akutni emergency e10 umrti deaths",
  ],
  [
    "t1d-hospitalizations-by-region",
    "hospitalizace hospitalization nemocnice inpatient kraj region",
  ],
  [
    "t1d-hospitalizations-by-age",
    "hospitalizace hospitalization nemocnice inpatient vek age deti pediatric",
  ],
  [
    "t1d-hospitalizations-intensive-care",
    "jip aro icu intenzivni intensive resuscitation hospitalizace hospitalization nemocnice inpatient dka ketoacidoza ketoacidosis",
  ],
  [
    "t1d-hospitalizations-length-of-stay",
    "delka pobytu length stay los osetrovaci dny bed days hospitalizace hospitalization nemocnice inpatient",
  ],
  [
    "t1d-hospitalizations-commuting-by-region",
    "dojizdeni nemocnice kraj bydliste jiny commuting region hospital hospitalizace hospitalization inpatient deti",
  ],
  [
    "t1d-pregnancy-hospitalizations-o24",
    "tehotenstvi tehotenska pregnancy pregnant gestacni gestational porod delivery o24 hospitalizace hospitalization",
  ],
  ["t1d-procedures-e10", "vykony procedures ambulance outpatient uhrada reimbursement e10"],
  [
    "t1d-procedures-by-specialty",
    "vykony procedures odbornost specialty lekar lekari ambulance outpatient",
  ],
  [
    "t1d-patients-by-specialty",
    "pacienti patients odbornost specialty lekar lekari ambulance diabetologie oftalmologie nefrologie",
  ],
  [
    "t1d-diabetes-types-overview",
    "typy diabetu types lada mody t1d t2d hba1c e10 e11 e12 e13 e14 o24 p70",
  ],
  [
    "t1d-ndr-trends",
    "trendy prevalence cgm fgm senzor senzory sensor pumpa pumpy pump deti youth umrti mortality deaths",
  ],
  [
    "t1d-ndr-trends-by-sex",
    "trendy pohlavi sex muzi zeny cgm fgm senzor sensor pumpa pump umrti mortality deaths",
  ],
  ["t1d-ndr-by-region", "kraj kraje regional region cgm fgm senzor sensor pumpa pump"],
  [
    "t1d-ndr-by-region-sex",
    "kraj kraje regional region pohlavi sex cgm fgm senzor sensor pumpa pump",
  ],
  [
    "t1d-ndr-by-district",
    "okres okresy district districts lau1 cgm senzor sensor pumpa pump deti youth",
  ],
  [
    "t1d-ndr-transition",
    "prechod tranzice transition dospivani adolescent youth adult 14 25 vypadek care gap senzor sensor pumpa pump",
  ],
  [
    "t1d-ndr-transition-cohort",
    "prechod tranzice transition kohorta cohort longitudinalni adolescent youth adult senzor sensor pumpa pump",
  ],
  [
    "t1d-ndr-age-sex-tech",
    "technologie cgm fgm rtcgm aid smycka closed loop senzor sensor pumpa pump vek age pohlavi sex",
  ],
  [
    "t1d-ndr-pediatric-age-bands",
    "deti detsky detske pediatric youth vek age pohlavi sex cgm fgm aid senzor sensor pumpa pump",
  ],
  [
    "t1d-ndr-onset-by-age",
    "novy zachyt incidence onset diagnoza diagnosis vek age senzor sensor pumpa pump",
  ],
  [
    "t1d-ndr-onset-adoption",
    "novy zachyt incidence onset diagnoza diagnosis deti pediatric youth senzor sensor pumpa pump aid",
  ],
  [
    "t1d-ndr-onset-adoption-by-sex",
    "novy zachyt incidence onset diagnoza diagnosis deti pediatric youth pohlavi sex senzor sensor pumpa pump",
  ],
  [
    "t1d-ndr-onset-rates-by-age-sex",
    "novy zachyt incidence onset diagnoza diagnosis mira rate vek age pohlavi sex",
  ],
  [
    "t1d-regional-rates-esp2013",
    "kraj kraje regional region mira rate esp2013 standardizace clinic pracoviste",
  ],
  [
    "t1d-district-rates",
    "okres okresy district districts lau1 mira rate deti youth clinic pracoviste",
  ],
  ["t1d-ndr-strict-insulin-only", "prisna kohorta strict insulin only odhad estimate t1d"],
  ["t1d-ndr-adjunct-therapy", "pridatna adjunct metformin sglt2 glp1 ozempic non insulin"],
  [
    "t1d-ndr-device-persistence",
    "pumpa senzor ukonceni preruseni prestali vydrz persistence discontinuation stop pump sensor cgm fgm",
  ],
  [
    "t1d-deaths-underlying-cause",
    "umrti smrt pricina priciny zemreli mortality deaths cause of death e11",
  ],
  ["t1d-ndr-mortality-smr", "umrtnost umrti mortality deaths smr"],
  [
    "t1d-clinics-by-region",
    "pracoviste klinika kliniky clinic clinics ambulance diabetologie lekar lekari nemocnice kraj region deti pediatric",
  ],
  [
    "t1d-clinics-by-district",
    "pracoviste klinika kliniky clinic clinics ambulance diabetologie lekar lekari okres district deti pediatric",
  ],
  [
    "t1d-clinics-sites",
    "pracoviste klinika kliniky clinic clinics ambulance diabetologie lekar lekari nemocnice hospital seznam adresy",
  ],
  [
    "t1d-cds-networks-by-region",
    "cds centra center centers clinic clinics podiatrie podiatry edukace education psychologie psychology vyziva nutricni nutrition site networks kraj region",
  ],
  [
    "t1d-device-commuting-by-district",
    "dojizdeni commuting migrace okres district preskripce prescribing senzor sensor cgm pumpa pump",
  ],
  [
    "t1d-device-prescribing-by-region",
    "preskripce predepisovani prescribing lekar pracoviste clinic kraj region cgm senzor sensor pumpa pump uhrada reimbursement",
  ],
  [
    "t1d-device-prescribing-by-site-type",
    "preskripce predepisovani prescribing lekar pracoviste clinic nemocnice hospital cgm senzor sensor pumpa pump uhrada reimbursement",
  ],
]);

const SYNONYM_GROUPS = [
  [
    "pojistovna",
    "pojistovny",
    "pojistoven",
    "pojistovnam",
    "pojistovnou",
    "pojistovnach",
    "insurer",
    "insurers",
    "insurance",
    "payer",
    "payers",
  ],
  ["senzor", "senzory", "senzoru", "senzorem", "senzorech", "sensor", "sensors", "cgm", "fgm"],
  ["pumpa", "pumpy", "pump", "pumpou", "pumpu", "pumpach", "pumpami", "pumps"],
  [
    "kraj",
    "kraje",
    "kraju",
    "krajich",
    "krajske",
    "krajsky",
    "krajska",
    "region",
    "regions",
    "regional",
  ],
  ["okres", "okresy", "okresu", "okresni", "okresech", "district", "districts", "lau1"],
  [
    "deti",
    "detsky",
    "detske",
    "detskych",
    "detska",
    "mladez",
    "mladeze",
    "child",
    "children",
    "kids",
    "pediatric",
    "paediatric",
    "youth",
  ],
  [
    "uhrada",
    "uhrady",
    "uhrad",
    "hrazene",
    "hrazenych",
    "doplatek",
    "doplatky",
    "reimbursement",
    "reimbursements",
    "copay",
    "copays",
    "copayment",
    "copayments",
    "spending",
    "cost",
    "costs",
  ],
  ["dka", "ketoacidoza", "ketoacidozy", "ketoacidozou", "ketoacidosis"],
  [
    "hospitalizace",
    "hospitalizaci",
    "hospitalization",
    "hospitalizations",
    "inpatient",
    "nemocnice",
    "nemocnicni",
  ],
  ["klinika", "kliniky", "ambulance", "ambulanci", "pracoviste", "pracovist", "clinic", "clinics"],
  ["tehotenstvi", "tehotenska", "tehotenske", "gestacni", "pregnancy", "pregnant", "gestational"],
  ["umrtnost", "umrtnosti", "umrti", "mortality", "death", "deaths", "smr"],
  ["prechod", "prechodu", "tranzice", "tranzicni", "transition", "adolescent"],
  ["glukagon", "glukagonu", "glucagon", "baqsimi", "glucagen", "glukagen"],
  ["inzulin", "inzuliny", "inzulinu", "insulin", "insulins"],
  ["dojizdeni", "dojizdi", "commuting", "commute"],
  ["preskripce", "preskripci", "predepisovani", "prescribing", "prescription", "prescriptions"],
  ["lekarna", "lekarny", "lekarnach", "pharmacy", "pharmacies", "dispensing", "vydej", "erecept"],
  ["vykon", "vykony", "vykonu", "procedure", "procedures"],
  ["odbornost", "odbornosti", "specialty", "specialties"],
  ["jip", "aro", "icu", "intenzivni", "intensive"],
  ["incidence", "onset", "zachyt"],
];

const TOKEN_EXPANSIONS = new Map();
for (const group of SYNONYM_GROUPS) {
  for (const term of group) {
    const prev = TOKEN_EXPANSIONS.get(term);
    TOKEN_EXPANSIONS.set(term, prev ? [...new Set([...prev, ...group])] : group);
  }
}

function normalizeSearchText(text) {
  return String(text || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\bco[-\s]+pay(ments?|s)?\b/g, (_, suf = "") => `copay${suf}`)
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function expandQueryToken(tok) {
  const mapped = TOKEN_EXPANSIONS.get(tok);
  if (mapped) return mapped;
  const out = [tok];
  // Light inflection fallback for longer unmapped words (never strips short 2-4 char codes like sukl).
  if (tok.length >= 6 && tok.endsWith("es")) out.push(tok.slice(0, -2));
  else if (tok.length >= 5 && tok.endsWith("s")) out.push(tok.slice(0, -1));
  if (tok.length >= 6 && /(?:ami|ech|ich|ovy|ove|ova|ych|ymi)$/.test(tok)) {
    out.push(tok.slice(0, -3));
  } else if (tok.length >= 5 && /(?:y|i|u|e|a)$/.test(tok)) {
    out.push(tok.slice(0, -1));
  }
  return out;
}

/** Returns domain and brand search keywords associated with a dataset ID. */
export function tableKeywordsFor(entry) {
  return TABLE_KEYWORDS.get(entry?.name || "") || "";
}

/** Matches a catalog entry (plus optional datapackage resource) against a user query. */
export function matchesCatalogQuery(entry, resource, rawQuery) {
  const normQ = normalizeSearchText(rawQuery);
  if (!normQ) return true;
  const tokens = normQ.split(" ").filter(Boolean);
  if (tokens.length === 0) return true;

  const colNames = Array.isArray(resource?.schema?.fields)
    ? resource.schema.fields.map((f) => f?.name || "").join(" ")
    : "";
  const hay = normalizeSearchText(
    [
      entry?.titleCs,
      entry?.titleEn,
      entry?.descriptionEn || "",
      entry?.name,
      entry?.excelSheetName,
      Array.isArray(entry?.sourceIds) ? entry.sourceIds.join(" ") : "",
      resource?.description || "",
      resource?.description_en || "",
      colNames,
      tableKeywordsFor(entry),
    ].join(" ")
  );
  const hayPadded = ` ${hay} `;

  return tokens.every((tok) => {
    const variants = expandQueryToken(tok);
    return variants.some((v) => (v.length <= 3 ? hayPadded.includes(` ${v}`) : hay.includes(v)));
  });
}
