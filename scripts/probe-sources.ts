// Daily live probe of the official Czech T1D registers (ÚZIS, ČSÚ, VZP, SÚKL). Compares HEAD
// metadata with data/processed/provenance.json so the refresh downloads only what changed, and lists
// the ÚZIS data folders to find files the catalogue does not know yet, such as a new year's archive.
// Why it never stops at the first error: one dead link must not hide a change in another source.
import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { z } from "zod";
import {
  ArchiveWatchSchema,
  listingFolders,
  missingVzpYear,
  parseListing,
  renderWatchIssue,
  unknownFiles,
} from "../src/archive-watch.ts";
import { ProvenanceSchema, SourcesCatalogSchema } from "../src/contracts.ts";
import { hostnameOf, runByHost } from "../src/host-queue.ts";
import { evaluateSourceProbe, frozenArchiveState, safeHeadRequest } from "../src/probe.ts";
import { safeFetchText } from "../src/safe-fetch.ts";
import { overdueSources } from "../src/source-overdue.ts";
import {
  canSkipMissingYear,
  SUKL_DLP_ID,
  SUKL_ERECEPT_ID,
  targetsFor,
  type DownloadTarget,
} from "../src/sukl-sources.ts";
import { extractVzpVersion, resolveVzpLatestUrl } from "../src/vzp.ts";

const ROOT = process.cwd();
// Read by refresh-data.yml, which turns it into one open issue.
const WATCH_PATH = path.join(ROOT, ".local", "source-watch.md");

type Source = z.infer<typeof SourcesCatalogSchema>["sources"][number];
type Provenance = z.infer<typeof ProvenanceSchema>;

const readJson = async (...parts: string[]) =>
  JSON.parse(await readFile(path.join(ROOT, ...parts), "utf8")) as unknown;
const pause = () => new Promise((r) => setTimeout(r, 400));
// First line only and capped: the text ends up in a public issue.
const brief = (err: unknown) =>
  (err instanceof Error ? err.message : String(err)).split("\n")[0]!.slice(0, 200);

/** Addresses to probe for one catalogue entry: SÚKL expands to one file per year, VZP to its newest version. */
async function targetsOf(src: Source, prov: Provenance, year: number): Promise<DownloadTarget[]> {
  if (src.id === SUKL_ERECEPT_ID || src.id === SUKL_DLP_ID) {
    return targetsFor(src, year, safeFetchText);
  }
  let url = src.url;
  if (src.id === "vzp-pzt-poukaz" && src.indexUrl) {
    const html = await safeFetchText(src.indexUrl);
    const knownVersion = extractVzpVersion(prov.sources[src.id]?.finalUrl ?? "");
    url = resolveVzpLatestUrl({
      html,
      indexUrl: src.indexUrl,
      pinnedUrl: src.url,
      knownVersion,
    }).url;
  }
  return [{ key: src.id, url, year: null, filename: "" }];
}

/** File addresses listed in every ÚZIS dataset folder of the catalogue and in its `Archiv/`. */
async function listUpstream(urls: readonly string[], problems: string[]): Promise<string[]> {
  const listed: string[] = [];
  const list = async (folder: string) => {
    const { files, folders } = parseListing(await safeFetchText(folder));
    listed.push(...files.map((name) => new URL(encodeURIComponent(name), folder).href));
    return folders;
  };
  for (const folder of listingFolders(urls)) {
    try {
      if ((await list(folder)).includes("Archiv/")) await list(new URL("Archiv/", folder).href);
    } catch (err) {
      problems.push(`výpis složky ${folder}: ${brief(err)}`);
    }
    await pause();
  }
  return listed;
}

