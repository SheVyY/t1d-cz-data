// Daily live probe of the official Czech T1D registers (ÚZIS, ČSÚ, VZP, SÚKL). Compares HEAD
// metadata with data/processed/provenance.json so the refresh downloads only what changed, and lists
// the ÚZIS data folders to find files the catalogue does not know yet, such as a new year's archive.
// Why it never stops at the first error: one dead link must not hide a change in another source.
// A host that stops answering is skipped for the rest of the run and named once (host-breaker.ts).
// On GitHub the Czech-only ÚZIS hosts are never contacted; `pnpm ops:cz` covers them from Czechia and
// sets PROBE_REPORT_HOSTS so its issue names only what this check cannot see (cz-only-hosts.ts).
import { appendFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { z } from "zod";
import {
  ArchiveWatchSchema,
  listingFolders,
  missingVzpYear,
  parseListing,
  renderWatchIssue,
  unknownFiles,
  WATCH_PATHS,
  writeStaleWatchState,
} from "../src/archive-watch.ts";
import { ProvenanceSchema, SourcesCatalogSchema } from "../src/contracts.ts";
import { hostScope, inScope } from "../src/cz-only-hosts.ts";
import type { Dispatcher } from "undici";
import { HostBreaker, isConnectionFailure } from "../src/host-breaker.ts";
import { hostnameOf, runByHost } from "../src/host-queue.ts";
import {
  deferNotes,
  evaluateSourceProbe,
  frozenArchiveState,
  refreshMode,
  safeHeadRequest,
} from "../src/probe.ts";
import { withDispatcher } from "../src/retrying-dispatcher.ts";
import { safeFetchText } from "../src/safe-fetch.ts";
import { waitingRefreshes, type PendingChange } from "../src/refresh-lag.ts";
import { overdueSources } from "../src/source-overdue.ts";
import { reusableHosts } from "../src/stale-reuse.ts";
import {
  canSkipMissingYear,
  SUKL_DLP_ID,
  SUKL_ERECEPT_ID,
  targetsFor,
  type DownloadTarget,
} from "../src/sukl-sources.ts";
import { extractVzpVersion, resolveVzpLatestUrl } from "../src/vzp.ts";

const ROOT = process.cwd();
// `skip`: hosts this runner cannot reach, never contacted. `only`: hosts whose findings this run reports.
const SCOPE = hostScope(process.env, "PROBE_REPORT_HOSTS");
const contacts = (url: string) => !SCOPE.skip.includes(hostnameOf(url));
const reports = (url: string) => inScope(url, SCOPE);
// Read by refresh-data.yml, which turns it into one open issue.
const WATCH_PATH = path.join(ROOT, WATCH_PATHS.markdown);

type Source = z.infer<typeof SourcesCatalogSchema>["sources"][number];
type Provenance = z.infer<typeof ProvenanceSchema>;

const readJson = async (...parts: string[]) =>
  JSON.parse(await readFile(path.join(ROOT, ...parts), "utf8")) as unknown;
const pause = () => new Promise((r) => setTimeout(r, 400));
// First line only and capped: the text ends up in a public issue.
const brief = (err: unknown) =>
  (err instanceof Error ? err.message : String(err)).split("\n")[0]!.slice(0, 200);

/** Every request of one run: one retry each, through the breaker, on a dispatcher torn down at the end. */
type Net = { breaker: HostBreaker; text: (url: string) => Promise<string>; dispatcher: Dispatcher };

const netFor = (breaker: HostBreaker, dispatcher: Dispatcher): Net => ({
  breaker,
  dispatcher,
  text: (url) => breaker.run(url, () => safeFetchText(url, 20_000, 1500, undefined, dispatcher)),
});

/** Addresses to probe for one catalogue entry: SÚKL expands to one file per year, VZP to its newest version. */
async function targetsOf(
  src: Source,
  prov: Provenance,
  year: number,
  net: Net
): Promise<DownloadTarget[]> {
  if (src.id === SUKL_ERECEPT_ID || src.id === SUKL_DLP_ID) {
    return targetsFor(src, year, net.text);
  }
  let url = src.url;
  if (src.id === "vzp-pzt-poukaz" && src.indexUrl) {
    const html = await net.text(src.indexUrl);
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
async function listUpstream(
  urls: readonly string[],
  problems: string[],
  net: Net
): Promise<string[]> {
  const listed: string[] = [];
  const list = async (folder: string) => {
    const { files, folders } = parseListing(await net.text(folder));
    listed.push(...files.map((name) => new URL(encodeURIComponent(name), folder).href));
    return folders;
  };
  for (const folder of listingFolders(urls)) {
    if (!contacts(folder)) continue;
    try {
      if ((await list(folder)).includes("Archiv/")) await list(new URL("Archiv/", folder).href);
    } catch (err) {
      if (!isConnectionFailure(err) && reports(folder)) {
        problems.push(`výpis složky ${folder}: ${brief(err)}`);
      }
    }
    await pause();
  }
  return listed;
}

async function main(net: Net) {
  const catalog = SourcesCatalogSchema.parse(await readJson("sources.json"));
  const prov = ProvenanceSchema.parse(await readJson("data", "processed", "provenance.json"));
  const watchList = ArchiveWatchSchema.parse(await readJson(".github", "archive-watch.json"));
  const year = new Date().getUTCFullYear();
  const changed: { id: string; reason: string }[] = [];
  // Changed files with both dates, so a refresh held back by a dead host surfaces after a week.
  const pending: PendingChange[] = [];
  const problems: string[] = [];
  const revised: string[] = [];
  // Every file's Last-Modified per catalogue id, for the monthly rhythm check.
  const dates = new Map<string, (string | null)[]>();

  const probeJobs: Array<{ src: Source; target: DownloadTarget }> = [];
  for (const src of catalog.sources) {
    // The previous-month VZP snapshot only moves when the current VZP catalogue moves.
    if (src.id === "vzp-pzt-prev" || !contacts(src.url)) continue;
    let targets: DownloadTarget[];
    try {
      targets = await targetsOf(src, prov, year, net);
    } catch (err) {
      if (!isConnectionFailure(err) && reports(src.url)) problems.push(`${src.id}: ${brief(err)}`);
      continue;
    }
    for (const target of targets) {
      if (contacts(target.url)) probeJobs.push({ src, target });
    }
  }

  // Probe distinct hosts concurrently while keeping sequential pauses within each host (#16).
  const probeResults = await runByHost(
    probeJobs,
    (job) => hostnameOf(job.target.url),
    async ({ src, target }) => {
      try {
        const head = await net.breaker.run(target.url, () =>
          safeHeadRequest(target.url, 20_000, 1500, net.dispatcher)
        );
        await pause();
        return { src, target, head, err: null as unknown };
      } catch (err) {
        await pause();
        return { src, target, head: null, err };
      }
    }
  );

  // Hosts with a change: a stale run makes sense only when a host that answers has something new.
  const changedHosts = new Set<string>();
  for (const { src, target, head, err } of probeResults) {
    if (!head) {
      // A new year's file does not exist in early January; that is expected, not a problem.
      if (canSkipMissingYear(target, year, err)) {
        console.log(`[probe] ${target.key}: soubor za ${target.year} zatím neexistuje`);
      } else if (isConnectionFailure(err)) {
        console.log(`[probe] ${target.key}: neověřeno, ${brief(err)}`);
      } else if (reports(target.url)) {
        problems.push(`${target.key}: ${brief(err)}`);
      }
      continue;
    }
    if (reports(target.url)) dates.set(src.id, [...(dates.get(src.id) ?? []), head.lastModified]);
    const res = evaluateSourceProbe(prov.sources[target.key], head);
    let mark = res.changed ? `ZMĚNA (${res.reason})` : "beze změny";
    if (src.fetchPolicy === "immutable") {
      const state = frozenArchiveState(src.sha256, prov.sources[target.key]?.sha256, res);
      if (state === "refetch") {
        changed.push({ id: target.key, reason: "new_pin" });
        changedHosts.add(hostnameOf(target.url));
      }
      if (state === "revised" && reports(target.url)) revised.push(target.key);
      mark = {
        refetch: "NOVÝ OTISK, stáhne se znovu",
        revised: "ZMĚNA, čeká na schválení",
        same: "beze změny",
      }[state];
    } else if (res.changed) {
      changed.push({ id: target.key, reason: res.reason });
      changedHosts.add(hostnameOf(target.url));
      if (reports(target.url)) {
        pending.push({
          key: target.key,
          upstream: head.lastModified,
          have: prov.sources[target.key]?.lastModified ?? null,
        });
      }
    }
    console.log(`[probe] ${target.key} (${src.fetchPolicy ?? "monthly"}): ${mark}`);
  }

  const catalogueUrls = catalog.sources.map((s) => s.url);
  const listed = await listUpstream(catalogueUrls, problems, net);
  const notUsed = watchList.notUsed.map((n) => n.url);
  const unknown = unknownFiles(listed, catalogueUrls, notUsed).filter(reports);
  const now = new Date();
  const vzpUrl = catalog.sources.find((s) => s.id === "vzp-pzt-poukaz")?.url;
  const vzpYear =
    vzpUrl && reports(vzpUrl)
      ? missingVzpYear(
          catalog.sources.map((s) => s.id),
          now
        )
      : null;
  console.log(`[watch] souborů ve výpisech: ${listed.length}, neznámých: ${unknown.length}`);
  const full = process.env.FULL_REFRESH === "true";
  const down = net.breaker.down;
  const mode = refreshMode({
    changed: changed.length > 0,
    full,
    down,
    changedUp: [...changedHosts].some((h) => !down.includes(h)),
    reusable: reusableHosts(catalog.sources),
    away: SCOPE.skip,
  });
  // A host the other run watches is late there, not here. A host this run must skip stays in: its
  // last file growing old is the only sign that nobody started `pnpm ops:cz`.
  const keptSources = Object.fromEntries(
    Object.entries(prov.sources).filter(
      ([, s]) => reports(s.finalUrl) || SCOPE.skip.includes(hostnameOf(s.finalUrl))
    )
  );
  const findingsBase = {
    problems: [
      ...net.breaker.problems((host) => reports(`https://${host}/`)),
      ...problems,
      ...deferNotes({ mode, full, down }),
    ],
    overdue: overdueSources(dates, now, keptSources),
    revised,
    unknown,
    vzpYear,
  };
  const issue = renderWatchIssue({
    ...findingsBase,
    waiting: waitingRefreshes({ mode, pending, now }),
    waitingFor: down.length === 0 && SCOPE.skip.length > 0 ? "czech-run" : "source",
  });
  if (mode === "stale") {
    // Saved so check-reuse.ts can surface 7-day lateRefreshes if offline cache reuse falls back (ready=false).
    await writeStaleWatchState(ROOT, { findings: findingsBase, pending });
  } else {
    await rm(path.join(ROOT, WATCH_PATHS.state), { force: true });
  }
  // An old finding must not outlive its cause: `pnpm ops:cz` keeps .local between runs.
  await rm(WATCH_PATH, { force: true });
  if (issue) {
    await mkdir(path.dirname(WATCH_PATH), { recursive: true });
    await writeFile(WATCH_PATH, issue);
    console.log(`[watch] potřebuje člověka, podrobnosti v ${path.relative(ROOT, WATCH_PATH)}`);
  }

  const summary = changed.map((c) => `${c.id}:${c.reason}`).join(",") || "none";
  // Hosts that hold the build back here, the Czech-only ones included, for the stale reuse check.
  const blocked = [...new Set([...down, ...SCOPE.skip])];
  if (SCOPE.skip.length > 0) {
    console.log(
      `[probe] ${SCOPE.skip.join(", ")}: dostupné jen z české sítě, pokrývá je pnpm ops:cz.`
    );
  }
  console.log(
    {
      run: `\n[probe] Obnova dat proběhne (změny: ${summary}).`,
      defer: `\n[probe] Změna u ${changed.length} zdrojů, ale ${blocked.join(", ")} tu neodpovídá: obnova počká.`,
      stale: `\n[probe] Změna u ${changed.length} zdrojů, ${down.join(", ")} neodpovídá: obnova zkusí už ověřené soubory.`,
      skip: "\n[probe] Žádný sledovaný soubor se nezměnil.",
    }[mode]
  );
  if (process.env.GITHUB_OUTPUT) {
    const ids = changed.map((c) => c.id).join(",");
    await appendFile(
      process.env.GITHUB_OUTPUT,
      `changed=${changed.length > 0}\nrefresh_mode=${mode}\nreasons=${summary}\nchanged_ids=${ids}\nwatch=${issue !== null}\ndown_hosts=${blocked.join(",")}\n`
    );
  }
}

// One retry per request: a source that fails twice is reported, the next check six hours later tries again.
withDispatcher({ maxRetries: 1 }, (dispatcher) => main(netFor(new HostBreaker(), dispatcher)))
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => {
    // Backstop for a socket that outlives the dispatcher; the output is already written by now.
    setTimeout(() => process.exit(), 5000).unref();
  });
