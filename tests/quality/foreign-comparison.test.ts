// The clinician guide puts cited foreign figures next to Czech ones. The foreign side is fixed by
// its source; the Czech side is recomputed here, so a data refresh cannot leave it stale.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";

interface TrendRow {
  year: number;
  cohort: string;
  patients: number;
  with_pump: number;
  with_any_sensor: number;
}
interface OnsetRow {
  year: number;
  age_band: string;
  sex: string;
  csu_pop_midyear: number;
  new_patients_y0: number;
}

const read = (rel: string) => readFile(path.join(process.cwd(), rel), "utf8");
const rows = async <T>(name: string) =>
  (JSON.parse(await read(`data/processed/${name}.json`)) as { rows: T[] }).rows;

const GUIDES = [
  { file: "docs/pro-lekare.md", num: (n: number) => n.toFixed(1).replace(".", ","), pct: " %" },
  { file: "docs/en/for-clinicians.md", num: (n: number) => n.toFixed(1), pct: "%" },
];
/** Link text that identifies the table row, and the Czech year printed in it. */
const COMPARED = [
  { source: "[NDR", year: 2025 },
  { source: "[NPDA 2024/25]", year: 2024 },
  { source: "[Bratke et al., 2024]", year: 2022 },
];

test("Czech shares next to foreign registries match t1d-ndr-trends", async () => {
  const trends = await rows<TrendRow>("t1d-ndr-trends");
  for (const { file, num, pct } of GUIDES) {
    const lines = (await read(file)).split("\n");
    for (const { source, year } of COMPARED) {
      const line = lines.find((l) => l.startsWith("|") && l.includes(source));
      assert.ok(line, `${file}: no table row for ${source}`);
      const r = trends.find((t) => t.year === year && t.cohort === "youth_0_19_insulin_only");
      assert.ok(r, `t1d-ndr-trends has no youth row for ${year}`);
      const cells = line.split("|").map((c) => c.trim());
      assert.deepEqual(
        cells.slice(-3, -1),
        [r.with_pump, r.with_any_sensor].map((n) => `${num((100 * n) / r.patients)}${pct}`),
        `${file}: Czech figures for ${year}`
      );
    }
  }
});

test("Czech rate of new cases next to Germany matches t1d-ndr-onset-rates-by-age-sex", async () => {
  const young = (await rows<OnsetRow>("t1d-ndr-onset-rates-by-age-sex")).filter(
    (r) =>
      r.year === 2022 && r.sex === "all" && ["0-4", "5-9", "10-14", "15-19"].includes(r.age_band)
  );
  assert.equal(young.length, 4);
  const cases = young.reduce((s, r) => s + r.new_patients_y0, 0);
  const people = young.reduce((s, r) => s + r.csu_pop_midyear, 0);
  for (const { file, num } of GUIDES) {
    const line = (await read(file)).split("\n").find((l) => l.includes("gbe.rki.de"));
    assert.ok(line?.includes(` ${num((1e5 * cases) / people)} `), `${file}: Czech rate for 2022`);
  }
});
