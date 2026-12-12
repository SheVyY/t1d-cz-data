// Per-chart CSV (#64): the download behind every chart holds the numbers the chart shows, in both
// languages. Unit tests cover the table builder on small scenes; file tests read what is committed.
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import {
  buildChartTable,
  chartTableToCsv,
  chartTableToWebTable,
  collectLabelTexts,
  labelNumbers,
  missingLabelNumbers,
  parseDisplayedNumber,
  type ChartCell,
  type ChartTable,
  type SceneNode,
} from "../../src/chart-data.ts";
import { splitCsvLine } from "../../src/csv.ts";
import { hasCzechLeak } from "./czech-text.ts";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const VIS_DIR = path.join(ROOT, "visualizations");
const NBSP = " ";

/** A mark node as Vega's scenegraph nests it: one item per drawn mark, each with its tooltip. */
const mark = (name: string, tooltips: Record<string, unknown>[]): SceneNode => ({
  marktype: "symbol",
  name,
  items: tooltips.map((tooltip) => ({ tooltip })),
});
const scene = (...marks: SceneNode[]): SceneNode => ({ items: marks });

test("parseDisplayedNumber reads numbers as the Czech and English charts print them", () => {
  assert.deepEqual(parseDisplayedNumber(`68${NBSP}109`, "cs"), {
    value: 68109,
    decimals: 0,
    percent: false,
  });
  assert.deepEqual(parseDisplayedNumber("−9,6", "cs"), {
    value: -9.6,
    decimals: 1,
    percent: false,
  });
  assert.deepEqual(parseDisplayedNumber(`55,7${NBSP}%`, "cs"), {
    value: 55.7,
    decimals: 1,
    percent: true,
  });
  assert.deepEqual(parseDisplayedNumber("1,234.5", "en"), {
    value: 1234.5,
    decimals: 1,
    percent: false,
  });
  assert.equal(parseDisplayedNumber("55.7%", "en")?.percent, true);
  // A procedure code keeps its leading zero as text; names stay text.
  assert.equal(parseDisplayedNumber("09543", "cs"), undefined);
  assert.equal(parseDisplayedNumber("Praha", "cs"), undefined);
  assert.equal(parseDisplayedNumber("1,5", "en"), undefined);
});

test("buildChartTable joins rows of one year from several layers and keeps years in order", () => {
  const table = buildChartTable(
    scene(
      mark("layer_0_marks", [
        { Rok: "2021", "Celkem (mld. Kč)": "1,81" },
        { Rok: "2025", "Celkem (mld. Kč)": "2,68" },
      ]),
      mark("layer_1_marks", [
        { Rok: "2021", "Stálé ceny (mld. Kč)": "2,42" },
        { Rok: "2023", "Stálé ceny (mld. Kč)": "2,44" },
      ])
    ),
    "cs"
  );
  assert.deepEqual(table.columns, ["Rok", "Celkem (mld. Kč)", "Stálé ceny (mld. Kč)"]);
  assert.deepEqual(table.rows, [
    { Rok: 2021, "Celkem (mld. Kč)": 1.81, "Stálé ceny (mld. Kč)": 2.42 },
    { Rok: 2023, "Celkem (mld. Kč)": "", "Stálé ceny (mld. Kč)": 2.44 },
    { Rok: 2025, "Celkem (mld. Kč)": 2.68, "Stálé ceny (mld. Kč)": "" },
  ]);
});

test("buildChartTable never merges rows that disagree or describe different groups", () => {
  const table = buildChartTable(
    scene(
      mark("layer_0_marks", [{ Kraj: "Praha", Rok: "2025", Počet: "10" }]),
      mark("layer_1_marks", [
        { Kraj: "Praha", Rok: "2025", Počet: "12" },
        { Kraj: "Brno", Rok: "2025", Počet: "10" },
      ])
    ),
    "cs"
  );
  assert.equal(table.rows.length, 3);
});

