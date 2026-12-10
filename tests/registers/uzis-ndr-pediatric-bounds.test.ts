import assert from "node:assert/strict";
import { test } from "node:test";
import {
  applyCrossBandStep,
  PED_METRICS,
  type PedCellState,
  type PedMetric,
  pinnedPediatricCells,
} from "../../src/uzis-ndr-pediatric-bounds.ts";
import type { AgeSexStratum, PediatricAgeBand } from "../../src/uzis-ndr-pediatric.ts";

const BANDS: readonly PediatricAgeBand[] = ["0-4", "5-9", "10-14", "15-19"];

// Synthetic pump and pump-with-CGM counts per band. In 0-4 every pump user also uses CGM.
const PUMP: Record<"male" | "female", readonly (readonly [number, number])[]> = {
  male: [
    [6, 6],
    [9, 7],
    [14, 9],
    [30, 25],
  ],
  female: [
    [5, 5],
    [6, 3],
    [12, 8],
    [30, 20],
  ],
};

function counts(pump: number, pac: number): Record<PedMetric, number> {
  return {
    patients: pump + 20,
    with_any_sensor: pac + 10,
    with_cgm: pac + 5,
    with_fgm: 10,
    with_pump: pump,
    with_pump_and_cgm: pac,
  };
}

const noneHidden = () =>
  Object.fromEntries(PED_METRICS.map((m) => [m, false])) as Record<PedMetric, boolean>;

// One year; 5-9 pump-with-CGM is withheld for both sexes, as the sibling rule leaves it.
function year(): Map<string, PedCellState> {
  const state = new Map<string, PedCellState>();
  BANDS.forEach((band, i) => {
    const m = counts(...PUMP.male[i]!);
    const f = counts(...PUMP.female[i]!);
    const rows: [AgeSexStratum, Record<PedMetric, number>][] = [
      ["all", Object.fromEntries(PED_METRICS.map((k) => [k, m[k] + f[k]])) as typeof m],
      ["male", m],
      ["female", f],
    ];
    for (const [sex, c] of rows) {
      state.set(`${band}|${sex}`, {
        raw: { year: 2023, age_band: band, sex, ...c },
        sup: noneHidden(),
      });
    }
  });
  for (const sex of ["male", "female"]) state.get(`5-9|${sex}`)!.sup.with_pump_and_cgm = true;
  return state;
}

test("a band where every pump user also uses CGM is pinned once both sexes are hidden", () => {
  const state = year();
  state.get("0-4|male")!.sup.with_pump_and_cgm = true;
  state.get("0-4|female")!.sup.with_pump_and_cgm = true;
  const pinned = pinnedPediatricCells(state);
  assert.ok(pinned.has("0-4|male|with_pump_and_cgm"));
  assert.ok(pinned.has("0-4|female|with_pump_and_cgm"));
  // With 0-4 known, the 0-19 total gives 5-9 back: the leak #258 closes.
  assert.ok(pinned.has("5-9|female|with_pump_and_cgm"));
});

test("the cross-band step skips the pinned band and hides one that stays open", () => {
  const state = year();
  assert.equal(applyCrossBandStep(state), true);
  for (const sex of ["male", "female"]) {
    assert.equal(state.get(`0-4|${sex}`)!.sup.with_pump_and_cgm, false);
    assert.equal(state.get(`10-14|${sex}`)!.sup.with_pump_and_cgm, true);
  }
  const pinned = pinnedPediatricCells(state);
  for (const band of ["5-9", "10-14"]) {
    for (const sex of ["male", "female"])
      assert.ok(!pinned.has(`${band}|${sex}|with_pump_and_cgm`));
  }
});

test("the cross-band step hides nothing when no cell is withheld", () => {
  const state = year();
  for (const e of state.values()) e.sup = noneHidden();
  assert.equal(applyCrossBandStep(state), false);
});
