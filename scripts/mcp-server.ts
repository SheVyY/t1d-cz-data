// Local read-only MCP server runner for t1d-cz-data (STDIO or localhost Streamable HTTP).
// Usage:
//   pnpm mcp:stdio   (connect from Claude Code, Claude Desktop, Zed, Cursor, Gemini CLI, mcp-inspector)
//   pnpm mcp:http    (local Streamable HTTP on http://127.0.0.1:8787/mcp with Host+Origin DNS-rebinding guard)
import { readFile, stat } from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";
import { handleMcpHttpRequest, handleMcpJsonRpc, MCP_MAX_BODY_BYTES } from "../src/mcp-protocol.ts";
import { MCP_ALLOWED_FILES } from "../src/mcp-tool-defs.ts";
import type { McpDataLoader } from "../src/mcp-tools.ts";

// Resolve relative to script location so Zed, Claude Desktop, and Gemini CLI can launch
// this server from any working directory without setting cwd.
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PROCESSED_DIR = path.join(REPO_ROOT, "data", "processed");

function createDiskLoader(): McpDataLoader {
  const cache = new Map<string, { mtimeMs: number; data: unknown }>();
  return async (filename: string) => {
    if (!MCP_ALLOWED_FILES.has(filename)) {
      throw new Error(`Disallowed data file: ${filename}`);
    }
    const filePath = path.join(PROCESSED_DIR, filename);
    const { mtimeMs } = await stat(filePath);
    const hit = cache.get(filename);
    if (hit && hit.mtimeMs === mtimeMs) return hit.data;
    const parsed = JSON.parse(await readFile(filePath, "utf8")) as unknown;
    cache.set(filename, { mtimeMs, data: parsed });
    return parsed;
  };
}

async function runStdio(loader: McpDataLoader): Promise<void> {
  // Never write diagnostics to stdout in STDIO mode: stdout is reserved exclusively for JSON-RPC.
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  for await (const line of rl) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (Buffer.byteLength(trimmed, "utf8") > MCP_MAX_BODY_BYTES) {
      process.stdout.write(
        `${JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32600, message: `Payload too large (max ${MCP_MAX_BODY_BYTES} bytes).` } })}\n`
      );
      continue;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      process.stdout.write(
        `${JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } })}\n`
      );
      continue;
    }
    const reply = await handleMcpJsonRpc(parsed, loader);
    if (reply !== null) {
      process.stdout.write(`${JSON.stringify(reply)}\n`);
    }
  }
}

function runHttp(loader: McpDataLoader): void {
  const port = Number(process.env["MCP_PORT"] ?? 8787);
  const allowedHosts = new Set([`127.0.0.1:${port}`, `localhost:${port}`]);
  const allowedOrigins = new Set([
    `http://127.0.0.1:${port}`,
    `http://localhost:${port}`,
    "http://127.0.0.1:6274",
    "http://localhost:6274",
  ]);
  const sendJsonRpcError = (
    res: http.ServerResponse,
    status: number,
    code: number,
    message: string
  ): void => {
    if (res.headersSent || res.writableEnded) return;
    res.writeHead(status, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
    res.end(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code, message } }));
  };

  const server = http.createServer(async (req, res) => {
    try {
      const rawReqUrl = req.url ?? "/mcp";
      let parsedUrl: URL;
      try {
        // Reject malformed or absolute-form non-relative URLs cleanly before constructing Web Request.
        if (!rawReqUrl.startsWith("/")) {
          throw new TypeError("Relative path required");
        }
        parsedUrl = new URL(rawReqUrl, `http://127.0.0.1:${port}`);
      } catch {
        sendJsonRpcError(res, 400, -32600, "Invalid Request: malformed request URL.");
        return;
      }

      const chunks: Buffer[] = [];
      let totalBytes = 0;
      let tooLarge = false;
      for await (const chunk of req) {
        const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        totalBytes += buf.byteLength;
        if (totalBytes > MCP_MAX_BODY_BYTES) {
          tooLarge = true;
          break;
        }
        chunks.push(buf);
      }
      if (tooLarge) {
        sendJsonRpcError(res, 413, -32600, `Payload too large (max ${MCP_MAX_BODY_BYTES} bytes).`);
        return;
      }
      const body = chunks.length > 0 ? Buffer.concat(chunks) : undefined;
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) {
        if (typeof v === "string") headers.set(k, v);
        else if (Array.isArray(v)) headers.set(k, v.join(", "));
      }
      let webReq: Request;
      try {
        webReq = new Request(parsedUrl.href, {
          method: req.method ?? "GET",
          headers,
          body:
            req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS"
              ? undefined
              : body,
        });
      } catch {
        sendJsonRpcError(res, 400, -32600, "Invalid Request: unsupported method, URL, or headers.");
        return;
      }
      const webRes = await handleMcpHttpRequest(webReq, loader, { allowedOrigins, allowedHosts });
      res.writeHead(webRes.status, Object.fromEntries(webRes.headers.entries()));
      res.end(Buffer.from(await webRes.arrayBuffer()));
    } catch (err) {
      process.stderr.write(
        `[t1d-cz-data MCP] HTTP error: ${err instanceof Error ? err.message : String(err)}\n`
      );
      sendJsonRpcError(res, 500, -32603, "Internal error handling MCP HTTP request.");
    }
  });
  server.listen(port, "127.0.0.1", () => {
    process.stderr.write(`[t1d-cz-data MCP] Listening on http://127.0.0.1:${port}/mcp\n`);
  });
}

const loader = createDiskLoader();
if (process.argv.includes("--http")) {
  runHttp(loader);
} else {
  await runStdio(loader);
}
