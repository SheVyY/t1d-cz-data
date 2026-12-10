// Which sources the workbook cover lists, and how it dates them. Why: the overview workbook has
// 16 tables, so listing every source of the full dataset tells a reader nothing about its sheets.
import { archiveIds } from "./source-family.ts";
import type { DatasetSpec } from "./standards.ts";

/**
 * Ids of `sourceIds` the given tables use, in their original order. A table that names a register
 * (`sukl-erecept-vydej`) uses its yearly archives too (`sukl-erecept-vydej-2024`). With no tables
 * (a cover built without a table of contents) every source stays.
 */
export function coverSourceIds(
  sourceIds: readonly string[],
  specs: readonly Pick<DatasetSpec, "sourceIds">[]
): string[] {
  if (specs.length === 0) return [...sourceIds];
  const named = new Set(specs.flatMap((s) => s.sourceIds));
  return sourceIds.filter(
    (id) => named.has(id) || [...named].some((base) => archiveIds([id], base).length > 0)
  );
}

/**
 * A source's last change as `YYYY-MM-DD`. Servers send `Thu, 22 Oct 2026 06:28:48 GMT`, which a
 * Czech reader parses slowly and Excel cannot sort. Unknown or unreadable values say so in Czech.
 */
export function coverDay(lastModified: string | null | undefined): string {
  if (!lastModified) return "neuvedeno";
  const time = Date.parse(lastModified);
  return Number.isNaN(time) ? lastModified : new Date(time).toISOString().slice(0, 10);
}
