import assert from "node:assert/strict";
import { test } from "node:test";
import {
  type CellValues,
  type Equation,
  findDeterminedTargets,
  LinearAudit,
  protectTargets,
  type ProtectUnit,
} from "../../src/linear-audit.ts";

const sumsTo = (total: string, parts: readonly string[]): Equation => [
  ...parts.map((key) => [key, 1] as const),
  [total, -1],
];
const cell = (key: string) => ({ label: key, terms: [[key, 1]] as const });

// Two regions a, b and the nation n, each split into female (f), male (m) and all.
function regionGrid(): { equations: Equation[]; values: CellValues } {
  const equations: Equation[] = [
    sumsTo("a|all", ["a|f", "a|m"]),
    sumsTo("b|all", ["b|f", "b|m"]),
    sumsTo("n|all", ["n|f", "n|m"]),
    sumsTo("n|f", ["a|f", "b|f"]),
    sumsTo("n|m", ["a|m", "b|m"]),
    sumsTo("n|all", ["a|all", "b|all"]),
  ];
  const values: CellValues = new Map([
    ["a|f", 3],
    ["a|m", 10],
    ["a|all", 13],
    ["b|f", 9],
    ["b|m", 11],
    ["b|all", 20],
    ["n|f", 12],
    ["n|m", 21],
    ["n|all", 33],
  ]);
  return { equations, values };
}

test("a hidden sex cell is recomputable from the other sex and the total", () => {
  const { equations, values } = regionGrid();
  values.set("a|f", null);
  assert.deepEqual(
    findDeterminedTargets(equations, values, [cell("a|f")]).map((t) => t.label),
    ["a|f"]
  );
  assert.equal(values.get("a|f"), null, "the caller's map is not touched");
});

test("hiding both sexes in two regions leaves one free value but keeps sums exact", () => {
  const { equations, values } = regionGrid();
  for (const key of ["a|f", "a|m", "b|f", "b|m"]) values.set(key, null);
  const audit = new LinearAudit(equations, values);
  assert.equal(audit.isDetermined(cell("a|f")), false);
  assert.equal(audit.isDetermined(cell("b|m")), false);
  assert.equal(
    audit.isDetermined({
      label: "a|f + a|m",
      terms: [
        ["a|f", 1],
        ["a|m", 1],
      ],
    }),
    true
  );
  assert.equal(
    audit.isDetermined({
      label: "a|f + b|f",
      terms: [
        ["a|f", 1],
        ["b|f", 1],
      ],
    }),
    true
  );
  // a|f - a|m moves by twice the free value, so it stays open.
  assert.equal(
    audit.isDetermined({
      label: "a|f - a|m",
      terms: [
        ["a|f", 1],
        ["a|m", -1],
      ],
    }),
    false
  );
});

test("a combination is exact only when its part in every independent block is exact", () => {
  const equations: Equation[] = [sumsTo("x|all", ["x|f", "x|m"]), sumsTo("y|all", ["y|f", "y|m"])];
  const values: CellValues = new Map<string, number | null>([
    ["x|f", null],
    ["x|m", 4],
    ["x|all", 6],
    ["y|f", null],
    ["y|m", null],
    ["y|all", 9],
  ]);
  const audit = new LinearAudit(equations, values);
  const diff = (a: string, b: string) => ({
    label: `${a} - ${b}`,
    terms: [
      [a, 1],
      [b, -1],
    ] as const,
  });
  assert.equal(audit.isDetermined(cell("x|f")), true);
  assert.equal(audit.isDetermined(diff("x|f", "y|f")), false);
  assert.equal(audit.isDetermined(diff("y|all", "x|f")), true, "published terms are known");
});

