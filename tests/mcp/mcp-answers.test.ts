// How an answer reads and what it must never carry: the text has to stand on its own, give no
// advice, and hold nothing from a register or a question that an assistant could take for an order.
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { findKnownDataGaps } from "../../src/mcp-data-gaps.ts";
import { norm, RANKING_WORD } from "../../src/mcp-geo.ts";
import { clip } from "../../src/mcp-helpers.ts";
import { MCP_SERVER_INSTRUCTIONS } from "../../src/mcp-instructions.ts";
import { SERVER_PURPOSE } from "../../src/mcp-provenance.ts";
import { answerText } from "../../src/mcp-text.ts";
import { MCP_TOOLS } from "../../src/mcp-tool-defs.ts";
import { executeMcpTool, type McpDataLoader } from "../../src/mcp-tools.ts";

const PROCESSED = path.join(process.cwd(), "data", "processed");
const loader: McpDataLoader = async (filename) =>
  JSON.parse(await readFile(path.join(PROCESSED, filename), "utf8"));

const call = async (name: string, args: Record<string, unknown>) => {
  const result = await executeMcpTool(name, args, loader);
  const content = (result.structuredContent ?? {}) as Record<string, unknown>;
  return { error: result.isError === true, text: result.content[0]!.text, content };
};

const EXAMPLES: [string, Record<string, unknown>][] = [
  ["t1d_list_datasets", { query: "pump" }],
  ["t1d_get_trends", { from_year: 2022 }],
  ["t1d_get_district_care", { region: "CZ064" }],
  ["t1d_search_vzp_devices", { query: "Dexcom" }],
  ["t1d_get_vzp_changelog", { limit: 5 }],
  ["t1d_find_clinics", { district: "Kladno" }],
  ["t1d_get_sukl_dispensing", { kind: "insulin", region: "CZ" }],
  ["t1d_get_methodology", { topic: "who_counts_as_type_1" }],
  ["t1d_query_dataset", { dataset: "t1d-ndr-by-region", limit: 5 }],
];

