// Chart 28 quotes length-of-stay numbers in its spec and on both pages. They are recomputed here
// from the published table, so a data refresh that moves them fails until the sentences follow.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";

const ROOT = process.cwd();
const SPEC = "28-hospitalizations-length-of-stay.vl.json";
const BANDS = ["youth_0_19", "young_adult_20_39", "adult_40_59", "senior_60_plus"] as const;
type Band = (typeof BANDS)[number];

type Row = {
  year: number;
  hospital_type: "all" | "faculty" | "other";
  acute_cases: number;
  mean_length_of_stay_days: number;
} & { [K in `${Band}_cases` | `${Band}_mean_stay_days`]: number | null };
type Spec = {
  title: { text: string };
  layer: { encoding?: { y?: { scale?: { domain?: number[] } } } }[];
};

const squash = (s: string) => s.replace(/\s+/g, " ");
const read = async (rel: string) => squash(await readFile(path.join(ROOT, rel), "utf8"));
const plain = (html: string) => squash(html.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&"));
const cs1 = (n: number) => n.toFixed(1).replace(".", ",");
const en1 = (n: number) => n.toFixed(1);
const thousands = (n: number, sep: string) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, sep);
const mean = (r: Row, b: Band) => r[`${b}_mean_stay_days`]!;

async function facts() {
  const rows = (
    JSON.parse(
      await readFile(
        path.join(ROOT, "data", "processed", "t1d-hospitalizations-length-of-stay.json"),
        "utf8"
      )
    ) as { rows: Row[] }
  ).rows.sort((a, b) => a.year - b.year);
  const of = (type: Row["hospital_type"]) => rows.filter((r) => r.hospital_type === type);
  const all = of("all");
  // The chart draws only the national rows, from the first year whose age bands are published.
  const banded = all.filter((r) => BANDS.every((b) => r[`${b}_cases`] !== null));
  const first = banded[0]!;
  const last = banded.at(-1)!;
  const at = (type: Row["hospital_type"], year: number) => of(type).find((r) => r.year === year)!;
  return {
    all,
    banded,
    first,
    last,
    faculty: [at("faculty", first.year), at("faculty", last.year)] as const,
    other: [at("other", first.year), at("other", last.year)] as const,
  };
}

test("chart 28 axis, title and chart CSV follow the table", async () => {
  const { all, banded, first, last } = await facts();
  const spec = JSON.parse(await readFile(path.join(ROOT, "visualizations", SPEC), "utf8")) as Spec;
  const top = spec.layer.find((l) => l.encoding?.y?.scale?.domain)?.encoding?.y?.scale?.domain?.[1];
  const means = banded.flatMap((r) => BANDS.map((b) => mean(r, b)));
  assert.ok(top !== undefined && Math.max(...means) <= top, "a band's mean is above the axis");
  assert.ok(
    spec.title.text.includes(`(${first.year}–${last.year})`),
    "the chart title must span the years with age bands"
  );

  // One row per drawn year and band; years with hidden bands never reach the download.
  for (const rel of [
    "visualizations/data/28-hospitalizations-length-of-stay.csv",
    "visualizations/data/en/28-hospitalizations-length-of-stay.csv",
  ]) {
    const lines = (await readFile(path.join(ROOT, rel), "utf8"))
      .replace(/^﻿/, "")
      .split(/\r?\n/)
      .filter(Boolean)
      .slice(1);
    assert.equal(lines.length, banded.length * BANDS.length, `${rel} row count`);
    for (const hidden of all.filter((r) => !banded.includes(r))) {
      assert.ok(
        !lines.some((l) => l.startsWith(`${hidden.year},`)),
        `${rel} has ${hidden.year}, a year without published age bands`
      );
    }
  }
});

test("chart 28 claims hold in the table", async () => {
  const { banded, first, last } = await facts();
  // The decks say every band got shorter and seniors the most; they compare endpoints only.
  const drops = BANDS.map((b) => mean(first, b) - mean(last, b));
  for (const [i, b] of BANDS.entries()) {
    assert.ok(drops[i]! > 0, `${b} is not shorter in ${last.year} than in ${first.year}`);
  }
  assert.equal(Math.max(...drops), drops[3], "seniors 60+ no longer have the largest drop");
  // The method notes and alt texts say seniors stay the longest.
  for (const r of banded) {
    const longest = Math.max(...BANDS.map((b) => mean(r, b)));
    assert.equal(mean(r, "senior_60_plus"), longest, `seniors do not stay longest in ${r.year}`);
  }
});

