// Generated text files must leave their generator already formatted, so `pnpm refresh` and the
// single commands (`pnpm report`, `pnpm render:charts`, `pnpm sync:docs`) reproduce the committed
// files byte for byte without a separate `pnpm format`.
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { translateVegaLiteSpecToEn } from "../../src/chart-i18n.ts";
import { formatForRepo } from "../../src/format-output.ts";

const ROOT = process.cwd();

test("formatForRepo applies the repository Prettier config to Markdown and JSON", async () => {
  const md = await formatForRepo("| a | b |\n|---|---|\n| 1 | 22222 |\n", path.join(ROOT, "x.md"));
  assert.equal(md, "| a   | b     |\n| --- | ----- |\n| 1   | 22222 |\n");
  const json = await formatForRepo('{"domain":[\n1,\n2,\n3\n]}', path.join(ROOT, "x.json"));
  assert.equal(json, '{ "domain": [1, 2, 3] }\n');
});

test("every English chart spec equals the formatted translation of its Czech spec", async () => {
  const visDir = path.join(ROOT, "visualizations");
  const files = (await readdir(visDir)).filter((f) => f.endsWith(".vl.json")).sort();
  assert.ok(files.length >= 16, `expected >= 16 chart specs, found ${files.length}`);
  for (const file of files) {
    const csSpec = JSON.parse(await readFile(path.join(visDir, file), "utf8")) as Record<
      string,
      unknown
    >;
    const enPath = path.join(visDir, "en", file);
    const expected = await formatForRepo(
      JSON.stringify(translateVegaLiteSpecToEn(file, csSpec), null, 2),
      enPath
    );
    assert.equal(
      await readFile(enPath, "utf8"),
      expected,
      `visualizations/en/${file} is stale or unformatted: run \`pnpm render:charts\``
    );
  }
});

test("generated Markdown is a Prettier fixpoint and the generators call the formatter", async () => {
  for (const rel of ["reports/cz-t1d-overview.md", "data/CATALOG.md", "DATA_CHANGELOG.md"]) {
    const abs = path.join(ROOT, rel);
    const content = await readFile(abs, "utf8");
    assert.equal(await formatForRepo(content, abs), content, `${rel} is not Prettier-formatted`);
  }
  for (const script of ["generate-report.ts", "render-charts.ts"]) {
    const src = await readFile(path.join(ROOT, "scripts", script), "utf8");
    assert.match(src, /await formatForRepo\(/, `scripts/${script} must format what it writes`);
  }
  const pkg = JSON.parse(await readFile(path.join(ROOT, "package.json"), "utf8")) as {
    scripts: Record<string, string>;
  };
  assert.match(
    pkg.scripts.refresh ?? "",
    /&& prettier --write \.[^&]*$/,
    "refresh ends with format"
  );
});
