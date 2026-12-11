// Hardened, polite HTTPS downloader for official Czech open-data registers:
// - strict host allowlist (HTTPS only, default port, no URL credentials; every redirect hop re-validated)
// - per-source cadence policy (immutable archives skip network after local SHA-256 verification)
// - sequential politeness delay per host + one overall deadline; retries, Retry-After and resuming
//   a cut download come from undici's RetryAgent (retrying-dispatcher.ts), not from code of ours
// - streaming write to O_EXCL random temp file + atomic rename, byte ceiling, magic-byte & SHA-256 check
import crypto from "node:crypto";
import { once } from "node:events";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, readFile, rename, stat, unlink } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { finished } from "node:stream/promises";
import type { Dispatcher } from "undici";
import { DATA_REPO_URL, DATA_VERSION } from "./portal-constants.ts";
import { retryingDispatcher } from "./retrying-dispatcher.ts";

export const ALLOWED_HOSTS = new Set([
  "datanzis.uzis.gov.cz",
  "data.mzcr.cz",
  "data.csu.gov.cz",
  "www.vzp.cz",
  "media.vzpstatic.cz",
  "opendata.sukl.gov.cz",
]);

export const USER_AGENT = `t1d-cz-data/${DATA_VERSION} (+${DATA_REPO_URL}; polite Czech T1D open-data pipeline)`;

export type ExpectedFormat = "gzip" | "xlsx" | "zip" | "csv" | "html";

export type FetchPolicy = "immutable" | "yearly" | "quarterly" | "monthly";

// Minimum hours between remote conditional checks (overridable via `--force`).
export const POLICY_TTL_HOURS: Record<FetchPolicy, number> = {
  immutable: Number.POSITIVE_INFINITY,
  yearly: 24 * 30, // 30 days (official UZIS annual datasets)
  quarterly: 24 * 7, // 7 days (official UZIS quarterly datasets)
  monthly: 24, // 24 hours (monthly VZP & NRPZS registers)
};

/**
 * Enforces SSRF/host boundary before any network or cache touch: permits only HTTPS on the
 * default port without embedded credentials against the 6 official Czech public hosts
 * (datanzis.uzis.gov.cz, data.mzcr.cz, data.csu.gov.cz, www.vzp.cz, media.vzpstatic.cz,
 * opendata.sukl.gov.cz).
 */
export function assertAllowedUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`Neplatná URL adresa: ${rawUrl}`);
  }
  if (parsed.protocol !== "https:") {
    throw new Error(`Povolen je pouze protokol HTTPS, odmítnuto: ${parsed.protocol}`);
  }
  if (parsed.port !== "") {
    throw new Error(`Nestandardní port není povolen: ${parsed.port}`);
  }
  if (parsed.username !== "" || parsed.password !== "") {
    throw new Error("Přihlašovací údaje v URL nejsou povoleny.");
  }
  if (!ALLOWED_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw new Error(`Doména není na seznamu povolených úředních zdrojů: ${parsed.hostname}`);
  }
  return parsed;
}

/**
 * Checks leading magic bytes to reject HTML error/maintenance pages disguised as `.gz`, `.xlsx`,
 * or `.csv` before they overwrite a valid cached register file.
 */
export function verifyMagicBytes(head: Buffer, format: ExpectedFormat): boolean {
  if (format === "gzip") {
    return head.length >= 2 && head[0] === 0x1f && head[1] === 0x8b;
  }
  if (format === "xlsx" || format === "zip") {
    return (
      head.length >= 4 &&
      head[0] === 0x50 &&
      head[1] === 0x4b &&
      head[2] === 0x03 &&
      head[3] === 0x04
    );
  }
  if (format === "csv") {
    if (head.length === 0 || head.includes(0x00)) return false;
    const sample = head
      .toString("utf8", 0, Math.min(head.length, 256))
      .replace(/^\uFEFF/, "")
      .trimStart()
      .toLowerCase();
    return (
      sample.length > 0 &&
      !sample.startsWith("<!doctype") &&
      !sample.startsWith("<html") &&
      !sample.startsWith("<?xml")
    );
  }
  return head.length > 0 && !head.includes(0x00);
}

export const REDIRECT_STATUSES = new Set<number>([301, 302, 303, 307, 308]);

export function isRedirectStatus(status: number): boolean {
  return REDIRECT_STATUSES.has(status);
}

/**
 * Decides whether a cached local register file can skip network traffic altogether under its
 * declared cadence (`immutable` archives skip unconditionally once local SHA-256 matches).
 */