test("chart 28 numbers in both specs match the table", async () => {
  const { first, last } = await facts();
  const span = (b: Band, fmt: (n: number) => string) =>
    `${fmt(mean(first, b))} ${fmt === cs1 ? "na" : "to"} ${fmt(mean(last, b))}`;
  const cs = await read(`visualizations/${SPEC}`);
  for (const quote of [
    `(${first.year}–${last.year}, ÚZIS NRHZS NR-04-09)`,
    `z ${cs1(first.mean_length_of_stay_days)} dne v roce ${first.year} na ${cs1(last.mean_length_of_stay_days)} dne v roce ${last.year}`,
    `počet případů klesl z ${thousands(first.acute_cases, " ")} na ${thousands(last.acute_cases, " ")}`,
    `Děti a mladí 0–19 let z ${span("youth_0_19", cs1)} dne, 20–39 let z ${span("young_adult_20_39", cs1)} dne, 40–59 let z ${span("adult_40_59", cs1)} dne a lidé nad 60 let z ${span("senior_60_plus", cs1)} dne.`,
  ]) {
    assert.ok(cs.includes(quote), `Czech chart 28 spec is missing: ${quote}`);
  }
  const en = await read(`visualizations/en/${SPEC}`);
  for (const quote of [
    `(${first.year}–${last.year}, ÚZIS NRHZS NR-04-09)`,
    `from ${en1(first.mean_length_of_stay_days)} days in ${first.year} to ${en1(last.mean_length_of_stay_days)} days in ${last.year}`,
    `the number of episodes from ${thousands(first.acute_cases, ",")} to ${thousands(last.acute_cases, ",")}`,
    `Ages 0–19 from ${span("youth_0_19", en1)} days, ages 20–39 from ${span("young_adult_20_39", en1)} days, ages 40–59 from ${span("adult_40_59", en1)} days and ages 60+ from ${span("senior_60_plus", en1)} days.`,
  ]) {
    assert.ok(en.includes(quote), `English chart 28 spec is missing: ${quote}`);
  }
});

test("chart 28 numbers on both pages match the table", async () => {
  const { first, last, faculty, other } = await facts();
  const years = `(${first.year}–${last.year})`;
  const [fFirst, fLast] = faculty.map((r) => r.mean_length_of_stay_days);
  const [oFirst, oLast] = other.map((r) => r.mean_length_of_stay_days);
  const total = [first.mean_length_of_stay_days, last.mean_length_of_stay_days] as const;
  const y = [mean(first, "youth_0_19"), mean(last, "youth_0_19")] as const;
  const s = [mean(first, "senior_60_plus"), mean(last, "senior_60_plus")] as const;

  const cs = plain(await read("docs/index.html"));
  for (const quote of [
    `Průměrná délka hospitalizace E10 podle věku ${years}`,
    `se zkrátila z ${cs1(total[0])} dne v roce ${first.year} na ${cs1(total[1])} dne v roce ${last.year}.`,
    `Kratší je ve všech 4 věkových pásmech, nejvíc u seniorů 60+, z ${cs1(s[0])} na ${cs1(s[1])} dne.`,
    `U dětí a mladých do 19 let klesla z ${cs1(y[0])} na ${cs1(y[1])} dne.`,
    `Průměrná délka (${last.year}) ${cs1(total[1])} dne na hospitalizaci E10 (${first.year}: ${cs1(total[0])} dne)`,
    `Děti a mladí 0–19 let (${last.year}) ${cs1(y[1])} dne na hospitalizaci (${first.year}: ${cs1(y[0])} dne)`,
    `Senioři 60+ (${last.year}) ${cs1(s[1])} dne na hospitalizaci (${first.year}: ${cs1(s[0])} dne)`,
    `ubylo z ${thousands(first.senior_60_plus_cases!, " ")} na ${thousands(last.senior_60_plus_cases!, " ")},`,
    `Ve fakultních nemocnicích se průměr zkrátil z ${cs1(fFirst!)} na ${cs1(fLast!)} dne, v ostatních nemocnicích z ${cs1(oFirst!)} na ${cs1(oLast!)} dne.`,
  ]) {
    assert.ok(cs.includes(quote), `docs/index.html chart 28 section is missing: ${quote}`);
  }

  const en = plain(await read("docs/en/index.html"));
  for (const quote of [
    `Mean length of E10 hospital stays by age ${years}`,
    `fell from ${en1(total[0])} days in ${first.year} to ${en1(total[1])} days in ${last.year}.`,
    `It is shorter in all 4 age bands, most of all among seniors 60+, from ${en1(s[0])} to ${en1(s[1])} days.`,
    `For youth aged 0–19 it fell from ${en1(y[0])} to ${en1(y[1])} days.`,
    `Mean length of stay (${last.year}) ${en1(total[1])} days per E10 episode (${first.year}: ${en1(total[0])} days)`,
    `Youth aged 0–19 (${last.year}) ${en1(y[1])} days per episode (${first.year}: ${en1(y[0])} days)`,
    `Seniors 60+ (${last.year}) ${en1(s[1])} days per episode (${first.year}: ${en1(s[0])} days)`,
    `fell from ${thousands(first.senior_60_plus_cases!, ",")} to ${thousands(last.senior_60_plus_cases!, ",")},`,
    `In university hospitals the mean fell from ${en1(fFirst!)} to ${en1(fLast!)} days, in other hospitals from ${en1(oFirst!)} to ${en1(oLast!)} days.`,
  ]) {
    assert.ok(en.includes(quote), `docs/en/index.html chart 28 section is missing: ${quote}`);
  }
});
