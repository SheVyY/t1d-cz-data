// Read-only Cloudflare Worker hosting https://mcp.data.sjednickou.cz/mcp.
// Stateless, zero auth, zero PII, zero query logging; reads only allowlisted JSON snapshots
// from https://data.sjednickou.cz/data/processed/ with bounded in-isolate LRU TTL caching
// and 1-hour Cloudflare edge caching.
// Runs on the Workers Free plan (10 ms CPU), so the largest tables are read one year at a time.
import { isAllowedDataFile } from "../../src/mcp-helpers.ts";
import { handleMcpHttpRequest } from "../../src/mcp-protocol.ts";
import type { McpDataLoader } from "../../src/mcp-tools.ts";
import { DATA_PORTAL_URL } from "../../src/portal-constants.ts";

type WorkerEnv = {
  DATA_BASE_URL?: string;
  RATE_LIMITER?: { limit(options: { key: string }): Promise<{ success: boolean }> };
};

type CacheEntry = {
  value: unknown;
  expiresAt: number;
  rawBytes: number;
};

type CloudflareRequestInit = RequestInit & {
  cf?: { cacheEverything?: boolean; cacheTtlByStatus?: Record<string, number> };
};

export type EdgeLoaderOptions = {
  ttlMs?: number;
  maxEntries?: number;
  maxRawBytes?: number;
  maxFileBytes?: number;
  now?: () => number;
};

const DEFAULT_CACHE_TTL_MS = 3_600_000;
const DEFAULT_MAX_CACHE_ENTRIES = 12;
const DEFAULT_MAX_RAW_BYTES = 10_000_000;
const DEFAULT_MAX_FILE_BYTES = 8_000_000;
const UTF8_DECODER = new TextDecoder();

/** An empty or foreign document would read as "no patients", so it counts as a failed download. */
function holdsData(doc: unknown): boolean {
  if (doc === null || typeof doc !== "object") return false;
  const { rows, datasets, sources, availableYears } = doc as Record<string, unknown>;
  if (rows !== undefined) return Array.isArray(rows) && rows.length > 0;
  const content = datasets ?? availableYears ?? sources;
  return content !== null && typeof content === "object" && Object.keys(content).length > 0;
}

/**
 * Creates an edge-safe JSON loader with byte-budgeted LRU TTL caching, so parsed tables stay inside
 * the 128 MB isolate memory cap and are not parsed again on every call. Failures are not cached.
 * A download that has not finished is never shared: Cloudflare ties it to the visitor who started
 * it, so the others could wait for one that was cancelled. The edge cache absorbs the repeats.
 */
