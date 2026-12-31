import { CfWorkerJsonSchemaValidator } from "@modelcontextprotocol/server/validators/cf-worker";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { ALL_DATASET_NAMES, MCP_TOOLS } from "../../src/mcp-tool-defs.ts";
import { executeMcpTool, type McpDataLoader } from "../../src/mcp-tools.ts";
import { DATASET_SCHEMAS } from "../../src/schemas.ts";

const PROCESSED = path.join(process.cwd(), "data", "processed");
const diskLoader: McpDataLoader = async (filename: string) =>
  JSON.parse(await readFile(path.join(PROCESSED, filename), "utf8")) as unknown;

test("English geographic aliases, primary-device-first VZP sorting, and Omnipod 0-match work cleanly", async () => {
  const pragueDist = await executeMcpTool(
    "t1d_get_district_care",
    { district: "Prague" },
    diskLoader
  );
  assert.equal(pragueDist.isError, undefined);
  assert.equal(
    (pragueDist.structuredContent?.["districts"] as Array<Record<string, unknown>>)[0]![
      "district_code"
    ],
    "CZ0100"
  );

  const southMoravia = await executeMcpTool(
    "t1d_get_district_care",
    { region: "South Moravia" },
    diskLoader
  );
  assert.equal(southMoravia.isError, undefined);
  assert.ok(Number(southMoravia.structuredContent?.["total_matched"]) === 7);

  const pilsenClinics = await executeMcpTool(
    "t1d_find_clinics",
    { municipality: "Pilsen" },
    diskLoader
  );
  assert.equal(pilsenClinics.isError, undefined);
  assert.ok(Number(pilsenClinics.structuredContent?.["total_matched"]) >= 1);

  const pragueSukl = await executeMcpTool(
    "t1d_get_sukl_dispensing",
    { kind: "insulin", region: "Prague", insulin_group: "fast_acting", container: "pen" },
    diskLoader
  );
  assert.equal(pragueSukl.isError, undefined);
  assert.equal(pragueSukl.structuredContent?.["region"], "CZ010");

  const czGlucagon = await executeMcpTool(
    "t1d_get_sukl_dispensing",
    { kind: "glucagon", region: "Czechia" },
    diskLoader
  );
  assert.equal(czGlucagon.isError, undefined);
  assert.equal(czGlucagon.structuredContent?.["region"], "CZ");

  // Brand queries like YpsoPump or Tandem must rank the actual pump ahead of consumables!
  const ypso = await executeMcpTool("t1d_search_vzp_devices", { query: "YpsoPump" }, diskLoader);
  assert.equal(ypso.isError, undefined);
  assert.equal(
    (ypso.structuredContent?.["devices"] as Array<Record<string, unknown>>)[0]!["category"],
    "insulin_pump"
  );

  // Omnipod (not reimbursed in Czech VZP Group 05) returns factual 0 rather than a tool error; bad VZP code format errors.
  const omnipod = await executeMcpTool("t1d_search_vzp_devices", { query: "Omnipod" }, diskLoader);
  assert.equal(omnipod.isError, undefined);
  assert.equal(omnipod.structuredContent?.["total_matched"], 0);
  assert.equal(
    (await executeMcpTool("t1d_search_vzp_devices", { vzp_code: "BAD" }, diskLoader)).isError,
    true
  );
});

