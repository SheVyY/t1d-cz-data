// Per-chart CSV (#64): exactly the values a reader sees in a chart's tooltips, read from the
// rendered Vega scene, so the download matches the picture after every data refresh.
// Pure on purpose: render-charts.ts hands in the scene, tests hand in plain objects.
import { toCsv } from "./csv.ts";

export type ChartLang = "cs" | "en";
export type ChartCell = string | number;
/** `shown` repeats each row as the tooltip printed it ("68 109", "2025"), for the web table.
 * `byPanel` says the first column names the chart panel each row comes from. */
export type ChartTable = {
  columns: string[];
  rows: Record<string, ChartCell>[];
  shown: Record<string, string>[];
  byPanel?: boolean;
};

/** The parts of a Vega scenegraph node this module reads. */
export type SceneNode = {
  marktype?: string;
  role?: string;
  name?: string;
  items?: SceneNode[];
  tooltip?: unknown;
  text?: unknown;
};

type DisplayedNumber = { value: number; decimals: number; percent: boolean };

export const PANEL_COLUMN: Record<ChartLang, string> = { cs: "Část grafu", en: "Chart panel" };

// Separators d3-format writes for the render locales (scripts/render-charts.ts): CS groups with
// a no-break space and uses a decimal comma; EN groups with a comma.
const GROUP = { cs: "[\\u00a0\\u202f ]", en: "," } as const;
const DECIMAL = { cs: ",", en: "\\." } as const;
const numberSource = (lang: ChartLang) =>
  `([+\\u2212-]?)(\\d{1,3}(?:${GROUP[lang]}\\d{3})+|\\d+)(?:${DECIMAL[lang]}(\\d+))?`;
const CELL_RE = {
  cs: new RegExp(`^${numberSource("cs")}([\\u00a0\\u202f ]?%)?$`),
  en: new RegExp(`^${numberSource("en")}(\\s?%)?$`),
};
const LABEL_RE = {
  cs: new RegExp(numberSource("cs"), "g"),
  en: new RegExp(numberSource("en"), "g"),
};

function toDisplayedNumber(match: RegExpMatchArray, percent: boolean): DisplayedNumber | undefined {
  const [, sign = "", groupedInt = "", fraction = ""] = match;
  const integer = groupedInt.replace(/\D/g, "");
  // "09543" is a code (a VZP procedure), not a number: keep its leading zero as text.
  if (integer.length > 1 && integer.startsWith("0")) return undefined;
  const magnitude = Number(`${integer}${fraction ? `.${fraction}` : ""}`);
  return {
    value: sign === "" || sign === "+" ? magnitude : -magnitude,
    decimals: fraction.length,
    percent,
  };
}

/** Reads a tooltip value as Vega displayed it ("68 109", "−9,6", "55.7%"); text stays undefined. */
export function parseDisplayedNumber(text: string, lang: ChartLang): DisplayedNumber | undefined {
  const match = text.trim().match(CELL_RE[lang]);
  return match ? toDisplayedNumber(match, Boolean(match[4])) : undefined;
}

type TooltipEntry = { panel: number | undefined; tooltip: Record<string, unknown> };

function collectTooltips(node: SceneNode | undefined, out: TooltipEntry[] = []): TooltipEntry[] {
  for (const item of node?.items ?? []) {
    const tip = item.tooltip;
    if (node?.marktype && tip && typeof tip === "object" && !Array.isArray(tip)) {
      const panel = /^concat_(\d+)_/.exec(node.name ?? "")?.[1];
      out.push({
        panel: panel === undefined ? undefined : Number(panel),
        tooltip: tip as Record<string, unknown>,
      });
    }
    collectTooltips(item, out);
  }
  return out;
}

/**
 * One table per chart: the union of all tooltip fields in first-seen order, one row per distinct
 * tooltip. Numbers lose their display grouping but keep their value; a percent column says so in
 * its header. A chart with several tooltip panels gets a first column naming the panel.
 */
