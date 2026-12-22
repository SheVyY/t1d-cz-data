// The split between GitHub and the run from a Czech network. Why: since 11. 12. 2026 ÚZIS answers
// only Czech networks, so GitHub must never ask it and `pnpm ops:cz` must do its part (#75, #94, #133).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { CZ_ONLY_HOSTS, hostScope, inScope, unreachableHere } from "../../src/cz-only-hosts.ts";
import {
  branchFor,
  canReplace,
  HISTORY_FORMAT,
  hideHome,
  monthOf,
  needsFullRun,
  nextRunState,
  OPS_STATE_VAR,
  OPS_TRAILER,
  opsTrailers,
  PARITY_TESTS,
  parseOutputs,
  parseRunState,
  prBody,
  REFRESH_OUTPUTS,
  renderOpsIssue,
} from "../../src/ops-cz.ts";
import {
  acquireLock,
  createSteps,
  failLines,
  failureTail,
  StepError,
  TAIL_CHARS,
} from "../../src/ops-steps.ts";

const ROOT = path.join(import.meta.dirname, "..", "..");
const NZIP = "https://www.nzip.cz/data/1768-diabetes";
const SUKL = "https://opendata.sukl.gov.cz/soubory/x.zip";

test("GitHub never contacts a Czech-only host, a Czech run reaches them all", () => {
  assert.deepEqual(unreachableHere({ GITHUB_ACTIONS: "true" }), [...CZ_ONLY_HOSTS]);
  assert.deepEqual(unreachableHere({}), []);
  const github = hostScope({ GITHUB_ACTIONS: "true" }, "ONLY");
  assert.equal(inScope(NZIP, github), false);
  assert.equal(
    inScope("https://DATANZIS.uzis.gov.cz/data/", github),
    false,
    "host case is ignored"
  );
  assert.equal(inScope(SUKL, github), true);
  const czech = hostScope({ ONLY: " www.nzip.cz, ,DATANZIS.uzis.gov.cz " }, "ONLY");
  assert.deepEqual(czech, { skip: [], only: ["www.nzip.cz", "datanzis.uzis.gov.cz"] });
  assert.equal(inScope(NZIP, czech), true);
  assert.equal(inScope(SUKL, czech), false, "a Czech run reports only what GitHub cannot see");
  assert.equal(inScope(SUKL, hostScope({}, "ONLY")), true, "no list means every host");
});

test("every Czech-only host is a catalogue or fact host, so the list cannot go stale unnoticed", async () => {
  const sources = JSON.parse(await readFile(path.join(ROOT, "sources.json"), "utf8")) as {
    sources: { url: string }[];
  };
  const facts = JSON.parse(await readFile(path.join(ROOT, "legal-and-facts.json"), "utf8")) as {
    externalFacts: { url: string }[];
  };
  const hosts = new Set(
    [...sources.sources, ...facts.externalFacts].map((s) => new URL(s.url).hostname)
  );
  for (const host of CZ_ONLY_HOSTS) assert.ok(hosts.has(host), `${host} is used`);
});

test("the run state counts a month only when a full refresh rebuilt the data", () => {
  const now = new Date("2026-12-22T07:40:00Z");
  assert.equal(monthOf(now), "2026-12");
  assert.equal(parseRunState(undefined), null);
  assert.equal(parseRunState("not json"), null);
  assert.equal(parseRunState('{"lastRun":"x","lastFull":null,"runner":"mac"}'), null);
  assert.equal(needsFullRun(null, now), true, "no state means a full run");
  const first = nextRunState(null, { now, full: true, refreshed: false, runner: "mac" });
  assert.deepEqual(first, { lastRun: now.toISOString(), lastFull: null, runner: "mac" });
  const done = nextRunState(first, { now, full: true, refreshed: true, runner: "" });
  assert.equal(done.lastFull, "2026-12");
  assert.equal(done.runner, "local", "an empty label falls back");
  assert.deepEqual(parseRunState(JSON.stringify(done)), done, "the stored text reads back");
  assert.equal(needsFullRun(done, now), false);
  assert.equal(needsFullRun(done, new Date("2027-01-01T00:10:00Z")), true, "a new month");
  const later = nextRunState(done, { now, full: false, refreshed: true, runner: "x".repeat(60) });
  assert.equal(later.lastFull, "2026-12", "a change-only run keeps the month");
  assert.equal(later.runner.length, 40);
});

