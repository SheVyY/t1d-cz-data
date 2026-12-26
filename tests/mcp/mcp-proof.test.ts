import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { headingAnchor } from "../../src/mcp-methodology.ts";
import { METHODOLOGY_TOPICS } from "../../src/mcp-methodology-topics.ts";
import { loadSourceFiles } from "../../src/mcp-provenance.ts";
import { MCP_SERVER_INSTRUCTIONS } from "../../src/mcp-instructions.ts";
import { MCP_TOOLS } from "../../src/mcp-tool-defs.ts";
import { executeMcpTool, type McpDataLoader } from "../../src/mcp-tools.ts";
import { DATASET_SCHEMAS } from "../../src/schemas.ts";

const ROOT = process.cwd();
const loader: McpDataLoader = async (filename) =>
  JSON.parse(await readFile(path.join(ROOT, "data", "processed", filename), "utf8"));

type Source = { name: string; url: string; downloaded: string };
const call = async (name: string, args: Record<string, unknown>, load = loader) => {
  const result = await executeMcpTool(name, args, load);
  return {
    error: result.isError === true,
    text: result.content[0]!.text,
    content: (result.structuredContent ?? {}) as Record<string, unknown>,
  };
};

const EXAMPLES: Record<string, Record<string, unknown>> = {
  t1d_get_trends: {},
  t1d_get_district_care: { district: "Kolín" },
  t1d_search_vzp_devices: { query: "Dexcom" },
  t1d_get_vzp_changelog: { edition: 1152 },
  t1d_find_clinics: { district: "Benešov" },
  t1d_get_sukl_dispensing: { kind: "glucagon", region: "CZ" },
  t1d_query_dataset: { dataset: "t1d-regional-rates-esp2013", limit: 1 },
};

test("every answer with figures names the official files, a citation and the beta state", async () => {
  for (const [name, args] of Object.entries(EXAMPLES)) {
    const { content, error } = await call(name, args);
    assert.equal(error, false, name);
    const sources = content["official_sources"] as Source[];
    assert.ok(sources.length >= 1, `${name} has no official source`);
    for (const source of sources) {
      assert.match(source.url, /^https:\/\/[a-z.]+\.(?:cz|gov\.cz)\//);
      assert.match(source.downloaded, /^20\d\d-\d\d-\d\d$/);
    }
    assert.match(
      String(content["cite_as"]),
      /t1d-cz-data .*CC BY 4\.0.*https:\/\/data\.sjednickou/
    );
    assert.match(String(content["server_status"]), /^beta/);
  }
  assert.equal(MCP_TOOLS.length, Object.keys(EXAMPLES).length + 2, "a new tool needs an example");
  assert.match(MCP_SERVER_INSTRUCTIONS, /cite_as/);
});

test("a rate names the population data it was divided by, not only the register", async () => {
  const { content } = await call("t1d_query_dataset", { dataset: "t1d-regional-rates-esp2013" });
  const names = (content["official_sources"] as Source[]).map((s) => s.name).join(" ");
  assert.match(names, /ČSÚ/);
  assert.match(names, /NR-18-01/);
});

test("every table leads to a downloaded official file with a checksum", async () => {
  for (const { name, sourceIds } of DATASET_SCHEMAS) {
    const files = await loadSourceFiles(loader, [name]);
    assert.ok(files.length >= sourceIds.length, `${name}: a source is missing in provenance.json`);
    for (const file of files) assert.match(file.sha256, /^[0-9a-f]{64}$/, name);
  }
});

test("a yearly source is named by the years in the answer", async () => {
  const args = { kind: "insulin", region: "CZ", year: 2020 };
  const { content } = await call("t1d_get_sukl_dispensing", args);
  assert.match(JSON.stringify(content["official_sources"]), /2020/);
  assert.doesNotMatch(JSON.stringify(content["official_sources"]), /2026\.(?:zip|csv)/);
});

test("figures stay available when the list of sources cannot be read", async () => {
  const broken: McpDataLoader = async (file) => {
    if (file === "provenance.json") throw new Error("offline");
    return loader(file);
  };
  const { content, error } = await call("t1d_get_trends", {}, broken);
  assert.equal(error, false);
  assert.deepEqual(content["official_sources"], []);
  assert.match(String(content["sources_note"]), /could not be read/);
});

test("methodology topics lead to chapters that exist", async () => {
  const chapters = (await readFile(path.join(ROOT, "METHODOLOGY.md"), "utf8"))
    .split("\n")
    .flatMap((line) => /^#{1,6} (.+)$/.exec(line)?.[1]?.trim() ?? []);
  for (const topic of METHODOLOGY_TOPICS) {
    assert.ok(chapters.includes(topic.chapter), `missing chapter: ${topic.chapter}`);
  }
  assert.equal(
    headingAnchor("4. Pracoviště (`NR-01-06`)"),
    encodeURIComponent("4-pracoviště-nr-01-06")
  );
  const { content } = await call("t1d_get_methodology", {});
  assert.equal((content["topics"] as unknown[]).length, METHODOLOGY_TOPICS.length);
});

test("methodology of a table explains each column and gives the original files", async () => {
  for (const { name, fields } of DATASET_SCHEMAS) {
    const { content, error } = await call("t1d_get_methodology", { dataset: name });
    assert.equal(error, false, name);
    const table = content["table"] as { columns: Array<{ name: string; meaning: string }> };
    assert.deepEqual(
      table.columns.map((c) => c.name),
      fields.map((f) => f.name)
    );
    assert.ok(
      table.columns.every((c) => c.meaning.length > 3),
      `${name}: a column has no meaning`
    );
    assert.ok((content["source_files"] as unknown[]).length >= 1, name);
    assert.ok((content["topics"] as unknown[]).length >= 2, `${name}: no rules of its own`);
  }
});

test("methodology refuses unknown input", async () => {
  const both = { dataset: "t1d-ndr-trends", topic: "clinics" };
  assert.equal((await call("t1d_get_methodology", both)).error, true);
  assert.equal((await call("t1d_get_methodology", { topic: "constructor" })).error, true);
  assert.equal((await call("t1d_get_methodology", { dataset: "../x" })).error, true);
});
