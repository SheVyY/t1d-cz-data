import assert from "node:assert/strict";
import { test } from "node:test";
import { safeNonSmallCount, pctSchema } from "../../src/contracts-shared.ts";
import { auditSexSplit, buildInequalities, buildTargets } from "../../src/uzis-ndr-sex-audit.ts";
import { cellKey, NdrCellBook, SPLIT_MIN_TOTAL } from "../../src/uzis-ndr-sex-cells.ts";

const k = (sex: "all" | "male" | "female", col = "patients") =>
  cellKey("T", "2020|all_dm", sex, col);

// Book with one trend row; `published` is set by hand: a missing key is a printed 0.
function bookWith(raw: Record<string, number>, published: Record<string, number | null>) {
  const book = new NdrCellBook();
  book.addRaw("T", "2020|all_dm", "all", { patients: 0 });
  for (const [key, v] of Object.entries(raw)) book.raw.set(key, v);
  for (const [key, v] of Object.entries(published)) book.published.set(key, v);
  return book;
}

test("SPLIT_MIN_TOTAL is 10", () => {
  assert.equal(SPLIT_MIN_TOTAL, 10);
});

test("pairSplitHiding hides nothing when all >= 10 and both sexes are printed", () => {
  const book = bookWith({}, { [k("all")]: 10, [k("male")]: 6, [k("female")]: 4 });
  assert.equal(book.pairSplitHiding(), 0);
  assert.equal(book.published.get(k("male")), 6);
});

test("pairSplitHiding hides the other sex when one is withheld and all >= 10", () => {
  const book = bookWith({}, { [k("all")]: 50, [k("male")]: null, [k("female")]: 20 });
  assert.equal(book.pairSplitHiding(), 1);
  assert.equal(book.published.get(k("female")), null);
});

test("pairSplitHiding hides both sexes when all is 1..9, even if one sex is 0", () => {
  const book = bookWith({}, { [k("all")]: 9, [k("male")]: 9 });
  // The female key is absent: a printed 0.
  assert.equal(book.pairSplitHiding(), 2);
  assert.equal(book.published.get(k("male")), null);
  assert.equal(book.published.get(k("female")), null);
});

test("pairSplitHiding hides both sexes when all is withheld", () => {
  const book = bookWith({}, { [k("all")]: null, [k("male")]: 30, [k("female")]: 20 });
  assert.equal(book.pairSplitHiding(), 2);
});

test("pairSplitHiding hides nothing when all is 0 (key absent)", () => {
  const book = bookWith({}, {});
  assert.equal(book.pairSplitHiding(), 0);
});

test("pairSplitHiding does not count an already withheld cell twice", () => {
  const book = bookWith({}, { [k("all")]: 5, [k("male")]: null, [k("female")]: 5 });
  assert.equal(book.pairSplitHiding(), 1);
  assert.equal(book.pairSplitHiding(), 0);
});

test("auditSexSplit counts pairs withheld under the minimum", () => {
  const book = bookWith(
    { [k("all")]: 8, [k("male")]: 5, [k("female")]: 3 },
    { [k("all")]: 8, [k("male")]: 5, [k("female")]: 3 }
  );
  book.pairSplitHiding();
  const report = auditSexSplit(book, { latestYear: 2020, onsetWindow: null });
  assert.equal(report.pairsUnderMin, 1);
  assert.equal(book.published.get(k("male")), null);
});

test("auditSexSplit counts no pair for a large all-sex count", () => {
  const book = bookWith(
    { [k("all")]: 100, [k("male")]: 60, [k("female")]: 40 },
    { [k("all")]: 100, [k("male")]: 60, [k("female")]: 40 }
  );
  const report = auditSexSplit(book, { latestYear: 2020, onsetWindow: null });
  assert.equal(report.pairsUnderMin, 0);
});

test("buildInequalities keeps the sex sum and drops a relation the raw data break", () => {
  const book = bookWith(
    { [k("all")]: 10, [k("male")]: 6, [k("female")]: 4, [k("male", "with_cgm")]: 9 },
    {}
  );
  const relations = buildInequalities(book);
  assert.ok(
    relations.some(
      (r) =>
        JSON.stringify(r) ===
        JSON.stringify([
          [k("all"), 1],
          [k("male"), -1],
          [k("female"), -1],
        ])
    )
  );
  // More CGM users than patients cannot hold, so it is no relation an attacker can lean on.
  assert.ok(
    !relations.some(
      (r) =>
        JSON.stringify(r) ===
        JSON.stringify([
          [k("male"), 1],
          [k("male", "with_cgm"), -1],
        ])
    )
  );
});

// One paediatric band of an older table; female and male pump users with CGM are withheld.
function pediatricBook(allPump: number) {
  const p = (sex: "all" | "male" | "female", col: string) => cellKey("P", "2020|0-4", sex, col);
  const raw: Record<string, number> = {};
  const rows = { all: [allPump, 7], male: [4, 4], female: [allPump - 4, 3] } as const;
  for (const [sex, [pump, pac]] of Object.entries(rows) as [
    keyof typeof rows,
    readonly number[],
  ][]) {
    raw[p(sex, "patients")] = pump! + 20;
    raw[p(sex, "with_any_sensor")] = pac! + 10;
    raw[p(sex, "with_cgm")] = pac! + 5;
    raw[p(sex, "with_fgm")] = 10;
    raw[p(sex, "with_pump")] = pump!;
    raw[p(sex, "with_pump_and_cgm")] = pac!;
  }
  const book = new NdrCellBook();
  book.addRaw("P", "2020|0-4", "all", {});
  for (const [key, v] of Object.entries(raw)) {
    book.raw.set(key, v);
    book.published.set(key, key.endsWith("male|with_pump_and_cgm") ? null : v);
  }
  return { book, label: "P|2020|0-4|female|with_pump_and_cgm" };
}

test("auditSexSplit reports a small count that nesting pins in an older table", () => {
  const { book, label } = pediatricBook(7);
  const report = auditSexSplit(book, { latestYear: 2020, onsetWindow: null });
  assert.ok(report.preExisting.includes(label));
});

test("auditSexSplit leaves an older table alone when a gap keeps the count open", () => {
  const { book, label } = pediatricBook(8);
  const report = auditSexSplit(book, { latestYear: 2020, onsetWindow: null });
  assert.ok(!report.preExisting.includes(label));
});

test("buildTargets labels name cells and carry no values", () => {
  const book = bookWith(
    { [k("all")]: 3, [k("male")]: 3, [k("female")]: 0 },
    { [k("all")]: 3, [k("male")]: 3 }
  );
  const targets = buildTargets(book);
  assert.ok(targets.length > 0);
  for (const { label } of targets)
    assert.match(label, /^T\|2020\|all_dm\|(all|male|female)\|[a-z_-]+$/);
  assert.ok(targets.some((t) => t.label === `T|2020|all_dm|all|patients`));
});

test("safeNonSmallCount rejects 1..4 and accepts 0, 5 and null", () => {
  for (const n of [1, 2, 3, 4]) assert.equal(safeNonSmallCount.safeParse(n).success, false);
  for (const n of [0, 5, 1000, null]) assert.equal(safeNonSmallCount.safeParse(n).success, true);
  assert.equal(safeNonSmallCount.safeParse(-1).success, false);
  assert.equal(safeNonSmallCount.safeParse(5.5).success, false);
});

test("pctSchema is bounded to 0..100", () => {
  for (const n of [0, 50.5, 100]) assert.equal(pctSchema.safeParse(n).success, true);
  for (const n of [-0.1, 100.1]) assert.equal(pctSchema.safeParse(n).success, false);
});
