// Writes per-year parts of the largest tables into the Pages bundle for the public MCP Worker.
// Usage: node scripts/split-mcp-tables.ts <path to data/processed inside the bundle>
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { DISPENSING_TOTALS_TABLE, dispensingTotals } from "../src/mcp-dispensing-totals.ts";
import { MCP_YEAR_SPLIT_TABLES, splitTableByYear, yearPartPath } from "../src/mcp-year-split.ts";

const target = process.argv[2];
if (!target) throw new Error("Pass the data/processed directory of the Pages bundle.");

for (const dataset of MCP_YEAR_SPLIT_TABLES) {
  const raw = await readFile(path.join(target, `${dataset}.json`), "utf8");
  const doc = JSON.parse(raw);
  const { index, years } = splitTableByYear(doc);
  await mkdir(path.join(target, "by-year", dataset), { recursive: true });
  await writeFile(path.join(target, yearPartPath(dataset, "index")), JSON.stringify(index));
  for (const [year, part] of years) {
    await writeFile(path.join(target, yearPartPath(dataset, year)), JSON.stringify(part));
  }
  if (dataset === DISPENSING_TOTALS_TABLE) {
    const totals = JSON.stringify({ ...index, totals: dispensingTotals(doc.rows) });
    await writeFile(path.join(target, yearPartPath(dataset, "totals")), totals);
  }
}
