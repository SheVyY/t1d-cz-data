// Pure Web-Standard MCP 2025-06-18 JSON-RPC 2.0 and Streamable HTTP protocol layer.
// Zero Node-only dependencies: runs identically in Cloudflare Workers, local HTTP, and STDIO.
import { MCP_RESOURCES, MCP_SERVER_INSTRUCTIONS, MCP_TOOLS } from "./mcp-tool-defs.ts";
import {
  executeMcpTool,
  McpUnknownResourceError,
  readMcpResource,
  type McpDataLoader,
} from "./mcp-tools.ts";
import { DATA_PORTAL_URL, DATA_VERSION } from "./portal-constants.ts";

export const MCP_PROTOCOL_VERSION = "2025-06-18";
export const MCP_SUPPORTED_VERSIONS: ReadonlySet<string> = new Set([
  "2025-06-18",
  "2025-03-26",
  "2024-11-05",
]);
export const MCP_MAX_BODY_BYTES = 65_536;

export const MCP_SERVER_INFO = {
  name: "t1d-cz-data",
  title: "t1d-cz-data: Czech Type 1 Diabetes Open Data",
  version: DATA_VERSION,
} as const;

const KNOWN_TOOL_NAMES: ReadonlySet<string> = new Set(MCP_TOOLS.map((t) => t.name));

export type JsonRpcResponse = {
  jsonrpc: "2.0";
  id: string | number | null;
  result?: unknown;
  error?: { code: number; message: string };
};

export type McpHttpOptions = {
  /** Optional strict Origin allowlist (used on localhost to prevent DNS-rebinding attacks). */
  allowedOrigins?: ReadonlySet<string>;
  /** Optional strict Host header allowlist (blocks Host-based DNS rebinding without Origin). */
  allowedHosts?: ReadonlySet<string>;
};

function rpcError(id: string | number | null, code: number, message: string): JsonRpcResponse {
  return { jsonrpc: "2.0", id, error: { code, message } };
}

function rpcResult(id: string | number | null, result: unknown): JsonRpcResponse {
  return { jsonrpc: "2.0", id, result };
}

/**
 * Handles a single decoded JSON-RPC 2.0 MCP message.
 * Returns null for JSON-RPC notifications (any valid message without an `id`, JSON-RPC 2.0 §4.1).
 */
