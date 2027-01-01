import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cp, mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fingerprintPagesSite } from "../../src/pages-fingerprint.ts";

// Hooks in a linked worktree export GIT_DIR: inherited, it would point `git init` at the
// real repo and flip its shared config to bare. The temp repo gets a clean Git environment.
const NON_GIT_ENV = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_"))
);

function gitIn(dir: string, args: string[]): void {
  execFileSync("git", args, {
    cwd: dir,
    stdio: "ignore",
    env: {
      ...NON_GIT_ENV,
      GIT_AUTHOR_NAME: "Test",
      GIT_AUTHOR_EMAIL: "test@example.invalid",
      GIT_COMMITTER_NAME: "Test",
      GIT_COMMITTER_EMAIL: "test@example.invalid",
    },
  });
}

test("fingerprintPagesSite versions CSS, theme-init.js, JS, and ES module imports while preserving unhashed fallbacks", async () => {
  const tmp = await mkdtemp(path.join(os.tmpdir(), "t1d-pages-fp-"));
  try {
    const docsDir = path.join(tmp, "docs");
    const enDir = path.join(docsDir, "en");
    await mkdir(enDir, { recursive: true });
    await writeFile(path.join(docsDir, "styles.css"), "body { color: #16181d; }\n", "utf8");
    await writeFile(
      path.join(docsDir, "theme-init.js"),
      "document.documentElement.dataset.theme = 'light';\n",
      "utf8"
    );
    await writeFile(
      path.join(docsDir, "app.js"),
      'import { init } from "./mobile-shell.mjs";\ninit();\n',
      "utf8"
    );
    await writeFile(
      path.join(docsDir, "mobile-shell.mjs"),
      'export { pick } from "./picker-sheet.mjs";\nexport function init() {}\n',
      "utf8"
    );
    await writeFile(path.join(docsDir, "picker-sheet.mjs"), "export function pick() {}\n", "utf8");
    await writeFile(
      path.join(docsDir, "explorer-logic.d.mts"),
      "export const x: number;\n",
      "utf8"
    );
    await writeFile(
      path.join(docsDir, "index.html"),
      '<script src="./theme-init.js"></script><link rel="stylesheet" href="./styles.css" /><script type="module" src="./app.js"></script>',
      "utf8"
    );
    await writeFile(
      path.join(enDir, "index.html"),
      '<script src="../theme-init.js"></script><link rel="stylesheet" href="../styles.css" /><script type="module" src="../app.js"></script>',
      "utf8"
    );

    const res = await fingerprintPagesSite(tmp);
    assert.match(res.cssFile, /^styles\.[0-9a-f]{10}\.css$/);
    assert.match(res.themeInitFile, /^theme-init\.[0-9a-f]{10}\.js$/);
    assert.match(res.jsFile, /^app\.[0-9a-f]{10}\.js$/);
    assert.equal(res.prevCssFile, null);
    assert.equal(res.prevThemeInitFile, null);
    assert.equal(res.prevJsFile, null);
    assert.equal(res.htmlFilesUpdated, 2);

    // HTML references point to content-hashed files
    const csHtml = await readFile(path.join(docsDir, "index.html"), "utf8");
    const enHtml = await readFile(path.join(enDir, "index.html"), "utf8");
    assert.ok(csHtml.includes(`href="./${res.cssFile}"`));
    assert.ok(csHtml.includes(`src="./${res.themeInitFile}"`));
    assert.ok(csHtml.includes(`src="./${res.jsFile}"`));
    assert.ok(enHtml.includes(`href="../${res.cssFile}"`));
    assert.ok(enHtml.includes(`src="../${res.themeInitFile}"`));
    assert.ok(enHtml.includes(`src="../${res.jsFile}"`));

    // Fingerprinted JS rewrites both import and export-from statements
    const hashedApp = await readFile(path.join(docsDir, res.jsFile), "utf8");
    assert.ok(hashedApp.includes(`from "./mobile-shell.${res.jsHash}.mjs"`));
    const hashedShell = await readFile(
      path.join(docsDir, `mobile-shell.${res.jsHash}.mjs`),
      "utf8"
    );
    assert.ok(hashedShell.includes(`from "./picker-sheet.${res.jsHash}.mjs"`));

    // Unhashed originals stay untouched for backwards compatibility
    const origApp = await readFile(path.join(docsDir, "app.js"), "utf8");
    assert.ok(origApp.includes('from "./mobile-shell.mjs"'));
    assert.equal(
      await readFile(path.join(docsDir, "styles.css"), "utf8"),
      "body { color: #16181d; }\n"
    );
    assert.equal(
      await readFile(path.join(docsDir, "theme-init.js"), "utf8"),
      "document.documentElement.dataset.theme = 'light';\n"
    );
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
});

test("fingerprintPagesSite emits previous Git revision hashed CSS, theme-init.js, and JS for zero-404 Fastly drain", async () => {
  const repo = await mkdtemp(path.join(os.tmpdir(), "t1d-pages-git-"));
  const site = await mkdtemp(path.join(os.tmpdir(), "t1d-pages-site-"));
  try {
    await mkdir(path.join(repo, "docs"), { recursive: true });
    gitIn(repo, ["init", "-q"]);
    await writeFile(path.join(repo, "docs", "styles.css"), "body { color: #111; }\n", "utf8");
    await writeFile(path.join(repo, "docs", "theme-init.js"), "/* v1 */\n", "utf8");
    await writeFile(
      path.join(repo, "docs", "app.js"),
      'import { a } from "./helper.mjs";\nconsole.log(a);\n',
      "utf8"
    );
    await writeFile(path.join(repo, "docs", "helper.mjs"), "export const a = 1;\n", "utf8");
    gitIn(repo, ["add", "."]);
    gitIn(repo, ["commit", "-q", "-m", "v1"]);

    // Second revision updates CSS, theme-init.js, and JS
    await writeFile(path.join(repo, "docs", "styles.css"), "body { color: #222; }\n", "utf8");
    await writeFile(path.join(repo, "docs", "theme-init.js"), "/* v2 */\n", "utf8");
    await writeFile(
      path.join(repo, "docs", "app.js"),
      'import { a } from "./helper.mjs";\nconsole.log(a + 1);\n',
      "utf8"
    );
    gitIn(repo, ["add", "."]);
    gitIn(repo, ["commit", "-q", "-m", "v2"]);

    await mkdir(path.join(site, "docs"), { recursive: true });
    await writeFile(path.join(site, "docs", "styles.css"), "body { color: #222; }\n", "utf8");
    await writeFile(path.join(site, "docs", "theme-init.js"), "/* v2 */\n", "utf8");
    await writeFile(
      path.join(site, "docs", "app.js"),
      'import { a } from "./helper.mjs";\nconsole.log(a + 1);\n',
      "utf8"
    );
    await writeFile(path.join(site, "docs", "helper.mjs"), "export const a = 1;\n", "utf8");
    await writeFile(
      path.join(site, "docs", "index.html"),
      '<script src="./theme-init.js"></script><link rel="stylesheet" href="./styles.css" /><script type="module" src="./app.js"></script>',
      "utf8"
    );

    const res = await fingerprintPagesSite(site, { repoRoot: repo });
    assert.ok(res.prevCssFile && res.prevCssFile !== res.cssFile);
    assert.ok(res.prevThemeInitFile && res.prevThemeInitFile !== res.themeInitFile);
    assert.ok(res.prevJsFile && res.prevJsFile !== res.jsFile);
    assert.equal(
      await readFile(path.join(site, "docs", res.prevCssFile), "utf8"),
      "body { color: #111; }\n"
    );
    assert.equal(
      await readFile(path.join(site, "docs", res.prevThemeInitFile), "utf8"),
      "/* v1 */\n"
    );
    const prevJsHash = res.prevJsFile.replace(/^app\./, "").replace(/\.js$/, "");
    const prevApp = await readFile(path.join(site, "docs", res.prevJsFile), "utf8");
    assert.ok(prevApp.includes(`from "./helper.${prevJsHash}.mjs"`));
    assert.equal(
      await readFile(path.join(site, "docs", `helper.${prevJsHash}.mjs`), "utf8"),
      "export const a = 1;\n"
    );
  } finally {
    await rm(repo, { recursive: true, force: true });
    await rm(site, { recursive: true, force: true });
  }
});

test("fingerprintPagesSite rewrites all 10 real docs HTML pages cleanly", async () => {
  const tmp = await mkdtemp(path.join(os.tmpdir(), "t1d-pages-real-"));
  try {
    await cp(path.join(process.cwd(), "docs"), path.join(tmp, "docs"), { recursive: true });
    const res = await fingerprintPagesSite(tmp);
    assert.equal(res.htmlFilesUpdated, 10);
    for (const rel of [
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
    ]) {
      const html = await readFile(path.join(tmp, rel), "utf8");
      const prefix = rel.startsWith("docs/en/") ? "../" : "./";
      assert.ok(html.includes(`href="${prefix}${res.cssFile}"`), `${rel}: missing hashed CSS`);
      assert.ok(
        html.includes(`src="${prefix}${res.themeInitFile}"`),
        `${rel}: missing hashed theme-init.js`
      );
      assert.ok(html.includes(`src="${prefix}${res.jsFile}"`), `${rel}: missing hashed app.js`);
      assert.ok(
        !html.includes(`src="${prefix}theme-init.js"`),
        `${rel}: unhashed theme-init.js left`
      );
    }
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
});

test("fingerprintPagesSite rejects a staged site missing docs/app.js", async () => {
  const tmp = await mkdtemp(path.join(os.tmpdir(), "t1d-pages-missing-"));
  try {
    await mkdir(path.join(tmp, "docs"), { recursive: true });
    await writeFile(path.join(tmp, "docs", "styles.css"), "body {}\n", "utf8");
    await writeFile(path.join(tmp, "docs", "theme-init.js"), "\n", "utf8");
    await assert.rejects(() => fingerprintPagesSite(tmp), /Missing docs\/app\.js/);
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
});
