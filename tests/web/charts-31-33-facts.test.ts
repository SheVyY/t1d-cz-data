// Charts 31 to 33 quote totals and shares in their specs and on both pages. They are recomputed
// here from the published tables, so a data refresh fails until the sentences follow.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";

const ROOT = process.cwd();
const squash = (s: string) => s.replace(/\s+/g, " ");
const plain = (html: string) => squash(html.replace(/<[^>]+>/g, " "));
const read = (rel: string) => readFile(path.join(ROOT, rel), "utf8");
const rows = async <T>(name: string) =>
  (JSON.parse(await read(`data/processed/${name}.json`)) as { rows: T[] }).rows;

type Lang = "cs" | "en";
const num = (n: number, digits: number, lang: Lang) =>
  lang === "cs" ? n.toFixed(digits).replace(".", ",") : n.toFixed(digits);
const int = (n: number, lang: Lang) =>
  String(n).replace(/\B(?=(\d{3})+(?!\d))/g, lang === "cs" ? " " : ",");
const pct = (part: number, whole: number, lang: Lang) =>
  `${num((part / whole) * 100, 1, lang)}${lang === "cs" ? " %" : "%"}`;

/** One chart section of a page and the description of its spec, as plain text. */
async function texts(lang: Lang, sectionId: string, spec: string) {
  const html = await read(lang === "cs" ? "docs/index.html" : "docs/en/index.html");
  const start = html.indexOf(`id="${sectionId}"`);
  assert.ok(start > 0, `${lang}: section ${sectionId} is missing`);
  const page = plain(html.slice(start, html.indexOf("</section>", start)));
  const dir = lang === "cs" ? "visualizations" : "visualizations/en";
  const { description } = JSON.parse(await read(`${dir}/${spec}.vl.json`)) as {
    description: string;
  };
  return { page, description };
}

function quotes(text: string, expected: string[], where: string) {
  for (const quote of expected) assert.ok(text.includes(quote), `${where} is missing: ${quote}`);
}

test("chart 31: insulin spending on the pages and in the specs matches the table", async () => {
  type Row = { year: number; insulin_group: string; packages: number; reimbursement_czk: number };
  const all = (await rows<Row>("t1d-insulins-by-insurer")).filter(
    (r) => r.insulin_group !== "glucagon"
  );
  const first = Math.min(...all.map((r) => r.year));
  const last = Math.max(...all.map((r) => r.year));
  const sum = (key: "packages" | "reimbursement_czk", year: number, groups?: string[]) =>
    all
      .filter((r) => r.year === year && (!groups || groups.includes(r.insulin_group)))
      .reduce((acc, r) => acc + r[key], 0);
  // A new group would fall into the last colour of the chart without a name.
  assert.deepEqual([...new Set(all.map((r) => r.insulin_group))].sort(), [
    "basal_glp1_combo",
    "fast_bolus",
    "intermediate",
    "long_basal",
    "premix",
  ]);
  for (const lang of ["cs", "en"] as const) {
    const t = await texts(lang, "sekce-uhrady-inzulinu", "31-insulin-spend-5y");
    const bln = (year: number, groups?: string[]) =>
      num(sum("reimbursement_czk", year, groups) / 1e9, 2, lang);
    const mil = (year: number) => num(sum("packages", year) / 1e6, 2, lang);
    const cs = lang === "cs";
    quotes(
      t.page,
      cs
        ? [
            `V roce ${last} zaplatily zdravotní pojišťovny za inzuliny ${bln(last)} mld. Kč, v roce ${first} to bylo ${bln(first)} mld. Kč.`,
            `dlouhodobé inzuliny (${bln(last, ["long_basal"])} mld. Kč v roce ${last}) a rychlé inzuliny k jídlu (${bln(last, ["fast_bolus"])} mld. Kč)`,
            `Počet balení (${last}) ${mil(last)} mil. ${mil(first)} mil. v roce ${first}`,
            `Kombinace s GLP-1 (${last}) ${bln(last, ["basal_glp1_combo"])} mld. Kč`,
          ]
        : [
            `In ${last} Czech health insurers paid CZK ${bln(last)} billion for insulin, compared with CZK ${bln(first)} billion in ${first}.`,
            `(CZK ${bln(last, ["long_basal"])} billion in ${last}), followed by rapid-acting mealtime insulins (CZK ${bln(last, ["fast_bolus"])} billion)`,
            `Packages (${last}) ${mil(last)}M ${mil(first)}M in ${first}`,
            `GLP-1 combinations (${last}) CZK ${bln(last, ["basal_glp1_combo"])}B`,
          ],
      `${lang} page, chart 31`
    );
    const pair = (groups: string[]) =>
      `${bln(first, groups)} ${cs ? "na" : "to"} ${bln(last, groups)}`;
    quotes(
      t.description,
      [
        cs
          ? `Celkem ${bln(first)} mld. Kč v roce ${first} a ${bln(last)} mld. Kč v roce ${last}.`
          : `In total CZK ${bln(first)} billion in ${first} and CZK ${bln(last)} billion in ${last}.`,
        pair(["long_basal"]),
        pair(["fast_bolus"]),
        pair(["basal_glp1_combo"]),
        pair(["premix", "intermediate"]),
      ],
      `${lang} spec 31`
    );
  }
});

