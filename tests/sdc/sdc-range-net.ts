// Range net over the published NDR trend and region tables: what a cohort adds to the cohort
// nested in it must not be bounded to 1 to 4 people.
// Why its own model: it states the relations from the published rows alone (four disjoint sensor
// groups per row, each nested in the outer cohort and summing over sexes and regions), so a
// relation the pipeline forgets does not go unnoticed here.
import { propagateBounds } from "../../src/bound-audit.ts";
import type { CellValues, Equation, Term } from "../../src/linear-audit.ts";
import type { Row } from "./sdc-net.ts";

type Sex = "all" | "female" | "male";

/** The published rows the net reads; `sex` is missing in the all-sex tables. */
export type RangeTables = {
  national: readonly Row[];
  regions: readonly Row[];
  nationalBySex: readonly Row[];
  regionsBySex: readonly Row[];
};

/** `[inner, outer]`: every person of the inner cohort is also in the outer one. */
const NESTED = [
  ["youth_0_19_insulin_only", "youth_0_19"],
  ["youth_0_19_insulin_only", "insulin_only_0_39"],
  ["youth_0_19_insulin_only", "insulin_only_all"],
  ["insulin_only_0_39", "insulin_only_all"],
  ["youth_0_19", "all_dm"],
  ["insulin_only_all", "all_dm"],
] as const;

const GROUPS = ["cgm_only", "fgm_only", "both", "none"] as const;
const COLUMNS: Readonly<Record<string, readonly string[]>> = {
  patients: GROUPS,
  with_cgm: ["cgm_only", "both"],
  with_fgm: ["fgm_only", "both"],
  with_any_sensor: ["cgm_only", "fgm_only", "both"],
  with_pump: ["pump"],
};
/**
 * The same groups read from the columns. Bounds move one relation at a time, so they need both
 * directions.
 */
const FROM_COLUMNS: Readonly<Record<string, readonly (readonly [string, number])[]>> = {
  cgm_only: [
    ["with_any_sensor", 1],
    ["with_fgm", -1],
  ],
  fgm_only: [
    ["with_any_sensor", 1],
    ["with_cgm", -1],
  ],
  both: [
    ["with_cgm", 1],
    ["with_fgm", 1],
    ["with_any_sensor", -1],
  ],
  none: [
    ["patients", 1],
    ["with_any_sensor", -1],
  ],
};
/** What is added up over sexes and regions. */
const SUMMED = [...GROUPS, ...Object.keys(COLUMNS)];

export type RangeModel = { equations: Equation[]; values: CellValues; targets: string[] };

/** The relations of the published rows, and every count that must not be narrowed to 1 to 4. */
export function buildRangeModel(tables: RangeTables): RangeModel {
  const values: CellValues = new Map();
  const equations: Equation[] = [];
  const unknown = (key: string) => (values.set(key, null), key);
  const equals = (total: string, parts: readonly string[]) =>
    equations.push([[total, -1], ...parts.map((part): Term => [part, 1])]);
  const readGroups = (id: string) => {
    for (const [group, terms] of Object.entries(FROM_COLUMNS)) {
      equations.push([
        [`${id}|${group}`, -1],
        ...terms.map(([col, coef]): Term => [`${id}|${col}`, coef]),
      ]);
    }
  };

  const rows = new Map<string, Row>();
  const add = (list: readonly Row[], sex?: Sex) => {
    for (const r of list) {
      const rowSex = sex ?? (r.sex as Sex);
      // The split tables repeat the all-sex rows of the older ones.
      if (!sex && rowSex === "all") continue;
      rows.set(`${r.year}|${r.region_code ?? "CZ"}|${r.cohort}|${rowSex}`, r);
    }
  };
  add(tables.national, "all");
  add(tables.regions, "all");
  add(tables.nationalBySex);
  add(tables.regionsBySex);

  for (const [id, row] of rows) {
    for (const name of SUMMED) unknown(`${id}|${name}`);
    readGroups(id);
    for (const [col, parts] of Object.entries(COLUMNS)) {
      equals(
        `${id}|${col}`,
        parts.map((g) => (g === "pump" ? `${id}|${col}` : `${id}|${g}`))
      );
      values.set(`${id}|${col}|published`, row[col] === null ? null : Number(row[col]));
      equals(`${id}|${col}|published`, [`${id}|${col}`]);
    }
  }

  const targets: string[] = [];
  for (const [id, row] of rows)
    for (const col of Object.keys(COLUMNS)) if (row[col] === null) targets.push(`${id}|${col}`);
  const nested = new Set<string>();
  for (const id of rows.keys()) {
    const [year, region, cohort, sex] = id.split("|");
    for (const [inner, outer] of NESTED) {
      const outerId = `${year}|${region}|${outer}|${sex}`;
      if (cohort !== inner || !rows.has(outerId)) continue;
      const diff = `${year}|${region}|${outer}-${inner}|${sex}`;
      nested.add(diff);
      for (const name of SUMMED) {
        unknown(`${diff}|${name}`);
        equals(`${outerId}|${name}`, [`${id}|${name}`, `${diff}|${name}`]);
      }
      readGroups(diff);
      for (const [col, parts] of Object.entries(COLUMNS)) {
        if (parts[0] !== "pump")
          equals(
            `${diff}|${col}`,
            parts.map((g) => `${diff}|${g}`)
          );
        targets.push(`${diff}|${col}`);
        if (col === "patients") continue;
        targets.push(unknown(`${diff}|patients-${col}`));
        equals(`${diff}|patients`, [`${diff}|${col}`, `${diff}|patients-${col}`]);
      }
    }
  }

  const addSums = (ids: Iterable<string>) => {
    const regions = new Map<string, string[]>();
    for (const id of ids) {
      const [year, region, cohort, sex] = id.split("|");
      if (sex === "all") {
        const parts = ["female", "male"].map((s) => `${year}|${region}|${cohort}|${s}`);
        if (parts.every((p) => rows.has(p) || nested.has(p))) {
          for (const name of SUMMED)
            equals(
              `${id}|${name}`,
              parts.map((p) => `${p}|${name}`)
            );
        }
      }
      if (region === "CZ") continue;
      const total = `${year}|CZ|${cohort}|${sex}`;
      regions.set(total, [...(regions.get(total) ?? []), id]);
    }
    for (const [total, parts] of regions) {
      if (!rows.has(total) && !nested.has(total)) continue;
      for (const name of SUMMED)
        equals(
          `${total}|${name}`,
          parts.map((p) => `${p}|${name}`)
        );
    }
  };
  addSums(rows.keys());
  addSums(nested);

  return { equations, values, targets };
}

/** Counts the rows bound to 1 to 4 people, named without their values. */
export function findRangeLeaks(tables: RangeTables): string[] {
  const { equations, values, targets } = buildRangeModel(tables);
  const bounds = propagateBounds(equations, [], values);
  return targets.filter((key) => {
    const b = bounds.get(key);
    return b !== undefined && b.lo >= 1 && b.hi <= 4;
  });
}
