// Sends one message through the real HTTP entry, so tests see what a client sees.
import { handleMcpHttpRequest } from "../../src/mcp-protocol.ts";
import type { McpDataLoader } from "../../src/mcp-tools.ts";

export type RpcReply = {
  id: unknown;
  result?: Record<string, unknown>;
  error?: { code: number; message: string; data?: Record<string, unknown> };
};

export async function postRpc(
  payload: unknown,
  loader: McpDataLoader,
  headers: Record<string, string> = {}
): Promise<{ response: Response; reply: RpcReply | null }> {
  const response = await handleMcpHttpRequest(
    new Request("https://example.test/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(payload),
    }),
    loader
  );
  const text = await response.text();
  return { response, reply: text ? (JSON.parse(text) as RpcReply) : null };
}

export async function rpc(payload: unknown, loader: McpDataLoader): Promise<RpcReply | null> {
  return (await postRpc(payload, loader)).reply;
}

export function initializeMessage(protocolVersion: string, id = 1): Record<string, unknown> {
  const clientInfo = { name: "test", version: "1.0.0" };
  return {
    jsonrpc: "2.0",
    id,
    method: "initialize",
    params: { protocolVersion, capabilities: {}, clientInfo },
  };
}
