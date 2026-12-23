import assert from "node:assert/strict";
import { mkdtemp, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { leftoverTables } from "../../src/leftover-tables.ts";

test("a table the build did not write again is reported, a missing one is not", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "leftover-"));
  try {
    const since = Date.now();
    for (const name of ["old", "new"]) await writeFile(path.join(dir, `${name}.json`), "{}");
    await utimes(path.join(dir, "old.json"), new Date(since - 60_000), new Date(since - 60_000));
    await utimes(path.join(dir, "new.json"), new Date(since + 1000), new Date(since + 1000));
    assert.deepEqual(await leftoverTables(dir, ["old", "new", "missing"], since), ["old"]);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
