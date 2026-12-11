// Chart 27 quotes intensive care numbers in its spec and on both pages. They are recomputed here
// from the published table, so a data refresh that moves them fails until the sentences follow.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";

const ROOT = process.cwd();
const SPEC = "27-hospitalizations-intensive-care.vl.json";

type Row = {
  year: number;
  intensive_cases: number;
  intensive_days: number;
  mean_intensive_days: number;
  youth_0_19_cases: number | null;
  youth_0_19_mean_intensive_days: number | null;
  young_adult_20_39_cases: number | null;
  young_adult_20_39_mean_intensive_days: number | null;
  adult_40_59_cases: number | null;
  adult_40_59_mean_intensive_days: number | null;
  senior_60_plus_cases: number | null;
  senior_60_plus_mean_intensive_days: number | null;
};
type Spec = {
  title: { text: string };
  vconcat: { layer: { encoding?: { y?: { scale?: { domain?: number[] } } } }[] }[];
};

const squash = (s: string) => s.replace(/\s+/g, " ");
const read = async (rel: string) => squash(await readFile(path.join(ROOT, rel), "utf8"));
const plain = (html: string) => squash(html.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&"));
const cs1 = (n: number) => n.toFixed(1).replace(".", ",");
const en1 = (n: number) => n.toFixed(1);
const thousands = (n: number, sep: string) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, sep);
const pct = (part: number, whole: number) => Math.round((part / whole) * 100);

async function facts() {
  const rows = (
    JSON.parse(
      await readFile(
        path.join(ROOT, "data", "processed", "t1d-hospitalizations-intensive-care.json"),
        "utf8"
      )
    ) as { rows: Row[] }
  ).rows.sort((a, b) => a.year - b.year);
  const last = rows.at(-1)!;
  // The chart starts at the first year whose age bands are published.
  const banded = rows.filter((r) => r.youth_0_19_cases !== null && r.senior_60_plus_cases !== null);
  const firstBanded = banded[0]!;
  const youth = banded.map((r) => r.youth_0_19_cases!);
  const meanRange = (pick: (r: Row) => number | null) => {
    const values = banded.map((r) => pick(r)!);
    return [Math.min(...values), Math.max(...values)] as const;
  };
  return {
    last,
    firstBanded,
    banded,
    youthMin: Math.min(...youth),
    youthMax: Math.max(...youth),
    youthShare: pct(last.youth_0_19_cases!, last.intensive_cases),
    seniorMean: meanRange((r) => r.senior_60_plus_mean_intensive_days),
    youthMean: meanRange((r) => r.youth_0_19_mean_intensive_days),
  };
}

test("chart 27 axes hold every published value", async () => {
  const f = await facts();
  const spec = JSON.parse(await readFile(path.join(ROOT, "visualizations", SPEC), "utf8")) as Spec;
  const domains = spec.vconcat.map(
    (panel) => panel.layer.find((l) => l.encoding?.y?.scale?.domain)?.encoding?.y?.scale?.domain
  );
  assert.equal(domains.length, 2, "chart 27 has a cases panel and a days panel");
  const casesTop = domains[0]?.[1] ?? 0;
  const daysTop = domains[1]?.[1] ?? 0;
  const cases = f.banded.flatMap((r) => [
    r.youth_0_19_cases!,
    r.young_adult_20_39_cases!,
    r.adult_40_59_cases!,
    r.senior_60_plus_cases!,
  ]);
  const days = f.banded.flatMap((r) => [
    r.youth_0_19_mean_intensive_days!,
    r.young_adult_20_39_mean_intensive_days!,
    r.adult_40_59_mean_intensive_days!,
    r.senior_60_plus_mean_intensive_days!,
  ]);
  assert.ok(Math.max(...cases) <= casesTop, "a band's case count is above the top axis");
  assert.ok(Math.max(...days) <= daysTop, "a band's mean days are above the bottom axis");
  assert.ok(
    spec.title.text.includes(`(${f.firstBanded.year}–${f.last.year})`),
    "the chart title must span the years with age bands"
  );
});

