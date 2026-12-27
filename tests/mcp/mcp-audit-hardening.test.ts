// Regression tests for MCP geographic aliases, unambiguous SUKL region/month/0-hit handling,
// VZP changelog/signal-code lookup, clinical caveats, destination district matching,
// contradictory clinic filters, and protocol/error hardening.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { SERVER_PURPOSE } from "../../src/mcp-provenance.ts";
import { buildClinicalCaveats } from "../../src/mcp-clinical-caveats.ts";
import { isRegionCityAlias, normPlace, resolveSingleRegion } from "../../src/mcp-geo.ts";
import { handleMcpHttpRequest } from "../../src/mcp-protocol.ts";
import { executeMcpTool, type McpDataLoader } from "../../src/mcp-tools.ts";
import { rpc } from "./mcp-test-client.ts";

const PROCESSED = path.join(process.cwd(), "data", "processed");
const diskLoader: McpDataLoader = async (filename: string) =>
  JSON.parse(await readFile(path.join(PROCESSED, filename), "utf8")) as unknown;

test("normPlace resolves space-separated Prague and Pilsen district aliases without breaking numbered districts", async () => {
  assert.equal(normPlace("Prague West"), "praha-zapad");
  assert.equal(normPlace("Prague East"), "praha-vychod");
  assert.equal(normPlace("Pilsen City"), "plzen-mesto");
  assert.equal(normPlace("Pilsen North"), "plzen-sever");
  assert.equal(normPlace("Pilsen South"), "plzen-jih");
  assert.equal(normPlace("Prague 4"), "praha 4");
  assert.equal(normPlace("Pilsen 1"), "plzen 1");

  const expectedCodes: Array<[string, string]> = [
    ["Prague West", "CZ020A"],
    ["Prague East", "CZ0209"],
    ["Pilsen City", "CZ0323"],
    ["Pilsen North", "CZ0325"],
    ["Pilsen South", "CZ0324"],
  ];
  for (const [alias, expectedCode] of expectedCodes) {
    const res = await executeMcpTool("t1d_get_district_care", { district: alias }, diskLoader);
    assert.equal(res.isError, undefined, `district="${alias}" should resolve cleanly`);
    const districts = res.structuredContent?.["districts"] as Array<{ district_code: string }>;
    assert.equal(districts.length, 1, `district="${alias}" should match exactly 1 district`);
    assert.equal(districts[0]!.district_code, expectedCode);
  }
});

test("t1d_get_sukl_dispensing rejects ambiguous regions, allows valid 0-hit filters, and errors accurately on unpublished months", async () => {
  // Ambiguous substring region must return isError=true listing matching regions (never mix under first row).
  for (const badRegion of ["morav", "kraj"]) {
    const amb = await executeMcpTool(
      "t1d_get_sukl_dispensing",
      { kind: "insulin", region: badRegion, year: 2025 },
      diskLoader
    );
    assert.equal(amb.isError, true, `region="${badRegion}" must be rejected as ambiguous`);
    assert.match(amb.content[0]!.text, /Ambiguous SUKL region/);
    assert.match(amb.content[0]!.text, /CZ064/);
  }
  const moravRes = await executeMcpTool(
    "t1d_get_sukl_dispensing",
    { kind: "insulin", region: "morav", year: 2025 },
    diskLoader
  );
  assert.match(moravRes.content[0]!.text, /CZ080/);

  // Unambiguous single substring still resolves cleanly to 1 region; duplicate exact match reports ambiguous.
  const singlePartial = resolveSingleRegion(
    new Map([
      ["CZ052", "Královéhradecký kraj"],
      ["CZ053", "Pardubický kraj"],
    ]),
    "hradec"
  );
  assert.deepEqual(singlePartial, { status: "ok", code: "CZ052", name: "Královéhradecký kraj" });
  const dupExact = resolveSingleRegion(
    new Map([
      ["CZ010", "Praha"],
      ["CZ011", "Praha"],
    ]),
    "Prague"
  );
  assert.equal(dupExact.status, "ambiguous");

  // Valid 0-hit filter combination (basal_glp1_combo has no vials in 2025) must return normal total_matched=0.
  const zeroCombo = await executeMcpTool(
    "t1d_get_sukl_dispensing",
    {
      kind: "insulin",
      region: "CZ",
      year: 2025,
      insulin_group: "basal_glp1_combo",
      container: "vial",
    },
    diskLoader
  );
  assert.equal(zeroCombo.isError, undefined);
  assert.equal(zeroCombo.structuredContent?.["total_matched"], 0);
  assert.equal(zeroCombo.structuredContent?.["region"], "CZ");
  assert.deepEqual(zeroCombo.structuredContent?.["rows"], []);

  // Valid 0-hit glucagon filter (nasal Baqsimi not yet dispensed in 2018) returns normal total_matched=0.
  const zeroGlucagon = await executeMcpTool(
    "t1d_get_sukl_dispensing",
    { kind: "glucagon", region: "CZ", year: 2018, form: "nasal" },
    diskLoader
  );
  assert.equal(zeroGlucagon.isError, undefined);
  assert.equal(zeroGlucagon.structuredContent?.["total_matched"], 0);

  // Month exceeding the latest published 2026 month must return an accurate error citing 1..M.
  const suklInsulinDoc = (await diskLoader("sukl-insulin-dispensing-by-region.json")) as {
    rows: Array<{ year: number; month: number }>;
  };
  const maxMonth2026 = Math.max(
    ...suklInsulinDoc.rows.filter((r) => r.year === 2026).map((r) => r.month)
  );
  if (maxMonth2026 < 12) {
    const nextUnpublished = maxMonth2026 + 1;
    const futureMonth = await executeMcpTool(
      "t1d_get_sukl_dispensing",
      { kind: "insulin", region: "CZ", year: 2026, month: nextUnpublished },
      diskLoader
    );
    assert.equal(futureMonth.isError, true);
    assert.match(futureMonth.content[0]!.text, new RegExp(`Month ${nextUnpublished} of 2026`));
    assert.match(futureMonth.content[0]!.text, new RegExp(`1\\.\\.${maxMonth2026}`));
    assert.match(futureMonth.content[0]!.text, /Do NOT extrapolate/);
  }
});

