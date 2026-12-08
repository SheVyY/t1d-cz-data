// Automatic, idempotent updater for `DATA_CHANGELOG.md`:
// - refreshes the top `AUTO:LATEST_SNAPSHOT` summary block from `summary-metrics.json`,
//   `provenance.json`, and `vzp-monthly-diff.json` on every `pnpm sync:docs` / `refresh-data.yml` run;
// - keeps one row per source fingerprint in the `AUTO:SNAPSHOT_LOG` table: the row of the current
//   fingerprint is rewritten from `summary-metrics.json`, older rows stay, newest date first
//   (zero duplicate rows on repeated runs);
// - never mutates historical milestone narratives below the automated blocks.
import { createHash } from "node:crypto";
import type { SummaryMetrics } from "./summary-metrics.ts";
import { formatMarkdownTable } from "./text-format.ts";

export type ProvenanceLike = {
  generatedAt: string;
  sources: Record<string, { sha256?: string; finalUrl?: string; lastModified?: string | null }>;
};

export type VzpDiffLike = {
  previous?: { version?: number | null };
  current?: { version?: number | null };
  counts?: { added?: number; removed?: number; changed?: number };
};

const SNAPSHOT_START = "<!-- AUTO:LATEST_SNAPSHOT:START -->";
const SNAPSHOT_END = "<!-- AUTO:LATEST_SNAPSHOT:END -->";
const LOG_START = "<!-- AUTO:SNAPSHOT_LOG:START -->";
const LOG_END = "<!-- AUTO:SNAPSHOT_LOG:END -->";

/**
 * Computes a deterministic 8-hex-character fingerprint over all sorted upstream source SHA-256
 * hashes plus dataset count so `DATA_CHANGELOG.md` logs a new history row only on real data changes.
 */
export function computeSourcesFingerprint(
  provenance: ProvenanceLike,
  datasetsCount: number
): string {
  const hash = createHash("sha256");
  hash.update(`datasets=${datasetsCount}\n`);
  const entries = Object.entries(provenance.sources ?? {}).sort(([a], [b]) => a.localeCompare(b));
  for (const [id, meta] of entries) {
    hash.update(`${id}:${meta.sha256 ?? ""}\n`);
  }
  return hash.digest("hex").slice(0, 8);
}

function renderLatestSnapshotBlock(
  metrics: SummaryMetrics,
  fingerprint: string,
  vzpDiff: VzpDiffLike | null
): string {
  const dateStr = metrics.generatedAt.slice(0, 10);
  const inv = metrics.inventory;
  const yrs = metrics.latestYears;
  const vzpPrev = vzpDiff?.previous?.version ? `v${vzpDiff.previous.version}` : "?";
  const vzpCurr = vzpDiff?.current?.version ? `v${vzpDiff.current.version}` : "?";
  const vzpSummary = vzpDiff?.counts
    ? `\`${vzpPrev} → ${vzpCurr}\` (+${vzpDiff.counts.added ?? 0} / -${vzpDiff.counts.removed ?? 0} / ~${vzpDiff.counts.changed ?? 0})`
    : "beze změny";

  return [
    SNAPSHOT_START,
    "",
    `## Aktuální datový snímek (automaticky aktualizováno: ${dateStr}, otisk \`${fingerprint}\`)`,
    "",
    `- **Rozsah dat:** **${inv.datasetsCount} tabulek** (přehled v [\`data/CATALOG.md\`](./data/CATALOG.md)), **${inv.totalSourceRowsMillionsCs} vstupních řádků**, **${inv.excelFullSheets} listů** v kompletním Excelu (\`t1d-cz-data.xlsx\`, přehled ${inv.excelOverviewSheets} listů), **${inv.chartsCount} vektorových SVG grafů** (${inv.chartsCount} CZ + ${inv.chartsCount} EN) a **${inv.sha256FilesCount} souborů** v \`data/SHA256SUMS\`.`,
    `- **Časové pokrytí registrů:** NDR \`NR-18-01\` ${yrs.ndrFirstYear ?? "?"}–${yrs.ndrLatestYear ?? "?"}, ČSÚ \`OBY02D\` 2010–${yrs.csuLatestYear ?? "?"}, NRHOSP \`NR-05-01\` 1994–${yrs.hospLatestYear ?? "?"}, 4znakové akutní \`NR-04-40\` 2010–${yrs.hospSubcodesLatestYear ?? "?"}, úhrady 7 pojišťoven \`NR-04-30\` 2021–${yrs.insurersLatestYear ?? "?"}, pomůcky \`NR-04-82\` 2024–${yrs.devicesLatestYear ?? "?"}.`,
    `- **Poslední měsíční změna VZP sk. 05:** ${vzpSummary} (detail v [\`reports/vzp-monthly-diff.md\`](./reports/vzp-monthly-diff.md) a [\`data/processed/vzp-reimbursement-changelog.csv\`](./data/processed/vzp-reimbursement-changelog.csv)).`,
    "",
    SNAPSHOT_END,
  ].join("\n");
}

