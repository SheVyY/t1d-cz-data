import assert from "node:assert/strict";
import { test } from "node:test";
import {
  findPinnedCells,
  type Inequality,
  propagateBounds,
  revealPinnedCells,
} from "../../src/bound-audit.ts";
import type { CellValues, Equation } from "../../src/linear-audit.ts";

// One row split by sex: pump users (published) and pump users with CGM (m, f hidden).
// "with CGM <= pump" per sex, and the all-sex count of pump users with CGM is printed.
function pumpRow(allPumpWithCgm: number): {
  equations: Equation[];
  inequalities: Inequality[];
  values: CellValues;
} {
  const values: CellValues = new Map<string, number | null>([
    ["pump|m", 4],
    ["pump|f", 3],
    ["pac|all", allPumpWithCgm],
    ["pac|m", null],
    ["pac|f", null],
  ]);
  const equations: Equation[] = [
    [
      ["pac|all", 1],
      ["pac|m", -1],
      ["pac|f", -1],
    ],
  ];
  const inequalities: Inequality[] = [
    [
      ["pump|m", 1],
      ["pac|m", -1],
    ],
    [
      ["pump|f", 1],
      ["pac|f", -1],
    ],
  ];
  return { equations, inequalities, values };
}

test("nesting and the sex sum pin both hidden cells when every pump user also uses CGM", () => {
  const { equations, inequalities, values } = pumpRow(7);
  const pinned = findPinnedCells(equations, inequalities, values);
  assert.equal(pinned.get("pac|m"), 4);
  assert.equal(pinned.get("pac|f"), 3);
});

test("a gap of one person leaves both hidden cells open", () => {
  const { equations, inequalities, values } = pumpRow(6);
  assert.equal(findPinnedCells(equations, inequalities, values).size, 0);
  const bounds = propagateBounds(equations, inequalities, values);
  assert.deepEqual(bounds.get("pac|m"), { lo: 3, hi: 4 });
  assert.deepEqual(bounds.get("pac|f"), { lo: 2, hi: 3 });
});

test("an equation with one hidden cell pins it", () => {
  const values: CellValues = new Map<string, number | null>([
    ["total", 10],
    ["a", 6],
    ["b", null],
  ]);
  const equations: Equation[] = [
    [
      ["a", 1],
      ["b", 1],
      ["total", -1],
    ],
  ];
  assert.equal(findPinnedCells(equations, [], values).get("b"), 4);
});

test("an inequality alone gives a lower bound and an open upper bound", () => {
  const values: CellValues = new Map<string, number | null>([
    ["p", 2],
    ["x", null],
    ["y", null],
  ]);
  // x >= p, and x + y >= p with two open cells, which says nothing more.
  const inequalities: Inequality[] = [
    [
      ["x", 1],
      ["p", -1],
    ],
    [
      ["x", 1],
      ["y", 1],
      ["p", -1],
    ],
  ];
  const bounds = propagateBounds([], inequalities, values);
  assert.deepEqual(bounds.get("x"), { lo: 2, hi: Infinity });
  assert.deepEqual(bounds.get("y"), { lo: 0, hi: Infinity });
});

test("relations that contradict the published values throw", () => {
  const values: CellValues = new Map<string, number | null>([
    ["p", 2],
    ["q", 3],
    ["x", null],
  ]);
  const equations: Equation[] = [
    [
      ["x", 1],
      ["q", -1],
    ],
  ];
  const inequalities: Inequality[] = [
    [
      ["p", 1],
      ["x", -1],
    ],
  ];
  assert.throws(() => propagateBounds(equations, inequalities, values), /odporují/);
});

test("revealPinnedCells fills pinned cells in a copy and leaves the input as it was", () => {
  const { equations, inequalities, values } = pumpRow(7);
  const revealed = revealPinnedCells(equations, inequalities, values);
  assert.equal(revealed.get("pac|f"), 3);
  assert.equal(values.get("pac|f"), null);
});
