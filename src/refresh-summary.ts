// What one data refresh changed, written for the body of its pull request.
// Why: the reviewer has to see at once which register moved and how far. A truncated or revised
// upstream file can pass every bound and still be wrong, and only a person spots that in time.
import { splitCsvLine } from "./csv.ts";

/** The provenance fields whose change means the upstream source itself changed. */
export type SourceMeta = { name: string; sha256: string; finalUrl: string; license: string };

/** One source whose file, address, licence or name differs from the committed provenance. */
export type SourceChange = {
  id: string;
  name: string;
  what: Array<"added" | "removed" | "file" | "url" | "license" | "name">;
};

/** Row-level difference of one published CSV table between the commit and the new build. */
export type TableChange = {
  table: string;
  rowsBefore: number;
  rowsAfter: number;
  /** Rows of the new file that the old file does not have (new or changed rows). */
  rowsDiffering: number;
  headerChanged: boolean;
  firstYearBefore: number | null;
  firstYearAfter: number | null;
  latestYearBefore: number | null;
  latestYearAfter: number | null;
};

/** A source whose server did not answer, kept at the file main already publishes. */
export type StaleSource = {
  id: string;
  name: string;
  lastModified: string | null;
  fetchedAt: string;
};

// A date as "22. 10. 2026", in Prague time so a file published after midnight keeps its day.
// An unreadable date is shown as the source sent it rather than as "Invalid Date".
function czDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("cs-CZ", { timeZone: "Europe/Prague" });
}

function waitingIntro(hosts: readonly string[]): string {
  const many = hosts.length > 1;
  const names = hosts.map((h) => `\`${h}\``).join(", ");
  return [
    `${many ? "Servery" : "Server"} ${names} při obnově ${many ? "neodpovídaly" : "neodpovídal"}.`,
    "Tyto zdroje zůstávají ve zveřejněné verzi, soubor sedí s otiskem SHA-256.",
    "Jestli mezitím vyšel novější, ukáže až další obnova.",
  ].join(" ");
}

/** Lines for sources that a stale refresh reused, with the dates readers need to judge their age. */
export function staleSourceLines(stale: readonly StaleSource[]): string[] {
  return stale.map((s) => {
    const published = s.lastModified
      ? `soubor z ${czDate(s.lastModified)}`
      : "datum souboru neuvedeno";
    return `- \`${s.id}\` (${s.name}): ${published}, staženo ${czDate(s.fetchedAt)}`;
  });
}

// A table that loses this share of its rows gets a warning line in the pull request.
const SHRINK_WARNING = 0.1;

/** Sources added, removed or changed between two provenance snapshots, sorted by id. */
export function diffSources(
  before: Readonly<Record<string, SourceMeta>>,
  after: Readonly<Record<string, SourceMeta>>
): SourceChange[] {
  const ids = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort();
  const changes: SourceChange[] = [];
  for (const id of ids) {
    const a = before[id];
    const b = after[id];
    if (!a || !b) {
      changes.push({ id, name: (b ?? a)!.name, what: [b ? "added" : "removed"] });
      continue;
    }
    const what: SourceChange["what"] = [];
    if (a.sha256 !== b.sha256) what.push("file");
    if (a.finalUrl !== b.finalUrl) what.push("url");
    if (a.license !== b.license) what.push("license");
    if (a.name !== b.name) what.push("name");
    if (what.length > 0) changes.push({ id, name: b.name, what });
  }
  return changes;
}

function parseTable(text: string): { header: string[]; rows: string[] } {
  const [head = "", ...rows] = text.replace(/\r\n/g, "\n").trimEnd().split("\n");
  return { header: splitCsvLine(head), rows: rows.filter((row) => row !== "") };
}

function yearSpan(header: string[], rows: string[]): { first: number | null; last: number | null } {
  const at = header.indexOf("year");
  let first: number | null = null;
  let last: number | null = null;
  if (at < 0) return { first, last };
  for (const row of rows) {
    const year = Number(splitCsvLine(row)[at]);
    if (!Number.isInteger(year)) continue;
    if (first === null || year < first) first = year;
    if (last === null || year > last) last = year;
  }
  return { first, last };
}

/**
 * Compares two versions of one CSV table. Rows are compared as whole lines, so a changed row
 * counts once in `rowsDiffering`. Returns null when header and rows are identical.
 */
export function diffTable(table: string, before: string | null, after: string): TableChange | null {
  const old = parseTable(before ?? "");
  const now = parseTable(after);
  const headerChanged = before !== null && old.header.join(",") !== now.header.join(",");
  const remaining = new Map<string, number>();
  for (const row of before === null ? [] : old.rows) {
    remaining.set(row, (remaining.get(row) ?? 0) + 1);
  }
  let rowsDiffering = 0;
  for (const row of now.rows) {
    const left = remaining.get(row) ?? 0;
    if (left > 0) remaining.set(row, left - 1);
    else rowsDiffering += 1;
  }
  const rowsBefore = before === null ? 0 : old.rows.length;
  if (!headerChanged && rowsDiffering === 0 && rowsBefore === now.rows.length) return null;
  const was = before === null ? { first: null, last: null } : yearSpan(old.header, old.rows);
  const is = yearSpan(now.header, now.rows);
  return {
    table,
    rowsBefore,
    rowsAfter: now.rows.length,
    rowsDiffering,
    headerChanged,
    firstYearBefore: was.first,
    firstYearAfter: is.first,
    latestYearBefore: was.last,
    latestYearAfter: is.last,
  };
}

