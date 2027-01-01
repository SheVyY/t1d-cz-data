// Yearly totals of dispensed packages by region. The public Worker may use 10 ms of CPU per request,
// so it cannot read the monthly rows of all years; the Pages build adds them up once instead.
// Zero imports: the Pages build runs this without installing dependencies.

export const DISPENSING_TOTALS_TABLE = "sukl-insulin-dispensing-by-region";

export type DispensingRow = Record<string, unknown> & {
  year: number;
  region_code: string;
  region_name: string;
};

/** One insulin group (or glucagon form) in one region and year. */
export type DispensingTotal = {
  year: number;
  region_code: string;
  region_name: string;
  group: string;
  /** Null when every cell is hidden: a zero would claim that nothing was dispensed. */
  packages: number | null;
  rows_suppressed: number;
  residents: number | null;
};

/** Adds up the published cells and counts the hidden ones, which are never in the sum. */
export function dispensingTotals(rows: readonly DispensingRow[]): DispensingTotal[] {
  const totals = new Map<string, DispensingTotal>();
  for (const row of rows) {
    const group = String(row["insulin_group"] ?? row["form"] ?? "");
    const key = `${row.year}|${row.region_code}|${group}`;
    let total = totals.get(key);
    if (!total) {
      const { year, region_code, region_name } = row;
      const residents = typeof row["pop_total"] === "number" ? row["pop_total"] : null;
      total = {
        year,
        region_code,
        region_name,
        group,
        packages: null,
        rows_suppressed: 0,
        residents,
      };
      totals.set(key, total);
    }
    if (typeof row["packages"] === "number") {
      total.packages = (total.packages ?? 0) + row["packages"];
    } else total.rows_suppressed += 1;
  }
  return [...totals.values()];
}
