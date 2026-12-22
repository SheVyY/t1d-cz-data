// Holds the published files to tests/contract-spec.ts: every header key and every field the
// website reads, with its type and nullability, on every row (not only presence on the first row).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { ALLOWED_FACILITY_TYPES, NOT_A_CLINIC_HARD } from "../../src/clinics.ts";
import { DATASET_SCHEMAS, type FieldSpec } from "../../src/schemas.ts";
import {
  CONTRACT,
  contractProblems,
  type FileContract,
  type Published,
  renderContractListCs,
} from "./contract-spec.ts";

const ROOT = process.cwd();
const read = (name: string): Published =>
  JSON.parse(readFileSync(path.join(ROOT, "data", "processed", `${name}.json`), "utf8"));

test("every contracted file keeps its header keys, field types and nullability on every row", () => {
  const problems: string[] = [];
  let rows = 0;
  for (const contract of CONTRACT) {
    const file = read(contract.file);
    rows += file.rows?.length ?? 0;
    problems.push(...contractProblems(contract, file, read));
  }
  assert.equal(CONTRACT.length, 27, "the contract covers 27 published files");
  assert.ok(rows >= 10_000, `expected >= 10 000 rows checked, got ${rows}`);
  assert.deepEqual(problems.slice(0, 25), [], `${problems.length} contract problems`);
});

test("the contract agrees with DATASET_SCHEMAS: same types, nullable only where the schema allows null", () => {
  let fields = 0;
  for (const contract of CONTRACT) {
    if (!contract.fields) continue;
    const schema = DATASET_SCHEMAS.find((s) => s.name === contract.file);
    if (!schema)
      throw new Error(`${contract.file}: contracted table is missing from DATASET_SCHEMAS`);
    for (const [name, field] of Object.entries({
      ...contract.fields,
      ...contract.subset?.fields,
    })) {
      fields += 1;
      const spec: FieldSpec | undefined = schema.fields.find((f) => f.name === name);
      if (!spec)
        throw new Error(`${contract.file}.${name}: contracted field is missing from the schema`);
      const nullable = field.endsWith("?");
      assert.equal(
        nullable ? field.slice(0, -1) : field,
        spec.type,
        `${contract.file}.${name}: contract and schema disagree on the type`
      );
      // The contract may be stricter than the schema (the website needs a value), never looser.
      if (nullable)
        assert.equal(
          spec.nullable,
          true,
          `${contract.file}.${name}: contract allows null, the schema does not`
        );
    }
    for (const column of Object.keys(contract.subset?.where ?? {}))
      assert.ok(schema.fields.some((f) => f.name === column));
  }
  assert.ok(fields >= 130, `expected >= 130 contracted fields, got ${fields}`);
});

test("the contract check reports a missing field, a null, a wrong type, a bad date and a broken rule", () => {
  const contract: FileContract = {
    file: "fixture",
    header: { generatedAt: "timestamp", "previous.version": "integer", rows: "array" },
    fields: { year: "integer", name: "string", share: "number?", day: "date?", flag: "boolean" },
    subset: { where: { name: "strict" }, fields: { share: "number" } },
    requires: [{ cs: "aspoň 9 řádků", problem: (f) => (f.rows!.length >= 9 ? null : "too few") }],
  };
  const good = { year: 2025, name: "a", share: null, day: "2026-12-01", flag: true };
  const file: Published = {
    generatedAt: "yesterday",
    previous: { version: "1151" },
    rows: [
      good,
      { ...good, year: 2025.5 },
      { ...good, year: null },
      { ...good, name: "" },
      { ...good, share: "12" },
      { ...good, day: "2026-13-01" },
      { ...good, day: "1. 12. 2026" },
      { year: 2025, name: "a", share: 1, day: null },
      { ...good, name: "strict" },
    ],
  };
  const fail = () => {
    throw new Error("no other file is read");
  };
  assert.deepEqual(contractProblems(contract, file, fail), [
    "fixture header generatedAt: is not timestamp",
    "fixture header previous.version: is not integer",
    "fixture row 1 field year: is not integer (got number)",
    "fixture row 2 field year: is null",
    "fixture row 3 field name: is not string (got string)",
    "fixture row 4 field share: is not number (got string)",
    "fixture row 5 field day: is not date (got string)",
    "fixture row 6 field day: is not date (got string)",
    "fixture row 7 field flag: is missing",
    "fixture row 8 field share: is null",
  ]);
  assert.deepEqual(contractProblems(contract, { rows: [good] }, fail), [
    "fixture header generatedAt: is missing",
    "fixture header previous.version: is missing",
    "fixture: too few [aspoň 9 řádků]",
  ]);
  assert.deepEqual(contractProblems({ file: "fixture", fields: {} }, {}, fail), [
    "fixture: rows is missing",
  ]);
});

