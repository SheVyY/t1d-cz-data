// The smallest MCP client a web page needs: one POST per question. The server keeps no session,
// so the page sends exactly the request it shows and a reader can repeat it with curl.
export const MCP_ENDPOINT = "https://mcp.data.sjednickou.cz/mcp";
const TIMEOUT_MS = 20_000;

export function buildMessage(method, params, id = 1) {
  return { jsonrpc: "2.0", id, method, params };
}

/**
 * Sends one message. Never throws: `problem` is "offline", "busy" (too many questions in a
 * minute) or "server", so the page can say what the reader should do next.
 */
export async function sendMessage(
  message,
  { fetchImpl = fetch, now = () => performance.now() } = {}
) {
  const started = now();
  let response;
  let text;
  try {
    response = await fetchImpl(MCP_ENDPOINT, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: JSON.stringify(message),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    text = await response.text();
  } catch {
    return { problem: "offline" };
  }
  const ms = Math.max(1, Math.round(now() - started));
  if (response.status === 429) return { problem: "busy" };
  if (!response.ok) return { problem: "server" };
  try {
    const reply = JSON.parse(text);
    if (reply.error) return { problem: "server", detail: String(reply.error.message ?? "") };
    return { result: reply.result, ms, bytes: new TextEncoder().encode(text).length };
  } catch {
    return { problem: "server" };
  }
}

/** The same request for a terminal. Single quotes inside the JSON are escaped for the shell. */
export function curlCommand(message) {
  const body = JSON.stringify(message).replaceAll("'", "'\\''");
  return [
    `curl -s ${MCP_ENDPOINT} \\`,
    `  -H 'content-type: application/json' \\`,
    `  -H 'accept: application/json, text/event-stream' \\`,
    `  -d '${body}'`,
  ].join("\n");
}
