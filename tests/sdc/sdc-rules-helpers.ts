// Building blocks of the SDC net classification, shared by the rule files so each stays small.
import type { TableRules } from "./sdc-net.ts";

/** How one published table is checked: by its own rules, as ÚZIS cells, or not at all. */
export type TableClass =
  | { kind: "own"; why: string; rules: Omit<TableRules, "counts"> }
  | { kind: "uzis-cells"; why: string; source: string; counts: readonly string[] }
  | { kind: "no-person-counts"; why: string };

/** Part rows of a split by sex; the all-sex row is the total. */
export const SEXES = { sex: ["female", "male"] } as const;
/** Total rows of a split by sex. */
export const ALL_SEXES = { where: { sex: ["all"] } } as const;
/** Device counts of the NDR tables, each a subset of `patients`. */
export const NDR_TECH = ["with_pump", "with_cgm", "with_fgm", "with_any_sensor"] as const;
/** Maps each column to the same column of the total. */
export const same = (columns: readonly string[]) => Object.fromEntries(columns.map((c) => [c, c]));
/** `[part, whole]` pairs: each part counts a subset of the whole's people. */
export const within = (parts: readonly string[], whole: string) =>
  parts.map((part) => [part, whole] as const);
/** A table built here, checked by its own rules. */
export const own = (why: string, rules: Omit<TableRules, "counts"> = {}): TableClass => ({
  kind: "own",
  why,
  rules,
});
/** Why the NDR tables are ours to protect. */
export const NDR = "built here from NR-18-01 patient-year microdata";
