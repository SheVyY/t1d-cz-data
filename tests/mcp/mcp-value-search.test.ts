import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { buildCodelistRows } from "../../src/codelists.ts";
import { PRESCRIBERS } from "../../src/mcp-device-rules.ts";
import { TABLE_VALUES } from "../../src/mcp-table-values.ts";
import { executeMcpTool, type McpDataLoader } from "../../src/mcp-tools.ts";

const read = (filename: string) =>
  JSON.parse(readFileSync(path.join(process.cwd(), "data", "processed", filename), "utf8"));
const loader: McpDataLoader = async (filename) => read(filename);

const search = async (query: string) => {
  const result = await executeMcpTool("t1d_list_datasets", { query }, loader);
  const rows = (result.structuredContent?.["matching_rows"] ?? []) as Array<{
    dataset: string;
    filter: Record<string, string>;
  }>;
  return { error: result.isError === true, rows };
};

test("the list of row names holds every code of the published tables", () => {
  for (const { dataset, column, values } of TABLE_VALUES) {
    const rows = read(`${dataset}.json`).rows as Array<Record<string, unknown>>;
    const published = [...new Set(rows.map((row) => String(row[column])))].sort();
    assert.deepEqual(Object.keys(values).sort(), published, dataset);
  }
});

test("a row is found by its name in Czech and English", async () => {
  const cases = [
    ["skupinová edukace", "13053"],
    ["implantable sensor", "13078"],
    ["transplantace ostrůvků", "13025"],
    ["podiatric nurse", "911"],
  ] as const;
  for (const [query, code] of cases) {
    const { error, rows } = await search(query);
    assert.equal(error, false, query);
    assert.ok(
      rows.some((row) => Object.values(row.filter).includes(code)),
      query
    );
  }
});

test("words that fit everything bring no rows", async () => {
  assert.deepEqual((await search("pacient")).rows, []);
  assert.deepEqual((await search("počet dětí na pumpě")).rows, []);
});

test("every prescriber code of the price list is explained", () => {
  const codes = buildCodelistRows()
    .filter((row) => row.codelist === "vzp_prescription_limit")
    .map((row) => row.code);
  assert.deepEqual(Object.keys(PRESCRIBERS).sort(), codes.sort());
});

test("more children means new cases, more pumps means the trend of pumps", async () => {
  const names = async (query: string) => {
    const result = await executeMcpTool("t1d_list_datasets", { query }, loader);
    const found = (result.structuredContent?.["datasets"] ?? []) as Array<{ name: string }>;
    return found.map((ds) => ds.name);
  };
  for (const query of ["kolik dětí přibývá", "kolik dětí přibylo"]) {
    assert.ok(
      (await names(query)).every((name) => name.includes("onset")),
      query
    );
  }
  assert.ok((await names("přibývá pump")).includes("t1d-ndr-trends"));
});

test("everyday words and typos lead to the right table", async () => {
  const cases = [
    ["kolik lidí má pumpu", "t1d-ndr-trends"],
    ["snímač cukru", "t1d-ndr-trends"],
    ["kde se léčit", "t1d-clinics-sites"],
    ["jehly do pera", "vzp-diabetes-devices"],
    ["gravidita", "t1d-pregnancy-hospitalizations-o24"],
    ["mateřství", "t1d-pregnancy-hospitalizations-o24"],
    ["léky vedle inzulinu", "t1d-ndr-adjunct-therapy"],
    ["where can I get a pump prescribed", "t1d-device-prescribing-by-region"],
    ["senzroy", "t1d-ndr-trends"],
  ] as const;
  for (const [query, table] of cases) {
    const result = await executeMcpTool("t1d_list_datasets", { query }, loader);
    const found = (result.structuredContent?.["datasets"] ?? []) as Array<{ name: string }>;
    assert.ok(
      found.some((ds) => ds.name === table),
      `${query}: ${found.map((ds) => ds.name).join(" ")}`
    );
  }
});

test("a word of another language or meaning does not change the topic", async () => {
  const names = async (query: string) => {
    const result = await executeMcpTool("t1d_list_datasets", { query }, loader);
    const found = (result.structuredContent?.["datasets"] ?? []) as Array<{ name: string }>;
    return found.map((ds) => ds.name);
  };
  const german = await names("Wie viele Kinder nutzen die Pumpe");
  assert.ok(german.length > 0 && !german.some((name) => /mortality|deaths/.test(name)));
  assert.ok((await names("how many people die")).includes("t1d-ndr-mortality-smr"));
  assert.ok(!(await names("medical devices")).includes("t1d-ndr-adjunct-therapy"));
  assert.deepEqual(await names("onemocnění ledvin"), ["t1d-hospitalizations-e10-subcodes"]);
});