test("chart 27 numbers in both specs match the table", async () => {
  // Comparisons start at the first year with age bands, the first year the chart draws.
  const { last, firstBanded: first, ...f } = await facts();
  const cs = await read(`visualizations/${SPEC}`);
  for (const quote of [
    `z ${thousands(first.intensive_cases, " ")} případů v roce ${first.year} na ${thousands(last.intensive_cases, " ")} v roce ${last.year}`,
    `z ${cs1(first.mean_intensive_days)} na ${cs1(last.mean_intensive_days)} dne`,
    `mezi ${f.youthMin} a ${f.youthMax} ročně (${last.year}: ${last.youth_0_19_cases}, ${f.youthShare} % všech)`,
    `z ${first.senior_60_plus_cases} v roce ${first.year} na ${last.senior_60_plus_cases} v roce ${last.year}`,
  ]) {
    assert.ok(cs.includes(quote), `Czech chart 27 spec is missing: ${quote}`);
  }
  const en = await read(`visualizations/en/${SPEC}`);
  for (const quote of [
    `from ${thousands(first.intensive_cases, ",")} episodes in ${first.year} to ${thousands(last.intensive_cases, ",")} in ${last.year}`,
    `from ${en1(first.mean_intensive_days)} to ${en1(last.mean_intensive_days)} days`,
    `between ${f.youthMin} and ${f.youthMax} a year (${last.year}: ${last.youth_0_19_cases}, ${f.youthShare}% of all)`,
    `from ${first.senior_60_plus_cases} in ${first.year} to ${last.senior_60_plus_cases} in ${last.year}`,
  ]) {
    assert.ok(en.includes(quote), `English chart 27 spec is missing: ${quote}`);
  }
});

test("chart 27 numbers on both pages match the table", async () => {
  const { last, firstBanded: first, ...f } = await facts();
  const range = (r: readonly [number, number], fmt: (n: number) => string, to: string) =>
    `${fmt(r[0])} ${to} ${fmt(r[1])}`;
  const cs = plain(await read("docs/index.html"));
  for (const quote of [
    `ubylo z ${thousands(first.intensive_cases, " ")} v roce ${first.year} na ${thousands(last.intensive_cases, " ")} v roce ${last.year}.`,
    `Nejvíc ubylo seniorů 60+, z ${first.senior_60_plus_cases} na ${last.senior_60_plus_cases} případů.`,
    `mají každý rok ${f.youthMin} až ${f.youthMax} případů a v roce ${last.year} tvoří přes polovinu.`,
    `Případy s JIP nebo ARO (${last.year}) ${thousands(last.intensive_cases, " ")} hospitalizací E10 (${first.year}: ${thousands(first.intensive_cases, " ")})`,
    `Děti a mladí 0–19 let (${last.year}) ${f.youthShare} % ${last.youth_0_19_cases} z ${thousands(last.intensive_cases, " ")} případů`,
    `Průměr na JIP a ARO (${last.year}) ${cs1(last.mean_intensive_days)} dne na případ (${first.year}: ${cs1(first.mean_intensive_days)} dne)`,
    `(${range(f.seniorMean, cs1, "až")} dne) než děti a mladí 0–19 let (${range(f.youthMean, cs1, "až")} dne)`,
  ]) {
    assert.ok(cs.includes(quote), `docs/index.html chart 27 section is missing: ${quote}`);
  }
  assert.ok(f.youthShare > 50, "the Czech deck says youth make up more than half");
  const years = `(${first.year}–${last.year})`;
  assert.ok(
    cs.includes(`Hospitalizace E10 s pobytem na JIP nebo ARO podle věku ${years}`),
    "the Czech heading must span the years the chart draws"
  );

  const en = plain(await read("docs/en/index.html"));
  for (const quote of [
    `fell from ${thousands(first.intensive_cases, ",")} in ${first.year} to ${thousands(last.intensive_cases, ",")} in ${last.year}.`,
    `The largest drop is among seniors 60+, from ${first.senior_60_plus_cases} to ${last.senior_60_plus_cases} episodes.`,
    `have ${f.youthMin} to ${f.youthMax} episodes every year and in ${last.year} make up more than half.`,
    `Episodes with ICU or ARO (${last.year}) ${thousands(last.intensive_cases, ",")} E10 hospitalizations (${first.year}: ${thousands(first.intensive_cases, ",")})`,
    `Youth aged 0–19 (${last.year}) ${f.youthShare}% ${last.youth_0_19_cases} of ${thousands(last.intensive_cases, ",")} episodes`,
    `Mean days in ICU and ARO (${last.year}) ${en1(last.mean_intensive_days)} days per episode (${first.year}: ${en1(first.mean_intensive_days)} days)`,
    `(${range(f.seniorMean, en1, "to")} days) than youth aged 0–19 (${range(f.youthMean, en1, "to")} days)`,
  ]) {
    assert.ok(en.includes(quote), `docs/en/index.html chart 27 section is missing: ${quote}`);
  }
  assert.ok(
    en.includes(`E10 hospitalizations with ICU or ARO care by age ${years}`),
    "the English heading must span the years the chart draws"
  );
});