export function createEdgeLoader(baseUrl: string, options: EdgeLoaderOptions = {}): McpDataLoader {
  const ttlMs = options.ttlMs ?? DEFAULT_CACHE_TTL_MS;
  const maxEntries = options.maxEntries ?? DEFAULT_MAX_CACHE_ENTRIES;
  const maxRawBytes = options.maxRawBytes ?? DEFAULT_MAX_RAW_BYTES;
  const maxFileBytes = options.maxFileBytes ?? DEFAULT_MAX_FILE_BYTES;
  const now = options.now ?? (() => Date.now());
  const cache = new Map<string, CacheEntry>();
  let totalRawBytes = 0;
  const cleanBase = baseUrl.replace(/\/+$/, "");

  const evictKey = (key: string): void => {
    const existing = cache.get(key);
    if (!existing) return;
    cache.delete(key);
    totalRawBytes = Math.max(0, totalRawBytes - existing.rawBytes);
  };

  const load = async (filename: string): Promise<unknown> => {
    if (!isAllowedDataFile(filename)) {
      throw new Error(`Disallowed data file: ${filename}`);
    }
    const ts = now();
    const hit = cache.get(filename);
    if (hit && hit.expiresAt > ts) {
      // Refresh LRU position without altering byte accounting.
      cache.delete(filename);
      cache.set(filename, hit);
      return hit.value;
    }
    if (hit) evictKey(filename);

    const url = `${cleanBase}/data/processed/${filename}`;
    const init: CloudflareRequestInit = {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(8_000),
      // An error page must never stay in the edge cache in place of the data.
      cf: {
        cacheEverything: true,
        cacheTtlByStatus: { "200-299": Math.floor(ttlMs / 1000), "300-599": -1 },
      },
    };
    const response = await fetch(url, init);
    if (!response.ok) {
      throw new Error(`Upstream data fetch failed (${response.status}) for ${filename}.`);
    }
    const clHeader = response.headers.get("content-length");
    if (clHeader !== null) {
      const cl = Number(clHeader);
      if (Number.isFinite(cl) && cl > maxFileBytes) {
        throw new Error(
          `Upstream data file exceeds size cap (${cl} > ${maxFileBytes} bytes) for ${filename}.`
        );
      }
    }
    // Raw bytes give the exact size without encoding the text a second time.
    const body = await response.arrayBuffer();
    const rawBytes = body.byteLength;
    if (rawBytes > maxFileBytes) {
      throw new Error(
        `Upstream data file exceeds size cap (${rawBytes} > ${maxFileBytes} bytes) for ${filename}.`
      );
    }
    const parsed = JSON.parse(UTF8_DECODER.decode(body)) as unknown;
    if (!holdsData(parsed)) throw new Error(`Upstream data file is empty: ${filename}.`);
    if (rawBytes <= maxRawBytes && maxEntries > 0) {
      evictKey(filename);
      while (
        cache.size > 0 &&
        (cache.size >= maxEntries || totalRawBytes + rawBytes > maxRawBytes)
      ) {
        const oldestKey = cache.keys().next().value;
        if (oldestKey === undefined) break;
        evictKey(oldestKey);
      }
      cache.set(filename, { value: parsed, expiresAt: now() + ttlMs, rawBytes });
      totalRawBytes += rawBytes;
    }
    return parsed;
  };
  return Object.assign(load, { readsYearParts: true });
}

const loadersByBase = new Map<string, McpDataLoader>();

function getWorkerLoader(baseUrl: string): McpDataLoader {
  const key = baseUrl.replace(/\/+$/, "");
  let loader = loadersByBase.get(key);
  if (!loader) {
    loader = createEdgeLoader(key);
    loadersByBase.set(key, loader);
  }
  return loader;
}

/** One household or server owns a whole IPv6 /64, so counting single addresses would limit nobody. */
export function rateLimitKey(ip: string | null): string {
  if (!ip) return "unknown";
  // An IPv4 address can also arrive written as ::ffff:1.2.3.4 and must not get a second allowance.
  if (!ip.includes(":") || ip.includes(".")) return ip.slice(ip.lastIndexOf(":") + 1);
  const [start = "", end] = ip.toLowerCase().split("::");
  const head = start.split(":").filter(Boolean);
  const tail = (end ?? "").split(":").filter(Boolean);
  const zeros = end === undefined ? 0 : Math.max(0, 8 - head.length - tail.length);
  const groups = [...head, ...Array<string>(zeros).fill("0"), ...tail];
  const prefix = groups.slice(0, 4).map((group) => group.replace(/^0+(?=.)/, ""));
  return `${prefix.join(":")}::/64`;
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    if (env.RATE_LIMITER && request.method === "POST") {
      const key = rateLimitKey(request.headers.get("cf-connecting-ip"));
      const { success } = await env.RATE_LIMITER.limit({ key });
      if (!success) {
        return new Response(
          JSON.stringify({
            jsonrpc: "2.0",
            id: null,
            error: { code: -32_603, message: "Too many requests. Try again in a minute." },
          }),
          {
            status: 429,
            headers: {
              "Access-Control-Allow-Origin": "*",
              "Cache-Control": "no-store",
              "Content-Type": "application/json; charset=utf-8",
              "Retry-After": "60",
              "X-Content-Type-Options": "nosniff",
            },
          }
        );
      }
    }
    // No Origin allowlist on purpose: the data is public, there is no login and nothing can be
    // changed, so any website may call this. The localhost server does check Origin and Host.
    const baseUrl = env.DATA_BASE_URL ?? DATA_PORTAL_URL;
    return handleMcpHttpRequest(request, getWorkerLoader(baseUrl));
  },
};
