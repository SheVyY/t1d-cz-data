import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { executeMcpTool, type McpDataLoader } from "../../src/mcp-tools.ts";
import { DATASET_SCHEMAS } from "../../src/schemas.ts";
import { whoIsCounted } from "../../src/mcp-who-counted.ts";

const diskLoader: McpDataLoader = async (filename) =>
  JSON.parse(await readFile(path.join(process.cwd(), "data", "processed", filename), "utf8"));

// Without this a new table would silently answer with a number and no group of people.
test("every published table says who or what it counts", () => {
  const missing = DATASET_SCHEMAS.map((dataset) => dataset.name).filter(
    (name) => !whoIsCounted(name)
  );
  assert.deepEqual(missing, []);
});

test("tables that mix all types of diabetes never read as type 1 only", () => {
  for (const name of ["t1d-devices-by-insurer", "t1d-insulins-by-age", "t1d-devices-by-age"]) {
    assert.match(whoIsCounted(name) ?? "", /all types of diabetes/, name);
  }
  assert.match(whoIsCounted("t1d-ndr-strict-insulin-only") ?? "", /not a confirmed diagnosis/);
});

test("the group follows the cohort of the answer, not only its table", async () => {
  const all = await executeMcpTool("t1d_get_trends", { cohort: "all_dm" }, diskLoader);
  assert.match(String(all.structuredContent?.["who_is_counted"]), /all types of diabetes/);
  assert.doesNotMatch(String(all.structuredContent?.["who_is_counted"]), /insulin only/);
  const mixed = whoIsCounted("t1d-ndr-by-region", ["youth_0_19", "insulin_only_all"]) ?? "";
  assert.match(mixed, /youth_0_19: everyone aged 0-19.*insulin_only_all: all ages/);
});
