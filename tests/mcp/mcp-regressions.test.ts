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

test("t1d_query_dataset queries any of the 42 tables with schema validation and NULLS LAST sorting", async () => {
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

test("parallel audit regressions: Karlovy Vary, VZP clean token search, cgm_signal_code, SUKL numeric months, OZP exactness", async () => {
  // 1. Karlovy Vary works as city, district, AND region (plus Prague 4, Pardubice, Hradec Kralove)
  assert.ok(
    Number(
      (await executeMcpTool("t1d_find_clinics", { municipality: "Karlovy Vary" }, diskLoader))
        .structuredContent?.["total_matched"]
    ) >= 1
  );
  assert.ok(
    Number(
      (await executeMcpTool("t1d_find_clinics", { district: "Karlovy Vary" }, diskLoader))
        .structuredContent?.["total_matched"]
    ) >= 1
  );
  assert.equal(
    (await executeMcpTool("t1d_get_district_care", { district: "Karlovy Vary" }, diskLoader))
      .isError,
    undefined
  );
  assert.ok(
    Number(
      (await executeMcpTool("t1d_find_clinics", { municipality: "Prague 4" }, diskLoader))
        .structuredContent?.["total_matched"]
    ) >= 10
  );
  assert.equal(
    (await executeMcpTool("t1d_get_district_care", { region: "Pardubice" }, diskLoader)).isError,
    undefined
  );
  assert.equal(
    (await executeMcpTool("t1d_get_district_care", { region: "Hradec Kralove" }, diskLoader))
      .isError,
    undefined
  );
  assert.equal(
    (await executeMcpTool("t1d_get_district_care", { region: "Usti nad Labem" }, diskLoader))
      .isError,
    undefined
  );
  assert.equal(
    (await executeMcpTool("t1d_find_clinics", { district: "Prague" }, diskLoader))
      .structuredContent?.["total_matched"],
    132
  );

  // 2. VZP clean search: no digit bleed from vzp_code/group, libra->libre, Dexcom 7 -> G7 #1, cgm_signal_code works, pack_size included
  const libre2 = await executeMcpTool("t1d_search_vzp_devices", { query: "Libre 2" }, diskLoader);
  const libre2Codes = (libre2.structuredContent?.["devices"] as Array<{ vzp_code: string }>).map(
    (d) => d.vzp_code
  );
  assert.ok(
    !libre2Codes.includes("5018789"),
    "Libre 2 must never match Libre 3Plus via group 05.02.05.01"
  );

  const g4 = await executeMcpTool("t1d_search_vzp_devices", { query: "Guardian 4" }, diskLoader);
  const g4Codes = (g4.structuredContent?.["devices"] as Array<{ vzp_code: string }>).map(
    (d) => d.vzp_code
  );
  assert.ok(
    !g4Codes.includes("5008431"),
    "Guardian 4 must never match Link 3 via vzp_code digit 4"
  );

  const dex7 = await executeMcpTool("t1d_search_vzp_devices", { query: "Dexcom 7" }, diskLoader);
  assert.equal(
    (dex7.structuredContent?.["devices"] as Array<{ vzp_code: string }>)[0]!["vzp_code"],
    "5016549"
  );

  const libra = await executeMcpTool("t1d_search_vzp_devices", { query: "libra" }, diskLoader);
  assert.ok(
    String((libra.structuredContent?.["devices"] as Array<{ name: string }>)[0]!["name"])
      .toLowerCase()
      .includes("libre")
  );

  const sigCodes = await executeMcpTool(
    "t1d_search_vzp_devices",
    { category: "cgm_signal_code" },
    diskLoader
  );
  assert.equal(sigCodes.structuredContent?.["total_matched"], 9);

  const pumps = await executeMcpTool("t1d_search_vzp_devices", { query: "pumpa" }, diskLoader);
  assert.equal(pumps.structuredContent?.["total_matched"], 11);

  const ypso = await executeMcpTool("t1d_search_vzp_devices", { query: "YpsoPump" }, diskLoader);
  const ypsoCodes = (ypso.structuredContent?.["devices"] as Array<{ vzp_code: string }>).map(
    (d) => d.vzp_code
  );
  assert.ok(ypsoCodes.includes("5015109"), "YpsoPump must include mylife Loop-CamAPS FX");

  const strips = await executeMcpTool(
    "t1d_search_vzp_devices",
    { query: "test strips" },
    diskLoader
  );
  assert.ok(Number(strips.structuredContent?.["total_matched"]) >= 5);

  const firstDev = (dex7.structuredContent?.["devices"] as Array<Record<string, unknown>>)[0]!;
  assert.ok(
    "pack_size" in firstDev &&
      "unit_reimbursement_czk" in firstDev &&
      "reimbursement_tier2_czk" in firstDev
  );

  // 3. SUKL numeric month sort (1..12), glucagon 2026 provisional + form filter, opaque suppression_flag (no "secondary")
  const insMonths = await executeMcpTool(
    "t1d_get_sukl_dispensing",
    { kind: "insulin", region: "CZ", year: 2025, insulin_group: "fast_acting", container: "pen" },
    diskLoader
  );
  assert.deepEqual(
    (insMonths.structuredContent?.["rows"] as Array<{ month: number }>).map((r) => r.month),
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
  );
  const glu2026 = await executeMcpTool(
    "t1d_get_sukl_dispensing",
    { kind: "glucagon", region: "CZ", form: "nasal" },
    diskLoader
  );
  assert.equal(glu2026.structuredContent?.["provisional"], true);
  assert.match(
    (glu2026.structuredContent?.["caveats"] as string[]).join(" "),
    /PROVISIONAL DATA PRESENT/
  );
  const secCheck = await executeMcpTool(
    "t1d_get_sukl_dispensing",
    { kind: "glucagon", region: "CZ051", year: 2022 },
    diskLoader
  );
  for (const r of secCheck.structuredContent?.["rows"] as Array<{ suppression_flag: string }>) {
    assert.notEqual(r.suppression_flag, "secondary", "suppression_flag must stay opaque");
  }

  // 4. insurer_name="OZP" never mixes VoZP; existing year + empty text filter never falsely blames year
  const ozp = await executeMcpTool(
    "t1d_query_dataset",
    { dataset: "t1d-devices-by-insurer", filters: { year: 2025, insurer_name: "OZP" }, limit: 50 },
    diskLoader
  );
  assert.deepEqual(
    [
      ...new Set(
        (ozp.structuredContent?.["rows"] as Array<{ insurer_name: string }>).map(
          (r) => r.insurer_name
        )
      ),
    ],
    ["OZP"]
  );
  assert.ok(
    !(ozp.structuredContent?.["caveats"] as string[]).some((c) =>
      c.includes("EXACT-MATCH NARROWING")
    ),
    "OZP has no other word-boundary partial matches so must not emit narrowing caveat"
  );

  // Exact-match narrowing discloses dropped partial matches in caveats (<= 5 and > 5 preview).
  const fiasp = await executeMcpTool(
    "t1d_query_dataset",
    {
      dataset: "t1d-insulins-products-by-age",
      filters: { year: 2025, medicine_name: "Fiasp" },
      limit: 20,
    },
    diskLoader
  );
  const fiaspCaveats = (fiasp.structuredContent?.["caveats"] as string[]).join(" | ");
  assert.match(fiaspCaveats, /EXACT-MATCH NARROWING/);
  assert.match(fiaspCaveats, /FIASP FLEXTOUCH/);
  assert.match(fiaspCaveats, /FIASP PENFILL/);

  const humalog = await executeMcpTool(
    "t1d_query_dataset",
    {
      dataset: "t1d-insulins-products-by-age",
      filters: { year: 2025, medicine_name: "Humalog" },
      limit: 20,
    },
    diskLoader
  );
  const humalogCaveats = (humalog.structuredContent?.["caveats"] as string[]).join(" | ");
  assert.match(humalogCaveats, /EXACT-MATCH NARROWING/);
  assert.match(humalogCaveats, /and \d+ more/);

  const pragueNarrow = await executeMcpTool(
    "t1d_query_dataset",
    { dataset: "t1d-ndr-by-district", filters: { district_name: "Prague" }, limit: 10 },
    diskLoader
  );
  const pragueCaveats = (pragueNarrow.structuredContent?.["caveats"] as string[]).join(" | ");
  assert.match(pragueCaveats, /EXACT-MATCH NARROWING/);
  assert.match(pragueCaveats, /Praha-východ/);
  assert.match(pragueCaveats, /Praha-západ/);

  const zeroWithValidYear = await executeMcpTool(
    "t1d_query_dataset",
    {
      dataset: "t1d-insulins-products-by-age",
      filters: { year: 2025, medicine_name: "NeexistujiciLekXYZ" },
    },
    diskLoader
  );
  assert.equal(zeroWithValidYear.isError, undefined);
  assert.equal(zeroWithValidYear.structuredContent?.["total_matched"], 0);

  // 5. Catalog search: pojistovny finds t1d-devices-by-insurer, okresy finds districts, OZP != rozpad, EU != neuvedeno
  const poj = await executeMcpTool("t1d_list_datasets", { query: "pojišťovny" }, diskLoader);
  assert.ok(Number(poj.structuredContent?.["total_matched"]) >= 1);
  const okr = await executeMcpTool("t1d_list_datasets", { query: "okresy" }, diskLoader);
  assert.ok(Number(okr.structuredContent?.["total_matched"]) >= 4);
  const euRes = await executeMcpTool("t1d_list_datasets", { query: "EU" }, diskLoader);
  assert.ok(euRes.isError === true || Number(euRes.structuredContent?.["total_matched"]) <= 2);

  // 6. Strict input validation: 200-char cap, hex/empty filters rejected, changelog vzp_code validated
  assert.equal(
    (await executeMcpTool("t1d_list_datasets", { query: "a".repeat(250) }, diskLoader)).isError,
    true
  );
  assert.equal(
    (
      await executeMcpTool(
        "t1d_query_dataset",
        { dataset: "t1d-ndr-trends", filters: { year: "0x7e9" } },
        diskLoader
      )
    ).isError,
    true
  );
  assert.equal(
    (
      await executeMcpTool(
        "t1d_query_dataset",
        { dataset: "t1d-ndr-trends", filters: { cohort: "" } },
        diskLoader
      )
    ).isError,
    true
  );
  assert.equal(
    (await executeMcpTool("t1d_get_vzp_changelog", { vzp_code: "bad" }, diskLoader)).isError,
    true
  );
  assert.equal(
    (await executeMcpTool("t1d_search_vzp_devices", { vzp_code: "   " }, diskLoader)).isError,
    true
  );
});

function matchesJsonType(value: unknown, expected: string | readonly string[]): boolean {
  const allowed = Array.isArray(expected) ? expected : [expected];
  return allowed.some((t) => {
    if (t === "null") return value === null;
    if (t === "array") return Array.isArray(value);
    if (t === "object") return value !== null && typeof value === "object" && !Array.isArray(value);
    if (t === "integer") return typeof value === "number" && Number.isInteger(value);
    return typeof value === t;
  });
}

function assertMatchesOutputSchema(toolName: string, structured: Record<string, unknown>): void {
  const tool = MCP_TOOLS.find((t) => t.name === toolName);
  assert.ok(tool, `Unknown tool ${toolName}`);
  const schema = tool.outputSchema as {
    required?: string[];
    properties?: Record<string, { type: string | string[] }>;
  };
  for (const req of schema.required ?? []) {
    assert.ok(req in structured, `${toolName} missing required outputSchema field "${req}"`);
  }
  const props = schema.properties ?? {};
  for (const [key, val] of Object.entries(structured)) {
    const def = props[key];
    assert.ok(def, `${toolName} emitted undeclared structuredContent field "${key}"`);
    assert.ok(
      matchesJsonType(val, def.type),
      `${toolName}.${key} failed type check: expected ${JSON.stringify(def.type)}, got ${typeof val}`
    );
  }
}

test("all 8 tools conform strictly to outputSchema and all 42 datasets query cleanly in t1d_query_dataset", async () => {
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
  assert.match(chgCaveats, /original VZP catalog effective date/);
});
