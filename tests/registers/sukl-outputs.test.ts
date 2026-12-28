import assert from "node:assert/strict";
import test from "node:test";
import { EMPTY_SUKL, type SuklBuild } from "../../src/sukl-build.ts";
import { suklCoverage, writeSuklTables } from "../../src/sukl-outputs.ts";

const build: SuklBuild = {
  ...EMPTY_SUKL,
  rowsScanned: 10,
  years: [2025, 2026],
  monthsByYear: { "2025": 12, "2026": 10 },
  hidden: { insulinPrimary: 3, insulinSecondary: 1, glucagonPrimary: 0, glucagonSecondary: 0 },
};

test("coverage holds counts only and is empty for an absent source", () => {
  assert.deepEqual(suklCoverage(EMPTY_SUKL), {});
  const c = suklCoverage(build);
  assert.equal(c.suklEreceptRowsScanned, 10);
  assert.deepEqual(c.suklHiddenCells, build.hidden);
});

test("writeSuklTables writes both tables with yearly sources, nothing when absent", async () => {
  const written: { name: string; meta: Record<string, unknown> }[] = [];
  const write = async (name: string, meta: Record<string, unknown>) => {
    written.push({ name, meta });
  };
  await writeSuklTables(write, "t", () => "", EMPTY_SUKL);
  assert.equal(written.length, 0);
  await writeSuklTables(write, "t", (id) => `https://x/${id}`, build);
  assert.deepEqual(
    written.map((w) => w.name),
    ["sukl-insulin-dispensing-by-region", "sukl-glucagon-dispensing-by-region"]
  );
  assert.deepEqual(written[0]!.meta.sources, [
    "https://x/csu-oby02d",
    "https://x/sukl-dlp",
    "https://x/sukl-erecept-vydej-2025",
    "https://x/sukl-erecept-vydej-2026",
  ]);
});
