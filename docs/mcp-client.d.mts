export const MCP_ENDPOINT: string;

export interface McpMessage {
  jsonrpc: "2.0";
  id: number;
  method: string;
  params: Record<string, unknown>;
}

export type McpReply =
  | { problem: "offline" | "busy" | "server"; detail?: string }
  | { problem?: undefined; result: Record<string, unknown>; ms: number; bytes: number };

export function buildMessage(
  method: string,
  params: Record<string, unknown>,
  id?: number
): McpMessage;
export function sendMessage(
  message: McpMessage,
  options?: { fetchImpl?: typeof fetch; now?: () => number }
): Promise<McpReply>;
export function curlCommand(message: McpMessage): string;