export function shouldSkipRemoteCheck({
  policy,
  hasLocalFile,
  previousFetchedAt,
  previousUrl,
  targetUrl,
  force = false,
  ttlHoursOverride,
  nowMs = Date.now(),
}: {
  policy: FetchPolicy;
  hasLocalFile: boolean;
  previousFetchedAt?: string | null;
  previousUrl?: string | null;
  targetUrl: string;
  force?: boolean;
  ttlHoursOverride?: number;
  nowMs?: number;
}): { skip: boolean; reason: string } {
  if (force || !hasLocalFile) return { skip: false, reason: "missing_or_forced" };
  if (previousUrl && previousUrl !== targetUrl) {
    return { skip: false, reason: "url_changed" };
  }
  if (policy === "immutable") {
    return { skip: true, reason: "immutable_cached" };
  }
  if (!previousFetchedAt) return { skip: false, reason: "no_timestamp" };
  const fetchedMs = Date.parse(previousFetchedAt);
  if (!Number.isFinite(fetchedMs)) return { skip: false, reason: "invalid_timestamp" };
  const ageHours = (nowMs - fetchedMs) / (1000 * 60 * 60);
  if (ageHours < 0) return { skip: false, reason: "future_timestamp" };
  const ttl = ttlHoursOverride ?? POLICY_TTL_HOURS[policy];
  if (ageHours < ttl) {
    return {
      skip: true,
      reason:
        ttlHoursOverride !== undefined ? "within_quarterly_closed_ttl" : `within_${policy}_ttl`,
    };
  }
  return { skip: false, reason: "ttl_expired" };
}

export async function sha256File(filePath: string): Promise<string> {
  const hash = crypto.createHash("sha256");
  for await (const chunk of createReadStream(filePath)) {
    hash.update(chunk as Buffer);
  }
  return hash.digest("hex");
}

const nextAllowedAtByHost = new Map<string, number>();

async function respectHostPoliteness(hostname: string, minDelayMs: number): Promise<void> {
  if (minDelayMs <= 0) return;
  const host = hostname.toLowerCase();
  const now = Date.now();
  const slotStart = Math.max(now, nextAllowedAtByHost.get(host) ?? 0);
  // Reserve the next slot synchronously before awaiting so concurrent callers never burst.
  nextAllowedAtByHost.set(host, slotStart + minDelayMs);
  const waitMs = slotStart - now;
  if (waitMs > 0) {
    await new Promise((r) => setTimeout(r, waitMs));
  }
}

export type FetchResult = {
  url: string;
  finalUrl: string;
  path: string;
  bytes: number;
  sha256: string;
  lastModified: string | null;
  etag: string | null;
  notModified: boolean;
  skippedNetwork: boolean;
  skipReason?: string;
  fetchedAt: string;
};

async function fetchWithAllowlistedRedirects(
  startUrl: string,
  headers: Record<string, string>,
  timeoutMs: number,
  politenessDelayMs: number,
  dispatcher: Dispatcher = retryingDispatcher
): Promise<{ response: Response; finalUrl: string }> {
  const initialParsed = assertAllowedUrl(startUrl);
  const initialHost = initialParsed.hostname.toLowerCase();
  let current = initialParsed.toString();
  // One signal for every hop, retry and the body stream: the whole download keeps one deadline.
  const signal = AbortSignal.timeout(timeoutMs);
  const deadline = Date.now() + timeoutMs;

  for (let hop = 0; hop <= 3; hop++) {
    const parsed = assertAllowedUrl(current);
    const sameHost = parsed.hostname.toLowerCase() === initialHost;
    await respectHostPoliteness(parsed.hostname, politenessDelayMs);
    // The abort timer fires on a later tick, so a politeness wait that used up the time is caught here.
    if (Date.now() >= deadline) throw new DOMException("Deadline passed", "TimeoutError");
    const response = await fetch(current, {
      headers: sameHost ? { "user-agent": USER_AGENT, ...headers } : { "user-agent": USER_AGENT },
      redirect: "manual",
      signal,
      dispatcher,
    });
    if (isRedirectStatus(response.status)) {
      const location = response.headers.get("location");
      await response.body?.cancel().catch(() => {});
      if (!location) throw new Error(`Redirect bez hlavičky Location z ${current}`);
      current = assertAllowedUrl(new URL(location, current).toString()).toString();
      continue;
    }
    return { response, finalUrl: current };
  }
  throw new Error(`Příliš mnoho přesměrování pro ${startUrl}`);
}

