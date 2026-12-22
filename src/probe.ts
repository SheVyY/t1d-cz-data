// Lightweight HTTP HEAD probe over allowlisted Czech open-data registers.
// Detects upstream changes via finalUrl, ETag, Last-Modified, and Content-Length without
// downloading hundreds of megabytes when nothing changed.
import type { Dispatcher } from "undici";
import { retryingDispatcher } from "./retrying-dispatcher.ts";
import { assertAllowedUrl, isRedirectStatus, USER_AGENT } from "./safe-fetch.ts";
import { isClosedSuklYear, isQuarterlyRefreshMonth } from "./sukl-sources.ts";

export type RemoteHeadMeta = {
  finalUrl: string;
  status: number;
  etag: string | null;
  lastModified: string | null;
  contentLength: number | null;
};

export type StoredSourceMeta = {
  finalUrl: string;
  bytes: number;
  etag?: string | null;
  lastModified?: string | null;
};

export type ProbeEvaluation = {
  changed: boolean;
  reason:
    | "missing_provenance"
    | "url_changed"
    | "etag_changed"
    | "last_modified_changed"
    | "size_changed"
    | "unchanged";
};

/**
 * Compares lightweight remote HEAD headers against the last committed provenance snapshot.
 * Only flags a difference when both sides expose a given validator and values diverge.
 */
export function evaluateSourceProbe(
  previous: StoredSourceMeta | undefined,
  remote: RemoteHeadMeta
): ProbeEvaluation {
  if (!previous) return { changed: true, reason: "missing_provenance" };
  if (remote.finalUrl !== previous.finalUrl) {
    return { changed: true, reason: "url_changed" };
  }
  if (previous.etag && remote.etag && remote.etag !== previous.etag) {
    return { changed: true, reason: "etag_changed" };
  }
  if (
    previous.lastModified &&
    remote.lastModified &&
    remote.lastModified !== previous.lastModified
  ) {
    return { changed: true, reason: "last_modified_changed" };
  }
  if (
    remote.contentLength !== null &&
    remote.contentLength > 0 &&
    previous.bytes > 0 &&
    remote.contentLength !== previous.bytes
  ) {
    return { changed: true, reason: "size_changed" };
  }
  return { changed: false, reason: "unchanged" };
}

/**
 * What the probe does with a frozen (`immutable`) archive. Why: a revised archive must not change
 * published numbers on its own. A new `sha256` pin in `sources.json` means a person accepted the
 * revision, so the archive is downloaded again; a changed file under the old pin waits for them.
 */
export function frozenArchiveState(
  pinnedSha256: string | undefined,
  builtSha256: string | undefined,
  probe: ProbeEvaluation
): "refetch" | "revised" | "same" {
  if (!builtSha256 || (pinnedSha256 && pinnedSha256 !== builtSha256)) return "refetch";
  return probe.changed ? "revised" : "same";
}

/**
 * Sends a polite, allowlist-enforced HTTP HEAD request following up to 3 allowlisted redirects.
 */
export async function safeHeadRequest(
  startUrl: string,
  timeoutMs = 20_000,
  politenessDelayMs = 1500,
  dispatcher: Dispatcher = retryingDispatcher
): Promise<RemoteHeadMeta> {
  const initial = assertAllowedUrl(startUrl);
  let current = initial.toString();
  // One deadline for every hop and retry; the shared dispatcher waits out 429 and 5xx itself.
  const signal = AbortSignal.timeout(timeoutMs);

  for (let hop = 0; hop <= 3; hop++) {
    assertAllowedUrl(current);
    if (politenessDelayMs > 0 && hop > 0) {
      await new Promise((r) => setTimeout(r, politenessDelayMs));
    }
    const response = await fetch(current, {
      method: "HEAD",
      headers: { "user-agent": USER_AGENT },
      redirect: "manual",
      signal,
      dispatcher,
    }).catch((err: unknown) => {
      if ((err as { name?: unknown } | null)?.name !== "TimeoutError") throw err;
      throw new Error(`Vypršel časový limit HEAD požadavku (${timeoutMs} ms) pro ${startUrl}`, {
        cause: err,
      });
    });
    await response.body?.cancel().catch(() => {});

    if (isRedirectStatus(response.status)) {
      const location = response.headers.get("location");
      if (!location) throw new Error(`Redirect bez hlavičky Location z ${current}`);
      current = assertAllowedUrl(new URL(location, current).toString()).toString();
      continue;
    }
    if (!response.ok) {
      throw new Error(`HEAD kontrola selhala (HTTP ${response.status}): ${current}`);
    }
    const rawLen = response.headers.get("content-length");
    const parsedLen = rawLen !== null && rawLen.trim() !== "" ? Number(rawLen) : null;
    return {
      finalUrl: current,
      status: response.status,
      etag: response.headers.get("etag"),
      lastModified: response.headers.get("last-modified"),
      contentLength: parsedLen !== null && Number.isFinite(parsedLen) ? parsedLen : null,
    };
  }
  throw new Error(`Příliš mnoho přesměrování pro HEAD ${startUrl}`);
}

