import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { closestWords, typoTolerance } from "../../src/mcp-fuzzy.ts";
import { executeMcpTool, type McpDataLoader } from "../../src/mcp-tools.ts";

const loader: McpDataLoader = async (filename) =>
  JSON.parse(await readFile(path.join(process.cwd(), "data", "processed", filename), "utf8"));

type Found = {
  total: number;
  names: string[];
  categories: string[];
  note: string;
};

async function search(args: Record<string, unknown>): Promise<Found> {
  const result = await executeMcpTool("t1d_search_vzp_devices", args, loader);
  assert.equal(result.isError, undefined, result.content[0]!.text);
  const content = result.structuredContent as {
    total_matched: number;
    devices: Array<{ name: string; category: string }>;
    caveats: string[];
  };
  return {
    total: content.total_matched,
    names: content.devices.map((d) => d.name),
    categories: [...new Set(content.devices.map((d) => d.category))],
    note: content.caveats.find((c) => c.startsWith("HOW THE QUERY WAS READ")) ?? "",
  };
}

test("typos and Czech endings find the product and the answer says how the word was read", async () => {
  const exact = await search({ query: "Dexcom" });
  for (const query of ["Dexkom", "Dexocm", "Dexcomu"]) {
    const found = await search({ query });
    assert.equal(found.total, exact.total, query);
    assert.match(found.note, /was read as "dexcom"/, query);
  }
  assert.equal(exact.note, "", "a correct name needs no explanation");
});

test("a brand outside the list is never replaced by a similar one", async () => {
  for (const query of ["Omnipod", "Eversense", "Kaleido", "pumpa Omnipod"]) {
    const found = await search({ query });
    assert.equal(found.total, 0, query);
    assert.doesNotMatch(found.note, /was read as "/, query);
  }
  const mixed = await search({ query: "Dexcom Omnipod" });
  assert.match(mixed.note, /No product text contains "omnipod"/);
});

test("a plain Czech request is read as a category", async () => {
  const cases: Array<[string, string]> = [
    ["senzor k pumpě Medtronic", "cgm_sensor"],
    ["kanyly k pumpě Medtronic", "pump_consumables"],
    ["proužky do glukometru Accu-Chek Instant", "test_strips"],
    ["jehly 4mm", "pens_needles_lancets"],
    ["signální výkon", "cgm_signal_code"],
    ["vysílač Dexcom", "cgm_transmitter_receiver"],
  ];
  for (const [query, category] of cases) {
    const found = await search({ query });
    assert.ok(found.total > 0, query);
    assert.deepEqual(found.categories, [category], query);
    assert.match(found.note, new RegExp(`category="${category}"`), query);
  }
});

test("ketone strips are found under every common name", async () => {
  const totals = await Promise.all(
    ["ketolátky", "ketony", "ketones"].map(async (query) => (await search({ query })).total)
  );
  assert.ok(totals[0]! > 0);
  assert.equal(new Set(totals).size, 1);
});

test("a word for children does not hide the products, but still narrows the signal codes", async () => {
  const all = await search({ query: "senzor" });
  const children = await search({ query: "senzor pro děti" });
  assert.equal(children.total, all.total);
  assert.match(children.note, /do not state an age group/);
  const codes = await search({ query: "signální kód děti" });
  assert.ok(codes.total > 0 && codes.total < 9);
});

test("numbers match whole and hidden infusion pumps are announced", async () => {
  const libre2 = await search({ query: "Libre 2" });
  assert.ok(libre2.names.every((name) => !/\b3\b/.test(name)));
  const cadd = await search({ query: "infuzní pumpa CADD" });
  assert.equal(cadd.total, 0);
  assert.match(cadd.note, /not used for diabetes/);
  const shown = await search({ query: "CADD", category: "non_diabetes_infusion" });
  assert.ok(shown.total > 0);
});

test("a sentence instead of a name is refused with advice", async () => {
  const query = Array.from({ length: 13 }, (_, i) => `slovo${i}x`).join(" ");
  const result = await executeMcpTool("t1d_search_vzp_devices", { query }, loader);
  assert.equal(result.isError, true);
  assert.match(result.content[0]!.text, /short product, brand, or device name/);
});

test("closest words stay within the tolerance", () => {
  const known = ["dexcom", "contour", "medtronic"];
  assert.deepEqual(closestWords("dexocm", known, typoTolerance("dexocm")), ["dexcom"]);
  assert.deepEqual(closestWords("contur", known, typoTolerance("contur")), ["contour"]);
  assert.deepEqual(closestWords("omnipod", known, typoTolerance("omnipod")), []);
  assert.equal(typoTolerance("cgm"), 0);
});
