// The manifest written after a download run in which some files failed. Why: a refresh that stopped
// at the first dead server wrote no manifest, so the CI cache saved nothing and the next attempt
// downloaded everything again (11. 12. 2026). A failed key keeps its previous entry: downloads are
// atomic, so the old file is still on disk, and every consumer checks its sha256 again.
import type { z } from "zod";
import type { RawManifestEntrySchema } from "./contracts.ts";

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
