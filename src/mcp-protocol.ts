// Streamable HTTP entry for the MCP server. The official SDK speaks the protocol; this file adds what
// it leaves to us: Host/Origin allowlists, one message per request, no open streams, GET discovery.
// Zero Node-only dependencies: runs identically in Cloudflare Workers and on localhost.
import {
  createMcpHandler,
  isLegacyRequest,
  type McpHttpHandler,
  readRequestBody,
  SUPPORTED_PROTOCOL_VERSIONS,
  WebStandardStreamableHTTPServerTransport,
} from "@modelcontextprotocol/server";
import { createT1dMcpServer, MCP_SERVER_INFO } from "./mcp-server-factory.ts";
import { MCP_RESOURCES, MCP_TOOLS } from "./mcp-tool-defs.ts";
import type { McpDataLoader } from "./mcp-tools.ts";
import { DATA_PORTAL_URL } from "./portal-constants.ts";

const MODERN_VERSION = "2026-07-28";
// A real call is under 2 KB; a larger body would only spend the CPU limit on parsing.
export const MCP_MAX_BODY_BYTES = 16_384;
const MAX_NAME_LENGTH = 200;
const PROTOCOL_VERSION_META_KEY = "io.modelcontextprotocol/protocolVersion";

export type McpHttpOptions = {
  /** Optional strict Origin allowlist (used on localhost to prevent DNS-rebinding attacks). */
  allowedOrigins?: ReadonlySet<string>;
  /** Optional strict Host header allowlist (blocks Host-based DNS rebinding without Origin). */
  allowedHosts?: ReadonlySet<string>;
};

const SAFE_HEADERS = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } as const;

function corsHeaders(origin: string): Record<string, string> {
  return {
    ...SAFE_HEADERS,
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers":
      "Content-Type, Accept, MCP-Protocol-Version, Mcp-Method, Mcp-Name, Mcp-Session-Id",
    "Access-Control-Max-Age": "86400",
  };
}

function rpcFailure(
  status: number,
  code: number,
  message: string,
  headers: Record<string, string>,
  id: string | number | null = null
): Response {
  return Response.json({ jsonrpc: "2.0", id, error: { code, message } }, { status, headers });
}

const handlers = new WeakMap<McpDataLoader, McpHttpHandler>();

function modernHandler(loader: McpDataLoader): McpHttpHandler {
  let handler = handlers.get(loader);
  if (!handler) {
    handler = createMcpHandler(() => createT1dMcpServer(loader), {
      legacy: "reject",
      responseMode: "json",
      // Nothing is ever sent before the result, so the SDK's note about dropped messages is noise.
      logger: {},
    });
    handlers.set(loader, handler);
  }
  return handler;
}

/** Clients up to 2025-11-25: stateless and as plain JSON, because no answer here is streamed. */
async function serveLegacy(
  request: Request,
  parsedBody: unknown,
  loader: McpDataLoader
): Promise<Response> {
  const server = createT1dMcpServer(loader);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  await server.connect(transport);
  try {
    return await transport.handleRequest(request, { parsedBody });
  } finally {
    await server.close();
  }
}

function discovery(headers: Record<string, string>): Response {
  const info = {
    ...MCP_SERVER_INFO,
    supportedProtocolVersions: [MODERN_VERSION, ...SUPPORTED_PROTOCOL_VERSIONS],
    transport: "streamable-http",
    readOnly: true,
    authRequired: false,
    license: "CC BY 4.0",
    portal: DATA_PORTAL_URL,
    llms_txt: `${DATA_PORTAL_URL}/llms.txt`,
    tools: MCP_TOOLS.map((tool) => ({ name: tool.name, title: tool.title })),
    resources: MCP_RESOURCES.map((resource) => ({ uri: resource.uri, title: resource.title })),
  };
  return new Response(JSON.stringify(info, null, 2), {
    headers: { ...headers, "Content-Type": "application/json; charset=utf-8" },
  });
}

