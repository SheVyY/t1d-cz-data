// Downloads official Czech public health registers (UZIS NR-04-82, NR-04-80, NR-01-06
// and the newest VZP Group 05 PZT XLSX) into `.local/raw/` with SHA-256 provenance tracking.
// Why the manifest is written even when a download fails: the CI cache saves only what a manifest
// names, so the next attempt downloads just the missing files (11. 12. 2026). The run still fails.
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import type { z } from "zod";
import { RawManifestSchema, SourcesCatalogSchema } from "../src/contracts.ts";
import {
  readManifestIfExists,
  safeDownloadFile,
  safeFetchText,
  type FetchPolicy,
  type FetchResult,
} from "../src/safe-fetch.ts";
import { HostBreaker } from "../src/host-breaker.ts";
import { hostnameOf, runByHost } from "../src/host-queue.ts";
import {
  clearFetchMarkers,
  mergeFetchResults,
  previousEntries,
  writeFetchMarker,
  type FetchedEntry,
} from "../src/partial-manifest.ts";
import { fetchForce } from "../src/probe.ts";
import { rawFileSpec } from "../src/source-family.ts";
import { parseHosts, planReuseFromDisk } from "../src/stale-reuse.ts";
import {
  canSkipMissingYear,
  CLOSED_SUKL_YEAR_TTL_HOURS,
  isClosedSuklYear,
  SUKL_DLP_ID,
  SUKL_ERECEPT_ID,
  targetsFor,
  type DownloadTarget,
} from "../src/sukl-sources.ts";
import { extractPreviousVzpXlsxUrl, extractVzpVersion, resolveVzpLatestUrl } from "../src/vzp.ts";

export type RawManifest = z.infer<typeof RawManifestSchema>;

const ROOT = process.cwd();
const RAW_DIR = path.join(ROOT, ".local", "raw");
const MANIFEST_PATH = path.join(RAW_DIR, "manifest.json");
const PROVENANCE_PATH = path.join(ROOT, "data", "processed", "provenance.json");

