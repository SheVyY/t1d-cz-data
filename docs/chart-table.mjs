// Table view of each chart (#60): the same rows the chart shows, as its tooltips print them.
// The rows live in a JSON beside the chart's CSV and load only when someone opens the table.

const TEXT = {
  cs: {
    loading: "Načítám tabulku…",
    failed: "Tabulku se nepodařilo načíst. Stejná čísla jsou v souboru CSV.",
    csv: "Stáhnout CSV",
    region: "Tabulka",
  },
  en: {
    loading: "Loading the table…",
    failed: "The table could not load. The same numbers are in the CSV file.",
    csv: "Download CSV",
    region: "Table",
  },
};

/** The web table sits beside the chart CSV under the same name. */
export function webTableUrl(csvHref) {
  return String(csvHref).replace(/\.csv$/, ".json");
}

/** A wrapped heading never breaks "100 000" between its digit groups or "100 tis." before the unit. */
function keepDigitGroups(text) {
  return String(text).replace(/(\d) (?=\d{3}(?!\d)|(?:tis|mil|mld)\.|Kč)/g, "$1\u00a0");
}

function cell(tag, text, numeric) {
  const node = document.createElement(tag);
  if (tag === "th") {
    // A table cell ignores max-width, an inline block does not: long labels wrap at a set width
    // instead of the table squeezing them into tall columns or stretching one column wide.
    const label = document.createElement("span");
    label.className = "chart-table-label";
    label.textContent = keepDigitGroups(text);
    node.appendChild(label);
  } else {
    node.textContent = text;
  }
  if (numeric) node.className = "num";
  return node;
}

/** One table. A chart part's table shows its name above it; a whole chart's name is in the region. */
function tableNode({ columns, numeric, rows }, caption, visible) {
  const table = document.createElement("table");
  const cap = document.createElement("caption");
  if (visible) {
    // The span keeps a long part name inside the frame while a wide table scrolls under it.
    cap.className = "chart-table-caption";
    const label = document.createElement("span");
    label.textContent = keepDigitGroups(caption);
    cap.appendChild(label);
  } else {
    cap.className = "sr-only";
    cap.textContent = caption;
  }
  const head = document.createElement("thead");
  const headRow = document.createElement("tr");
  columns.forEach((name, i) => {
    const th = cell("th", name, numeric[i]);
    th.setAttribute("scope", "col");
    headRow.appendChild(th);
  });
  head.appendChild(headRow);

  const body = document.createElement("tbody");
  for (const row of rows) {
    const tr = document.createElement("tr");
    row.forEach((text, i) => {
      const node = cell(i === 0 ? "th" : "td", text, numeric[i]);
      if (i === 0) node.setAttribute("scope", "row");
      tr.appendChild(node);
    });
    body.appendChild(tr);
  }
  table.append(cap, head, body);
  return table;
}

/**
 * A chart drawn in parts (cases above, share below) gives each part its own table with only the
 * columns that part fills, instead of one wide table repeating the part name on every row.
 */
function panelTables(data) {
  const parts = new Map();
  for (const row of data.rows) parts.set(row[0], [...(parts.get(row[0]) ?? []), row]);
  return [...parts].map(([name, rows]) => {
    const keep = data.columns
      .map((_, i) => i)
      .filter((i) => i > 0 && rows.some((row) => row[i] !== ""));
    return {
      name,
      columns: keep.map((i) => data.columns[i]),
      numeric: keep.map((i) => data.numeric[i]),
      rows: rows.map((row) => keep.map((i) => row[i])),
    };
  });
}

/**
 * The table in a labelled scroll region: long and wide tables scroll inside it while the header
 * row stays in view. The first column names the row, numbers align right.
 */
export function renderWebTable(data, { caption, isEn = false }) {
  const t = TEXT[isEn ? "en" : "cs"];
  const region = document.createElement("div");
  region.className = "chart-table-scroll";
  // Keyboard users reach the region with Tab and scroll it with the arrow keys.
  region.setAttribute("tabindex", "0");
  region.setAttribute("role", "region");
  region.setAttribute("aria-label", `${t.region}: ${caption}`);
  if (data.panels) {
    for (const part of panelTables(data)) region.appendChild(tableNode(part, part.name, true));
  } else {
    region.appendChild(tableNode(data, caption, false));
  }
  return region;
}

function failureNote(csvHref, t) {
  const note = document.createElement("p");
  note.className = "chart-table-note";
  note.textContent = `${t.failed} `;
  if (csvHref) {
    const link = document.createElement("a");
    link.setAttribute("href", csvHref);
    link.setAttribute("download", "");
    link.textContent = t.csv;
    note.appendChild(link);
  }
  return note;
}

async function defaultFetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

/**
 * Wires the Graf / Tabulka switch on every chart stage under `root`. A failed load says so and
 * offers the CSV; the next open tries again. `onChartShown` lets the page redraw a chart whose
 * width changed while the table was showing.
 */
export function initChartTables(
  root,
  { isEn = false, fetchJson = defaultFetchJson, onChartShown = () => {} } = {}
) {
  const t = TEXT[isEn ? "en" : "cs"];
  for (const stage of root.querySelectorAll(".chart-stage")) {
    const buttons = stage.querySelectorAll(".chart-view-btn");
    const panel = stage.querySelector(".chart-table");
    const section = stage.closest(".chart-section");
    const csvHref = section?.querySelector(".chart-data-link")?.getAttribute("href") || "";
    if (!buttons.length || !panel || !csvHref) continue;
    const caption = section?.querySelector("h2")?.textContent?.replace(/\s+/g, " ").trim() || "";
    let loading = null;

    const load = () => {
      if (loading) return loading;
      panel.replaceChildren(cell("p", t.loading, false));
      loading = fetchJson(webTableUrl(csvHref))
        .then((data) => panel.replaceChildren(renderWebTable(data, { caption, isEn })))
        .catch((err) => {
          loading = null;
          panel.replaceChildren(failureNote(csvHref, t));
          console.error(err);
        });
      return loading;
    };

    const show = (view) => {
      stage.setAttribute("data-view", view);
      for (const btn of buttons) {
        btn.setAttribute("aria-pressed", String(btn.getAttribute("data-chart-view") === view));
      }
      panel.hidden = view !== "table";
      if (view === "table") return load();
      onChartShown(stage);
      return Promise.resolve();
    };

    for (const btn of buttons) {
      btn.addEventListener("click", () => show(btn.getAttribute("data-chart-view") || "chart"));
    }
  }
}
