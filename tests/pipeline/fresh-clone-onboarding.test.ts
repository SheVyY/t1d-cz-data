// Clean-clone onboarding verification from zero:
// Simulates a brand-new contributor running `git clone` (tracked files only, ZERO .local/ cache),
// verifies 100% SHA256SUMS integrity, validates documented pnpm scripts, and runs offline tests
// plus TypeScript type-checking directly inside the isolated clone directory.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { lstatSync } from "node:fs";
import { access, copyFile, mkdir, mkdtemp, readFile, rm, symlink } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { sha256File } from "../../src/safe-fetch.ts";
import { DATASET_SCHEMAS } from "../../src/schemas.ts";

const ROOT = process.cwd();

function listCleanCloneFiles(): string[] {
  const present = execFileSync(
    "git",
    ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
    { cwd: ROOT, encoding: "utf8" }
  )
    .split("\0")
    .filter(Boolean);

  const deleted = new Set(
    execFileSync("git", ["ls-files", "-z", "--deleted"], { cwd: ROOT, encoding: "utf8" })
      .split("\0")
      .filter(Boolean)
  );

  return present.filter((rel) => {
    if (
      deleted.has(rel) ||
      rel === ".local" ||
      rel.startsWith(".local/") ||
      rel === "node_modules" ||
      rel.startsWith("node_modules/") ||
      rel === ".git" ||
      rel.startsWith(".git/")
    ) {
      return false;
    }
    // Skip worktree-local symlinks (e.g. symlinked caches or directories) that `git clone` would not create.
    try {
      return !lstatSync(path.join(ROOT, rel)).isSymbolicLink();
    } catch {
      return false;
    }
  });
}

test("fresh clone without .local/ passes SHA256SUMS, core offline tests, examples, and tsc from scratch", async () => {
  const cloneDir = await mkdtemp(path.join(os.tmpdir(), "t1d-cz-fresh-clone-"));
  try {
    const files = listCleanCloneFiles();
    assert.ok(files.length >= 150, `expected >= 150 tracked repo files, got ${files.length}`);

    // Copy tracked workspace files into the isolated clone (no .local/, no .git/).
    for (const rel of files) {
      const src = path.join(ROOT, rel);
      const dest = path.join(cloneDir, rel);
      await mkdir(path.dirname(dest), { recursive: true });
      await copyFile(src, dest);
    }

    // Reuse installed packages without network access; all data/code paths remain isolated in cloneDir.
    await symlink(
      path.join(ROOT, "node_modules"),
      path.join(cloneDir, "node_modules"),
      process.platform === "win32" ? "junction" : "dir"
    );

    // 1. Guarantee zero .local/ cache exists in the simulated fresh clone.
    await assert.rejects(
      access(path.join(cloneDir, ".local")),
      "fresh clone must not contain .local/ raw cache"
    );

    // 2. Verify every SHA256SUMS entry in the fresh clone matches its file byte-for-byte.
    const sumsRaw = await readFile(path.join(cloneDir, "data", "SHA256SUMS"), "utf8");
    const sumLines = sumsRaw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    assert.ok(sumLines.length >= 100, `expected >= 100 SHA256SUMS entries, got ${sumLines.length}`);

    for (const line of sumLines) {
      const match = line.match(/^([a-f0-9]{64})\s+(.+)$/);
      assert.ok(match, `malformed SHA256SUMS line in fresh clone: ${line}`);
      const [, expectedHash, relPath] = match;
      const actualHash = await sha256File(path.join(cloneDir, "data", relPath!));
      assert.equal(actualHash, expectedHash, `SHA-256 mismatch in fresh clone for data/${relPath}`);
    }

    // 3. Verify every dataset ships CSV, JSON, Parquet, CSVW, and DCAT-AP-CZ JSON-LD in the fresh clone.
    for (const spec of DATASET_SCHEMAS) {
      await access(path.join(cloneDir, "data", "processed", `${spec.name}.csv`));
      await access(path.join(cloneDir, "data", "processed", `${spec.name}.json`));
      await access(path.join(cloneDir, "data", "processed", `${spec.name}.csv-metadata.json`));
      await access(path.join(cloneDir, "data", "parquet", `${spec.name}.parquet`));
      await access(path.join(cloneDir, "data", "dcat", `${spec.name}.jsonld`));
    }

    // 4. Verify all documented `pnpm <script>` commands in README.md and CONTRIBUTING.md exist in package.json.
    const pkg = JSON.parse(await readFile(path.join(cloneDir, "package.json"), "utf8")) as {
      scripts: Record<string, string>;
    };
    const builtinPnpmCmds = new Set([
      "install",
      "i",
      "add",
      "remove",
      "audit",
      "exec",
      "dlx",
      "run",
      "up",
      "update",
      "outdated",
      "store",
    ]);
    for (const docName of ["README.md", "README.en.md", "CONTRIBUTING.md", "CONTRIBUTING.en.md"]) {
      const docText = await readFile(path.join(cloneDir, docName), "utf8");
      for (const m of docText.matchAll(/\bpnpm\s+([a-z][a-z0-9:_-]*)\b/g)) {
        const cmd = m[1]!;
        if (builtinPnpmCmds.has(cmd)) continue;
        assert.ok(
          cmd in pkg.scripts,
          `${docName} documents 'pnpm ${cmd}', which is missing from package.json scripts`
        );
      }
    }

    // 5. Run core offline test suites directly inside the zero-.local/ clone directory.
    const coreSuites = [
      "tests/standards/standards.test.ts",
      "tests/contracts/contracts.test.ts",
      "tests/contracts/contracts-website.test.ts",
      "tests/sdc/sdc-all-tables.test.ts",
      "tests/quality/data-quality.test.ts",
      "tests/standards/examples.test.ts",
      "tests/web/visualizations.test.ts",
      "tests/quality/integrity-and-parity.test.ts",
      "tests/sdc/sdc-adversarial.test.ts",
      "tests/web/docs-logic.test.ts",
    ];
    const testRun = spawnSync(process.execPath, ["--test", ...coreSuites], {
      cwd: cloneDir,
      encoding: "utf8",
      env: { ...process.env, NODE_NO_WARNINGS: "1" },
    });
    assert.equal(
      testRun.status,
      0,
      `fresh-clone offline test suite failed:\nSTDOUT:\n${testRun.stdout}\nSTDERR:\n${testRun.stderr}`
    );

    // 6. Run TypeScript typecheck directly inside the fresh clone.
    const tscBin = path.join(cloneDir, "node_modules", ".bin", "tsc");
    const tscRun = spawnSync(tscBin, ["--noEmit"], {
      cwd: cloneDir,
      encoding: "utf8",
    });
    assert.equal(
      tscRun.status,
      0,
      `fresh-clone tsc --noEmit failed:\nSTDOUT:\n${tscRun.stdout}\nSTDERR:\n${tscRun.stderr}`
    );
  } finally {
    await rm(cloneDir, { recursive: true, force: true });
  }
});
