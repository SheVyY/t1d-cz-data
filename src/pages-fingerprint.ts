// Content-hash asset fingerprinting for GitHub Pages (_site/docs/).
// Why: GitHub Pages (Fastly) serves all files with `Cache-Control: max-age=600` and strips query
// strings from its edge cache key. Content-hashed filenames guarantee fresh HTML always loads
// matching CSS/JS immediately, while preserving unhashed originals plus the previous Git revision's
// hashed files prevents 404s for up to 10 minutes if an edge node still serves prior cached HTML.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const HASH_LEN = 10;
const RELATIVE_MJS_FROM_RE = /\bfrom\s+(["'])\.\/([a-z0-9-]+)\.mjs\1/g;

export interface FingerprintResult {
  cssHash: string;
  jsHash: string;
  themeInitHash: string;
  cssFile: string;
  jsFile: string;
  themeInitFile: string;
  prevCssFile: string | null;
  prevJsFile: string | null;
  prevThemeInitFile: string | null;
  htmlFilesUpdated: number;
}

export interface FingerprintOptions {
  repoRoot?: string;
}

function shortSha256(parts: ReadonlyArray<string | Buffer>): string {
  const hash = createHash("sha256");
  for (const part of parts) hash.update(part);
  return hash.digest("hex").slice(0, HASH_LEN);
}

function isRuntimeJsModule(name: string): boolean {
  return name === "app.js" || (name.endsWith(".mjs") && !name.endsWith(".d.mts"));
}

function withHashSuffix(filename: string, hash: string): string {
  const ext = path.extname(filename);
  const base = filename.slice(0, -ext.length);
  return `${base}.${hash}${ext}`;
}

function rewriteRelativeMjsImports(source: string, hash: string): string {
  return source.replace(RELATIVE_MJS_FROM_RE, `from $1./$2.${hash}.mjs$1`);
}

// repoRoot decides the repo: a hook in a linked worktree exports GIT_DIR, and inherited it
// would make Git read the real checkout instead of the folder asked for.
const CWD_GIT_ENV = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_"))
);

function runGit(repoRoot: string, args: string[]): string | null {
  try {
    return execFileSync("git", args, {
      cwd: repoRoot,
      env: CWD_GIT_ENV,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    return null;
  }
}

function loadPreviousGitFile(repoRoot: string, relPath: string): string | null {
  const commits = (runGit(repoRoot, ["log", "-n", "2", "--format=%H", "--", relPath]) ?? "")
    .trim()
    .split(/\r?\n/)
    .filter(Boolean);
  if (commits.length < 2) return null;
  return runGit(repoRoot, ["show", `${commits[1]}:${relPath}`]);
}

function loadPreviousGitJsBundle(repoRoot: string): Map<string, string> | null {
  const commits = (
    runGit(repoRoot, ["log", "-n", "2", "--format=%H", "--", "docs/app.js", "docs/*.mjs"]) ?? ""
  )
    .trim()
    .split(/\r?\n/)
    .filter(Boolean);
  if (commits.length < 2) return null;

  const prevCommit = commits[1]!;
  const listed = (runGit(repoRoot, ["ls-tree", "--name-only", `${prevCommit}:docs`]) ?? "")
    .trim()
    .split(/\r?\n/)
    .filter(isRuntimeJsModule)
    .sort();
  if (!listed.includes("app.js")) return null;

  const bundle = new Map<string, string>();
  for (const name of listed) {
    const content = runGit(repoRoot, ["show", `${prevCommit}:docs/${name}`]);
    if (content === null) return null;
    bundle.set(name, content);
  }
  return bundle;
}

function hashJsBundle(bundle: ReadonlyMap<string, string>): string {
  const keys = [...bundle.keys()].sort();
  const parts: string[] = [];
  for (const key of keys) {
    parts.push(`${key}\0`, bundle.get(key)!, "\0");
  }
  return shortSha256(parts);
}

async function writeHashedJsBundle(
  docsDir: string,
  bundle: ReadonlyMap<string, string>,
  hash: string
): Promise<void> {
  for (const [name, content] of bundle) {
    const rewritten = rewriteRelativeMjsImports(content, hash);
    await writeFile(path.join(docsDir, withHashSuffix(name, hash)), rewritten, "utf8");
  }
}

async function listDocsHtmlFiles(docsDir: string): Promise<string[]> {
  const out: string[] = [];
  for (const sub of ["", "en"]) {
    const dir = sub ? path.join(docsDir, sub) : docsDir;
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (entry.isFile() && entry.name.endsWith(".html")) {
        out.push(path.join(dir, entry.name));
      }
    }
  }
  return out.sort();
}

/**
 * Adds content-hashed CSS/JS assets inside a staged GitHub Pages `_site` directory and rewrites
 * HTML references in `_site/docs/**\/*.html` without modifying unhashed originals.
 */
export async function fingerprintPagesSite(
  siteDir: string,
  options: FingerprintOptions = {}
): Promise<FingerprintResult> {
  const docsDir = path.join(siteDir, "docs");
  const cssContent = await readFile(path.join(docsDir, "styles.css"), "utf8");
  const cssHash = shortSha256([cssContent]);
  const cssFile = withHashSuffix("styles.css", cssHash);
  await writeFile(path.join(docsDir, cssFile), cssContent, "utf8");

  const themeInitContent = await readFile(path.join(docsDir, "theme-init.js"), "utf8");
  const themeInitHash = shortSha256([themeInitContent]);
  const themeInitFile = withHashSuffix("theme-init.js", themeInitHash);
  await writeFile(path.join(docsDir, themeInitFile), themeInitContent, "utf8");

  const entries = (await readdir(docsDir, { withFileTypes: true }))
    .filter((e) => e.isFile() && isRuntimeJsModule(e.name))
    .map((e) => e.name)
    .sort();
  const jsBundle = new Map<string, string>();
  for (const name of entries) {
    jsBundle.set(name, await readFile(path.join(docsDir, name), "utf8"));
  }
  if (!jsBundle.has("app.js")) {
    throw new Error(`Missing docs/app.js in ${docsDir}`);
  }
  const jsHash = hashJsBundle(jsBundle);
  const jsFile = withHashSuffix("app.js", jsHash);
  await writeHashedJsBundle(docsDir, jsBundle, jsHash);

  let prevCssFile: string | null = null;
  let prevJsFile: string | null = null;
  let prevThemeInitFile: string | null = null;
  if (options.repoRoot) {
    const prevCss = loadPreviousGitFile(options.repoRoot, "docs/styles.css");
    if (prevCss !== null) {
      const prevCssHash = shortSha256([prevCss]);
      if (prevCssHash !== cssHash) {
        prevCssFile = withHashSuffix("styles.css", prevCssHash);
        await writeFile(path.join(docsDir, prevCssFile), prevCss, "utf8");
      }
    }
    const prevThemeInit = loadPreviousGitFile(options.repoRoot, "docs/theme-init.js");
    if (prevThemeInit !== null) {
      const prevThemeInitHash = shortSha256([prevThemeInit]);
      if (prevThemeInitHash !== themeInitHash) {
        prevThemeInitFile = withHashSuffix("theme-init.js", prevThemeInitHash);
        await writeFile(path.join(docsDir, prevThemeInitFile), prevThemeInit, "utf8");
      }
    }
    const prevJs = loadPreviousGitJsBundle(options.repoRoot);
    if (prevJs !== null) {
      const prevJsHash = hashJsBundle(prevJs);
      if (prevJsHash !== jsHash) {
        prevJsFile = withHashSuffix("app.js", prevJsHash);
        await writeHashedJsBundle(docsDir, prevJs, prevJsHash);
      }
    }
  }

  const htmlFiles = await listDocsHtmlFiles(docsDir);
  let htmlFilesUpdated = 0;
  for (const file of htmlFiles) {
    const original = await readFile(file, "utf8");
    const updated = original
      .replaceAll('href="./styles.css"', `href="./${cssFile}"`)
      .replaceAll('href="../styles.css"', `href="../${cssFile}"`)
      .replaceAll('src="./theme-init.js"', `src="./${themeInitFile}"`)
      .replaceAll('src="../theme-init.js"', `src="../${themeInitFile}"`)
      .replaceAll('src="./app.js"', `src="./${jsFile}"`)
      .replaceAll('src="../app.js"', `src="../${jsFile}"`);
    if (updated !== original) {
      await writeFile(file, updated, "utf8");
      htmlFilesUpdated += 1;
    }
  }

  return {
    cssHash,
    jsHash,
    themeInitHash,
    cssFile,
    jsFile,
    themeInitFile,
    prevCssFile,
    prevJsFile,
    prevThemeInitFile,
    htmlFilesUpdated,
  };
}
