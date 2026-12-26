import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { handleMcpHttpRequest, MCP_MAX_BODY_BYTES } from "../../src/mcp-protocol.ts";
import type { McpDataLoader } from "../../src/mcp-tools.ts";
import { DATASET_SCHEMAS } from "../../src/schemas.ts";
import { initializeMessage, postRpc, rpc } from "./mcp-test-client.ts";

const LATEST_SESSION_VERSION = "2025-11-25";
const ROOT = process.cwd();
const PROCESSED = path.join(ROOT, "data", "processed");

const diskLoader: McpDataLoader = async (filename: string) => {
  const raw = await readFile(path.join(PROCESSED, filename), "utf8");
  return JSON.parse(raw) as unknown;
};

test("MCP JSON-RPC 2.0 and Streamable HTTP protocol enforce security, origins, sizes, and errors", async () => {
  // Protocol JSON-RPC checks
  const init = await rpc(initializeMessage(LATEST_SESSION_VERSION), diskLoader);
  const initRes = init?.result as Record<string, unknown>;
  assert.equal(initRes["protocolVersion"], LATEST_SESSION_VERSION);
  const initOld = await rpc(initializeMessage("2025-03-26"), diskLoader);
  assert.equal(initOld?.result?.["protocolVersion"], "2025-03-26");
  const initFuture = await rpc(initializeMessage("2099-01-01"), diskLoader);
  assert.equal(initFuture?.result?.["protocolVersion"], LATEST_SESSION_VERSION);
  const instructions = String(initRes["instructions"]);
  assert.ok(instructions.includes("t1d_get_trends"));
  assert.ok(instructions.includes("t1d_get_methodology"));
  assert.equal(instructions.includes("34,294"), false);

  assert.equal(
    await rpc({ jsonrpc: "2.0", method: "notifications/initialized" }, diskLoader),
    null
  );
  assert.deepEqual((await rpc({ jsonrpc: "2.0", id: 2, method: "ping" }, diskLoader))?.result, {});

  const listed = await rpc({ jsonrpc: "2.0", id: 3, method: "tools/list" }, diskLoader);
  assert.equal((listed?.result as { tools: unknown[] }).tools.length, 9);

  const resList = await rpc({ jsonrpc: "2.0", id: 4, method: "resources/list" }, diskLoader);
  assert.equal((resList?.result as { resources: unknown[] }).resources.length, 4);

  const resRead = await rpc(
    { jsonrpc: "2.0", id: 5, method: "resources/read", params: { uri: "t1d://methodology-rules" } },
    diskLoader
  );
  assert.ok((resRead?.result as { contents: unknown[] }).contents.length === 1);

  // Invalid requests & params
  const batch = await postRpc([{ jsonrpc: "2.0", id: 1, method: "ping" }], diskLoader);
  assert.equal(batch.response.status, 400, "a batch would get around the rate limit");
  assert.match(batch.reply?.error?.message ?? "", /batches are not supported/);
  const listen = { jsonrpc: "2.0", id: 14, method: "subscriptions/listen" };
  const refused = await postRpc(listen, diskLoader);
  assert.equal(refused.response.status, 404, "an open stream would hold the connection");
  assert.equal(refused.reply?.id, 14);
  for (const name of ["constructor", "t1d_nope"]) {
    const call = { jsonrpc: "2.0", id: 13, method: "tools/call", params: { name } };
    const reply = await rpc(call, diskLoader);
    assert.equal(reply?.error?.code, -32602);
    assert.match(reply?.error?.message ?? "", /Unknown tool/);
  }
  assert.equal((await rpc([], diskLoader))?.error?.code, -32600);
  assert.equal(
    (await rpc({ jsonrpc: "1.0", id: 1, method: "ping" }, diskLoader))?.error?.code,
    -32600
  );
  assert.equal(
    (await rpc({ jsonrpc: "2.0", id: { bad: 1 }, method: "ping" }, diskLoader))?.error?.code,
    -32600
  );
  assert.equal(
    (await rpc({ jsonrpc: "2.0", id: 6, method: "nope/x" }, diskLoader))?.error?.code,
    -32601
  );
  assert.equal(
    (await rpc({ jsonrpc: "2.0", id: 7, method: "tools/call", params: [] }, diskLoader))?.error
      ?.code,
    -32600
  );
  assert.equal(
    (await rpc({ jsonrpc: "2.0", id: 8, method: "tools/call", params: { name: "" } }, diskLoader))
      ?.error?.code,
    -32602
  );
  assert.equal(
    (
      await rpc(
        {
          jsonrpc: "2.0",
          id: 9,
          method: "tools/call",
          params: { name: "t1d_list_datasets", arguments: [] },
        },
        diskLoader
      )
    )?.error?.code,
    -32602
  );
  assert.equal(
    (await rpc({ jsonrpc: "2.0", id: 10, method: "resources/read", params: null }, diskLoader))
      ?.error?.code,
    -32600
  );
  assert.equal(
    (
      await rpc(
        { jsonrpc: "2.0", id: 11, method: "resources/read", params: { uri: "" } },
        diskLoader
      )
    )?.error?.code,
    -32602
  );
  assert.equal(
    (
      await rpc(
        { jsonrpc: "2.0", id: 12, method: "resources/read", params: { uri: "t1d://missing" } },
        diskLoader
      )
    )?.error?.code,
    -32602
  );

  // HTTP layer checks (GET, OPTIONS, 405, 403 DNS rebinding, 413 oversize, 400 parse, 202 notify, 200 call)
  const getRes = await handleMcpHttpRequest(
    new Request("http://127.0.0.1/mcp", { method: "GET" }),
    diskLoader
  );
  assert.equal(getRes.status, 200);
  assert.equal(((await getRes.json()) as { readOnly: boolean }).readOnly, true);
  const sseGet = await handleMcpHttpRequest(
    new Request("http://127.0.0.1/mcp", {
      method: "GET",
      headers: { Accept: "text/event-stream" },
    }),
    diskLoader
  );
  assert.equal(sseGet.status, 405);

  const optRes = await handleMcpHttpRequest(
    new Request("http://127.0.0.1/mcp", { method: "OPTIONS" }),
    diskLoader
  );
  assert.equal(optRes.status, 204);

  const putRes = await handleMcpHttpRequest(
    new Request("http://127.0.0.1/mcp", { method: "PUT" }),
    diskLoader
  );
  assert.equal(putRes.status, 405);
  assert.equal(
    (
      await handleMcpHttpRequest(
        new Request("http://127.0.0.1/other", { method: "POST" }),
        diskLoader
      )
    ).status,
    404
  );
  assert.equal(
    (
      await handleMcpHttpRequest(
        new Request("http://127.0.0.1/mcp", {
          method: "POST",
          headers: { "Content-Type": "text/plain" },
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }),
        }),
        diskLoader
      )
    ).status,
    415
  );

  const evilOrigin = await handleMcpHttpRequest(
    new Request("http://127.0.0.1/mcp", {
      method: "POST",
      headers: { Origin: "https://evil.example", "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }),
    }),
    diskLoader,
    { allowedOrigins: new Set(["http://127.0.0.1:8787"]) }
  );
  assert.equal(evilOrigin.status, 403);
  assert.equal(
    (
      await handleMcpHttpRequest(
        new Request("http://127.0.0.1/mcp", { method: "GET", headers: { Host: "evil.com" } }),
        diskLoader,
        { allowedHosts: new Set(["127.0.0.1:8787"]) }
      )
    ).status,
    403
  );
  assert.equal(
    (
      await handleMcpHttpRequest(
        new Request("http://127.0.0.1/mcp/", { method: "GET" }),
        diskLoader
      )
    ).status,
    200
  );
  assert.equal(
    (
      await handleMcpHttpRequest(
        new Request("http://127.0.0.1/mcp", {
          method: "POST",
          headers: { "Content-Type": "application/json", "MCP-Protocol-Version": "1999-01-01" },
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }),
        }),
        diskLoader
      )
    ).status,
    400
  );
  assert.equal(
    (
      await handleMcpHttpRequest(
        new Request("http://127.0.0.1/mcp", {
          method: "POST",
          headers: { "Content-Type": "application/json-patch+json" },
          body: "{}",
        }),
        diskLoader
      )
    ).status,
    415
  );

  const bigRes = await handleMcpHttpRequest(
    new Request("http://127.0.0.1/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "a".repeat(MCP_MAX_BODY_BYTES + 10),
    }),
    diskLoader
  );
  assert.equal(bigRes.status, 413);

  // Content-Length fast-path reject and streaming abort before buffering entire oversized body
  const bigClRes = await handleMcpHttpRequest(
    new Request("http://127.0.0.1/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Content-Length": "999999" },
      body: "{}",
    }),
    diskLoader
  );
  assert.equal(bigClRes.status, 413);

  let chunksEmitted = 0;
  const hugeStream = new ReadableStream<Uint8Array>({
    pull(controller) {
      chunksEmitted += 1;
      if (chunksEmitted > 20) {
        controller.close();
        return;
      }
      controller.enqueue(new Uint8Array(16_384).fill(97));
    },
  });
  const streamedBigRes = await handleMcpHttpRequest(
    new Request("http://127.0.0.1/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: hugeStream,
      duplex: "half",
    } as RequestInit),
    diskLoader
  );
  assert.equal(streamedBigRes.status, 413);
  assert.ok(chunksEmitted <= 6, `expected early stream cancel, got ${chunksEmitted} chunks`);

  // Official MCP Streamable HTTP clients send DELETE on session end and Accept: application/json, text/event-stream on POST
  const delRes = await handleMcpHttpRequest(
    new Request("http://127.0.0.1/mcp", { method: "DELETE" }),
    diskLoader
  );
  assert.equal(delRes.status, 405);
  const sdkPost = await handleMcpHttpRequest(
    new Request("http://127.0.0.1/mcp", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 88, method: "ping" }),
    }),
    diskLoader
  );
  assert.equal(sdkPost.status, 200);

  const badJson = await handleMcpHttpRequest(
    new Request("http://127.0.0.1/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{not json",
    }),
    diskLoader
  );
  assert.equal(badJson.status, 400);
  assert.equal(((await badJson.json()) as { error: { code: number } }).error.code, -32700);

  const notifRes = await handleMcpHttpRequest(
    new Request("http://127.0.0.1/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }),
    }),
    diskLoader
  );
  assert.equal(notifRes.status, 202);

  // Malformed request.url returns clean HTTP 400 JSON-RPC error instead of throwing.
  const badUrlRes = await handleMcpHttpRequest(
    { url: "http://[::1", method: "GET", headers: new Headers() } as unknown as Request,
    diskLoader
  );
  assert.equal(badUrlRes.status, 400);
  assert.equal(((await badUrlRes.json()) as { error: { code: number } }).error.code, -32600);

  const callRes = await handleMcpHttpRequest(
    new Request("http://127.0.0.1/mcp", {
      method: "POST",
      headers: { Origin: "http://127.0.0.1:8787", "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 42,
        method: "tools/call",
        params: { name: "t1d_get_trends", arguments: { from_year: 2025, to_year: 2025 } },
      }),
    }),
    diskLoader,
    { allowedOrigins: new Set(["http://127.0.0.1:8787"]) }
  );
  assert.equal(callRes.status, 200);
  assert.equal(callRes.headers.get("cache-control"), "no-store");
  assert.equal(((await callRes.json()) as { id: number }).id, 42);
});