test("a hidden cell outside every equation is open and a missing key counts as a published zero", () => {
  const values: CellValues = new Map([["lonely", null]]);
  assert.deepEqual(findDeterminedTargets([], values, [cell("lonely")]), []);
  const equations: Equation[] = [sumsTo("total", ["part", "absent"])];
  const withZero: CellValues = new Map<string, number | null>([
    ["total", 7],
    ["part", null],
  ]);
  assert.equal(findDeterminedTargets(equations, withZero, [cell("part")]).length, 1);
});

test("a published equation that does not add up stops the audit", () => {
  const { equations, values } = regionGrid();
  values.set("b|m", 12);
  assert.throws(() => new LinearAudit(equations, values), /Vazba mezi tabulkami neplatí/);
});

test("hide and restore round-trip and keep cached blocks consistent", () => {
  const { equations, values } = regionGrid();
  values.set("a|f", null);
  const audit = new LinearAudit(equations, values);
  assert.equal(audit.isDetermined(cell("a|f")), true);
  const previous = audit.hide(["a|m", "b|f", "b|m"]);
  assert.equal(audit.isDetermined(cell("a|f")), false);
  audit.restore(previous);
  assert.equal(audit.isDetermined(cell("a|f")), true);
  assert.equal(values.get("b|m"), 11);
});

test("the protector adds a second region pair when one pair alone still leaks", () => {
  const { equations, values } = regionGrid();
  values.set("a|f", null);
  const units: ProtectUnit[] = [
    { keys: ["a|f", "a|m"], weight: 13 },
    { keys: ["b|f", "b|m"], weight: 20 },
    { keys: ["n|f", "n|m"], weight: 33 },
  ];
  const hidden = protectTargets({
    label: "test",
    equations,
    values,
    targets: [cell("a|f")],
    units,
  });
  assert.deepEqual(
    hidden.map((u) => u.keys.join(",")),
    ["a|f,a|m", "b|f,b|m"]
  );
  assert.equal(values.get("b|m"), null, "the protector hides in the caller's map");
  assert.equal(values.get("n|f"), 12, "the national row stays published");
  assert.deepEqual(findDeterminedTargets(equations, values, [cell("a|f")]), []);
});

test("the protector skips a lighter unit that does not close the leak alone", () => {
  // p is hidden in p + q = t; hiding q alone fails because q + w = u still gives q.
  const equations: Equation[] = [sumsTo("t", ["p", "q"]), sumsTo("u", ["q", "w"])];
  const values: CellValues = new Map<string, number | null>([
    ["t", 9],
    ["p", null],
    ["q", 6],
    ["u", 8],
    ["w", 2],
  ]);
  const hidden = protectTargets({
    label: "test",
    equations,
    values,
    targets: [cell("p")],
    units: [
      { keys: ["q"], weight: 1 },
      { keys: ["t"], weight: 9 },
    ],
  });
  assert.deepEqual(
    hidden.map((u) => u.keys[0]),
    ["t"]
  );
  assert.equal(values.get("q"), 6, "the trial hide of q was undone");
});

test("the protector tries a key's lighter column unit before its whole-row unit", () => {
  // q sits in its own column unit and in the row unit listed after it; the column alone closes p.
  const equations: Equation[] = [sumsTo("t", ["p", "q"])];
  const values: CellValues = new Map<string, number | null>([
    ["t", 9],
    ["p", null],
    ["q", 6],
  ]);
  const hidden = protectTargets({
    label: "test",
    equations,
    values,
    targets: [cell("p")],
    units: [
      { keys: ["q"], weight: 6 },
      { keys: ["t", "q"], weight: 900 },
    ],
  });
  assert.deepEqual(
    hidden.map((u) => u.keys.join(",")),
    ["q"]
  );
  assert.equal(values.get("t"), 9, "the row total stays published");
});

test("the protector refuses a leak that only fixed tables could close", () => {
  const { equations, values } = regionGrid();
  values.set("a|f", null);
  assert.throws(
    () => protectTargets({ label: "test", equations, values, targets: [cell("a|f")], units: [] }),
    /test: a\|f jde dopočítat ze stávajících tabulek/
  );
});
