// Regenerates `data/processed/summary-metrics.json`, thematic `data/CATALOG.md`, and idempotently
// syncs repository-wide inventory counts across Markdown & HTML docs from a single source of truth.
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { syncDataChangelog, type ProvenanceLike, type VzpDiffLike } from "../src/changelog-sync.ts";
import { renderLlmsTxt, type StrictAllAgeSnapshot } from "../src/llms-txt.ts";
import { parseChecksums, renderChecksums } from "../src/checksums.ts";
import { sha256File } from "../src/safe-fetch.ts";
import { listInventoryDocs, syncInventoryText } from "../src/inventory-sync.ts";
import { collectSummaryMetrics, renderCatalogMarkdown } from "../src/summary-metrics.ts";
import {
  loadChartCatalog,
  loadChartDataUrls,
  README_AUTO_END,
  README_AUTO_START,
  renderChartsReadmeBlock,
  replaceAutoBlock,
  syncChartTabLabels,
} from "../src/chart-catalog.ts";
import { formatForRepo } from "../src/format-output.ts";
import { listDocsHtml, pageLang, syncMetaDate } from "../src/meta-date-sync.ts";
import { readFallbackSizes, syncChartFallbacks } from "../src/chart-fallback-sync.ts";
import { readChartLimits, syncChartLimits } from "../src/chart-limit-sync.ts";
import { syncChartViews } from "../src/chart-views-sync.ts";
import { syncCopayAnswer } from "../src/copay-answer-sync.ts";
import { buildCatalogPreviewsBundle } from "../src/catalog-previews.ts";
import { syncDataCatalogJsonLd } from "../src/datacatalog-ld.ts";
import type { VzpDeviceRow } from "../docs/explorer-logic.mjs";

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
  const byFile = parseChecksums(await readFile(shaPath, "utf8"));
  for (const rel of relDataPaths) {
    byFile.set(rel, await sha256File(path.join(ROOT, "data", rel)));
  }
  await writeFile(shaPath, renderChecksums(byFile));
}

async function rewriteFile(
  relPath: string,
  update: (prev: string) => string | Promise<string>,
  updatedFiles: string[]
): Promise<void> {
  const absPath = path.join(ROOT, relPath);
  const prev = await readFile(absPath, "utf8");
  const next = await update(prev);
  if (next !== prev) {
    await writeFile(absPath, next);
    if (!updatedFiles.includes(relPath)) updatedFiles.push(relPath);
  }
}

// The README chart table and the web tab labels come from visualizations/charts.json.
async function syncChartCatalog(updatedFiles: string[]): Promise<void> {
  const catalog = await loadChartCatalog(ROOT);
  const dataByFile = await loadChartDataUrls(ROOT, catalog);
  const readme = "visualizations/README.md";
  const block = renderChartsReadmeBlock(catalog, dataByFile);
  await rewriteFile(
    readme,
    (prev) =>
      formatForRepo(replaceAutoBlock(prev, README_AUTO_START, README_AUTO_END, block), readme),
    updatedFiles
  );
  await rewriteFile("docs/index.html", (p) => syncChartTabLabels(p, catalog, "cs"), updatedFiles);
  await rewriteFile(
    "docs/en/index.html",
    (p) => syncChartTabLabels(p, catalog, "en"),
    updatedFiles
  );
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
  await syncChartCatalog(updatedFiles);
  for (const relPath of await listInventoryDocs(ROOT)) {
    if (GENERATED.has(relPath)) continue;
    await rewriteFile(relPath, (prev) => syncInventoryText(prev, metrics), updatedFiles);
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

  // Regenerate compact docs/catalog-previews.json (first 15 rows per table) so the catalog preview
  // UI never fetches multi-megabyte full JSON tables on click.
  const previewsPath = path.join(ROOT, "docs", "catalog-previews.json");
  const previewsBundle = await buildCatalogPreviewsBundle(ROOT, {
    generatedAt: metrics.generatedAt,
  });
  const nextPreviews = `${JSON.stringify(previewsBundle)}\n`;
  let prevPreviews = "";
  try {
    prevPreviews = await readFile(previewsPath, "utf8");
  } catch {
    prevPreviews = "";
  }
  if (nextPreviews !== prevPreviews) {
    await writeFile(previewsPath, nextPreviews);
    updatedFiles.push("docs/catalog-previews.json");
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
  // Every page: the snapshot date line follows provenance.json (src/meta-date-sync.ts), the CGM
  // copay sentence follows the VZP catalog (src/copay-answer-sync.ts) and the chart fallback
  // images take the size of their SVG (src/chart-fallback-sync.ts), and every chart gets its
  // Chart / Table switch (src/chart-views-sync.ts) and the sentence on what it does not show
  // (src/chart-limit-sync.ts).
  const generatedAt = provenance.generatedAt;
  const vzpRows = (
    JSON.parse(
      await readFile(path.join(ROOT, "data", "processed", "vzp-diabetes-devices.json"), "utf8")
    ) as { rows: VzpDeviceRow[] }
  ).rows;
  for (const rel of await listDocsHtml(ROOT)) {
    await rewriteFile(
      rel,
      async (prev) => {
        const lang = pageLang(rel);
        const dated = generatedAt ? syncMetaDate(prev, generatedAt, lang) : prev;
        const answered = syncCopayAnswer(dated, vzpRows, lang);
        const cataloged =
          (rel === "docs/metodika.html" || rel === "docs/en/methodology.html") && generatedAt
            ? syncDataCatalogJsonLd(answered, lang, generatedAt)
            : answered;
        const sizes = await readFallbackSizes(cataloged, path.join(ROOT, rel));
        const sized = syncChartFallbacks(cataloged, sizes);
        const limits = await readChartLimits(sized, path.join(ROOT, rel));
        const switched = syncChartViews(syncChartLimits(sized, limits), lang);
        return switched === prev ? prev : formatForRepo(switched, rel);
      },
      updatedFiles
    );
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
