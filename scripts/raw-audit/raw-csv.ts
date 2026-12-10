// CSV reading shared by the two raw audits (`pnpm audit:raw`). Must import nothing from `src/`:
// the audits are an independent second implementation, so a parser bug in the build cannot hide here.
import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";
import { createGunzip } from "node:zlib";

/** Quote-aware CSV splitter; `""` inside a quoted cell is one literal quote. */
export function parseCsvRow(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (ch === '"') {
      if (q && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else q = !q;
    } else if (ch === "," && !q) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

/** Streams a gzipped CSV and calls `onRow` with each data row and the header index. */
export async function streamGzCsv(
  filePath: string,
  onRow: (cells: string[], idx: Map<string, number>) => void
): Promise<number> {
  const rl = createInterface({
    input: createReadStream(filePath).pipe(createGunzip()),
    crlfDelay: Infinity,
  });
  let hMap: Map<string, number> | null = null;
  let rows = 0;
  for await (const line of rl) {
    if (!line) continue;
    const cells = parseCsvRow(line);
    if (!hMap) {
      hMap = new Map(cells.map((h, i) => [h.replace(/^\uFEFF/, "").trim(), i]));
      continue;
    }
    rows += 1;
    onRow(cells, hMap);
  }
  return rows;
}