test("the changelog contract catches a reordered, repeated or uncompared edition (#229)", () => {
  const contract = CONTRACT.find((c) => c.file === "vzp-reimbursement-changelog")!;
  const file = read("vzp-reimbursement-changelog");
  const editions = file.editions as Record<string, unknown>[];
  const named = file.rows![0]!.current_version;
  const problemsWith = (changed: Record<string, unknown>[]) =>
    contractProblems(contract, { ...file, editions: changed }, read).join("\n");

  assert.equal(problemsWith(editions), "");
  assert.match(problemsWith([...editions].reverse()), /repeated or not newest first/);
  assert.match(problemsWith([editions[0]!, editions[0]!]), /repeated or not newest first/);
  assert.match(
    // The newest edition may change nothing, so the one a row names is broken, not the first.
    problemsWith(editions.map((e) => (e.version === named ? { ...e, compared: false } : e))),
    /current_version is not a compared edition/
  );
  assert.match(
    problemsWith(editions.map((e, i) => (i === 0 ? { ...e, url: editions[1]!.url } : e))),
    /url names another edition/
  );
  assert.match(
    problemsWith(editions.map((e, i) => (i === 0 ? { ...e, effective_date: "12/2026" } : e))),
    /effective_date: is not date/
  );
});

test("the SÚKL contract catches a renamed kraj, a hidden newest month, a missing form and mixed coverage (#254)", () => {
  type Rows = Record<string, unknown>[];
  const check = (name: string, edit: (rows: Rows) => Rows) => {
    const file = read(name);
    const contract = CONTRACT.find((c) => c.file === name)!;
    return contractProblems(contract, { ...file, rows: edit(file.rows!) }, read).join("\n");
  };
  const insulin = (edit: (rows: Rows) => Rows) => check("sukl-insulin-dispensing-by-region", edit);
  const glucagon = (edit: (rows: Rows) => Rows) =>
    check("sukl-glucagon-dispensing-by-region", edit);
  const monthOf = (r: Record<string, unknown>) => Number(r.year) * 100 + Number(r.month);

  assert.equal(
    insulin((rows) => rows),
    ""
  );
  assert.equal(
    glucagon((rows) => rows),
    ""
  );
  assert.match(
    insulin((rows) =>
      rows.map((r) => (r.region_code === "CZ080" ? { ...r, region_code: "CZ081" } : r))
    ),
    /need CZ and 14 kraje/
  );
  assert.match(
    insulin((rows) => {
      const newest = Math.max(...rows.map(monthOf));
      return rows.map((r) =>
        r.region_code === "CZ041" && monthOf(r) === newest
          ? { ...r, packages: null, suppression_flag: "primary" }
          : r
      );
    }),
    /no published packages for CZ041/
  );
  assert.match(
    insulin((rows) => rows.map((r, i) => (i === 0 ? { ...r, suppression_flag: "primary" } : r))),
    /suppression_flag and packages disagree/
  );
  assert.match(
    glucagon((rows) => {
      const newest = Math.max(...rows.map((r) => Number(r.year)));
      return rows.filter(
        (r) => !(r.year === newest && r.form === "nasal" && r.region_code === "CZ010")
      );
    }),
    /no row .*"form":"nasal"/
  );
  assert.match(
    glucagon((rows) => {
      const newest = Math.max(...rows.map((r) => Number(r.year)));
      const first = rows.findIndex((r) => r.year === newest);
      return rows.map((r, i) => (i === first ? { ...r, months_covered: 13 } : r));
    }),
    /months_covered is not one value/
  );
  assert.match(
    glucagon((rows) => rows.map((r, i) => (i === 0 ? { ...r, form: "spray" } : r))),
    /unknown form/
  );
});

