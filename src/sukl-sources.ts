// Turns the two SÚKL catalog entries into concrete downloads (#236): one zip per year for eRecept
// and the newest DLP zip found on the catalog page. Kept out of the scripts so it can be tested.
import type { z } from "zod";
import type { SourceSpecSchema } from "./contracts.ts";
import { resolveDlpUrl } from "./sukl-dlp.ts";

type SourceSpec = z.infer<typeof SourceSpecSchema>;

export const SUKL_ERECEPT_ID = "sukl-erecept-vydej";
export const SUKL_DLP_ID = "sukl-dlp";

export type DownloadTarget = { key: string; filename: string; url: string; year: number | null };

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
