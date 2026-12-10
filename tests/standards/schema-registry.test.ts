import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { DATASET_SCHEMAS, type DatasetSpec } from "../../src/schemas.ts";

const SRC = path.join(process.cwd(), "src");

// Why: the registry is split into domain files; a file missing from the barrel would silently drop tables.
test("DATASET_SCHEMAS joins every src/schemas-<domain>.ts exactly once, in barrel import order", async () => {
  const barrel = await readFile(path.join(SRC, "schemas.ts"), "utf8");
  const imported = [...barrel.matchAll(/from "\.\/(schemas-[a-z-]+\.ts)"/g)].map((m) => m[1]!);
  const onDisk = (await readdir(SRC)).filter((f) => /^schemas-[a-z-]+\.ts$/.test(f)).sort();
  assert.deepEqual(
    [...imported].sort(),
    onDisk,
    "every domain schema file is imported by src/schemas.ts"
  );

  const joined: DatasetSpec[] = [];
  for (const file of imported) {
    const mod = (await import(path.join(SRC, file))) as Record<string, readonly DatasetSpec[]>;
    const arrays = Object.values(mod);
    assert.equal(arrays.length, 1, `${file} exports exactly one schema list`);
    joined.push(...arrays[0]!);
  }
  assert.deepEqual(joined, [...DATASET_SCHEMAS]);
});

test("every dataset name in the registry is unique", () => {
  const names = DATASET_SCHEMAS.map((d) => d.name);
  assert.equal(new Set(names).size, names.length);
});
