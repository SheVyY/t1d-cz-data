// Parallel audit regressions for the MCP tools, split from mcp-regressions to keep files small.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { executeMcpTool, type McpDataLoader } from "../../src/mcp-tools.ts";

const PROCESSED = path.join(process.cwd(), "data", "processed");
const diskLoader: McpDataLoader = async (filename: string) =>
  JSON.parse(await readFile(path.join(PROCESSED, filename), "utf8")) as unknown;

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
  const sites = (await diskLoader("t1d-clinics-sites.json")) as { rows: { region_code: string }[] };
  const pragueSites = sites.rows.filter((r) => r.region_code === "CZ010").length;
  assert.ok(pragueSites >= 100, `only ${pragueSites} sites in Prague`);
  assert.equal(
    (await executeMcpTool("t1d_find_clinics", { district: "Prague" }, diskLoader))
      .structuredContent?.["total_matched"],
    pragueSites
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
  assert.ok("pack_size" in firstDev && "unit_reimbursement_czk" in firstDev);
  assert.ok(!Object.values(firstDev).includes(null), "empty catalog fields are left out");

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
  const glucagonRows = (await diskLoader("sukl-glucagon-dispensing-by-region.json")) as {
    rows: { year: number; months_covered: number }[];
  };
  // The newest year is provisional until December is published.
  const inProgress = glucagonRows.rows.at(-1)!.months_covered < 12;
  const glu2026 = await executeMcpTool(
    "t1d_get_sukl_dispensing",
    { kind: "glucagon", region: "CZ", form: "nasal" },
    diskLoader
  );
  assert.equal(glu2026.structuredContent?.["provisional"], inProgress);
  assert.equal(
    (glu2026.structuredContent?.["caveats"] as string[])
      .join(" ")
      .includes("PROVISIONAL DATA PRESENT"),
    inProgress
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
  assert.equal(zeroWithValidYear.isError, true, "an unknown medicine must not read as zero");
  assert.match(zeroWithValidYear.content[0]!.text, /not a zero count/);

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