const SOURCE_WORDS: Record<SourceChange["what"][number], string> = {
  added: "nový zdroj",
  removed: "zdroj zmizel",
  file: "jiný obsah souboru",
  url: "nová adresa",
  license: "jiná licence",
  name: "jiný název",
};

/**
 * Warnings a reviewer must read before merging: shrinking tables, a lost first year, an older
 * latest year. Why the first year: when ÚZIS moves a year into a new archive the catalogue does not
 * list yet, the build still passes but the table quietly starts a year later.
 */
export function tableWarnings(tables: readonly TableChange[]): string[] {
  const warnings: string[] = [];
  for (const t of tables) {
    if (t.headerChanged) warnings.push(`\`${t.table}\` má jiné sloupce.`);
    if (t.rowsBefore > 0 && (t.rowsBefore - t.rowsAfter) / t.rowsBefore >= SHRINK_WARNING) {
      warnings.push(
        `\`${t.table}\` ztratila ${t.rowsBefore - t.rowsAfter} z ${t.rowsBefore} řádků.`
      );
    }
    if (
      t.firstYearBefore !== null &&
      t.firstYearAfter !== null &&
      t.firstYearAfter > t.firstYearBefore
    ) {
      warnings.push(`\`${t.table}\` začíná rokem ${t.firstYearAfter}, dřív ${t.firstYearBefore}.`);
    }
    if (
      t.latestYearBefore !== null &&
      t.latestYearAfter !== null &&
      t.latestYearAfter < t.latestYearBefore
    ) {
      warnings.push(`\`${t.table}\` končí rokem ${t.latestYearAfter}, dřív ${t.latestYearBefore}.`);
    }
  }
  return warnings;
}

/** Hand-written texts of one table, keyed by field name (`titleCs`, `methodologyNoteCs`, ...). */
export type TableTexts = Readonly<Record<string, string>>;

/**
 * Tables whose last year moved on while their texts still name the old last year, with the field
 * names to check. Why: titles such as "2015–2025" are written by hand and do not follow the data.
 */
export function staleYearTexts(
  tables: readonly TableChange[],
  textsOf: (table: string) => TableTexts | undefined
): string[] {
  const lines: string[] = [];
  for (const t of tables) {
    const old = t.latestYearBefore;
    if (old === null || t.latestYearAfter === null || t.latestYearAfter <= old) continue;
    const mention = new RegExp(`(?<!\\d)${old}(?!\\d)`);
    const fields = Object.entries(textsOf(t.table) ?? {})
      .filter(([, text]) => mention.test(text))
      .map(([field]) => field);
    if (fields.length > 0) {
      lines.push(`\`${t.table}\` (rok ${old} → ${t.latestYearAfter}): ${fields.join(", ")}`);
    }
  }
  return lines;
}

function tableLine(t: TableChange): string {
  const rows =
    t.rowsBefore === t.rowsAfter
      ? `${t.rowsAfter} řádků`
      : `${t.rowsBefore} → ${t.rowsAfter} řádků`;
  const year =
    t.latestYearAfter === null
      ? ""
      : t.latestYearBefore !== null && t.latestYearBefore !== t.latestYearAfter
        ? `, poslední rok ${t.latestYearBefore} → ${t.latestYearAfter}`
        : `, poslední rok ${t.latestYearAfter}`;
  return `- \`${t.table}\`: ${rows}, nové nebo upravené ${t.rowsDiffering}${year}`;
}

/**
 * The pull request body: warnings first, then sources a down server kept unverified, then changed
 * sources and tables. Plain Markdown, Czech.
 */
export function renderRefreshSummary(
  sources: readonly SourceChange[],
  tables: readonly TableChange[],
  staleTexts: readonly string[] = [],
  waiting: { hosts: readonly string[]; sources: readonly StaleSource[] } = {
    hosts: [],
    sources: [],
  }
): string {
  const warnings = tableWarnings(tables);
  const parts = ["Automatická aktualizace ze zdrojů ÚZIS, ČSÚ, VZP a SÚKL."];
  if (warnings.length > 0) {
    parts.push(
      "## Před sloučením zkontrolovat",
      warnings.map((w) => `- ${w}`).join("\n"),
      "Může jít o opravu u zdroje, nebo o neúplný soubor. Porovnejte s webem zdroje."
    );
  }
  if (waiting.sources.length > 0) {
    parts.push(
      "## Neověřeno, čeká na server",
      waitingIntro(waiting.hosts),
      staleSourceLines(waiting.sources).join("\n")
    );
  }
  parts.push(
    "## Změněné zdroje",
    sources.length === 0
      ? "Žádný zdroj nemá nový soubor, změnil se jen výpočet."
      : sources
          .map((s) => `- \`${s.id}\` (${s.name}): ${s.what.map((w) => SOURCE_WORDS[w]).join(", ")}`)
          .join("\n"),
    ...(staleTexts.length > 0
      ? [
          "## Nový rok v datech",
          "Tyto texty v `src/schemas-*.ts` zmiňují dosavadní poslední rok. Zkontrolovat, jestli mají jít dál:",
          staleTexts.map((line) => `- [ ] ${line}`).join("\n"),
        ]
      : []),
    "## Změněné tabulky",
    tables.length === 0 ? "Žádná tabulka CSV se nezměnila." : tables.map(tableLine).join("\n"),
    "Prošly kontroly dat, schémat, ochrany malých buněk, typů a formátování."
  );
  return `${parts.join("\n\n")}\n`;
}