export function buildChartTable(
  root: SceneNode,
  lang: ChartLang,
  panelTitles: readonly (string | undefined)[] = []
): ChartTable {
  const entries = collectTooltips(root);
  const keys: string[] = [];
  const percentKeys = new Set<string>();
  const parsed = entries.map(({ panel, tooltip }) => {
    const row = new Map<string, ChartCell>();
    const shown = new Map<string, string>();
    for (const [key, raw] of Object.entries(tooltip)) {
      if (raw === null || raw === undefined || raw === "") continue;
      if (!keys.includes(key)) keys.push(key);
      if (typeof raw === "number") {
        row.set(key, raw);
        shown.set(key, String(raw));
        continue;
      }
      const text = String(raw).trim();
      const number = parseDisplayedNumber(text, lang);
      if (number?.percent) percentKeys.add(key);
      row.set(key, number ? number.value : text);
      shown.set(key, text);
    }
    return { panel, row, shown };
  });

  const merged = mergeMatchingRows(parsed);
  const withPanel = new Set(entries.map((e) => e.panel)).size > 1 && !panelsRepeat(merged);
  const header = (key: string) => (percentKeys.has(key) && !key.includes("%") ? `${key} (%)` : key);
  const panelName = (panel: number | undefined) =>
    panel === undefined ? "" : (panelTitles[panel] ?? String(panel + 1));
  const columns = [...(withPanel ? [PANEL_COLUMN[lang]] : []), ...keys.map(header)];

  const seen = new Set<string>();
  const rows: Record<string, ChartCell>[] = [];
  const shownRows: Record<string, string>[] = [];
  for (const { panel, row, shown } of merged) {
    const record: Record<string, ChartCell> = {};
    const shownRecord: Record<string, string> = {};
    if (withPanel) record[PANEL_COLUMN[lang]] = shownRecord[PANEL_COLUMN[lang]] = panelName(panel);
    for (const key of keys) {
      record[header(key)] = row.get(key) ?? "";
      shownRecord[header(key)] = shown.get(key) ?? "";
    }
    const id = JSON.stringify(columns.map((c) => record[c]));
    if (seen.has(id)) continue;
    seen.add(id);
    rows.push(record);
    shownRows.push(shownRecord);
  }
  return { columns, rows, shown: shownRows, ...(withPanel ? { byPanel: true } : {}) };
}

type ParsedRow = {
  panel: number | undefined;
  row: Map<string, ChartCell>;
  shown: Map<string, string>;
};

/** Two panels can plot two measures of the same rows (cases above, days below) with one shared
 * tooltip. Then the panel column would only repeat every row, so the table keeps one copy. */
function panelsRepeat(rows: readonly ParsedRow[]): boolean {
  const byPanel = new Map<number | undefined, string[]>();
  for (const { panel, row } of rows) {
    const cells = JSON.stringify([...row].sort(([a], [b]) => (a < b ? -1 : 1)));
    byPanel.set(panel, [...(byPanel.get(panel) ?? []), cells]);
  }
  const [first, ...rest] = [...byPanel.values()].map((cells) => JSON.stringify(cells.sort()));
  return rest.every((cells) => cells === first);
}

/** Rows from different layers that describe the same thing (same panel, same text cells, at least
 * one shared value and no conflicting one) become one row, so a year's total sits beside its
 * other figures instead of on a half-empty line of its own. */
function mergeMatchingRows(rows: readonly ParsedRow[]): ParsedRow[] {
  const merged: ParsedRow[] = [];
  for (const entry of rows) {
    const target = merged.find((m) => canMerge(m, entry));
    if (target) {
      for (const [key, value] of entry.row) target.row.set(key, value);
      for (const [key, text] of entry.shown) target.shown.set(key, text);
    } else
      merged.push({ panel: entry.panel, row: new Map(entry.row), shown: new Map(entry.shown) });
  }
  return sortNumericRows(merged);
}

/** A label layer may cover only some years, so merged rows can come out as 2021, 2022, 2025, 2023.
 * Rows without text cells are put back in order of their first value; other rows keep their place. */
function sortNumericRows(rows: ParsedRow[]): ParsedRow[] {
  const slots = rows.flatMap((entry, index) => (textCells(entry.row) === "[]" ? [index] : []));
  const firstNumber = (entry: ParsedRow) => {
    const value = entry.row.values().next().value;
    return typeof value === "number" ? value : Number.POSITIVE_INFINITY;
  };
  const sorted = slots.map((i) => rows[i]!).sort((a, b) => firstNumber(a) - firstNumber(b));
  const out = [...rows];
  slots.forEach((slot, i) => (out[slot] = sorted[i]!));
  return out;
}

function textCells(row: Map<string, ChartCell>): string {
  return JSON.stringify([...row].filter(([, value]) => typeof value === "string").sort());
}

