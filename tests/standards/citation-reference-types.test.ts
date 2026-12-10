// CFF 1.2.0 allows "dataset" only as the root type; a reference typed "dataset" fails schema validation.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

const ROOT = path.resolve(import.meta.dirname, "..", "..");

// Copied from https://citation-file-format.github.io/1.2.0/schema.json (definitions.reference.type).
const CFF_REFERENCE_TYPES = new Set([
  "art",
  "article",
  "audiovisual",
  "bill",
  "blog",
  "book",
  "catalogue",
  "conference-paper",
  "conference",
  "data",
  "database",
  "dictionary",
  "edited-work",
  "encyclopedia",
  "film-broadcast",
  "generic",
  "government-document",
  "grant",
  "hearing",
  "historical-work",
  "legal-case",
  "legal-rule",
  "magazine-article",
  "manual",
  "map",
  "multimedia",
  "music",
  "newspaper-article",
  "pamphlet",
  "patent",
  "personal-communication",
  "proceedings",
  "report",
  "serial",
  "slides",
  "software-code",
  "software-container",
  "software-executable",
  "software-virtual-machine",
  "software",
  "sound-recording",
  "standard",
  "statute",
  "thesis",
  "unpublished",
  "video",
  "website",
]);

test("every CITATION.cff references[].type is valid in CFF 1.2.0", async () => {
  const lines = (await readFile(path.join(ROOT, "CITATION.cff"), "utf8")).split("\n");
  const start = lines.findIndex((l) => l === "references:");
  assert.ok(start >= 0, "references: block missing");
  const types: string[] = [];
  for (const line of lines.slice(start + 1)) {
    if (/^\S/.test(line)) break; // next top-level key
    const m = /^ {2}- type: (\S+)\s*$/.exec(line);
    if (m) types.push(m[1]!.replace(/^["']|["']$/g, ""));
  }
  assert.ok(types.length > 0, "no reference types parsed");
  for (const t of types) assert.ok(CFF_REFERENCE_TYPES.has(t), `invalid CFF reference type: ${t}`);
});
