// Small mistakes that real assistants made in the evals and that the server can read correctly.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { deviceRuleCaveats } from "../../src/mcp-device-rules.ts";
import { executeMcpTool } from "../../src/mcp-tools.ts";

const readTable = async (name: string) =>
  JSON.parse(await readFile(path.join("data", "processed", name), "utf8"));
type Content = {
  rows: Record<string, unknown>[];
  datasets: { name: string }[];
  caveats: string[];
  cite_as: string;
  cite_as_cs: string;
};
const call = async (tool: string, args: Record<string, unknown>) => {
  const result = await executeMcpTool(tool, args, readTable);
  return { ...result, data: result.structuredContent as unknown as Content };
};

test("region and district are read as the name or the code of the place", async () => {
  const query = (dataset: string, filters: object, rest = {}) =>
    call("t1d_query_dataset", { dataset, filters, ...rest });
  const byName = await query("t1d-ndr-by-region", { region_name: "Jihomoravský kraj" });
  for (const region of ["Jihomoravský", "CZ064"]) {
    const answer = await query("t1d-ndr-by-region", { region });
    assert.deepEqual(answer.data.rows, byName.data.rows, region);
    assert.match(answer.data.caveats[0]!, /Filter "region" was read as region_(?:name|code)/);
  }
  const district = await query("t1d-device-commuting-by-district", { district: "Kladno" });
  assert.ok(district.data.rows.every((row) => row["district_name"] === "Kladno"));

  const twice = await query("t1d-ndr-by-region", { region: "Praha", region_name: "Brno" });
  assert.match(twice.content[0]!.text, /Pass only one/);
  const none = await query("t1d-devices-by-insurer", { region: "Praha" });
  assert.match(none.content[0]!.text, /Unknown filter column "region"/);
});

test("sorting by year works in tables that hold periods", async () => {
  const { data } = await call("t1d_query_dataset", {
    dataset: "t1d-deaths-underlying-cause",
    sort_by: "year",
    sort_dir: "asc",
    limit: 100,
  });
  const periods = data.rows.map((row) => String(row["death_years"]));
  assert.deepEqual(periods, periods.toSorted());
  assert.match(data.caveats[0]!, /was read as death_years/);
});

test("questions about dispensed medicines lead to the pharmacy tables", async () => {
  const first = async (query: string) =>
    (await call("t1d_list_datasets", { query })).data.datasets.map((table) => table.name);
  for (const query of [
    "Kolik inzulinu se vydalo v lékárnách v roce 2025",
    "výdej inzulinu",
    "vydaný inzulin lékárny",
    "insulin dispensed in pharmacies 2025",
  ]) {
    assert.equal((await first(query))[0], "sukl-insulin-dispensing-by-region", query);
  }
  assert.equal((await first("výdej glukagonu"))[0], "sukl-glucagon-dispensing-by-region");
  assert.ok(!(await first("kolik senzorů se vydalo")).some((name) => name.startsWith("sukl-")));
  assert.ok(!(await first("výdaje na inzulin"))[0]!.startsWith("sukl-"));
});

test("an answer carries its citation in English and in Czech", async () => {
  const { data, content } = await call("t1d_get_trends", {});
  assert.match(data.cite_as, /Processed by t1d-cz-data/);
  assert.match(data.cite_as_cs, /Zpracoval projekt t1d-cz-data \(.+, data z \d{4}-\d{2}-\d{2}\)/);
  assert.ok(content[0]!.text.includes(data.cite_as_cs));
});

test("the cap of basic sensors is named as a separate group", () => {
  const notes = deviceRuleCaveats([{ category: "cgm_sensor", reimbursement_group: "05.02.05.01" }]);
  assert.match(notes.join(" "), /05\.02\.04\.02\) are a separate group/);
});
