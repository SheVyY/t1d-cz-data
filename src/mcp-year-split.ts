// Per-year parts of the largest tables, so the public MCP Worker never parses 2-4 MB at once:
// the Workers Free plan allows 10 ms of CPU per request. Pages builds the parts from the
// published JSON on every deploy, so they are not committed and cannot drift from it.
// Zero imports: the Pages build runs this without installing dependencies.

export const MCP_YEAR_SPLIT_TABLES: ReadonlySet<string> = new Set([
  "sukl-insulin-dispensing-by-region",
  "t1d-devices-e10",
  "t1d-devices-quarterly",
  "t1d-devices-by-age",
  "t1d-ndr-by-region-sex",
]);

export type YearSplitHeader = Record<string, unknown> & {
  availableYears: number[];
  monthsByYear?: Record<string, number>;
};

type TableDocument = Record<string, unknown> & { rows: Array<Record<string, unknown>> };

export function yearPartPath(dataset: string, part: number | "index" | "totals"): string {
  return `by-year/${dataset}/${part}.json`;
}

export function isYearPartPath(filename: string): boolean {
  const match = /^by-year\/([a-z0-9-]+)\/(?:index|totals|20\d{2})\.json$/.exec(filename);
  return match?.[1] !== undefined && MCP_YEAR_SPLIT_TABLES.has(match[1]);
}

/** Splits one table into an index (metadata, no rows) and one document per year. Both list all years. */
export function splitTableByYear(doc: TableDocument): {
  index: YearSplitHeader;
  years: Map<number, TableDocument>;
} {
  const { rows, ...rest } = doc;
  const availableYears = [...new Set(rows.map((row) => row["year"]))].sort(
    (a, b) => Number(a) - Number(b)
  ) as number[];
  const meta = { ...rest, availableYears };
  const years = new Map<number, TableDocument>();
  for (const row of rows) {
    const year = row["year"];
    if (typeof year !== "number") throw new Error("Every row of a split table needs a year.");
    const part = years.get(year);
    if (part) part.rows.push(row);
    else years.set(year, { ...meta, rows: [row] });
  }
  if (years.size === 0) throw new Error("A split table must not be empty.");
  return {
    index: meta,
    years,
  };
}

/** Latest year with all 12 months, or the latest year when none is complete. */
export function latestCompleteYear(header: YearSplitHeader): number | undefined {
  return (
    header.availableYears.findLast((year) => header.monthsByYear?.[String(year)] === 12) ??
    header.availableYears.at(-1)
  );
}
