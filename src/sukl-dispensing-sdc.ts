// Builds the two published SÚKL dispensing tables from exact thousandths and hides small cells (#236).
// Primary rule: an exact sum above 0 and below 5 packages is hidden. The national row is the line
// total, so every line (month, group, container; or year, form) also goes through applyLineSuppression.
import { CZ_REGIONS, isSmallCell, type SuppressionFlag } from "./regions.ts";
import { applyLineSuppression, type LineCell } from "./sdc-lines.ts";
import { NATIONAL, roundPackages, type EreceptAggregate } from "./sukl-erecept.ts";
import { compareCodeUnits } from "./text-format.ts";

export const NATIONAL_NAME = "Česko";
const KRAJE = Object.keys(CZ_REGIONS).filter((c) => c !== "CZ099");

type Base = {
  region_code: string;
  region_name: string;
  packages: number | null;
  suppression_flag: Exclude<SuppressionFlag, "secondary">;
};

export type InsulinDispensingRow = Base & {
  year: number;
  month: number;
  insulin_group: string;
  container: string;
};

export type GlucagonDispensingRow = Base & {
  year: number;
  form: string;
  months_covered: number;
};

export type SuklDispensingResult = {
  insulin: InsulinDispensingRow[];
  glucagon: GlucagonDispensingRow[];
  hidden: {
    insulinPrimary: number;
    insulinSecondary: number;
    glucagonPrimary: number;
    glucagonSecondary: number;
  };
};

type Cell = LineCell & {
  code: string;
  thousandths: number;
  flag: Exclude<SuppressionFlag, "secondary">;
};

/** One line: the national total first, then the 14 kraje, with exact values and the primary rule. */
function lineOf(valueOf: (region: string) => number): Cell[] {
  return [NATIONAL, ...KRAJE].map((code) => {
    const thousandths = valueOf(code);
    if (thousandths < 0) throw new Error("SÚKL výdej: záporný součet balení v publikované buňce");
    const hidden = isSmallCell(thousandths / 1000);
    return {
      code,
      thousandths,
      hidden,
      weight: thousandths / 1000,
      flag: hidden ? "primary" : "none",
    };
  });
}

/** Runs the line pass, marks every hidden cell with the opaque public flag ("primary"), and returns counts. */
function suppress(lines: Cell[][]): { primary: number; secondary: number } {
  const primary = lines.reduce((s, l) => s + l.filter((c) => c.hidden).length, 0);
  const secondary = applyLineSuppression(lines);
  // Keep public suppression_flag strictly opaque (never distinguish primary vs. secondary cells publicly, #277).
  for (const line of lines)
    for (const c of line) if (c.hidden && c.flag === "none") c.flag = "primary";
  return { primary, secondary };
}

const publish = (
  c: Cell
): Pick<Base, "region_code" | "region_name" | "packages" | "suppression_flag"> => ({
  region_code: c.code,
  region_name: c.code === NATIONAL ? NATIONAL_NAME : CZ_REGIONS[c.code]!,
  packages: c.hidden ? null : roundPackages(c.thousandths),
  suppression_flag: c.flag,
});

/** Orders "year|month|..." keys numerically, so month 10 sorts after month 2, not before it. */
export function compareKeys(a: string, b: string): number {
  const pa = a.split("|");
  const pb = b.split("|");
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] ?? "";
    const y = pb[i] ?? "";
    const nx = x !== "" ? Number(x) : NaN;
    const ny = y !== "" ? Number(y) : NaN;
    const c = Number.isNaN(nx) || Number.isNaN(ny) ? compareCodeUnits(x, y) : nx - ny;
    if (c !== 0) return c;
  }
  return 0;
}

export function buildSuklDispensingTables(agg: EreceptAggregate): SuklDispensingResult {
  // Lines are keyed by everything but the region; only combinations with a national total are kept.
  const insulinLines = new Map<
    string,
    { head: Omit<InsulinDispensingRow, keyof Base>; cells: Cell[] }
  >();
  for (const [key, national] of [...agg.insulin].sort(([a], [b]) => compareKeys(a, b))) {
    const [year, month, group, container, region] = key.split("|") as [
      string,
      string,
      string,
      string,
      string,
    ];
    if (region !== NATIONAL || national === 0) continue;
    const prefix = `${year}|${month}|${group}|${container}|`;
    insulinLines.set(prefix, {
      head: { year: Number(year), month: Number(month), insulin_group: group, container },
      cells: lineOf((r) => agg.insulin.get(prefix + r) ?? 0),
    });
  }
  const glucagonLines = new Map<
    string,
    { head: Omit<GlucagonDispensingRow, keyof Base>; cells: Cell[] }
  >();
  for (const [key, national] of [...agg.glucagon].sort(([a], [b]) => compareKeys(a, b))) {
    const [year, form, region] = key.split("|") as [string, string, string];
    if (region !== NATIONAL || national === 0) continue;
    const prefix = `${year}|${form}|`;
    glucagonLines.set(prefix, {
      head: {
        year: Number(year),
        form,
        months_covered: agg.monthsByYear.get(Number(year))?.size ?? 0,
      },
      cells: lineOf((r) => agg.glucagon.get(prefix + r) ?? 0),
    });
  }
  const ins = suppress([...insulinLines.values()].map((l) => l.cells));
  const glu = suppress([...glucagonLines.values()].map((l) => l.cells));
  return {
    insulin: [...insulinLines.values()].flatMap((l) =>
      l.cells.map((c) => ({ ...l.head, ...publish(c) }))
    ),
    glucagon: [...glucagonLines.values()].flatMap((l) =>
      l.cells.map((c) => ({ ...l.head, ...publish(c) }))
    ),
    hidden: {
      insulinPrimary: ins.primary,
      insulinSecondary: ins.secondary,
      glucagonPrimary: glu.primary,
      glucagonSecondary: glu.secondary,
    },
  };
}
