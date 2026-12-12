// The table view under each chart (#60): markup a screen reader can walk, one fetch per chart,
// and a way to the CSV when the table cannot load.
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { initChartTables, renderWebTable, webTableUrl } from "../../docs/chart-table.mjs";
import { el, FakeNode, installGlobals } from "./fake-dom.ts";

let restore: () => void = () => {};
beforeEach(() => {
  restore = installGlobals();
});
afterEach(() => restore());

const TABLE = {
  columns: ["Kraj", "Podíl (%)", "Poznámka"],
  numeric: [false, true, false],
  rows: [
    ["Praha", "54,9", ""],
    ["Brno", "skryto (< 5)", "odhad"],
  ],
};

const flush = () => new Promise((resolve) => setImmediate(resolve));

test("webTableUrl swaps only the .csv ending, in both languages", () => {
  assert.equal(
    webTableUrl("../visualizations/data/06-transition-14-25.csv"),
    "../visualizations/data/06-transition-14-25.json"
  );
  assert.equal(
    webTableUrl("../../visualizations/data/en/csv-guide.csv"),
    "../../visualizations/data/en/csv-guide.json"
  );
});

test("renderWebTable labels the scroll region and keeps every cell as written", () => {
  const region = renderWebTable(TABLE, { caption: "Pumpy podle krajů" }) as FakeNode;
  assert.equal(region.getAttribute("role"), "region");
  assert.equal(region.getAttribute("tabindex"), "0");
  assert.equal(region.getAttribute("aria-label"), "Tabulka: Pumpy podle krajů");

  const caption = region.querySelector("caption");
  assert.equal(caption?.textContent, "Pumpy podle krajů");
  assert.equal(caption?.className, "sr-only");

  const head = region.querySelector("thead")!.querySelectorAll("th");
  assert.deepEqual(
    head.map((th) => [th.textContent, th.getAttribute("scope"), th.className]),
    [
      ["Kraj", "col", ""],
      ["Podíl (%)", "col", "num"],
      ["Poznámka", "col", ""],
    ]
  );

  const rows = region.querySelector("tbody")!.querySelectorAll("tr");
  assert.equal(rows.length, 2);
  const [rowHead, share, note] = rows[1]!.children;
  assert.deepEqual(
    [rowHead!.tagName, rowHead!.getAttribute("scope"), rowHead!.textContent],
    ["th", "row", "Brno"]
  );
  assert.deepEqual(
    [share!.tagName, share!.className, share!.textContent],
    ["td", "num", "skryto (< 5)"]
  );
  assert.deepEqual([note!.tagName, note!.className, note!.textContent], ["td", "", "odhad"]);
  assert.equal(rows[0]!.children[2]!.textContent, "", "an empty cell stays empty");
});

test("renderWebTable names the region in English on the English page", () => {
  const region = renderWebTable(TABLE, { caption: "Pumps by region", isEn: true }) as FakeNode;
  assert.equal(region.getAttribute("aria-label"), "Table: Pumps by region");
});

test("a chart in parts gets one headed table per part with only the columns it fills", () => {
  const region = renderWebTable(
    {
      columns: ["Část grafu", "Rok", "Případy", "Na 100 tis."],
      numeric: [false, true, true, true],
      rows: [
        ["Nové případy", "2024", "626", ""],
        ["Nové případy", "2025", "643", ""],
        ["Počet na 100 000 obyvatel", "2025", "", "2,2"],
      ],
      panels: true,
    },
    { caption: "Hospitalizace" }
  ) as FakeNode;
  assert.equal(region.getAttribute("aria-label"), "Tabulka: Hospitalizace");
  const tables = region.querySelectorAll("table");
  assert.equal(tables.length, 2, "one table per part, inside one scroll region");
  assert.deepEqual(
    tables.map((table) => {
      const caption = table.querySelector("caption")!;
      return [
        caption.className,
        caption.textContent,
        table
          .querySelector("thead")!
          .querySelectorAll("th")
          .map((th) => th.textContent),
        table.querySelectorAll("tr").length - 1,
      ];
    }),
    [
      ["chart-table-caption", "Nové případy", ["Rok", "Případy"], 2],
      ["chart-table-caption", "Počet na 100\u00a0000 obyvatel", ["Rok", "Na 100\u00a0tis."], 1],
    ]
  );
  const [year, share] = tables[1]!.querySelector("tbody")!.querySelectorAll("tr")[0]!.children;
  assert.deepEqual(
    [year!.tagName, year!.getAttribute("scope"), year!.textContent],
    ["th", "row", "2025"]
  );
  assert.deepEqual([share!.className, share!.textContent], ["num", "2,2"]);
});

