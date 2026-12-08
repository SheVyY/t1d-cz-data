// Derives a deterministic build timestamp from SOURCE_DATE_EPOCH or the newest upstream
// `lastModified` header in `.local/raw/manifest.json` so rebuilding unchanged raw inputs
// produces zero timestamp diff across JSON, CSVW, DCAT, Parquet, Excel and reports (#215).

export type ManifestTimestampInput = {
  updatedAt?: string;
  files: Record<
    string,
    {
      lastModified?: string | null;
      fetchedAt?: string;
    }
  >;
};

function parseValidMs(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Resolves the canonical ISO-8601 build timestamp:
 * 1. Explicit `SOURCE_DATE_EPOCH` (integer seconds) when provided.
 * 2. Newest parseable upstream `lastModified` timestamp across all manifest files.
 * 3. Newest parseable `fetchedAt` (or `manifest.updatedAt`) when no `lastModified` exists.
 * 4. Wall clock only as a last resort when the manifest carries no valid timestamps.
 */
export function resolveBuildTimestamp(
  manifest: ManifestTimestampInput,
  env: Record<string, string | undefined> = process.env,
  now: () => Date = () => new Date()
): string {
  const rawEpoch = env.SOURCE_DATE_EPOCH?.trim();
  if (rawEpoch && /^\d+$/.test(rawEpoch)) {
    return new Date(Number(rawEpoch) * 1000).toISOString();
  }

  let latestLastModified: number | null = null;
  let latestFetched: number | null = null;

  for (const entry of Object.values(manifest.files)) {
    const lm = parseValidMs(entry.lastModified);
    if (lm !== null && (latestLastModified === null || lm > latestLastModified)) {
      latestLastModified = lm;
    }
    const fa = parseValidMs(entry.fetchedAt);
    if (fa !== null && (latestFetched === null || fa > latestFetched)) {
      latestFetched = fa;
    }
  }

  if (latestLastModified !== null) return new Date(latestLastModified).toISOString();
  if (latestFetched !== null) return new Date(latestFetched).toISOString();

  const updated = parseValidMs(manifest.updatedAt);
  if (updated !== null) return new Date(updated).toISOString();

  return now().toISOString();
}
