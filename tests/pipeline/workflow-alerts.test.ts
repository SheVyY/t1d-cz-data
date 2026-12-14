// Alerts from scheduled workflows: on 9. 12. 2026 a refresh hit its time limit, GitHub marked it
// cancelled instead of failed, no issue opened and the cold cache made every next run end the same.
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";

const WORKFLOWS = path.join(import.meta.dirname, "..", "..", ".github", "workflows");
const read = (name: string) => readFile(path.join(WORKFLOWS, name), "utf8");

/** Text of one top-level job, from its key to the next job key (no YAML parser in the repo). */
function jobBlock(text: string, job: string): string {
  const start = text.indexOf(`\n  ${job}:\n`);
  assert.ok(start >= 0, `job '${job}' exists`);
  const rest = text.slice(start + 1);
  const next = rest.slice(1).search(/\n  [a-z][\w-]*:\n/);
  return next < 0 ? rest : rest.slice(0, next + 1);
}

test("every notify-failure job also fires when its job was cancelled or timed out", async () => {
  const names = (await readdir(WORKFLOWS)).filter((n) => /\.ya?ml$/.test(n));
  let seen = 0;
  for (const name of names) {
    const text = await read(name);
    if (!text.includes("\n  notify-failure:\n")) continue;
    seen++;
    const job = jobBlock(text, "notify-failure");
    const cond = /^ {4}if: (.+)$/m.exec(job)?.[1] ?? "";
    assert.match(cond, /always\(\)/, `${name}: notify-failure must run after a cancel`);
    assert.match(cond, /'cancelled'/, `${name}: notify-failure must treat cancelled as a failure`);
    assert.doesNotMatch(cond, /^failure\(\)/, `${name}: failure() alone skips timed-out runs`);
    if (job.includes("select(.conclusion")) {
      assert.match(
        job,
        /\.conclusion == "cancelled"/,
        `${name}: the issue must name cancelled steps`
      );
    }
  }
  assert.ok(seen >= 2, "refresh-data.yml and verify-sources.yml both report failures");
});

test("the refresh step times out before its job, so the cache save and the issue still run", async () => {
  const text = await read("refresh-data.yml");
  const job = /timeout-minutes: .*&& (\d+) \|\| (\d+)/.exec(jobBlock(text, "build"));
  assert.ok(job, "the build job has a time limit");
  const step = /id: refresh\n(?:.*\n)*?\s+timeout-minutes: .*&& (\d+) \|\| (\d+)/.exec(text);
  assert.ok(step, "the refresh step has its own timeout-minutes");
  assert.ok(Number(step[1]) < Number(job[1]), "full refresh: step limit below job limit");
  assert.ok(Number(step[2]) < Number(job[2]), "regular refresh: step limit below job limit");
});

test("downloaded sources keep complete and partial caches separate and prune old entries", async () => {
  const text = await read("refresh-data.yml");
  assert.doesNotMatch(
    text,
    /uses: actions\/cache@/,
    "the combined action saves only after success"
  );
  assert.match(text, /uses: actions\/cache\/restore@[a-f0-9]{40}/);
  const completeSave =
    /- name: [^\n]*\n\s+id: raw_cache_save\n\s+if: ([^\n]+)\n\s+uses: actions\/cache\/save@[a-f0-9]{40}[^\n]*\n\s+with:\n\s+path: \.local\/raw\n\s+key: ([^\n]+)/.exec(
      text
    );
  assert.ok(completeSave, "a pinned complete cache save step exists");
  const completeCond = completeSave[1] ?? "";
  assert.match(
    completeCond,
    /always\(\)/,
    "complete save still runs after a post-fetch build failure"
  );
  assert.match(completeCond, /manifest\.json/, "complete save needs a finished manifest");
  assert.match(
    completeCond,
    /hashFiles\('\.local\/fetch-complete'\) != ''/,
    "primary raw-registers-v3-* save requires a complete fetch"
  );
  assert.match(
    completeSave[2] ?? "",
    /steps\.raw_cache\.outputs\.cache-primary-key/,
    "complete save writes under the primary raw-registers-v3-* key"
  );

  const partialSave =
    /- name: [^\n]*\n\s+id: raw_cache_partial_save\n\s+if: ([^\n]+)\n\s+uses: actions\/cache\/save@[a-f0-9]{40}[^\n]*\n\s+with:\n\s+path: \.local\/raw\n\s+key: ([^\n]+)/.exec(
      text
    );
  assert.ok(partialSave, "a pinned partial cache save step exists");
  const partialCond = partialSave[1] ?? "";
  assert.match(partialCond, /always\(\)/, "partial save runs after a failed fetch");
  assert.match(partialCond, /manifest\.json/, "partial save needs a written manifest");
  assert.match(
    partialCond,
    /hashFiles\('\.local\/fetch-complete'\) == ''/,
    "partial save never runs when fetch completed"
  );
  assert.match(
    partialCond,
    /hashFiles\('\.local\/fetch-partial'\) != ''/,
    "partial save requires a partial fetch marker"
  );
  assert.match(
    partialSave[2] ?? "",
    /^raw-registers-partial-v3-/,
    "partial save uses a separate prefix so it never shadows raw-registers-v3-*"
  );

  const prune = jobBlock(text, "prune-raw-cache");
  assert.match(prune, /permissions:\n\s+actions: write/, "prune job has minimal actions: write");
  assert.doesNotMatch(prune, /actions\/checkout/, "prune job runs no repository code");
  assert.match(prune, /gh api -X DELETE "repos\/\$GITHUB_REPOSITORY\/actions\/caches\/\$\{id\}"/);
  assert.match(prune, /raw-registers-v3-/);
  assert.match(prune, /raw-registers-partial-v3-/);
});

