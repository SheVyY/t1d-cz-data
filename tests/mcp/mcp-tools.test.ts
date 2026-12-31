import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { renderLlmsTxt, type StrictAllAgeSnapshot } from "../../src/llms-txt.ts";
import { sanitizeSuppressionFlag } from "../../src/mcp-helpers.ts";
import { MCP_ALLOWED_FILES, MCP_RESOURCES, MCP_TOOLS } from "../../src/mcp-tool-defs.ts";
import { executeMcpTool, readMcpResource, type McpDataLoader } from "../../src/mcp-tools.ts";
import { DATASET_SCHEMAS } from "../../src/schemas.ts";
import type { SummaryMetrics } from "../../src/summary-metrics.ts";
import { withHiddenCell } from "./hidden-cell.ts";

const ROOT = process.cwd();
const PROCESSED = path.join(ROOT, "data", "processed");

const diskLoader: McpDataLoader = async (filename: string) => {
  const raw = await readFile(path.join(PROCESSED, filename), "utf8");
  return JSON.parse(raw) as unknown;
};

test("docs/llms.txt matches deterministic generator and carries verified figures without dead URLs", async () => {
  const [metrics, strictDoc, committed] = await Promise.all([
    diskLoader("summary-metrics.json") as Promise<SummaryMetrics>,
    diskLoader("t1d-ndr-strict-insulin-only.json") as Promise<{
      rows: Array<StrictAllAgeSnapshot & { age_band: string; sex: string }>;
    }>,
    readFile(path.join(ROOT, "docs", "llms.txt"), "utf8"),
  ]);
  const strictLatest =
    strictDoc.rows
      .filter((r) => r.age_band === "all" && r.sex === "all")
      .sort((a, b) => b.year - a.year)[0] ?? null;

  const generated = renderLlmsTxt(metrics, strictLatest);
  assert.equal(committed, generated, "docs/llms.txt is out of sync; run pnpm sync:docs");
  assert.ok(strictLatest, "the strict all-age table is empty");
  assert.ok(
    committed.includes(Number(strictLatest.patients).toLocaleString("en-US")),
    "expected the newest strict all-age T1D figure"
  );
  assert.ok(
    committed.includes(`${DATASET_SCHEMAS.length} datasets`),
    `expected ${DATASET_SCHEMAS.length} dataset count`
  );
  const llmsHosts = new Set(
    (committed.match(/https:\/\/[^\s)`"'>]+/g) ?? []).map((u) => {
      return new URL(u.replace(/[.,;:]+$/, "")).host;
    })
  );
  assert.ok(llmsHosts.has("data.sjednickou.cz"), "expected canonical portal URL host");
  assert.ok(!committed.includes("\u2014"), "zero em-dashes in llms.txt");
  assert.ok(!llmsHosts.has("mcp.data.sjednickou.cz"), "must not advertise undeployed Worker yet");

  // Also cover null-strict branch for full coverage of renderLlmsTxt.
  const withoutStrict = renderLlmsTxt(metrics, null);
  assert.ok(!withoutStrict.includes("Estimated all-age T1D population"));
  const suppressedStrict = renderLlmsTxt(metrics, {
    year: 2025,
    patients: null,
    all_dm_patients: null,
    share_of_all_dm_pct: null,
    insulin_only_patients: null,
  });
  assert.ok(!suppressedStrict.includes("Estimated all-age T1D population"));
});

test("MCP tool definitions comply with Anthropic read-only best practices and strict schemas", () => {
  assert.equal(MCP_TOOLS.length, 9);
  const names = new Set<string>();
  for (const tool of MCP_TOOLS) {
    assert.match(tool.name, /^t1d_[a-z0-9_]+$/);
    assert.ok(!names.has(tool.name), `duplicate tool name: ${tool.name}`);
    names.add(tool.name);
    assert.ok(tool.title.length >= 10);
    assert.ok(tool.description.length >= 40);
    assert.equal(
      tool.inputSchema["additionalProperties"],
      false,
      `${tool.name} must set additionalProperties: false`
    );
    assert.ok(tool.outputSchema["properties"], `${tool.name} must declare outputSchema`);
    assert.deepEqual(tool.annotations, {
      title: tool.annotations.title,
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    });
  }
  assert.equal(MCP_RESOURCES.length, 4);
  // Two more files: the inventory and the list of official sources.
  assert.equal(MCP_ALLOWED_FILES.size, DATASET_SCHEMAS.length + 2);
});

test("t1d_list_datasets filters by section and keyword and rejects unknown params", async () => {
  const all = await executeMcpTool("t1d_list_datasets", {}, diskLoader);
  assert.equal(all.isError, undefined);
  assert.equal(all.structuredContent?.["total_matched"], DATASET_SCHEMAS.length);
  assert.ok(
    Buffer.byteLength(all.content[0]!.text, "utf8") < 16_000,
    "full dataset listing must stay compact (< 16 KB) to protect agent context budget"
  );
  const detailed = await executeMcpTool(
    "t1d_list_datasets",
    { query: "ketoacidoza", include_details: true },
    diskLoader
  );
  assert.ok(
    (detailed.structuredContent?.["datasets"] as Array<Record<string, unknown>>)[0]![
      "methodology_note_cs"
    ]
  );
  assert.equal(all.structuredContent?.["license"], "CC BY 4.0");
  assert.ok(
    String(all.structuredContent?.["source_url"]).startsWith("https://data.sjednickou.cz/")
  );

  const sukl = await executeMcpTool("t1d_list_datasets", { section: "6" }, diskLoader);
  assert.equal(sukl.isError, undefined);
  assert.ok(Number(sukl.structuredContent?.["total_matched"]) >= 2);

  const dka = await executeMcpTool("t1d_list_datasets", { query: "ketoacidoza" }, diskLoader);
  assert.equal(dka.isError, undefined);
  assert.ok(Number(dka.structuredContent?.["total_matched"]) >= 1);

  const empty = await executeMcpTool(
    "t1d_list_datasets",
    { query: "nonexistent-xyz-999" },
    diskLoader
  );
  assert.equal(empty.isError, true);

  const badParam = await executeMcpTool("t1d_list_datasets", { bogus: 1 }, diskLoader);
  assert.equal(badParam.isError, true);
  assert.match(badParam.content[0]!.text, /Unknown parameter/);
});

test("t1d_get_trends returns strict all-age estimate, supports sex split, and rejects bad params", async () => {
  const res = await executeMcpTool(
    "t1d_get_trends",
    { cohort: "youth_0_19_insulin_only", from_year: 2020, to_year: 2025 },
    diskLoader
  );
  assert.equal(res.isError, undefined);
  const rows = res.structuredContent?.["rows"] as Array<{ year: number; patients: number }>;
  assert.equal(rows.length, 6);
  const strict = res.structuredContent?.["strict_all_age_latest"] as StrictAllAgeSnapshot;
  const strictTable = (await diskLoader("t1d-ndr-strict-insulin-only.json")) as {
    rows: { year: number; age_band: string; sex: string; patients: number }[];
  };
  const newest = strictTable.rows
    .filter((r) => r.age_band === "all" && r.sex === "all")
    .reduce((a, b) => (b.year > a.year ? b : a));
  assert.equal(strict.year, newest.year);
  assert.equal(strict.patients, newest.patients);

  const female = await executeMcpTool(
    "t1d_get_trends",
    {
      cohort: "youth_0_19_insulin_only",
      sex: "female",
      from_year: 2025,
      to_year: 2025,
      include_strict_all_age: false,
    },
    diskLoader
  );
  assert.equal(female.isError, undefined);
  assert.equal(female.structuredContent?.["strict_all_age_latest"], null);
  assert.equal((female.structuredContent?.["rows"] as unknown[]).length, 1);

  const typoYear = await executeMcpTool("t1d_get_trends", { year: 2025 }, diskLoader);
  assert.equal(typoYear.isError, true);
  assert.match(typoYear.content[0]!.text, /from_year/);

  const inverted = await executeMcpTool(
    "t1d_get_trends",
    { from_year: 2025, to_year: 2020 },
    diskLoader
  );
  assert.equal(inverted.isError, true);

  const noRows = await executeMcpTool(
    "t1d_get_trends",
    { from_year: 2030, to_year: 2032 },
    diskLoader
  );
  assert.equal(noRows.isError, true);
});

test("t1d_get_district_care joins 3 tables and strictly preserves SDC < 5 nulls (Benesov)", async () => {
  const benesov = await executeMcpTool(
    "t1d_get_district_care",
    { district: "Benesov" },
    withHiddenCell(diskLoader)
  );
  assert.equal(benesov.isError, undefined);
  const districts = benesov.structuredContent?.["districts"] as Array<Record<string, unknown>>;
  assert.equal(districts.length, 1);
  assert.equal(districts[0]!["district_code"], "CZ0201");
  assert.equal(districts[0]!["suppression_flag"], "partial");
  assert.equal(districts[0]!["with_any_sensor"], null, "SDC < 5 cell must remain null");
  assert.equal(districts[0]!["pct_any_sensor"], null, "SDC < 5 pct must remain null");
  assert.equal(districts[0]!["cgm_share_ci_low"], null, "SDC < 5 CI must remain null");
  assert.ok(districts[0]!["clinics"], "expected joined clinic counts");
  assert.ok(districts[0]!["device_commuting"], "expected joined commuting data");

  const regionPaged = await executeMcpTool(
    "t1d_get_district_care",
    { region: "Jihomoravsky", limit: 3 },
    diskLoader
  );
  assert.equal(regionPaged.isError, undefined);
  assert.equal(regionPaged.structuredContent?.["returned"], 3);
  assert.equal(regionPaged.structuredContent?.["truncated"], true);
  assert.ok(regionPaged.structuredContent?.["next_hint"]);

  const missing = await executeMcpTool(
    "t1d_get_district_care",
    { district: "Atlantis" },
    diskLoader
  );
  assert.equal(missing.isError, true);

  const ambReg = await executeMcpTool("t1d_get_district_care", { region: "morav" }, diskLoader);
  assert.equal(ambReg.isError, true);
  assert.match(ambReg.content[0]!.text, /Ambiguous Czech region/);
  assert.match(ambReg.content[0]!.text, /CZ064/);
  assert.match(ambReg.content[0]!.text, /CZ080/);

  const unknownReg = await executeMcpTool(
    "t1d_get_district_care",
    { region: "Atlantis" },
    diskLoader
  );
  assert.equal(unknownReg.isError, true);
  assert.match(unknownReg.content[0]!.text, /Unknown Czech region/);
});

test("t1d_search_vzp_devices and t1d_get_vzp_changelog return accurate VZP data and error on misses", async () => {
  const instinct = await executeMcpTool(
    "t1d_search_vzp_devices",
    { vzp_code: "5020261" },
    diskLoader
  );
  assert.equal(instinct.isError, undefined);
  const devices = instinct.structuredContent?.["devices"] as Array<Record<string, unknown>>;
  assert.equal(devices.length, 1);
  assert.equal(devices[0]!["category"], "cgm_sensor");

  const wsQuery = await executeMcpTool(
    "t1d_search_vzp_devices",
    { query: "   ", limit: 3 },
    diskLoader
  );
  assert.equal(wsQuery.isError, undefined);
  assert.equal(wsQuery.structuredContent?.["returned"], 3);

  const sensors = await executeMcpTool(
    "t1d_search_vzp_devices",
    { category: "cgm_sensor", query: "dexcom", active_only: false, limit: 5 },
    diskLoader
  );
  assert.equal(sensors.isError, undefined);
  assert.ok(Number(sensors.structuredContent?.["returned"]) >= 1);

  const noDevice = await executeMcpTool(
    "t1d_search_vzp_devices",
    { vzp_code: "0000000" },
    diskLoader
  );
  assert.equal(noDevice.isError, true);

  const chg = await executeMcpTool(
    "t1d_get_vzp_changelog",
    { edition: 1152, change_type: "added", vzp_code: "5020197" },
    diskLoader
  );
  assert.equal(chg.isError, undefined);
  assert.equal((chg.structuredContent?.["changes"] as unknown[]).length, 1);
  assert.ok(Array.isArray(chg.structuredContent?.["editions"]));

  const noChg = await executeMcpTool("t1d_get_vzp_changelog", { edition: 9999 }, diskLoader);
  assert.equal(noChg.isError, true);
});

test("t1d_get_sukl_dispensing filters cleanly without truncating full year and validates kind", async () => {
  const ins = await executeMcpTool(
    "t1d_get_sukl_dispensing",
    { kind: "insulin", region: "CZ", insulin_group: "fast_acting", container: "pen" },
    diskLoader
  );
  assert.equal(ins.isError, undefined);
  const dispensed = (await diskLoader("sukl-insulin-dispensing-by-region.json")) as {
    rows: { year: number; month: number }[];
  };
  const fullYear = Math.max(...dispensed.rows.filter((r) => r.month === 12).map((r) => r.year));
  assert.equal(ins.structuredContent?.["year"], fullYear, "defaults to latest full 12-month year");
  assert.equal(ins.structuredContent?.["resolved_region_name"], "Česko");
  assert.equal(ins.structuredContent?.["returned"], 12);
  assert.equal(ins.structuredContent?.["truncated"], false);
  assert.ok(
    !(ins.structuredContent?.["caveats"] as string[]).some((c) => c.includes("CITY ALIAS")),
    "CZ must not trigger city-alias caveat"
  );

  const insMonth = await executeMcpTool(
    "t1d_get_sukl_dispensing",
    { kind: "insulin", region: "Praha", year: 2025, month: 1, limit: 5 },
    diskLoader
  );
  assert.equal(insMonth.isError, undefined);
  assert.equal(insMonth.structuredContent?.["region"], "CZ010");
  assert.equal(insMonth.structuredContent?.["resolved_region_name"], "Hlavní město Praha");
  assert.equal(insMonth.structuredContent?.["truncated"], true);
  assert.ok(
    !(insMonth.structuredContent?.["caveats"] as string[]).some((c) => c.includes("CITY ALIAS")),
    "Prague is itself NUTS-3 CZ010 and must not trigger city-alias caveat"
  );

  for (const [city, expectedCode, expectedName] of [
    ["Brno", "CZ064", "Jihomoravský kraj"],
    ["Ostrava", "CZ080", "Moravskoslezský kraj"],
    ["Plzeň", "CZ032", "Plzeňský kraj"],
  ] as const) {
    const cityRes = await executeMcpTool(
      "t1d_get_sukl_dispensing",
      { kind: "glucagon", region: city, year: 2025 },
      diskLoader
    );
    assert.equal(cityRes.isError, undefined, `city="${city}" should resolve`);
    assert.equal(cityRes.structuredContent?.["region"], expectedCode);
    assert.equal(cityRes.structuredContent?.["resolved_region_name"], expectedName);
    const cityCaveats = (cityRes.structuredContent?.["caveats"] as string[]).join(" | ");
    assert.match(cityCaveats, /CITY ALIAS MAPPED TO NUTS-3 REGION/);
    assert.match(cityCaveats, /NUTS-3/);
  }

  const prov2026 = await executeMcpTool(
    "t1d_get_sukl_dispensing",
    { kind: "insulin", region: "CZ", year: 2026, insulin_group: "fast_acting", container: "pen" },
    diskLoader
  );
  assert.equal(prov2026.isError, undefined);
  // Provisional exactly while December is missing.
  const months2026 = new Set(dispensed.rows.filter((r) => r.year === 2026).map((r) => r.month));
  assert.equal(prov2026.structuredContent?.["months_covered"], months2026.size);
  assert.equal(prov2026.structuredContent?.["provisional"], months2026.size < 12);

  const glu = await executeMcpTool(
    "t1d_get_sukl_dispensing",
    { kind: "glucagon", region: "CZ064", year: 2025 },
    diskLoader
  );
  assert.equal(glu.isError, undefined);
  assert.ok(Number(glu.structuredContent?.["returned"]) >= 1);

  assert.equal((await executeMcpTool("t1d_get_sukl_dispensing", {}, diskLoader)).isError, true);
  assert.equal(
    (await executeMcpTool("t1d_get_sukl_dispensing", { kind: "glucagon", month: 1 }, diskLoader))
      .isError,
    true
  );
  assert.equal(
    (
      await executeMcpTool(
        "t1d_get_sukl_dispensing",
        { kind: "insulin", region: "Narnia" },
        diskLoader
      )
    ).isError,
    true
  );
  assert.equal(
    (
      await executeMcpTool(
        "t1d_get_sukl_dispensing",
        { kind: "insulin", region: "CZ", year: 2034 },
        diskLoader
      )
    ).isError,
    true
  );
});

test("t1d_find_clinics matches region/district names & codes and exposes zero personal data", async () => {
  const brno = await executeMcpTool(
    "t1d_find_clinics",
    { region: "Jihomoravsky", municipality: "Brno", paediatric_only: true },
    diskLoader
  );
  assert.equal(brno.isError, undefined);
  assert.ok(Number(brno.structuredContent?.["returned"]) >= 1);
  assert.ok(Number(brno.structuredContent?.["excluded_natural_person_sites_national"]) > 200);
  assert.ok(!brno.content[0]!.text.includes("@"), "no email addresses in clinic output");

  const distName = await executeMcpTool(
    "t1d_find_clinics",
    { district: "Brno-venkov" },
    diskLoader
  );
  assert.equal(distName.isError, undefined);

  const none = await executeMcpTool(
    "t1d_find_clinics",
    { municipality: "NeexistujiciObecXYZ" },
    diskLoader
  );
  assert.equal(none.isError, true, "an unknown town must not read as a town without care");
  assert.match(none.content[0]!.text, /nrpzs\.uzis\.cz/);

  const p1 = await executeMcpTool(
    "t1d_find_clinics",
    { region: "CZ010", limit: 50, offset: 0 },
    diskLoader
  );
  assert.equal(p1.structuredContent?.["truncated"], true);
  assert.ok(Number(p1.structuredContent?.["next_offset"]) > 0);
  const p2 = await executeMcpTool(
    "t1d_find_clinics",
    { region: "CZ010", limit: 50, offset: 50 },
    diskLoader
  );
  assert.equal(p2.isError, undefined);
  assert.equal(p2.structuredContent?.["offset"], 50);

  const kvPaed = await executeMcpTool(
    "t1d_find_clinics",
    { region: "Karlovarsky", paediatric_only: true },
    diskLoader
  );
  assert.equal(kvPaed.isError, undefined);
  assert.equal(kvPaed.structuredContent?.["total_matched"], 0);
  assert.deepEqual(kvPaed.structuredContent?.["clinics"], []);

  assert.equal(
    (await executeMcpTool("t1d_find_clinics", { region: "Atlantis" }, diskLoader)).isError,
    true
  );
  assert.equal(
    (await executeMcpTool("t1d_find_clinics", { district: "Narnia" }, diskLoader)).isError,
    true
  );
});

test("MCP error handling guards invalid types, unknown tools, and resources", async () => {
  assert.equal((await executeMcpTool("unknown_tool", {}, diskLoader)).isError, true);
  assert.equal(
    (await executeMcpTool("t1d_list_datasets", "not-an-object", diskLoader)).isError,
    true
  );
  assert.equal(
    (await executeMcpTool("t1d_get_trends", { from_year: "2020" }, diskLoader)).isError,
    true
  );
  assert.equal(
    (await executeMcpTool("t1d_get_trends", { include_strict_all_age: "yes" }, diskLoader)).isError,
    true
  );
  assert.equal(
    (await executeMcpTool("t1d_get_trends", { cohort: "bad_cohort" }, diskLoader)).isError,
    true
  );
  assert.equal(
    (await executeMcpTool("t1d_list_datasets", { query: 123 }, diskLoader)).isError,
    true
  );

  const r1 = await readMcpResource("t1d://methodology-rules", diskLoader);
  assert.ok(r1.contents[0]!.text.includes("hidden to protect privacy"));
  const r2 = await readMcpResource("t1d://llms.txt", diskLoader);
  assert.equal(
    r2.contents[0]!.text,
    await readFile(path.join(ROOT, "docs", "llms.txt"), "utf8"),
    "the resource must be the published llms.txt"
  );
  const r3 = await readMcpResource("t1d://catalog", diskLoader);
  assert.equal(JSON.parse(r3.contents[0]!.text).inventory.datasetsCount, DATASET_SCHEMAS.length);
  await assert.rejects(() => readMcpResource("t1d://unknown", diskLoader), /Unknown resource URI/);
  assert.deepEqual(sanitizeSuppressionFlag({ suppression_flag: "secondary", n: null }), {
    suppression_flag: "primary",
    n: null,
  });

  // 1. docs/llms.txt uses dynamic chart count and contains zero Czech cadence strings
  const llms = r2.contents[0]!.text;
  const liveCharts = (await readdir(path.join(ROOT, "visualizations"))).filter((f) =>
    f.endsWith(".vl.json")
  ).length;
  assert.ok(
    llms.includes(`${liveCharts} interactive charts`),
    "llms.txt must reflect live chart count"
  );
  assert.ok(!llms.includes("kumulativně"), "no Czech cadence leak in llms.txt");
  assert.ok(!llms.includes("aktuální snímek"), "no Czech snapshot leak in llms.txt");

  // 2. t1d_query_dataset region_name="Česko" / "Czechia" matches nationwide SUKL rows
  for (const reg of ["Česko", "Czechia"]) {
    const czGlu = await executeMcpTool(
      "t1d_query_dataset",
      {
        dataset: "sukl-glucagon-dispensing-by-region",
        filters: { region_name: reg, year: 2025 },
      },
      diskLoader
    );
    assert.equal(czGlu.isError, undefined);
    assert.ok(
      Number(czGlu.structuredContent?.["total_matched"]) >= 2,
      `region_name=${reg} must match nationwide SUKL rows`
    );
  }

  // 3. t1d-devices-quarterly detects provisional years dynamically via maxQuarterByYear (< 4)
  const q2026 = await executeMcpTool(
    "t1d_query_dataset",
    { dataset: "t1d-devices-quarterly", filters: { year: 2026 }, limit: 3 },
    diskLoader
  );
  assert.match(
    (q2026.structuredContent?.["caveats"] as string[]).join(" "),
    /PROVISIONAL DATA PRESENT/
  );
});