async function main() {
  const catalog = SourcesCatalogSchema.parse(await readJson("sources.json"));
  const prov = ProvenanceSchema.parse(await readJson("data", "processed", "provenance.json"));
  const watchList = ArchiveWatchSchema.parse(await readJson(".github", "archive-watch.json"));
  const year = new Date().getUTCFullYear();
  const changed: { id: string; reason: string }[] = [];
  const problems: string[] = [];
  const revised: string[] = [];
  // Every file's Last-Modified per catalogue id, for the monthly rhythm check.
  const dates = new Map<string, (string | null)[]>();

  const probeJobs: Array<{ src: Source; target: DownloadTarget }> = [];
  for (const src of catalog.sources) {
    // The previous-month VZP snapshot only moves when the current VZP catalogue moves.
    if (src.id === "vzp-pzt-prev") continue;
    let targets: DownloadTarget[];
    try {
      targets = await targetsOf(src, prov, year);
    } catch (err) {
      problems.push(`${src.id}: ${brief(err)}`);
      continue;
    }
    for (const target of targets) {
      probeJobs.push({ src, target });
    }
  }

  // Probe distinct hosts concurrently while keeping sequential pauses within each host (#16).
  const probeResults = await runByHost(
    probeJobs,
    (job) => hostnameOf(job.target.url),
    async ({ src, target }) => {
      try {
        const head = await safeHeadRequest(target.url, 20_000, 1500);
        await pause();
        return { src, target, head, err: null as unknown };
      } catch (err) {
        await pause();
        return { src, target, head: null, err };
      }
    }
  );

  for (const { src, target, head, err } of probeResults) {
    if (!head) {
      // A new year's file does not exist in early January; that is expected, not a problem.
      if (canSkipMissingYear(target, year, err)) {
        console.log(`[probe] ${target.key}: soubor za ${target.year} zatím neexistuje`);
      } else {
        problems.push(`${target.key}: ${brief(err)}`);
      }
      continue;
    }
    dates.set(src.id, [...(dates.get(src.id) ?? []), head.lastModified]);
    const res = evaluateSourceProbe(prov.sources[target.key], head);
    let mark = res.changed ? `ZMĚNA (${res.reason})` : "beze změny";
    if (src.fetchPolicy === "immutable") {
      const state = frozenArchiveState(src.sha256, prov.sources[target.key]?.sha256, res);
      if (state === "refetch") changed.push({ id: target.key, reason: "new_pin" });
      if (state === "revised") revised.push(target.key);
      mark = {
        refetch: "NOVÝ OTISK, stáhne se znovu",
        revised: "ZMĚNA, čeká na schválení",
        same: "beze změny",
      }[state];
    } else if (res.changed) {
      changed.push({ id: target.key, reason: res.reason });
    }
    console.log(`[probe] ${target.key} (${src.fetchPolicy ?? "monthly"}): ${mark}`);
  }

  const catalogueUrls = catalog.sources.map((s) => s.url);
  const listed = await listUpstream(catalogueUrls, problems);
  const notUsed = watchList.notUsed.map((n) => n.url);
  const unknown = unknownFiles(listed, catalogueUrls, notUsed);
  const vzpYear = missingVzpYear(
    catalog.sources.map((s) => s.id),
    new Date()
  );
  console.log(`[watch] souborů ve výpisech: ${listed.length}, neznámých: ${unknown.length}`);
  const issue = renderWatchIssue({
    problems,
    overdue: overdueSources(dates, new Date()),
    revised,
    unknown,
    vzpYear,
  });
  if (issue) {
    await mkdir(path.dirname(WATCH_PATH), { recursive: true });
    await writeFile(WATCH_PATH, issue);
    console.log(`[watch] potřebuje člověka, podrobnosti v ${path.relative(ROOT, WATCH_PATH)}`);
  }

  const summary = changed.map((c) => `${c.id}:${c.reason}`).join(",") || "none";
  console.log(
    changed.length > 0
      ? `\n[probe] Změna u ${changed.length} zdrojů (${summary}), obnova dat proběhne.`
      : "\n[probe] Žádný sledovaný soubor se nezměnil."
  );
  if (process.env.GITHUB_OUTPUT) {
    const ids = changed.map((c) => c.id).join(",");
    await appendFile(
      process.env.GITHUB_OUTPUT,
      `changed=${changed.length > 0}\nreasons=${summary}\nchanged_ids=${ids}\nwatch=${issue !== null}\n`
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
