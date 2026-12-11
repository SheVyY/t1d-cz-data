/**
 * The dataset is a community project, so reader docs and published metadata never speak as one
 * person ("skrývám", "I publish"). A fixed verb list misses forms, so Czech also rejects any word
 * ending in the first-person -uji/-uju (third person plural is -ují). Code spans and URLs are not prose.
 */
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

const ROOT = path.resolve(import.meta.dirname, "..", "..");

const CZECH_FILES = [
  "METHODOLOGY.md",
  "README.md",
  "LEGAL.md",
  "CONTRIBUTING.md",
  "CHANGELOG.md",
  "DATA_CHANGELOG.md",
  "DATA_CARD.md",
  "GAPS.md",
  "SOURCES.md",
  "GLOSSARY.md",
  "docs/pro-lekare.md",
  "docs/pro-novinare.md",
  "visualizations/charts.json",
  "data/datapackage.json",
  ...readdirSync(path.join(ROOT, "src"))
    .filter((f) => /^(schemas-.+|chart-i18n.*)\.ts$/.test(f))
    .map((f) => `src/${f}`),
].filter((rel) => existsSync(path.join(ROOT, rel)));

const ENGLISH_FILES = [
  ...readdirSync(ROOT).filter((f) => f.endsWith(".en.md")),
  ...readdirSync(path.join(ROOT, "docs", "en"))
    .filter((f) => f.endsWith(".md"))
    .map((f) => `docs/en/${f}`),
];

const CZECH_FIRST_PERSON_RE = new RegExp(
  "(?<!\\p{L})(\\p{L}+(?:uji|uju)|skrývám|skryji|řadím|beru|sčítám|počítám|nepočítám|nezapočítávám|" +
    "vynechávám|používám|použiju|uvádím|převádím|ukládám|nemíchám|dělím|plním|připravím|jsem|budu|" +
    "můj|moje|mojí|mých|mými|mnou|nenašel|udělal|spároval|odebral)(?!\\p{L})",
  "giu"
);
// "type I" is a diagnosis name, not a pronoun.
const ENGLISH_FIRST_PERSON_RE = /(?<![\p{L}/])(?<!type )(I|my|My|me|mine|myself)(?![\p{L}/'’-])/gu;

const prose = (line: string): string =>
  line.replace(/https?:\/\/\S+/g, " ").replace(/`[^`\n]*`/g, " ");

function firstPersonHits(files: string[], re: RegExp): string[] {
  const hits: string[] = [];
  for (const rel of files) {
    readFileSync(path.join(ROOT, rel), "utf8")
      .split("\n")
      .forEach((line, i) => {
        for (const m of prose(line).matchAll(re)) hits.push(`${rel}:${i + 1}: "${m[0]}"`);
      });
  }
  return hits;
}

test("Czech reader docs and published metadata never speak in the first person singular", () => {
  assert.ok(
    CZECH_FILES.includes("METHODOLOGY.md") && CZECH_FILES.includes("data/datapackage.json")
  );
  assert.deepEqual(firstPersonHits(CZECH_FILES, CZECH_FIRST_PERSON_RE), []);
});

test("English reader docs never speak in the first person singular", () => {
  assert.ok(ENGLISH_FILES.includes("README.en.md") && ENGLISH_FILES.includes("LEGAL.en.md"));
  assert.deepEqual(firstPersonHits(ENGLISH_FILES, ENGLISH_FIRST_PERSON_RE), []);
});

test("the first-person patterns catch the forms they are meant for", () => {
  const cz = (s: string) => [...s.matchAll(CZECH_FIRST_PERSON_RE)].length;
  const en = (s: string) => [...s.matchAll(ENGLISH_FIRST_PERSON_RE)].length;
  assert.equal(cz("Takové počty skrývám i s podíly."), 1);
  assert.equal(cz("Přítomnost ověřuji mezi záznamy."), 1);
  assert.equal(cz("Pojišťovny je vykazují jinak."), 0);
  assert.equal(cz("Malých buněk je málo."), 0);
  assert.equal(en("I publish zero on purpose."), 1);
  assert.equal(en("Cells hidden in my tables."), 1);
  assert.equal(en("Diabetes mellitus type I and I/O."), 0);
});
