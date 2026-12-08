// Registers that ship one live file plus frozen archives named by year (`<id>-2024`,
// `<id>-2010-2019`). Why: every January ÚZIS moves the oldest year out of the live file into an
// archive. Finding archives by name means a new year needs a catalogue entry, never a code change.
import { readdir } from "node:fs/promises";
import path from "node:path";
import type { ExpectedFormat } from "./safe-fetch.ts";

const ARCHIVE_SUFFIX = /^-(\d{4})(?:-(\d{4}))?$/;

/** Raw file extension and magic-byte check for each `format` value of `sources.json`. */
const RAW_FORMATS: Record<string, { ext: string; format: ExpectedFormat }> = {
  "csv.gz": { ext: ".csv.gz", format: "gzip" },
  csv: { ext: ".csv", format: "csv" },
  xlsx: { ext: ".xlsx", format: "xlsx" },
  "zip (CSV)": { ext: "", format: "zip" },
};

type Dated = { id: string; first: number; last: number };

function archiveYears(id: string, baseId: string): Dated | null {
  if (!id.startsWith(`${baseId}-`)) return null;
  const m = ARCHIVE_SUFFIX.exec(id.slice(baseId.length));
  if (!m) return null;
  const first = Number(m[1]);
  const last = Number(m[2] ?? m[1]);
  return last >= first ? { id, first, last } : null;
}

/** Archive ids of `baseId` among `ids` (`<baseId>-YYYY` or `<baseId>-YYYY-YYYY`), oldest first. */
export function archiveIds(ids: Iterable<string>, baseId: string): string[] {
  const found: Dated[] = [];
  for (const id of ids) {
    const dated = archiveYears(id, baseId);
    if (dated) found.push(dated);
  }
  return found.sort((a, b) => a.last - b.last || a.first - b.first).map((d) => d.id);
}

/**
 * Archive files of `baseId` present in `rawDir`, oldest first, as full paths. A missing folder
 * gives an empty list. `list` is injectable for tests.
 */
export async function archiveFiles(
  rawDir: string,
  baseId: string,
  list: (dir: string) => Promise<string[]> = (dir) => readdir(dir)
): Promise<string[]> {
  let names: string[];
  try {
    names = await list(rawDir);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw err;
  }
  const fileById = new Map<string, string>();
  for (const name of names.sort()) {
    const spec = Object.values(RAW_FORMATS).find((f) => f.ext !== "" && name.endsWith(f.ext));
    if (spec) fileById.set(name.slice(0, -spec.ext.length), name);
  }
  return archiveIds(fileById.keys(), baseId).map((id) => path.join(rawDir, fileById.get(id)!));
}

/**
 * Addresses of a register's archives and live file, oldest first or newest first, skipping ids
 * without an address. Why: table metadata must name every file its numbers come from.
 */
export function familyUrls(
  ids: Iterable<string>,
  baseId: string,
  urlOf: (id: string) => string,
  newestFirst = false
): string[] {
  const ordered = [...archiveIds(ids, baseId), baseId];
  if (newestFirst) ordered.reverse();
  return ordered.map(urlOf).filter(Boolean);
}

/**
 * Local file name and expected format of a catalogue source. SÚKL sources get an empty name
 * because they expand to one file per year (see `sukl-sources.ts`). An unknown format throws so a
 * new catalogue entry cannot be skipped silently.
 */
export function rawFileSpec(
  id: string,
  format: string
): { filename: string; format: ExpectedFormat } {
  const spec = RAW_FORMATS[format];
  if (!spec) throw new Error(`Zdroj ${id}: neznámý formát "${format}" v sources.json`);
  return { filename: spec.ext === "" ? "" : `${id}${spec.ext}`, format: spec.format };
}