test("buildChartTable marks percent columns, drops repeats and names chart panels", () => {
  const table = buildChartTable(
    scene(
      mark("concat_0_layer_1_marks", [
        { Kraj: "Praha", Podíl: `55,7${NBSP}%` },
        { Kraj: "Praha", Podíl: `55,7${NBSP}%` },
      ]),
      mark("concat_1_layer_0_marks", [{ Kraj: "Praha", "Pumpy (%)": `20${NBSP}%`, Poznámka: "" }])
    ),
    "cs",
    ["Senzory (%)"]
  );
  assert.deepEqual(table.columns, ["Část grafu", "Kraj", "Podíl (%)", "Pumpy (%)"]);
  assert.deepEqual(table.rows, [
    { "Část grafu": "Senzory (%)", Kraj: "Praha", "Podíl (%)": 55.7, "Pumpy (%)": "" },
    { "Část grafu": "2", Kraj: "Praha", "Podíl (%)": "", "Pumpy (%)": 20 },
  ]);
  const csv = chartTableToCsv(table);
  assert.ok(csv.startsWith("﻿Část grafu,Kraj,Podíl (%),Pumpy (%)\n"), csv);
  // The CSV keeps one flat sheet; the web table says the first column names the part.
  assert.equal(table.byPanel, true);
  assert.equal(chartTableToWebTable(table).panels, true);
});

test("buildChartTable keeps one copy when every panel shows the same rows", () => {
  const rows = [
    { Rok: "2024", Pásmo: "0–19 let", Případy: "626", Dny: "2,2" },
    { Rok: "2025", Pásmo: "0–19 let", Případy: "643", Dny: "2,2" },
  ];
  const table = buildChartTable(
    scene(
      mark("concat_0_layer_1_marks", rows),
      mark("concat_1_layer_1_marks", [...rows].reverse())
    ),
    "cs",
    ["Případy", "Dny"]
  );
  assert.deepEqual(table.columns, ["Rok", "Pásmo", "Případy", "Dny"]);
  assert.equal(table.rows.length, 2);
  assert.equal("panels" in chartTableToWebTable(table), false);
});

test("chartTableToWebTable keeps the tooltip text: years and codes ungrouped, % in the header", () => {
  const table = buildChartTable(
    scene(
      mark("layer_0_marks", [
        { Rok: "2025", "Kód VZP": "5018789", Pacienti: `68${NBSP}109`, Podíl: `55,7${NBSP}%` },
        { Rok: "2024", "Kód VZP": "5018790", Pacienti: "−12", Podíl: "skryto (< 5)" },
        { Rok: "2023", "Kód VZP": "5018791", Pacienti: "3" },
      ])
    ),
    "cs"
  );
  assert.deepEqual(chartTableToWebTable(table), {
    columns: ["Rok", "Kód VZP", "Pacienti", "Podíl (%)"],
    numeric: [true, true, true, true],
    rows: [
      ["2023", "5018791", "3", ""],
      ["2024", "5018790", "−12", "skryto (< 5)"],
      ["2025", "5018789", `68${NBSP}109`, "55,7"],
    ],
  });
});

test("labelNumbers keeps stated values and skips ranges, open ends and names", () => {
  const values = (text: string, lang: "cs" | "en" = "cs") =>
    labelNumbers(text, lang).map((n) => n.value);
  assert.deepEqual(values("2,68 mld. Kč"), [2.68]);
  assert.deepEqual(values(`Stálé ceny 2025: 2,42 mld. (+11${NBSP}%)`), [2025, 2.42, 11]);
  assert.deepEqual(values("Orientační pásmo odhadů: 32–42 tis."), []);
  assert.deepEqual(values("Estimate span: 32k–42k", "en"), []);
  assert.deepEqual(values("60+ let"), []);
  assert.deepEqual(values("< 5"), []);
  assert.deepEqual(values("E10 diagnóza"), []);
  assert.equal(labelNumbers(`+11${NBSP}%`, "cs")[0]?.percent, true);
});