export async function safeFetchText(
  url: string,
  timeoutMs = 20_000,
  politenessDelayMs = 1500,
  maxBytes = 5 * 1024 * 1024,
  dispatcher: Dispatcher = retryingDispatcher
): Promise<string> {
  const { response } = await fetchWithAllowlistedRedirects(
    url,
    {},
    timeoutMs,
    politenessDelayMs,
    dispatcher
  ).catch((err: unknown) => {
    throw describeTimeout(err, timeoutMs, url);
  });
  if (!response.ok || !response.body) {
    await response.body?.cancel().catch(() => {});
    throw new Error(`Stažení selhalo (${response.status}): ${url}`);
  }
  const declaredLength = Number(response.headers.get("content-length") || 0);
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    await response.body.cancel().catch(() => {});
    throw new Error(`Textová odpověď překračuje limit ${maxBytes} B: ${url}`);
  }
  const chunks: Buffer[] = [];
  let total = 0;
  const nodeStream = Readable.fromWeb(
    response.body as unknown as Parameters<typeof Readable.fromWeb>[0]
  );
  for await (const chunk of nodeStream) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array);
    total += buf.byteLength;
    if (total > maxBytes) {
      nodeStream.destroy();
      throw new Error(`Textová odpověď překročila limit ${maxBytes} B: ${url}`);
    }
    chunks.push(buf);
  }
  return Buffer.concat(chunks).toString("utf8");
}

/**
 * Names the URL and the limit on a deadline abort. Why: `AbortSignal.timeout` rejects with a bare
 * `TimeoutError` that names no file, so a failed refresh did not say which download was too slow
 * (#263). Any other error passes through unchanged.
 */
export function describeTimeout(err: unknown, timeoutMs: number, url: string): unknown {
  if ((err as { name?: unknown } | null)?.name !== "TimeoutError") return err;
  return new Error(`Vypršel celkový časový limit (${timeoutMs} ms) pro ${url}`, { cause: err });
}

