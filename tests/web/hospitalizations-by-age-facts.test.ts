// Chart 30 quotes admission counts and emergency shares in its spec and on both pages. They are
// recomputed here from the published table, so a data refresh fails until the sentences follow.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";

const ROOT = process.cwd();
const SPEC = "30-hospitalizations-by-age.vl.json";

type Row = {
  year: number;
  age_band: string;
  age_from: number;
  total_cases: number | null;
  urgent_cases: number | null;
  planned_cases: number | null;
  other_admission_cases: number | null;
  urgent_share_pct: number | null;
};

const squash = (s: string) => s.replace(/\s+/g, " ");
const read = async (rel: string) => squash(await readFile(path.join(ROOT, rel), "utf8"));
const plain = (html: string) => squash(html.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&"));
const cs1 = (n: number) => n.toFixed(1).replace(".", ",");
const en1 = (n: number) => n.toFixed(1);
const thousands = (n: number, sep: string) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, sep);
const band = (r: Row) => r.age_band.replace("-", "–");

async function facts() {
  const { rows } = JSON.parse(
    await readFile(path.join(ROOT, "data", "processed", "t1d-hospitalizations-by-age.json"), "utf8")
  ) as { rows: Row[] };
  const year = Math.max(...rows.map((r) => r.year));
  const bands = rows.filter((r) => r.year === year).sort((a, b) => a.age_from - b.age_from);
  const sum = (k: "total_cases" | "urgent_cases" | "planned_cases" | "other_admission_cases") =>
    bands.reduce((acc, r) => acc + r[k]!, 0);
  const share = (r: Row) => (r.urgent_cases! / r.total_cases!) * 100;
  const byShare = [...bands].sort((a, b) => share(a) - share(b));
  const most = [...bands].sort((a, b) => b.total_cases! - a.total_cases!)[0]!;
  const total = sum("total_cases");
  const urgent = sum("urgent_cases");
  return {
    year,
    bands,
    total,
    urgent,
    planned: sum("planned_cases"),
    other: sum("other_admission_cases"),
    totalShare: (urgent / total) * 100,
    low: byShare[0]!,
    high: byShare.at(-1)!,
    most,
    share,
  };
}

test("chart 30 draws complete, unhidden bands that fit the axis", async () => {
  const { bands, most } = await facts();
  // A hidden cell would silently drop a column segment and break every total below.
  for (const r of bands) {
    assert.ok(r.total_cases !== null, `${r.age_band} total is hidden`);
    assert.equal(
      r.urgent_cases! + r.planned_cases! + r.other_admission_cases!,
      r.total_cases,
      `${r.age_band} parts do not add up`
    );
  }
  const spec = JSON.parse(await readFile(path.join(ROOT, "visualizations", SPEC), "utf8")) as {
    layer: { encoding: { x: { scale: { domain: number[] } } } }[];
  };
  const top = spec.layer[0]!.encoding.x.scale.domain[1]!;
  assert.ok(most.total_cases! <= top, "a band is longer than the axis");
});

test("chart 30 numbers in both specs match the table", async () => {
  const f = await facts();
  const cs = await read(`visualizations/${SPEC}`);
  for (const quote of [
    `v roce ${f.year} (ÚZIS NRHOSP NR-05-01)`,
    `Celkem ${thousands(f.total, " ")} případů, z toho ${thousands(f.urgent, " ")} neodkladných (${cs1(f.totalShare)} %), ${thousands(f.planned, " ")} plánovaných a ${thousands(f.other, " ")} ostatních včetně překladů.`,
    `Nejvíc případů, ${f.most.total_cases}, je ve věku ${band(f.most)} let.`,
    `od ${cs1(f.share(f.low))} % ve věku ${band(f.low)} let po ${cs1(f.share(f.high))} % ve věku ${band(f.high)} let.`,
  ]) {
    assert.ok(cs.includes(quote), `Czech chart 30 spec is missing: ${quote}`);
  }
  const en = await read(`visualizations/en/${SPEC}`);
  for (const quote of [
    `in ${f.year} (ÚZIS NRHOSP NR-05-01)`,
    `In total ${thousands(f.total, ",")} episodes, of which ${thousands(f.urgent, ",")} emergency (${en1(f.totalShare)}%), ${thousands(f.planned, ",")} planned and ${thousands(f.other, ",")} other including transfers.`,
    `The most episodes, ${f.most.total_cases}, are at ages ${band(f.most)}.`,
    `from ${en1(f.share(f.low))}% at ages ${band(f.low)} to ${en1(f.share(f.high))}% at ages ${band(f.high)}.`,
  ]) {
    assert.ok(en.includes(quote), `English chart 30 spec is missing: ${quote}`);
  }
});

test("chart 30 numbers on both pages match the table", async () => {
  const f = await facts();
  // Both decks say the band with the lowest share is also the one with the most episodes.
  assert.equal(f.low.age_band, f.most.age_band);
  const n = f.most.total_cases;

  const cs = plain(await read("docs/index.html"));
  for (const quote of [
    `Hospitalizace E10 podle věku a typu přijetí (${f.year})`,
    `V roce ${f.year} bylo s hlavní diagnózou E10 ${thousands(f.total, " ")} hospitalizací, z toho ${thousands(f.urgent, " ")} neodkladných (${cs1(f.totalShare)} %).`,
    `ve věku ${band(f.high)} let (${cs1(f.share(f.high))} %), nejnižší ve věku ${band(f.low)} let (${cs1(f.share(f.low))} %).`,
    `V pásmu ${band(f.most)} let bylo hospitalizací celkově nejvíc (${n}).`,
    `Celá ČR (${f.year}) ${thousands(f.total, " ")} hospitalizací`,
    `Neodkladná přijetí (${f.year}) ${cs1(f.totalShare)} % ${thousands(f.urgent, " ")} z ${thousands(f.total, " ")} případů`,
    `${cs1(f.share(f.low))}–${cs1(f.share(f.high))} % od pásma ${band(f.low)} po ${band(f.high)} let`,
  ]) {
    assert.ok(cs.includes(quote), `docs/index.html chart 30 section is missing: ${quote}`);
  }

  const en = plain(await read("docs/en/index.html"));
  for (const quote of [
    `E10 hospitalizations by age and admission type (${f.year})`,
    `In ${f.year} there were ${thousands(f.total, ",")} hospital episodes with principal diagnosis E10, ${thousands(f.urgent, ",")} of them emergency (${en1(f.totalShare)}%).`,
    `highest at ages ${band(f.high)} (${en1(f.share(f.high))}%) and lowest at ages ${band(f.low)} (${en1(f.share(f.low))}%).`,
    `Ages ${band(f.most)} also had the most episodes overall (${n}).`,
    `Czechia overall (${f.year}) ${thousands(f.total, ",")} episodes`,
    `Emergency admissions (${f.year}) ${en1(f.totalShare)}% ${thousands(f.urgent, ",")} of ${thousands(f.total, ",")} episodes`,
    `${en1(f.share(f.low))}–${en1(f.share(f.high))}% from ages ${band(f.low)} to ages ${band(f.high)}`,
  ]) {
    assert.ok(en.includes(quote), `docs/en/index.html chart 30 section is missing: ${quote}`);
  }
});
