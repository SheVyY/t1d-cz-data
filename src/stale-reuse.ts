// Stands in a server's last verified files while that server does not answer. Why: on 11. 12. 2026
// one unreachable ÚZIS server held back the refresh of every other source. A file is reused only
// when its bytes still match the published provenance on main, the cached manifest, any pinned
// sha256 and an open data pull request, so nothing unverified can enter the data.
import path from "node:path";
import type { z } from "zod";
import {
  ProvenanceSchema,
  RawManifestEntrySchema,
  RawManifestSchema,
  type SourceSpecSchema,
} from "./contracts.ts";
import { hostnameOf } from "./host-queue.ts";
import { pathExists } from "./path-exists.ts";
import { readManifestIfExists, sha256File } from "./safe-fetch.ts";
import { SUKL_DLP_ID, SUKL_ERECEPT_ID } from "./sukl-sources.ts";

type SourceSpec = z.infer<typeof SourceSpecSchema>;
type ManifestEntry = z.infer<typeof RawManifestEntrySchema>;

/** Files read by a stale refresh, relative to the repository root. */
export const REUSE_PATHS = {
  rawDir: path.join(".local", "raw"),
  manifest: path.join(".local", "raw", "manifest.json"),
  published: path.join("data", "processed", "provenance.json"),
  // Written by refresh-data.yml from an open data pull request, so a stale run cannot revert it.
  openPr: path.join(".local", "open-pr-provenance.json"),
} as const;

/** Hostnames from a comma list such as `datanzis.uzis.gov.cz,data.csu.gov.cz`, trimmed and deduplicated. */
export function parseHosts(value: string | undefined): string[] {
  const hosts = (value ?? "")
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
  return [...new Set(hosts)];
}

const urlsOf = (s: SourceSpec) =>
  [s.url, s.indexUrl, s.archiveIndexUrl].filter((u): u is string => Boolean(u));

/** Sources with any address (file, index or archive) on one of `hosts`. */
export function sourcesOnHosts<T extends SourceSpec>(
  sources: readonly T[],
  hosts: readonly string[]
): T[] {
  return sources.filter((s) => urlsOf(s).some((u) => hosts.includes(hostnameOf(u))));
}

/**
 * A source whose file name and address are fixed in the catalogue. Why only these: a source found
 * through a listing (VZP index, SÚKL catalogue, yearly files) cannot prove which file is current
 * while its server is down, so its old file would be a guess.
 */
export function isFixedSource(s: SourceSpec): boolean {
  return (
    !s.indexUrl &&
    !s.archiveIndexUrl &&
    s.firstYear === undefined &&
    s.id !== SUKL_DLP_ID &&
    s.id !== SUKL_ERECEPT_ID
  );
}

/**
 * Hosts whose every source is fixed, so a refresh may run on their last verified files while they
 * do not answer. Derived from the catalogue, so a new source on a host changes the answer by itself.
 */
export function reusableHosts(sources: readonly SourceSpec[]): string[] {
  const verdict = new Map<string, boolean>();
  for (const s of sources) {
    for (const url of urlsOf(s)) {
      const host = hostnameOf(url);
      verdict.set(host, (verdict.get(host) ?? true) && isFixedSource(s));
    }
  }
  return [...verdict]
    .filter(([, ok]) => ok)
    .map(([host]) => host)
    .sort();
}

/** Provenance `sources` from a JSON file, or null when the file is missing or invalid. */
export async function readPublishedSources(
  file: string
): Promise<Record<string, ManifestEntry> | null> {
  const raw = await readManifestIfExists<unknown>(file);
  const parsed = raw ? ProvenanceSchema.safeParse(raw) : null;
  return parsed?.success ? parsed.data.sources : null;
}

/** One source that cannot stand in for its server, with the reason in Czech for the run log. */
export type ReuseFailure = { id: string; reason: string };

/** Result of planReuse: `entries` holds the published entry of every reusable source. */
export type ReusePlan = {
  ok: boolean;
  entries: Record<string, ManifestEntry>;
  failures: ReuseFailure[];
};

/**
 * Checks every source on a down host. A source passes only when the file named in main's provenance
 * is on disk with exactly the published sha256, the cached manifest agrees, a pinned sha256 agrees,
 * and an open data pull request does not already carry a newer file (a rebuild from main would
 * revert it). The returned entries are the published ones, so the refresh leaves their dates alone.
 */
export async function planReuse(o: {
  sources: readonly SourceSpec[];
  downHosts: readonly string[];
  previous: Record<string, ManifestEntry> | undefined;
  published: Record<string, ManifestEntry> | null;
  openPr?: Record<string, ManifestEntry> | null;
  rawDir: string;
}): Promise<ReusePlan> {
  const entries: Record<string, ManifestEntry> = {};
  const failures: ReuseFailure[] = [];
  const affected = sourcesOnHosts(o.sources, o.downHosts);
  for (const s of affected) {
    const result = await checkReuse(s, o);
    if (typeof result === "string") failures.push({ id: s.id, reason: result });
    else entries[s.id] = result;
  }
  return { ok: failures.length === 0, entries, failures };
}

/**
 * planReuse with its inputs read from the repository at `root`, the same way in check-reuse.ts and
 * fetch-sources.ts, so the CI decision and the download use one rule.
 */
export async function planReuseFromDisk(o: {
  root: string;
  sources: readonly SourceSpec[];
  downHosts: readonly string[];
}): Promise<ReusePlan> {
  const at = (p: string) => path.join(o.root, p);
  const manifest = RawManifestSchema.safeParse(
    await readManifestIfExists<unknown>(at(REUSE_PATHS.manifest))
  );
  return planReuse({
    sources: o.sources,
    downHosts: o.downHosts,
    previous: manifest.success ? manifest.data.files : undefined,
    published: await readPublishedSources(at(REUSE_PATHS.published)),
    openPr: await readPublishedSources(at(REUSE_PATHS.openPr)),
    rawDir: at(REUSE_PATHS.rawDir),
  });
}

/** The published entry when the source may be reused, otherwise the reason it may not. */
async function checkReuse(
  s: SourceSpec,
  o: {
    previous: Record<string, ManifestEntry> | undefined;
    published: Record<string, ManifestEntry> | null;
    openPr?: Record<string, ManifestEntry> | null;
    rawDir: string;
  }
): Promise<ManifestEntry | string> {
  if (!isFixedSource(s)) return "zdroj se hledá ve výpisu serveru, starý soubor nejde ověřit";
  const published = o.published?.[s.id];
  if (!published) return "v provenance.json na main chybí";
  // The schema refuses path separators and "..", so the name cannot leave the raw folder.
  if (!RawManifestEntrySchema.safeParse(published).success)
    return "záznam v provenance je neplatný";
  if (published.sourceId !== s.id) return "záznam v provenance patří jinému zdroji";
  const cached = o.previous?.[s.id];
  if (!cached) return "v cache chybí záznam";
  if (cached.filename !== published.filename || cached.sha256 !== published.sha256) {
    return "cache má jiný soubor než main";
  }
  const file = path.join(o.rawDir, published.filename);
  if (!(await pathExists(file))) return "v cache chybí soubor";
  const sha = await sha256File(file);
  if (sha !== published.sha256) return "soubor v cache neodpovídá otisku na main";
  if (s.sha256 && s.sha256 !== sha) return "soubor neodpovídá připnutému otisku";
  const open = o.openPr?.[s.id];
  if (open && open.sha256 !== sha) return "otevřený datový PR už má novější soubor";
  return published;
}
