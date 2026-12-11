// Chart 26 quotes the latest regional hospitalization ratios in its spec and on both pages.
// The numbers are recomputed here from the published table, so a data refresh that moves them
// fails until the sentences are updated.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";

const ROOT = process.cwd();
const SPEC = "26-hospitalizations-by-region.vl.json";
const UNKNOWN_REGION = "CZ099";

type Row = {
  year: number;
  region_code: string;
  total_cases: number | null;
  hosp_per_1000_ndr: number | null;
};

// The prose declines region names by hand. When the lowest or highest region changes, the text
// must be rewritten, and this map with it.
const QUOTED_EXTREMES = {
  lowest: { code: "CZ072", csIn: "ve Zlínském kraji", csFrom: "od Zlínského kraje", en: "Zlín" },
  highest: { code: "CZ010", csIn: "v Praze", csTo: "po Prahu", en: "Prague" },
};

const squash = (s: string) => s.replace(/\s+/g, " ");
const read = async (rel: string) => squash(await readFile(path.join(ROOT, rel), "utf8"));
const plain = (html: string) => squash(html.replace(/<[^>]+>/g, " "));
const cs1 = (n: number) => n.toFixed(1).replace(".", ",");
const en1 = (n: number) => n.toFixed(1);
const thousands = (n: number, sep: string) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, sep);

async function latestFacts() {
  const rows = (
    JSON.parse(
      await readFile(
        path.join(ROOT, "data", "processed", "t1d-hospitalizations-by-region.json"),
        "utf8"
      )
    ) as { rows: Row[] }
  ).rows;
  // Same validity rule as the spec: a row counts only with cases and a positive rate.
  const valid = rows.filter(
    (r): r is Row & { total_cases: number; hosp_per_1000_ndr: number } =>
      r.total_cases !== null && r.hosp_per_1000_ndr !== null && r.hosp_per_1000_ndr > 0
  );
  const year = Math.max(...valid.map((r) => r.year));
  const latest = valid.filter((r) => r.year === year);
  // Pooled over every row, the unknown region included: Σ cases / Σ register patients.
  const cases = latest.reduce((acc, r) => acc + r.total_cases, 0);
  const patients = latest.reduce((acc, r) => acc + (r.total_cases * 1000) / r.hosp_per_1000_ndr, 0);
  const regions = latest
    .filter((r) => r.region_code !== UNKNOWN_REGION)
    .sort((a, b) => a.hosp_per_1000_ndr - b.hosp_per_1000_ndr);
  const lowest = regions[0]!;
  const highest = regions.at(-1)!;
  return { year, cases, czRate: (cases * 1000) / patients, regions, lowest, highest };
}

test("chart 26 draws all 14 regions of the latest year and keeps the unknown region out of the bars", async () => {
  const f = await latestFacts();
  assert.equal(f.regions.length, 14, "every region of residence needs its bar");
  const spec = JSON.parse(await readFile(path.join(ROOT, "visualizations", SPEC), "utf8")) as {
    transform: Record<string, unknown>[];
    layer: { transform?: { filter?: string }[] }[];
  };
  assert.ok(
    spec.layer[0]?.transform?.some((t) => t.filter === `datum.region_code !== '${UNKNOWN_REGION}'`),
    "the bar layer must drop the unknown-region row, which only feeds the Czechia line"
  );
  const windowAt = spec.transform.findIndex((t) => "window" in t);
  const validAt = spec.transform.findIndex(
    (t) => typeof t.filter === "string" && t.filter.startsWith("isValid(datum.total_cases)")
  );
  assert.ok(
    windowAt >= 0 && windowAt < validAt,
    "the prior-year lag must run before the validity filter, so a suppressed year shows as empty"
  );
});

test("chart 26 extremes are the regions the prose names", async () => {
  const f = await latestFacts();
  assert.equal(
    f.lowest.region_code,
    QUOTED_EXTREMES.lowest.code,
    "lowest region changed: rewrite the chart 26 deck, stats and description, then this map"
  );
  assert.equal(
    f.highest.region_code,
    QUOTED_EXTREMES.highest.code,
    "highest region changed: rewrite the chart 26 deck, stats and description, then this map"
  );
});

