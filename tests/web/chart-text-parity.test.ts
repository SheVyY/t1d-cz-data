// Chart texts written by hand that must match the newest data year. Why a separate file: a new
// year changes these numbers every January, and refresh-data.yml then opens a draft data pull
// request with this list instead of blocking the refresh like a failed privacy check would.
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { splitCsvLine } from "../../src/csv.ts";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const VIS_DIR = path.join(ROOT, "visualizations");

// Chart 24 types its totals into the subtitle, like chart 15 once did (#231): pin them to the
// newest year of the strict cohort so a data refresh cannot leave stale numbers in the chart.
test("chart 24 subtitle totals match the newest strict-cohort year in the data", async () => {
  const csv = await readFile(
    path.join(ROOT, "data", "processed", "t1d-ndr-strict-insulin-only.csv"),
    "utf8"
  );
  const [header, ...lines] = csv.trim().split("\n");
  const cols = splitCsvLine(header!);
  const at = (row: string[], name: string) => row[cols.indexOf(name)]!;
  const rows = lines.map((line) => splitCsvLine(line));
  const latest = Math.max(...rows.map((r) => Number(at(r, "year"))));
  const count = (sex: string) => {
    const row = rows.find(
      (r) => Number(at(r, "year")) === latest && at(r, "age_band") === "all" && at(r, "sex") === sex
    );
    assert.ok(row, `strict cohort ${latest}: row all/${sex}`);
    return Number(at(row, "patients"));
  };
  const total = count("all");
  const men = count("male");
  const women = count("female");
  const pct = (n: number) => Math.round((n / total) * 100);

  const subtitle = async (file: string) => {
    const spec = JSON.parse(await readFile(file, "utf8")) as { title: { subtitle: string[] } };
    return spec.title.subtitle.join(" ");
  };
  const cs = await subtitle(path.join(VIS_DIR, "24-ndr-women-men-by-age-2025.vl.json"));
  const en = await subtitle(path.join(VIS_DIR, "en", "24-ndr-women-men-by-age-2025.vl.json"));
  const csNum = (n: number) => n.toLocaleString("en-US").replaceAll(",", " ");
  const enNum = (n: number) => n.toLocaleString("en-US");

  assert.ok(cs.includes(`${latest},`), `cs subtitle: year ${latest}`);
  assert.ok(cs.includes(`n = ${csNum(total)}`), `cs subtitle: n = ${total}`);
  assert.ok(cs.includes(`Muži ${csNum(men)} (${pct(men)} %)`), `cs subtitle: men ${men}`);
  assert.ok(cs.includes(`ženy ${csNum(women)} (${pct(women)} %)`), `cs subtitle: women ${women}`);
  assert.ok(en.includes(`n = ${enNum(total)}`), `en subtitle: n = ${total}`);
  assert.ok(en.includes(`Men ${enNum(men)} (${pct(men)}%)`), `en subtitle: men ${men}`);
  assert.ok(en.includes(`women ${enNum(women)} (${pct(women)}%)`), `en subtitle: women ${women}`);
});