test("missingLabelNumbers checks each label at its own precision", () => {
  const table: ChartTable = {
    columns: ["Věk", "Hodnota"],
    rows: [{ Věk: "40-49", Hodnota: 2.68 }],
    shown: [{ Věk: "40-49", Hodnota: "2,68" }],
  };
  assert.deepEqual(missingLabelNumbers(["2,7 mld.", "2,68", "40 let"], table, "cs"), []);
  assert.deepEqual(missingLabelNumbers(["2,6 mld."], table, "cs"), ['2.6 in "2,6 mld."']);
});

test("collectLabelTexts reads data labels only, never axis text", () => {
  const root: SceneNode = {
    items: [
      { marktype: "text", role: "mark", items: [{ text: "2,68" }, { text: ["1", "234"] }] },
      { marktype: "text", role: "axis-label", items: [{ text: "2020" }] },
    ],
  };
  assert.deepEqual(collectLabelTexts(root), ["2,68", "1 234"]);
});

// ── Committed files ──────────────────────────────────────────────────────────────────────────────

type CsvFile = { header: string[]; rows: string[][] };

async function readCsv(file: string): Promise<CsvFile> {
  const text = await readFile(file, "utf8");
  assert.ok(text.startsWith("﻿"), `${file}: missing byte order mark for Excel`);
  const [header = "", ...lines] = text.slice(1).trimEnd().split("\n");
  return { header: splitCsvLine(header), rows: lines.map((line) => splitCsvLine(line)) };
}

function toTable({ header, rows }: CsvFile): ChartTable {
  const cell = (raw: string): ChartCell => (/^-?\d+(?:\.\d+)?$/.test(raw) ? Number(raw) : raw);
  return {
    columns: header,
    rows: rows.map((row) => Object.fromEntries(header.map((h, i) => [h, cell(row[i] ?? "")]))),
    shown: rows.map((row) => Object.fromEntries(header.map((h, i) => [h, row[i] ?? ""]))),
  };
}

/** Text of every data label in a rendered SVG: Vega writes them into text-mark groups. */
function svgLabels(svg: string): string[] {
  // Each tag becomes a space, not "": tspan lines stay apart and no fragments can join
  // into a new tag. Only ASCII runs collapse, the no-break space in "68 109" stays.
  const decode = (s: string) =>
    s
      .replace(/<[^>]+>/g, " ")
      .replace(/ {2,}/g, " ")
      .replace(/&apos;/g, "'")
      .replace(/&quot;/g, '"')
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&amp;/g, "&")
      .trim();
  return [...svg.matchAll(/<g class="mark-text role-mark[^"]*"[^>]*>(.*?)<\/g>/g)].flatMap((g) =>
    [...(g[1] ?? "").matchAll(/<text[^>]*>(.*?)<\/text>/g)].map((t) => decode(t[1] ?? ""))
  );
}

/** Tooltip titles a spec declares; a CSV header must be one of them (or the panel column). */
function tooltipTitles(node: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(node)) {
    for (const child of node) tooltipTitles(child, out);
  } else if (node && typeof node === "object") {
    for (const [key, value] of Object.entries(node)) {
      if (key === "tooltip") {
        for (const tip of Array.isArray(value) ? value : [value]) {
          const { title, field } = (tip ?? {}) as { title?: unknown; field?: unknown };
          if (typeof title === "string") out.add(title);
          else if (typeof field === "string") out.add(field);
        }
      }
      tooltipTitles(value, out);
    }
  }
  return out;
}

const specFiles = (await readdir(VIS_DIR)).filter((f) => f.endsWith(".vl.json")).sort();
const LANGS = [
  { lang: "cs", spec: "", data: "data", svg: "svg", panel: "Část grafu" },
  { lang: "en", spec: "en", data: "data/en", svg: "svg/en", panel: "Chart panel" },
] as const;

