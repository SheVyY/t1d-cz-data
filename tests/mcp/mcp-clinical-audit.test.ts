// Clinical, epidemiological, and biostatistical integrity tests for the MCP layer.
// Guards against silent cohort/sex/region mixing, missing provisional warnings, missing
// register-artifact caveats, and medical/product recommendation violations.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { SERVER_PURPOSE } from "../../src/mcp-provenance.ts";
import { isExactMatchColumn } from "../../src/mcp-clinical-caveats.ts";
import { MCP_SERVER_INSTRUCTIONS } from "../../src/mcp-instructions.ts";
import { ALL_DATASET_NAMES } from "../../src/mcp-tool-defs.ts";
import { executeMcpTool, readMcpResource, type McpDataLoader } from "../../src/mcp-tools.ts";
import { withHiddenCell } from "./hidden-cell.ts";

const PROCESSED = path.join(process.cwd(), "data", "processed");
const diskLoader: McpDataLoader = async (filename: string) =>
  JSON.parse(await readFile(path.join(PROCESSED, filename), "utf8")) as unknown;

test("MCP server instructions enforce zero medical/dosing advice and zero product/clinic rankings", () => {
  assert.match(MCP_SERVER_INSTRUCTIONS, /no advice on treatment, insulin, doses/);
  assert.match(MCP_SERVER_INSTRUCTIONS, /no best or worst pump, sensor, insurer, clinic/);
  assert.match(MCP_SERVER_INSTRUCTIONS, /null count is hidden to protect privacy/);
  assert.equal(isExactMatchColumn("sex"), true);
  assert.equal(isExactMatchColumn("cohort"), true);
  assert.equal(isExactMatchColumn("region_code"), true);
  assert.equal(isExactMatchColumn("icd10_code"), true);
  assert.equal(isExactMatchColumn("medicine_name"), false);
});

test("exact-match code/enum filters never mix male/female, cohorts, CZ/regions, or ICD-10 subcodes", async () => {
  // 1. sex="male" must NEVER include "female"
  const maleOnly = await executeMcpTool(
    "t1d_query_dataset",
    { dataset: "t1d-ndr-age-sex-tech", filters: { sex: "male", year: 2025 }, limit: 50 },
    diskLoader
  );
  assert.equal(maleOnly.isError, undefined);
  const maleRows = maleOnly.structuredContent?.["rows"] as Array<{ sex: string }>;
  assert.ok(maleRows.length >= 6);
  assert.deepEqual([...new Set(maleRows.map((r) => r.sex))], ["male"]);

  // 2. cohort="youth_0_19" must NEVER mix in "youth_0_19_insulin_only"
  const youthAll = await executeMcpTool(
    "t1d_query_dataset",
    { dataset: "t1d-ndr-trends", filters: { cohort: "youth_0_19", year: 2025 } },
    diskLoader
  );
  assert.equal(youthAll.isError, undefined);
  const youthRows = youthAll.structuredContent?.["rows"] as Array<{ cohort: string }>;
  assert.equal(youthRows.length, 1);
  assert.equal(youthRows[0]!.cohort, "youth_0_19");

  // 3. region_code="CZ" must NEVER match CZ010..CZ080
  const czOnly = await executeMcpTool(
    "t1d_query_dataset",
    { dataset: "sukl-glucagon-dispensing-by-region", filters: { region_code: "CZ", year: 2025 } },
    diskLoader
  );
  assert.equal(czOnly.isError, undefined);
  const czRows = czOnly.structuredContent?.["rows"] as Array<{ region_code: string }>;
  assert.deepEqual([...new Set(czRows.map((r) => r.region_code))], ["CZ"]);

  // 4. icd10_code="E10" on 4-char subcode table must return actionable error listing E10.0..E10.9
  const badSubcode = await executeMcpTool(
    "t1d_query_dataset",
    { dataset: "t1d-hospitalizations-e10-subcodes", filters: { icd10_code: "E10", year: 2025 } },
    diskLoader
  );
  assert.equal(badSubcode.isError, true);
  assert.match(badSubcode.content[0]!.text, /E10\.1/);

  // 5. district="Prague" resolves cleanly to Hlavní město Praha (CZ0100), not 3 Prague districts
  const prague = await executeMcpTool("t1d_get_district_care", { district: "Prague" }, diskLoader);
  assert.equal(prague.isError, undefined);
  const dists = prague.structuredContent?.["districts"] as Array<{ district_code: string }>;
  assert.equal(dists.length, 1);
  assert.equal(dists[0]!.district_code, "CZ0100");
});

