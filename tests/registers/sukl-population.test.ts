import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { withPopulation } from "../../src/sukl-population.ts";

test("withPopulation joins the same year and region, and never borrows another year", () => {
  const pop = new Map([
    ["2025|CZ010", { pop_total: 1_400_000 }],
    ["2025|CZ", { pop_total: 0 }],
  ]);
  assert.deepEqual(
    withPopulation(
      [
        { year: 2025, region_code: "CZ010", packages: 5 },
        { year: 2026, region_code: "CZ010", packages: 6 },
        { year: 2025, region_code: "CZ", packages: 7 },
      ],
      pop
    ),
    [
      { year: 2025, region_code: "CZ010", packages: 5, pop_total: 1_400_000 },
      { year: 2026, region_code: "CZ010", packages: 6, pop_total: null },
      { year: 2025, region_code: "CZ", packages: 7, pop_total: null },
    ]
  );
});

type Row = { year: number; region_code: string; pop_total: number | null };
const rows = async (name: string): Promise<Row[]> =>
  JSON.parse(await readFile(`data/processed/${name}.json`, "utf8")).rows;

test("published populations match the regional rates table and 14 kraje add up to Czechia", async () => {
  const rates = new Map(
    (await rows("t1d-regional-rates-esp2013")).map((r) => [
      `${r.year}|${r.region_code}`,
      r.pop_total,
    ])
  );
  for (const name of ["sukl-insulin-dispensing-by-region", "sukl-glucagon-dispensing-by-region"]) {
    const byYear = new Map<number, Map<string, number | null>>();
    for (const r of await rows(name)) {
      const regions = byYear.get(r.year) ?? new Map();
      regions.set(r.region_code, r.pop_total);
      byYear.set(r.year, regions);
      const other = rates.get(`${r.year}|${r.region_code}`);
      if (other !== undefined) assert.equal(r.pop_total, other, `${name} ${r.year}`);
    }
    for (const [year, regions] of byYear) {
      const values = [...regions].filter(([code]) => code !== "CZ").map(([, v]) => v);
      assert.equal(values.length, 14);
      if (values.includes(null))
        assert.ok(
          values.every((v) => v === null),
          `${name} ${year}`
        );
      else
        assert.equal(
          values.reduce<number>((a, v) => a + v!, 0),
          regions.get("CZ"),
          `${name} ${year}`
        );
    }
  }
});
