// Monthly sources keep a rhythm (SOURCES.md §5). Why this exists: when a source stops publishing,
// every probe still says "beze změny", so a stalled or moved source would go unnoticed for months.
// The clock is a parameter so tests can pin any day, including the January year rollover.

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

const czechDate = (d: Date) => `${d.getUTCDate()}. ${d.getUTCMonth() + 1}. ${d.getUTCFullYear()}`;

/**
 * Czech lines for monthly sources whose newest file is older than their rhythm allows.
 * `lastModified` maps a catalogue id to the `Last-Modified` headers of all its probed files.
 * A source with no readable date is skipped: a failed probe is already reported as a problem.
 */
export function overdueSources(
  lastModified: ReadonlyMap<string, readonly (string | null)[]>,
  now: Date
): string[] {
  const lines: string[] = [];
  for (const [id, maxDays] of Object.entries(MONTHLY_RHYTHM)) {
    const times = (lastModified.get(id) ?? [])
      .map((v) => (v ? Date.parse(v) : NaN))
      .filter((t) => Number.isFinite(t));
    if (times.length === 0) continue;
    const newest = Math.max(...times);
    const days = Math.floor((now.getTime() - newest) / DAY_MS);
    if (days > maxDays) {
      lines.push(
        `\`${id}\`: nejnovější soubor je z ${czechDate(new Date(newest))}, tedy ${days} dní starý. Obvykle vychází každý měsíc.`
      );
    }
  }
  return lines;
}