test("specialist clinical caveats trigger automatically for provisional years, pump flow, eRecept, DKA, onset, transition, procedures, and SDC nulls", async () => {
  const cases: Array<[string, Record<string, unknown>, RegExp]> = [
    ["t1d-devices-e10", { year: 2026 }, /PROVISIONAL DATA PRESENT/],
    ["t1d-devices-e10", { year: 2025 }, /48-MONTH VS 12-MONTH PUMP DISTORTION/],
    ["t1d-devices-e10", { year: 2025 }, /DO NOT SUM ACROSS ROWS/],
    ["t1d-insulins-e10", { year: 2025 }, /84\.5%/],
    [
      "t1d-hospitalizations-e10-subcodes",
      { year: 2025, icd10_code: "E10.1" },
      /CODING SHIFT & EPISODE SCOPE/,
    ],
    ["t1d-ndr-onset-adoption", { year: 2022 }, /2022 SPIKE/],
    ["t1d-ndr-transition", { age: 19, sex: "all" }, /REPEATED MEASURES/],
    [
      "t1d-ndr-transition-cohort",
      { cohort_id: "cohort_2018_age16", sex: "all" },
      /ITT DENOMINATOR/,
    ],
    ["t1d-devices-e10", { year: 2025 }, /UPSTREAM PASS-THROUGH/],
    [
      "t1d-pregnancy-hospitalizations-o24",
      { year: 2025, icd10_code: "O24.0" },
      /PREGNANCY O24 SCOPE/,
    ],
    ["t1d-device-prescribing-by-region", { year: 2025 }, /PERSON-MONTHS/],
    ["t1d-regional-rates-esp2013", { year: 2025 }, /Byar Poisson/],
    [
      "t1d-ndr-strict-insulin-only",
      { year: 2025, age_band: "all", sex: "all" },
      /LOOKBACK ARTIFACT/,
    ],
    ["t1d-procedures-e10", { year: 2025 }, /13111-13114/],
    [
      "t1d-ndr-by-district",
      { district_code: "CZ0201", cohort: "youth_0_19_insulin_only" },
      /HIDDEN FOR PRIVACY/,
    ],
    [
      "t1d-ndr-by-district",
      { district_code: "CZ0201", cohort: "youth_0_19_insulin_only" },
      /NO RANKING/,
    ],
    ["t1d-ndr-strict-insulin-only", { year: 2025, age_band: "all", sex: "all" }, /34,294/],
  ];

  for (const [dataset, filters, expectedPattern] of cases) {
    const res = await executeMcpTool(
      "t1d_query_dataset",
      { dataset, filters, limit: 10 },
      withHiddenCell(diskLoader)
    );
    assert.equal(res.isError, undefined, `Query failed for ${dataset}: ${res.content[0]!.text}`);
    const caveats = (res.structuredContent?.["caveats"] as string[]).join(" | ");
    assert.match(caveats, expectedPattern, `${dataset} missing clinical caveat ${expectedPattern}`);
    assert.equal(res.structuredContent?.["purpose"], SERVER_PURPOSE, dataset);
  }
});

test("typed numeric & boolean filters never fall back to substring matching and coerce clean LLM strings", async () => {
  // age="1" must NEVER substring-match ages 14..19 or 21!
  const age1 = await executeMcpTool(
    "t1d_query_dataset",
    { dataset: "t1d-ndr-transition", filters: { age: "1", sex: "all" } },
    diskLoader
  );
  assert.equal(age1.isError, undefined);
  assert.equal(age1.structuredContent?.["total_matched"], 0);

  // Clean stringified integer "2025" and boolean "true" coerce properly
  const strYear = await executeMcpTool(
    "t1d_query_dataset",
    { dataset: "t1d-devices-e10", filters: { year: "2026", provisional: "true" }, limit: 5 },
    diskLoader
  );
  assert.equal(strYear.isError, undefined);
  assert.ok(Number(strYear.structuredContent?.["total_matched"]) >= 1);

  // Malformed integer/boolean filters error clearly
  assert.equal(
    (
      await executeMcpTool(
        "t1d_query_dataset",
        { dataset: "t1d-ndr-trends", filters: { year: "abc" } },
        diskLoader
      )
    ).isError,
    true
  );
  assert.equal(
    (
      await executeMcpTool(
        "t1d_query_dataset",
        { dataset: "t1d-devices-e10", filters: { provisional: "maybe" } },
        diskLoader
      )
    ).isError,
    true
  );

  // Offset past end returns clean 0 slice without crashing
  const pastEnd = await executeMcpTool(
    "t1d_find_clinics",
    { region: "CZ010", limit: 50, offset: 500 },
    diskLoader
  );
  assert.equal(pastEnd.isError, undefined);
  assert.equal(pastEnd.structuredContent?.["returned"], 0);
  assert.equal(pastEnd.structuredContent?.["truncated"], false);
});

