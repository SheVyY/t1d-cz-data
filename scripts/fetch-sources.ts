// Downloads official Czech public health registers (UZIS NR-04-82, NR-04-80, NR-01-06
// and the newest VZP Group 05 PZT XLSX) into `.local/raw/` with SHA-256 provenance tracking.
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
import { hostnameOf, runByHost } from "../src/host-queue.ts";
import { fetchForce } from "../src/probe.ts";
import { rawFileSpec } from "../src/source-family.ts";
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
  const catalog = SourcesCatalogSchema.parse(
    JSON.parse(await readFile(path.join(ROOT, "sources.json"), "utf8"))
  );
  const rawPrev = await readManifestIfExists<unknown>(MANIFEST_PATH);
  const prevParsed = rawPrev ? RawManifestSchema.safeParse(rawPrev) : null;
  const prev = prevParsed?.success ? prevParsed.data : null;
  const provJson = await readManifestIfExists<{ sources?: Record<string, { finalUrl?: string }> }>(
    path.join(ROOT, "data", "processed", "provenance.json")
  );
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

  let currentVzpUrl: string | null = null;
  let currentVzpVersion: number | null = null;
  const currentVzpSpec = catalog.sources.find((s) => s.id === "vzp-pzt-poukaz");
  if (currentVzpSpec?.indexUrl && wanted("vzp-pzt-poukaz")) {
    const html = await safeFetchText(currentVzpSpec.indexUrl);
    const resolved = resolveVzpLatestUrl({
      html,
      indexUrl: currentVzpSpec.indexUrl,
      pinnedUrl: currentVzpSpec.url,
      knownVersion: knownVzpVersion || null,
    });
    currentVzpUrl = resolved.url;
    currentVzpVersion = resolved.version;
    console.log(`[vzp] Nalezena nejnovější verze číselníku: ${resolved.url}`);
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

  for (const src of catalog.sources) {
    if (!wanted(src.id)) continue;
    // File name and format follow from the catalogue entry, so a new yearly archive needs no code change.
    const spec = rawFileSpec(src.id, src.format);

    let targetUrl = src.url;
    if (src.id === "vzp-pzt-poukaz" && currentVzpUrl) {
      targetUrl = currentVzpUrl;
    }

    if (src.id === "vzp-pzt-prev" && src.archiveIndexUrl && currentVzpVersion) {
      const html = await safeFetchText(src.archiveIndexUrl);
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
      ? await targetsFor(src, currentYear, safeFetchText)
      : [{ key: src.id, filename: spec.filename, url: targetUrl, year: null }];

    for (const target of targets) {
      jobs.push({ src, format: spec.format, policy, target });
    }
  }

  // Distinct hosts (ÚZIS, ČSÚ, VZP, SÚKL) download in parallel; within one host, downloads stay
  // strictly sequential with the full politeness delay (#16).
  const outcomes = await runByHost(
    jobs,
    (job) => hostnameOf(job.target.url),
    async ({ src, format, policy, target }) => {
      const destPath = path.join(RAW_DIR, target.filename);
      const closedSukl = isClosedSuklYear(target, currentYear);
      console.log(`[fetch] ${target.key} (${policy}) -> ${target.filename}`);
      let res: FetchResult;
      try {
        res = await safeDownloadFile({
          url: target.url,
          destPath,
          format,
          policy,
          force: forced(target.key, Boolean(src.sha256), { year: target.year, now }),
          ttlHoursOverride: closedSukl ? CLOSED_SUKL_YEAR_TTL_HOURS : undefined,
          timeoutMs: src.downloadTimeoutMs,
          expectedSha256: src.sha256,
          previous: prev?.files[target.key],
        });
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
    }
  );

  for (const outcome of outcomes) {
    if (outcome) next.files[outcome.key] = outcome.entry;
  }

  const tmpManifest = `${MANIFEST_PATH}.${process.pid}.tmp`;
  await writeFile(tmpManifest, `${JSON.stringify(next, null, 2)}\n`);
  await rename(tmpManifest, MANIFEST_PATH);
  console.log(`\nManifest uložen: ${MANIFEST_PATH}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