export async function safeDownloadFile({
  url,
  destPath,
  format,
  policy = "monthly",
  force = false,
  ttlHoursOverride,
  politenessDelayMs = 1500,
  maxBytes = 350 * 1024 * 1024,
  timeoutMs = 180_000,
  expectedSha256,
  previous,
  dispatcher = retryingDispatcher,
}: {
  url: string;
  destPath: string;
  format: ExpectedFormat;
  policy?: FetchPolicy;
  force?: boolean;
  ttlHoursOverride?: number;
  politenessDelayMs?: number;
  maxBytes?: number;
  timeoutMs?: number;
  /** Pinned SHA-256 from sources.json (mandatory for immutable archives, #121). */
  expectedSha256?: string;
  previous?: {
    url?: string;
    finalUrl?: string;
    etag?: string | null;
    lastModified?: string | null;
    sha256?: string;
    fetchedAt?: string;
  };
  /** Custom undici dispatcher (tests pass shorter retry waits). */
  dispatcher?: Dispatcher;
}): Promise<FetchResult> {
  // Always validate target URL against allowlist BEFORE creating directories or trusting cache.
  assertAllowedUrl(url);
  await mkdir(path.dirname(destPath), { recursive: true });
  let localSize = 0;
  let hasLocalFile = false;
  try {
    const st = await stat(destPath);
    localSize = st.size;
    hasLocalFile = st.size > 0;
  } catch {
    hasLocalFile = false;
  }

  const skipCheck = shouldSkipRemoteCheck({
    policy,
    hasLocalFile,
    previousFetchedAt: previous?.fetchedAt,
    previousUrl: previous?.url ?? previous?.finalUrl,
    targetUrl: url,
    force,
    ttlHoursOverride,
  });

  // Verify local SHA-256 before trusting ANY cached file (including CI actions/cache restores).
  // When `expectedSha256` is pinned in sources.json, cached files must match the pinned digest too.
  if (skipCheck.skip && (expectedSha256 || previous?.sha256)) {
    const cachedFinalUrl = previous?.finalUrl ?? url;
    assertAllowedUrl(cachedFinalUrl);
    const actualHash = await sha256File(destPath);
    const requiredHash = expectedSha256 ?? previous!.sha256!;
    if (actualHash === requiredHash && (!previous?.sha256 || actualHash === previous.sha256)) {
      return {
        url,
        finalUrl: cachedFinalUrl,
        path: destPath,
        bytes: localSize,
        sha256: actualHash,
        lastModified: previous?.lastModified ?? null,
        etag: previous?.etag ?? null,
        notModified: true,
        skippedNetwork: true,
        skipReason: skipCheck.reason,
        fetchedAt: previous?.fetchedAt ?? new Date().toISOString(),
      };
    }
  }

  const conditionalHeaders: Record<string, string> = {};
  if (!force && hasLocalFile && previous?.sha256) {
    if (previous.etag) conditionalHeaders["if-none-match"] = previous.etag;
    if (previous.lastModified) conditionalHeaders["if-modified-since"] = previous.lastModified;
  }

  const { response, finalUrl } = await fetchWithAllowlistedRedirects(
    url,
    conditionalHeaders,
    timeoutMs,
    politenessDelayMs,
    dispatcher
  ).catch((err: unknown) => {
    throw describeTimeout(err, timeoutMs, url);
  });

  if (response.status === 304 && !force && hasLocalFile && previous?.sha256) {
    await response.body?.cancel().catch(() => {});
    const actualHash = await sha256File(destPath);
    const matchesPinned = !expectedSha256 || actualHash === expectedSha256;
    if (actualHash === previous.sha256 && matchesPinned) {
      return {
        url,
        finalUrl,
        path: destPath,
        bytes: localSize,
        sha256: previous.sha256,
        lastModified: response.headers.get("last-modified") ?? previous.lastModified ?? null,
        etag: response.headers.get("etag") ?? previous.etag ?? null,
        notModified: true,
        skippedNetwork: false,
        fetchedAt: new Date().toISOString(),
      };
    }
    // Local file diverged from manifest or pinned SHA-256 despite 304 -> force clean re-download.
    return safeDownloadFile({
      url,
      destPath,
      format,
      policy,
      expectedSha256,
      force: true,
      politenessDelayMs,
      maxBytes,
      timeoutMs,
      dispatcher,
    });
  }

  if (!response.ok || !response.body) {
    await response.body?.cancel().catch(() => {});
    throw new Error(`Stažení souboru selhalo (HTTP ${response.status}): ${finalUrl}`);
  }

  const declaredLength = Number(response.headers.get("content-length") || 0);
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    await response.body.cancel().catch(() => {});
    throw new Error(`Soubor překračuje povolený limit ${maxBytes} B: ${declaredLength} B`);
  }

  const nonce = crypto.randomBytes(6).toString("hex");
  const tmpPath = `${destPath}.${process.pid}.${nonce}.tmp`;
  const hash = crypto.createHash("sha256");
  const writer = createWriteStream(tmpPath, { flags: "wx" });
  let writeError: Error | null = null;
  writer.on("error", (err) => {
    writeError = err;
  });

  let bytes = 0;
  let headBuf = Buffer.alloc(0);

  let nodeStream: Readable | null = null;
  try {
    nodeStream = Readable.fromWeb(
      response.body as unknown as Parameters<typeof Readable.fromWeb>[0]
    );
    for await (const chunk of nodeStream) {
      if (writeError) throw writeError;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array);
      bytes += buf.byteLength;
      if (bytes > maxBytes) {
        throw new Error(`Stream překročil limit ${maxBytes} B pro ${finalUrl}`);
      }
      if (headBuf.length < 512) {
        headBuf = Buffer.concat([headBuf, buf.subarray(0, 512 - headBuf.length)]);
      }
      hash.update(buf);
      if (!writer.write(buf)) {
        await new Promise<void>((resolve, reject) => {
          const onDrain = () => {
            writer.off("error", onErr);
            resolve();
          };
          const onErr = (err: Error) => {
            writer.off("drain", onDrain);
            reject(err);
          };
          writer.once("drain", onDrain);
          writer.once("error", onErr);
        });
      }
    }
    if (writeError) throw writeError;
    writer.end();
    await finished(writer);

    if (bytes === 0 || !verifyMagicBytes(headBuf, format)) {
      throw new Error(`Stažený soubor neodpovídá očekávanému formátu '${format}': ${finalUrl}`);
    }
    const computedSha256 = hash.digest("hex");
    if (expectedSha256 && computedSha256 !== expectedSha256) {
      throw new Error(
        `Nesoulad připnutého SHA-256 pro neměnný zdroj ${finalUrl}: očekáváno ${expectedSha256}, získáno ${computedSha256}`
      );
    }
    await rename(tmpPath, destPath);
    return {
      url,
      finalUrl,
      path: destPath,
      bytes,
      sha256: computedSha256,
      lastModified: response.headers.get("last-modified"),
      etag: response.headers.get("etag"),
      notModified: false,
      skippedNetwork: false,
      fetchedAt: new Date().toISOString(),
    };
  } catch (err) {
    nodeStream?.destroy();
    writer.destroy();
    // The temp file opens asynchronously: unlinking before the writer has closed can run ahead of
    // the open and leave an empty .tmp file behind when the first chunk already fails.
    if (!writer.closed) await once(writer, "close").catch(() => {});
    await unlink(tmpPath).catch(() => {});
    throw describeTimeout(err, timeoutMs, url);
  }
}

export async function readManifestIfExists<T>(manifestPath: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(manifestPath, "utf8")) as T;
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === "ENOENT") return null;
    console.warn(`[safe-fetch] Poškozený nebo nečitelný manifest ${manifestPath}:`, err);
    return null;
  }
}