async function main() {
  // parseArgs rejects an unknown or mistyped flag. `pnpm run` passes a bare `--` on to the script,
  // which parseArgs would read as the end of options, so it is dropped first.
  const { values } = parseArgs({
    args: process.argv.slice(2).filter((arg) => arg !== "--"),
    options: { force: { type: "boolean" }, only: { type: "string" } },
  });
  // --force is the same as FETCH_FORCE=all: every source except pinned archives.
  const forced = fetchForce(values.force ? "all" : process.env.FETCH_FORCE);
  // --only=a,b fetches just those sources and keeps the manifest entries of all others.
  const only = values.only ? new Set(values.only.split(",")) : null;
  const wanted = (id: string) => !only || only.has(id);
  await mkdir(RAW_DIR, { recursive: true });
  if (!only) await clearFetchMarkers(ROOT);
  const catalog = SourcesCatalogSchema.parse(
    JSON.parse(await readFile(path.join(ROOT, "sources.json"), "utf8"))
  );
  const rawPrev = await readManifestIfExists<unknown>(MANIFEST_PATH);
  const prevParsed = rawPrev ? RawManifestSchema.safeParse(rawPrev) : null;
  const prev = prevParsed?.success ? prevParsed.data : null;
  const provJson = await readManifestIfExists<{ sources?: Record<string, { finalUrl?: string }> }>(
    PROVENANCE_PATH
  );
  const provFiles = RawManifestSchema.shape.files.safeParse(provJson?.sources);
  const earlier = previousEntries(prev?.files, provFiles.success ? provFiles.data : undefined);
  const knownVzpVersion = Math.max(
    extractVzpVersion(prev?.files["vzp-pzt-poukaz"]?.finalUrl ?? "") ?? 0,
    extractVzpVersion(provJson?.sources?.["vzp-pzt-poukaz"]?.finalUrl ?? "") ?? 0
  );
  const knownIds = new Set(catalog.sources.map((s) => s.id));
  if (only)
    for (const id of only) if (!knownIds.has(id)) throw new Error(`Neznámý zdroj v --only: ${id}`);
  const next: RawManifest = {
    updatedAt: new Date().toISOString(),
    files: only ? { ...prev?.files } : {},
  };
  const now = new Date();
  const currentYear = now.getUTCFullYear();
  // After two failed connections a host gets no more requests, so a dead server costs seconds.
  const breaker = new HostBreaker();
  const fetchText = (url: string) => breaker.run(url, () => safeFetchText(url));
  const failures: { key: string; error: unknown }[] = [];

  // Hosts the probe found down (refresh_mode stale): their sources send no request and reuse the
  // verified file that main already publishes. check-reuse.ts ran the same check before this step.
  const unreachable = parseHosts(process.env.FETCH_UNREACHABLE_HOSTS);
  const reused = new Set<string>();
  if (unreachable.length > 0) {
    const plan = await planReuseFromDisk({
      root: ROOT,
      sources: catalog.sources.filter((s) => wanted(s.id)),
      downHosts: unreachable,
    });
    for (const f of plan.failures) console.error(`[reuse] ${f.id}: ${f.reason}`);
    if (!plan.ok) {
      throw new Error(
        `Soubory z ${unreachable.join(", ")} nejde ověřit, obnova bez nich neproběhne.`
      );
    }
    for (const [key, entry] of Object.entries(plan.entries)) {
      next.files[key] = entry;
      reused.add(key);
      console.log(`[reuse] ${key}: server neodpovídá, ověřený soubor z ${entry.fetchedAt}`);
    }
  }

  let currentVzpUrl: string | null = null;
  let currentVzpVersion: number | null = null;
  let vzpIndexError: unknown = null;
  const currentVzpSpec = catalog.sources.find((s) => s.id === "vzp-pzt-poukaz");
  if (currentVzpSpec?.indexUrl && wanted("vzp-pzt-poukaz")) {
    try {
      const html = await fetchText(currentVzpSpec.indexUrl);
      const resolved = resolveVzpLatestUrl({
        html,
        indexUrl: currentVzpSpec.indexUrl,
        pinnedUrl: currentVzpSpec.url,
        knownVersion: knownVzpVersion || null,
      });
      currentVzpUrl = resolved.url;
      currentVzpVersion = resolved.version;
      console.log(`[vzp] Nalezena nejnovější verze číselníku: ${resolved.url}`);
    } catch (err) {
      // Both VZP files follow from this index; the other sources still download.
      vzpIndexError = err;
    }
  } else if (currentVzpSpec && wanted("vzp-pzt-poukaz")) {
    currentVzpUrl = currentVzpSpec.url;
    currentVzpVersion = extractVzpVersion(currentVzpSpec.url);
  }

  type FetchJob = {
    src: (typeof catalog.sources)[number];
    format: ReturnType<typeof rawFileSpec>["format"];
    policy: FetchPolicy;
    target: DownloadTarget;
  };
  const jobs: FetchJob[] = [];

  const jobsFor = async (src: (typeof catalog.sources)[number]): Promise<FetchJob[]> => {
    // File name and format follow from the catalogue entry, so a new yearly archive needs no code change.
    const spec = rawFileSpec(src.id, src.format);
    if ((src.id === "vzp-pzt-poukaz" || src.id === "vzp-pzt-prev") && vzpIndexError) {
      throw vzpIndexError;
    }

    let targetUrl = src.url;
    if (src.id === "vzp-pzt-poukaz" && currentVzpUrl) {
      targetUrl = currentVzpUrl;
    }

    if (src.id === "vzp-pzt-prev" && src.archiveIndexUrl && currentVzpVersion) {
      const html = await fetchText(src.archiveIndexUrl);
      const discoveredPrev = extractPreviousVzpXlsxUrl(
        html,
        currentVzpVersion,
        src.archiveIndexUrl
      );
      if (!discoveredPrev) {
        throw new Error(
          `V archivu VZP (${src.archiveIndexUrl}) nebyla nalezena předchozí verze starší než ${currentVzpVersion}.`
        );
      }
      targetUrl = discoveredPrev;
      console.log(`[vzp] Nalezena předchozí měsíční verze číselníku: ${discoveredPrev}`);
    }

    const policy: FetchPolicy = src.fetchPolicy ?? "monthly";
    const isSukl = src.id === SUKL_ERECEPT_ID || src.id === SUKL_DLP_ID;
    const targets: DownloadTarget[] = isSukl
      ? await targetsFor(src, currentYear, fetchText)
      : [{ key: src.id, filename: spec.filename, url: targetUrl, year: null }];
    return targets.map((target) => ({ src, format: spec.format, policy, target }));
  };

  for (const src of catalog.sources) {
    if (!wanted(src.id) || reused.has(src.id)) continue;
    try {
      jobs.push(...(await jobsFor(src)));
    } catch (error) {
      failures.push({ key: src.id, error });
    }
  }

  // Distinct hosts (ÚZIS, ČSÚ, VZP, SÚKL) download in parallel; within one host, downloads stay
  // strictly sequential with the full politeness delay (#16). A failed file is recorded, never
  // thrown, so every host finishes its queue and the manifest names all that did arrive.
  const download = async ({
    src,
    format,
    policy,
    target,
  }: FetchJob): Promise<FetchedEntry | null> => {
    const destPath = path.join(RAW_DIR, target.filename);
    const closedSukl = isClosedSuklYear(target, currentYear);
    console.log(`[fetch] ${target.key} (${policy}) -> ${target.filename}`);
    let res: FetchResult;
    try {
      res = await breaker.run(target.url, () =>
        safeDownloadFile({
          url: target.url,
          destPath,
          format,
          policy,
          force: forced(target.key, Boolean(src.sha256), { year: target.year, now }),
          ttlHoursOverride: closedSukl ? CLOSED_SUKL_YEAR_TTL_HOURS : undefined,
          timeoutMs: src.downloadTimeoutMs,
          expectedSha256: src.sha256,
          previous: earlier[target.key],
        })
      );
    } catch (err) {
      if (!canSkipMissingYear(target, currentYear, err)) throw err;
      console.log(`  přeskočeno: soubor za rok ${target.year} zatím neexistuje (404)`);
      return null;
    }
    const mb = (res.bytes / (1024 * 1024)).toFixed(2);
    const statusLabel = res.skippedNetwork
      ? `lokální cache (${res.skipReason}, 0 síťových požadavků)`
      : res.notModified
        ? "304 beze změny"
        : `${mb} MB`;
    console.log(`  ok (${target.key}: ${statusLabel}, sha256=${res.sha256.slice(0, 12)}…)`);
    return {
      key: target.key,
      entry: {
        sourceId: target.key,
        name: src.name,
        publisher: src.publisher,
        license: src.license,
        filename: target.filename,
        url: res.url,
        finalUrl: res.finalUrl,
        bytes: res.bytes,
        sha256: res.sha256,
        lastModified: res.lastModified,
        etag: res.etag,
        fetchedAt: res.fetchedAt,
      },
    };
  };
  const outcomes = await runByHost(
    jobs,
    (job) => hostnameOf(job.target.url),
    async (job) => {
      try {
        return await download(job);
      } catch (error) {
        failures.push({ key: job.target.key, error });
        return null;
      }
    }
  );

  next.files = mergeFetchResults({
    base: next.files,
    previous: prev?.files,
    done: outcomes.filter((o): o is FetchedEntry => o !== null),
    failed: failures.map((f) => f.key),
  });

  const tmpManifest = `${MANIFEST_PATH}.${process.pid}.tmp`;
  await writeFile(tmpManifest, `${JSON.stringify(next, null, 2)}\n`);
  await rename(tmpManifest, MANIFEST_PATH);
  if (!only) await writeFetchMarker(ROOT, failures.length === 0, next.updatedAt);
  console.log(`\nManifest uložen: ${MANIFEST_PATH}`);

  if (failures.length > 0) {
    for (const line of breaker.problems()) console.error(`[fetch] ${line}`);
    for (const { key, error } of failures) {
      console.error(`[fetch] ${key}: ${error instanceof Error ? error.message : String(error)}`);
    }
    throw new Error(
      `Nestaženo: ${failures.length}. Manifest drží předchozí záznamy, další běh stáhne jen to, co chybí.`
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
