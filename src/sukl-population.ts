// Adds the ČSÚ mid-year population to the two SÚKL dispensing tables, so packages per inhabitant
// can be computed from one file. Kraje differ in size up to five times, raw counts do not compare.
import type { CsuAreaPop } from "./csu-population.ts";

export type WithPopulation<T> = T & { pop_total: number | null };

/** Null for a year ČSÚ has not published yet; an older year is never used in its place. */
export function withPopulation<T extends { year: number; region_code: string }>(
  rows: readonly T[],
  byYearArea: ReadonlyMap<string, Pick<CsuAreaPop, "pop_total">>
): WithPopulation<T>[] {
  return rows.map((row) => {
    const pop = byYearArea.get(`${row.year}|${row.region_code}`)?.pop_total ?? 0;
    return { ...row, pop_total: pop > 0 ? pop : null };
  });
}
