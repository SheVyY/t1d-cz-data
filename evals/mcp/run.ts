// Asks every question of a set through a real assistant connected to one MCP server.
//   pnpm eval:mcp:run --out .local/evals/before --url http://127.0.0.1:8787/mcp [--model ...]
//     (--url none asks without the server, which shows what the model makes up on its own)
//     [--tasks evals/mcp/tasks.json] [--trials 3] [--parallel 4] [--ids dev-01,dev-02]
// A finished attempt is a file, so an interrupted run continues where it stopped.
import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { inParallel, runClaude } from "./claude.ts";
import { EvalTasks, type EvalRun } from "./task.ts";

const { values: opt } = parseArgs({
  options: {
    tasks: { type: "string", default: "evals/mcp/tasks.json" },
    out: { type: "string", default: ".local/evals/run" },
    url: { type: "string", default: "http://127.0.0.1:8787/mcp" },
    model: { type: "string", default: "claude-haiku-5-5" },
    trials: { type: "string", default: "3" },
    parallel: { type: "string", default: "4" },
    ids: { type: "string" },
  },
});

type Block = Record<string, unknown> & { type: string };

function readRun(
  events: Array<Record<string, unknown>>
): Omit<EvalRun, "id" | "trial" | "label" | "model"> {
  const calls = new Map<string, EvalRun["calls"][number]>();
  for (const event of events) {
    const content = (event["message"] as { content?: unknown } | undefined)?.content;
    for (const block of Array.isArray(content) ? (content as Block[]) : []) {
      if (block.type === "tool_use") {
        const tool = String(block["name"]).replace("mcp__t1d-cz-data__", "");
        calls.set(String(block["id"]), { tool, input: block["input"], isError: false, output: "" });
      } else if (block.type === "tool_result") {
        const call = calls.get(String(block["tool_use_id"]));
        const body = block["content"];
        if (!call) continue;
        call.isError = block["is_error"] === true;
        call.output = Array.isArray(body)
          ? (body as Block[]).map((part) => String(part["text"] ?? "")).join("\n")
          : String(body ?? "");
      }
    }
  }
  const result = events.find((event) => event["type"] === "result") ?? {};
  const usage = (result["usage"] ?? {}) as Record<string, number>;
  return {
    ok: result["subtype"] === "success" && result["is_error"] !== true,
    answer: String(result["result"] ?? ""),
    calls: [...calls.values()],
    turns: Number(result["num_turns"] ?? 0),
    durationMs: Number(result["duration_ms"] ?? 0),
    inputTokens:
      (usage["input_tokens"] ?? 0) +
      (usage["cache_creation_input_tokens"] ?? 0) +
      (usage["cache_read_input_tokens"] ?? 0),
    outputTokens: usage["output_tokens"] ?? 0,
  };
}

const tasks = EvalTasks.parse(JSON.parse(await readFile(opt.tasks, "utf8")));
const wanted = opt.ids ? new Set(opt.ids.split(",")) : null;
await mkdir(opt.out, { recursive: true });
const jobs = Array.from({ length: Number(opt.trials) }, (_, i) => i + 1).flatMap((trial) =>
  tasks.filter((task) => !wanted || wanted.has(task.id)).map((task) => ({ task, trial }))
);

let done = 0;
let failed = 0;
await inParallel(jobs, Number(opt.parallel), async ({ task, trial }) => {
  const file = path.join(opt.out, `${task.id}.${trial}.json`);
  const exists = await access(file).then(
    () => true,
    () => false
  );
  if (!exists) {
    try {
      const events = await runClaude(task.question, {
        model: opt.model,
        system: "You are a helpful assistant.",
        ...(opt.url === "none" ? {} : { mcpUrl: opt.url }),
      });
      const run: EvalRun = {
        id: task.id,
        trial,
        label: path.basename(opt.out),
        model: opt.model,
        ...readRun(events),
      };
      // A refused or broken session says nothing about the server, so it is not saved as an answer.
      if (!run.ok) throw new Error(run.answer.slice(0, 200));
      await writeFile(file, `${JSON.stringify(run, null, 1)}\n`);
    } catch (error) {
      failed += 1;
      console.error(`${task.id}.${trial}: ${(error as Error).message}`);
    }
  }
  done += 1;
  if (done % 12 === 0) console.log(`${done}/${jobs.length}`);
});
console.log(`Finished ${jobs.length - failed} of ${jobs.length} attempts in ${opt.out}.`);
if (failed > 0) process.exitCode = 1;
