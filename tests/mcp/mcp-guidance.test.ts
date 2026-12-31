// Behaviour found missing by asking a real assistant real questions (evals/mcp): the right table is
// found, an empty answer offers a way on, and numbers written in notes agree with the tables.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { nearestSites } from "../../src/mcp-nearest-sites.ts";
import { MCP_SERVER_INSTRUCTIONS } from "../../src/mcp-instructions.ts";
import { buildRowNotes } from "../../src/mcp-row-notes.ts";
import { executeMcpTool, type McpDataLoader } from "../../src/mcp-tools.ts";
import { MCP_TOOLS } from "../../src/mcp-tool-defs.ts";
import { MCP_YEAR_SPLIT_TABLES } from "../../src/mcp-year-split.ts";
import { postRpc, rpc } from "./mcp-test-client.ts";

type Row = Record<string, unknown>;
type Answer = Record<string, unknown> & { caveats: string[] };

const read: McpDataLoader = async (path) =>
  JSON.parse(await readFile(new URL(`../../data/processed/${path}`, import.meta.url), "utf8"));

async function ask(tool: string, args: Row): Promise<Answer> {
  const result = await executeMcpTool(tool, args, read);
  assert.notEqual(result.isError, true, result.content[0]?.text);
  return result.structuredContent as Answer;
}
const rowsOf = async (table: string): Promise<Row[]> =>
  ((await read(`${table}.json`)) as { rows: Row[] }).rows;

test("everyday words for deaths, new cases, strips and glucagon lead to their tables", async () => {
  const wanted: Array<[query: string, table: string, first?: boolean]> = [
    ["umírá", "t1d-ndr-mortality-smr"],
    ["kolik lidí umírá na cukrovku 1. typu", "t1d-ndr-mortality-smr"],
    ["how many people die", "t1d-ndr-mortality-smr"],
    ["přibývá dětí s cukrovkou", "t1d-ndr-onset-adoption"],
    ["nové případy", "t1d-ndr-onset-rates-by-age-sex"],
    ["proužky", "vzp-diabetes-devices"],
    ["glukagon děti", "t1d-insulins-products-by-age", true],
  ];
  for (const [query, table, first] of wanted) {
    const { datasets, caveats } = await ask("t1d_list_datasets", { query });
    const names = (datasets as Row[]).map((d) => String(d["name"]));
    assert.ok(names.includes(table), `${query}: ${names.join(", ")}`);
    if (first) assert.match(names[0]!, /insulins|glucagon/, `${query}: ${names.join(", ")}`);
    assert.ok(!caveats.some((c) => c.startsWith("PARTIAL MATCH")), query);
  }
});

test("an area without a paediatric site gets the closest ones, with their distance", async () => {
  const none = await ask("t1d_find_clinics", { district: "Jihlava", paediatric_only: true });
  assert.equal(none["total_matched"], 0);
  const near = none["nearest_paediatric_sites"] as Row[];
  assert.equal(near.length, 3);
  const distances = near.map((site) => Number(site["straight_line_km"]));
  assert.deepEqual(
    distances,
    distances.toSorted((a, b) => a - b)
  );
  assert.ok(distances.every((km) => km > 0 && km < 200));
  const some = await ask("t1d_find_clinics", { district: "Blansko", paediatric_only: true });
  assert.equal(some["nearest_paediatric_sites"], undefined);
});

test("distances are right and places without coordinates are skipped", () => {
  const prague: Row = { name: "Praha", lat: 50.0755, lon: 14.4378 };
  const brno: Row = { name: "Brno", lat: 49.1951, lon: 16.6068 };
  const [nearest, ...rest] = nearestSites([prague], [{ name: "?", lat: null, lon: null }, brno]);
  assert.equal(rest.length, 0);
  assert.ok(Math.abs(nearest!.km - 184) <= 2, String(nearest!.km));
  assert.deepEqual(nearestSites([{ name: "?", lat: null, lon: null }], [brno]), []);
});