test("t1d_query_dataset queries any published table with schema validation and NULLS LAST sorting", async () => {
  // 7-insurer spending (Journalist question)
  const insurers = await executeMcpTool(
    "t1d_query_dataset",
    {
      dataset: "t1d-devices-by-insurer",
      filters: { year: 2025 },
      sort_by: "reimbursement_czk",
      sort_dir: "desc",
      limit: 10,
    },
    diskLoader
  );
  assert.equal(insurers.isError, undefined);
  assert.ok(Number(insurers.structuredContent?.["total_matched"]) >= 7);

  // DKA hospitalizations (Journalist / Clinician question)
  const dka = await executeMcpTool(
    "t1d_query_dataset",
    {
      dataset: "t1d-hospitalizations-e10-subcodes",
      filters: { year: 2025, icd10_code: "E10.1" },
      limit: 10,
    },
    diskLoader
  );
  assert.equal(dka.isError, undefined);
  assert.ok(Number(dka.structuredContent?.["total_matched"]) >= 1);

  // NULLS LAST sorting on a table containing SDC < 5 nulls (t1d-ndr-by-district sorted asc & desc)
  for (const sort_dir of ["asc", "desc"] as const) {
    const sorted = await executeMcpTool(
      "t1d_query_dataset",
      {
        dataset: "t1d-ndr-by-district",
        filters: { cohort: "youth_0_19_insulin_only" },
        sort_by: "pct_any_sensor",
        sort_dir,
        limit: 50,
        offset: 50,
      },
      diskLoader
    );
    assert.equal(sorted.isError, undefined);
    const rows = sorted.structuredContent?.["rows"] as Array<Record<string, unknown>>;
    assert.equal(
      rows[rows.length - 1]!["pct_any_sensor"],
      null,
      `suppressed null must sort LAST in ${sort_dir}`
    );
  }

  // Baqsimi vs GlucaGen products & 14-25 transition & CDS networks (South Moravia English alias)
  const baqsimi = await executeMcpTool(
    "t1d_query_dataset",
    { dataset: "t1d-insulins-products-by-age", filters: { year: 2025, medicine_name: "BAQSIMI" } },
    diskLoader
  );
  assert.equal(baqsimi.isError, undefined);
  assert.ok(Number(baqsimi.structuredContent?.["total_matched"]) >= 1);

  const transition19 = await executeMcpTool(
    "t1d_query_dataset",
    { dataset: "t1d-ndr-transition", filters: { age: 19, sex: "all" } },
    diskLoader
  );
  assert.equal(transition19.isError, undefined);
  assert.ok(Number(transition19.structuredContent?.["total_matched"]) >= 1);

  const cdsSm = await executeMcpTool(
    "t1d_query_dataset",
    { dataset: "t1d-cds-networks-by-region", filters: { region_name: "South Moravia" } },
    diskLoader
  );
  assert.equal(cdsSm.isError, undefined);
  assert.equal(cdsSm.structuredContent?.["total_matched"], 1);

  // Invalid filter column & invalid sort_by & missing dataset return actionable isError=true
  const badCol = await executeMcpTool(
    "t1d_query_dataset",
    { dataset: "t1d-devices-by-insurer", filters: { nonexistent_col: 1 } },
    diskLoader
  );
  assert.equal(badCol.isError, true);
  assert.match(badCol.content[0]!.text, /Available columns/);
  assert.equal(
    (
      await executeMcpTool(
        "t1d_query_dataset",
        { dataset: "t1d-devices-by-insurer", sort_by: "nope" },
        diskLoader
      )
    ).isError,
    true
  );
  assert.equal((await executeMcpTool("t1d_query_dataset", {}, diskLoader)).isError, true);
  assert.equal(
    (
      await executeMcpTool(
        "t1d_query_dataset",
        { dataset: "t1d-devices-by-insurer", filters: [] },
        diskLoader
      )
    ).isError,
    true
  );
  assert.equal(
    (
      await executeMcpTool(
        "t1d_query_dataset",
        { dataset: "t1d-devices-by-insurer", filters: { year: { bad: 1 } } },
        diskLoader
      )
    ).isError,
    true
  );
});

const validators = new CfWorkerJsonSchemaValidator();

function assertMatchesOutputSchema(toolName: string, structured: Record<string, unknown>): void {
  const tool = MCP_TOOLS.find((t) => t.name === toolName);
  assert.ok(tool, `Unknown tool ${toolName}`);
  const checked = validators.getValidator(tool.outputSchema)(structured);
  assert.ok(checked.valid, `${toolName}: ${checked.errorMessage}`);
  const declared = Object.keys((tool.outputSchema["properties"] ?? {}) as object);
  const extra = Object.keys(structured).filter((key) => !declared.includes(key));
  assert.deepEqual(extra, [], `${toolName} sends fields its outputSchema does not declare`);
}