test("takeaway headlines and stat cards for charts 01, 13, 14, and 25 stay in sync with processed CSVs", async () => {
  const readCsv = async (name: string) => {
    const raw = await readFile(path.join(ROOT, "data", "processed", `${name}.csv`), "utf8");
    const [header, ...lines] = raw.trim().split("\n");
    const cols = splitCsvLine(header!);
    return lines.map((line) => {
      const cells = splitCsvLine(line);
      return Object.fromEntries(cols.map((c, i) => [c, cells[i] ?? ""]));
    });
  };
  const readTitle = async (rel: string) => {
    const spec = JSON.parse(await readFile(path.join(VIS_DIR, rel), "utf8")) as {
      title: { text: string; subtitle: string[] };
    };
    return `${spec.title.text} | ${spec.title.subtitle.join(" ")}`;
  };

  // Chart 01: latest youth sensor share in headline
  const trends = await readCsv("t1d-ndr-trends");
  const youthRows = trends.filter((r) => r.cohort === "youth_0_19_insulin_only");
  const latestYouth = youthRows.sort((a, b) => Number(b.year) - Number(a.year))[0]!;
  const sensorCs = Number(latestYouth.pct_any_sensor).toFixed(1).replace(".", ",");
  const sensorEn = Number(latestYouth.pct_any_sensor).toFixed(1);
  assert.ok((await readTitle("01-ndr-tech-adoption-15y.vl.json")).includes(`${sensorCs} %`));
  assert.ok((await readTitle("en/01-ndr-tech-adoption-15y.vl.json")).includes(`${sensorEn}%`));

  // Chart 13: 5-year total CZK and growth %
  const insurers = await readCsv("t1d-devices-by-insurer");
  const byYear = new Map<number, number>();
  for (const r of insurers) {
    const y = Number(r.year);
    byYear.set(y, (byYear.get(y) ?? 0) + Number(r.reimbursement_czk));
  }
  const years13 = [...byYear.keys()].sort((a, b) => a - b);
  const firstTotal = byYear.get(years13[0]!)!;
  const lastTotal = byYear.get(years13[years13.length - 1]!)!;
  const growthPct = Math.round(((lastTotal - firstTotal) / firstTotal) * 100);
  const blnEn = (lastTotal / 1e9).toFixed(2);
  const blnCs = blnEn.replace(".", ",");
  const t13Cs = await readTitle("13-insurers-device-spend-5y.vl.json");
  const t13En = await readTitle("en/13-insurers-device-spend-5y.vl.json");
  assert.ok(t13Cs.includes(`${blnCs} mld. Kč`) && t13Cs.includes(`${growthPct} %`), "chart 13 cs");
  assert.ok(t13En.includes(`${blnEn}B CZK`) && t13En.includes(`${growthPct}%`), "chart 13 en");

  // Chart 14: min-max youth per 100k and ESP 2013 ASR in subtitle
  const rates = await readCsv("t1d-regional-rates-esp2013");
  const maxRateYear = Math.max(...rates.map((r) => Number(r.year)));
  const latestRates = rates.filter((r) => Number(r.year) === maxRateYear);
  const youthVals = latestRates.map((r) => Math.round(Number(r.youth_0_19_per_100k)));
  const asrVals = latestRates.map((r) => Math.round(Number(r.insulin_only_all_asr_esp2013)));
  const youthRange = `${Math.min(...youthVals)}–${Math.max(...youthVals)}`;
  const asrRange = `${Math.min(...asrVals)}–${Math.max(...asrVals)}`;
  assert.ok((await readTitle("14-cz-map-youth-prevalence.vl.json")).includes(youthRange));
  assert.ok((await readTitle("14-cz-map-youth-prevalence.vl.json")).includes(asrRange));
  assert.ok((await readTitle("en/14-cz-map-youth-prevalence.vl.json")).includes(youthRange));
  assert.ok((await readTitle("en/14-cz-map-youth-prevalence.vl.json")).includes(asrRange));

  // Chart 25 + portal prevalence section: strict 34,294 vs 13022 (50,666) vs 09543 (66,418)
  const strictRows = await readCsv("t1d-ndr-strict-insulin-only");
  const maxStrictYear = Math.max(...strictRows.map((r) => Number(r.year)));
  const strictAll = Number(
    strictRows.find(
      (r) => Number(r.year) === maxStrictYear && r.age_band === "all" && r.sex === "all"
    )!.patients
  );
  const procs = await readCsv("t1d-procedures-e10");
  const maxProcYear = Math.max(...procs.map((r) => Number(r.year)));
  assert.equal(
    maxStrictYear,
    maxProcYear,
    "chart 25: NDR strict cohort and NRHZS procedures must share the exact same reference year"
  );
  const procCount = (code: string) =>
    Number(
      procs.find((r) => Number(r.year) === maxProcYear && r.procedure_code === code)!
        .unique_patients
    );
  const c13022 = procCount("13022");
  const c09543 = procCount("09543");
  const t25Cs = await readTitle("25-t1d-prevalence-definitions-2025.vl.json");
  const t25En = await readTitle("en/25-t1d-prevalence-definitions-2025.vl.json");
  assert.ok(
    t25Cs.includes(`${Math.floor(c09543 / 1000)} tisíc`) &&
      t25Cs.includes(`${Math.floor(strictAll / 1000)} tisíc`)
  );
  assert.ok(
    t25En.includes(`${Math.floor(c09543 / 1000)}k`) &&
      t25En.includes(`${Math.floor(strictAll / 1000)}k`)
  );

  const htmlCs = (await readFile(path.join(ROOT, "docs", "index.html"), "utf8")).replace(
    /\s+/g,
    " "
  );
  const htmlEn = (await readFile(path.join(ROOT, "docs", "en", "index.html"), "utf8")).replace(
    /\s+/g,
    " "
  );
  const csInt = (n: number) => n.toLocaleString("en-US").replaceAll(",", " ");
  const enInt = (n: number) => n.toLocaleString("en-US");
  for (const n of [strictAll, c13022, c09543]) {
    assert.ok(htmlCs.includes(csInt(n)), `docs/index.html missing ${csInt(n)}`);
    assert.ok(htmlEn.includes(enInt(n)), `docs/en/index.html missing ${enInt(n)}`);
  }
});

