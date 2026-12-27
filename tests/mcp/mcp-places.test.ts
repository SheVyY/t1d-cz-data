import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { matchMunicipalities } from "../../src/mcp-municipality.ts";
import { executeMcpTool, type McpDataLoader } from "../../src/mcp-tools.ts";

const loader: McpDataLoader = async (filename) =>
  JSON.parse(await readFile(path.join(process.cwd(), "data", "processed", filename), "utf8"));

const call = async (name: string, args: Record<string, unknown>) => {
  const result = await executeMcpTool(name, args, loader);
  const content = (result.structuredContent ?? {}) as Record<string, unknown>;
  return { error: result.isError === true, text: result.content[0]!.text, content };
};

test("Praha 1 is not Praha 10 and both clinic tools count the same", async () => {
  const finder = await call("t1d_find_clinics", { municipality: "Praha 1" });
  const towns = (finder.content["clinics"] as Array<{ municipality: string }>).map(
    (c) => c.municipality
  );
  assert.deepEqual([...new Set(towns)], ["Praha 1"]);
  const filters = { municipality: "Praha 1" };
  const table = await call("t1d_query_dataset", { dataset: "t1d-clinics-sites", filters });
  assert.equal(table.content["total_matched"], finder.content["total_matched"]);
});

test("an unknown town is an error with close names, not zero care", async () => {
  const typo = await call("t1d_find_clinics", { municipality: "Benesof" });
  assert.equal(typo.error, true);
  assert.match(typo.text, /Benešov/);
  const filters = { municipality: "Benesof" };
  const table = await call("t1d_query_dataset", { dataset: "t1d-clinics-sites", filters });
  assert.equal(table.error, true);
  assert.match(table.text, /Benešov/);
});

test("a Prague city district used as a district explains where to look", async () => {
  for (const name of ["t1d_find_clinics", "t1d_get_district_care"]) {
    const reply = await call(name, { district: "Praha 4" });
    assert.equal(reply.error, true, name);
    assert.match(reply.text, /municipality="Praha 4"/, name);
  }
});

test("private practices are counted for the asked kind of care and for the district of a town", async () => {
  const area = { district: "Pardubice" };
  const all = await call("t1d_find_clinics", area);
  const children = await call("t1d_find_clinics", { ...area, paediatric_only: true });
  assert.ok(Number(all.content["excluded_natural_person_sites_local"]) >= 0);
  assert.equal(children.content["excluded_natural_person_sites_local"], 0);
  const town = await call("t1d_find_clinics", { municipality: "Benešov" });
  assert.equal(town.content["excluded_natural_person_sites_local"], null);
  assert.match(
    (town.content["caveats"] as string[]).join(" "),
    /in the whole district \(Benešov\)/
  );
});

test("exact names win over whole words and whole words over parts", () => {
  const names = new Set(["Hradec Králové", "Jindřichův Hradec", "Most", "Mostkovice", "Praha 1"]);
  const found = (raw: string) => [...matchMunicipalities(names, raw).names].sort();
  assert.deepEqual(found("Most"), ["Most"]);
  assert.deepEqual(found("Hradec"), ["Hradec Králové", "Jindřichův Hradec"]);
  assert.deepEqual(found("mostko"), ["Mostkovice"]);
  assert.deepEqual(found("Praha"), ["Praha 1"]);
  assert.deepEqual(matchMunicipalities(names, "xyz").suggestions, []);
});

test("a single year in a table of periods leads to the period that contains it", async () => {
  const dataset = "t1d-deaths-underlying-cause";
  const wrongColumn = await call("t1d_query_dataset", { dataset, filters: { year: 2023 } });
  assert.match(wrongColumn.text, /filter by "death_years"/);
  const filters = { death_years: "2023" };
  const wrongValue = await call("t1d_query_dataset", { dataset, filters });
  assert.equal(wrongValue.error, true);
  assert.match(wrongValue.text, /death_years="2021-2025"/);
});

test("totals, the estimate range and district sites explain themselves", async () => {
  const sukl = await call("t1d_get_sukl_dispensing", { kind: "glucagon", year: 2025 });
  const rows = sukl.content["rows"] as Array<{ packages: number }>;
  assert.equal(
    sukl.content["matched_packages_total"],
    rows.reduce((sum, r) => sum + r.packages, 0)
  );
  assert.equal(sukl.content["matched_rows_suppressed"], 0);

  // Every matched cell is hidden here, and a total of 0 would say that nothing was dispensed.
  const hidden = await call("t1d_get_sukl_dispensing", {
    kind: "glucagon",
    region: "CZ031",
    year: 2020,
    form: "nasal",
  });
  assert.equal(hidden.content["matched_packages_total"], null);
  assert.equal(hidden.content["matched_rows_suppressed"], 1);

  const trends = await call("t1d_get_trends", {});
  const strict = trends.content["strict_all_age_latest"] as Record<string, number>;
  assert.ok(strict["orientational_low"]! < strict["patients"]!);
  assert.ok(strict["patients"]! < strict["orientational_high"]!);

  const care = await call("t1d_get_district_care", { district: "Praha" });
  const sites = (care.content["districts"] as Array<{ clinics: Record<string, number> }>)[0]!
    .clinics;
  assert.equal(
    sites["adult_diabetology_sites"]! +
      sites["paediatric_diabetology_sites"]! -
      sites["both_diabetology_sites"]!,
    sites["total_sites"]
  );
});

test("words such as constructor and failures of our own never leak internals", async () => {
  const odd = await call("t1d_list_datasets", { query: "constructor" });
  assert.match(odd.text, /No datasets matched/);
  const waiting = await call("t1d_list_datasets", { query: "jak dlouho se čeká" });
  assert.equal(waiting.content["available_in_public_registers"], false);

  const broken: McpDataLoader = async () => {
    throw new Error("Upstream data fetch failed (502) for internal/path.json.");
  };
  const failed = await executeMcpTool("t1d_get_trends", {}, broken);
  assert.equal(failed.isError, true);
  assert.doesNotMatch(failed.content[0]!.text, /502|internal/);
  assert.match(failed.content[0]!.text, /Do NOT read this as zero/);
});