test("a successful run closes the failure issue it would otherwise leave open", async () => {
  for (const name of ["refresh-data.yml", "verify-sources.yml"]) {
    const text = await read(name);
    const notify = /TITLE: "([^"]+)"/.exec(jobBlock(text, "notify-failure"))?.[1];
    const clear = jobBlock(text, "clear-failure");
    assert.ok(
      notify && clear.includes(`TITLE: "${notify}"`),
      `${name}: clear-failure closes the same issue`
    );
    assert.match(clear, /gh issue close/);
  }
});

test("the watchdog checks that refresh, cache keep-alive and legal checks are enabled and recently ran", async () => {
  const text = await read("watchdog.yml");
  assert.match(text, /^permissions:\s*\{\}/m);
  assert.match(text, /- cron: "/);
  for (const wf of ["refresh-data.yml", "raw-cache-keepalive.yml", "verify-sources.yml"]) {
    assert.match(text, new RegExp(`${wf.replace(".", "\\.")}:\\d+`), `watchdog watches ${wf}`);
  }
  const keepaliveHours = Number(/raw-cache-keepalive\.yml:(\d+)/.exec(text)?.[1] ?? "0");
  assert.ok(
    keepaliveHours > 72 && keepaliveHours < 168,
    `raw-cache-keepalive max-age (${keepaliveHours}h) must exceed 3-day weekend gap and stay below 7-day eviction`
  );
  assert.match(text, /--jq '\.state'/, "a workflow turned off by GitHub is reported");
  assert.match(text, /gh issue close/, "the watchdog issue closes itself when healthy");
});

test("the watchdog finds the monthly full refresh by the names refresh-data.yml gives it", async () => {
  // Why: the watchdog matches the run title and the download step by name. A rename on one side
  // alone would report a missing full refresh every month, or never report one.
  const watchdog = await read("watchdog.yml");
  const refresh = await read("refresh-data.yml");
  const fullTitle = /FULL_TITLE: "([^"]+)"/.exec(watchdog)?.[1];
  const step = /REFRESH_STEP: "([^"]+)"/.exec(watchdog)?.[1];
  assert.ok(fullTitle && step, "the watchdog names the full refresh run and its download step");
  assert.match(refresh, new RegExp(`^run-name: .*&& '${fullTitle}' \\|\\| '`, "m"));
  const stepBlock = new RegExp(`- name: ${step}\\n\\s+id: refresh\\n`);
  assert.match(refresh, stepBlock, "the step is the gated download step with id refresh");
  assert.match(watchdog, /select\(\.display_title == env\.FULL_TITLE\)/);
  assert.match(watchdog, /select\(\.name == env\.REFRESH_STEP\) \| \.conclusion/);
  assert.match(watchdog, /--paginate/, "a month has more than 100 runs");
});

