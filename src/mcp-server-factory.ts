// Builds the MCP server on the official SDK: both transports and every protocol version share it.
// The low-level `Server` is used on purpose. `McpServer` would compile the tool schemas on each cold
// start and replace our argument errors, which tell the model how to fix the call.
import { ProtocolError, ProtocolErrorCode, Server } from "@modelcontextprotocol/server";
import { clip } from "./mcp-helpers.ts";
import { MCP_SERVER_INSTRUCTIONS } from "./mcp-instructions.ts";
import { MCP_RESOURCES, MCP_TOOLS } from "./mcp-tool-defs.ts";
import {
  executeMcpTool,
  McpUnknownResourceError,
  readMcpResource,
  type McpDataLoader,
} from "./mcp-tools.ts";
import { DATA_VERSION } from "./portal-constants.ts";

export const MCP_SERVER_INFO = {
  name: "t1d-cz-data",
  title: "t1d-cz-data: Czech Type 1 Diabetes Open Data (beta)",
  version: DATA_VERSION,
} as const;

const KNOWN_TOOL_NAMES: ReadonlySet<string> = new Set(MCP_TOOLS.map((tool) => tool.name));
// Tables change about once a month, so an hour of client caching never hides a release for long.
const CACHE_HINT = { ttlMs: 3_600_000, cacheScope: "public" } as const;

/** A new instance per request (HTTP) or per connection (STDIO), as the SDK requires. */
export function createT1dMcpServer(loader: McpDataLoader): Server {
  const server = new Server(MCP_SERVER_INFO, {
    instructions: MCP_SERVER_INSTRUCTIONS,
    capabilities: { tools: {}, resources: {} },
    cacheHints: {
      "server/discover": CACHE_HINT,
      "tools/list": CACHE_HINT,
      "resources/list": CACHE_HINT,
      "resources/read": CACHE_HINT,
    },
  });

  server.setRequestHandler("tools/list", () => ({ tools: [...MCP_TOOLS] }));

  server.setRequestHandler("tools/call", ({ params }) => {
    if (!KNOWN_TOOL_NAMES.has(params.name)) {
      throw new ProtocolError(
        ProtocolErrorCode.InvalidParams,
        `Unknown tool "${clip(params.name, 48)}". Call tools/list to inspect available tools.`
      );
    }
    return executeMcpTool(params.name, params.arguments ?? {}, loader);
  });

  server.setRequestHandler("resources/list", () => ({ resources: [...MCP_RESOURCES] }));

  // Some clients ask for templates whenever a server has resources, and an error looks like a fault.
  server.setRequestHandler("resources/templates/list", () => ({ resourceTemplates: [] }));

  server.setRequestHandler("resources/read", async ({ params }) => {
    try {
      return await readMcpResource(params.uri, loader);
    } catch (err) {
      if (err instanceof McpUnknownResourceError) {
        throw new ProtocolError(ProtocolErrorCode.InvalidParams, err.message);
      }
      // The cause may name internal hosts or files, so only a general message leaves the server.
      throw new ProtocolError(
        ProtocolErrorCode.InternalError,
        "Internal error: failed to load requested MCP resource."
      );
    }
  });
  return server;
}
