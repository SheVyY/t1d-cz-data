// Turns the two SÚKL catalog entries into concrete downloads (#236): one zip per year for eRecept
// and the newest DLP zip found on the catalog page. Kept out of the scripts so it can be tested.
import type { z } from "zod";
import type { SourceSpecSchema } from "./contracts.ts";
import { resolveDlpUrl } from "./sukl-dlp.ts";

type SourceSpec = z.infer<typeof SourceSpecSchema>;

export const SUKL_ERECEPT_ID = "sukl-erecept-vydej";
export const SUKL_DLP_ID = "sukl-dlp";
// Closed SÚKL eRecept years (older than current and previous year) are re-verified quarterly on
// scheduled monthly full refreshes (#16); 95 days covers one full quarter with margin while daily
// HEAD probes still trigger an immediate download whenever ETag, Last-Modified, or size changes.
export const CLOSED_SUKL_YEAR_TTL_HOURS = 24 * 95;

export type DownloadTarget = { key: string; filename: string; url: string; year: number | null };

/** True for SÚKL eRecept yearly files older than both the current and immediately preceding year. */
export function isClosedSuklYear(
  target: Pick<DownloadTarget, "key" | "year">,
  currentYear: number
): boolean {
  return (
    target.key.startsWith(`${SUKL_ERECEPT_ID}-`) &&
    target.year !== null &&
    target.year < currentYear - 1
  );
}

/** True on quarterly scheduled verification months (January, April, July, October UTC). */
export function isQuarterlyRefreshMonth(now: Date): boolean {
  return now.getUTCMonth() % 3 === 0;
}

/** One target per year firstYear..currentYear; the manifest key and file name carry the year. */
export function yearTargets(spec: SourceSpec, currentYear: number): DownloadTarget[] {
  if (!spec.firstYear || !spec.url.includes("{YYYY}")) {
    throw new Error(`Zdroj ${spec.id} nemá firstYear a šablonu {YYYY} v URL`);
  }
  if (currentYear < spec.firstYear) throw new Error(`Rok ${currentYear} je před ${spec.firstYear}`);
  const out: DownloadTarget[] = [];
  for (let year = spec.firstYear; year <= currentYear; year++) {
    const key = `${spec.id}-${year}`;
    out.push({
      key,
      filename: `${key}.zip`,
      url: spec.url.replaceAll("{YYYY}", String(year)),
      year,
    });
  }
  return out;
}

/** January edge case: the file of a year that has just begun does not exist yet. */
export function canSkipMissingYear(
  target: DownloadTarget,
  currentYear: number,
  err: unknown
): boolean {
  return target.year === currentYear && /HTTP 404/.test(String((err as Error)?.message ?? err));
}

/** The DLP zip is the newest link on the catalog page; there is no archive of older ones. */
export async function dlpTarget(
  spec: SourceSpec,
  fetchText: (url: string) => Promise<string>
): Promise<DownloadTarget> {
  if (!spec.indexUrl) throw new Error(`Zdroj ${spec.id} nemá indexUrl`);
  const { url } = resolveDlpUrl(await fetchText(spec.indexUrl), spec.indexUrl);
  return { key: spec.id, filename: `${spec.id}.zip`, url, year: null };
}

/** All downloads of one source: yearly sources expand, single-file sources stay one. */
export async function targetsFor(
  spec: SourceSpec,
  currentYear: number,
  fetchText: (url: string) => Promise<string>
): Promise<DownloadTarget[]> {
  if (spec.id === SUKL_ERECEPT_ID) return yearTargets(spec, currentYear);
  if (spec.id === SUKL_DLP_ID) return [await dlpTarget(spec, fetchText)];
  throw new Error(`Neznámý zdroj SÚKL: ${spec.id}`);
}
