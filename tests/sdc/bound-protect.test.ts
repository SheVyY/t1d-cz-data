import assert from "node:assert/strict";
import { test } from "node:test";
import type { Inequality } from "../../src/bound-audit.ts";
import { protectWithBounds } from "../../src/bound-protect.ts";
import type { AuditTarget, CellValues, Equation, ProtectUnit } from "../../src/linear-audit.ts";

// One row split by sex. Pump users with CGM are hidden for both sexes, but the all-sex count
// equals the pump count, so "with CGM <= pump" pins both hidden cells.
function pinnedRow() {
  const values: CellValues = new Map<string, number | null>([
    ["pump|m", 4],
    ["pump|f", 3],
    ["pac|all", 7],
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
  const targets: AuditTarget[] = [{ label: "pac|f", terms: [["pac|f", 1]] }];
  return { values, equations, inequalities, targets };
}

test("a leak the equations miss is closed by hiding the unit the bounds rest on", () => {
  const row = pinnedRow();
  const pump: ProtectUnit = { keys: ["pump|m", "pump|f"], weight: 7 };
  const hidden = protectWithBounds({ label: "test", ...row, units: [pump] });
  assert.deepEqual(hidden, [pump]);
  assert.equal(row.values.get("pump|f"), null);
  assert.equal(row.values.get("pac|all"), 7);
});

test("a leak with no unit left to hide stops with an error", () => {
  const row = pinnedRow();
  assert.throws(() => protectWithBounds({ label: "test", ...row, units: [] }), /mezí/);
});

test("nothing is hidden when the bounds leave the target open", () => {
  const row = pinnedRow();
  row.values.set("pac|all", 6);
  const pump: ProtectUnit = { keys: ["pump|m", "pump|f"], weight: 7 };
  assert.deepEqual(protectWithBounds({ label: "test", ...row, units: [pump] }), []);
  assert.equal(row.values.get("pump|f"), 3);
});
