// Unit tests for the shared NZIS age-band helpers: band index and the joint < 5 mask.
import assert from "node:assert/strict";
import { test } from "node:test";
import { jointBandMask, nzisBand4 } from "../../src/band-sdc.ts";

test("nzisBand4 maps NZIS 5-year age codes to the four published bands", () => {
  assert.equal(nzisBand4(66000019), 0);
  assert.equal(nzisBand4(66010019), 0);
  assert.equal(nzisBand4(66020029), 1);
  assert.equal(nzisBand4(66030039), 1);
  assert.equal(nzisBand4(66040049), 2);
  assert.equal(nzisBand4(66050059), 2);
  assert.equal(nzisBand4(66060069), 3);
  assert.equal(nzisBand4(66090999), 3);
});

test("nzisBand4 returns null for unknown or malformed age codes", () => {
  assert.equal(nzisBand4(70001000), null);
  assert.equal(nzisBand4(5), null);
  assert.equal(nzisBand4(660000), null);
});

test("jointBandMask hides nothing when every band and remainder is 0 or at least 5", () => {
  const mask = jointBandMask([{ total: 400, raw: [100, 100, 100, 100] }]);
  assert.deepEqual(mask, [false, false, false, false]);
});

test("jointBandMask hides all bands when the unknown-age residual is 1 to 4", () => {
  const mask = jointBandMask([{ total: 103, raw: [25, 25, 25, 25] }]);
  assert.deepEqual(mask, [true, true, true, true]);
});

test("jointBandMask hides a small band plus the smallest other band as secondary cell", () => {
  const mask = jointBandMask([{ total: 303, raw: [3, 100, 100, 100] }]);
  assert.deepEqual(mask, [true, true, false, false]);
});

test("jointBandMask keeps bands forced hidden by the seed", () => {
  const mask = jointBandMask(
    [{ total: 400, raw: [100, 100, 100, 100] }],
    [false, false, true, true]
  );
  assert.deepEqual(mask, [false, false, true, true]);
});

test("jointBandMask adds a secondary cell for a single seeded band", () => {
  const mask = jointBandMask(
    [{ total: 400, raw: [100, 100, 100, 100] }],
    [true, false, false, false]
  );
  assert.deepEqual(mask, [true, true, false, false]);
});

test("jointBandMask hides all when no band is left to serve as secondary cell", () => {
  const mask = jointBandMask([{ total: 100, raw: [100, 0, 0, 0] }], [true, false, false, false]);
  assert.deepEqual(mask, [true, true, true, true]);
  assert.deepEqual(jointBandMask([], [true, false, false, false]), [true, true, true, true]);
});

test("jointBandMask hides one more band when hidden bands sum to at most k + 3", () => {
  const mask = jointBandMask([{ total: 200, raw: [0, 0, 100, 100] }], [true, true, false, false]);
  assert.deepEqual(mask, [true, true, true, false]);
});
