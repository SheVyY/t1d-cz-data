// Read-only Cloudflare Worker hosting https://mcp.data.sjednickou.cz/mcp.
// Stateless, zero auth, zero PII, zero query logging; reads only allowlisted JSON snapshots
// from https://data.sjednickou.cz/data/processed/ with bounded in-isolate LRU TTL caching,
// concurrent in-flight deduplication, and 1-hour Cloudflare edge caching.
// Production deployment note: cold-parsing 4 MB JSON snapshots (t1d-devices-e10.json,
// sukl-insulin-dispensing-by-region.json) can exceed Cloudflare Workers Free tier 10 ms CPU;
// deploy on Cloudflare Workers Paid for production, set workers_dev = false in wrangler.toml,
// and attach a Cloudflare WAF rate-limit rule when binding mcp.data.sjednickou.cz.
import { handleMcpHttpRequest } from "../../src/mcp-protocol.ts";
import { MCP_ALLOWED_FILES } from "../../src/mcp-tool-defs.ts";
import type { McpDataLoader } from "../../src/mcp-tools.ts";
import { DATA_PORTAL_URL } from "../../src/portal-constants.ts";

type WorkerEnv = {
  DATA_BASE_URL?: string;
};

type CacheEntry = {
  value: unknown;
  expiresAt: number;
  rawBytes: number;
};

type CloudflareRequestInit = RequestInit & {
  cf?: { cacheEverything?: boolean; cacheTtl?: number };
};

export type EdgeLoaderOptions = {
  ttlMs?: number;
  maxEntries?: number;
  maxRawBytes?: number;
  maxFileBytes?: number;
  now?: () => number;
};

const DEFAULT_CACHE_TTL_MS = 3_600_000;
const DEFAULT_MAX_CACHE_ENTRIES = 8;
const DEFAULT_MAX_RAW_BYTES = 10_000_000;
const DEFAULT_MAX_FILE_BYTES = 8_000_000;
const UTF8_ENCODER = new TextEncoder();

/**
 * Creates an edge-safe JSON loader with byte-budgeted LRU TTL caching and in-flight Promise
 * deduplication so 3-4 MB snapshots (t1d-devices-e10.json, sukl-insulin-dispensing-by-region.json)
 * stay inside the 128 MB isolate memory cap and avoid repeated cold JSON.parse CPU spikes
 * (Cloudflare Workers Paid CPU limit recommended for production) without caching failed responses.
 */
export function createEdgeLoader(baseUrl: string, options: EdgeLoaderOptions = {}): McpDataLoader {
  const ttlMs = options.ttlMs ?? DEFAULT_CACHE_TTL_MS;
  const maxEntries = options.maxEntries ?? DEFAULT_MAX_CACHE_ENTRIES;
  const maxRawBytes = options.maxRawBytes ?? DEFAULT_MAX_RAW_BYTES;
  const maxFileBytes = options.maxFileBytes ?? DEFAULT_MAX_FILE_BYTES;
  const now = options.now ?? (() => Date.now());
  const cache = new Map<string, CacheEntry>();
  let totalRawBytes = 0;
  const inFlight = new Map<string, Promise<unknown>>();
  const cleanBase = baseUrl.replace(/\/+$/, "");

  const evictKey = (key: string): void => {
    const existing = cache.get(key);
    if (!existing) return;
    cache.delete(key);
    totalRawBytes = Math.max(0, totalRawBytes - existing.rawBytes);
  };

  return async (filename: string): Promise<unknown> => {
    if (!MCP_ALLOWED_FILES.has(filename)) {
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

    const existing = inFlight.get(filename);
    if (existing) return existing;

    const url = `${cleanBase}/data/processed/${filename}`;
    const init: CloudflareRequestInit = {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(8_000),
      cf: { cacheEverything: true, cacheTtl: Math.floor(ttlMs / 1000) },
    };
    const pending = (async () => {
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
      const rawText = await response.text();
      const rawBytes = UTF8_ENCODER.encode(rawText).byteLength;
      if (rawBytes > maxFileBytes) {
        throw new Error(
          `Upstream data file exceeds size cap (${rawBytes} > ${maxFileBytes} bytes) for ${filename}.`
        );
      }
      const parsed = JSON.parse(rawText) as unknown;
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
    })();
    inFlight.set(filename, pending);
    try {
      return await pending;
    } finally {
      inFlight.delete(filename);
    }
  };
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

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const baseUrl = env.DATA_BASE_URL ?? DATA_PORTAL_URL;
    return handleMcpHttpRequest(request, getWorkerLoader(baseUrl));
  },
};
