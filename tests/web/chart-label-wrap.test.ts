// Chart labels wrap instead of ending in "…"; these pin where a line may break.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  charsForWidth,
  registerWrapLabel,
  WRAP_LABEL_FN,
  wrapLabelExpr,
  wrapLabelLines,
} from "../../docs/chart-label-wrap.mjs";

test("labels break at spaces and a long word stays whole", () => {
  assert.equal(wrapLabelLines(null, 10), "");
  assert.equal(wrapLabelLines("krátké", 10), "krátké");
  assert.equal(wrapLabelLines(2025, 10), "2025");
  assert.deepEqual(wrapLabelLines("CGM reimbursement (2019)", 10), [
    "CGM",
    "reimbursement",
    "(2019)",
  ]);
  assert.equal(wrapLabelLines("nerozdělitelnéslovo", 4), "nerozdělitelnéslovo");
});

test("a lone sign and a one-letter preposition never end a line", () => {
  assert.deepEqual(wrapLabelLines("2022 (n = 754, důvod neuveden)", 10), [
    "2022",
    "(n = 754,",
    "důvod",
    "neuveden)",
  ]);
  assert.deepEqual(wrapLabelLines("Pacienti s diabetem v Praze a okolí", 12), [
    "Pacienti",
    "s diabetem",
    "v Praze",
    "a okolí",
  ]);
});

test("pixel budgets turn into characters with a floor", () => {
  assert.equal(charsForWidth(124), 20);
  assert.equal(charsForWidth(10), 8);
  assert.equal(charsForWidth(124, 22), 10);
});

test("wrap expressions keep the spec's own label expression", () => {
  assert.equal(wrapLabelExpr(undefined, 12.7), `${WRAP_LABEL_FN}(datum.label, 12)`);
  assert.equal(wrapLabelExpr("upper(datum.label)", 2), `${WRAP_LABEL_FN}((upper(datum.label)), 4)`);
});

test("the wrap function registers with Vega only when Vega is there", () => {
  const seen: unknown[] = [];
  assert.equal(
    registerWrapLabel({ expressionFunction: (...args: unknown[]) => seen.push(args) }),
    true
  );
  assert.deepEqual(seen, [[WRAP_LABEL_FN, wrapLabelLines]]);
  assert.equal(registerWrapLabel(undefined), false);
  assert.equal(registerWrapLabel({}), false);
});