test("notes explain what is easy to misread", async () => {
  const notes = async (tool: string, args: Row) => (await ask(tool, args)).caveats.join("\n");
  assert.match(await notes("t1d_get_district_care", { district: "Brno-město" }), /INTERVAL NAMES/);
  const sensors = await notes("t1d_search_vzp_devices", { category: "cgm_sensor" });
  assert.match(sensors, /PRICE PER PIECE/);
  const pumps = await notes("t1d_search_vzp_devices", { category: "insulin_pump" });
  assert.doesNotMatch(pumps, /PRICE PER PIECE/);
  const bands = await notes("t1d_query_dataset", { dataset: "t1d-ndr-age-sex-tech" });
  assert.match(bands, /insulin only/);
});

test("an edition that was compared and holds no such change is called a real answer", async () => {
  const { editions } = await ask("t1d_get_vzp_changelog", {});
  const compared = (editions as Row[]).filter((e) => e["compared"] === true);
  const answer = await ask("t1d_get_vzp_changelog", {
    edition: compared[0]!["version"],
    category: "cgm_signal_code",
  });
  assert.equal(answer["total_matched"], 0);
  assert.match(answer.caveats.join("\n"), /COMPARED, NOTHING FITS/);
  assert.doesNotMatch(answer.caveats.join("\n"), /NOT COMPARED/);
});

test("a cut answer says that the newest year is missing", async () => {
  const cut = await ask("t1d_query_dataset", { dataset: "t1d-ndr-age-sex-tech", limit: 5 });
  assert.match(cut.caveats[0]!, /NEWEST YEAR NOT SHOWN.*year=20\d\d/);
  const newest = Math.max(...(cut["available_years"] as number[]));
  const full = await ask("t1d_query_dataset", {
    dataset: "t1d-ndr-age-sex-tech",
    filters: { year: newest },
    limit: 5,
  });
  assert.doesNotMatch(full.caveats.join("\n"), /NEWEST YEAR NOT SHOWN/);
});

test("an unknown column is answered with the one that was probably meant", async () => {
  const guess = async (dataset: string, column: string) => {
    const result = await executeMcpTool(
      "t1d_query_dataset",
      { dataset, filters: { [column]: "x" } },
      read
    );
    assert.equal(result.isError, true);
    return result.content[0]!.text;
  };
  const o24 = "t1d-pregnancy-hospitalizations-o24";
  assert.match(await guess(o24, "diagnosis_code"), /Did you mean icd10/);
  assert.match(
    await guess("t1d-ndr-by-region", "region"),
    /Did you mean region_code or region_name/
  );
  assert.doesNotMatch(await guess("t1d-ndr-by-region", "colour"), /Did you mean/);
});

test("the query tool names every table that needs a year", () => {
  const { description } = MCP_TOOLS.find((tool) => tool.name === "t1d_query_dataset")!;
  for (const table of MCP_YEAR_SPLIT_TABLES) assert.ok(description.includes(table), table);
});

test("figures written in the notes are the figures in the tables", async () => {
  const trends = (await ask("t1d_get_trends", {})).caveats.join("\n");
  const specialty = (await rowsOf("t1d-patients-by-specialty")).find(
    (r) => r["year"] === 2025 && r["specialty_code"] === "103"
  );
  assert.ok(trends.includes(Number(specialty!["unique_patients"]).toLocaleString("en-US")));
  const strict = (await rowsOf("t1d-ndr-strict-insulin-only")).find(
    (r) => r["year"] === 2025 && r["age_band"] === "all" && r["sex"] === "all"
  );
  assert.ok(trends.includes(Number(strict!["patients"]).toLocaleString("en-US")));

  // The note says that the two hospital tables name intensive-care days differently.
  const stays = (await rowsOf("t1d-hospitalizations-length-of-stay")).filter(
    (r) => r["hospital_type"] === "all"
  );
  const intensive = await rowsOf("t1d-hospitalizations-intensive-care");
  const whole = (r: Row): boolean =>
    Object.entries(r).every(
      ([key, value]) => !["age_band", "age_group", "sex"].includes(key) || value === "all"
    );
  for (const stay of stays.filter(whole)) {
    const same = intensive.filter(whole).find((r) => r["year"] === stay["year"]);
    if (same) assert.equal(stay["icu_days"], same["intensive_days"], String(stay["year"]));
  }
});

