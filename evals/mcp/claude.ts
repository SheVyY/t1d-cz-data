// Starts Claude Code without files, shell, user settings or other servers, so what is measured is
// the assistant with this MCP server and nothing else.
import { spawn } from "node:child_process";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const TIMEOUT_MS = 300_000;

export async function runClaude(
  prompt: string,
  options: { model: string; system: string; mcpUrl?: string; schema?: object }
): Promise<Array<Record<string, unknown>>> {
  const servers = options.mcpUrl ? { "t1d-cz-data": { type: "http", url: options.mcpUrl } } : {};
  const args = [
    "-p",
    "--model",
    options.model,
    "--mcp-config",
    JSON.stringify({ mcpServers: servers }),
    "--strict-mcp-config",
    "--tools",
    "",
    "--setting-sources",
    "",
    "--allowedTools",
    "mcp__t1d-cz-data",
    "--system-prompt",
    options.system,
    "--no-session-persistence",
    "--output-format",
    "stream-json",
    "--verbose",
    ...(options.schema ? ["--json-schema", JSON.stringify(options.schema)] : []),
  ];
  // Runs on the subscription login only: with a key in the environment each attempt would be billed.
  const { ANTHROPIC_API_KEY: _key, ANTHROPIC_AUTH_TOKEN: _token, ...env } = process.env;
  const cwd = await mkdtemp(path.join(tmpdir(), "mcp-eval-"));
  return await new Promise((resolve, reject) => {
    const child = spawn("claude", args, {
      cwd,
      env,
      stdio: ["pipe", "pipe", "pipe"],
      timeout: TIMEOUT_MS,
    });
    // Without this a Czech letter cut between two chunks would turn into question marks.
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    let out = "";
    let err = "";
    child.stdout.on("data", (chunk: string) => (out += chunk));
    child.stderr.on("data", (chunk: string) => (err += chunk));
    child.on("error", reject);
    child.on("close", (code) => {
      const events = out
        .split("\n")
        .filter((line) => line.startsWith("{"))
        .flatMap((line) => {
          // A session stopped by the time limit can leave half a line; only this attempt may fail.
          try {
            return [JSON.parse(line) as Record<string, unknown>];
          } catch {
            return [];
          }
        });
      if (events.some((event) => event["type"] === "result")) resolve(events);
      else reject(new Error(`claude ended with ${code}: ${err.slice(0, 300) || out.slice(-300)}`));
    });
    // The question goes through stdin, so nothing in it can be read as a command line option.
    child.stdin.end(prompt);
  });
}

/** Runs jobs a few at a time, so the measurement does not hit a rate limit. */
export async function inParallel<T>(
  jobs: readonly T[],
  width: number,
  work: (job: T) => Promise<void>
): Promise<void> {
  const queue = [...jobs];
  await Promise.all(
    Array.from({ length: width }, async () => {
      for (let job = queue.shift(); job !== undefined; job = queue.shift()) await work(job);
    })
  );
}
