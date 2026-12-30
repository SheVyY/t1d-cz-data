// Charts 34 and 35 quote rates and totals in their specs and on both pages. They are recomputed
// here from the published tables, so a data refresh fails until the sentences follow.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { CZ_REGION_NAMES_EN } from "../../src/chart-i18n.ts";

type Lang = "cs" | "en";
interface Row {
  year: number;
  month?: number;
  months_covered?: number;
  form?: "injection" | "nasal";
  region_code: string;
  region_name: string;
  packages: number | null;
  pop_total: number | null;
}

const LANGS = ["cs", "en"] as const;
const read = (rel: string) => readFile(path.join(process.cwd(), rel), "utf8");
const rows = async (name: string) =>
  (JSON.parse(await read(`data/processed/${name}.json`)) as { rows: Row[] }).rows;
const num = (n: number, digits: number, lang: Lang) =>
  lang === "cs" ? n.toFixed(digits).replace(".", ",") : n.toFixed(digits);
const int = (n: number, lang: Lang) =>
  String(n).replace(/\B(?=(\d{3})+(?!\d))/g, lang === "cs" ? " " : ",");

/** One chart section of a page and the description of its spec, as plain text. */
async function texts(lang: Lang, sectionId: string, spec: string) {
  const html = await read(lang === "cs" ? "docs/index.html" : "docs/en/index.html");
  const start = html.indexOf(`id="${sectionId}"`);
  assert.ok(start > 0, `${lang}: section ${sectionId} is missing`);
  const page = html
    .slice(start, html.indexOf("</section>", start))
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .replace(/ ([,.)])/g, "$1");
  const dir = lang === "cs" ? "visualizations" : "visualizations/en";
  const { description } = JSON.parse(await read(`${dir}/${spec}.vl.json`)) as {
    description: string;
  };
  return { page, description };
}

function quotes(text: string, expected: string[], where: string) {
  for (const quote of expected) assert.ok(text.includes(quote), `${where} is missing: ${quote}`);
}

/** The newest year with 12 months and a published population, which is what the charts show. */
function latestFullYear(all: Row[]): number {
  const months = (year: number) => {
    const ofYear = all.filter((r) => r.year === year);
    return ofYear[0]?.months_covered ?? new Set(ofYear.map((r) => r.month)).size;
  };
  const years = new Set(all.filter((r) => r.pop_total !== null).map((r) => r.year));
  return Math.max(...[...years].filter((year) => months(year) === 12));
}

function byRegion(all: Row[], year: number, per: number) {
  const regions = new Map<string, { name: string; packages: number; pop: number; rate: number }>();
  for (const r of all.filter((row) => row.year === year)) {
    assert.ok(r.pop_total, `${r.region_code} ${year} has no population`);
    const hit = regions.get(r.region_code) ?? {
      name: r.region_name,
      packages: 0,
      pop: r.pop_total,
      rate: 0,
    };
    hit.packages += r.packages ?? 0;
    hit.rate = (hit.packages / hit.pop) * per;
    regions.set(r.region_code, hit);
  }
  const cz = regions.get("CZ")!;
  const sorted = [...regions].filter(([code]) => code !== "CZ").map(([, value]) => value);
  sorted.sort((a, b) => b.rate - a.rate);
  assert.equal(sorted.length, 14);
  return { cz, regions, sorted, top: sorted[0]!, bottom: sorted.at(-1)! };
}

test("chart 34: insulin dispensing on the pages and in the specs matches the table", async () => {
  const all = await rows("sukl-insulin-dispensing-by-region");
  const year = latestFullYear(all);
  const { cz, regions, sorted, top, bottom } = byRegion(all, year, 1000);
  assert.equal(top.name, "Moravskoslezský kraj");
  assert.equal(bottom.name, "Středočeský kraj");
  const gap = cz.packages - sorted.reduce((acc, r) => acc + r.packages, 0);
  const [prague, central] = [regions.get("CZ010")!, regions.get("CZ020")!];
  const both = ((prague.packages + central.packages) / (prague.pop + central.pop)) * 1000;
  for (const lang of LANGS) {
    const t = await texts(lang, "sekce-vydej-inzulinu", "34-insulin-dispensing-by-region");
    const r = (n: number) => num(n, 1, lang);
    const mil = num(cz.packages / 1e6, 2, lang);
    quotes(
      t.page,
      lang === "cs"
        ? [
            `V roce ${year} se v Česku na elektronický recept vydalo ${mil} mil. balení inzulinu, tedy ${r(cz.rate)} balení na 1 000 obyvatel.`,
            `Moravskoslezský kraj (${r(top.rate)}), nejméně na Středočeský (${r(bottom.rate)})`,
            `Praha a Středočeský kraj dohromady ${r(both)} balení na 1 000 obyvatel`,
            `Kraje dávají dohromady o ${gap} balení méně než celá ČR.`,
          ]
        : [
            `In ${year}, ${mil} million insulin packages were dispensed on electronic prescriptions in Czechia, or ${r(cz.rate)} packages per 1,000 inhabitants.`,
            `The Moravian-Silesian region had the most per inhabitant (${r(top.rate)}), Central Bohemia the fewest (${r(bottom.rate)}).`,
            `Prague and Central Bohemia together ${r(both)} packages per 1,000 inhabitants`,
            `The regions add up to ${gap} packages fewer than Czechia overall.`,
          ],
      `${lang} page, chart 34`
    );
    quotes(
      t.description,
      lang === "cs"
        ? [
            `v roce ${year} na 1 000 obyvatel`,
            `od ${r(bottom.rate)} ve Středočeském kraji po ${r(top.rate)} v Moravskoslezském, celá ČR ${r(cz.rate)} (${int(cz.packages, lang)} balení)`,
          ]
        : [
            `in ${year} per 1,000 inhabitants`,
            `from ${r(bottom.rate)} in Central Bohemia to ${r(top.rate)} in the Moravian-Silesian region, Czechia overall ${r(cz.rate)} (${int(cz.packages, lang)} packages)`,
          ],
      `${lang} spec 34`
    );
  }
});

