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

test("downloaded sources are cached even when the build fails", async () => {
  const text = await read("refresh-data.yml");
  assert.doesNotMatch(
    text,
    /uses: actions\/cache@/,
    "the combined action saves only after success"
  );
  assert.match(text, /uses: actions\/cache\/restore@[a-f0-9]{40}/);
  const save = /- name: [^\n]*\n\s+if: ([^\n]+)\n\s+uses: actions\/cache\/save@[a-f0-9]{40}/.exec(
    text
  );
  assert.ok(save, "a pinned cache save step exists");
  const cond = save[1] ?? "";
  assert.match(cond, /always\(\)/, "the save runs after a failure");
  assert.match(cond, /manifest\.json/, "the save needs a finished manifest");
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

test("the watchdog checks that both scheduled checks are enabled and recently ran", async () => {
  const text = await read("watchdog.yml");
  assert.match(text, /^permissions:\s*\{\}/m);
  assert.match(text, /- cron: "/);
  for (const wf of ["refresh-data.yml", "verify-sources.yml"]) {
    assert.match(text, new RegExp(`${wf.replace(".", "\\.")}:\\d+`), `watchdog watches ${wf}`);
  }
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
