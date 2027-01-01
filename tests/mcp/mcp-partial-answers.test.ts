// An answer that shows only a part must say what the rest is, so nobody takes the part for the whole.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { findKnownDataGaps } from "../../src/mcp-data-gaps.ts";
import { executeMcpTool } from "../../src/mcp-tools.ts";

const load = async (name: string) =>
  JSON.parse(await readFile(path.join("data", "processed", name), "utf8"));
const ask = async (tool: string, args: Record<string, unknown>) => {
  const result = await executeMcpTool(tool, args, load);
  assert.equal(result.isError, undefined, result.content[0]!.text);
  return result.structuredContent as Record<string, unknown> & { caveats: string[] };
};
const total = (counts: unknown) =>
  Object.values(counts as Record<string, number>).reduce((sum, count) => sum + count, 0);

test("one kind of reimbursement change comes with the counts of the others", async () => {
  const all = await ask("t1d_get_vzp_changelog", {});
  const counts = all["counts_by_change_type"] as Record<string, number>;
  assert.equal(total(counts), all["total_matched"]);
  for (const [type, count] of Object.entries(counts)) {
    const one = await ask("t1d_get_vzp_changelog", { change_type: type });
    assert.equal(one["total_matched"], count);
    assert.deepEqual(one["counts_by_change_type"], counts);
    assert.equal(
      /OTHER CHANGES TOO/.test(one.caveats.join("\n")),
      Object.keys(counts).length > 1,
      type
    );
  }
});

test("clinics come counted by type, also when the list is cut", async () => {
  const cut = await ask("t1d_find_clinics", { district: "Ostrava-město", limit: 2 });
  assert.equal((cut["clinics"] as unknown[]).length, 2);
  assert.ok((cut["total_matched"] as number) > 2);
  assert.equal(total(cut["sites_by_type"]), cut["total_matched"]);
});

test("device tables mark a year that is not finished", async () => {
  const { rows } = await load("t1d-devices-monthly.json");
  const last = Math.max(...rows.map((row: { year: number }) => row.year));
  const months = rows.filter((row: { year: number }) => row.year === last);
  const lastMonth = Math.max(...months.map((row: { month: number }) => row.month));
  const answer = await ask("t1d_query_dataset", {
    dataset: "t1d-devices-monthly",
    filters: { year: last },
    limit: 3,
  });
  assert.equal(/cover an incomplete year/.test(answer.caveats.join("\n")), lastMonth < 12);
});

test("signal codes are found even when only active devices are asked for", async () => {
  const args = { category: "cgm_signal_code" };
  const active = await ask("t1d_search_vzp_devices", { ...args, active_only: true });
  assert.ok((active["total_matched"] as number) > 0);
  assert.equal(
    active["total_matched"],
    (await ask("t1d_search_vzp_devices", args))["total_matched"]
  );
});

test("assistants at school are a listed gap, AI assistants are not", () => {
  const ids = (query: string) => findKnownDataGaps(query).map((gap) => gap.id);
  for (const query of ["asistent pedagoga u dětí s diabetem", "school assistant diabetes"]) {
    assert.ok(ids(query).includes("school_support"), query);
  }
  assert.ok(!ids("AI asistent").includes("school_support"));
});