test("live STDIO subprocess completes MCP handshake with zero non-JSON noise on stdout", async () => {
  const child = spawn(process.execPath, [path.join(ROOT, "scripts", "mcp-server.ts"), "--stdio"], {
    cwd: os.tmpdir(),
    stdio: ["pipe", "pipe", "pipe"],
  });
  let stdout = "";
  let stderr = "";
  child.stdout.on("data", (chunk: Buffer) => {
    stdout += chunk.toString("utf8");
  });
  child.stderr.on("data", (chunk: Buffer) => {
    stderr += chunk.toString("utf8");
  });

  const requests = [
    JSON.stringify(initializeMessage(LATEST_SESSION_VERSION)),
    JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }),
    "{broken",
    JSON.stringify({
      jsonrpc: "2.0",
      id: 2,
      method: "tools/call",
      params: { name: "t1d_get_district_care", arguments: { district: "Benesov" } },
    }),
  ];
  const closed = new Promise<number | null>((resolve) => child.on("close", resolve));
  // Closing the input ends the session, so wait for both answers first.
  const answered = new Promise<void>((resolve) => {
    child.stdout.on("data", () => {
      if (stdout.split("\n").length > 2) resolve();
    });
  });
  child.stdin.write(`${requests.join("\n")}\n`);
  await Promise.race([answered, closed]);
  child.stdin.end();
  const exitCode = await closed;
  assert.equal(exitCode, 0, `STDIO process failed: ${stderr}`);
  const lines = stdout.trim().split("\n");
  assert.equal(lines.length, 2, "a notification and a broken line must produce no stdout line");
  const parsed = lines.map(
    (line) =>
      JSON.parse(line) as {
        id: number | null;
        result?: Record<string, unknown>;
        error?: { code: number };
      }
  );
  assert.equal(parsed[0]!.id, 1);
  assert.equal(parsed[0]!.result?.["protocolVersion"], LATEST_SESSION_VERSION);
  assert.equal(parsed[1]!.id, 2);
  const district = (
    (parsed[1]!.result?.["structuredContent"] as Record<string, unknown>)["districts"] as Array<
      Record<string, unknown>
    >
  )[0]!;
  const table = JSON.parse(
    await readFile(path.join(ROOT, "data", "processed", "t1d-ndr-by-district.json"), "utf8")
  ) as { rows: Record<string, unknown>[] };
  const published = table.rows.find(
    (r) => r.district_code === "CZ0201" && r.cohort === "youth_0_19_insulin_only"
  )!;
  assert.equal(
    district["with_any_sensor"],
    published.with_any_sensor,
    "live STDIO must pass the published cell on, a hidden one as null"
  );
});

