// The MCP page promises what the server does. Every prepared question, tool name and link rule is
// checked here against the server code itself, so the page cannot drift from it unnoticed.
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import {
  formatValue,
  genericColumns,
  readAnswer,
  safeUrl,
  valueAt,
} from "../../docs/mcp-answer.mjs";
import {
  buildMessage,
  curlCommand,
  MCP_ENDPOINT,
  sendMessage,
  type McpMessage,
} from "../../docs/mcp-client.mjs";
import { PARAM_TEXTS, QUESTIONS, TOOL_TEXTS, VALUE_TEXTS } from "../../docs/mcp-examples.mjs";
import { formFields, readArguments } from "../../docs/mcp-form.mjs";
import { TEXTS } from "../../docs/mcp-texts.mjs";
import { MCP_TOOLS } from "../../src/mcp-tool-defs.ts";
import { executeMcpTool, type McpDataLoader } from "../../src/mcp-tools.ts";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const PAGES = ["docs/mcp.html", "docs/en/mcp.html"] as const;
const load: McpDataLoader = async (file) =>
  JSON.parse(await readFile(path.join(ROOT, "data", "processed", file), "utf8"));
const page = (rel: string) => readFile(path.join(ROOT, rel), "utf8");

const toolNames = MCP_TOOLS.map((tool) => tool.name).sort();
const parametersOf = (name: string) => {
  const schema = MCP_TOOLS.find((tool) => tool.name === name)?.inputSchema;
  return Object.keys((schema as { properties?: object } | undefined)?.properties ?? {});
};

for (const question of QUESTIONS) {
  test(`the prepared question "${question.id}" gets a full answer from the server`, async () => {
    const known = new Set(parametersOf(question.tool));
    for (const name of Object.keys(question.args)) {
      assert.ok(known.has(name), `${question.tool} has no parameter ${name}`);
    }
    const result = await executeMcpTool(question.tool, question.args, load);
    assert.notEqual(result.isError, true, result.content[0]?.text);
    const answer = readAnswer(result.structuredContent);

    assert.ok(answer.rows.length + answer.topics.length > 0, "the answer must not be empty");
    assert.ok(answer.citation.length > 0, "the answer must have a citation");
    assert.ok(answer.pageUrl, "the answer must link to a page of this site");
    for (const file of answer.officialSources) {
      assert.ok(file.url, `the page would not link the official file ${file.name}`);
    }
    for (const topic of answer.topics) assert.ok(safeUrl(topic["full_chapter_url"]));

    // An empty cell is fine in one row, a column empty in every row is a renamed field.
    for (const [column, cs, en] of question.columns ?? []) {
      assert.ok(cs && en, `${column} needs a heading in both languages`);
      assert.ok(
        answer.rows.some((row) => (valueAt(row, column) ?? null) !== null),
        `no row has the column ${column}`
      );
    }
  });
}

test("the question about HbA1c shows a missing figure, not a number", async () => {
  const gap = QUESTIONS.find((question) => question.id === "gap")!;
  const result = await executeMcpTool(gap.tool, gap.args, load);
  const [first] = readAnswer(result.structuredContent).gaps;
  assert.match(String(first?.["what_is_missing"]), /HbA1c/);
  assert.ok(first?.["what_is_available_instead"]);
});

test("the page names exactly the tools and parameters the server has", async () => {
  assert.deepEqual(Object.keys(TOOL_TEXTS).sort(), toolNames);
  const parameters = [...new Set(toolNames.flatMap(parametersOf))].sort();
  assert.deepEqual(Object.keys(PARAM_TEXTS).sort(), parameters);
  for (const [index, rel] of PAGES.entries()) {
    const list = (await page(rel)).split('id="nastroje"')[1] ?? "";
    const listed = [...list.matchAll(/<code>(t1d_\w+)<\/code>/g)].map((match) => match[1]!);
    assert.deepEqual(listed.sort(), toolNames, `${rel}: list of tools`);
    for (const pair of Object.values(TOOL_TEXTS)) {
      assert.ok(list.includes(`<dt>${pair[index]}</dt>`), `${rel}: ${pair[index]}`);
    }
  }
});

test("both pages say it is data and not medical advice, that it is a beta, and give one address", async () => {
  const [cs, en] = await Promise.all(PAGES.map(page));
  assert.match(cs!, /Jen data, žádné lékařské rady\./);
  assert.match(en!, /Data only, no medical advice\./);
  assert.match(TEXTS["dataOnly"]![0], /diabetologem/);
  assert.match(TEXTS["dataOnly"]![1], /diabetologist/);
  for (const html of [cs!, en!]) {
    assert.match(html, />\s*Beta\b/i);
    assert.ok(html.includes(`<code id="mcp-address">${MCP_ENDPOINT}</code>`));
    const policy = /connect-src ([^;]+);/.exec(html)?.[1];
    assert.equal(policy, `'self' ${new URL(MCP_ENDPOINT).origin}`);
  }
});

test("every text of the page exists in Czech and English without a long dash", () => {
  const pairs = [TEXTS, TOOL_TEXTS, PARAM_TEXTS, ...Object.values(VALUE_TEXTS)].flatMap((group) =>
    Object.entries(group)
  );
  const questions = QUESTIONS.flatMap((q) => [
    [q.id, [q.cs, q.en]] as const,
    [q.id, [q.csScope, q.enScope]] as const,
  ]);
  for (const [name, [cs, en]] of [...pairs, ...questions]) {
    assert.ok(cs.trim() && en.trim(), `${name} is missing a language`);
    assert.doesNotMatch(cs + en, /\u2014/, name);
  }
});