function canMerge(a: ParsedRow, b: ParsedRow): boolean {
  if (a.panel !== b.panel || textCells(a.row) !== textCells(b.row)) return false;
  let shared = 0;
  for (const [key, value] of b.row) {
    if (!a.row.has(key)) continue;
    if (a.row.get(key) !== value) return false;
    shared += 1;
  }
  return shared > 0;
}

/** CSV with a byte order mark so Excel opens the Czech headers in UTF-8. */
export function chartTableToCsv(table: ChartTable): string {
  return `\uFEFF${toCsv(table.columns, table.rows)}`;
}

/** What the web table under a chart reads (#60): headers as in the CSV, which columns hold
 * numbers (right-aligned there) and every cell as the tooltip printed it, so a year stays "2025",
 * a VZP code is never grouped and "skryto (< 5)" stays words. "%" is said once, in the header.
 * `panels` marks a first column naming the chart panel: the page shows one table per panel. */
export type ChartWebTable = {
  columns: string[];
  numeric: boolean[];
  rows: string[][];
  panels?: true;
};

const PERCENT_TAIL = /[\u00a0\u202f ]?%$/;

export function chartTableToWebTable(table: ChartTable): ChartWebTable {
  const numeric = table.columns.map((column) =>
    table.rows.some((row) => typeof row[column] === "number")
  );
  const rows = table.shown.map((cells, r) =>
    table.columns.map((column) => {
      const text = cells[column] ?? "";
      return typeof table.rows[r]?.[column] === "number" ? text.replace(PERCENT_TAIL, "") : text;
    })
  );
  return { columns: table.columns, numeric, rows, ...(table.byPanel ? { panels: true } : {}) };
}

/** Text of every data label (text marks), never axis ticks, legends or titles. */
export function collectLabelTexts(node: SceneNode | undefined, out: string[] = []): string[] {
  for (const item of node?.items ?? []) {
    if (node?.marktype === "text" && node.role === "mark" && item.text != null) {
      out.push(Array.isArray(item.text) ? item.text.join(" ") : String(item.text));
    }
    collectLabelTexts(item, out);
  }
  return out;
}

// A unit of up to three letters may sit inside a range ("32k–42k").
const BEFORE_EXCLUDED = /(?:[\p{L}\d]|[<>≤≥]\s?|\d\p{L}{0,3}\s?[–-]\s?)$/u;
const AFTER_EXCLUDED = /^(?:\+|\p{L}{0,3}\s?[–-]\s?\d)/u;

/**
 * Numbers a label states as a value. Left out: ranges ("32–42", "32k–42k"), open ends ("60+",
 * "< 5") and digits inside names ("E10"), which describe a group rather than report a count.
 */
export function labelNumbers(text: string, lang: ChartLang): DisplayedNumber[] {
  const out: DisplayedNumber[] = [];
  for (const match of text.matchAll(LABEL_RE[lang])) {
    const start = match.index ?? 0;
    const end = start + match[0].length;
    if (BEFORE_EXCLUDED.test(text.slice(0, start))) continue;
    if (AFTER_EXCLUDED.test(text.slice(end))) continue;
    const number = toDisplayedNumber(match, /^\s?%/.test(text.slice(end)));
    if (number) out.push(number);
  }
  return out;
}

/**
 * Label numbers a reader cannot find in the table: no number cell rounds to them at the label's
 * own precision, and for whole numbers no text cell spells them ("40" in the group "40-49").
 */
export function missingLabelNumbers(
  labels: readonly string[],
  table: ChartTable,
  lang: ChartLang
): string[] {
  const cells = table.rows.flatMap((row) => Object.values(row));
  const values = cells.filter((v): v is number => typeof v === "number");
  const textIntegers = new Set(
    cells.flatMap((v) => (typeof v === "string" ? (v.match(/\d+/g) ?? []) : [])).map(Number)
  );
  const missing: string[] = [];
  for (const label of labels) {
    for (const { value, decimals } of labelNumbers(label, lang)) {
      const tolerance = 0.5 * 10 ** -decimals + 1e-9;
      if (values.some((v) => Math.abs(v - value) <= tolerance)) continue;
      if (decimals === 0 && textIntegers.has(value)) continue;
      missing.push(`${value} in "${label}"`);
    }
  }
  return missing;
}