test("the run writes its own branch and never overwrites a person's commit", () => {
  assert.equal(branchFor(new Date("2026-12-22T07:40:09Z")), "data/refresh-2026-12-22-0740-cz");
  // `git log --format=HISTORY_FORMAT`: tree, message, NUL.
  const own = `aaa111\ndata: x\n\n${opsTrailers("aaa111")}\n\0\n`;
  assert.equal(canReplace(own), true);
  assert.equal(canReplace(`${own}bbb222\nfix: ruční oprava textu\n\0\n`), false);
  assert.equal(
    canReplace(`ccc333\ndata: x\n\n${opsTrailers("aaa111")}\n\0\n`),
    false,
    "an amended commit keeps the trailers but not the files"
  );
  assert.equal(canReplace(`aaa111\ndata: x\n\n${OPS_TRAILER}\n\0\n`), false, "no tree, no proof");
  assert.equal(canReplace(""), false, "an empty branch is not the run's");
  assert.deepEqual(parseOutputs("changed=true\nrefresh_mode=run\n\nbroken\nids=a=b\n"), {
    changed: "true",
    refresh_mode: "run",
    ids: "a=b",
  });
});

test("the data PR text names drifted hand-written numbers like the GitHub refresh does", () => {
  assert.equal(prBody("Souhrn", null), "Souhrn");
  assert.match(prBody("  ", null), /z české sítě/);
  const drifted = prBody("Souhrn", "ok line\n✖ narrative `README` drift\nexpected 5 ~~~~\n");
  assert.match(drifted, /koncept \(Draft\)/);
  assert.match(drifted, /✖ narrative README drift\nexpected 5 ----\n~~~~/);
  assert.doesNotMatch(drifted, /ok line/);
});

test("the ops issue lists what needs a person and is null when nothing does", () => {
  assert.equal(renderOpsIssue({}), null);
  assert.equal(renderOpsIssue({ verify: { failures: [], warnings: null }, watch: null }), null);
  const body = renderOpsIssue({
    failure: { step: "Stáhnout změněné zdroje a přepočítat data", tail: "Error ~~~~ end" },
    keptBranch: "data/refresh-2026-12-22-0740-cz",
    verify: {
      failures: ["nzip-nr-18-01 (https://www.nzip.cz/x): HTTP 404"],
      warnings: "## Novela\n",
    },
    watch: "## Neznámý soubor\n",
  });
  assert.ok(body);
  for (const part of [
    "## Běh selhal: Stáhnout změněné zdroje a přepočítat data",
    "Error ---- end",
    "data/refresh-2026-12-22-0740-cz",
    "- nzip-nr-18-01",
    "## Novela",
    "## Neznámý soubor",
    "zavře samo",
  ]) {
    assert.ok(body.includes(part), part);
  }
  assert.doesNotMatch(body, /—/, "no em-dash in issue copy");
});

test("the Czech run commits exactly the files the GitHub refresh uploads and stages", async () => {
  const refresh = await readFile(
    path.join(ROOT, ".github", "workflows", "refresh-data.yml"),
    "utf8"
  );
  const staged = /^\s+git add (.+)$/m.exec(refresh)?.[1]?.trim().split(/\s+/);
  assert.deepEqual(REFRESH_OUTPUTS, staged);
});