test("t1d_get_vzp_changelog returns total_matched=0 for valid compared editions and errors on unknown/uncompared editions", async () => {
  const zeroCategory = await executeMcpTool(
    "t1d_get_vzp_changelog",
    { edition: 1152, category: "insulin_pump" },
    diskLoader
  );
  assert.equal(zeroCategory.isError, undefined);
  assert.equal(zeroCategory.structuredContent?.["total_matched"], 0);
  assert.deepEqual(zeroCategory.structuredContent?.["changes"], []);

  const zeroCode = await executeMcpTool(
    "t1d_get_vzp_changelog",
    { edition: 1152, vzp_code: "0142942" },
    diskLoader
  );
  assert.equal(zeroCode.isError, undefined);
  assert.equal(zeroCode.structuredContent?.["total_matched"], 0);

  // Uncompared edition (compared: false) must error cleanly.
  const mockLoader: McpDataLoader = async () => ({
    editions: [
      {
        version: 1152,
        effective_date: "2026-12-01",
        compared: true,
        url: "https://example.cz/1152",
      },
      {
        version: 1150,
        effective_date: "2026-10-01",
        compared: false,
        url: "https://example.cz/1150",
      },
    ],
    rows: [],
  });
  const uncompared = await executeMcpTool("t1d_get_vzp_changelog", { edition: 1150 }, mockLoader);
  assert.equal(uncompared.isError, true);
  assert.match(uncompared.content[0]!.text, /not a compared edition/);
  assert.match(uncompared.content[0]!.text, /1152/);

  // Snapshot without generatedAt returns data_generated_at: null (nullable string in outputSchema).
  const noGenAt = await executeMcpTool("t1d_get_vzp_changelog", { edition: 1152 }, mockLoader);
  assert.equal(noGenAt.isError, undefined);
  assert.equal(noGenAt.structuredContent?.["data_generated_at"], null);

  // City-to-region alias helper flags regional capitals while excluding Prague (NUTS-3 CZ010) and region names.
  for (const city of ["Brno", "Ostrava", "Plzeň", "Pilsen", "České Budějovice"]) {
    assert.equal(isRegionCityAlias(city), true, `${city} should be detected as city alias`);
  }
  for (const reg of ["Praha", "Prague", "South Moravia", "CZ064", "CZ", "Pilsen Region"]) {
    assert.equal(isRegionCityAlias(reg), false, `${reg} should not be flagged as city alias`);
  }
});