/**
 * Reads `FETCH_FORCE` from the refresh workflow:
 * - `all`: every non-pinned source (manual `workflow_dispatch` `force_refresh: true` or `--force`),
 * - `monthly`: scheduled monthly full refresh (#16): forces all non-pinned sources EXCEPT closed
 *   SÚKL eRecept years (`year < currentYear - 1`), which are forced only once per quarter
 *   (Jan/Apr/Jul/Oct) unless explicitly named in the same comma list by the daily HEAD probe,
 * - comma list of keys: forces only the keys the probe saw change.
 * A source with a pinned SHA-256 is never forced: its bytes must match the pin anyway, and a forced
 * download would fail the whole refresh once the upstream archive moves or disappears.
 */
export function fetchForce(
  value: string | undefined
): (key: string, pinned?: boolean, options?: { year?: number | null; now?: Date }) => boolean {
  const keys = new Set(
    (value ?? "")
      .split(",")
      .map((k) => k.trim())
      .filter(Boolean)
  );
  return (key, pinned = false, options) => {
    if (pinned) return false;
    if (keys.has("all") || keys.has(key)) return true;
    if (keys.has("monthly")) {
      const now = options?.now ?? new Date();
      const year = options?.year ?? null;
      if (isClosedSuklYear({ key, year }, now.getUTCFullYear())) {
        return isQuarterlyRefreshMonth(now);
      }
      return true;
    }
    return false;
  };
}

export type RefreshMode = "run" | "stale" | "defer" | "skip";

/**
 * Whether the download runs after the probe. Why defer: with a source down, the refresh got only
 * part of the files, failed and opened a second issue (11. 12. 2026). The change stays unpinned,
 * so the next check after the source answers again runs it. A person's force_refresh always runs.
 *
 * `stale`: a source that answers changed, and every down host serves only fixed files that main
 * already publishes (`reusable`). The refresh then runs without the down hosts if their last
 * verified files are still in the cache; the workflow checks that and otherwise waits as in defer.
 * A full monthly run never goes stale: it exists to re-read every source.
 *
 * `away`: hosts this run never contacts because they answer only from Czechia (cz-only-hosts.ts).
 * They block the build like down hosts and are never reusable: their files cannot be in the cache.
 */
export function refreshMode(o: {
  changed: boolean;
  full: boolean;
  manual: boolean;
  down: readonly string[];
  /** Whether a source on a host that answers changed. */
  changedUp?: boolean;
  /** Hosts whose files can be reused while they are down (`reusableHosts`). */
  reusable?: readonly string[];
  /** Hosts out of reach by design on this runner (`unreachableHere`). */
  away?: readonly string[];
}): RefreshMode {
  const away = o.away ?? [];
  if (o.manual && away.length === 0) return "run";
  if (!o.changed && !o.full) return "skip";
  if (o.down.length === 0 && away.length === 0) return "run";
  const reusable = o.reusable ?? [];
  if (away.length === 0 && !o.full && o.changedUp && o.down.every((h) => reusable.includes(h))) {
    return "stale";
  }
  return "defer";
}

/**
 * Lines for the watch issue that explain a held-back refresh. None when only `away` hosts hold it
 * back: that is the expected split with `pnpm ops:cz`, not an outage, and an issue for it every six
 * hours would bury real ones (#75). A change that waits too long still surfaces via `waitingRefreshes`.
 */
export function deferNotes(o: {
  mode: RefreshMode;
  full: boolean;
  down: readonly string[];
}): string[] {
  if (o.mode === "defer" && o.down.length > 0) {
    return [
      o.full
        ? "Měsíční plná obnova se kvůli tomu odložila. Až zdroj odpoví, spustit ji ručně: Actions, Run workflow, force_refresh."
        : "Obnova dat počká, až zdroj znovu odpoví. Změny se nepromeškají, další kontrola je najde znovu.",
    ];
  }
  if (o.mode === "stale") {
    const hosts = o.down.join(", ");
    return [
      o.down.length === 1
        ? `Obnova dat poběží bez ${hosts}: jeho data zůstanou ve zveřejněné verzi, pokud jsou ověřené soubory ještě uložené. Jinak počká, až server znovu odpoví.`
        : `Obnova dat poběží bez ${hosts}: jejich data zůstanou ve zveřejněné verzi, pokud jsou ověřené soubory ještě uložené. Jinak počká, až servery znovu odpoví.`,
    ];
  }
  return [];
}
