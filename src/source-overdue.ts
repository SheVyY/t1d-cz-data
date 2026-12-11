// Monthly sources keep a rhythm (SOURCES.md §5). Why this exists: when a source stops publishing,
// every probe still says "beze změny", so a stalled or moved source would go unnoticed for months.
// The clock is a parameter so tests can pin any day, including the January year rollover.
// The lines carry fixed dates, never a day count: the watch issue is rewritten whenever its text
// changes, and a count that grows each run would post a comment four times a day.
import { czechDate } from "./czech-date.ts";
import { archiveIds } from "./source-family.ts";

/** Most days the newest upstream file may be old before the source counts as late. */
export const MONTHLY_RHYTHM: Readonly<Record<string, number>> = {
  // 1st of the month at 6:06; twice seen 1 to 2 days late.
  "uzis-nr-01-06": 35,
  // 27th to 2nd of the month, so up to ~36 days between versions.
  "vzp-pzt-poukaz": 40,
  // Around the 9th; one file per year, so the newest of all year files counts.
  "sukl-erecept-vydej": 40,
  // 25th to 27th; December 2025 was never published, so a gap can be real.
  "sukl-dlp": 40,
};

const DAY_MS = 86_400_000;

const newestOf = (values: readonly (string | null | undefined)[]): number | null => {
  const times = values.map((v) => (v ? Date.parse(v) : NaN)).filter((t) => Number.isFinite(t));
  return times.length > 0 ? Math.max(...times) : null;
};

/**
 * Czech lines for monthly sources whose newest file is older than their rhythm allows.
 * `lastModified` maps a catalogue id to the `Last-Modified` headers of all its probed files.
 * `kept` is the provenance of the files the data were built from. Why: while a host is down its
 * files cannot be probed, so the last downloaded date stands in and a long outage still surfaces.
 * A source with neither date is skipped: a failed probe is already reported as a problem.
 */
export function overdueSources(
  lastModified: ReadonlyMap<string, readonly (string | null)[]>,
  now: Date,
  kept: Readonly<Record<string, { lastModified?: string | null }>> = {}
): string[] {
  const lines: string[] = [];
  for (const [id, maxDays] of Object.entries(MONTHLY_RHYTHM)) {
    const probed = newestOf(lastModified.get(id) ?? []);
    const keys = [id, ...archiveIds(Object.keys(kept), id)];
    const newest = probed ?? newestOf(keys.map((k) => kept[k]?.lastModified));
    if (newest === null || Math.floor((now.getTime() - newest) / DAY_MS) <= maxDays) continue;
    const date = czechDate(new Date(newest));
    lines.push(
      probed === null
        ? `\`${id}\`: novější soubor teď nejde ověřit, poslední stažený je z ${date}. Obvykle vychází každý měsíc.`
        : `\`${id}\`: nejnovější soubor je z ${date}. Obvykle vychází každý měsíc.`
    );
  }
  return lines;
}
