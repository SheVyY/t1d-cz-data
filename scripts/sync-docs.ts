// Regenerates `data/processed/summary-metrics.json`, thematic `data/CATALOG.md`, and idempotently
// syncs repository-wide inventory counts across Markdown & HTML docs from a single source of truth.
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { syncDataChangelog, type ProvenanceLike, type VzpDiffLike } from "../src/changelog-sync.ts";
import { renderLlmsTxt, type StrictAllAgeSnapshot } from "../src/llms-txt.ts";
import { sha256File } from "../src/safe-fetch.ts";
import { listInventoryDocs, syncInventoryText } from "../src/inventory-sync.ts";
import { collectSummaryMetrics, renderCatalogMarkdown } from "../src/summary-metrics.ts";

const ROOT = process.cwd();

// Every Markdown and HTML page plus the citation metadata is synced (see `listInventoryDocs`).
// Generated files get their numbers from their own generator and `DATA_CHANGELOG.md` is updated
// only inside its `AUTO:*` markers below; `CHANGELOG.md` is history and is never rewritten.
const GENERATED = new Set([
  "DATA_CHANGELOG.md",
  "data/CATALOG.md",
  "data/datapackage.json",
  "reports/cz-t1d-overview.md",
]);

async function refreshDataChecksums(relDataPaths: string[]): Promise<void> {
  const shaPath = path.join(ROOT, "data", "SHA256SUMS");
  const existing = (await readFile(shaPath, "utf8")).trim().split("\n").filter(Boolean);
  const byFile = new Map<string, string>();
  for (const line of existing) {
    const idx = line.indexOf("  ");
    if (idx > 0) byFile.set(line.slice(idx + 2), line.slice(0, idx));
  }
  for (const rel of relDataPaths) {
    byFile.set(rel, await sha256File(path.join(ROOT, "data", rel)));
  }
  const nextLines = [...byFile.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([file, hash]) => `${hash}  ${file}`);
  await writeFile(shaPath, `${nextLines.join("\n")}\n`);
}

async function main() {
  // Two-pass ensures SHA256SUMS count already includes CATALOG.md & summary-metrics.json.
  const initialMetrics = await collectSummaryMetrics(ROOT);
  await writeFile(
    path.join(ROOT, "data", "processed", "summary-metrics.json"),
    `${JSON.stringify(initialMetrics, null, 2)}\n`
  );
  await writeFile(path.join(ROOT, "data", "CATALOG.md"), renderCatalogMarkdown(initialMetrics));
  await refreshDataChecksums(["CATALOG.md", "processed/summary-metrics.json"]);

  const metrics = await collectSummaryMetrics(ROOT);
  await writeFile(
    path.join(ROOT, "data", "processed", "summary-metrics.json"),
    `${JSON.stringify(metrics, null, 2)}\n`
  );
  await writeFile(path.join(ROOT, "data", "CATALOG.md"), renderCatalogMarkdown(metrics));

  const updatedFiles: string[] = [];
  for (const relPath of await listInventoryDocs(ROOT)) {
    if (GENERATED.has(relPath)) continue;
    const absPath = path.join(ROOT, relPath);
    const prev = await readFile(absPath, "utf8");
    const next = syncInventoryText(prev, metrics);
    if (next !== prev) {
      await writeFile(absPath, next);
      updatedFiles.push(relPath);
    }
  }

  await refreshDataChecksums(["CATALOG.md", "README.md", "processed/summary-metrics.json"]);

  // Regenerate docs/llms.txt (published at /llms.txt and /docs/llms.txt) from summary-metrics + strict NDR.
  let strictLatest: StrictAllAgeSnapshot | null = null;
  try {
    const strictDoc = JSON.parse(
      await readFile(
        path.join(ROOT, "data", "processed", "t1d-ndr-strict-insulin-only.json"),
        "utf8"
      )
    ) as { rows: Array<StrictAllAgeSnapshot & { age_band: string; sex: string }> };
    strictLatest =
      strictDoc.rows
        .filter((r) => r.age_band === "all" && r.sex === "all")
        .sort((a, b) => b.year - a.year)[0] ?? null;
  } catch {
    strictLatest = null;
  }
  const llmsPath = path.join(ROOT, "docs", "llms.txt");
  const nextLlms = renderLlmsTxt(metrics, strictLatest);
  let prevLlms = "";
  try {
    prevLlms = await readFile(llmsPath, "utf8");
  } catch {
    prevLlms = "";
  }
  if (nextLlms !== prevLlms) {
    await writeFile(llmsPath, nextLlms);
    updatedFiles.push("docs/llms.txt");
  }

  // Update DATA_CHANGELOG.md automated snapshot & append-only history log idempotently.
  const provenance = JSON.parse(
    await readFile(path.join(ROOT, "data", "processed", "provenance.json"), "utf8")
  ) as ProvenanceLike;
  let vzpDiff: VzpDiffLike | null = null;
  try {
    vzpDiff = JSON.parse(
      await readFile(path.join(ROOT, "data", "processed", "vzp-monthly-diff.json"), "utf8")
    ) as VzpDiffLike;
  } catch {
    vzpDiff = null;
  }
  const dataChangelogPath = path.join(ROOT, "DATA_CHANGELOG.md");
  const prevChangelog = await readFile(dataChangelogPath, "utf8");
  const nextChangelog = syncDataChangelog(prevChangelog, metrics, provenance, vzpDiff);
  if (nextChangelog !== prevChangelog) {
    await writeFile(dataChangelogPath, nextChangelog);
    updatedFiles.push("DATA_CHANGELOG.md");
  }

  console.log(
    `[sync:docs] summary-metrics.json + data/CATALOG.md (${metrics.inventory.datasetsCount} tabulek, ` +
      `${metrics.inventory.chartsCount} grafů, ${metrics.inventory.sha256FilesCount} SHA256 souborů, ` +
      `${metrics.inventory.totalSourceRowsMillionsCs} vstupních řádků; aktualizováno ${updatedFiles.length} souborů).`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
