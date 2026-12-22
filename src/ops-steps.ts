// Command steps for scripts/ops-cz.ts. Each step is named, timed and logged, and fails with the end of
// its output, so the issue shows why a run stopped. Why in src: the runner logic is tested like the rest.
import { spawn } from "node:child_process";
import { link, readFile, rm, writeFile } from "node:fs/promises";

/** How much output an issue shows: enough for a stack trace, short enough to read. */
export const TAIL_CHARS = 4000;

/** A failed step with the end of its output. */
export class StepError extends Error {
  readonly step: string;
  readonly tail: string;
  constructor(step: string, tail: string) {
    super(step);
    this.step = step;
    this.tail = tail;
  }
}

/** Longest line kept from a failed test: an assertion can print a whole XML file. */
const LINE_CHARS = 300;

/**
 * What an issue shows from a failed command: with `node --test`, each failed test and its message,
 * otherwise the end of the output. Why: the end of a test run is one long assertion value (22. 12. 2026).
 */
export function failureTail(out: string): string {
  // The spec reporter and the dot reporter head the list of failures differently.
  const at = Math.max(out.lastIndexOf("✖ failing tests:"), out.lastIndexOf("Failed tests:"));
  if (at < 0) return out.slice(-TAIL_CHARS);
  const keep = /^(test at |✖ |\s*(AssertionError|Error|TypeError)\b)/;
  const lines = out
    .slice(at)
    .split("\n")
    .filter((line) => keep.test(line))
    .map((line) => (line.length > LINE_CHARS ? `${line.slice(0, LINE_CHARS)}…` : line));
  return lines.join("\n").slice(0, TAIL_CHARS);
}

export type Result = { code: number; out: string };
type Sink = { write(chunk: string | Buffer): unknown };

/** Runs commands into one log; `attach` sets the log once the run knows where it goes. */
export function createSteps(print: (line: string) => void = console.log) {
  let sink: Sink | null = null;
  const note = (line: string) => {
    print(line);
    sink?.write(`${line}\n`);
  };

  /** Runs a command and keeps its output. Never throws on an exit code, only when it cannot start. */
  const sh = (
    cmd: string,
    args: readonly string[],
    cwd: string,
    env: Record<string, string> = {}
  ) =>
    new Promise<Result>((resolve, reject) => {
      const child = spawn(cmd, args, { cwd, env: { ...process.env, ...env } });
      let out = "";
      const take = (chunk: Buffer) => {
        out += chunk.toString();
        sink?.write(chunk);
      };
      child.stdout.on("data", take);
      child.stderr.on("data", take);
      child.on("error", reject);
      child.on("close", (code) => resolve({ code: code ?? 1, out }));
    });

  /** Like `sh`, but a non-zero exit fails `step` with the end of the output. */
  const must = async (
    step: string,
    cmd: string,
    args: readonly string[],
    cwd: string,
    env: Record<string, string> = {}
  ) => {
    const r = await sh(cmd, args, cwd, env);
    if (r.code !== 0) throw new StepError(step, failureTail(r.out));
    return r.out;
  };

  /** Names and times a step; any other error becomes a StepError the issue can show. */
  const step = async <T>(name: string, fn: () => Promise<T>): Promise<T> => {
    const started = Date.now();
    note(`▸ ${name}`);
    try {
      const value = await fn();
      note(`  hotovo za ${Math.round((Date.now() - started) / 1000)} s`);
      return value;
    } catch (err) {
      if (err instanceof StepError) throw err;
      throw new StepError(name, err instanceof Error ? err.message : String(err));
    }
  };

  return { note, sh, must, step, attach: (s: Sink) => void (sink = s) };
}

/** One run at a time. A lock left by a process that no longer exists is taken over. */
export async function acquireLock(file: string): Promise<() => Promise<void>> {
  // Linked in one step with the number inside, so another run never reads a half-written lock.
  const own = `${file}.${process.pid}`;
  await writeFile(own, String(process.pid));
  try {
    await link(own, file);
    return () => rm(file, { force: true });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "EEXIST") throw err;
    const pid = Number(await readFile(file, "utf8"));
    if (!Number.isInteger(pid) || pid <= 0 || !alive(pid)) {
      await rm(file, { force: true });
      // Awaited: the cleanup below must not remove the file the second try is about to link.
      return await acquireLock(file);
    }
    throw new Error(`ops:cz už běží (proces ${pid}).`);
  } finally {
    await rm(own, { force: true });
  }
}

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    // EPERM: the process exists but belongs to another user.
    return (err as NodeJS.ErrnoException).code === "EPERM";
  }
}

/** The FAIL lines of `verify-sources.ts`, without the marker. */
export const failLines = (out: string): string[] =>
  out
    .split("\n")
    .filter((l) => /^\s+FAIL /.test(l))
    .map((l) => l.trim().replace(/^FAIL /, ""));
