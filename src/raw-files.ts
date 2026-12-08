// Chooses the raw input files of a register that ships as several files (live file plus frozen
// archives). A local archive can be a byte-identical copy of the live file (for example
// `uzis-nr-04-68-2025.csv.gz` saved before ÚZIS drops 2025 from the live file); streaming both
// would count every input row twice, so identical content is read once.
import { access } from "node:fs/promises";
import path from "node:path";
import { sha256File } from "./safe-fetch.ts";

async function exists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

/**
 * Returns the existing files from `candidates` in the given order, dropping every file whose
 * SHA-256 equals an earlier one. `hashFile` is injectable for tests.
 */
export async function existingDistinctFiles(
  candidates: readonly string[],
  hashFile: (filePath: string) => Promise<string> = sha256File
): Promise<string[]> {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const filePath of candidates) {
    if (!(await exists(filePath))) continue;
    const hash = await hashFile(filePath);
    if (seen.has(hash)) continue;
    seen.add(hash);
    out.push(filePath);
  }
  return out;
}

/**
 * Loads an optional raw source, or returns `empty` when its file is absent. A missing file
 * empties every table built from it, so the skip is reported instead of silent; `warn` is
 * injectable for tests.
 */
export async function loadOptionalSource<T>(
  filePath: string,
  label: string,
  load: (filePath: string) => Promise<T>,
  empty: T,
  warn: (message: string) => void = console.warn
): Promise<T> {
  if (await exists(filePath)) return load(filePath);
  warn(
    `  VAROVÁNÍ: chybí ${path.basename(filePath)} (${label}), tabulky z tohoto zdroje zůstanou prázdné.`
  );
  return empty;
}
