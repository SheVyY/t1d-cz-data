// Turns a tool result into what the page draws: rows, headings and readable values.
import { VALUE_TEXTS } from "./mcp-examples.mjs";

const ROW_KEYS = ["rows", "clinics", "districts", "devices", "changes", "datasets"];
const MAX_GENERIC_COLUMNS = 12;
// Numbers that name something, a year or a code, never get a thousands separator.
const LABEL_FIELD = /^(year|entry_year)$|_(code|version)$/;

// Links in an answer come over the network, so only these addresses ever become a link: our own
// site, our repository and the offices that publish the registers.
const LINK_HOSTS = new Set([
  "data.sjednickou.cz",
  "data.csu.gov.cz",
  "data.mzcr.cz",
  "datanzis.uzis.gov.cz",
  "media.vzpstatic.cz",
  "opendata.sukl.gov.cz",
]);
const REPOSITORY_PATH = "/SheVyY/t1d-cz-data/";

export function safeUrl(value) {
  if (!URL.canParse(value)) return null;
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username || url.port) return null;
  const ours = url.hostname === "github.com" && url.pathname.startsWith(REPOSITORY_PATH);
  return ours || LINK_HOSTS.has(url.hostname) ? url.href : null;
}

const listOf = (value) => (Array.isArray(value) ? value : []);

export function readAnswer(content) {
  const key = ROW_KEYS.find((name) => Array.isArray(content?.[name]));
  const rows = key ? content[key] : [];
  return {
    rows,
    topics: listOf(content?.topics),
    total: content?.total_matched ?? rows.length,
    gaps: listOf(content?.known_data_gaps),
    caveats: listOf(content?.caveats),
    dataset: String(content?.dataset ?? ""),
    pageUrl: safeUrl(content?.source_url),
    generatedAt: String(content?.data_generated_at ?? "").slice(0, 10),
    officialSources: listOf(content?.official_sources).map((file) => ({
      name: String(file?.name ?? ""),
      url: safeUrl(file?.url),
      downloaded: String(file?.downloaded ?? ""),
    })),
    citation: String(content?.cite_as ?? ""),
  };
}

export function valueAt(row, path) {
  return path.split(".").reduce((value, part) => value?.[part], row);
}

/** Columns for a free question: every plain value, nested objects one level deep. */
export function genericColumns(rows) {
  // The server leaves empty fields out of a row, so the first row alone may miss a column.
  const paths = new Set();
  for (const [name, value] of rows.flatMap((row) => Object.entries(row ?? {}))) {
    if (value && typeof value === "object" && !Array.isArray(value)) {
      for (const inner of Object.keys(value)) paths.add(`${name}.${inner}`);
    } else paths.add(name);
  }
  return [...paths].slice(0, MAX_GENERIC_COLUMNS).map((path) => {
    const numeric = rows.some((row) => typeof valueAt(row, path) === "number");
    return [path, path, path, numeric && !LABEL_FIELD.test(path) ? "number" : "raw"];
  });
}

export function isNumericKind(kind) {
  return kind === "number" || kind === "percent" || kind === "czk";
}

/** An empty value stays empty: in this data it can mean "hidden for privacy", never zero. */
export function formatValue(value, kind, isEn) {
  if (value === null || value === undefined || value === "")
    return isEn ? "not stated" : "neuvedeno";
  const named = VALUE_TEXTS[kind]?.[value];
  if (named) return named[isEn ? 1 : 0];
  if (typeof value === "object") return JSON.stringify(value);
  if (typeof value !== "number" || !isNumericKind(kind)) return String(value);
  const number = new Intl.NumberFormat(isEn ? "en-US" : "cs-CZ", {
    maximumFractionDigits: 2,
    // Shares in one column keep the same length: 43,20 % under 17,25 %.
    minimumFractionDigits:
      (kind === "percent" || kind === "czk") && !Number.isInteger(value) ? 2 : 0,
  }).format(value);
  if (kind === "percent") return isEn ? `${number}%` : `${number} %`;
  if (kind === "czk") return isEn ? `CZK ${number}` : `${number} Kč`;
  return number;
}
