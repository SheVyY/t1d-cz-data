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
  const forceMode = /FORCE_MODE: .*github\.event\.schedule == '([^']+)' && 'monthly'/.exec(
    text
  )?.[1];
  const timeout = /timeout-minutes: .*github\.event\.schedule == '([^']+)'.*&& 90 \|\| 60/.exec(
    text
  )?.[1];
  const runName = /^run-name: \$\{\{ github\.event\.schedule == '([^']+)' /m.exec(text)?.[1];
  assert.ok(full, "FULL_REFRESH reads the monthly cron");
  assert.equal(forceMode, full, "FORCE_MODE uses the same cron as FULL_REFRESH (#16)");
  assert.equal(timeout, full, "timeout-minutes uses the same cron as FULL_REFRESH");
  assert.equal(runName, full, "run-name, which the watchdog reads, uses the same cron");
  // ÚZIS never answers GitHub, so a button that promises a full rebuild there would do nothing.
  assert.doesNotMatch(text, /force_refresh/);
  // timeout-minutes and run-name cannot read env, so only these lines may read the cron directly.
  const direct = text
    .split("\n")
    .filter(
      (l) =>
        l.includes("github.event.schedule ==") &&
        !/^\s*(FULL_REFRESH|FORCE_MODE|timeout-minutes|run-name):/.test(l)
    );
  assert.deepEqual(
    direct,
    [],
    "steps must read env.FULL_REFRESH / env.FORCE_MODE, or the monthly run skips them"
  );
});

// The pinned action, path, key and restore keys of the raw-register actions/cache/restore step in a file.
function rawCacheRestore(text: string, name: string) {
  const all = [
    ...text.matchAll(
      /uses: (actions\/cache\/restore@\S+)[^\n]*\n[ \t]+with:\n[ \t]+path: (\.local\/raw)\n[ \t]+key: ([^\n]+)\n([ \t]+)restore-keys: \|\n((?:\4[ \t]+\S[^\n]*\n)+)/g
    ),
  ];
  assert.equal(all.length, 1, `${name}: exactly one .local/raw actions/cache/restore step`);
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
  const spec = rawCacheRestore(keep, "raw-cache-keepalive.yml");
  assert.deepEqual(spec, rawCacheRestore(refresh, "refresh-data.yml"));
  const firstPartialIdx = spec.restoreKeys.findIndex((k) =>
    k.startsWith("raw-registers-partial-v3-")
  );
  const lastCompleteIdx = spec.restoreKeys.findLastIndex((k) => k.startsWith("raw-registers-v3-"));
  assert.ok(
    lastCompleteIdx >= 0 && firstPartialIdx > lastCompleteIdx,
    "complete raw-registers-v3-* prefixes must precede raw-registers-partial-v3-* fallback prefixes"
  );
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

test("refresh-data.yml uploads and commits every generated output, uses shared Playwright config, and supports optional GitHub App token", async () => {
  const refresh = await readFile(path.join(WORKFLOWS, "refresh-data.yml"), "utf8");
  const artifactMatch = /name: data-refresh-outputs[\s\S]*?path: \|\n((?:[ \t]+\S+\n)+)/.exec(
    refresh
  );
  assert.ok(artifactMatch?.[1], "data-refresh-outputs upload-artifact path block exists");
  const uploaded = artifactMatch[1]
    .trim()
    .split("\n")
    .map((l) => l.trim())
    .filter((p) => p !== "parity-drift.txt" && p !== "refresh-body.md");
  const gitAddMatch = /^\s+git add (.+)$/m.exec(refresh);
  assert.ok(gitAddMatch?.[1], "open-pr stages refreshed files with git add");
  const staged = gitAddMatch[1].trim().split(/\s+/);
  assert.deepEqual(
    staged,
    uploaded,
    "refresh-data.yml upload-artifact and git add file lists must stay in 1:1 parity"
  );

  for (const required of [
    "data/",
    "reports/",
    "visualizations/svg/",
    "visualizations/en/",
    "visualizations/data/",
    "docs/index.html",
    "docs/pomucky.html",
    "docs/okresy.html",
    "docs/metodika.html",
    "docs/mcp.html",
    "docs/en/index.html",
    "docs/en/devices.html",
    "docs/en/districts.html",
    "docs/en/methodology.html",
    "docs/en/mcp.html",
    "docs/catalog-previews.json",
    "docs/llms.txt",
    "docs/vzp-feed.xml",
    "LEGAL.en.md",
    "CONTRIBUTING.en.md",
    "GLOSSARY.md",
    "GLOSSARY.en.md",
  ]) {
    assert.ok(staged.includes(required), `refresh-data.yml missing generated output: ${required}`);
  }

  assert.match(refresh, /uses: \.\/\.github\/actions\/playwright-config/);
  assert.doesNotMatch(
    refresh,
    /playwright@\d+\.\d+\.\d+/,
    "refresh-data.yml must read Playwright version from .github/actions/playwright-config"
  );
  assert.match(
    refresh,
    /uses: actions\/create-github-app-token@[a-f0-9]{40}/,
    "optional GitHub App token step must be SHA-pinned"
  );
  assert.match(refresh, /vars\.REFRESH_APP_CLIENT_ID/);
  assert.match(refresh, /steps\.app_token\.outputs\.token \|\| secrets\.GITHUB_TOKEN/);
  assert.doesNotMatch(
    refresh,
    /\.author\.login == "app\/github-actions"/,
    "open data PR matcher must accept any app/ bot author when a GitHub App token is configured"
  );
});

test("ci.yml validates CITATION.cff with hash-pinned cffconvert", async () => {
  const ci = await readFile(path.join(WORKFLOWS, "ci.yml"), "utf8");
  assert.match(ci, /--require-hashes --no-deps -r \.github\/requirements\/cffconvert\.txt/);
  assert.match(ci, /cffconvert" --validate/);
});

test("playwright-cache.yml runs a weekly schedule off :00/:30 to prevent 7-day browser cache eviction", async () => {
  const pw = await readFile(path.join(WORKFLOWS, "playwright-cache.yml"), "utf8");
  const cron = /^\s*- cron: "(\d+) (\d+) \* \* (\d)"/m.exec(pw);
  assert.ok(cron, "playwright-cache.yml has a weekly schedule cron");
  const minute = Number(cron[1]);
  assert.ok(
    minute !== 0 && minute !== 30,
    `playwright-cache cron minute (${minute}) avoids :00/:30`
  );
  assert.match(pw, /uses: actions\/cache\/restore@[a-f0-9]{40}/);
  assert.match(pw, /uses: actions\/cache\/save@[a-f0-9]{40}/);
  assert.match(pw, /lookup-only: true/);
});
