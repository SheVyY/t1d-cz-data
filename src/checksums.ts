// One format for data/SHA256SUMS, shared by `pnpm export:standards` and `pnpm sync:docs`.
// Paths sort by UTF-16 code unit (as `LC_ALL=C sort`), never by locale, so the file
// comes out the same on every machine and no matter which script wrote it last.

/** Parses `<hash>  <path>` lines into a path -> hash map. */
export function parseChecksums(text: string): Map<string, string> {
  const byFile = new Map<string, string>();
  for (const line of text.split("\n")) {
    const idx = line.indexOf("  ");
    if (idx > 0) byFile.set(line.slice(idx + 2), line.slice(0, idx));
  }
  return byFile;
}

/** Renders a path -> hash map as SHA256SUMS text in a locale-independent order. */
export function renderChecksums(byFile: Map<string, string>): string {
  const files = [...byFile.keys()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return `${files.map((f) => `${byFile.get(f)}  ${f}`).join("\n")}\n`;
}
