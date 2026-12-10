import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";

const ROOT = process.cwd();
const PROCESSED = path.join(ROOT, "data", "processed");

test("Cloudflare Worker bundle imports zero node:* modules and handles /mcp, /mcp/, and error caching", async () => {
  const edgeModules = [
    "workers/mcp/index.ts",
    "src/portal-constants.ts",
    "src/llms-txt.ts",
    "src/mcp-tool-defs.ts",
    "src/mcp-clinical-caveats.ts",
    "src/mcp-geo.ts",
    "src/mcp-helpers.ts",
    "src/mcp-market-clinics.ts",
    "src/mcp-market-tools.ts",
    "src/mcp-query-tool.ts",
    "src/mcp-tools.ts",
    "src/mcp-protocol.ts",
  ];
  for (const rel of edgeModules) {
    const src = await readFile(path.join(ROOT, rel), "utf8");
    assert.ok(!/from\s+["']node:/.test(src), `${rel} must not import node:* modules`);
    assert.ok(
      !/from\s+["'][^"']*standards\.ts["']/.test(src),
      `${rel} must import portal-constants.ts, not Node-only standards.ts`
    );
  }

  const workerMod = await import("../../workers/mcp/index.ts");
  const worker = workerMod.default;
  const notFound = await worker.fetch(new Request("https://mcp.data.sjednickou.cz/other"), {});
  assert.equal(notFound.status, 404);
  const discovery = await worker.fetch(new Request("https://mcp.data.sjednickou.cz/mcp"), {});
  assert.equal(discovery.status, 200);
  assert.equal(((await discovery.json()) as { readOnly: boolean }).readOnly, true);
  const trailingSlash = await worker.fetch(new Request("https://mcp.data.sjednickou.cz/mcp/"), {});
  assert.equal(trailingSlash.status, 200);

  const origFetch = globalThis.fetch;
  try {
    // 1. Failed fetches (HTTP 500 and malformed HTML/JSON) must NOT be cached
    globalThis.fetch = (async () =>
      new Response("boom", { status: 500 })) as typeof globalThis.fetch;
    const errRes = await worker.fetch(
      new Request("https://mcp.data.sjednickou.cz/mcp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 9,
          method: "tools/call",
          params: { name: "t1d_list_datasets", arguments: {} },
        }),
      }),
      {}
    );
    assert.equal(errRes.status, 200);
    assert.equal(((await errRes.json()) as { result: { isError: boolean } }).result.isError, true);

    globalThis.fetch = (async () =>
      new Response("<html>502</html>", { status: 200 })) as typeof globalThis.fetch;
    const badJsonRes = await worker.fetch(
      new Request("https://mcp.data.sjednickou.cz/mcp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 10,
          method: "tools/call",
          params: { name: "t1d_list_datasets", arguments: {} },
        }),
      }),
      {}
    );
    assert.equal(badJsonRes.status, 200);
    assert.equal(
      ((await badJsonRes.json()) as { result: { isError: boolean } }).result.isError,
      true
    );

    const realSummary = await readFile(path.join(PROCESSED, "summary-metrics.json"), "utf8");
    let workerFetches = 0;
    globalThis.fetch = (async () => {
      workerFetches += 1;
      return new Response(realSummary, {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof globalThis.fetch;
    const okWorkerRes = await worker.fetch(
      new Request("https://mcp.data.sjednickou.cz/mcp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 11,
          method: "tools/call",
          params: { name: "t1d_list_datasets", arguments: { section: "6" } },
        }),
      }),
      {}
    );
    assert.equal(okWorkerRes.status, 200);
    const okWorkerBody = (await okWorkerRes.json()) as {
      result: { isError?: boolean; structuredContent?: { data_generated_at?: string | null } };
    };
    assert.equal(okWorkerBody.result.isError, undefined);
    assert.equal(
      okWorkerBody.result.structuredContent?.data_generated_at,
      (JSON.parse(realSummary) as { generatedAt: string }).generatedAt
    );
    assert.equal(workerFetches, 1);

    // 2. createEdgeLoader: in-flight dedupe, bounded LRU eviction, TTL expiry, and allowlist guard
    let clock = 1_000;
    let loaderFetches = 0;
    globalThis.fetch = (async (input: string | URL | Request) => {
      loaderFetches += 1;
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      await new Promise((r) => setTimeout(r, 10));
      return new Response(JSON.stringify({ source: url, n: loaderFetches }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof globalThis.fetch;
    const edgeLoader = workerMod.createEdgeLoader("https://data.sjednickou.cz/", {
      ttlMs: 500,
      maxEntries: 2,
      now: () => clock,
    });
    await assert.rejects(() => edgeLoader("../../etc/passwd"), /Disallowed data file/);

    // 5 concurrent requests for the same file trigger exactly 1 upstream fetch
    const parallel = await Promise.all([
      edgeLoader("summary-metrics.json"),
      edgeLoader("summary-metrics.json"),
      edgeLoader("summary-metrics.json"),
      edgeLoader("summary-metrics.json"),
      edgeLoader("summary-metrics.json"),
    ]);
    assert.equal(loaderFetches, 1);
    assert.equal((parallel[4] as { n: number }).n, 1);

    // Cache hit refreshes LRU and incurs 0 fetches; 2 more files evict the least-recently-used entry
    await edgeLoader("t1d-ndr-trends.json");
    assert.equal(loaderFetches, 2);
    await edgeLoader("summary-metrics.json"); // refresh summary-metrics as MRU
    assert.equal(loaderFetches, 2);
    await edgeLoader("vzp-diabetes-devices.json"); // evicts t1d-ndr-trends (oldest)
    assert.equal(loaderFetches, 3);
    await edgeLoader("summary-metrics.json"); // still cached
    assert.equal(loaderFetches, 3);
    await edgeLoader("t1d-ndr-trends.json"); // evicted -> refetched
    assert.equal(loaderFetches, 4);

    // Advancing clock past TTL expires cached entry
    clock += 600;
    await edgeLoader("t1d-ndr-trends.json");
    assert.equal(loaderFetches, 5);

    // 3. Byte-budgeted LRU: evicts by raw UTF-8 bytes even when maxEntries has room,
    // rejects files over maxFileBytes (Content-Length and actual UTF-8 body), and does
    // not cache a response that exceeds maxRawBytes.
    let byteClock = 10_000;
    let byteFetches = 0;
    const payloads = new Map<string, { body: string; headers?: Record<string, string> }>([
      ["summary-metrics.json", { body: JSON.stringify({ pad: "a".repeat(80) }) }], // ~92 B
      ["t1d-ndr-trends.json", { body: JSON.stringify({ pad: "b".repeat(80) }) }], // ~92 B
      ["vzp-diabetes-devices.json", { body: JSON.stringify({ pad: "c".repeat(120) }) }], // ~132 B
      [
        "t1d-clinics-by-region.json",
        { body: JSON.stringify({ pad: "d".repeat(220) }) }, // ~232 B (> maxRawBytes 200, <= maxFileBytes 300)
      ],
      [
        "t1d-clinics-by-district.json",
        {
          body: JSON.stringify({ pad: "e".repeat(10) }),
          headers: { "Content-Length": "999" },
        },
      ],
      [
        "t1d-devices-e10.json",
        // Multi-byte UTF-8 ("č" = 2 bytes): 180 chars -> > 360 UTF-8 bytes (> maxFileBytes 300)
        { body: JSON.stringify({ pad: "č".repeat(180) }) },
      ],
    ]);
    globalThis.fetch = (async (input: string | URL | Request) => {
      byteFetches += 1;
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      const name = url.split("/").pop()!;
      const entry = payloads.get(name)!;
      return new Response(entry.body, {
        status: 200,
        headers: { "Content-Type": "application/json", ...(entry.headers ?? {}) },
      });
    }) as typeof globalThis.fetch;

    const byteLoader = workerMod.createEdgeLoader("https://data.sjednickou.cz", {
      ttlMs: 500,
      maxEntries: 10,
      maxRawBytes: 200,
      maxFileBytes: 300,
      now: () => byteClock,
    });

    await byteLoader("summary-metrics.json"); // ~92 B (total ~92)
    await byteLoader("t1d-ndr-trends.json"); // ~92 B (total ~184 <= 200)
    assert.equal(byteFetches, 2);
    // Refresh summary-metrics as MRU, then load 132 B file -> must evict t1d-ndr-trends (~92+132 > 200 -> evicts both? wait: 92+132=224 > 200 so both evicted!)
    await byteLoader("summary-metrics.json");
    assert.equal(byteFetches, 2);
    await byteLoader("vzp-diabetes-devices.json"); // 132 B evicts LRU entries until total + 132 <= 200
    assert.equal(byteFetches, 3);
    await byteLoader("vzp-diabetes-devices.json"); // still cached
    assert.equal(byteFetches, 3);
    await byteLoader("t1d-ndr-trends.json"); // was evicted by byte budget -> refetched (92 B, evicts 132 B since 132+92 > 200)
    assert.equal(byteFetches, 4);

    // Response > maxRawBytes (232 B) but <= maxFileBytes (300 B) parses OK, is not cached, and keeps t1d-ndr-trends cached
    const largeOk = (await byteLoader("t1d-clinics-by-region.json")) as { pad: string };
    assert.equal(largeOk.pad.length, 220);
    assert.equal(byteFetches, 5);
    await byteLoader("t1d-ndr-trends.json"); // still cached
    assert.equal(byteFetches, 5);
    await byteLoader("t1d-clinics-by-region.json"); // not cached -> refetched
    assert.equal(byteFetches, 6);

    // Content-Length > maxFileBytes rejected before reading body
    await assert.rejects(() => byteLoader("t1d-clinics-by-district.json"), /exceeds size cap/);
    // Multi-byte UTF-8 body > maxFileBytes rejected before JSON.parse
    await assert.rejects(() => byteLoader("t1d-devices-e10.json"), /exceeds size cap/);

    // Expired entry reclaims its bytes cleanly
    byteClock += 600;
    await byteLoader("t1d-ndr-trends.json");
    assert.equal(byteFetches, 9);
  } finally {
    globalThis.fetch = origFetch;
  }
});
