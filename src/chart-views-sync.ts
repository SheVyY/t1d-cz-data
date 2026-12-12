// Every chart stage starts with a Chart / Table switch, an Enlarge button and an empty, hidden table
// slot (#60). The markup sits in the page, so the controls take their place before any script runs
// and nothing jumps; `pnpm sync:docs` writes it for each chart, named after the chart's CSV link, so
// no chart misses it.
import type { PageLang } from "./meta-date-sync.ts";

const TEXT = {
  cs: {
    group: "Zobrazení",
    chart: "Graf",
    table: "Tabulka",
    zoom: "Zvětšit",
    zoomLabel: "Zvětšit graf",
  },
  en: {
    group: "View",
    chart: "Chart",
    table: "Table",
    zoom: "Enlarge",
    zoomLabel: "Enlarge chart",
  },
} as const;

// Four corner brackets: the icon reads as "full screen" without a magnifier's "search" meaning.
const ZOOM_ICON =
  `<svg class="chart-zoom-icon" viewBox="0 0 20 20" aria-hidden="true" focusable="false">` +
  `<path d="M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4" /></svg>`;

const STAGE_RE = /(<div class="chart-stage">)([\s\S]*?)(<div class="chart-mount" id="(vis-\d+)">)/g;
const DATA_LINK_RE = /<a\b[^>]*\bclass="chart-data-link"[^>]*>/;

/** Markup compared without the formatter's line breaks and indentation. */
const normalize = (html: string) =>
  html
    .replace(/\s+/g, " ")
    .replace(/\s*([<>])\s*/g, "$1")
    .trim();

/** The switch, the Enlarge button and the table slot for one chart; `name` is its short name. */
export function chartViewsMarkup(id: string, name: string, lang: PageLang): string {
  const t = TEXT[lang];
  return [
    `<div class="chart-views">`,
    `<div class="chart-view-switch" role="group" aria-label="${t.group}: ${name}">`,
    `<button type="button" class="chart-view-btn" data-chart-view="chart" aria-pressed="true">${t.chart}</button>`,
    `<button type="button" class="chart-view-btn" data-chart-view="table" aria-pressed="false" aria-controls="${id}-table">${t.table}</button>`,
    `</div>`,
    `<button type="button" class="chart-zoom-btn" data-chart-zoom="${id}" aria-haspopup="dialog" aria-label="${t.zoomLabel}: ${name}">${ZOOM_ICON}<span>${t.zoom}</span></button>`,
    `</div>`,
    `<div class="chart-table" id="${id}-table" hidden></div>`,
  ].join("\n");
}

/** The short chart name from the CSV link of the section the chart sits in. */
function chartName(html: string, from: number, id: string): string {
  const rest = html.slice(from);
  const end = rest.indexOf("</section>");
  const link = DATA_LINK_RE.exec(end < 0 ? rest : rest.slice(0, end))?.[0];
  const label = link ? /\saria-label="([^"]*)"/.exec(link)?.[1] : undefined;
  const name = label?.slice(label.indexOf(": ") + 2);
  if (!label?.includes(": ") || !name) throw new Error(`No CSV link name for chart ${id}`);
  return name;
}

/** Writes the switch and table slot between each chart stage and its mount. */
export function syncChartViews(html: string, lang: PageLang): string {
  return html.replace(
    STAGE_RE,
    (match, stage: string, between: string, mount: string, id: string, offset: number) => {
      if (between.includes("chart-stage") || between.includes("</section>")) {
        throw new Error(`Chart stage without its own mount before ${id}`);
      }
      const want = chartViewsMarkup(id, chartName(html, offset + match.length, id), lang);
      // A block that already holds this markup stays byte for byte, however the formatter split it.
      if (normalize(between) === normalize(want)) return match;
      return `${stage}\n${want}\n${mount}`;
    }
  );
}