test("chart 35: glucagon dispensing on the pages and in the specs matches the table", async () => {
  const all = await rows("sukl-glucagon-dispensing-by-region");
  const year = latestFullYear(all);
  const { cz, top, bottom } = byRegion(all, year, 100_000);
  assert.equal(top.name, "Hlavní město Praha");
  assert.equal(bottom.name, "Karlovarský kraj");
  const nasal = all.find((r) => r.year === year && r.region_code === "CZ" && r.form === "nasal");
  const hidden = all.filter((r) => r.year === year && r.packages === null);
  // Both pages name the regions with a hidden count and say that only nasal spray is missing.
  assert.deepEqual(hidden.map((r) => `${r.region_name}: ${r.form}`).sort(), [
    "Kraj Vysočina: nasal",
    "Plzeňský kraj: nasal",
  ]);
  for (const lang of LANGS) {
    const t = await texts(lang, "sekce-vydej-glukagonu", "35-glucagon-dispensing-by-region");
    const r = (n: number) => num(n, 1, lang);
    const total = int(cz.packages, lang);
    quotes(
      t.page,
      lang === "cs"
        ? [
            `V roce ${year} se ho v Česku na elektronický recept vydalo ${total} balení, tedy ${r(cz.rate)} na 100 000 obyvatel. V Praze to bylo ${r(top.rate)}, v Karlovarském kraji ${r(bottom.rate)}.`,
            `Praha (${year}) ${r(top.rate)} ${int(top.packages, lang)} vydaných balení`,
            `${nasal?.packages} balení z ${total}, ostatní jsou injekce`,
            "V Plzeňském kraji a na Vysočině je počet nosních sprejů skrytý",
          ]
        : [
            `In ${year}, ${total} packages were dispensed on electronic prescriptions in Czechia, or ${r(cz.rate)} per 100,000 inhabitants. Prague had ${r(top.rate)}, the Karlovy Vary region ${r(bottom.rate)}.`,
            `Prague (${year}) ${r(top.rate)} ${int(top.packages, lang)} packages dispensed`,
            `${nasal?.packages} packages of ${total}, the rest are injections`,
            "In the Plzeň and Vysočina regions the number of nasal sprays is hidden",
          ],
      `${lang} page, chart 35`
    );
    quotes(
      t.description,
      lang === "cs"
        ? [
            `od ${r(bottom.rate)} v Karlovarském kraji po ${r(top.rate)} v Praze, celá ČR ${r(cz.rate)} (${total} balení)`,
          ]
        : [
            `from ${r(bottom.rate)} in Karlovy Vary to ${r(top.rate)} in Prague, Czechia overall ${r(cz.rate)} (${total} packages)`,
          ],
      `${lang} spec 35`
    );
  }
});

test("charts 34 and 35: the chart data hold every region and mark hidden counts", async () => {
  for (const lang of LANGS) {
    const dir = lang === "cs" ? "visualizations/data" : "visualizations/data/en";
    for (const file of ["34-insulin-dispensing-by-region", "35-glucagon-dispensing-by-region"]) {
      const lines = (await read(`${dir}/${file}.csv`)).trim().split("\n");
      assert.equal(lines.length, 16, `${dir}/${file}.csv`);
      assert.ok(!/\b(?:NaN|null|undefined)\b/.test(lines.join("\n")), `${dir}/${file}.csv`);
      if (lang === "en") {
        const names = lines.slice(1).map((line) => line.split(",")[0]!.replace(/ \*$/, ""));
        const known = new Set(Object.values(CZ_REGION_NAMES_EN));
        assert.deepEqual(
          names.filter((name) => !known.has(name)),
          []
        );
      }
    }
    const marked = (await read(`${dir}/35-glucagon-dispensing-by-region.csv`))
      .split("\n")
      .filter((line) => / \*,/.test(line));
    assert.equal(marked.length, 2);
    for (const line of marked) assert.match(line, lang === "cs" ? /skryto/ : /suppressed/);
  }
});