export async function handleMcpJsonRpc(
  payload: unknown,
  loader: McpDataLoader
): Promise<JsonRpcResponse | null> {
  if (payload === null || typeof payload !== "object" || Array.isArray(payload)) {
    return rpcError(null, -32600, "Invalid Request: expected a JSON-RPC 2.0 object.");
  }
  const msg = payload as Record<string, unknown>;
  const hasId = Object.prototype.hasOwnProperty.call(msg, "id");
  const rawId = msg["id"];
  if (hasId && rawId !== null && typeof rawId !== "string" && typeof rawId !== "number") {
    return rpcError(null, -32600, "Invalid Request: id must be a string, number, or null.");
  }
  const id = typeof rawId === "string" || typeof rawId === "number" ? rawId : null;
  const method = msg["method"];

  if (msg["jsonrpc"] !== "2.0" || typeof method !== "string") {
    return rpcError(
      id,
      -32600,
      "Invalid Request: jsonrpc must be '2.0' and method must be a string."
    );
  }

  // Per JSON-RPC 2.0 §4.1, any request object omitting `id` is a notification and expects no reply.
  if (!hasId) {
    return null;
  }

  switch (method) {
    case "initialize": {
      const params =
        msg["params"] !== null && typeof msg["params"] === "object" && !Array.isArray(msg["params"])
          ? (msg["params"] as Record<string, unknown>)
          : {};
      const requested =
        typeof params["protocolVersion"] === "string" ? params["protocolVersion"] : "";
      const negotiated = MCP_SUPPORTED_VERSIONS.has(requested) ? requested : MCP_PROTOCOL_VERSION;
      return rpcResult(id, {
        protocolVersion: negotiated,
        capabilities: {
          tools: { listChanged: false },
          resources: { subscribe: false, listChanged: false },
        },
        serverInfo: MCP_SERVER_INFO,
        instructions: MCP_SERVER_INSTRUCTIONS,
      });
    }

    case "ping":
      return rpcResult(id, {});

    case "tools/list":
      return rpcResult(id, { tools: MCP_TOOLS });

    case "tools/call": {
      const params = msg["params"];
      if (params === null || typeof params !== "object" || Array.isArray(params)) {
        return rpcError(id, -32602, "Invalid params: expected { name, arguments? }.");
      }
      const p = params as Record<string, unknown>;
      if (typeof p["name"] !== "string" || p["name"].trim() === "") {
        return rpcError(id, -32602, "Invalid params: tool 'name' must be a non-empty string.");
      }
      // Per MCP 2025-06-18 spec, unknown tool names return JSON-RPC -32602 Invalid params.
      if (!KNOWN_TOOL_NAMES.has(p["name"])) {
        return rpcError(
          id,
          -32602,
          `Unknown tool "${p["name"].slice(0, 48)}". Call tools/list to inspect available tools.`
        );
      }
      if (
        p["arguments"] !== undefined &&
        (p["arguments"] === null ||
          typeof p["arguments"] !== "object" ||
          Array.isArray(p["arguments"]))
      ) {
        return rpcError(id, -32602, "Invalid params: 'arguments' must be a JSON object.");
      }
      const toolResult = await executeMcpTool(p["name"], p["arguments"] ?? {}, loader);
      return rpcResult(id, toolResult);
    }

    case "resources/list":
      return rpcResult(id, { resources: MCP_RESOURCES });

    case "resources/read": {
      const params = msg["params"];
      if (params === null || typeof params !== "object" || Array.isArray(params)) {
        return rpcError(id, -32602, "Invalid params: expected { uri }.");
      }
      const uri = (params as Record<string, unknown>)["uri"];
      if (typeof uri !== "string" || uri.trim() === "") {
        return rpcError(id, -32602, "Invalid params: resource 'uri' must be a non-empty string.");
      }
      try {
        const res = await readMcpResource(uri, loader);
        return rpcResult(id, res);
      } catch (err) {
        if (err instanceof McpUnknownResourceError) {
          return rpcError(id, -32602, err.message);
        }
        return rpcError(id, -32603, "Internal error: failed to load requested MCP resource.");
      }
    }

    default:
      return rpcError(id, -32601, `Method not found: "${method.slice(0, 64)}".`);
  }
}

function baseHeaders(corsOrigin: string): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": corsOrigin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Accept, MCP-Protocol-Version, Mcp-Session-Id",
    "Access-Control-Expose-Headers": "MCP-Protocol-Version",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "MCP-Protocol-Version": MCP_PROTOCOL_VERSION,
  };
}

/** Streams a Web Request body with a strict byte ceiling so oversized POSTs abort before buffering into RAM. */
async function readLimitedText(request: Request, maxBytes: number): Promise<string | null> {
  const clHeader = request.headers.get("content-length");
  if (clHeader !== null) {
    const contentLength = Number(clHeader);
    if (Number.isFinite(contentLength) && contentLength > maxBytes) {
      return null;
    }
  }
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(merged);
}

/**
 * Handles a Streamable HTTP MCP request (GET discovery, OPTIONS CORS, POST JSON-RPC 2.0).
 * Enforces optional Origin & Host allowlists (DNS-rebinding guards on localhost), strict
 * application/json media type, MCP-Protocol-Version validation, and 64 KB body cap.
 */
