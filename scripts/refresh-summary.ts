// Compares the fresh build with the last commit: decides whether a data pull request is needed
// and writes its body. Run by refresh-data.yml after the hard gate; prints no cell values.
// Usage: node scripts/refresh-summary.ts <body.md>
import { execFileSync } from "node:child_process";
import { appendFile, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { ProvenanceSchema, SourcesCatalogSchema } from "../src/contracts.ts";
import {
  diffSources,
  diffTable,
  renderRefreshSummary,
  staleYearTexts,
  type StaleSource,
  type TableChange,
  tableWarnings,
} from "../src/refresh-summary.ts";
import { DATASET_SCHEMAS } from "../src/schemas.ts";
import { parseHosts, sourcesOnHosts } from "../src/stale-reuse.ts";

const ROOT = process.cwd();
const OUT_DIR = path.join("data", "processed");

// The default 1 MB buffer is smaller than the biggest table; a cut-off read would look like a new table.
const git = (...args: string[]) =>
  execFileSync("git", args, { cwd: ROOT, encoding: "utf8", maxBuffer: 512 * 1024 * 1024 });

/** The file as committed in HEAD, or null only when HEAD does not have it. Any other failure throws. */
function committed(file: string): string | null {
  if (git("ls-tree", "--name-only", "HEAD", "--", file).trim() === "") return null;
  return git("show", `HEAD:${file}`);
}

async function main() {
  const bodyFile = process.argv[2];
  if (!bodyFile) throw new Error("Použití: node scripts/refresh-summary.ts <body.md>");

  const head = committed(`${OUT_DIR}/provenance.json`);
  if (head === null) throw new Error("V posledním commitu chybí data/processed/provenance.json");
  const before = ProvenanceSchema.parse(JSON.parse(head));
  const after = ProvenanceSchema.parse(
    JSON.parse(await readFile(path.join(ROOT, OUT_DIR, "provenance.json"), "utf8"))
  );
  const sources = diffSources(before.sources, after.sources);

  const tables: TableChange[] = [];
  for (const name of (await readdir(path.join(ROOT, OUT_DIR))).sort()) {
    if (!name.endsWith(".csv")) continue;
    const file = `${OUT_DIR}/${name}`;
    const change = diffTable(
      name.replace(/\.csv$/, ""),
      committed(file),
      await readFile(file, "utf8")
    );
    if (change) tables.push(change);
  }
  // Charts carry no timestamps, so any change there is a real one.
  const charts = git(
    "status",
    "--porcelain",
    "--",
    "visualizations/svg/",
    "visualizations/en/"
  ).trim();
  const hasDiff = sources.length > 0 || tables.length > 0 || charts !== "";

  const specs = new Map(DATASET_SCHEMAS.map((s) => [s.name, s]));
  const stale = staleYearTexts(tables, (name) => {
    const spec = specs.get(name);
    return (
      spec && {
        titleCs: spec.titleCs,
        titleEn: spec.titleEn,
        descriptionCs: spec.descriptionCs,
        methodologyNoteCs: spec.methodologyNoteCs,
      }
    );
  });
  // STALE_HOSTS: servers that did not answer, whose sources kept main's verified files.
  const waitingHosts = parseHosts(process.env.STALE_HOSTS);
  const catalog = SourcesCatalogSchema.parse(
    JSON.parse(await readFile(path.join(ROOT, "sources.json"), "utf8"))
  );
  const waiting: StaleSource[] = sourcesOnHosts(catalog.sources, waitingHosts).flatMap((s) => {
    const e = after.sources[s.id];
    return e
      ? [{ id: s.id, name: e.name, lastModified: e.lastModified, fetchedAt: e.fetchedAt }]
      : [];
  });
  await writeFile(
    bodyFile,
    renderRefreshSummary(sources, tables, stale, { hosts: waitingHosts, sources: waiting })
  );
  console.log(
    `[summary] zdroje: ${sources.length}, tabulky CSV: ${tables.length}, grafy: ${charts ? "ano" : "ne"}, texty se starým rokem: ${stale.length}, čeká na server: ${waiting.length}`
  );
  // A warning or an outdated year in a title needs a person, so the PR opens as a draft.
  const needsReview = stale.length > 0 || tableWarnings(tables).length > 0;
  if (process.env.GITHUB_OUTPUT) {
    await appendFile(
      process.env.GITHUB_OUTPUT,
      `has_diff=${hasDiff}\nneeds_review=${needsReview}\nstale_sources=${waiting.length}\n`
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
