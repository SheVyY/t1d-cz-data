import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import type { McpDataLoader } from "../../src/mcp-helpers.ts";
import { executeMcpTool } from "../../src/mcp-tools.ts";
import {
  isYearPartPath,
  MCP_YEAR_SPLIT_TABLES,
  splitTableByYear,
  yearPartPath,
} from "../../src/mcp-year-split.ts";
import { DATASET_SCHEMAS } from "../../src/schemas.ts";
import { createEdgeLoader } from "../../workers/mcp/index.ts";
import worker from "../../workers/mcp/index.ts";

const PROCESSED = path.join(process.cwd(), "data", "processed");
const readTable = async (name: string) =>
  JSON.parse(await readFile(path.join(PROCESSED, name), "utf8"));

async function partsLoader(): Promise<McpDataLoader> {
  const parts = new Map<string, unknown>();
  for (const dataset of MCP_YEAR_SPLIT_TABLES) {
    const { index, years } = splitTableByYear(await readTable(`${dataset}.json`));
    parts.set(yearPartPath(dataset, "index"), index);
    for (const [year, doc] of years) parts.set(yearPartPath(dataset, year), doc);
  }
  const load = async (filename: string) => {
    if (parts.has(filename)) return parts.get(filename);
    assert.ok(
      !MCP_YEAR_SPLIT_TABLES.has(filename.replace(/\.json$/, "")),
      `${filename} must be read by year`
    );
    return readTable(filename);
  };
  return Object.assign(load, { readsYearParts: true });
}

test("every table over 2 MB is split, and the parts hold exactly the rows of the whole table", async () => {
  for (const { name } of DATASET_SCHEMAS) {
    const { size } = await stat(path.join(PROCESSED, `${name}.json`));
    if (size > 2_000_000) assert.ok(MCP_YEAR_SPLIT_TABLES.has(name), `${name} needs year parts`);
  }
  for (const dataset of MCP_YEAR_SPLIT_TABLES) {
    const doc = await readTable(`${dataset}.json`);
    const { index, years } = splitTableByYear(doc);
    assert.ok(!("rows" in index));
    const total = [...years.values()].reduce((sum, part) => sum + part.rows.length, 0);
    assert.equal(total, doc.rows.length);
    for (const [year, part] of years) {
      assert.deepEqual(
        part.rows,
        doc.rows.filter((r: { year: number }) => r.year === year)
      );
    }
  }
});

test("reading by year gives the same answers as reading the whole table", async () => {
  const loader = await partsLoader();
  const sukl = "t1d_get_sukl_dispensing";
  const calls: Array<[string, Record<string, unknown>]> = [
    [sukl, { kind: "insulin" }],
    [sukl, { kind: "insulin", region: "Praha", year: 2024, month: 3 }],
    [sukl, { kind: "glucagon" }],
  ];
  for (const dataset of MCP_YEAR_SPLIT_TABLES) {
    calls.push(["t1d_query_dataset", { dataset, filters: { year: 2025 }, limit: 5 }]);
  }
  for (const [name, args] of calls) {
    const split = await executeMcpTool(name, args, loader);
    assert.equal(split.isError, undefined, JSON.stringify(split).slice(0, 300));
    assert.deepEqual(split, await executeMcpTool(name, args, readTable), JSON.stringify(args));
  }
});

test("a missing or unpublished year is explained, never guessed", async () => {
  const loader = await partsLoader();
  const ask = (filters: Record<string, unknown>) =>
    executeMcpTool("t1d_query_dataset", { dataset: "t1d-devices-e10", filters }, loader);
  const missing = await ask({});
  assert.equal(missing.isError, true);
  assert.match(
    missing.content[0]!.text,
    /Add a year filter and call once per year \(available years: 20\d\d/
  );
  const future = await ask({ year: 2034 });
  assert.equal(future.isError, true);
  assert.match(future.content[0]!.text, /not published/);
  const typo = await ask({ year: 2025, vzp_name: "dexkom g7" });
  assert.equal(typo.isError, true);
  assert.match(typo.content[0]!.text, /for year 2025 have .*Other years were not searched/);
});

test("only year parts of split tables are readable, and the rate limit answers 429", async () => {
  assert.ok(isYearPartPath("by-year/t1d-devices-e10/2025.json"));
  for (const bad of [
    "by-year/t1d-ndr-trends/2025.json",
    "by-year/../2025.json",
    "by-year/t1d-devices-e10/x.json",
  ]) {
    assert.ok(!isYearPartPath(bad));
    await assert.rejects(() => createEdgeLoader("https://data.sjednickou.cz")(bad), /Disallowed/);
  }
  const keys: string[] = [];
  const limited = await worker.fetch(
    new Request("https://mcp.data.sjednickou.cz/mcp", {
      method: "POST",
      headers: { "cf-connecting-ip": "192.0.2.1" },
      body: "{}",
    }),
    {
      RATE_LIMITER: {
        limit: async ({ key }) => {
          keys.push(key);
          return { success: false };
        },
      },
    }
  );
  assert.equal(limited.status, 429);
  assert.deepEqual(keys, ["192.0.2.1"]);
});
