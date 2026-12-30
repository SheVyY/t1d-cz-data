// The source line under every chart names the data period ("2010–2025") or the register snapshot
// date. These texts are typed by hand, so this test ties them to the CSVs the chart links: when a
// new data year arrives, a stale period fails here instead of quietly misleading a reader.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { CDS_LIST_VERIFIED_AT } from "../../src/cds-centres.ts";
import { splitCsvLine } from "../../src/csv.ts";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const PAGES = [
  { lang: "cs", file: path.join(ROOT, "docs", "index.html") },
  { lang: "en", file: path.join(ROOT, "docs", "en", "index.html") },
] as const;

type Footer = { spec: string; source: string; csvs: string[]; sourceDateKeys: string[] };

const stripTags = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

function footers(html: string): Footer[] {
  return html
    .split('<div class="chart-footer">')
    .slice(1)
    .map((chunk) => {
      const block = chunk.slice(0, chunk.indexOf("</div>"));
      const actionsAt = block.indexOf('<span class="chart-actions">');
      const sourceHtml = actionsAt === -1 ? block : block.slice(0, actionsAt);
      const spec = /visualizations\/(?:en\/)?([\w-]+\.vl\.json)/.exec(block)?.[1] ?? "";
      const csvs = [...block.matchAll(/data\/processed\/([\w-]+\.csv)/g)].map((m) => m[1]!);
      const sourceDateKeys = [...sourceHtml.matchAll(/data-source-date="([^"]+)"/g)].map(
        (m) => m[1]!
      );
      return { spec, source: stripTags(sourceHtml), csvs: [...new Set(csvs)], sourceDateKeys };
    });
}

type YearRange = { min: number; max: number; maxComplete: number };
const yearRangeCache = new Map<string, YearRange | null>();
// `maxComplete` skips provisional or part-year rows: charts that filter those out end a year earlier.
async function csvYearRange(name: string) {
  if (yearRangeCache.has(name)) return yearRangeCache.get(name)!;
  const raw = await readFile(path.join(ROOT, "data", "processed", name), "utf8");
  const [header, ...lines] = raw.trim().split("\n");
  const cols = splitCsvLine(header!);
  const [yearAt, provAt, monthsAt, monthAt] = [
    "year",
    "provisional",
    "months_covered",
    "month",
  ].map((c) => cols.indexOf(c)) as [number, number, number, number];
  let range: YearRange | null = null;
  if (yearAt !== -1) {
    const rows = lines.map((l) => splitCsvLine(l));
    const years = rows.map((r) => Number(r[yearAt])).filter(Number.isFinite);
    // A table with one row per month has no months_covered, so its months are counted.
    const months = Map.groupBy(rows, (r) => r[yearAt]);
    const allMonths = (r: string[]) =>
      monthAt === -1 || new Set(months.get(r[yearAt])!.map((m) => m[monthAt])).size === 12;
    const complete = rows
      .filter(
        (r) =>
          (provAt === -1 || r[provAt] !== "true") &&
          (monthsAt === -1 || r[monthsAt] === "12") &&
          allMonths(r)
      )
      .map((r) => Number(r[yearAt]))
      .filter(Number.isFinite);
    range = {
      min: Math.min(...years),
      max: Math.max(...years),
      maxComplete: Math.max(...complete),
    };
  }
  yearRangeCache.set(name, range);
  return range;
}

const yearsIn = (text: string) =>
  [...text.matchAll(/\b(?:19|20)\d{2}\b/g)].map((m) => Number(m[0]));

for (const { lang, file } of PAGES) {
  test(`${lang}: every chart source line states its data period or snapshot date`, async () => {
    const list = footers(await readFile(file, "utf8"));
    assert.ok(list.length > 0, "no chart footers found");
    const undated = list
      .filter((f) => yearsIn(f.source).length === 0 && f.sourceDateKeys.length === 0)
      .map((f) => `${f.spec}: "${f.source}"`);
    assert.deepEqual(undated, [], "source lines without a year or snapshot date");
  });

  test(`${lang}: source-line years lie inside the linked data and track the newest year`, async () => {
    const problems: string[] = [];
    for (const f of footers(await readFile(file, "utf8"))) {
      const years = yearsIn(f.source);
      if (years.length === 0) continue;
      const ranges = (await Promise.all(f.csvs.map(csvYearRange))).filter((r) => r !== null);
      if (ranges.length === 0) continue;
      const min = Math.min(...ranges.map((r) => r.min));
      const max = Math.max(...ranges.map((r) => r.max));
      for (const y of years.filter((y) => y < min || y > max)) {
        problems.push(`${f.spec}: year ${y} outside data ${min}–${max}`);
      }
      // A chart filtered to `latest_year` moves with the data, so its source line must too.
      const specPath = path.join(ROOT, "visualizations", lang === "en" ? "en" : "", f.spec);
      const spec = await readFile(specPath, "utf8");
      if (spec.includes("latest_year")) {
        const dropsPartial = /provisional|months_covered/.test(spec);
        const newest = Math.max(...ranges.map((r) => (dropsPartial ? r.maxComplete : r.max)));
        if (Math.max(...years) !== newest) {
          problems.push(`${f.spec}: source line ends at ${Math.max(...years)}, data at ${newest}`);
        }
      }
    }
    assert.deepEqual(problems, []);
  });

  test(`${lang}: snapshot dates point at sources in provenance.json`, async () => {
    const prov = JSON.parse(
      await readFile(path.join(ROOT, "data", "processed", "provenance.json"), "utf8")
    ) as { sources: Record<string, { lastModified?: string; fetchedAt?: string }> };
    const keys = footers(await readFile(file, "utf8")).flatMap((f) => f.sourceDateKeys);
    for (const key of keys) {
      const src = prov.sources[key];
      assert.ok(src, `data-source-date="${key}" missing from provenance.json`);
      assert.ok(src.lastModified || src.fetchedAt, `${key}: no date in provenance.json`);
    }
  });
}

test("ČDS list date under the centre chart matches the verified list date", async () => {
  const [y, m, d] = CDS_LIST_VERIFIED_AT.split("-").map(Number) as [number, number, number];
  const when = new Date(Date.UTC(y, m - 1, d));
  const cs = new Intl.DateTimeFormat("cs-CZ", { timeZone: "UTC" }).format(when);
  const en = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(when);
  const expected = { cs: `stav k ${cs}`, en: `as of ${en}` };
  for (const { lang, file } of PAGES) {
    const cds = footers(await readFile(file, "utf8")).filter((f) => /ČDS/.test(f.source));
    assert.ok(cds.length > 0, `${lang}: no ČDS source line`);
    for (const f of cds) {
      assert.ok(
        f.source.includes(expected[lang]),
        `${lang} ${f.spec}: expected "${expected[lang]}"`
      );
    }
  }
});

test("citation dialog DOI matches CITATION.cff", async () => {
  const modal = await readFile(path.join(ROOT, "docs", "cite-modal.mjs"), "utf8");
  const cff = await readFile(path.join(ROOT, "CITATION.cff"), "utf8");
  const modalDoi = /const DOI = (?:null|"([^"]+)")/.exec(modal);
  assert.ok(modalDoi, "cite-modal.mjs must declare `const DOI`");
  const cffDoi = /^doi:\s*"?([^"\s]+)"?/m.exec(cff)?.[1] ?? undefined;
  assert.equal(modalDoi[1], cffDoi, "DOI in cite-modal.mjs and CITATION.cff differ");
});
