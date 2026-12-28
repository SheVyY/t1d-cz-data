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
      `claude mcp add --transport http t1d-cz-data https://${host}/mcp`
    );
  }
});

test("every copy button points at a text on the page", async () => {
  for (const html of await pages()) {
    const targets = [...html.matchAll(/data-copy-from="([^"]+)"/g)].map((match) => match[1]!);
    assert.deepEqual(targets, ["mcp-address", "mcp-claude-code"]);
    for (const id of targets) assert.ok(html.includes(`id="${id}"`), id);
  }
});

test("both pages say it is a beta with data only and no medical advice", async () => {
  const [cs, en] = await pages();
  assert.match(cs!, /Jen data, žádné lékařské rady\./);
  assert.match(en!, /Data only, no medical advice\./);
  for (const html of [cs!, en!]) assert.match(html, />\s*Beta\b/i);
});