test("specialized tools stay bit-for-bit consistent with t1d_query_dataset and all 42 JSONs are free of control/BiDi chars", async () => {
  const specTrend = await executeMcpTool(
    "t1d_get_trends",
    {
      cohort: "youth_0_19_insulin_only",
      from_year: 2025,
      to_year: 2025,
      include_strict_all_age: false,
    },
    diskLoader
  );
  const genTrend = await executeMcpTool(
    "t1d_query_dataset",
    { dataset: "t1d-ndr-trends", filters: { cohort: "youth_0_19_insulin_only", year: 2025 } },
    diskLoader
  );
  assert.deepEqual(specTrend.structuredContent?.["rows"], genTrend.structuredContent?.["rows"]);

  const specVzp = await executeMcpTool(
    "t1d_search_vzp_devices",
    { vzp_code: "5020261" },
    diskLoader
  );
  const genVzp = await executeMcpTool(
    "t1d_query_dataset",
    { dataset: "vzp-diabetes-devices", filters: { vzp_code: "5020261" } },
    diskLoader
  );
  const devSpec = (specVzp.structuredContent?.["devices"] as Array<Record<string, unknown>>)[0]!;
  const devGen = (genVzp.structuredContent?.["rows"] as Array<Record<string, unknown>>)[0]!;
  assert.equal(devSpec["reimbursement_czk"], devGen["reimbursement_czk"]);
  assert.equal(devSpec["max_copay_czk"], devGen["max_copay_czk"]);

  // Scan all 42 published JSON files for NUL bytes or Unicode BiDi override spoofing chars
  const BAD_CONTROL_OR_BIDI = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u202A-\u202E\u2066-\u2069]/;
  for (const ds of ALL_DATASET_NAMES) {
    const raw = await readFile(path.join(PROCESSED, `${ds}.json`), "utf8");
    assert.ok(
      !BAD_CONTROL_OR_BIDI.test(raw),
      `${ds}.json contains unsafe control or BiDi override char`
    );
  }
});