test("live Streamable HTTP loopback server answers discovery, tools, and rejects DNS rebinding", async () => {
  const port = 18793;
  const child = spawn(process.execPath, [path.join(ROOT, "scripts", "mcp-server.ts"), "--http"], {
    cwd: ROOT,
    env: { ...process.env, MCP_PORT: String(port) },
    stdio: ["ignore", "pipe", "pipe"],
  });
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("HTTP MCP startup timeout")), 5000);
      child.stderr.on("data", (d: Buffer) => {
        if (d.toString("utf8").includes("Listening")) {
          clearTimeout(timer);
          resolve();
        }
      });
      child.on("exit", (code) => {
        clearTimeout(timer);
        reject(new Error(`HTTP MCP exited early: ${code}`));
      });
    });

    const getRes = await fetch(`http://127.0.0.1:${port}/mcp`);
    assert.equal(getRes.status, 200);
    const info = (await getRes.json()) as { readOnly: boolean; tools: unknown[] };
    assert.equal(info.readOnly, true);
    assert.equal(info.tools.length, 9);

    const evilRes = await fetch(`http://127.0.0.1:${port}/mcp`, {
      method: "POST",
      headers: { Origin: "https://evil.example", "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }),
    });
    assert.equal(evilRes.status, 403);

    const callRes = await fetch(`http://127.0.0.1:${port}/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 7,
        method: "tools/call",
        params: { name: "t1d_list_datasets", arguments: {} },
      }),
    });
    assert.equal(callRes.status, 200);
    const body = (await callRes.json()) as {
      id: number;
      result: { content: Array<{ text: string }>; structuredContent: { total_matched: number } };
    };
    assert.equal(body.id, 7);
    assert.equal(body.result.structuredContent.total_matched, DATASET_SCHEMAS.length);
    assert.ok(Buffer.byteLength(body.result.content[0]!.text, "utf8") < 16_000);

    // Malformed absolute-form URL over raw TCP must return clean HTTP 400 JSON-RPC without crashing server
    const rawResp = await new Promise<string>((resolve, reject) => {
      const sock = net.createConnection({ host: "127.0.0.1", port }, () => {
        sock.write(
          `GET http://[invalid HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nConnection: close\r\n\r\n`
        );
      });
      let out = "";
      sock.on("data", (d) => {
        out += d.toString("utf8");
      });
      sock.on("end", () => resolve(out));
      sock.on("error", reject);
    });
    assert.match(rawResp, /^HTTP\/1\.1 400 /);
    assert.ok(rawResp.includes("-32600"));

    // Server remains healthy after malformed request
    const afterBad = await fetch(`http://127.0.0.1:${port}/mcp`);
    assert.equal(afterBad.status, 200);
  } finally {
    child.kill("SIGTERM");
  }
});