test("a real amended commit is told apart from the run's own", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "ops-cz-git-"));
  // Inside a git hook GIT_DIR points at this repository; the scratch commits must never land there.
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([k]) => !k.startsWith("GIT_"))
  );
  const git = (...args: string[]) => {
    const id = ["-c", "user.name=t", "-c", "user.email=t@example.invalid"];
    const off = ["-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null"];
    return execFileSync("git", [...id, ...off, ...args], {
      cwd: dir,
      env,
      encoding: "utf8",
    });
  };
  const history = () => git("log", `--format=${HISTORY_FORMAT}`);
  try {
    git("init", "--quiet");
    await writeFile(path.join(dir, "a.csv"), "1\n");
    git("add", ".");
    git("commit", "--quiet", "-m", "data: x", "-m", opsTrailers(git("write-tree").trim()));
    assert.equal(canReplace(history()), true);
    await writeFile(path.join(dir, "a.csv"), "2\n");
    git("commit", "--quiet", "--all", "--amend", "--no-edit");
    assert.equal(canReplace(history()), false);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("issue and PR texts never show the home folder", () => {
  assert.equal(hideHome("at /home/jana/repo/a.ts", "/home/jana"), "at ~/repo/a.ts");
  assert.equal(hideHome("/a/b", "/"), "/a/b", "a root home would rewrite every path");
  const trace = `✖ expected at ${homedir()}/repo/a.test.ts`;
  for (const text of [
    renderOpsIssue({ failure: { step: "Krok", tail: trace } }),
    prBody("Souhrn", trace),
    prBody(trace, null),
  ]) {
    assert.ok(text?.includes("~/repo/a.test.ts"));
    assert.ok(!text?.includes(homedir()));
  }
});

test("both runs treat the same tests as hand-written numbers, and each of them exists", async () => {
  const refresh = await readFile(
    path.join(ROOT, ".github", "workflows", "refresh-data.yml"),
    "utf8"
  );
  const listed = /PARITY_TESTS: >-\n((?:\s+tests\/\S+\n)+)/.exec(refresh)?.[1]?.trim().split(/\s+/);
  assert.deepEqual(listed, PARITY_TESTS);
  for (const file of PARITY_TESTS) assert.ok(existsSync(path.join(ROOT, file)), file);
  // A new chart with quoted numbers gets the same treatment without anyone remembering the list.
  const facts = (await readdir(path.join(ROOT, "tests", "web"))).filter((f) =>
    f.endsWith("-facts.test.ts")
  );
  for (const file of facts) assert.ok(PARITY_TESTS.includes(`tests/web/${file}`), file);
});

test("the watchdog reads the month of the Czech run from the variable ops:cz writes", async () => {
  const watchdog = await readFile(path.join(ROOT, ".github", "workflows", "watchdog.yml"), "utf8");
  assert.match(watchdog, new RegExp(`${OPS_STATE_VAR}: \\$\\{\\{ vars\\.${OPS_STATE_VAR} \\}\\}`));
  assert.match(watchdog, /jq -r '\.lastFull \/\/ ""'/);
  assert.match(watchdog, /\$\(date -u \+%Y-%m\)/, "the same UTC month as monthOf");
  assert.match(watchdog, /pnpm ops:cz/, "the issue says what to run");
  const pkg = JSON.parse(await readFile(path.join(ROOT, "package.json"), "utf8")) as {
    scripts: Record<string, string>;
  };
  assert.equal(pkg.scripts["ops:cz"], "node scripts/ops-cz.ts");
});

test("a step logs, times and fails with the end of the command's output", async () => {
  const printed: string[] = [];
  const logged: string[] = [];
  const steps = createSteps((l) => printed.push(l));
  steps.attach({ write: (c) => logged.push(String(c)) });
  const ok = await steps.sh(
    process.execPath,
    ["-e", "console.log('ven'); console.error('chyba')"],
    "."
  );
  assert.equal(ok.code, 0);
  assert.match(ok.out, /ven/);
  assert.match(logged.join(""), /chyba/, "stderr goes to the log too");
  const value = await steps.step("Krok", async () => 42);
  assert.equal(value, 42);
  assert.deepEqual(printed.slice(0, 2), ["▸ Krok", "  hotovo za 0 s"]);
  await assert.rejects(
    steps.must(
      "Pád",
      process.execPath,
      ["-e", "console.log('x'.repeat(5000)); process.exit(3)"],
      "."
    ),
    (err: unknown) =>
      err instanceof StepError && err.step === "Pád" && err.tail.length === TAIL_CHARS
  );
  await assert.rejects(
    steps.step("Obal", async () => {
      throw new Error("uvnitř");
    }),
    (err: unknown) => err instanceof StepError && err.step === "Obal" && err.tail === "uvnitř"
  );
  await assert.rejects(
    steps.step("Venku", () => Promise.reject(new StepError("Uvnitř", "t"))),
    (err: unknown) => err instanceof StepError && err.step === "Uvnitř",
    "an inner step keeps its own name"
  );
  await assert.rejects(steps.sh("/neexistuje/prikaz", [], "."), "a command that cannot start");
  const run = [
    "✔ ostatní (1ms)",
    "✖ failing tests:",
    "",
    "test at tests/a.test.ts:3:1",
    "✖ Excel nese formáty (2ms)",
    `  AssertionError [ERR_ASSERTION]: chybí formát ${"<x/>".repeat(200)}`,
    "    actual: '<styleSheet>'",
    "    at TestContext (file.ts:1:1)",
  ].join("\n");
  const digest = failureTail(run);
  assert.match(digest, /^✖ failing tests:\ntest at tests\/a\.test\.ts:3:1\n✖ Excel nese formáty/);
  assert.doesNotMatch(digest, /actual:|TestContext/);
  assert.ok(digest.split("\n").every((l) => l.length <= 301));
  assert.equal(failureTail("x".repeat(5000)).length, TAIL_CHARS);
  const dots =
    "..X.\n\nFailed tests:\n\n✖ Krátký výpis (1ms)\n  AssertionError: 1 !== 2\n    + actual\n";
  assert.equal(failureTail(dots), "✖ Krátký výpis (1ms)\n  AssertionError: 1 !== 2");
  assert.deepEqual(failLines("  OK   a\n  FAIL b (u): HTTP 404\nFAIL bez odsazení\n"), [
    "b (u): HTTP 404",
  ]);
});

test("only one run holds the lock, and a dead run's lock is taken over", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "ops-cz-"));
  const file = path.join(dir, "ops-cz.lock");
  try {
    const release = await acquireLock(file);
    await assert.rejects(acquireLock(file), /už běží/);
    await release();
    await writeFile(file, "2147483646");
    await (
      await acquireLock(file)
    )();
    assert.deepEqual(await readdir(dir), [], "nothing is left behind");
    await writeFile(file, "nesmysl");
    await (
      await acquireLock(file)
    )();
    await assert.rejects(acquireLock(path.join(dir, "chybí", "x.lock")), /ENOENT/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