test("t1d_search_vzp_devices finds 7-digit 0-reimbursement signal code via query unless active_only=true is explicit", async () => {
  const sigByQuery = await executeMcpTool(
    "t1d_search_vzp_devices",
    { query: "0142942" },
    diskLoader
  );
  assert.equal(sigByQuery.isError, undefined);
  assert.equal(sigByQuery.structuredContent?.["total_matched"], 1);
  const first = (sigByQuery.structuredContent?.["devices"] as Array<Record<string, unknown>>)[0]!;
  assert.equal(first["vzp_code"], "0142942");
  assert.equal(first["category"], "cgm_signal_code");
  assert.equal(first["reimbursement_czk"], 0);

  const explicitActive = await executeMcpTool(
    "t1d_search_vzp_devices",
    { query: "0142942", active_only: true },
    diskLoader
  );
  assert.equal(explicitActive.isError, undefined);
  assert.equal(explicitActive.structuredContent?.["total_matched"], 0);
});

test("t1d_query_dataset emits SUKL 2026 provisional and package caveats and normalizes top_dest_district_name", async () => {
  const sukl2026 = await executeMcpTool(
    "t1d_query_dataset",
    {
      dataset: "sukl-insulin-dispensing-by-region",
      filters: { year: 2026, region_code: "CZ" },
      limit: 5,
    },
    diskLoader
  );
  assert.equal(sukl2026.isError, undefined);
  const sukl2026Doc = (await diskLoader("sukl-insulin-dispensing-by-region.json")) as {
    rows: Array<{ year: number; month: number }>;
  };
  const maxMonth2026 = Math.max(
    ...sukl2026Doc.rows.filter((r) => r.year === 2026).map((r) => r.month)
  );
  const caveats2026 = (sukl2026.structuredContent?.["caveats"] as string[]).join(" | ");
  if (maxMonth2026 < 12) {
    assert.match(caveats2026, /PROVISIONAL DATA PRESENT/);
    assert.match(caveats2026, new RegExp(`1\\.\\.${maxMonth2026}`));
  }
  assert.match(caveats2026, /packages/i);
  assert.match(caveats2026, /< 5/);
  assert.match(caveats2026, /t1d-cz-data/);

  const sukl2025 = await executeMcpTool(
    "t1d_query_dataset",
    {
      dataset: "sukl-insulin-dispensing-by-region",
      filters: { year: 2025, region_code: "CZ" },
      limit: 5,
    },
    diskLoader
  );
  assert.equal(sukl2025.isError, undefined);
  const caveats2025 = (sukl2025.structuredContent?.["caveats"] as string[]).join(" | ");
  assert.ok(
    !caveats2025.includes("PROVISIONAL DATA PRESENT"),
    "full 12-month 2025 is not provisional"
  );
  assert.match(caveats2025, /packages/i);

  // maxMonthByYear top-level metadata is also honored by buildClinicalCaveats.
  const synthCaveats = buildClinicalCaveats(
    "sukl-insulin-dispensing-by-region",
    "",
    [{ year: 2026, month: 8 }],
    ["year", "month"],
    { maxMonthByYear: { "2026": 8 } }
  ).join(" | ");
  assert.match(synthCaveats, /PROVISIONAL DATA PRESENT/);
  assert.match(synthCaveats, /1\.\.8/);

  // top_dest_district_name: "Prague" matches ONLY "Hlavní město Praha" (never Praha-západ).
  const destPrague = await executeMcpTool(
    "t1d_query_dataset",
    {
      dataset: "t1d-device-commuting-by-district",
      filters: { top_dest_district_name: "Prague" },
      limit: 50,
    },
    diskLoader
  );
  assert.equal(destPrague.isError, undefined);
  const destRows = destPrague.structuredContent?.["rows"] as Array<{
    top_dest_district_name: string;
  }>;
  assert.ok(destRows.length >= 10);
  assert.deepEqual(
    [...new Set(destRows.map((r) => r.top_dest_district_name))],
    ["Hlavní město Praha"]
  );

  const destPragueWest = await executeMcpTool(
    "t1d_query_dataset",
    {
      dataset: "t1d-device-commuting-by-district",
      filters: { top_dest_district_name: "Prague West" },
      limit: 10,
    },
    diskLoader
  );
  assert.equal(destPragueWest.isError, undefined);
  const westRows = destPragueWest.structuredContent?.["rows"] as Array<{
    top_dest_district_name: string;
  }>;
  assert.ok(westRows.length >= 1);
  assert.deepEqual([...new Set(westRows.map((r) => r.top_dest_district_name))], ["Praha-západ"]);
});

