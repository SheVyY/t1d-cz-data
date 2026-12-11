// Scheduled workflows: a renamed cron silently turns off the monthly full refresh and its longer
// time limit, and a cron on minute 0 is often delayed by hours on GitHub (#263).
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";

const WORKFLOWS = path.join(import.meta.dirname, "..", "..", ".github", "workflows");

async function readWorkflows(): Promise<{ name: string; text: string }[]> {
  const names = (await readdir(WORKFLOWS)).filter((n) => /\.ya?ml$/.test(n));
  return Promise.all(
    names.map(async (name) => ({ name, text: await readFile(path.join(WORKFLOWS, name), "utf8") }))
  );
}

test("every github.event.schedule comparison names a cron declared in the same workflow", async () => {
  for (const { name, text } of await readWorkflows()) {
    const crons = new Set([...text.matchAll(/^\s*- cron: "([^"]+)"/gm)].map((m) => m[1]));
    for (const m of text.matchAll(/github\.event\.schedule == '([^']+)'/g)) {
      assert.ok(crons.has(m[1]), `${name}: '${m[1]}' is not one of its crons`);
    }
  }
});

test("the monthly full refresh sets FULL_REFRESH and the longer time limit from one cron", async () => {
  // Why: a run learns which cron fired only from its string, so a cron edited on one side alone
  // would quietly turn the monthly full refresh into an ordinary daily check with a short limit.
  const text = await readFile(path.join(WORKFLOWS, "refresh-data.yml"), "utf8");
  const full = /FULL_REFRESH: .*github\.event\.schedule == '([^']+)'/.exec(text)?.[1];
  const forceMode =
    /FORCE_MODE: .*inputs\.force_refresh == true && 'all' \|\| \(github\.event\.schedule == '([^']+)' && 'monthly'/.exec(
      text
    )?.[1];
  const timeout = /timeout-minutes: .*github\.event\.schedule == '([^']+)'.*&& 90 \|\| 60/.exec(
    text
  )?.[1];
  const runName =
    /^run-name: \$\{\{ \(inputs\.force_refresh == true \|\| github\.event\.schedule == '([^']+)'\)/m.exec(
      text
    )?.[1];
  assert.ok(full, "FULL_REFRESH reads the monthly cron");
  assert.equal(forceMode, full, "FORCE_MODE uses the same cron as FULL_REFRESH (#16)");
  assert.equal(timeout, full, "timeout-minutes uses the same cron as FULL_REFRESH");
  assert.equal(runName, full, "run-name, which the watchdog reads, uses the same cron");
  // timeout-minutes and run-name cannot read env, so only these lines may read the input directly.
  const direct = text
    .split("\n")
    .filter(
      (l) =>
        l.includes("inputs.force_refresh ==") &&
        !/^\s*(FULL_REFRESH|FORCE_MODE|timeout-minutes|run-name):/.test(l)
    );
  assert.deepEqual(
    direct,
    [],
    "steps must read env.FULL_REFRESH / env.FORCE_MODE, or the monthly run skips them"
  );
});

// The pinned action, path, key and restore keys of the one actions/cache/restore step in a file.
function cacheRestore(text: string, name: string) {
  const all = [
    ...text.matchAll(
      /uses: (actions\/cache\/restore@\S+)[^\n]*\n[ \t]+with:\n[ \t]+path: (\S+)\n[ \t]+key: ([^\n]+)\n([ \t]+)restore-keys: \|\n((?:\4[ \t]+\S[^\n]*\n)+)/g
    ),
  ];
  assert.equal(all.length, 1, `${name}: exactly one actions/cache/restore step`);
  const [, pin = "", cachePath = "", key = "", , restoreKeys = ""] = all[0] ?? [];
  return {
    pin,
    cachePath,
    key,
    restoreKeys: restoreKeys
      .trim()
      .split("\n")
      .map((k: string) => k.trim()),
  };
}

test("the cache keep-alive restores exactly what a refresh restores, and never saves", async () => {
  // Why: a key or path that drifts from refresh-data.yml would keep another entry alive while the
  // one stale mode needs expires after 7 days; a save would let this run put files into the cache.
  const refresh = await readFile(path.join(WORKFLOWS, "refresh-data.yml"), "utf8");
  const keep = await readFile(path.join(WORKFLOWS, "raw-cache-keepalive.yml"), "utf8");
  const spec = cacheRestore(keep, "raw-cache-keepalive.yml");
  assert.deepEqual(spec, cacheRestore(refresh, "refresh-data.yml"));
  assert.doesNotMatch(keep, /actions\/cache(\/save)?@/, "restore only, never save");
  // A lookup counts as use and downloads nothing; the refresh itself needs the files.
  assert.match(keep, /^[ \t]+lookup-only: true$/m, "the keep-alive only looks the cache up");
  assert.doesNotMatch(refresh, /lookup-only/, "the refresh downloads the cached files");
  assert.match(keep, /^permissions: \{\}$/m);
  assert.match(keep, /permissions:\n\s+contents: read\n\s+steps:/, "job reads contents only");

  // hashFiles reads only checked-out files: a file missing from the sparse checkout changes the key.
  const hashed = [...spec.key.matchAll(/'([^']+)'/g)].map((m) => m[1] ?? "");
  assert.ok(hashed.length > 0, "the key hashes the source list");
  for (const file of hashed) {
    const line = new RegExp(`^[ \\t]+/${file.replaceAll(".", "\\.")}$`, "m");
    assert.match(keep, line, `${file} is in the sparse checkout`);
  }

  // GitHub may skip a scheduled run: with gaps of 3 days at most, one skip still stays under 7.
  const days = [...keep.matchAll(/^\s*- cron: "\S+ \S+ \* \* ([\d,]+)"/gm)]
    .flatMap((m) => (m[1] ?? "").split(",").map(Number))
    .sort((a, b) => a - b);
  assert.ok(days.length >= 2, "the keep-alive runs on fixed weekdays");
  const gaps = days.map((d, i) => ((days[(i + 1) % days.length] ?? d) - d + 7) % 7 || 7);
  assert.ok(Math.max(...gaps) <= 3, `longest gap ${Math.max(...gaps)} days, at most 3`);
});

test("scheduled workflows avoid minute 0", async () => {
  for (const { name, text } of await readWorkflows()) {
    for (const m of text.matchAll(/^\s*- cron: "(\S+) /gm)) {
      assert.notEqual(m[1], "0", `${name}: move the cron off minute 0`);
    }
  }
});