function parseLogRows(blockContent: string): string[][] {
  const rows: string[][] = [];
  for (const rawLine of blockContent.split("\n")) {
    const line = rawLine.trim();
    if (!line.startsWith("|") || !line.endsWith("|")) continue;
    const cells = line
      .slice(1, -1)
      .split("|")
      .map((c) => c.trim());
    if (cells.length !== 6) continue;
    // Skip header row and separator row
    if (cells[0] === "Datum" || /^-+:?$/.test(cells[0]!)) continue;
    rows.push(cells);
  }
  return rows;
}

/**
 * Updates `DATA_CHANGELOG.md` in-place between the `AUTO:LATEST_SNAPSHOT` and `AUTO:SNAPSHOT_LOG`
 * markers without altering any historical milestone sections below them.
 */
export function syncDataChangelog(
  existingMd: string,
  metrics: SummaryMetrics,
  provenance: ProvenanceLike,
  vzpDiff: VzpDiffLike | null
): string {
  const sStart = existingMd.indexOf(SNAPSHOT_START);
  const sEnd = existingMd.indexOf(SNAPSHOT_END);
  const lStart = existingMd.indexOf(LOG_START);
  const lEnd = existingMd.indexOf(LOG_END);
  if (sStart === -1 || sEnd === -1 || lStart === -1 || lEnd === -1) {
    throw new Error(
      "DATA_CHANGELOG.md postrádá značky AUTO:LATEST_SNAPSHOT nebo AUTO:SNAPSHOT_LOG."
    );
  }

  const fingerprint = computeSourcesFingerprint(provenance, metrics.inventory.datasetsCount);
  const nextSnapshotBlock = renderLatestSnapshotBlock(metrics, fingerprint, vzpDiff);

  const existingLogInner = existingMd.slice(lStart + LOG_START.length, lEnd);
  const existingRows = parseLogRows(existingLogInner);

  const vzpVer = vzpDiff?.current?.version ? `v${vzpDiff.current.version}` : "-";
  const vzpDelta = vzpDiff?.counts
    ? ` (+${vzpDiff.counts.added ?? 0}/-${vzpDiff.counts.removed ?? 0}/~${vzpDiff.counts.changed ?? 0})`
    : "";
  const newRow = [
    metrics.generatedAt.slice(0, 10),
    `${vzpVer}${vzpDelta}`,
    String(metrics.inventory.datasetsCount),
    metrics.inventory.totalSourceRowsMillionsCs,
    `\`${fingerprint}\``,
    `${metrics.inventory.chartsCount} grafů, ${metrics.inventory.sha256FilesCount} SHA256 souborů`,
  ];

  // The row of the current fingerprint always carries the current summary-metrics values (it used
  // to keep whatever the first run wrote, even after a count was corrected). Rows of older
  // fingerprints are history and stay as written. Newest date first; rows of one date keep their
  // order, a new row goes above them.
  const others = existingRows.filter((r) => r[4] !== newRow[4]);
  const rows = [newRow, ...others]
    .map((row, index) => ({ row, index }))
    .sort((a, b) => b.row[0]!.localeCompare(a.row[0]!) || a.index - b.index)
    .map((entry) => entry.row);
  const logTable = formatMarkdownTable(
    ["Datum", "VZP sk. 05", "Tabulek", "Vstupních řádků", "Otisk zdrojů", "Výstupy"],
    ["left", "left", "right", "right", "left", "left"],
    rows
  ).join("\n");
  const nextLogBlock = `${LOG_START}\n\n${logTable}\n\n${LOG_END}`;

  const afterSnapshot =
    existingMd.slice(0, sStart) + nextSnapshotBlock + existingMd.slice(sEnd + SNAPSHOT_END.length);
  const lStart2 = afterSnapshot.indexOf(LOG_START);
  const lEnd2 = afterSnapshot.indexOf(LOG_END);
  return (
    afterSnapshot.slice(0, lStart2) + nextLogBlock + afterSnapshot.slice(lEnd2 + LOG_END.length)
  );
}
