// Chart 29 quotes mortality numbers in its spec and on both pages. They are recomputed here from the
// published table, so a data refresh that moves them fails until the sentences follow.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";

const ROOT = process.cwd();
const FILE = "29-mortality-smr-by-age-2025";
const BANDS = ["0-39", "40-59", "60+"] as const;
type Row = {
  year: number;
  age_band: "all" | (typeof BANDS)[number];
  sex: "all" | "male" | "female";
  patients: number;
  observed_deaths: number;
  expected_deaths: number;
  smr: number;
  smr_ci_low: number;
  smr_ci_high: number;
};
type Lang = "cs" | "en";

const squash = (s: string) => s.replace(/\s+/g, " ");
const read = async (rel: string) => squash(await readFile(path.join(ROOT, rel), "utf8"));
const plain = (html: string) => squash(html.replace(/<[^>]+>/g, " "));
const dec = (n: number, digits: number, lang: Lang) =>
  lang === "cs" ? n.toFixed(digits).replace(".", ",") : n.toFixed(digits);
const int = (n: number, lang: Lang) =>
  String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, lang === "cs" ? " " : ",");
const ci = (r: Row, lang: Lang) => `${dec(r.smr_ci_low, 2, lang)}–${dec(r.smr_ci_high, 2, lang)}`;

async function latest() {
  const { rows } = JSON.parse(
    await readFile(path.join(ROOT, "data", "processed", "t1d-ndr-mortality-smr.json"), "utf8")
  ) as { rows: Row[] };
  const year = Math.max(...rows.map((r) => r.year));
  const at = (band: Row["age_band"], sex: Row["sex"] = "all") =>
    rows.find((r) => r.year === year && r.age_band === band && r.sex === sex)!;
  return { year, at };
}

test("chart 29 draws every band and sex of the newest year inside its axis", async () => {
  const { year, at } = await latest();
  const cells = BANDS.flatMap((b) => [at(b, "female"), at(b, "male")]);
  // A hidden small count would silently drop a point, so the chart needs a new look first.
  for (const c of cells) assert.notEqual(c.smr, null, `${c.age_band} ${c.sex} is suppressed`);
  const spec = JSON.parse(
    await readFile(path.join(ROOT, "visualizations", `${FILE}.vl.json`), "utf8")
  ) as {
    title: { text: string };
    layer: { encoding: { x: { scale?: { domain: number[] } } } }[];
  };
  const domain = spec.layer.find((l) => l.encoding.x.scale)!.encoding.x.scale!.domain;
  assert.ok(Math.max(...cells.map((c) => c.smr_ci_high)) <= domain[1]!, "an interval is cut off");
  assert.ok(spec.title.text.includes(`${year})`), "the chart title must name the newest year");
  // Alt text: the band 60+ is closest to 1 and the bands under 40 are the least certain.
  for (const sex of ["female", "male"] as const) {
    const [young, middle, old] = BANDS.map((b) => at(b, sex)) as [Row, Row, Row];
    assert.ok(Math.abs(old.smr - 1) < Math.min(Math.abs(young.smr - 1), Math.abs(middle.smr - 1)));
    const relative = (r: Row) => r.smr_ci_high / r.smr_ci_low;
    assert.ok(relative(young) > relative(middle) && relative(middle) > relative(old));
  }
});

test("chart 29 numbers in both specs match the table", async () => {
  const { at } = await latest();
  const all = at("all");
  for (const lang of ["cs", "en"] as const) {
    const spec = await read(`visualizations/${lang === "en" ? "en/" : ""}${FILE}.vl.json`);
    const both = (b: Row["age_band"]) =>
      (["female", "male"] as const)
        .map((s) => `${dec(at(b, s).smr, 2, lang)} (${ci(at(b, s), lang)})`)
        .join(lang === "cs" ? " a " : " and ");
    const unit = lang === "cs" ? "let" : "years";
    for (const quote of [
      `n = ${int(all.patients, lang)}`,
      `${dec(all.smr, 2, lang)} (${ci(all, lang)})`,
      `${int(all.observed_deaths, lang)} ${lang === "cs" ? "úmrtí při" : "deaths against"} ${int(all.expected_deaths, lang)} `,
      ...BANDS.map((b) => `${b.replace("-", "–")} ${unit} ${both(b)}`),
    ]) {
      assert.ok(spec.includes(quote), `${lang} chart 29 spec is missing: ${quote}`);
    }
  }
});

test("chart 29 numbers on both pages match the table", async () => {
  const { year, at } = await latest();
  const [all, young, middle] = [at("all"), at("0-39"), at("40-59")];
  const cs = plain(await read("docs/index.html"));
  const en = plain(await read("docs/en/index.html"));
  const died = (r: Row, lang: Lang) =>
    lang === "cs"
      ? `${int(r.observed_deaths, lang)} ${/^14/.test(String(r.patients)) ? "ze" : "z"} ${int(r.patients, lang)} lidí zemřelo, očekávaných ${dec(r.expected_deaths, 1, lang)}`
      : `${int(r.observed_deaths, lang)} of ${int(r.patients, lang)} people died, ${dec(r.expected_deaths, 1, lang)} expected`;
  for (const quote of [
    `V roce ${year} zemřelo z jakékoli příčiny ${int(all.observed_deaths, "cs")} z ${int(all.patients, "cs")} lidí`,
    `v celé ČR by jich bylo ${int(all.expected_deaths, "cs")}.`,
    `(SMR) je ${dec(all.smr, 2, "cs")},`,
    `Celý odhad (${year}) ${dec(all.smr, 2, "cs")} úmrtí proti stejně starým lidem v ČR; skupina je odhad (95% interval ${ci(all, "cs")})`,
    `Věk 0–39 let ${died(young, "cs")}`,
    `Věk 40–59 let ${died(middle, "cs")}`,
  ]) {
    assert.ok(cs.includes(quote), `docs/index.html chart 29 section is missing: ${quote}`);
  }
  for (const quote of [
    `In ${year}, ${int(all.observed_deaths, "en")} of the ${int(all.patients, "en")} people`,
    `in all of Czechia, ${int(all.expected_deaths, "en")} would be expected.`,
    `(SMR) is ${dec(all.smr, 2, "en")},`,
    `Whole estimate (${year}) ${dec(all.smr, 2, "en")} deaths vs. people of the same age in Czechia; the group is an estimate (95% interval ${ci(all, "en")})`,
    `Ages 0–39 ${died(young, "en")}`,
    `Ages 40–59 ${died(middle, "en")}`,
  ]) {
    assert.ok(en.includes(quote), `docs/en/index.html chart 29 section is missing: ${quote}`);
  }
});
