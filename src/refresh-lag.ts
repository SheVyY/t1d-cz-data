// New upstream files that wait too long to reach the data. Why only on a deferred refresh: when the
// refresh runs, a missing pull request means identical content (the diff ignores Last-Modified), a
// failed run opens its own issue and an open pull request is already in front of the owner. A
// deferred refresh is the one case where new data can wait quietly behind a source that is down.
import { czechDate } from "./czech-date.ts";
import type { RefreshMode } from "./probe.ts";

/** Days a new upstream file may wait. A short outage resolves itself; a week covers a weekend. */
export const LAG_DAYS = 7;

const DAY_MS = 86_400_000;

/** A probed file whose upstream date differs from the one the data were built from. */
export type PendingChange = { key: string; upstream: string | null; have: string | null };

/**
 * Czech lines for files that are newer upstream than in the data for more than `LAG_DAYS` days.
 * The lines carry fixed dates, never a running day count, so the issue text changes only when the
 * facts change. A file without both readable dates is skipped: a new file has no date in the data.
 */
export function lateRefreshes(pending: readonly PendingChange[], now: Date): string[] {
  const lines: string[] = [];
  for (const p of pending) {
    const upstream = p.upstream ? Date.parse(p.upstream) : NaN;
    const have = p.have ? Date.parse(p.have) : NaN;
    if (!Number.isFinite(upstream) || !Number.isFinite(have) || upstream <= have) continue;
    if (now.getTime() - upstream <= LAG_DAYS * DAY_MS) continue;
    lines.push(
      `\`${p.key}\`: u zdroje je soubor z ${czechDate(new Date(upstream))}, data jsou ze souboru z ${czechDate(new Date(have))}.`
    );
  }
  return lines;
}

/**
 * Late upstream changes to show in the watch issue.
 * Why both `defer` and `stale` with `reuseReady === false`: in `stale` mode the probe expects the
 * raw cache to stand in for the down server; if offline verification rejects the cache, the refresh
 * waits just like `defer` and must still surface changes waiting longer than `LAG_DAYS`.
 */
export function waitingRefreshes(o: {
  mode: RefreshMode;
  reuseReady?: boolean;
  pending: readonly PendingChange[];
  now: Date;
}): string[] {
  if (o.mode === "defer" || (o.mode === "stale" && o.reuseReady === false)) {
    return lateRefreshes(o.pending, o.now);
  }
  return [];
}