test("only our own addresses and the source registers become links", () => {
  for (const good of [
    "https://data.sjednickou.cz/docs/metodika.html#x",
    "https://github.com/SheVyY/t1d-cz-data/blob/main/METHODOLOGY.md",
    "https://datanzis.uzis.gov.cz/data/file.csv",
  ]) {
    assert.equal(safeUrl(good), good);
  }
  for (const bad of [
    "javascript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "http://data.sjednickou.cz/docs/",
    "https://data.sjednickou.cz.example.com/",
    "https://data.sjednickou.cz:8443/",
    "https://user@data.sjednickou.cz/",
    "https://example.com/?u=https://data.sjednickou.cz/",
    "https://github.com/someone/t1d-cz-data/",
    "https://github.com/SheVyY/t1d-cz-data/../../someone/else",
    "//data.sjednickou.cz/",
    "",
    null,
    undefined,
    { href: "https://data.sjednickou.cz/" },
  ]) {
    assert.equal(safeUrl(bad), null, String(bad));
  }
});

test("server text can only enter the page as text", async () => {
  const files = (await readdir(path.join(ROOT, "docs"))).filter((name) =>
    /^mcp-.*\.mjs$/.test(name)
  );
  assert.ok(files.length >= 5);
  for (const name of files) {
    const code = await page(`docs/${name}`);
    assert.doesNotMatch(
      code,
      /innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function|DOMParser/,
      name
    );
  }
});

test("a damaged answer does not break the page and an empty value never reads as zero", () => {
  for (const content of [null, undefined, "text", 5, [], { rows: "x", caveats: 3, topics: null }]) {
    const answer = readAnswer(content);
    assert.deepEqual([answer.rows, answer.gaps, answer.caveats], [[], [], []]);
    assert.equal(answer.pageUrl, null);
  }
  assert.equal(formatValue(null, "number", false), "neuvedeno");
  assert.equal(formatValue(undefined, "percent", true), "not stated");
  assert.equal(formatValue(0, "number", true), "0");
  assert.equal(formatValue(98.63, "percent", true), "98.63%");
  assert.equal(formatValue(43.2, "percent", true), "43.20%");
  assert.equal(formatValue(100, "percent", true), "100%");
  assert.equal(formatValue(1234.5, "czk", true), "CZK 1,234.50");
  assert.equal(formatValue("added", "change", false), "Přidáno");
  assert.equal(formatValue({ a: 1 }, "raw", false), '{"a":1}');
});

test("columns of a free question come from all rows, because empty fields are left out", () => {
  const columns = genericColumns([
    { year: 2024, icd10_code: 10 },
    { year: 2025, deaths_in_year: 38357, clinics: { sites: 2 } },
  ]);
  assert.deepEqual(
    columns.map(([name, , , kind]) => [name, kind]),
    [
      ["year", "raw"],
      ["icd10_code", "raw"],
      ["deaths_in_year", "number"],
      ["clinics.sites", "number"],
    ]
  );
});

test("the form is built from the server's own schema and turns back into arguments", () => {
  const schema = MCP_TOOLS.find((tool) => tool.name === "t1d_query_dataset")!.inputSchema;
  const fields = formFields(schema, { filters: { year: 2025 } });
  const dataset = fields.find((field) => field.name === "dataset")!;
  assert.deepEqual([dataset.required, dataset.shown], [true, true]);
  assert.equal(fields.find((field) => field.name === "offset")!.shown, false);

  const typed = [
    { name: "limit", type: "integer" },
    { name: "active_only", type: "boolean" },
    { name: "filters", type: "object" },
    { name: "query", type: "string" },
  ];
  assert.deepEqual(
    readArguments(typed, { limit: "5", active_only: "false", filters: '{"a":1}', query: "  " }),
    { args: { limit: 5, active_only: false, filters: { a: 1 } } }
  );
  assert.deepEqual(readArguments(typed, { filters: "{a:1}" }), { badField: "filters" });
  assert.deepEqual(readArguments(typed, { limit: "five" }), { badField: "limit" });
});

test("the page says what went wrong instead of showing a technical error", async () => {
  const message = buildMessage("tools/list", {});
  const ask = (reply: () => Promise<Response>) =>
    sendMessage(message, { fetchImpl: reply as typeof fetch, now: () => 0 });

  assert.deepEqual(await ask(() => Promise.reject(new TypeError("failed"))), {
    problem: "offline",
  });
  assert.deepEqual(await ask(async () => new Response("", { status: 429 })), { problem: "busy" });
  assert.deepEqual(await ask(async () => new Response("", { status: 500 })), { problem: "server" });
  assert.deepEqual(await ask(async () => new Response("<html>")), { problem: "server" });
  assert.deepEqual(await ask(async () => Response.json({ error: { message: "x" } })), {
    problem: "server",
    detail: "x",
  });
  const fine = await ask(async () => Response.json({ result: { ok: true } }));
  assert.deepEqual(fine, { result: { ok: true }, ms: 1, bytes: 22 });
});

test("the command for a terminal survives quotes in the question", () => {
  const message: McpMessage = buildMessage("tools/call", { name: "x", arguments: { q: "it's" } });
  const command = curlCommand(message);
  assert.ok(command.startsWith(`curl -s ${MCP_ENDPOINT} `));
  const body = /-d '(.*)'$/s.exec(command)![1]!.replaceAll("'\\''", "'");
  assert.deepEqual(JSON.parse(body), message);
});
