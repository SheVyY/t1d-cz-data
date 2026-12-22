// The manifest written after a download run in which some files failed. Why: a refresh that stopped
// at the first dead server wrote no manifest, so the CI cache saved nothing and the next attempt
// downloaded everything again (11. 12. 2026). A failed key keeps its previous entry: downloads are
// atomic, so the old file is still on disk, and every consumer checks its sha256 again.
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { z } from "zod";
import type { RawManifestEntrySchema } from "./contracts.ts";

/**
 * Marker files outside `.local/raw/` so CI cache save steps can distinguish a complete fetch from a
 * partial one without the marker ever leaking into the restored `.local/raw` cache directory.
 */
export const FETCH_MARKER_PATHS = {
  complete: path.join(".local", "fetch-complete"),
  partial: path.join(".local", "fetch-partial"),
} as const;

/** Removes both fetch status markers at the start of a full download run. */
export async function clearFetchMarkers(root: string): Promise<void> {
  await Promise.all([
    rm(path.join(root, FETCH_MARKER_PATHS.complete), { force: true }),
    rm(path.join(root, FETCH_MARKER_PATHS.partial), { force: true }),
  ]);
}

/** Records whether the download run completed all sources or finished with partial failures. */
export async function writeFetchMarker(
  root: string,
  complete: boolean,
  updatedAt: string
): Promise<void> {
  const keep = path.join(root, complete ? FETCH_MARKER_PATHS.complete : FETCH_MARKER_PATHS.partial);
  const drop = path.join(root, complete ? FETCH_MARKER_PATHS.partial : FETCH_MARKER_PATHS.complete);
  await mkdir(path.dirname(keep), { recursive: true });
  await rm(drop, { force: true });
  await writeFile(keep, `${updatedAt}\n`);
}

type ManifestEntry = z.infer<typeof RawManifestEntrySchema>;

/** One finished download: the manifest key and its new entry. */
export type FetchedEntry = { key: string; entry: ManifestEntry };

/**
 * Manifest files after a run: `base` (entries already decided, such as reused or kept ones), then the
 * previous entry of each failed key, then every finished download. A failed key with no previous
 * entry stays out, so the next run downloads it.
 */
export function mergeFetchResults(o: {
  base: Record<string, ManifestEntry>;
  previous: Record<string, ManifestEntry> | undefined;
  done: readonly FetchedEntry[];
  failed: readonly string[];
}): Record<string, ManifestEntry> {
  const files = { ...o.base };
  for (const key of o.failed) {
    const kept = o.previous?.[key];
    if (kept) files[key] = kept;
  }
  for (const { key, entry } of o.done) files[key] = entry;
  return files;
}

/**
 * The earlier entry for each key: the manifest's, else main's provenance. Why: a raw folder that
 * outlived its manifest made a pinned archive skip the network with no `Last-Modified`, and the
 * provenance check failed (22. 12. 2026). safe-fetch reuses an entry only when the file's SHA-256 matches it.
 */
export function previousEntries(
  manifest: Record<string, ManifestEntry> | undefined,
  provenance: Record<string, ManifestEntry> | undefined
): Record<string, ManifestEntry> {
  return { ...provenance, ...manifest };
}
