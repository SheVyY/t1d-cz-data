// One list of rules for every place where prose quotes an inventory number (tables, sheets,
// charts, checksummed files, input rows, ÚZIS source sets). `pnpm sync:docs` rewrites the numbers
// from `summary-metrics.json` with these rules and `tests/inventory-docs.test.ts` fails on any
// number the rules find that differs, so a count can no longer go stale in one file.
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { SummaryMetrics } from "./summary-metrics.ts";

/**
 * `re` must be global and unicode with exactly three groups: text before, the number, text after.
 * Word ends are written as `(?![\p{L}\p{N}])` because `\b` does not see Czech letters such as "ů".
 */
type InventoryRule = {
  readonly id: string;
  readonly re: RegExp;
  /** The value written by `pnpm sync:docs`, or null when the metric is absent in a test fixture. */
  readonly expected: (metrics: SummaryMetrics) => string | null;
  /** Other values that are also correct in this wording (for example the 14-sheet overview). */
  readonly alsoAllowed?: (metrics: SummaryMetrics) => readonly string[];
  /** A rule without rewrite only reports: the right value depends on which source is meant. */
  readonly reportOnly?: boolean;
  /** Picks the value from the words around the number, when one wording serves two metrics. */
  readonly inContext?: (metrics: SummaryMetrics, before: string, after: string) => string | null;
};

export type InventoryMismatch = {
  rule: string;
  line: number;
  found: string;
  expected: string;
  snippet: string;
};

const MONTHS_CS = [
  "leden",
  "únor",
  "březen",
  "duben",
  "květen",
  "červen",
  "červenec",
  "srpen",
  "září",
  "říjen",
  "listopad",
  "prosinec",
] as const;

const MONTHS_EN = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

function snapshotMonth(generatedAt: string | undefined, lang: "cs" | "en"): string | null {
  if (!generatedAt) return null;
  const m = /^(\d{4})-(\d{2})-/.exec(generatedAt);
  if (!m) return null;
  const monthIdx = Number(m[2]) - 1;
  const names = lang === "cs" ? MONTHS_CS : MONTHS_EN;
  const monthName = names[monthIdx];
  return monthName ? `${monthName} ${m[1]}` : null;
}

const datasets = (m: SummaryMetrics) => String(m.inventory.datasetsCount);
const charts = (m: SummaryMetrics) => String(m.inventory.chartsCount);
const svgs = (m: SummaryMetrics) => String(m.inventory.svgCount);
const shaFiles = (m: SummaryMetrics) => String(m.inventory.sha256FilesCount);
const fullSheets = (m: SummaryMetrics) => String(m.inventory.excelFullSheets);
const overviewSheets = (m: SummaryMetrics) => String(m.inventory.excelOverviewSheets);