// Single-year charts (e.g. 07, 16, 20) filter to the latest complete year dynamically, while their
// hand-written titles still print that year. Pin every such CS + EN title to its source table.
test("single-year chart titles (including 07, 16, and 20) match the latest year in their source data", async () => {
  const files = (await readdir(VIS_DIR)).filter((f) => f.endsWith(".vl.json")).sort();
  const singleYearRe = /(?:\(|,\s*)((?:19|20)\d{2})\)\s*$/;
  const checked: string[] = [];

  for (const file of files) {
    const csRaw = await readFile(path.join(VIS_DIR, file), "utf8");
    const csSpec = JSON.parse(csRaw) as {
      title?: { text?: string };
      data?: { url?: string };
    };
    const csTitle = csSpec.title?.text ?? "";
    const csMatch = csTitle.match(singleYearRe);
    if (!csMatch || !csSpec.data?.url) continue;

    const csvPath = path.resolve(VIS_DIR, csSpec.data.url);
    const [header, ...lines] = (await readFile(csvPath, "utf8")).trim().split(/\r?\n/);
    const cols = splitCsvLine(header!);
    const yearIdx = cols.indexOf("year");
    if (yearIdx === -1) continue;

    const provIdx = cols.indexOf("provisional");
    const excludesProvisional =
      provIdx >= 0 &&
      /(?:provisional\s*===\s*(?:false|'false')|max_quarter\s*===\s*4|months_covered\s*==\s*12)/.test(
        csRaw
      );
    const rows = lines.map((line) => splitCsvLine(line));
    // SÚKL tables hold a part of the running year; charts 34 and 35 keep only years with 12 months.
    const [coveredIdx, monthIdx] = [cols.indexOf("months_covered"), cols.indexOf("month")];
    const needs12Months = /months_covered\s*==\s*12/.test(csRaw);
    const monthsOf = Map.groupBy(rows, (row) => row[yearIdx]);
    const has12Months = (row: string[]) =>
      coveredIdx >= 0
        ? row[coveredIdx] === "12"
        : monthIdx < 0 || new Set(monthsOf.get(row[yearIdx])!.map((r) => r[monthIdx])).size === 12;
    const years = rows
      .filter((row) => !excludesProvisional || row[provIdx] !== "true")
      .filter((row) => !needs12Months || has12Months(row))
      .map((row) => Number(row[yearIdx]))
      .filter((y) => Number.isFinite(y));
    assert.ok(years.length > 0, `${file}: expected at least one year row in ${csSpec.data.url}`);
    const latestYear = Math.max(...years);

    assert.equal(
      Number(csMatch[1]),
      latestYear,
      `${file}: CS title year (${csMatch[1]}) != latest source year (${latestYear})`
    );

    const enSpec = JSON.parse(await readFile(path.join(VIS_DIR, "en", file), "utf8")) as {
      title?: { text?: string };
    };
    const enTitle = enSpec.title?.text ?? "";
    const enMatch = enTitle.match(singleYearRe);
    assert.ok(enMatch, `en/${file}: missing trailing single-year suffix in "${enTitle}"`);
    assert.equal(
      Number(enMatch[1]),
      latestYear,
      `en/${file}: EN title year (${enMatch[1]}) != latest source year (${latestYear})`
    );
    checked.push(file);
  }

  for (const required of [
    "02-ndr-regional-equity-2025.vl.json",
    "07-ndr-age-sex-aid-2025.vl.json",
    "11-insulins-and-glucagon-by-age.vl.json",
    "15-device-commuting-by-district.vl.json",
    "16-device-prescribers-by-site-type.vl.json",
    "20-procedures-by-specialty-e10.vl.json",
    "24-ndr-women-men-by-age-2025.vl.json",
  ]) {
    assert.ok(checked.includes(required), `single-year parity test must cover ${required}`);
  }
});