test("an unreachable source ends the probe early and holds the refresh back", async () => {
  // On 11. 12. 2026 the probe ran 37 minutes against a dead server, then a refresh failed on it.
  const text = await read("refresh-data.yml");
  assert.match(
    text,
    /id: probe\n(?:\s+#.*\n)*\s+timeout-minutes: \d+\n/,
    "the probe has a time limit"
  );
  assert.doesNotMatch(text, /steps\.probe\.outputs\.changed == 'true'/, "gate on refresh_mode");
  const gate =
    "if: steps.probe.outputs.refresh_mode == 'run' || steps.reuse.outputs.ready == 'true'";
  const gates = text.split(gate).length - 1;
  assert.ok(gates >= 6, `refresh steps wait for refresh_mode or a verified reuse, found ${gates}`);
  const lone = /if: steps\.probe\.outputs\.refresh_mode == 'run'\n/g;
  assert.doesNotMatch(text, lone, "no step skips the stale mode by gating on run alone");
});

test("a down server is replaced only by files checked offline, otherwise the run waits quietly", async () => {
  const text = await read("refresh-data.yml");
  const reuse =
    /- name: [^\n]+\n\s+id: reuse\n\s+if: steps\.probe\.outputs\.refresh_mode == 'stale'\n/;
  assert.match(text, reuse, "the reuse check runs only in stale mode");
  assert.match(text, /node scripts\/check-reuse\.ts/);
  assert.ok(
    text.indexOf("id: raw_cache") < text.indexOf("id: reuse"),
    "the cache is restored before its files are checked"
  );
  assert.ok(
    text.indexOf("id: reuse") < text.indexOf("name: source-watch"),
    "source-watch artifact is uploaded after reuse check so stale fallback waiting alerts reach the issue"
  );
  assert.match(
    text,
    /watch: \$\{\{ steps\.probe\.outputs\.watch == 'true' \|\| steps\.reuse\.outputs\.watch == 'true' \}\}/
  );
  assert.match(text, /id: raw_cache\n\s+if: [^\n]*refresh_mode == 'stale'/, "stale mode restores");
  // The probe's down list reaches the fetch and the PR text only after the check said ready.
  const handOff =
    /: \$\{\{ steps\.reuse\.outputs\.ready == 'true' && steps\.probe\.outputs\.down_hosts \|\| '' \}\}/g;
  assert.equal(text.match(handOff)?.length, 2, "FETCH_UNREACHABLE_HOSTS and STALE_HOSTS");
  assert.match(
    text,
    /git show FETCH_HEAD:data\/processed\/provenance\.json > \.local\/open-pr-provenance\.json/
  );
  // A label failure must never cost the data PR: it is added after creation, with a warning only.
  assert.match(text, /--add-label "stale-source" \\\n\s+\|\| echo "::warning::/);
  assert.match(text, /--remove-label "stale-source"/);
  assert.doesNotMatch(text, /--label "stale-source"/);
  assert.equal(
    text.match(/^\s+mark_stale$/gm)?.length,
    3,
    "existing PR, new PR, PR created before an API error"
  );
});

test("a repeated failure rewrites its issue instead of adding a comment every run", async () => {
  const jobs = [
    ["refresh-data.yml", "notify-failure"],
    ["verify-sources.yml", "notify-failure"],
    ["watchdog.yml", "check"],
  ] as const;
  for (const [name, job] of jobs) {
    const text = await read(name);
    const block = name === "watchdog.yml" ? text : jobBlock(text, job);
    assert.match(block, /gh issue edit "\$EXISTING"[^\n]*--body-file/, `${name}: edits the issue`);
    assert.doesNotMatch(
      block,
      /gh issue comment "\$EXISTING"[^\n]*--body-file/,
      `${name}: no full report as a new comment`
    );
  }
  for (const name of ["refresh-data.yml", "verify-sources.yml"]) {
    const block = jobBlock(await read(name), "notify-failure");
    assert.match(
      block,
      /<!-- (?:failed: \$\{KEY\} )?count: \$\{COUNT\} -->/,
      `${name}: counts repeats`
    );
  }
});

test("verify-sources.yml reports amendment warnings in an isolated idempotent issue and closes it when clean", async () => {
  const text = await read("verify-sources.yml");
  const verifyJob = jobBlock(text, "verify");
  assert.match(verifyJob, /has_warnings: \$\{\{ steps\.run_verify\.outputs\.has_warnings \}\}/);
  assert.match(verifyJob, /name: verify-warnings/);
  assert.match(verifyJob, /path: \.local\/verify-warnings\.md/);

  const reportJob = jobBlock(text, "report-warnings");
  assert.match(
    reportJob,
    /permissions:\n\s+issues: write/,
    "isolated warnings job writes issues only"
  );
  assert.doesNotMatch(reportJob, /actions\/checkout/, "report-warnings runs no repository code");
  assert.match(reportJob, /uses: actions\/download-artifact@[a-f0-9]{40}/);
  assert.match(reportJob, /--label "data-refresh"/);
  assert.match(reportJob, /--label "methodology"/);
  assert.match(reportJob, /gh issue edit "\$EXISTING"[^\n]*--body-file/);
  assert.match(reportJob, /gh issue close "\$EXISTING"/);
});