// "N listů" serves both workbooks. Accepting either count let a grown overview (18 -> 19) be
// rewritten to the full count, so the workbook is read from the words: the one right after the
// number's own phrase ("18listý přehled", "50 listů v kompletním Excelu") wins, then the nearest
// name before it on the line. No name at all keeps the old rule: either count is accepted.
const OVERVIEW_WORD = /přehled|prehled|overview/iu;
const WORKBOOK_WORD = /přehled|prehled|overview|komplet|full|t1d-cz-data\.xlsx/giu;
export function sheetCountWorkbook(before: string, after: string): "overview" | "full" | null {
  const phrase = after.slice(0, 40).split(/[,;()[\]+|`\n]| (?:and|a|i|with|s) /u)[0]!;
  const own = phrase.match(WORKBOOK_WORD)?.[0];
  if (own) return OVERVIEW_WORD.test(own) ? "overview" : "full";
  const line = before.slice(before.lastIndexOf("\n") + 1);
  const last = [...line.matchAll(WORKBOOK_WORD)].at(-1)?.[0];
  if (!last) return null;
  return OVERVIEW_WORD.test(last) ? "overview" : "full";
}
const sheetsInContext = (m: SummaryMetrics, before: string, after: string) => {
  const workbook = sheetCountWorkbook(before, after);
  if (workbook == null) return null;
  return workbook === "overview" ? overviewSheets(m) : fullSheets(m);
};
const overviewKb = (m: SummaryMetrics) =>
  m.inventory.excelOverviewKb != null ? String(m.inventory.excelOverviewKb) : null;
const rowsCs = (m: SummaryMetrics) =>
  m.inventory.totalSourceRowsMillionsCs.replace(/\s+mil\.$/, "");
const rowsEn = (m: SummaryMetrics) => m.inventory.totalSourceRowsMillionsEn.replace(/M$/, "");
const snapshotYear = (m: SummaryMetrics) => m.generatedAt?.slice(0, 4) ?? null;
const clinicsTotal = (m: SummaryMetrics) =>
  m.kpis?.clinicsTotal != null ? String(m.kpis.clinicsTotal) : null;
const clinicsPediatric = (m: SummaryMetrics) =>
  m.kpis?.clinicsPediatric != null ? String(m.kpis.clinicsPediatric) : null;

/** Every way one source counter may be quoted in millions: 1 or 2 decimals, comma or point. */
function perSourceMillions(m: SummaryMetrics): string[] {
  const out = new Set<string>();
  for (const rows of Object.values(m.inventory.sourceRowsByCounter)) {
    for (const digits of [1, 2]) {
      const en = (rows / 1_000_000).toFixed(digits);
      out.add(en);
      out.add(en.replace(".", ","));
    }
  }
  return [...out];
}

/**
 * Register code → `provenance.json` row counter, for the source tables that quote one register's
 * rows. Why a map: the prose names the register, the counter is named after the build step.
 */
export const REGISTER_ROW_COUNTERS: Readonly<Record<string, string>> = {
  "NR-04-38": "uzisHospitalCommutingRowsScanned",
  "NR-04-30": "uzisDevicesInsurerRowsScanned",
  "NR-04-28": "uzisInsulinsInsurerRowsScanned",
  "NR-04-40": "uzisHosp4CharRowsScanned",
  "NR-05-01": "uzisHospRowsScanned",
};

/** A row count in millions as the source tables write it, Czech or English. */
export const PER_SOURCE_ROWS = /(\d+(?:[.,]\d+)?)(\s*(?:mil\.\s+řádků|M\s+rows))/u;

/** The one register code a line names, or null when it names none or several. */
export function lineRegister(line: string): string | null {
  const codes = new Set(line.match(/NR-\d{2}-\d{2}/g) ?? []);
  return codes.size === 1 ? [...codes][0]! : null;
}

/**
 * Rewrites the row count of every line that names exactly one mapped register, keeping its
 * decimals and separator. Why: a new year grows one register, and the total rules cannot tell
 * which source a per-source count belongs to. Lines with several registers quote the total.
 */
function syncPerSourceRows(content: string, m: SummaryMetrics): string {
  const lines = content.split("\n").map((line) => {
    const counter = REGISTER_ROW_COUNTERS[lineRegister(line) ?? ""];
    const rows = counter ? m.inventory.sourceRowsByCounter?.[counter] : undefined;
    if (rows === undefined) return line;
    return line.replace(PER_SOURCE_ROWS, (_: string, num: string, post: string) => {
      const digits = num.split(/[.,]/)[1]?.length ?? 0;
      const value = (rows / 1_000_000).toFixed(digits);
      return `${num.includes(",") ? value.replace(".", ",") : value}${post}`;
    });
  });
  return lines.join("\n");
}

export const INVENTORY_RULES: readonly InventoryRule[] = [
  // Published tables.
  {
    id: "tables-cs",
    re: /(^|[^\d,.])(\d+)(\s+(?:(?:zpracovaných|publikovaných|předpočítaných|Apache Parquet)\s+)*(?:tabulek|tabulkách|tabulkami)(?![\p{L}\p{N}]))/gmu,
    expected: datasets,
  },
  {
    id: "tables-without-personal-data-cs",
    // Every table but the clinic directory; the adjective form appears in LEGAL.md §2.
    re: /(^|[^\d,.])(\d+)(\s+ze\s+\d+\s+(?:publikovaných\s+)?tabulek(?![\p{L}\p{N}]))/gmu,
    expected: (m) => String(m.inventory.datasetsCount - 1),
  },
  {
    id: "tables-without-personal-data-jsonld-cs",
    re: /(^|[^\d,.])(\d+)(\s+agregovaných\/katalogových\s+tabulek(?![\p{L}\p{N}]))/gmu,
    expected: (m) => String(m.inventory.datasetsCount - 1),
  },
  {
    id: "tables-without-personal-data-en",
    re: /(^|[^\d,.])(\d+)(\s+of\s+the\s+\d+\s+(?:published\s+)?tables(?![\p{L}\p{N}]))/gmu,
    expected: (m) => String(m.inventory.datasetsCount - 1),
  },
  {
    id: "datasets-cs",
    re: /(^|[^\d,.])(\d+)(\s+datových sad(?![\p{L}\p{N}]))/gmu,
    expected: datasets,
  },
  {
    id: "parquet-files-cs",
    re: /(^|[^\d,.])(\d+)(\s+souborů\s+`\.parquet`)/gmu,
    expected: datasets,
  },
  {
    id: "tables-en",
    // A hyphen before the number is an element id (`vis-25-table`), not a count.
    re: /(^|[^\d,.-])(\d+)((?:\s+(?:(?:processed|published|typed Apache Parquet\/CSV)\s+)?tables|-table)(?![\p{L}\p{N}]))/gmu,
    expected: datasets,
  },
  // Excel sheets and overview workbook size.
  {
    id: "sheets",
    re: /(^|[^\d,.\/])(\d+)((?:\s*(?:listů|listý|listech|sheets)|-sheet)(?![\p{L}\p{N}]))/gmu,
    expected: fullSheets,
    alsoAllowed: (m) => [overviewSheets(m)],
    inContext: sheetsInContext,
  },
  {
    id: "sheets-pair-overview",
    re: /(^|[^\d,.])(\d+)(\s*\/\s*\d+\s+(?:sheets|listů)(?![\p{L}\p{N}]))/gmu,
    expected: overviewSheets,
  },
  {
    id: "sheets-pair-full",
    re: /(\d\s*\/\s*)(\d+)(\s+(?:sheets|listů)(?![\p{L}\p{N}]))/gu,
    expected: fullSheets,
  },
  {
    id: "excel-overview-kb",
    re: /((?:listů|sheets),\s*~)(\d+)(\s*KB(?![\p{L}\p{N}]))/gu,
    expected: overviewKb,
  },
  // Snapshot month and year in README headers.
  {
    id: "snapshot-month-cs",
    re: /(_(?:Snímek|Stav dat):\s+)([\p{L}]+\s+\d{4})(\s*·)/gu,
    expected: (m) => snapshotMonth(m.generatedAt, "cs"),
  },
  {
    id: "snapshot-month-en",
    re: /(_Snapshot:\s+)([A-Z][a-z]+\s+\d{4})(\s*·)/gu,
    expected: (m) => snapshotMonth(m.generatedAt, "en"),
  },
  // The same month in the README citations: no release exists yet, so they name the data, not a version.
  {
    id: "snapshot-citation-cs",
    re: /([Ss]tav dat:\s+)(\p{L}+\s+\d{4})([).;}])/gu,
    expected: (m) => snapshotMonth(m.generatedAt, "cs"),
  },
  {
    id: "snapshot-citation-en",
    re: /([Ss]napshot:\s+)([A-Z][a-z]+\s+\d{4})([).;}])/gu,
    expected: (m) => snapshotMonth(m.generatedAt, "en"),
  },
  // The publication year in the same citations follows the data, so January data never carry last year.
  {
    id: "citation-year",
    re: /((?:[Ss]tav dat|[Ss]napshot):\s+\p{L}+\s+\d{4}\.\s+)(\d{4})(\s+\[cit)/gu,
    expected: snapshotYear,
  },
  {
    id: "citation-year-apa",
    re: /(Hozák, S\. \()(\d{4})(\)\. _t1d-cz-data)/gu,
    expected: snapshotYear,
  },
  { id: "citation-year-bibtex", re: /(\byear\s+= \{)(\d{4})(\})/gu, expected: snapshotYear },
  {
    id: "citation-key-bibtex",
    re: /(\{hozak_t1d_cz_data_)(\d{4})(,)/gu,
    expected: snapshotYear,
  },
  // Registered diabetology care sites (NRPZS KPI).
  {
    id: "clinics-total-cs",
    re: /(^|[^\d,.])(\d+)(\s+(?:(?:registrovaných\s+)?diabetologických\s+pracovišť|pracovišť\s+diabetologie|registrovaných\s+pracovišť(?=\s*\()|celkem\s*\/\s*\d+\s+s\s+(?:dětským\s+oborem|dětskou\s+diabetologií)|míst,\s+\d+\s+dětských))/gmu,
    expected: clinicsTotal,
  },
  {
    id: "clinics-total-en",
    re: /(^|[^\d,.])(\d+)(\s+(?:diabetology\s+sites|total\s*\/\s*\d+\s+with\s+a\s+dedicated\s+pediatric))/gmu,
    expected: clinicsTotal,
  },
  {
    id: "clinics-pediatric-cs",
    re: /((?:dospělých,\s+|celkem\s*\/\s*|\d+\s+míst,\s+|diabetologie\s*\())(\d+)(\s+(?:s\s+(?:přesným\s+)?(?:dětským\s+)?oborem(?:\s+dětské)?|s\s+dětskou\s+diabetologií|dětských)(?![\p{L}\p{N}]))/gu,
    expected: clinicsPediatric,
  },
  {
    id: "clinics-pediatric-en",
    re: /((?:adult,\s+|total\s*\/\s*))(\d+)(\s+with\s+(?:a\s+)?dedicated\s+pediatric)/gu,
    expected: clinicsPediatric,
  },
  // Files listed in data/SHA256SUMS.
  {
    id: "sha-files-cs",
    re: /(^|[^\d,.-])(\d+)(\s+(?:kontrolovaných\s+)?soubor(?:ů|ech)(?![\p{L}\p{N}])(?!\s+`\.parquet`))/gmu,
    expected: shaFiles,
  },
  {
    id: "sha-files-en",
    re: /(^|[^\d,.-])(\d+)(\s+(?:checksummed output\s+)?files(?![\p{L}\p{N}]))/gmu,
    expected: shaFiles,
  },
  // Charts: one Vega-Lite spec gives one Czech and one English SVG.
  {
    id: "charts-cs",
    re: /(^|[^\d,.])(\d+)(\s+(?:(?:vektorových|publikačních|interaktivních|přístupných)\s+)*(?:SVG\s+)?(?:grafů|grafech)(?![\p{L}\p{N}]))/gmu,
    expected: charts,
  },
  {
    id: "charts-svg-cs",
    re: /(^|[^\d,.])(\d+)(\s+(?:publikačních\s+)?(?:vektorových|přístupných)\s+SVG(?![\p{L}\p{N}]))/gmu,
    expected: charts,
  },
  {
    id: "charts-en",
    re: /(^|[^\d,.])(\d+)(\s+(?:vector SVGs|publication-ready `\.svg` charts|accessible SVG charts|interactive charts|charts)(?![\p{L}\p{N}]))/gmu,
    expected: charts,
  },
  { id: "charts-cz-plus-en-1", re: /(\()(\d+)(\s+C[ZS]\s+\+\s+\d+\s+EN\))/gu, expected: charts },
  { id: "charts-cz-plus-en-2", re: /(\(\d+\s+C[ZS]\s+\+\s+)(\d+)(\s+EN\))/gu, expected: charts },
  { id: "svg-total", re: /(\()(\d+)(\s+SVG \+ Vega-Lite\))/gu, expected: svgs },
  // "N grafů (M SVG)" on the methodology pages: the bracket counts both languages.
  { id: "svg-total-bracket", re: /(\()(\d+)(\s+SVGs?\))/gu, expected: svgs },
  {
    id: "svg-total-en",
    re: /(^|[^\d,.])(\d+)(\s+WCAG-accessible SVG charts(?![\p{L}\p{N}]))/gmu,
    expected: svgs,
  },
  // Input rows: the total is rewritten, a per-source count is only checked.
  {
    id: "rows-total-cs",
    re: /(^|[^\d,.])(\d+,\d+)(\s+mil\.\s+vstupních řádků)/gmu,
    expected: rowsCs,
  },
  { id: "rows-total-cs-celkem", re: /(celkem\s+)(\d+,\d+)(\s+mil\.\s+řádků)/gu, expected: rowsCs },
  {
    id: "rows-total-cs-with-tables",
    re: /(\()(\d+,\d+)(\s+mil\.\s+řádků,\s+\d+\s+tabulek\))/gu,
    expected: rowsCs,
  },
  {
    id: "rows-any-cs",
    re: /(^|[^\d,.])(\d+(?:,\d+)?)(\s+mil\.\s+(?:vstupních\s+)?řádků)/gmu,
    expected: rowsCs,
    alsoAllowed: perSourceMillions,
    reportOnly: true,
  },
  {
    id: "rows-total-en",
    re: /(^|[^\d,.])(\d+\.\d+)(\s*(?:M|million)\s+(?:source|public register)\s+rows)/gmu,
    expected: rowsEn,
  },
  {
    id: "rows-any-en",
    re: /(^|[^\d,.])(\d+(?:\.\d+)?)(\s*(?:M|million)\s+(?:source\s+)?rows)/gmu,
    expected: rowsEn,
    alsoAllowed: perSourceMillions,
    reportOnly: true,
  },
  // ÚZIS open data sets and the registers they come from (counted from sources.json).
  {
    id: "uzis-sets-cs",
    re: /(^|[^\d,.])(\d+)(\s+(?:(?:otevřených|veřejných|oficiálních)\s+)?sad\s+(?:ze?\s+\d+\s+(?:veřejných\s+)?registrů|ÚZIS))/gmu,
    expected: (m) => String(m.inventory.uzisOpenDatasets),
  },
  {
    id: "uzis-sets-paren-cs",
    re: /(registrů\s+ÚZIS(?:\s+ČR)?\s*\()(\d+)(\s+sad\))/gu,
    expected: (m) => String(m.inventory.uzisOpenDatasets),
  },
  {
    id: "uzis-registers-cs",
    re: /(sad\s+ze?\s+)(\d+)(\s+(?:veřejných\s+)?registrů(?![\p{L}\p{N}]))/gu,
    expected: (m) => String(m.inventory.uzisRegisters),
  },
  {
    id: "uzis-registers-uzis-cs",
    re: /((?<!sad\s)ze?\s+)(\d+)(\s+(?:veřejných\s+)?registrů\s+ÚZIS(?![\p{L}\p{N}]))/gu,
    expected: (m) => String(m.inventory.uzisRegisters),
  },
  {
    id: "uzis-sets-en",
    re: /(^|[^\d,.])(\d+)(\s+(?:(?:open|official|public)\s+)?datasets\s+(?:from|across)\s+\d+)/gmu,
    expected: (m) => String(m.inventory.uzisOpenDatasets),
  },
  {
    id: "uzis-registers-en",
    re: /(datasets\s+(?:from|across)\s+)(\d+)(\s+(?:(?:public|official)\s+)?(?:UZIS CR\s+|ÚZIS ČR\s+)?registers)/gu,
    expected: (m) => String(m.inventory.uzisRegisters),
  },
];

function allowedValues(
  rule: InventoryRule,
  metrics: SummaryMetrics,
  expected: string
): Set<string> {
  return new Set([expected, ...(rule.alsoAllowed?.(metrics) ?? [])]);
}

/**
 * Rewrites every inventory number in `content` that differs from `metrics`. Idempotent; text
 * around the numbers is left alone.
 */
export function syncInventoryText(content: string, metrics: SummaryMetrics): string {
  let out = syncPerSourceRows(content, metrics);
  for (const rule of INVENTORY_RULES) {
    if (rule.reportOnly) continue;
    const expected = rule.expected(metrics);
    if (expected === null) continue;
    const allowed = allowedValues(rule, metrics, expected);
    out = out.replace(
      rule.re,
      (match: string, pre: string, num: string, post: string, at: number, all: string) => {
        const end = at + match.length;
        const want = rule.inContext?.(metrics, all.slice(0, at + pre.length), all.slice(end));
        if (want != null) return num === want ? match : `${pre}${want}${post}`;
        return allowed.has(num) ? match : `${pre}${expected}${post}`;
      }
    );
  }
  return out;
}

/** Lists every inventory number in `content` that differs from `metrics`. */
export function findInventoryMismatches(
  content: string,
  metrics: SummaryMetrics
): InventoryMismatch[] {
  const found: InventoryMismatch[] = [];
  for (const rule of INVENTORY_RULES) {
    const expected = rule.expected(metrics);
    if (expected === null) continue;
    const allowed = allowedValues(rule, metrics, expected);
    for (const m of content.matchAll(rule.re)) {
      const num = m[2]!;
      const at = (m.index ?? 0) + m[1]!.length;
      const end = (m.index ?? 0) + m[0].length;
      const want = rule.inContext?.(metrics, content.slice(0, at), content.slice(end));
      if (want != null ? num === want : allowed.has(num)) continue;
      found.push({
        rule: rule.id,
        line: content.slice(0, at).split("\n").length,
        found: num,
        expected: want ?? expected,
        snippet: content.slice(Math.max(0, at - 40), at + num.length + 40).replace(/\s+/g, " "),
      });
    }
  }
  return found;
}

// Release notes keep the numbers that were true when they were written.
const HISTORY_FILES = new Set(["CHANGELOG.md", "reports/vzp-monthly-diff.md"]);
const SKIP_DIRS = new Set([
  ".git",
  ".local",
  "node_modules",
  "data/processed",
  "data/dcat",
  "data/parquet",
  "data/excel",
  "visualizations",
  "tests",
  "src",
  "scripts",
]);
// The mobile menu quotes the overview sheet count in JS, and the Pages build writes the share
// card text into pages.yml, so both are checked like the prose.
const EXTRA_FILES = [
  ".github/workflows/pages.yml",
  ".zenodo.json",
  "CITATION.cff",
  "data/datapackage.json",
  "docs/mobile-shell.mjs",
];

/**
 * Repository-relative paths of every prose file that may quote an inventory number: all Markdown
 * and HTML outside generated data folders, plus the citation metadata files.
 */
export async function listInventoryDocs(rootDir: string): Promise<string[]> {
  const out: string[] = [];
  const walk = async (rel: string): Promise<void> => {
    const entries = await readdir(path.join(rootDir, rel), { withFileTypes: true });
    for (const entry of entries) {
      const child = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(child)) await walk(child);
      } else if (/\.(md|html)$/.test(entry.name) && !HISTORY_FILES.has(child)) {
        out.push(child);
      }
    }
  };
  await walk("");
  out.push("visualizations/README.md", ...EXTRA_FILES);
  return out.sort();
}

const DATA_CHANGELOG = "DATA_CHANGELOG.md";
const AUTO_END = "<!-- AUTO:SNAPSHOT_LOG:END -->";

/**
 * The part of a file the rules apply to. `DATA_CHANGELOG.md` is checked only down to the end of
 * its generated blocks; the dated history below them keeps the numbers of its day, and the
 * snapshot log table is skipped because each row describes an older snapshot.
 */
export function inventoryScope(relPath: string, content: string): string {
  if (relPath !== DATA_CHANGELOG) return content;
  const logStart = content.indexOf("<!-- AUTO:SNAPSHOT_LOG:START -->");
  const end = content.indexOf(AUTO_END);
  if (logStart === -1 || end === -1) return content;
  return content.slice(0, logStart);
}

/** Reads one inventory doc and returns the text the rules apply to. */
export async function readInventoryDoc(rootDir: string, relPath: string): Promise<string> {
  return inventoryScope(relPath, await readFile(path.join(rootDir, relPath), "utf8"));
}