test("src/clinics.ts keeps the shape the website parses: a one-line regex and a Set of string literals", () => {
  const source = readFileSync(path.join(ROOT, "src", "clinics.ts"), "utf8");

  // The same two expressions as the website's scripts/sync-open-data.ts.
  const names = /const NOT_A_CLINIC_HARD =\s*\/(.+)\/;/.exec(source)?.[1];
  const kinds = /const ALLOWED_FACILITY_TYPES = new Set\(\[([^\]]+)\]\)/.exec(source)?.[1];
  assert.ok(names, "NOT_A_CLINIC_HARD is not a one-line regex literal without flags ending in /;");
  assert.ok(kinds, "ALLOWED_FACILITY_TYPES is not written as new Set([...])");
  assert.match(source, /export const NOT_A_CLINIC_HARD =/);
  assert.match(source, /export const ALLOWED_FACILITY_TYPES = new Set\(\[/);

  // What the website captured is the whole rule, not a prefix of it.
  assert.equal(names, NOT_A_CLINIC_HARD.source, "the captured text is not the whole regex");
  assert.equal(NOT_A_CLINIC_HARD.flags, "", "the website's expression expects no regex flags");

  // The website splits the source on "|": no "|" may sit inside a group or a character class,
  // and every alternative must be a regex on its own.
  let depth = 0;
  let inClass = false;
  assert.equal(names.includes("\\|"), false, "NOT_A_CLINIC_HARD has an escaped |");
  for (let i = 0; i < names.length; i++) {
    const ch = names[i]!;
    if (ch === "\\") i += 1;
    else if (ch === "|")
      assert.ok(depth === 0 && !inClass, `NOT_A_CLINIC_HARD has "|" inside a group at offset ${i}`);
    else if (inClass) inClass = ch !== "]";
    else if (ch === "[") inClass = true;
    else if (ch === "(") depth += 1;
    else if (ch === ")") depth -= 1;
  }
  assert.equal(depth, 0);
  const alternatives = names.split("|");
  assert.ok(alternatives.length >= 40, `expected >= 40 alternatives, got ${alternatives.length}`);
  for (const alternative of alternatives) {
    assert.notEqual(alternative, "", "NOT_A_CLINIC_HARD has an empty alternative");
    assert.doesNotThrow(
      () => new RegExp(alternative),
      `alternative "${alternative}" is not a regex on its own`
    );
  }
  assert.equal(new Set(alternatives).size, alternatives.length, "duplicate alternative");

  // The website reads the facility kinds as double-quoted string literals.
  const literals = [...kinds.matchAll(/"([^"]+)"/g)].map((match) => match[1]!);
  assert.equal(ALLOWED_FACILITY_TYPES.size, 8);
  assert.deepEqual([...literals].sort(), [...ALLOWED_FACILITY_TYPES].sort());
  assert.equal(
    kinds.replace(/"[^"]+"/g, "").replace(/[\s,]/g, ""),
    "",
    "ALLOWED_FACILITY_TYPES holds something other than string literals"
  );
});

test("CONTRIBUTING.md lists exactly the contract these tests check", () => {
  const doc = readFileSync(path.join(ROOT, "CONTRIBUTING.md"), "utf8");
  const block = /<!-- CONTRACT:START -->\n([\s\S]*?)\n<!-- CONTRACT:END -->/.exec(doc)?.[1];
  assert.ok(block !== undefined, "CONTRIBUTING.md has no CONTRACT:START / CONTRACT:END block");
  const expected = renderContractListCs();
  assert.equal(
    block.trim(),
    expected,
    `CONTRIBUTING.md and tests/contracts/contract-spec.ts disagree. Replace the block between the markers with:\n\n${expected}\n`
  );
  assert.match(doc, /tests\/contracts\/contracts-website\.test\.ts/);
  assert.match(doc, /#218/);
  assert.doesNotMatch(doc, /#109/, "the contract issue is #218");
});