function chartSection(): {
  section: FakeNode;
  stage: FakeNode;
  panel: FakeNode;
  chartBtn: FakeNode;
  tableBtn: FakeNode;
} {
  const title = el("h2");
  title.textContent = "Pumpy\n   podle krajů";
  const chartBtn = el("button", {
    class: "chart-view-btn",
    "data-chart-view": "chart",
    "aria-pressed": "true",
  });
  const tableBtn = el("button", {
    class: "chart-view-btn",
    "data-chart-view": "table",
    "aria-pressed": "false",
  });
  const panel = el("div", { class: "chart-table" });
  panel.hidden = true;
  const stage = el("div", { class: "chart-stage" }, [
    el("div", { class: "chart-views" }, [chartBtn, tableBtn]),
    panel,
    el("div", { class: "chart-mount" }),
  ]);
  const footer = el("div", { class: "chart-footer" }, [
    el("a", { class: "chart-data-link", href: "../visualizations/data/02-x.csv" }),
  ]);
  const section = el("section", { class: "chart-section" }, [title, stage, footer]);
  return { section, stage, panel, chartBtn, tableBtn };
}

test("the table loads once on first open and the switch says which view is on", async () => {
  const { section, stage, panel, chartBtn, tableBtn } = chartSection();
  const urls: string[] = [];
  let shown = 0;
  initChartTables(el("main", {}, [section]), {
    fetchJson: async (url) => (urls.push(url), TABLE),
    onChartShown: () => shown++,
  });

  tableBtn.click();
  assert.equal(stage.getAttribute("data-view"), "table");
  assert.equal(panel.hidden, false);
  assert.equal(tableBtn.getAttribute("aria-pressed"), "true");
  assert.equal(chartBtn.getAttribute("aria-pressed"), "false");
  await flush();
  assert.deepEqual(urls, ["../visualizations/data/02-x.json"]);
  assert.equal(panel.querySelector("caption")?.textContent, "Pumpy podle krajů");

  chartBtn.click();
  assert.equal(stage.getAttribute("data-view"), "chart");
  assert.equal(panel.hidden, true);
  assert.equal(shown, 1, "the page may redraw the chart that was hidden");

  tableBtn.click();
  await flush();
  assert.equal(urls.length, 1, "a second open reuses the table");
  assert.ok(panel.querySelector("table"));
});

test("a failed load points to the CSV and the next open tries again", async () => {
  const { section, panel, chartBtn, tableBtn } = chartSection();
  let calls = 0;
  const quiet = console.error;
  console.error = () => {};
  try {
    initChartTables(el("main", {}, [section]), {
      fetchJson: async () => {
        calls++;
        if (calls === 1) throw new Error("HTTP 503");
        return TABLE;
      },
    });
    tableBtn.click();
    await flush();
    const note = panel.querySelector(".chart-table-note");
    assert.match(note?.textContent ?? "", /nepodařilo načíst/);
    const link = note?.querySelector("a");
    assert.equal(link?.getAttribute("href"), "../visualizations/data/02-x.csv");
    assert.equal(link?.getAttribute("download"), "");

    chartBtn.click();
    tableBtn.click();
    await flush();
    assert.equal(calls, 2);
    assert.ok(panel.querySelector("table"));
  } finally {
    console.error = quiet;
  }
});

test("a stage without a switch, a table slot or a CSV link is left alone", () => {
  const { section, stage, tableBtn } = chartSection();
  section.querySelector(".chart-data-link")!.attrs.delete("href");
  let calls = 0;
  initChartTables(el("main", {}, [section]), { fetchJson: async () => (calls++, TABLE) });
  tableBtn.click();
  assert.equal(stage.getAttribute("data-view"), null);
  assert.equal(calls, 0);
});