test("every chart has a CSV in both languages with the same shape", async () => {
  assert.ok(specFiles.length >= 25, "chart specs not found");
  for (const file of specFiles) {
    const id = file.replace(/\.vl\.json$/, "");
    const cs = await readCsv(path.join(VIS_DIR, "data", `${id}.csv`));
    const en = await readCsv(path.join(VIS_DIR, "data", "en", `${id}.csv`));
    assert.ok(cs.rows.length > 0, `${id}: CSV has no rows`);
    assert.equal(en.rows.length, cs.rows.length, `${id}: EN and CS CSV differ in rows`);
    assert.equal(en.header.length, cs.header.length, `${id}: EN and CS CSV differ in columns`);
    for (const row of [...cs.rows, ...en.rows]) {
      assert.equal(row.length, cs.header.length, `${id}: row width differs from header`);
    }
    for (const header of en.header) {
      assert.equal(hasCzechLeak(header), false, `${id}: Czech header "${header}" in EN CSV`);
    }
  }
});

test("CSV headers match the tooltips of the current chart specs", async () => {
  for (const { lang, spec, data, panel } of LANGS) {
    for (const file of specFiles) {
      const id = file.replace(/\.vl\.json$/, "");
      const titles = tooltipTitles(
        JSON.parse(await readFile(path.join(VIS_DIR, spec, file), "utf8"))
      );
      const { header } = await readCsv(path.join(VIS_DIR, data, `${id}.csv`));
      for (const column of header) {
        const known =
          column === panel ||
          titles.has(column) ||
          (column.endsWith(" (%)") && titles.has(column.slice(0, -4)));
        assert.ok(known, `${lang} ${id}: column "${column}" is not a tooltip; run render:charts`);
      }
    }
  }
});

test("every number printed in a chart can be found in its CSV", async () => {
  for (const { lang, data, svg } of LANGS) {
    for (const file of specFiles) {
      const id = file.replace(/\.vl\.json$/, "");
      const table = toTable(await readCsv(path.join(VIS_DIR, data, `${id}.csv`)));
      const labels = svgLabels(await readFile(path.join(VIS_DIR, svg, `${id}.svg`), "utf8"));
      assert.deepEqual(missingLabelNumbers(labels, table, lang), [], `${lang} ${id}`);
    }
  }
});

test("every chart CSV has a web table with the same rows, as the tooltips print them", async () => {
  for (const { lang, data } of LANGS) {
    for (const file of specFiles) {
      const id = file.replace(/\.vl\.json$/, "");
      const csv = await readCsv(path.join(VIS_DIR, data, `${id}.csv`));
      const web = JSON.parse(await readFile(path.join(VIS_DIR, data, `${id}.json`), "utf8")) as {
        columns: string[];
        numeric: boolean[];
        rows: string[][];
      };
      assert.deepEqual(web.columns, csv.header, `${id} (${lang}): web table columns differ`);
      assert.equal(web.numeric.length, csv.header.length, `${id} (${lang}): numeric flags`);
      assert.equal(web.rows.length, csv.rows.length, `${id} (${lang}): web table rows differ`);
      web.rows.forEach((cells, r) => {
        cells.forEach((text, c) => {
          const raw = csv.rows[r]?.[c] ?? "";
          const where = `${id} (${lang}) row ${r + 1} "${web.columns[c]}"`;
          if (!/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(raw)) {
            assert.equal(text, raw, `${where}: text differs from the CSV`);
            return;
          }
          assert.ok(web.numeric[c], `${where}: number in a column not marked numeric`);
          const shown = parseDisplayedNumber(text, lang);
          assert.ok(shown, `${where}: "${text}" is not a number`);
          assert.equal(shown.value, Number(raw), `${where}: "${text}" is not ${raw}`);
        });
      });
    }
  }
});
