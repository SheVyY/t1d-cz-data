// `pnpm ops:cz`: the data refresh from a Czech network, because ÚZIS answers nothing else
// (src/cz-only-hosts.ts). It does what refresh-data.yml would do on GitHub, in its own worktree so a
// person's checkout stays untouched, then opens the data PR, checks the ÚZIS facts and reports back.
// Any computer in Czechia with node, pnpm, uv, git and a `gh` login with push rights can run it.
// Usage: pnpm ops:cz [--full] [--dry-run [--ref <branch>]]
//   --full     re-read every source, closed SÚKL years included
//   --dry-run  build and check, but push, report and record nothing; --ref tests a branch's code
import { createWriteStream, existsSync } from "node:fs";
import { glob, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { WATCH_PATHS } from "../src/archive-watch.ts";
import { CZ_ONLY_HOSTS } from "../src/cz-only-hosts.ts";
import {
  branchFor,
  canReplace,
  HISTORY_FORMAT,
  needsFullRun,
  nextRunState,
  OPS_ISSUE_TITLE,
  OPS_STATE_VAR,
  opsTrailers,
  PARITY_TESTS,
  parseOutputs,
  parseRunState,
  prBody,
  REFRESH_OUTPUTS,
  renderOpsIssue,
  type OpsFindings,
} from "../src/ops-cz.ts";
import {
  acquireLock,
  createSteps,
  failLines,
  failureTail,
  StepError,
  TAIL_CHARS,
} from "../src/ops-steps.ts";
import { REUSE_PATHS } from "../src/stale-reuse.ts";

const REPO = "SheVyY/t1d-cz-data";
const ASSIGNEE = "SheVyY";
// A folder the probe reads anyway; any answer proves the network reaches ÚZIS.
const CZ_CHECK_URL = "https://datanzis.uzis.gov.cz/data/NR-01-NRPZS/NR-01-06/";
const KEEP_LOGS = 30;

const { values: flags } = parseArgs({
  options: { full: { type: "boolean" }, "dry-run": { type: "boolean" }, ref: { type: "string" } },
});
const DRY = flags["dry-run"] === true;
// A data PR must sit on main alone, so another branch's code is only ever tried in a dry run.
const REF = flags.ref ?? "origin/main";

const steps = createSteps();
const { note, sh, must, step } = steps;
// Fixed arguments as one string; values that may hold spaces are passed apart.
const words = (text: string) => text.split(" ");
const readIf = async (file: string) => (existsSync(file) ? readFile(file, "utf8") : null);

/** The main checkout: worktrees, the lock and the logs live in its `.local/`. */
async function repoRoot(): Promise<string> {
  const r = await sh("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], ".");
  if (r.code !== 0) throw new Error("ops:cz běží jen uvnitř repozitáře t1d-cz-data.");
  return path.dirname(r.out.trim());
}

/** Stops early, before anything changes, when this machine cannot do the run. */
async function preflight(root: string) {
  try {
    const res = await fetch(CZ_CHECK_URL, { method: "HEAD", signal: AbortSignal.timeout(15_000) });
    if (res.status >= 500) throw new Error(`HTTP ${res.status}`);
  } catch (err) {
    throw new Error(
      `ÚZIS z této sítě neodpovídá (${err instanceof Error ? err.message : err}). Běh potřebuje připojení v Česku.`
    );
  }
  const uv = await sh("uv", ["--version"], root).catch(() => null);
  if (uv?.code !== 0) {
    throw new Error(
      "Chybí uv, bez něj nejde přepočítat data nezávisle. Nainstalovat: brew install uv"
    );
  }
  const push = await sh("gh", ["api", `repos/${REPO}`, "--jq", ".permissions.push"], root);
  if (push.out.trim() !== "true") {
    throw new Error("gh není přihlášené s právem zápisu do repozitáře. Spustit: gh auth login");
  }
  const email = (await sh("git", ["config", "user.email"], root)).out.trim();
  if (!email.endsWith("@users.noreply.github.com")) {
    throw new Error(
      "Commit by nesl soukromý e-mail. Nastavit v repozitáři: git config user.email <id>+<login>@users.noreply.github.com"
    );
  }
}

/** A clean checkout of origin/main; ignored files (node_modules, .local/raw) survive between runs. */
async function prepareWorktree(root: string, wt: string) {
  const s = "Připravit pracovní kopii";
  await must(s, "git", ["fetch", "--quiet", "origin", "main"], root);
  if (!existsSync(wt)) {
    await must(s, "git", ["worktree", "add", "--detach", wt, REF], root);
  } else {
    await must(s, "git", ["checkout", "--detach", "--force", REF], wt);
    await must(s, "git", ["clean", "-fd"], wt);
  }
  // Ignored by git, so a fresh checkout lacks it, and the first probe writes its output there.
  await mkdir(path.join(wt, ".local"), { recursive: true });
  await must("Nainstalovat závislosti", "pnpm", ["install", "--frozen-lockfile"], wt);
}

/** Playwright for the OG cards, pinned in .github/playwright.env as on GitHub. */
async function playwright(root: string, wt: string): Promise<string> {
  const env = await readFile(path.join(wt, ".github", "playwright.env"), "utf8");
  const version = /^PLAYWRIGHT_VERSION=(\S+)$/m.exec(env)?.[1];
  if (!version) throw new Error("V .github/playwright.env chybí PLAYWRIGHT_VERSION.");
  const dir = path.join(root, ".local", "pw");
  const pkg = path.join(dir, "node_modules", "playwright", "package.json");
  const have = existsSync(pkg)
    ? (JSON.parse(await readFile(pkg, "utf8")) as { version: string })
    : null;
  if (have?.version !== version) {
    await mkdir(dir, { recursive: true });
    const args = [
      "--prefix",
      dir,
      "install",
      "--no-save",
      "--ignore-scripts",
      `playwright@${version}`,
    ];
    await must("Připravit Playwright", "npm", args, wt);
  }
  await must(
    "Připravit Playwright",
    path.join(dir, "node_modules", ".bin", "playwright"),
    ["install", "chromium"],
    wt
  );
  return path.join(dir, "node_modules", "playwright");
}

/** The fact check for the Czech-only hosts only; GitHub checks everything else. */
async function verifyFacts(wt: string): Promise<NonNullable<OpsFindings["verify"]>> {
  const r = await sh("node", ["scripts/verify-sources.ts"], wt, {
    VERIFY_ONLY_HOSTS: CZ_ONLY_HOSTS.join(","),
  });
  const failures = failLines(r.out);
  // FAIL lines are findings for the issue; an exit without any means the check itself broke.
  if (r.code !== 0 && failures.length === 0) {
    throw new StepError("Ověřit fakta ÚZIS", r.out.slice(-TAIL_CHARS));
  }
  return { failures, warnings: await readIf(path.join(wt, ".local", "verify-warnings.md")) };
}

/** The open data PRs of this repository, newest first. */
async function openDataPrs(s: string, wt: string) {
  const query = `pr list --repo ${REPO} --state open --label data-refresh --json headRefName,isCrossRepository`;
  const list = JSON.parse(await must(s, "gh", words(query), wt)) as {
    headRefName: string;
    isCrossRepository: boolean;
  }[];
  return list.filter((p) => !p.isCrossRepository).map((p) => p.headRefName);
}

/**
 * Whether the last verified files may stand in for the servers that do not answer, by the same rules
 * as on GitHub (scripts/check-reuse.ts). An open data PR may hold newer files, so they are compared too.
 */
async function canReuse(wt: string, downHosts: string, outFile: string): Promise<boolean> {
  const s = "Ověřit uložené soubory nedostupného serveru";
  const published = path.join(wt, REUSE_PATHS.openPr);
  await rm(published, { force: true });
  const branch = (await openDataPrs(s, wt)).find((b) => b.startsWith("data/refresh-"));
  if (branch) {
    await must(s, "git", ["fetch", "--quiet", "origin", branch], wt);
    const file = "FETCH_HEAD:data/processed/provenance.json";
    await writeFile(published, await must(s, "git", ["show", file], wt));
  }
  await rm(outFile, { force: true });
  await must(s, "node", ["scripts/check-reuse.ts"], wt, {
    UNREACHABLE_HOSTS: downHosts,
    GITHUB_OUTPUT: outFile,
  });
  return parseOutputs((await readIf(outFile)) ?? "").ready === "true";
}

/** Commits the refresh and opens or updates the PR. Returns the branch a person changed, if any. */
async function publish(wt: string, body: string, draft: boolean, stale: boolean, now: Date) {
  const s = "Otevřít datové PR";
  await must(s, "git", ["add", "--", ...REFRESH_OUTPUTS], wt);
  if ((await sh("git", ["diff", "--cached", "--quiet"], wt)).code === 0) {
    note("  žádná změna souborů k zapsání");
    return null;
  }
  const openPr = (await openDataPrs(s, wt)).find((b) => b.endsWith("-cz"));
  const branch = openPr ?? branchFor(now);
  if (openPr) {
    await must(s, "git", ["fetch", "--quiet", "origin", openPr], wt);
    const history = await must(
      s,
      "git",
      ["log", `--format=${HISTORY_FORMAT}`, `origin/main..origin/${openPr}`],
      wt
    );
    if (!canReplace(history)) return openPr;
  }
  const date = now.toISOString().slice(0, 10);
  const subject = `data: aktualizace ze zdrojů ÚZIS, ČSÚ, VZP a SÚKL (${date})`;
  const tree = (await must(s, "git", ["write-tree"], wt)).trim();
  await must(s, "git", ["commit", "--quiet", "-m", subject, "-m", opsTrailers(tree)], wt);
  const bodyFile = path.join(wt, ".local", "ops-cz-pr.md");
  await writeFile(bodyFile, body);
  // No pre-push hook: it runs the hand-written number tests too, so a draft with a drift could never
  // leave. The gate above ran everything else and CI runs it all again on the PR. HEAD stays detached,
  // so no local branch is left behind for a later push to bring back.
  const target = `HEAD:refs/heads/${branch}`;
  const push = ["push", "--no-verify", "--force-with-lease", "origin", target];
  await must("Odeslat větev", "git", push, wt);
  if (openPr) {
    await must(s, "gh", ["pr", "edit", branch, "--repo", REPO, "--body-file", bodyFile], wt);
    // The state follows the newest data: a drift makes it a draft again, a fixed text makes it ready.
    const ready = words(`pr ready ${branch} --repo ${REPO}`);
    await must(s, "gh", draft ? [...ready, "--undo"] : ready, wt);
    note(`  aktualizováno PR na větvi ${branch}`);
  } else {
    const title = `data: aktualizace českých T1D dat (${date})`;
    const fixed = `pr create --repo ${REPO} --base main --head ${branch} --label data-refresh --assignee ${ASSIGNEE}`;
    const args = [...words(fixed), "--title", title, "--body-file", bodyFile];
    note(`  ${(await must(s, "gh", draft ? [...args, "--draft"] : args, wt)).trim()}`);
  }
  if (stale) {
    const label = words(`label create stale-source --repo ${REPO} --force --color fbca04`);
    const about = ["--description", "Zdroj neověřen, server neodpovídal"];
    await must(s, "gh", [...label, ...about], wt);
  }
  const change = stale ? "--add-label" : "--remove-label";
  const edit = words(`pr edit ${branch} --repo ${REPO} ${change} stale-source`);
  const labelled = await sh("gh", edit, wt);
  // Removing a label that does not exist yet fails, and then there is nothing to remove.
  if (stale && labelled.code !== 0) throw new StepError(s, failureTail(labelled.out));
  return null;
}

/** Probe, refresh, checks and PR, mirroring refresh-data.yml. Returns whether data were rebuilt. */
async function refresh(root: string, wt: string, full: boolean, findings: OpsFindings, now: Date) {
  const outFile = path.join(wt, ".local", "ops-cz-output.txt");
  await rm(outFile, { force: true });
  await rm(path.join(wt, WATCH_PATHS.markdown), { force: true });
  const probe = await step("Zkontrolovat zdroje", async () => {
    await must("Zkontrolovat zdroje", "node", ["scripts/probe-sources.ts"], wt, {
      FULL_REFRESH: String(full),
      GITHUB_OUTPUT: outFile,
      PROBE_REPORT_HOSTS: CZ_ONLY_HOSTS.join(","),
    });
    return parseOutputs(await readFile(outFile, "utf8"));
  });
  const downHosts = probe.refresh_mode === "stale" ? (probe.down_hosts ?? "") : "";
  const reuse =
    downHosts !== "" &&
    (await step("Ověřit uložené soubory nedostupného serveru", () =>
      canReuse(wt, downHosts, outFile)
    ));
  // Read after the reuse check: it adds the changes that have waited for more than a week.
  findings.watch = await readIf(path.join(wt, WATCH_PATHS.markdown));
  if (probe.refresh_mode !== "run" && !reuse) {
    note(`  obnova neproběhne (režim ${probe.refresh_mode})`);
    return false;
  }
  const module = await step("Připravit Playwright", () => playwright(root, wt));
  const force = flags.full ? "all" : full ? "monthly" : "";
  const ids = probe.changed_ids ?? "";
  await step("Stáhnout změněné zdroje a přepočítat data", () =>
    must("Stáhnout změněné zdroje a přepočítat data", "pnpm", ["refresh"], wt, {
      FETCH_FORCE: force && ids ? `${force},${ids}` : force || ids,
      PLAYWRIGHT_MODULE: module,
      FETCH_UNREACHABLE_HOSTS: downHosts,
    })
  );
  await step("Ověřit data, typy a formátování", async () => {
    const gate = "Ověřit data, typy a formátování";
    await must(gate, "pnpm", ["format"], wt);
    const tests: string[] = [];
    for await (const f of glob("tests/**/*.test.ts", { cwd: wt })) {
      if (!PARITY_TESTS.includes(f)) tests.push(f);
    }
    await must(gate, "node", ["--test", ...tests.sort()], wt);
    await must(gate, "pnpm", ["check-types"], wt);
    await must(gate, "pnpm", ["exec", "prettier", "--check", "."], wt);
  });
  // A second implementation must agree on every number before a person sees the PR.
  await step("Nezávisle přepočítat každé číslo", () =>
    must("Nezávisle přepočítat každé číslo", "pnpm", ["audit:cells", "--self-test"], wt)
  );
  const parity = await step("Ověřit čísla v ručních textech", () =>
    sh("node", ["--test", ...PARITY_TESTS], wt)
  );
  await rm(outFile, { force: true });
  await step("Napsat popis změn", () =>
    must("Napsat popis změn", "node", ["scripts/refresh-summary.ts", "refresh-body.md"], wt, {
      GITHUB_OUTPUT: outFile,
      STALE_HOSTS: downHosts,
    })
  );
  const summary = parseOutputs(await readFile(outFile, "utf8"));
  if (summary.has_diff !== "true") {
    note("  data se věcně nezměnila, PR není potřeba");
    return true;
  }
  const drift = parity.code === 0 ? null : parity.out;
  const body = prBody((await readIf(path.join(wt, "refresh-body.md"))) ?? "", drift);
  await rm(path.join(wt, "refresh-body.md"), { force: true });
  if (DRY) {
    note("  --dry-run: PR se neotevírá");
    return true;
  }
  findings.keptBranch = await step("Otevřít datové PR", () =>
    publish(
      wt,
      body,
      drift !== null || summary.needs_review === "true",
      (summary.stale_sources ?? "0") !== "0",
      now
    )
  );
  return true;
}

/** Opens, rewrites or closes the one ops:cz issue. */
async function report(root: string, body: string | null) {
  const s = "Nahlásit výsledek";
  const query = `issue list --repo ${REPO} --state open --label data-refresh --json number,title`;
  const list = await must(s, "gh", words(query), root);
  const existing = (JSON.parse(list) as { number: number; title: string }[]).find(
    (i) => i.title === OPS_ISSUE_TITLE
  );
  if (!body) {
    if (existing) {
      const close = words(`issue close ${existing.number} --repo ${REPO}`);
      await must(s, "gh", [...close, "--comment", "Běh z české sítě už nic nehlásí."], root);
    }
    return;
  }
  const file = path.join(root, ".local", "ops-cz-issue.md");
  await writeFile(file, body);
  const args = existing
    ? [...words(`issue edit ${existing.number} --repo ${REPO}`), "--body-file", file]
    : [
        ...words(`issue create --repo ${REPO} --label data-refresh --assignee ${ASSIGNEE}`),
        ...["--title", OPS_ISSUE_TITLE, "--body-file", file],
      ];
  const out = (await must(s, "gh", args, root)).trim();
  note(`  issue: ${out || `#${existing?.number}`}`);
}

async function pruneLogs(dir: string) {
  const files = (await readdir(dir)).filter((f) => f.endsWith(".log")).sort();
  await Promise.all(files.slice(0, -KEEP_LOGS).map((f) => rm(path.join(dir, f))));
}

async function main(): Promise<number> {
  if (flags.ref && !DRY)
    throw new Error("--ref jde jen s --dry-run: datové PR stojí vždy na main.");
  const root = await repoRoot();
  const wt = path.join(root, ".local", "worktrees", "cz-run");
  const logDir = path.join(root, ".local", "ops-cz");
  await mkdir(logDir, { recursive: true });
  const now = new Date();
  const logFile = path.join(logDir, `${now.toISOString().replaceAll(":", "-")}.log`);
  const log = createWriteStream(logFile);
  steps.attach(log);
  const releaseLock = await acquireLock(path.join(root, ".local", "ops-cz.lock"));
  try {
    await preflight(root);
    const state = await sh("gh", ["variable", "get", OPS_STATE_VAR, "--repo", REPO], root);
    const prev = parseRunState(state.code === 0 ? state.out : undefined);
    const full = flags.full === true || needsFullRun(prev, now);
    note(
      `ops:cz ${full ? "s plnou obnovou" : "s kontrolou změn"}${DRY ? ", --dry-run" : ""}. Záznam: ${logFile}`
    );
    const findings: OpsFindings = {};
    let refreshed = false;
    try {
      await step("Připravit pracovní kopii", () => prepareWorktree(root, wt));
      findings.verify = await step("Ověřit fakta ÚZIS", () => verifyFacts(wt));
      refreshed = await refresh(root, wt, full, findings, now);
    } catch (err) {
      if (!(err instanceof StepError)) throw err;
      findings.failure = { step: err.step, tail: err.tail };
      note(`✖ ${err.step}, podrobnosti v ${logFile}`);
    }
    const body = renderOpsIssue(findings);
    if (DRY) {
      note(body ? `\n--dry-run, issue by znělo:\n\n${body}` : "\n--dry-run: nic k nahlášení");
      return findings.failure ? 1 : 0;
    }
    await step("Nahlásit výsledek", () => report(root, body));
    if (findings.failure) return 1;
    const next = nextRunState(prev, {
      now,
      full,
      // Data left unpushed beside a person's commit must not count as this month's refresh.
      refreshed: refreshed && !findings.keptBranch,
      runner: process.env.OPS_CZ_RUNNER ?? "local",
    });
    await must(
      "Zapsat stav běhu",
      "gh",
      ["variable", "set", OPS_STATE_VAR, "--repo", REPO, "--body", JSON.stringify(next)],
      root
    );
    note(`Hotovo. Plná obnova za ${next.lastFull ?? "žádný měsíc"}.`);
    return 0;
  } finally {
    await releaseLock();
    await pruneLogs(logDir);
    log.end();
  }
}

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((err) => {
    console.error(`✖ ${err instanceof Error ? err.message : String(err)}`);
    process.exitCode = 2;
  });
