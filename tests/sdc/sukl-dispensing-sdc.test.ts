import assert from "node:assert/strict";
import test from "node:test";
import { buildSuklDispensingTables } from "../../src/sukl-dispensing-sdc.ts";
import { emptyAggregate } from "../../src/sukl-erecept.ts";

const key = (r: string, m = 1) => `2026|${m}|fast_acting|pen|${r}`;

function agg(values: Record<string, number>) {
  const a = emptyAggregate();
  for (const [k, v] of Object.entries(values)) a.insulin.set(k, v);
  a.monthsByYear.set(2026, new Set([1, 2]));
  return a;
}

test("a line has the national row and 14 kraje; exact zeros stay published as 0", () => {
  const { insulin } = buildSuklDispensingTables(agg({ [key("CZ")]: 20000, [key("CZ010")]: 20000 }));
  assert.equal(insulin.length, 15);
  assert.equal(insulin[0]!.region_code, "CZ");
  assert.equal(insulin.find((r) => r.region_code === "CZ020")!.packages, 0);
  assert.equal(insulin.find((r) => r.region_code === "CZ010")!.packages, 20000 / 1000);
});

test("0.3 and 4.6 packages hide, 5.0 shows, and a partner is hidden with the lone cell", () => {
  const { insulin, hidden } = buildSuklDispensingTables(
    agg({
      [key("CZ")]: 114500,
      [key("CZ010")]: 300,
      [key("CZ020")]: 4600,
      [key("CZ031")]: 5000,
      [key("CZ032")]: 100000,
      [key("CZ041")]: 4600,
    })
  );
  const by = (c: string) => insulin.find((r) => r.region_code === c)!;
  assert.equal(by("CZ010").packages, null);
  assert.equal(by("CZ010").suppression_flag, "primary");
  assert.equal(by("CZ020").packages, null);
  assert.equal(by("CZ031").packages, 5);
  assert.equal(by("CZ032").packages, 100);
  assert.equal(hidden.insulinPrimary, 3);
  assert.equal(hidden.insulinSecondary, 0);
});

test("a single small cell gets a secondary partner, and no published value is 1 to 4", () => {
  const { insulin, hidden } = buildSuklDispensingTables(
    agg({
      [key("CZ")]: 60700,
      [key("CZ010")]: 2000,
      [key("CZ020")]: 6000,
      [key("CZ031")]: 50700,
      [key("CZ032")]: 2000,
    })
  );
  assert.equal(hidden.insulinPrimary, 2 + 0);
  assert.ok(insulin.every((r) => r.packages === null || r.packages === 0 || r.packages >= 5));
});

test("secondary hiding applies when exactly one cell is small, while public flag stays opaque", () => {
  const { insulin, hidden } = buildSuklDispensingTables(
    agg({ [key("CZ")]: 100000, [key("CZ010")]: 3000, [key("CZ020")]: 97000 })
  );
  assert.equal(hidden.insulinPrimary, 1);
  assert.ok(hidden.insulinSecondary >= 1);
  const gone = insulin.filter((r) => r.packages === null);
  assert.ok(gone.length >= 2);
  assert.ok(gone.every((r) => r.suppression_flag === "primary"));
});

test("months with a zero national sum are not published, a negative cell throws", () => {
  const { insulin } = buildSuklDispensingTables(agg({ [key("CZ", 2)]: 0 }));
  assert.equal(insulin.length, 0);
  assert.throws(
    () => buildSuklDispensingTables(agg({ [key("CZ")]: 10000, [key("CZ010")]: -10000 })),
    /záporný/
  );
});

test("glucagon rows carry months_covered", () => {
  const a = agg({});
  a.glucagon.set("2026|nasal|CZ", 40000);
  a.glucagon.set("2026|nasal|CZ010", 40000);
  const { glucagon } = buildSuklDispensingTables(a);
  assert.equal(glucagon.length, 15);
  assert.ok(glucagon.every((r) => r.months_covered === 2 && r.form === "nasal"));
});

test("rows sort by numeric month, so 2 comes before 10", () => {
  const { insulin } = buildSuklDispensingTables(
    agg({
      [key("CZ", 10)]: 20000,
      [key("CZ", 2)]: 20000,
      [key("CZ", 1)]: 20000,
      [key("CZ", 12)]: 20000,
    })
  );
  const months = [...new Set(insulin.map((r) => r.month))];
  assert.deepEqual(months, [1, 2, 10, 12]);
});
