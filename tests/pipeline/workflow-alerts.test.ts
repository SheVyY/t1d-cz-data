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
