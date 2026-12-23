// Own copies of the browser chart libraries in docs/vendor/, taken from node_modules.
// Why: live charts then work where public CDNs are blocked and no visitor address leaves our host.
// The versions, SRI hashes and licence notices are all derived here, so they cannot drift apart.
import { createHash } from "node:crypto";
import { readdir, readFile, realpath } from "node:fs/promises";
import path from "node:path";

export const CHART_LIBRARIES = ["vega", "vega-interpreter", "vega-lite", "vega-embed"] as const;
export const VENDOR_DIR = "docs/vendor";
export const CHART_PAGES = ["docs/index.html", "docs/en/index.html"] as const;

interface PackageJson {
  version: string;
  license?: string;
  dependencies?: Record<string, string>;
}

async function packageDir(fromDir: string, name: string): Promise<string> {
  // pnpm keeps a package's dependencies next to its real location, so walk up from there.
  for (let dir = fromDir; ; dir = path.dirname(dir)) {
    try {
      return await realpath(path.join(dir, "node_modules", name));
    } catch {
      if (dir === path.dirname(dir)) throw new Error(`Balíček ${name} není nainstalovaný`);
    }
  }
}

async function readPackage(dir: string): Promise<PackageJson> {
  return JSON.parse(await readFile(path.join(dir, "package.json"), "utf8")) as PackageJson;
}

// The minified builds inline their dependencies (d3, topojson and others), whose BSD, ISC and MIT
// terms require the notice to travel with the copy. Listing the whole runtime tree errs on the side
// of naming more. Transitive versions are left out so that a patch bump does not rewrite the file.
async function licenceNotices(rootDir: string): Promise<string> {
  const seen = new Set<string>();
  const byText = new Map<string, string[]>();

  async function visit(fromDir: string, name: string): Promise<void> {
    if (seen.has(name) || name.startsWith("@types/")) return;
    seen.add(name);
    const dir = await packageDir(fromDir, name);
    const pkg = await readPackage(dir);
    const file = (await readdir(dir)).sort().find((f) => /^(licen[cs]e|copying)/i.test(f));
    const text = file
      ? (await readFile(path.join(dir, file), "utf8")).replace(/\r\n/g, "\n").trim()
      : `${pkg.license ?? "unknown"} (the package ships no licence file)`;
    byText.set(text, [...(byText.get(text) ?? []), name]);
    for (const dep of Object.keys(pkg.dependencies ?? {}).sort()) await visit(dir, dep);
  }

  for (const name of CHART_LIBRARIES) await visit(rootDir, name);

  const blocks = [...byText]
    .map(([text, names]) => ({ names: names.sort().join(", "), text }))
    .sort((a, b) => (a.names < b.names ? -1 : 1))
    .map(({ names, text }) => `${"=".repeat(80)}\n${names}\n${"=".repeat(80)}\n\n${text}\n`);
  return `Third-party software bundled in the files of this folder.\n\n${blocks.join("\n")}`;
}

/** Every file that should exist in docs/vendor/ and every chart page pointing at those files. */
export async function planVendoredCharts(
  rootDir: string
): Promise<{ files: Map<string, Buffer>; pages: Map<string, string> }> {
  const files = new Map<string, Buffer>();
  const scripts: Array<{ name: string; file: string; integrity: string }> = [];
  for (const name of CHART_LIBRARIES) {
    const dir = await packageDir(rootDir, name);
    const bytes = await readFile(path.join(dir, "build", `${name}.min.js`));
    // The version is part of the name: Pages caches for 10 minutes and SRI rejects a stale copy.
    const file = `${name}-${(await readPackage(dir)).version}.min.js`;
    files.set(file, bytes);
    const integrity = `sha384-${createHash("sha384").update(bytes).digest("base64")}`;
    scripts.push({ name, file, integrity });
  }
  files.set("LICENSES.txt", Buffer.from(await licenceNotices(rootDir)));

  const pages = new Map<string, string>();
  for (const page of CHART_PAGES) {
    let html = await readFile(path.join(rootDir, page), "utf8");
    for (const { name, file, integrity } of scripts) {
      const tag = new RegExp(
        `(src="[./]*vendor/)${name}-\\d+\\.\\d+\\.\\d+\\.min\\.js("\\s+integrity=")[^"]*`
      );
      if (!tag.test(html)) throw new Error(`${page}: chybí <script> pro ${name}`);
      html = html.replace(tag, `$1${file}$2${integrity}`);
    }
    pages.set(page, html);
  }
  return { files, pages };
}
