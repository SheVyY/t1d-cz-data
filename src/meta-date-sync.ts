// The snapshot date line (`#meta-date`) is written into every page by `pnpm sync:docs`, so it is
// readable without scripts and source-provenance.mjs only confirms the same text. Replacing a longer
// placeholder after load shrank the header and moved the whole page (the largest layout shift on
// the subpages).
import { readdir } from "node:fs/promises";
import path from "node:path";

export type PageLang = "cs" | "en";

const META_DATE_RE = /(<span id="meta-date"\s*>)([\s\S]*?)(<\/span\s*>)/;

/** Same wording as source-provenance.mjs writes from provenance.json; both must stay identical. */
export function snapshotLabel(generatedAt: string, lang: PageLang): string {
  const day = generatedAt.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error(`Invalid generatedAt: ${generatedAt}`);
  return lang === "en" ? `Data snapshot: ${day}` : `Data k: ${day}`;
}

export function pageLang(relPath: string): PageLang {
  return relPath.split(/[\\/]/).includes("en") ? "en" : "cs";
}

/** The text inside `#meta-date`, or null when the page has no such line. */
export function readMetaDate(html: string): string | null {
  const m = META_DATE_RE.exec(html);
  return m ? (m[2] ?? "").trim() : null;
}

export function syncMetaDate(html: string, generatedAt: string, lang: PageLang): string {
  return html.replace(
    META_DATE_RE,
    (_all, open: string, _text: string, close: string) =>
      `${open}${snapshotLabel(generatedAt, lang)}${close}`
  );
}

/** Every HTML page under `docs/`, as repo-relative paths with forward slashes. */
export async function listDocsHtml(rootDir: string): Promise<string[]> {
  const entries = await readdir(path.join(rootDir, "docs"), { recursive: true });
  return entries
    .filter((rel) => rel.endsWith(".html"))
    .map((rel) => `docs/${rel.split(path.sep).join("/")}`)
    .sort();
}