test("chart 32: episodes outside the home region match the table", async () => {
  type Row = {
    discharge_years: string;
    region_code: string;
    age_band: string;
    total_cases: number;
    other_region_cases: number;
    top_other_region_code: string | null;
    top_other_region_cases: number | null;
  };
  const all = await rows<Row>("t1d-hospitalizations-commuting-by-region");
  const period = all
    .map((r) => r.discharge_years)
    .sort()
    .at(-1)!;
  const row = (region: string, age: string) => {
    const hit = all.find(
      (r) => r.discharge_years === period && r.region_code === region && r.age_band === age
    );
    assert.ok(hit, `${region} ${age} is missing`);
    return hit;
  };
  const [young, adult] = [row("CZ", "0-19"), row("CZ", "20+")];
  const [cbYoung, cbAdult] = [row("CZ020", "0-19"), row("CZ020", "20+")];
  // Both pages say most Central Bohemian episodes outside the region were in Prague.
  for (const r of [cbYoung, cbAdult]) {
    assert.equal(r.top_other_region_code, "CZ010");
    assert.ok(r.top_other_region_cases! > r.other_region_cases / 2);
  }
  for (const lang of ["cs", "en"] as const) {
    const t = await texts(lang, "sekce-mimo-kraj", "32-hospitalizations-outside-region");
    const share = (r: Row) => pct(r.other_region_cases, r.total_cases, lang);
    const of = (part: number, whole: number) =>
      `${int(part, lang)} ${lang === "cs" ? "z" : "of"} ${int(whole, lang)}`;
    const counts = (r: Row) => of(r.other_region_cases, r.total_cases);
    const both = `${share(cbYoung)} ${lang === "cs" ? "a" : "and"} ${share(cbAdult)}`;
    const span = period.replace("-", "–");
    quotes(
      t.page,
      [
        span,
        `${share(young)} ${counts(young)}`,
        `${share(adult)} ${counts(adult)}`,
        both,
        `${pct(cbYoung.top_other_region_cases!, cbYoung.total_cases, lang)} ${of(cbYoung.top_other_region_cases!, cbYoung.total_cases)}`,
      ],
      `${lang} page, chart 32`
    );
    quotes(
      t.description,
      [span, share(young), counts(young), share(adult), counts(adult), both],
      `${lang} spec 32`
    );
  }
});

test("chart 33: shares without a reimbursed device match the table", async () => {
  type Row = {
    device: "pump" | "sensor";
    start_years: string;
    years_since_start: number;
    age_band: string;
    sex: string;
    followed_patients: number;
    without_device: number | null;
  };
  const all = (await rows<Row>("t1d-ndr-device-persistence")).filter((r) => r.sex === "all");
  // The chart filters this period by name; a moved period would leave it empty.
  const period = all
    .map((r) => r.start_years)
    .sort()
    .at(-1)!;
  assert.equal(period, "2019-2022");
  const row = (device: string, age: string) => {
    const hit = all.find(
      (r) =>
        r.device === device &&
        r.start_years === period &&
        r.years_since_start === 3 &&
        r.age_band === age
    );
    assert.ok(hit && hit.without_device !== null, `${device} ${age} is missing or hidden`);
    return { part: hit.without_device, whole: hit.followed_patients };
  };
  for (const lang of ["cs", "en"] as const) {
    const cs = lang === "cs";
    const t = await texts(lang, "sekce-bez-uhrady", "33-device-persistence-by-age");
    const share = (device: string, age: string) => {
      const { part, whole } = row(device, age);
      return pct(part, whole, lang);
    };
    const counts = (device: string) => {
      const { part, whole } = row(device, "all");
      return `${int(part, lang)} ${cs ? "z" : "of"} ${int(whole, lang)}`;
    };
    // The deck uses one number for both devices at ages 0-19.
    assert.equal(share("pump", "0-19"), share("sensor", "0-19"));
    quotes(
      t.page,
      [
        `${share("pump", "all")} ${counts("pump")}`,
        `${share("sensor", "all")} ${counts("sensor")}`,
        cs
          ? `${share("pump", "0-19")} u pumpy i u senzoru`
          : `${share("pump", "0-19")} for both pumps and sensors`,
        cs ? `jen ${row("pump", "40+").whole} lidí` : `only ${row("pump", "40+").whole} people`,
      ],
      `${lang} page, chart 33`
    );
    const p = (age: string) => share("pump", age);
    const s = (age: string) => share("sensor", age);
    quotes(
      t.description,
      cs
        ? [
            `u pumpy ${p("0-19")} ve věku 0–19 let, ${p("20-39")} ve věku 20–39 let a ${p("40+")} ve věku 40+ let, u senzoru ${s("0-19")}, ${s("20-39")} a ${s("40+")}.`,
          ]
        : [
            `for pumps ${p("0-19")} at ages 0–19, ${p("20-39")} at ages 20–39 and ${p("40+")} at ages 40+, for sensors ${s("0-19")}, ${s("20-39")} and ${s("40+")}.`,
          ],
      `${lang} spec 33`
    );
  }
});