async function handlePost(
  request: Request,
  loader: McpDataLoader,
  headers: Record<string, string>
): Promise<Response> {
  const mediaType = (request.headers.get("content-type") ?? "").split(";")[0]?.trim().toLowerCase();
  if (mediaType !== "application/json") {
    const message = "Unsupported Media Type: Content-Type must be application/json.";
    return rpcFailure(415, -32_600, message, headers);
  }
  const body = await readRequestBody(request, MCP_MAX_BODY_BYTES);
  if (body.tooLarge) {
    const message = `Payload too large (max ${MCP_MAX_BODY_BYTES} bytes).`;
    return rpcFailure(413, -32_600, message, headers);
  }
  let message: unknown;
  try {
    message = JSON.parse(body.text);
  } catch {
    return rpcFailure(400, -32_700, "Parse error: invalid JSON payload.", headers);
  }
  // A batch would multiply the work behind one rate-limited request, and newer revisions dropped it.
  if (Array.isArray(message)) {
    const reason = "Invalid Request: batches are not supported, send one message per request.";
    return rpcFailure(400, -32_600, reason, headers);
  }
  const { id, method, params } = (message ?? {}) as Record<string, unknown>;
  // The SDK repeats these values in its errors, so an oversized one is refused before it gets there.
  const { name, uri, _meta } = (params ?? {}) as Record<string, unknown>;
  const version = (_meta as Record<string, unknown> | undefined)?.[PROTOCOL_VERSION_META_KEY];
  if (
    [method, name, uri, version].some((v) => typeof v === "string" && v.length > MAX_NAME_LENGTH)
  ) {
    return rpcFailure(
      400,
      -32_600,
      "Invalid Request: a name in this message is too long.",
      headers
    );
  }
  // The SDK always answers this one with a stream that stays open, and there is nothing to announce.
  if (method === "subscriptions/listen") {
    const replyId = typeof id === "string" || typeof id === "number" ? id : null;
    return rpcFailure(404, -32_601, "Method not found: tables send no events.", headers, replyId);
  }

  // Simple scripts often omit Accept, which the SDK insists on. The answer is JSON either way.
  const forwardHeaders = new Headers(request.headers);
  forwardHeaders.set("Accept", "application/json, text/event-stream");
  forwardHeaders.delete("Content-Length");
  const forward = new Request(request.url, { method: "POST", headers: forwardHeaders });
  const response = (await isLegacyRequest(forward, message))
    ? await serveLegacy(forward, message, loader)
    : await modernHandler(loader).fetch(forward, { parsedBody: message });
  const merged = new Headers(response.headers);
  for (const [name, value] of Object.entries(headers)) merged.set(name, value);
  return new Response(response.body, { status: response.status, headers: merged });
}

/** Handles one Streamable HTTP request: GET discovery, OPTIONS for browsers, POST for MCP itself. */
export async function handleMcpHttpRequest(
  request: Request,
  loader: McpDataLoader,
  options: McpHttpOptions = {}
): Promise<Response> {
  let pathname: string;
  try {
    pathname = new URL(request.url).pathname;
  } catch {
    return rpcFailure(400, -32_600, "Invalid Request: malformed request URL.", SAFE_HEADERS);
  }
  const refuse = (status: number, error: string, headers: Record<string, string>): Response =>
    Response.json({ error }, { status, headers });

  if (pathname !== "/" && pathname !== "/mcp" && pathname !== "/mcp/") {
    return refuse(404, "Not Found. Connect MCP client to /mcp.", SAFE_HEADERS);
  }
  const host = (request.headers.get("host") ?? "").toLowerCase();
  if (options.allowedHosts && !options.allowedHosts.has(host)) {
    return refuse(403, "Forbidden host", SAFE_HEADERS);
  }
  const origin = request.headers.get("origin");
  if (options.allowedOrigins && origin && !options.allowedOrigins.has(origin)) {
    return refuse(403, "Forbidden origin", SAFE_HEADERS);
  }
  const headers = corsHeaders(options.allowedOrigins ? (origin ?? "null") : "*");

  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method === "POST") return handlePost(request, loader, headers);
  if (request.method === "GET") {
    const accept = (request.headers.get("accept") ?? "").toLowerCase();
    if (!accept.includes("text/event-stream")) return discovery(headers);
    const allow = { ...headers, Allow: "POST, OPTIONS" };
    return refuse(405, "Server-initiated SSE stream not offered; use POST /mcp.", allow);
  }
  const allow = { ...headers, Allow: "GET, POST, OPTIONS" };
  return refuse(405, "Method Not Allowed. Use POST for JSON-RPC or GET for discovery.", allow);
}