export async function handleMcpHttpRequest(
  request: Request,
  loader: McpDataLoader,
  options: McpHttpOptions = {}
): Promise<Response> {
  const earlyErrorHeaders = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  };
  let pathname: string;
  try {
    pathname = new URL(request.url).pathname;
  } catch {
    return new Response(
      JSON.stringify(rpcError(null, -32600, "Invalid Request: malformed request URL.")),
      { status: 400, headers: earlyErrorHeaders }
    );
  }
  if (pathname !== "/" && pathname !== "/mcp" && pathname !== "/mcp/") {
    return new Response(JSON.stringify({ error: "Not Found. Connect MCP client to /mcp." }), {
      status: 404,
      headers: earlyErrorHeaders,
    });
  }

  const host = (request.headers.get("host") ?? "").toLowerCase();
  if (options.allowedHosts && !options.allowedHosts.has(host)) {
    return new Response(JSON.stringify({ error: "Forbidden host" }), {
      status: 403,
      headers: earlyErrorHeaders,
    });
  }

  const origin = request.headers.get("origin");
  if (options.allowedOrigins && origin && !options.allowedOrigins.has(origin)) {
    return new Response(JSON.stringify({ error: "Forbidden origin" }), {
      status: 403,
      headers: earlyErrorHeaders,
    });
  }
  const corsOrigin = options.allowedOrigins ? (origin ?? "null") : "*";
  const headers = baseHeaders(corsOrigin);

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers });
  }

  const protoHeader = request.headers.get("mcp-protocol-version");
  if (protoHeader && !MCP_SUPPORTED_VERSIONS.has(protoHeader.trim())) {
    return new Response(
      JSON.stringify({
        error: `Unsupported MCP-Protocol-Version "${protoHeader.slice(0, 32)}". Supported: ${[...MCP_SUPPORTED_VERSIONS].join(", ")}.`,
      }),
      { status: 400, headers: { ...headers, "Content-Type": "application/json; charset=utf-8" } }
    );
  }

  if (request.method === "GET") {
    const accept = (request.headers.get("accept") ?? "").toLowerCase();
    if (
      accept.includes("text/event-stream") &&
      !accept.includes("application/json") &&
      !accept.includes("*/*")
    ) {
      return new Response(
        JSON.stringify({ error: "Server-initiated SSE stream not offered; use POST /mcp." }),
        {
          status: 405,
          headers: {
            ...headers,
            "Content-Type": "application/json; charset=utf-8",
            Allow: "POST, OPTIONS",
          },
        }
      );
    }
    const info = {
      ...MCP_SERVER_INFO,
      protocolVersion: MCP_PROTOCOL_VERSION,
      supportedProtocolVersions: [...MCP_SUPPORTED_VERSIONS],
      transport: "streamable-http",
      readOnly: true,
      authRequired: false,
      license: "CC BY 4.0",
      portal: DATA_PORTAL_URL,
      llms_txt: `${DATA_PORTAL_URL}/llms.txt`,
      tools: MCP_TOOLS.map((t) => ({ name: t.name, title: t.title })),
      resources: MCP_RESOURCES.map((r) => ({ uri: r.uri, title: r.title })),
    };
    return new Response(JSON.stringify(info, null, 2), {
      status: 200,
      headers: { ...headers, "Content-Type": "application/json; charset=utf-8" },
    });
  }

  if (request.method !== "POST") {
    return new Response(
      JSON.stringify({ error: "Method Not Allowed. Use POST for JSON-RPC or GET for discovery." }),
      {
        status: 405,
        headers: {
          ...headers,
          "Content-Type": "application/json; charset=utf-8",
          Allow: "GET, POST, OPTIONS",
        },
      }
    );
  }

  const rawContentType = request.headers.get("content-type") ?? "";
  const mediaType = (rawContentType.split(";")[0] ?? "").trim().toLowerCase();
  if (mediaType !== "application/json") {
    return new Response(
      JSON.stringify(
        rpcError(null, -32600, "Unsupported Media Type: Content-Type must be application/json.")
      ),
      { status: 415, headers: { ...headers, "Content-Type": "application/json; charset=utf-8" } }
    );
  }

  const rawText = await readLimitedText(request, MCP_MAX_BODY_BYTES);
  if (rawText === null) {
    return new Response(
      JSON.stringify(
        rpcError(null, -32600, `Payload too large (max ${MCP_MAX_BODY_BYTES} bytes).`)
      ),
      { status: 413, headers: { ...headers, "Content-Type": "application/json; charset=utf-8" } }
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return new Response(
      JSON.stringify(rpcError(null, -32700, "Parse error: invalid JSON payload.")),
      {
        status: 400,
        headers: { ...headers, "Content-Type": "application/json; charset=utf-8" },
      }
    );
  }

  const reply = await handleMcpJsonRpc(parsed, loader);
  if (reply === null) {
    return new Response(null, { status: 202, headers });
  }
  return new Response(JSON.stringify(reply), {
    status: 200,
    headers: { ...headers, "Content-Type": "application/json; charset=utf-8" },
  });
}
