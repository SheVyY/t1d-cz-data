// Exact second opinion on the hidden counts: a linear solver finds the lowest and highest value
// the published rows allow. Why: propagateBounds moves one relation at a time and can stay wider
// than the truth, so a count it calls open may still be narrowed to 1 to 4.
import highsModule, { type Highs } from "highs";
import type { RangeModel } from "./sdc-range-net.ts";

const EPS = 1e-6;
const SMALL_MAX = 4;

// The types describe a CommonJS export, which Node hands over as the default import.
const loadHighs = highsModule as unknown as () => Promise<Highs>;
const highs = await loadHighs();

/** The relations in the text format of the solver; every unknown count is at least zero. */
function toProgram({ equations, values }: RangeModel) {
  const names = new Map<string, string>();
  const nameOf = (key: string) => {
    if (!names.has(key)) names.set(key, `x${names.size}`);
    return names.get(key)!;
  };
  const lines: string[] = [];
  for (const equation of equations) {
    let known = 0;
    const unknown = new Map<string, number>();
    for (const [key, coef] of equation) {
      const value = values.get(key) ?? null;
      if (value === null) unknown.set(key, (unknown.get(key) ?? 0) + coef);
      else known -= coef * value;
    }
    const terms = [...unknown].filter(([, coef]) => coef !== 0);
    if (terms.length === 0) continue;
    const left = terms.map(([key, c]) => `${c < 0 ? "-" : "+"} ${Math.abs(c)} ${nameOf(key)}`);
    lines.push(` c${lines.length}: ${left.join(" ")} = ${known}`);
  }
  return { names, constraints: `Subject To\n${lines.join("\n")}\nEnd` };
}

/** Counts that must lie between 1 and 4 in every solution, named without their values. */
export function findExactLeaks(model: RangeModel): string[] {
  const { names, constraints } = toProgram(model);
  let open = [...new Set(model.targets)].filter((key) => names.has(key));

  const solve = (sense: "Maximize" | "Minimize", keys: readonly string[]) => {
    const goal = keys.map((key) => `+ 1 ${names.get(key)}`).join(" ");
    const result = highs.solve(`${sense}\n obj: ${goal}\n${constraints}`);
    if (result.Status !== "Optimal") throw new Error(`Solver: ${result.Status}`);
    // One solution with 0 or with 5 and more proves that a count is not narrowed.
    open = open.filter((key) => {
      const column = result.Columns[names.get(key)!];
      const value = column && "Primal" in column ? column.Primal : 0;
      return value > EPS && value < SMALL_MAX + 1 - EPS;
    });
    return result.ObjectiveValue;
  };

  if (open.length > 0) solve("Maximize", open);
  if (open.length > 0) solve("Minimize", open);
  const leaks: string[] = [];
  while (open.length > 0) {
    const key = open[0]!;
    const high = solve("Maximize", [key]);
    const low = solve("Minimize", [key]);
    if (low > EPS && high < SMALL_MAX + 1 - EPS) leaks.push(key);
    open = open.filter((other) => other !== key);
  }
  return leaks;
}