test("chart 26 numbers in both specs match the table", async () => {
  const f = await latestFacts();
  const { lowest: lo, highest: hi } = QUOTED_EXTREMES;
  const cs = await read(`visualizations/${SPEC}`);
  for (const quote of [
    `podle krajů (${f.year})`,
    `v roce ${f.year}: od ${cs1(f.lowest.hosp_per_1000_ndr)} ${lo.csIn} po ${cs1(f.highest.hosp_per_1000_ndr)} ${hi.csIn}, celá ČR ${cs1(f.czRate)} (${thousands(f.cases, " ")} případů`,
  ]) {
    assert.ok(cs.includes(quote), `Czech chart 26 spec is missing: ${quote}`);
  }
  const en = await read(`visualizations/en/${SPEC}`);
  for (const quote of [
    `by region (${f.year})`,
    `in ${f.year}: from ${en1(f.lowest.hosp_per_1000_ndr)} in ${lo.en} to ${en1(f.highest.hosp_per_1000_ndr)} in ${hi.en}, Czechia overall ${en1(f.czRate)} (${thousands(f.cases, ",")} episodes`,
  ]) {
    assert.ok(en.includes(quote), `English chart 26 spec is missing: ${quote}`);
  }
});

test("chart 26 numbers on both pages match the table", async () => {
  const f = await latestFacts();
  const { lowest: lo, highest: hi } = QUOTED_EXTREMES;
  const [loRate, hiRate] = [f.lowest.hosp_per_1000_ndr, f.highest.hosp_per_1000_ndr];
  const csHtml = await read("docs/index.html");
  const cs = plain(csHtml);
  for (const quote of [
    `Hospitalizace E10 podle krajů na 1 000 pacientů (${f.year})`,
    `V roce ${f.year} připadalo na 1 000 pacientů čistě na inzulinu od ${cs1(loRate)} hospitalizací ${lo.csIn} po ${cs1(hiRate)} ${hi.csIn}, za celou ČR ${cs1(f.czRate)}.`,
    `Celá ČR (${f.year}) ${cs1(f.czRate)} hospitalizací na 1 000 pacientů (${thousands(f.cases, " ")} případů)`,
    `Rozpětí krajů (${f.year}) ${cs1(loRate)}–${cs1(hiRate)} ${lo.csFrom} ${hi.csTo}`,
  ]) {
    assert.ok(cs.includes(quote), `docs/index.html chart 26 section is missing: ${quote}`);
  }
  assert.ok(
    csHtml.includes(
      `v roce ${f.year}, od ${cs1(loRate)} ${lo.csIn} po ${cs1(hiRate)} ${hi.csIn}, celá ČR ${cs1(f.czRate)}"`
    ),
    "docs/index.html chart 26 alt text drifted"
  );

  const enHtml = await read("docs/en/index.html");
  const en = plain(enHtml);
  for (const quote of [
    `E10 hospitalizations by region per 1,000 patients (${f.year})`,
    `In ${f.year}, hospitalizations per 1,000 insulin-only patients ranged from ${en1(loRate)} in ${lo.en} to ${en1(hiRate)} in ${hi.en}, with ${en1(f.czRate)} for Czechia overall.`,
    `Czechia overall (${f.year}) ${en1(f.czRate)} admissions per 1,000 patients (${thousands(f.cases, ",")} episodes)`,
    `Regional range (${f.year}) ${en1(loRate)}–${en1(hiRate)} from ${lo.en} to ${hi.en}`,
  ]) {
    assert.ok(en.includes(quote), `docs/en/index.html chart 26 section is missing: ${quote}`);
  }
  assert.ok(
    enHtml.includes(
      `in ${f.year}, from ${en1(loRate)} in ${lo.en} to ${en1(hiRate)} in ${hi.en}, Czechia overall ${en1(f.czRate)}"`
    ),
    "docs/en/index.html chart 26 alt text drifted"
  );
});
