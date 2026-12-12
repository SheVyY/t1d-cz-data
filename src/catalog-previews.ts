// Builds a compact single-file preview bundle (`docs/catalog-previews.json`) containing the first
// N rows and exact total row counts of every published dataset so metodika.html / en/methodology.html
// never has to download multi-megabyte full JSON files just to preview 15 rows.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { DATASET_SCHEMAS } from "./standards.ts";

export const CATALOG_PREVIEW_ROWS = 15;

export interface CatalogPreviewEntry {
  totalRows: number;
  rows: Record<string, unknown>[];
}

export interface CatalogPreviewsBundle {
  generatedAt: string | null;
  limit: number;
  tables: Record<string, CatalogPreviewEntry>;
}

export async function buildCatalogPreviewsBundle(
  rootDir: string,
  {
    limit = CATALOG_PREVIEW_ROWS,
    generatedAt = null,
  }: { limit?: number; generatedAt?: string | null } = {}
): Promise<CatalogPreviewsBundle> {
  const cap = Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : CATALOG_PREVIEW_ROWS;
  const sortedNames = DATASET_SCHEMAS.map((s) => s.name).sort();
  const tables: Record<string, CatalogPreviewEntry> = {};

  for (const name of sortedNames) {
    const raw = await readFile(path.join(rootDir, "data", "processed", `${name}.json`), "utf8");
    const parsed = JSON.parse(raw) as
      { rows?: Record<string, unknown>[] } | Record<string, unknown>[];
    const all = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.rows) ? parsed.rows : [];
    tables[name] = {
      totalRows: all.length,
      rows: all.slice(0, cap),
    };
  }

  return {
    generatedAt: generatedAt ? String(generatedAt).slice(0, 10) : null,
    limit: cap,
    tables,
  };
}