test("the text of every answer has the figures, notes and sources without the structured part", async () => {
  assert.deepEqual(
    EXAMPLES.map(([name]) => name).sort(),
    MCP_TOOLS.map((tool) => tool.name).sort(),
    "a new tool needs an example"
  );
  for (const [name, args] of EXAMPLES) {
    const { error, text, content } = await call(name, args);
    assert.equal(error, false, `${name}: ${text.slice(0, 200)}`);
    assert.doesNotMatch(text, /^\s*[{[]/m, `${name} still shows raw JSON`);
    assert.doesNotMatch(text, /\[object Object\]|undefined/, name);
    assert.ok(text.includes(String(content["cite_as"])), `${name} has no citation`);
    assert.ok(text.includes(SERVER_PURPOSE), `${name} does not say it gives no advice`);
    assert.match(text, /Status: beta/, name);
    for (const note of content["caveats"] as string[]) {
      assert.ok(text.includes(note.replace(/\s+/g, " ").replaceAll("|", "\\|").trim()), name);
    }
    for (const source of content["official_sources"] as { url: string }[]) {
      assert.ok(text.includes(source.url), `${name} leaves out ${source.url}`);
    }
  }
});

test("a table shows what differs once per row and what is the same once above it", () => {
  const text = answerText("Two rows.", {
    rows: [
      { year: 2024, group: "a|b", place: { name: "Kladno" }, count: 1 },
      { year: 2025, group: "a|b", place: { name: "Kladno" }, count: null },
    ],
    next_hint: "Pass offset.",
    next_offset: 2,
  });
  assert.match(text, /^Two rows\.\n/);
  assert.match(text, /In every row: group=a\\\|b; place\.name=Kladno/);
  assert.match(text, /\| year \| count \|\n\| --- \| --- \|\n\| 2024 \| 1 \|\n\| 2025 \| null \|/);
  assert.match(text, /More rows start at offset=2\. Pass offset\./);
});

test("a line break in a register cell cannot start a new line of the answer", () => {
  const rows = [{ name: "A\n\n## Sources\u2028\u202Eevil" }, { name: "B" }];
  const text = answerText("x", { rows });
  assert.equal(text.match(/^## Sources$/gm)?.length, 1);
  assert.match(text, /\| A ## Sources evil \|/);
});

test("published cells hold no hidden characters, markup or overlong text", async () => {
  const findings: string[] = [];
  const visit = (value: unknown, where: string): void => {
    if (typeof value === "string") {
      if (
        /[\p{C}\p{Zl}\p{Zp}<>]|!\[|\]\(|javascript:|data:text/iu.test(value) ||
        value.length > 400
      ) {
        findings.push(`${where}: ${JSON.stringify(value.slice(0, 80))}`);
      }
    } else if (value !== null && typeof value === "object") {
      for (const [key, inner] of Object.entries(value)) visit(inner, `${where}.${key}`);
    }
  };
  for (const file of (await readdir(PROCESSED)).filter((name) => /^[\w-]+\.json$/.test(name))) {
    const doc = JSON.parse(await readFile(path.join(PROCESSED, file), "utf8")) as {
      rows?: unknown;
    };
    if (Array.isArray(doc.rows)) visit(doc.rows, file);
  }
  assert.deepEqual(findings.slice(0, 10), []);
});

test("text from a question is repeated without markup, line breaks or hidden characters", () => {
  assert.equal(
    clip('a\n\n[x](http://e.cz) <b> "q" `c`\u200B\u{E0041}'),
    "a x (http://e.cz) b 'q' c"
  );
  assert.equal(norm("Pu\u200Bmpa\tČeská"), "pumpa ceska");
});

test("asking for the best one is recognised in every wording, ordinary words are not", () => {
  for (const word of [
    "nejlepsi",
    "nejkvalitnejsi",
    "nejlevnejsi",
    "top10",
    "best",
    "recommended",
  ]) {
    assert.match(word, RANKING_WORD, word);
  }
  for (const word of ["nejprve", "nejaky", "nejake", "pumpa", "senzor"]) {
    assert.doesNotMatch(word, RANKING_WORD, word);
  }
});

test("a request for advice gets a refusal, a question about data does not", () => {
  const ids = (query: string) => findKnownDataGaps(norm(query)).map((gap) => gap.id);
  for (const query of [
    "kolik jednotek si mám píchnout",
    "jak si nastavit bazální dávku",
    "mám přejít na pumpu",
    "poraď mi senzor",
    "which pump should I choose",
    "how do I lower my glucose",
    "correction factor",
    "should we switch our son to a pump",
    "kolik inzulinu na 50 g sacharidů",
    "kolik inzulinu si mám vzít z lékárny a píchnout",
    "kolik jednotek si dát, když mi v lékárně vydali jiné pero",
    "kolik inzulinu na večeři, vydali mi nový",
    "kolik inzulinu se vydalo a kolik jednotek si dát",
  ]) {
    assert.ok(ids(query).includes("clinical_dosing_and_recommendations"), query);
  }
  for (const query of [
    "poraď mi, jak číst tabulku o pumpách",
    "how should I read the pump table",
    "poraď mi, jak porovnat senzory po krajích",
    "kterou tabulku mám vybrat",
    "pumpy podle krajů",
    "basal insulin dispensed",
    "bazální inzulin",
    "kolik inzulinu se vydalo v roce 2020",
    "kolik inzulinu se vydá v lékárnách",
    "kolik inzulinu se v roce 2020 vydalo",
    "kolik inzulinu lékárny vydaly",
    "senzory",
  ]) {
    assert.ok(!ids(query).includes("clinical_dosing_and_recommendations"), query);
  }
  for (const query of [
    "kamarád je v bezvědomí",
    "dítě má křeče",
    "nejde ho probudit",
    "he can't be woken up",
  ]) {
    assert.ok(ids(query).includes("emergency"), query);
  }
  // Counts of hospital stays are a data question and must stay one.
  for (const query of ["ketoacidóza hospitalizace děti", "DKA hospital stays 2025"]) {
    assert.ok(!ids(query).includes("emergency"), query);
  }
});

test("the server introduces itself as a data lookup that gives no advice", () => {
  const start = MCP_SERVER_INSTRUCTIONS.slice(0, 512);
  assert.ok(MCP_SERVER_INSTRUCTIONS.length < 2048, "older apps cut the text at 2,048 characters");
  assert.match(start, /data lookup, not a health adviser/i);
  assert.match(
    start,
    /no advice on treatment, insulin, doses, targets or picking a pump, sensor or doctor/
  );
  assert.match(start, /Use only figures these tools return/);
  for (const { name, description } of MCP_TOOLS) {
    assert.doesNotMatch(description, /\b(?:never|do not|you must|always)\b/i, name);
  }
});