// Two child counts sit side by side on the page (5 193 and 5 100). Each must carry its
// definition and match t1d-ndr-strict-insulin-only, or readers see two numbers for one group.
test("both youth counts on the web and in the READMEs match the NDR table and name their definition", async () => {
  const { rows } = JSON.parse(
    await readFile(path.join(ROOT, "data", "processed", "t1d-ndr-strict-insulin-only.json"), "utf8")
  ) as {
    rows: Array<{
      year: number;
      age_band: string;
      sex: string;
      patients: number;
      insulin_only_patients: number;
    }>;
  };
  const year = Math.max(...rows.map((r) => r.year));
  const youth = rows.find((r) => r.year === year && r.age_band === "0-19" && r.sex === "all");
  assert.ok(youth, `no 0-19 row for ${year}`);
  const oneYear = youth.insulin_only_patients;
  const strict = youth.patients;
  const cs = (n: number) => n.toLocaleString("cs-CZ").replace(/ /g, " ");
  const en = (n: number) => n.toLocaleString("en-US");
  // Tags, &nbsp; and line wraps differ between pages; the quotes compare plain text.
  const flat = async (rel: string) =>
    (await readFile(path.join(ROOT, rel), "utf8"))
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;| /g, " ")
      .replace(/\s+/g, " ");

  const expected: Array<[string, string[]]> = [
    [
      "docs/index.html",
      [
        `z ${cs(oneYear)} léčených jen inzulinem, aspoň 1 za rok ${year}`,
        `z toho ${cs(strict)} dětí a mládeže 0–19 let`,
        `Děti (${cs(strict)} v přísné kohortě, ${cs(oneYear)} jen na inzulinu v roce ${year})`,
      ],
    ],
    [
      "docs/en/index.html",
      [
        `of ${en(oneYear)} on insulin only, at least one in ${year}`,
        `including ${en(strict)} youth aged 0–19`,
        `(${en(strict)} strict; ${en(oneYear)} insulin-only in ${year})`,
      ],
    ],
    ["README.md", [`n = ${cs(oneYear)} v roce ${year}`]],
    ["README.en.md", [`n = ${en(oneYear)} in ${year}`, `**${en(strict)}** in the strict cohort`]],
  ];
  for (const [rel, quotes] of expected) {
    const doc = await flat(rel);
    for (const quote of quotes) assert.ok(doc.includes(quote), `${rel} should say "${quote}"`);
  }
});
