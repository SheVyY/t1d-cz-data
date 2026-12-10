// Docs and skills quote repo files in backticks (`tests/sdc/sdc-all-tables.test.ts`). Link checks
// miss these, so a moved file left stale paths in LEGAL.md and the examples README. This guard
// fails as soon as a quoted path stops existing. Released changelog entries are dated history and
// stay as written, so only the [Unreleased] part of CHANGELOG.md is checked.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";

const ROOT = process.cwd();
const SKIP_DIRS = new Set(["node_modules", ".git", ".local", ".claude", "coverage"]);
const HISTORY_FILES = new Set(["DATA_CHANGELOG.md"]);
const QUOTED_PATH =
  /`(?:\.\.?\/)*((?:src|tests|scripts|examples|data|docs|workers|visualizations|reports|\.github|\.agents)\/[A-Za-z0-9_./-]+\.[a-z0-9]+)(?::\d+)?`/g;

async function markdownFiles(dir: string): Promise<string[]> {
  const out: string[] = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(e.name)) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...(await markdownFiles(full)));
    else if (e.name.endsWith(".md")) out.push(full);
  }
  return out;
}

/** The CHANGELOG text from `## [Unreleased]` up to the first released version. */
function unreleasedPart(changelog: string): string {
  const start = changelog.indexOf("## [Unreleased]");
  assert.ok(start >= 0, "CHANGELOG.md has no [Unreleased] section");
  const end = changelog.indexOf("\n## [", start + 1);
  return changelog.slice(start, end < 0 ? undefined : end);
}

/** Repo-relative paths quoted in backticks that do not exist on disk. */
function missingQuotedPaths(text: string, exists: (p: string) => boolean): string[] {
  const missing = new Set<string>();
  for (const m of text.matchAll(QUOTED_PATH)) {
    if (!exists(m[1]!)) missing.add(m[1]!);
  }
  return [...missing];
}

test("every repo path quoted in backticks in docs and skills exists", async () => {
  const problems: string[] = [];
  for (const file of await markdownFiles(ROOT)) {
    const rel = path.relative(ROOT, file);
    if (HISTORY_FILES.has(rel)) continue;
    let text = await readFile(file, "utf8");
    if (rel === "CHANGELOG.md") text = unreleasedPart(text);
    for (const p of missingQuotedPaths(text, (q) => existsSync(path.join(ROOT, q)))) {
      problems.push(`${rel}: ${p}`);
    }
  }
  assert.deepEqual(problems, [], `Stale file paths in docs:\n${problems.join("\n")}`);
});

test("the path check flags a moved file and ignores globs and line suffixes", () => {
  const exists = (p: string) => p === "tests/sdc/sdc-all-tables.test.ts";
  assert.deepEqual(
    missingQuotedPaths(
      "see `tests/sdc-all-tables.test.ts`, `tests/sdc/sdc-all-tables.test.ts:12` and `src/schemas-*.ts`",
      exists
    ),
    ["tests/sdc-all-tables.test.ts"]
  );
});
