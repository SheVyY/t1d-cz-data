import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import type { McpDataLoader } from "../../src/mcp-tools.ts";
import { postRpc, type RpcReply } from "./mcp-test-client.ts";

const loader: McpDataLoader = async (filename) =>
  JSON.parse(await readFile(path.join(process.cwd(), "data", "processed", filename), "utf8"));

const VERSION = "2026-07-28";
const META = {
  "io.modelcontextprotocol/protocolVersion": VERSION,
  "io.modelcontextprotocol/clientCapabilities": {},
};

function message(method: string, params: Record<string, unknown> = {}, meta: unknown = META) {
  return { jsonrpc: "2.0", id: 1, method, params: { ...params, _meta: meta } };
}

async function post(body: unknown, headers: Record<string, string>) {
  const { response, reply } = await postRpc(body, loader, headers);
  return { response, reply: reply as RpcReply };
}

const headersFor = (method: string, name?: string): Record<string, string> => ({
  "MCP-Protocol-Version": VERSION,
  "Mcp-Method": method,
  ...(name === undefined ? {} : { "Mcp-Name": name }),
});

test("server/discover describes the server without a handshake", async () => {
  const { response, reply } = await post(message("server/discover"), headersFor("server/discover"));
  assert.equal(response.status, 200);
  assert.equal(reply.result?.["resultType"], "complete");
  // Versions with a handshake are agreed in "initialize", so only the newer one is listed here.
  assert.deepEqual(reply.result?.["supportedVersions"], [VERSION]);
  assert.equal(reply.result?.["cacheScope"], "public");
  assert.ok(Number(reply.result?.["ttlMs"]) > 0);
  const meta = reply.result?.["_meta"] as Record<string, { name: string }>;
  assert.equal(meta["io.modelcontextprotocol/serverInfo"]?.name, "t1d-cz-data");
});

test("lists and resources carry cache hints, tool results do not", async () => {
  const tools = await post(message("tools/list"), headersFor("tools/list"));
  assert.equal((tools.reply.result?.["tools"] as unknown[]).length, 9);
  assert.equal(tools.reply.result?.["cacheScope"], "public");

  const uri = "t1d://data-gaps";
  const gaps = await post(message("resources/read", { uri }), headersFor("resources/read", uri));
  assert.equal(gaps.response.status, 200);
  assert.equal(gaps.reply.result?.["cacheScope"], "public");

  const name = "t1d_get_trends";
  const call = await post(
    message("tools/call", { name, arguments: {} }),
    headersFor("tools/call", name)
  );
  assert.equal(call.reply.result?.["resultType"], "complete");
  assert.ok(call.reply.result?.["structuredContent"]);
  assert.equal(call.reply.result?.["ttlMs"], undefined);
});

test("headers that differ from the body are refused", async () => {
  const name = "t1d_get_trends";
  const body = message("tools/call", { name, arguments: {} });
  const encoded = `=?base64?${btoa(name)}?=`;
  assert.equal((await post(body, headersFor("tools/call", encoded))).response.status, 200);

  const wrong = [
    headersFor("tools/list", name),
    headersFor("tools/call"),
    headersFor("tools/call", "t1d_find_clinics"),
    headersFor("tools/call", "=?base64?%%%?="),
    { ...headersFor("tools/call", name), "MCP-Protocol-Version": "2025-11-25" },
    { "Mcp-Method": "tools/call", "Mcp-Name": name },
  ];
  for (const headers of wrong) {
    const { response, reply } = await post(body, headers);
    assert.equal(response.status, 400, JSON.stringify(headers));
    assert.equal(reply.error?.code, -32_020);
  }
});

test("unsupported versions, missing metadata and unknown methods use the prescribed errors", async () => {
  const future = "2099-01-01";
  const unsupported = await post(
    message("tools/list", {}, { ...META, "io.modelcontextprotocol/protocolVersion": future }),
    { ...headersFor("tools/list"), "MCP-Protocol-Version": future }
  );
  assert.equal(unsupported.response.status, 400);
  assert.equal(unsupported.reply.error?.code, -32_022);
  assert.equal(unsupported.reply.error?.data?.["requested"], future);
  assert.ok((unsupported.reply.error?.data?.["supported"] as string[]).includes(VERSION));

  for (const meta of [{}, { "io.modelcontextprotocol/protocolVersion": VERSION }]) {
    const { response, reply } = await post(
      message("tools/list", {}, meta),
      headersFor("tools/list")
    );
    assert.equal(response.status, 400);
    assert.equal(reply.error?.code, -32_602);
  }

  for (const method of ["ping", "initialize", "prompts/list"]) {
    const { response, reply } = await post(message(method), headersFor(method));
    assert.equal(response.status, 404, method);
    assert.equal(reply.error?.code, -32_601);
  }

  const notification = {
    jsonrpc: "2.0",
    method: "notifications/cancelled",
    params: { _meta: META },
  };
  assert.equal(
    (await post(notification, headersFor("notifications/cancelled"))).response.status,
    202
  );
});

test("older clients get an answer without the new fields", async () => {
  const older = { jsonrpc: "2.0", id: 3, method: "tools/list" };
  const { response, reply } = await post(older, { "MCP-Protocol-Version": "2025-06-18" });
  assert.equal(response.status, 200);
  assert.deepEqual(Object.keys(reply.result ?? {}), ["tools"]);
});