test("all 8 tools conform strictly to outputSchema and every dataset queries cleanly in t1d_query_dataset", async () => {
  const cachedMap = new Map<string, unknown>();
  const cachedLoader: McpDataLoader = async (filename: string) => {
    if (!cachedMap.has(filename)) {
      cachedMap.set(filename, await diskLoader(filename));
    }
    return cachedMap.get(filename);
  };

  // 1. Validate outputSchema across normal, empty, gap, null, and truncated branches of all 8 tools
  const toolSamples: Array<[string, Record<string, unknown>]> = [
    ["t1d_list_datasets", {}],
    ["t1d_list_datasets", { query: "HbA1c" }],
    ["t1d_list_datasets", { query: "Time in Range" }],
    ["t1d_get_trends", {}],
    ["t1d_get_trends", { sex: "female", include_strict_all_age: false }],
    ["t1d_get_district_care", { district: "Prague" }],
    ["t1d_get_district_care", { region: "South Moravia", limit: 3 }],
    ["t1d_search_vzp_devices", { query: "Dexcom G7", limit: 2 }],
    ["t1d_search_vzp_devices", { query: "Omnipod" }],
    ["t1d_get_vzp_changelog", { limit: 3 }],
    ["t1d_get_sukl_dispensing", { kind: "insulin", region: "Praha", year: 2025, limit: 5 }],
    ["t1d_get_sukl_dispensing", { kind: "glucagon", region: "CZ" }],
    ["t1d_find_clinics", { region: "CZ010", limit: 5 }],
    ["t1d_find_clinics", { region: "Karlovarsky", paediatric_only: true }],
    ["t1d_query_dataset", { dataset: "t1d-ndr-trends", filters: { year: 2025 } }],
  ];
  for (const [name, args] of toolSamples) {
    const res = await executeMcpTool(name, args, cachedLoader);
    assert.equal(res.isError, undefined, `${name}(${JSON.stringify(args)}) errored unexpectedly`);
    assert.ok(res.structuredContent, `${name} must return structuredContent`);
    assertMatchesOutputSchema(name, res.structuredContent);
    assert.match(
      String(res.structuredContent["data_generated_at"]),
      /^\d{4}-\d{2}-\d{2}T/,
      `${name} must populate ISO data_generated_at`
    );
  }

  // 2. Sweep ALL published datasets through t1d_query_dataset (with sort_by on column 0)
  assert.equal(ALL_DATASET_NAMES.length, DATASET_SCHEMAS.length);
  const schemaMap = new Map(DATASET_SCHEMAS.map((s) => [s.name, s]));
  for (const ds of ALL_DATASET_NAMES) {
    const firstCol = schemaMap.get(ds)!.fields[0]!.name;
    const res = await executeMcpTool(
      "t1d_query_dataset",
      { dataset: ds, sort_by: firstCol, sort_dir: "desc", limit: 5 },
      cachedLoader
    );
    assert.equal(
      res.isError,
      undefined,
      `t1d_query_dataset failed on ${ds}: ${res.content[0]!.text}`
    );
    const sc = res.structuredContent!;
    assertMatchesOutputSchema("t1d_query_dataset", sc);
    const rows = sc["rows"] as Array<Record<string, unknown>>;
    assert.ok(rows.length >= 1, `${ds} returned 0 rows`);
    assert.ok((sc["caveats"] as string[]).length >= 1, `${ds} missing caveats`);
    assert.ok(
      Buffer.byteLength(res.content[0]!.text, "utf8") < 32_000,
      `${ds} 5-row response exceeded 32 KB budget`
    );
    for (const r of rows) {
      assert.notEqual(
        r["suppression_flag"],
        "secondary",
        `${ds} leaked secondary suppression_flag`
      );
    }
  }

  // 3. Live Zed UX polish regressions
  const detDka = await executeMcpTool(
    "t1d_list_datasets",
    { query: "ketoacidoza", include_details: true },
    cachedLoader
  );
  const dkaCols = (detDka.structuredContent?.["datasets"] as Array<{ columns?: string[] }>)[0]!
    .columns;
  assert.ok(Array.isArray(dkaCols) && dkaCols.includes("icd10_code"));

  for (const gapQ of ["Sweden", "Švédsko", "forecast", "predikce"]) {
    const gapRes = await executeMcpTool("t1d_list_datasets", { query: gapQ }, cachedLoader);
    assert.equal(gapRes.isError, undefined, `${gapQ} must return structured data-gap notice`);
    assert.equal(gapRes.structuredContent?.["available_in_public_registers"], false);
    assert.equal(gapRes.structuredContent?.["do_not_fabricate"], true);
  }

  const omniActive = await executeMcpTool(
    "t1d_search_vzp_devices",
    { query: "Omnipod" },
    cachedLoader
  );
  const omniActiveCaveats = (omniActive.structuredContent?.["caveats"] as string[]).join(" ");
  assert.match(
    omniActiveCaveats,
    /products outside VZP Group 05 \(e\.g\. Omnipod\) return total_matched=0/
  );
  assert.ok(!omniActiveCaveats.includes("not reimbursed in Czechia"));

  const omniInactive = await executeMcpTool(
    "t1d_search_vzp_devices",
    { query: "Omnipod", active_only: false },
    cachedLoader
  );
  const omniInactiveCaveats = (omniInactive.structuredContent?.["caveats"] as string[]).join(" ");
  assert.match(
    omniInactiveCaveats,
    /products outside VZP Group 05 \(e\.g\. Omnipod\) return total_matched=0/
  );
  assert.ok(!omniInactiveCaveats.includes("active_only=false"));

  const vzpDef = MCP_TOOLS.find((t) => t.name === "t1d_search_vzp_devices")!;
  assert.match(
    vzpDef.description,
    /products outside VZP Group 05 \(e\.g\. Omnipod\) return total_matched=0/
  );
  assert.ok(!vzpDef.description.includes("not reimbursed in Czechia"));

  const chgCaveats = (
    (await executeMcpTool("t1d_get_vzp_changelog", { limit: 3 }, cachedLoader)).structuredContent?.[
      "caveats"
    ] as string[]
  ).join(" ");
  assert.match(chgCaveats, /older date of the item itself/);
});

test("a question about centres gets their real number, not the number of all practices", async () => {
  const region = await executeMcpTool("t1d_find_clinics", { region: "CZ064" }, diskLoader);
  assert.match(
    JSON.stringify(region.structuredContent?.["caveats"]),
    /Jihomoravský kraj has 2 adult and 1 paediatric/
  );
  const nationwide = await executeMcpTool("t1d_find_clinics", {}, diskLoader);
  const caveats = JSON.stringify(nationwide.structuredContent?.["caveats"]);
  assert.match(caveats, /ASKED FOR CENTRES/);
  assert.doesNotMatch(caveats, /Jihomoravský kraj has/);
});

test("a reimbursement period comes in years too", async () => {
  const pumps = await executeMcpTool(
    "t1d_search_vzp_devices",
    { category: "insulin_pump" },
    diskLoader
  );
  assert.match(JSON.stringify(pumps.structuredContent?.["caveats"]), /48 months = 4 years/);
});
