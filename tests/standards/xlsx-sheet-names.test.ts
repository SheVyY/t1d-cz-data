// Sheet names are what people see first: Excel rules, Czech wording, and docs that quote them by name.
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { DATASET_SCHEMAS } from "../../src/schemas.ts";

const ROOT = process.cwd();
const NAMES = DATASET_SCHEMAS.map((s) => s.excelSheetName);

test("sheet names follow Excel rules and keep the N.M number", () => {
  assert.equal(
    new Set(NAMES.map((n) => n.toLowerCase())).size,
    NAMES.length,
    "duplicate sheet name"
  );
  for (const name of NAMES) {
    assert.ok(name.length <= 31, `${name}: Excel allows at most 31 characters`);
    assert.doesNotMatch(
      name,
      /[:\\/?*[\]']/,
      `${name}: character Excel forbids or link refs break on`
    );
    assert.match(name, /^[1-9]\.\d{1,2} \p{Lu}/u, `${name}: section number, then a capital letter`);
  }
});

test("sheet names are written in Czech with diacritics, not ASCII shorthand", () => {
  const ascii =
    /\b(?:Hosp|Vykony|Pracoviste|Preskripce typ|ZP|dle|pohlavi|veku|zachytu|SUKL|CDS)\b/;
  for (const name of NAMES) assert.doesNotMatch(name, ascii, `${name}: write it out in Czech`);
});

test("docs that quote a sheet by name use its current name", async () => {
  const dirs = ["docs", "docs/en", "."];
  const known = new Set(NAMES);
  for (const dir of dirs) {
    for (const file of (await readdir(path.join(ROOT, dir))).filter((f) => f.endsWith(".md"))) {
      const text = await readFile(path.join(ROOT, dir, file), "utf8");
      for (const m of text.matchAll(/`([1-9]\.\d{1,2} \p{Lu}[^`]*)`/gu)) {
        assert.ok(known.has(m[1]!), `${dir}/${file}: sheet "${m[1]}" does not exist`);
      }
    }
  }
});

test("Excel prose names sheets through the schema, never as a literal", async () => {
  // A literal like "3.3 Uhrady pojistoven" in cover text survived a rename once.
  const literal = /(?<![\p{L}\d.])[1-9]\.\d{1,2} \p{Lu}\p{Ll}/u;
  const dir = path.join(ROOT, "src");
  for (const file of (await readdir(dir)).filter((f) => /^xlsx-.*\.ts$/.test(f))) {
    const lines = (await readFile(path.join(dir, file), "utf8")).split("\n");
    lines.forEach((line, i) => {
      assert.doesNotMatch(line, literal, `src/${file}:${i + 1}: use the schema's excelSheetName`);
    });
  }
});