test("anti-hallucination layer explicitly refuses unknown Czech register gaps and unpublished years", async () => {
  assert.match(MCP_SERVER_INSTRUCTIONS, /never estimate or forecast/);

  // 1. t1d://data-gaps resource is readable and grounded in GAPS.md
  const gapsRes = await readMcpResource("t1d://data-gaps", diskLoader);
  assert.match(gapsRes.contents[0]!.text, /HbA1c/);
  assert.match(gapsRes.contents[0]!.text, /AndroidAPS/);
  assert.match(gapsRes.contents[0]!.text, /GAPS.md/);

  // 2. Queries for genuinely unavailable metrics return explicit available_in_public_registers=false + do_not_fabricate=true
  for (const gapQuery of ["Time in Range", "waiting times", "AndroidAPS", "dosing"]) {
    const res = await executeMcpTool("t1d_list_datasets", { query: gapQuery }, diskLoader);
    assert.equal(res.isError, undefined, `${gapQuery} should return authoritative gap notice`);
    assert.equal(res.structuredContent?.["available_in_public_registers"], false);
    assert.equal(res.structuredContent?.["do_not_fabricate"], true);
    assert.equal(res.structuredContent?.["total_matched"], 0);
    assert.ok(Array.isArray(res.structuredContent?.["known_data_gaps"]));
  }

  // 3. Partial overlap (HbA1c) returns VZP procedure dataset PLUS explicit known_data_gaps warning!
  const hba1c = await executeMcpTool("t1d_list_datasets", { query: "HbA1c" }, diskLoader);
  assert.equal(hba1c.isError, undefined);
  assert.ok(Number(hba1c.structuredContent?.["total_matched"]) >= 1);
  assert.ok(Array.isArray(hba1c.structuredContent?.["known_data_gaps"]));
  // Causes are published only as E10 or E11-E14, so the table comes with the gap, too.
  const cause = await executeMcpTool("t1d_list_datasets", { query: "cause of death" }, diskLoader);
  assert.ok(Number(cause.structuredContent?.["total_matched"]) >= 1);
  assert.ok(Array.isArray(cause.structuredContent?.["known_data_gaps"]));

  // Ranges come from the tables, so a new year in the registers does not stop the data refresh.
  const range = async (table: string) => {
    const file = (await diskLoader(`${table}.json`)) as { rows: { year: number }[] };
    const years = file.rows.map((r) => r.year);
    return { min: Math.min(...years), max: Math.max(...years) };
  };
  const [ndr, hosp, sukl] = await Promise.all([
    range("t1d-ndr-trends"),
    range("t1d-hospitalizations-e10"),
    range("sukl-insulin-dispensing-by-region"),
  ]);

  // 4. Unpublished years explicitly cite real min-max range and forbid extrapolation
  const futureNdr = await executeMcpTool(
    "t1d_get_trends",
    { from_year: ndr.max + 1, to_year: ndr.max + 1 },
    diskLoader
  );
  assert.equal(futureNdr.isError, true);
  assert.match(futureNdr.content[0]!.text, new RegExp(`${ndr.min}-${ndr.max}`));
  assert.match(futureNdr.content[0]!.text, /Do NOT extrapolate/);

  const futureHosp = await executeMcpTool(
    "t1d_query_dataset",
    { dataset: "t1d-hospitalizations-e10", filters: { year: hosp.max + 1 } },
    diskLoader
  );
  assert.equal(futureHosp.isError, true);
  assert.match(futureHosp.content[0]!.text, new RegExp(`${hosp.min}-${hosp.max}`));
  assert.match(futureHosp.content[0]!.text, /Do NOT extrapolate/);

  const futureSukl = await executeMcpTool(
    "t1d_get_sukl_dispensing",
    { kind: "insulin", region: "CZ", year: sukl.max + 1 },
    diskLoader
  );
  assert.equal(futureSukl.isError, true);
  assert.match(futureSukl.content[0]!.text, new RegExp(`${sukl.min}-${sukl.max}`));
  assert.match(futureSukl.content[0]!.text, /Do NOT extrapolate/);
});

test("VZP search handles codebook spacing quirks (Libre 2 Plus / 3 Plus / multi-word) and Benesov explains complementary SDC", async () => {
  const libre2 = await executeMcpTool(
    "t1d_search_vzp_devices",
    { query: "Libre 2 Plus" },
    diskLoader
  );
  assert.equal(libre2.isError, undefined);
  assert.equal(
    (libre2.structuredContent?.["devices"] as Array<Record<string, unknown>>)[0]!["vzp_code"],
    "5018758"
  );

  const libre3 = await executeMcpTool(
    "t1d_search_vzp_devices",
    { query: "Libre 3 Plus" },
    diskLoader
  );
  assert.equal(libre3.isError, undefined);
  assert.equal(
    (libre3.structuredContent?.["devices"] as Array<Record<string, unknown>>)[0]!["vzp_code"],
    "5018789"
  );

  const g7 = await executeMcpTool(
    "t1d_search_vzp_devices",
    { query: "Dexcom G7 senzor" },
    diskLoader
  );
  assert.equal(g7.isError, undefined);
  assert.equal(
    (g7.structuredContent?.["devices"] as Array<Record<string, unknown>>)[0]!["vzp_code"],
    "5016549"
  );

  const benesov = await executeMcpTool(
    "t1d_get_district_care",
    { district: "Benesov" },
    withHiddenCell(diskLoader)
  );
  assert.equal(benesov.isError, undefined);
  const caveats = (benesov.structuredContent?.["caveats"] as string[]).join(" ");
  assert.match(caveats, /Large counts are hidden as well as small ones/);
  assert.doesNotMatch(caveats, /fewer than 5|< 5/);
});
