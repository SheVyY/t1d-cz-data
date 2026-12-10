// Types and shared row rules of the v1.x downstream contract, split from contract-spec.ts for size.

export type FieldType = "string" | "integer" | "number" | "boolean" | "date";
/** A trailing "?" means the value may be null (a hidden small cell, or missing upstream). */
export type Field = FieldType | `${FieldType}?`;
export type HeaderType = "string" | "timestamp" | "url" | "integer" | "array" | "object";
export type Row = Record<string, unknown>;
export type Published = { rows?: Row[] } & Record<string, unknown>;

export type Requirement = {
  /** The rule in Czech, as CONTRIBUTING.md prints it. */
  cs: string;
  /** Returns what is wrong, or null. `read` opens another published file by name. */
  problem: (file: Published, read: (name: string) => Published) => string | null;
};

export type FileContract = {
  /** File name under data/processed/, without ".json". */
  file: string;
  /** Header keys outside `rows`; a dot walks into an object. */
  header?: Readonly<Record<string, HeaderType>>;
  fields?: Readonly<Record<string, Field>>;
  /** Stricter types on the rows the website picks by value. */
  subset?: {
    where: Readonly<Record<string, string>>;
    fields: Readonly<Record<string, Field>>;
  };
  requires?: readonly Requirement[];
};

export const rowsOf = (file: Published): Row[] => file.rows ?? [];
export const newest = (rows: Row[], column = "year") =>
  Math.max(...rows.map((r) => Number(r[column])));
export const isRow = (row: Row, match: Row) =>
  Object.entries(match).every(([k, v]) => row[k] === v);
/** The first wanted row that is not published, as a message; null when all are there. */
export const firstMissing = (rows: Row[], wanted: Row[]): string | null => {
  const gap = wanted.find((match) => !rows.some((row) => isRow(row, match)));
  return gap ? `no row ${JSON.stringify(gap)}` : null;
};
export const years = (rows: Row[]) =>
  [...new Set(rows.map((r) => Number(r.year)))].sort((a, b) => a - b);
export const atLeast = (n: number, cs: string): Requirement => ({
  cs,
  problem: (file) => (rowsOf(file).length >= n ? null : `${rowsOf(file).length} rows, need ${n}`),
});
export const exactly = (n: number, cs: string): Requirement => ({
  cs,
  problem: (file) => (rowsOf(file).length === n ? null : `${rowsOf(file).length} rows, need ${n}`),
});
/** Every group of rows (by `groupBy`) holds exactly `n` different values of `column`. */
export const perGroup = (
  n: number,
  column: string,
  groupBy: string[],
  cs: string
): Requirement => ({
  cs,
  problem: (file) => {
    const groups = new Map<string, Set<unknown>>();
    for (const row of rowsOf(file)) {
      const key = groupBy.map((col) => String(row[col])).join("|");
      groups.set(key, (groups.get(key) ?? new Set()).add(row[column]));
    }
    const bad = [...groups].find(([, set]) => set.size !== n);
    if (groups.size === 0) return "no rows";
    return bad ? `${bad[1].size} values of ${column} in group ${bad[0]}, need ${n}` : null;
  },
});
// The website reads the codebook edition out of the file name of the source URL.
export const EDITION_URL = /pzt(\d+)p?\.xlsx$/i;
export const edition = (url: unknown) => Number(EDITION_URL.exec(String(url))?.[1] ?? Number.NaN);

export const CHILD_BANDS = ["0-4", "5-9", "10-14", "15-19"];
export const SITE_BANDS = ["0-19", "20-29", "30-39"];
export const HOSPITAL_BANDS = [...CHILD_BANDS, "20-24", "25-29", "30-34", "35-39"];
export const YOUTH = "youth_0_19_insulin_only";
export const SUPPRESSION_FLAG = { suppression_flag: "string" } as const;

// SÚKL tables (#254): the website maps every code to a kraj and fails on an unknown one.
export const REGION_CODES = [
  "CZ",
  "CZ010",
  "CZ020",
  "CZ031",
  "CZ032",
  "CZ041",
  "CZ042",
  "CZ051",
  "CZ052",
  "CZ053",
  "CZ063",
  "CZ064",
  "CZ071",
  "CZ072",
  "CZ080",
];
export const GLUCAGON_FORMS = ["injection", "nasal"];
export const regionCodesProblem = (rows: Row[]): string | null => {
  const codes = [...new Set(rows.map((r) => String(r.region_code)))].sort();
  return codes.join() === REGION_CODES.join()
    ? null
    : `region codes ${codes.length}, need CZ and 14 kraje`;
};
export const suppressionValues: Requirement = {
  cs: "`suppression_flag` je neprůhledně `none` nebo `primary` (nikdy `secondary`) a `packages` je `null` právě u skrytých buněk",
  problem: (file) => {
    const off = rowsOf(file).findIndex(
      (r) =>
        !["none", "primary"].includes(String(r.suppression_flag)) ||
        (r.packages === null) !== (r.suppression_flag !== "none")
    );
    return off < 0 ? null : `row ${off}: suppression_flag and packages disagree`;
  },
};

export function typeProblem(value: unknown, field: Field): string | null {
  const nullable = field.endsWith("?");
  const type = (nullable ? field.slice(0, -1) : field) as FieldType;
  if (value === undefined) return "is missing";
  if (value === null) return nullable ? null : "is null";
  const ok =
    type === "string"
      ? typeof value === "string" && value.trim() !== ""
      : type === "integer"
        ? Number.isInteger(value)
        : type === "number"
          ? typeof value === "number" && Number.isFinite(value)
          : type === "boolean"
            ? typeof value === "boolean"
            : typeof value === "string" &&
              /^\d{4}-\d{2}-\d{2}$/.test(value) &&
              !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
  // Never print the value: the kind is enough to find the cell.
  return ok ? null : `is not ${type} (got ${typeof value})`;
}