test("t1d_find_clinics, t1d_get_district_care, and t1d_get_trends enforce guardrails and unpublished-year caveats", async () => {
  // Contradictory region + district in t1d_find_clinics errors cleanly.
  const conflict = await executeMcpTool(
    "t1d_find_clinics",
    { region: "South Moravia", district: "Prague" },
    diskLoader
  );
  assert.equal(conflict.isError, true);
  assert.match(conflict.content[0]!.text, /Contradictory filter/);

  // Ambiguous region in t1d_find_clinics errors cleanly.
  const ambRegion = await executeMcpTool("t1d_find_clinics", { region: "morav" }, diskLoader);
  assert.equal(ambRegion.isError, true);
  assert.match(ambRegion.content[0]!.text, /Ambiguous Czech region/);

  // paediatric_only=true clarifies excluded_natural_person_sites_local covers all specialties + no-medical-advice/no-ranking note.
  const paed = await executeMcpTool(
    "t1d_find_clinics",
    { region: "South Moravia", paediatric_only: true },
    diskLoader
  );
  assert.equal(paed.isError, undefined);
  const paedCaveats = (paed.structuredContent?.["caveats"] as string[]).join(" | ");
  assert.match(paedCaveats, /excluded_natural_person_sites_local/);
  assert.match(paedCaveats, /1 of 28/);
  assert.equal(paed.structuredContent?.["purpose"], SERVER_PURPOSE);

  // t1d_get_district_care includes insulin-only proxy reminder and standard no-medical-advice/no-rankings guardrail.
  const distCare = await executeMcpTool(
    "t1d_get_district_care",
    { district: "Prague" },
    diskLoader
  );
  assert.equal(distCare.isError, undefined);
  const distCaveats = (distCare.structuredContent?.["caveats"] as string[]).join(" | ");
  assert.match(distCaveats, /INSULIN-ONLY REGISTER PROXY/);
  assert.match(distCaveats, /laboratory-confirmed/);
  assert.match(distCaveats, /do not rank districts/i);
  assert.equal(distCare.structuredContent?.["purpose"], SERVER_PURPOSE);

  // t1d_get_trends adds clear unpublished-years caveat when to_year exceeds latest published year.
  const futureToYear = await executeMcpTool(
    "t1d_get_trends",
    { from_year: 2024, to_year: 2027, include_strict_all_age: false },
    diskLoader
  );
  assert.equal(futureToYear.isError, undefined);
  const trendCaveats = (futureToYear.structuredContent?.["caveats"] as string[]).join(" | ");
  assert.match(trendCaveats, /UNPUBLISHED YEARS REQUESTED/);
  assert.match(trendCaveats, /2025/);
  assert.match(trendCaveats, /not yet published/);
});

test("MCP protocol sets X-Content-Type-Options: nosniff on early 403/404 and maps resources/read I/O errors to -32603", async () => {
  const notFound = await handleMcpHttpRequest(
    new Request("http://127.0.0.1/unknown-path", { method: "GET" }),
    diskLoader
  );
  assert.equal(notFound.status, 404);
  assert.equal(notFound.headers.get("x-content-type-options"), "nosniff");

  const badHost = await handleMcpHttpRequest(
    new Request("http://127.0.0.1/mcp", { method: "GET", headers: { Host: "evil.example" } }),
    diskLoader,
    { allowedHosts: new Set(["127.0.0.1:8787"]) }
  );
  assert.equal(badHost.status, 403);
  assert.equal(badHost.headers.get("x-content-type-options"), "nosniff");

  const badOrigin = await handleMcpHttpRequest(
    new Request("http://127.0.0.1/mcp", {
      method: "POST",
      headers: { Origin: "https://evil.example", "Content-Type": "application/json" },
      body: "{}",
    }),
    diskLoader,
    { allowedOrigins: new Set(["http://127.0.0.1:8787"]) }
  );
  assert.equal(badOrigin.status, 403);
  assert.equal(badOrigin.headers.get("x-content-type-options"), "nosniff");

  // Upstream loader failure on a valid resource URI must map to JSON-RPC -32603 and hide internal details.
  const failingLoader: McpDataLoader = async () => {
    throw new Error("ECONNREFUSED 10.0.0.42:8080 /internal/secret/summary-metrics.json");
  };
  const ioErr = await rpc(
    { jsonrpc: "2.0", id: 91, method: "resources/read", params: { uri: "t1d://catalog" } },
    failingLoader
  );
  assert.equal(ioErr?.error?.code, -32603);
  assert.ok(!ioErr?.error?.message.includes("10.0.0.42"), "must not leak internal IP");
  assert.ok(!ioErr?.error?.message.includes("/internal/secret"), "must not leak internal path");

  // Unknown URI still maps to -32602 Invalid params.
  const unknownUri = await rpc(
    { jsonrpc: "2.0", id: 92, method: "resources/read", params: { uri: "t1d://nope" } },
    failingLoader
  );
  assert.equal(unknownUri?.error?.code, -32602);
});
