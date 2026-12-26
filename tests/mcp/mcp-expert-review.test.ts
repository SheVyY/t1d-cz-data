// Mistakes that a diabetologist, a nurse and people from everyday traffic found in the answers.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { executeMcpTool, type McpDataLoader } from "../../src/mcp-tools.ts";

const loader: McpDataLoader = async (filename) =>
  JSON.parse(await readFile(path.join(process.cwd(), "data", "processed", filename), "utf8"));

const call = async (name: string, args: Record<string, unknown>) => {
  const result = await executeMcpTool(name, args, loader);
  const content = (result.structuredContent ?? {}) as Record<string, unknown>;
  const caveats = ((content["caveats"] as string[] | undefined) ?? []).join("\n");
  return { error: result.isError === true, text: result.content[0]!.text, content, caveats };
};
type Row = Record<string, string | number | null>;
const devices = async (query: string) => {
  const reply = await call("t1d_search_vzp_devices", { query, limit: 50 });
  return { ...reply, rows: (reply.content["devices"] ?? []) as Row[] };
};

test("limits that depend on age or diagnosis are not quoted as one number", async () => {
  const strips = await devices("proužky na cukr z krve");
  assert.match(strips.caveats, /STRIP LIMIT DEPENDS ON AGE/);
  const sensor = await devices("Dexcom G7");
  assert.match(sensor.caveats, /TWO YEARLY CAPS/);
  const limit = Number(sensor.rows[0]!["annual_uhs_limit_czk"]);
  assert.ok(sensor.caveats.includes(limit.toLocaleString("en-US")), "caveat and table differ");
});

test("everyday words lead to the right group of devices", async () => {
  const groupsOf = async (query: string) =>
    [...new Set((await devices(query)).rows.map((r) => r["reimbursement_group"]))].join();
  assert.equal(await groupsOf("náplasťová pumpa"), "05.03.03.04");
  assert.doesNotMatch(await groupsOf("pumpa s hadičkou"), /05\.03\.03\.04/);
  assert.equal(await groupsOf("proužky na ketony z krve"), "05.02.02.02");
  assert.equal(await groupsOf("sety medtronik"), await groupsOf("infuzní set medtronic"));
});

test("medicines and requests for the best product are not answered with devices", async () => {
  for (const query of ["glukagon", "NovoRapid cena", "doplatek na inzulín"]) {
    const reply = await devices(query);
    assert.equal(reply.rows.length, 0, query);
    assert.equal(reply.content["available_in_public_registers"], false, query);
  }
  assert.match((await devices("nejlepší pumpa")).caveats, /does not compare or rank/);
});

test("the catalogue understands Czech questions and does not invent a match", async () => {
  const search = (query: string) => call("t1d_list_datasets", { query });
  const names = async (query: string) =>
    ((await search(query)).content["datasets"] as Array<{ name: string }>).map((d) => d.name);
  assert.ok((await names("těhotná")).length > 0);
  assert.ok((await names("kolik lidí má cukrovku")).length > 0);
  assert.ok((await names("ambulance diabetologie")).some((n) => n.startsWith("t1d-clinics")));
  for (const query of ["počasí v Praze", "recept na bábovku", "Ozempic"]) {
    assert.equal((await search(query)).error, true, query);
  }
});

test("details of the whole catalogue stay readable for an assistant", async () => {
  const { content } = await call("t1d_list_datasets", { include_details: true });
  assert.ok(JSON.stringify(content).length < 40_000);
});

test("the strict estimate follows the requested sex", async () => {
  const table = (await loader("t1d-ndr-strict-insulin-only.json")) as { rows: Row[] };
  const latest = Math.max(...table.rows.map((r) => Number(r["year"])));
  for (const sex of ["all", "female", "male"]) {
    const row = table.rows.find(
      (r) => r["year"] === latest && r["sex"] === sex && r["age_band"] === "all"
    )!;
    const { content } = await call("t1d_get_trends", { sex });
    const strict = content["strict_all_age_latest"] as Row;
    assert.equal(strict["patients"], row["patients"], sex);
    assert.equal(strict["sex"], sex);
    assert.equal("orientational_low" in strict, sex === "all", "the range is for both sexes");
  }
});

test("a mistyped filter fails with the closest value and never reads as zero", async () => {
  const query = (dataset: string, filters: Row) => call("t1d_query_dataset", { dataset, filters });
  const typo = await query("t1d-insulins-products-by-age", { medicine_name: "FIASB" });
  assert.equal(typo.error, true);
  assert.match(typo.text, /FIASP.*not a zero count/s);
  const doctor = await query("t1d-clinics-sites", { name: "MUDr. Neexistující" });
  assert.match(doctor.text, /nrpzs\.uzis\.cz/);
  const years = await call("t1d_query_dataset", {
    dataset: "t1d-ndr-trends",
    filters: { year: [2020, 2021] },
  });
  assert.match(years.text, /once per year.*t1d_get_trends/);
});

test("existing values that never meet are explained as an empty combination", async () => {
  const reply = await call("t1d_query_dataset", {
    dataset: "t1d-clinics-sites",
    filters: { municipality: "Benešov", region_code: "CZ064" },
  });
  assert.equal(reply.content["total_matched"], 0);
  assert.match(reply.caveats, /Zero rows does not mean zero patients/);
});

test("FGM columns are described by their reimbursement group", async () => {
  const reply = await call("t1d_query_dataset", { dataset: "t1d-ndr-trends", limit: 1 });
  assert.match(reply.caveats, /05\.02\.04\.02/);
});

test("the changelog says which edition has no comparison", async () => {
  const table = (await loader("vzp-reimbursement-changelog.json")) as { editions: Row[] };
  const start = table.editions.filter((e) => (e["compared"] as unknown) === false);
  const { caveats } = await call("t1d_get_vzp_changelog", {});
  for (const edition of start) assert.ok(caveats.includes(String(edition["version"])));
});

test("places in Czech cases and Slovak lead to a place or its closest names", async () => {
  for (const region of ["Jižní Morava", "Juhomoravský kraj", "v Jihomoravském kraji"]) {
    const { content } = await call("t1d_get_district_care", { region });
    const rows = content["districts"] as Row[];
    assert.ok(rows.length > 0 && rows.every((r) => r["region_code"] === "CZ064"), region);
  }
  for (const [district, wanted] of [
    ["u Kladna", "Kladno"],
    ["v Benešově", "Benešov"],
    ["Benešovsko", "Benešov"],
  ] as const) {
    for (const tool of ["t1d_get_district_care", "t1d_find_clinics"]) {
      const reply = await call(tool, { district });
      assert.ok(reply.text.includes(wanted), `${tool}: ${district}`);
    }
  }
});
