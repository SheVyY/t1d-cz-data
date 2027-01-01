// The page on connecting an AI assistant promises what the server does. Tool names and the address
// are checked here against the server code itself, so the page cannot drift from it.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { MCP_TOOLS } from "../../src/mcp-tool-defs.ts";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const read = (rel: string) => readFile(path.join(ROOT, rel), "utf8");
const pages = () => Promise.all(["docs/mcp.html", "docs/en/mcp.html"].map(read));

test("the page names exactly the tools the server has", async () => {
  const toolNames = MCP_TOOLS.map((tool) => tool.name).sort();
  for (const html of await pages()) {
    const list = html.split('id="nastroje"')[1] ?? "";
    const listed = [...list.matchAll(/<code>(t1d_\w+)<\/code>/g)].map((match) => match[1]!);
    assert.deepEqual(listed.sort(), toolNames);
  }
});

test("the page and the command give the address the server is deployed on", async () => {
  const host = /pattern = "([^"]+)"/.exec(await read("workers/mcp/wrangler.toml"))?.[1];
  assert.ok(host, "the Worker must have a custom domain");
  for (const html of await pages()) {
    assert.ok(html.includes(`<code id="mcp-address">https://${host}/mcp</code>`));
    const command = /<code id="mcp-claude-code"\s*>([^<]+)<\/code/.exec(html)?.[1];
    assert.equal(
      command?.trim().replace(/\s+/g, " "),
      `claude mcp add --scope user --transport http t1d-cz-data https://${host}/mcp`
    );
  }
});

test("every copy button points at a text on the page", async () => {
  for (const html of await pages()) {
    const targets = [...html.matchAll(/data-copy-from="([^"]+)"/g)].map((match) => match[1]!);
    assert.deepEqual(targets.slice(0, 3), ["mcp-address", "mcp-claude-code", "mcp-antigravity"]);
    assert.equal(new Set(targets).size, targets.length);
    for (const id of targets) assert.ok(html.includes(`id="${id}"`), id);
    // Every example question can be copied, so nobody has to retype it.
    const questions = [...html.matchAll(/id="(mcp-q-\w+)"/g)].map((match) => match[1]!);
    assert.deepEqual(targets.slice(3), questions);
  }
});

test("the settings for Antigravity are valid JSON with the server address", async () => {
  for (const html of await pages()) {
    const shown = /<code id="mcp-antigravity"\s*>([^<]+)<\/code/.exec(html)?.[1] ?? "";
    const address = /<code id="mcp-address">([^<]+)</.exec(html)?.[1];
    assert.deepEqual(JSON.parse(shown), { mcpServers: { "t1d-cz-data": { serverUrl: address } } });
  }
});

test("the expected answer to the first question matches the published table", async () => {
  type Row = { year: number; cohort: string; patients: number; with_pump: number };
  const { rows } = JSON.parse(await read("data/processed/t1d-ndr-trends.json")) as { rows: Row[] };
  const row = rows.find((r) => r.year === 2025 && r.cohort === "youth_0_19_insulin_only");
  assert.ok(row);
  const shown = (await pages()).map((html) =>
    /id="mcp-expected"\s*>([^<]+)</.exec(html)?.[1]?.replace(/&nbsp;|\s+/g, " ")
  );
  const share = ((100 * row.with_pump) / row.patients).toFixed(1);
  const group = (n: number, mark: string) => String(n).replace(/\B(?=(\d{3})+$)/g, mark);
  assert.deepEqual(shown, [
    `${group(row.with_pump, " ")} z ${group(row.patients, " ")}, tedy ${share.replace(".", ",")} %`,
    `${group(row.with_pump, ",")} of ${group(row.patients, ",")}, or ${share}%`,
  ]);
});

test("both pages say it is a beta with data only and no medical advice", async () => {
  const [cs, en] = await pages();
  assert.match(cs!, /Jen data, žádné lékařské rady\./);
  assert.match(en!, /Data only, no medical advice\./);
  for (const html of [cs!, en!]) assert.match(html, />\s*Beta\b/i);
});