test("oversized names are refused with a fixed message and nothing of them is repeated", async () => {
  const long = "x".repeat(500);
  const version = { _meta: { "io.modelcontextprotocol/protocolVersion": long } };
  const messages = [
    { method: long },
    { method: "tools/call", params: { name: long, arguments: {} } },
    { method: "resources/read", params: { uri: long } },
    { method: "tools/list", params: version },
  ];
  for (const message of messages) {
    const { response, reply } = await postRpc({ jsonrpc: "2.0", id: 1, ...message }, read);
    assert.equal(response.status, 400);
    assert.equal(reply?.error?.code, -32_600);
    assert.ok(!JSON.stringify(reply).includes("xxxx"));
  }
});

test("a client that asks for resource templates gets an empty list, not an error", async () => {
  const reply = await rpc({ jsonrpc: "2.0", id: 1, method: "resources/templates/list" }, read);
  assert.deepEqual(reply?.result?.["resourceTemplates"], []);
});

test("a count hidden in the newest year is announced before older figures", async () => {
  const table = "t1d-ndr-by-region-sex";
  const rows = await rowsOf(table);
  const isHidden = (r: Row, year: number) => r["year"] === year && r["with_pump"] === null;
  const newest = Math.max(...rows.map((r) => Number(r["year"])));
  const row = rows.find(
    (r) =>
      isHidden(r, newest) &&
      r["sex"] === "male" &&
      rows.some(
        (o) =>
          Number(o["year"]) >= newest - 3 &&
          typeof o["with_pump"] === "number" &&
          ["region_code", "cohort", "sex"].every((key) => o[key] === r[key])
      )
  );
  assert.ok(row, "the table has a hidden newest pump count to test with");
  const filters = { region_code: row["region_code"], cohort: row["cohort"], sex: "male" };
  const { caveats } = await ask("t1d_query_dataset", { dataset: table, filters, limit: 50 });
  assert.match(caveats.join("\n"), new RegExp(`HIDDEN IN ${newest}: [a-z_, ]*with_pump`));
});

test("rows of several cohorts say so and name the one for children", async () => {
  const dataset = "t1d-ndr-by-region";
  const mixed = await ask("t1d_query_dataset", { dataset, limit: 20 });
  assert.match(mixed.caveats.join("\n"), /For children add the filter cohort=youth_0_19/);
  const one = await ask("t1d_query_dataset", {
    dataset,
    filters: { cohort: "youth_0_19_insulin_only" },
  });
  assert.doesNotMatch(one.caveats.join("\n"), /SEVERAL GROUPS OF PEOPLE/);
});

test("an empty cell without a suppression mark is not called hidden", () => {
  const shown = [
    { year: 2025, suppression_flag: "none", with_pump_y1: null },
    { year: 2024, suppression_flag: "none", with_pump_y1: 80 },
  ];
  assert.deepEqual(buildRowNotes({ matched: shown, shown, truncated: false, filters: {} }), []);
});

test("the emergency rule survives in apps that keep only the first 512 characters", () => {
  assert.match(MCP_SERVER_INSTRUCTIONS.slice(0, 512), /call 155 or 112/);
  assert.match(MCP_SERVER_INSTRUCTIONS.slice(0, 512), /Never state a dose.*glucagon included/);
});

test("trends of a mixed-age group point to the table with adult age bands", async () => {
  for (const [cohort, expected] of [
    ["insulin_only_0_39", true],
    ["insulin_only_all", true],
    ["youth_0_19_insulin_only", false],
  ] as const) {
    const answer = await ask("t1d_get_trends", { cohort });
    assert.equal(JSON.stringify(answer).includes("NOT ADULTS ONLY"), expected, cohort);
  }
});
