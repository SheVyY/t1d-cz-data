// One catalog of charts (visualizations/charts.json). The README table, the tab labels on the web
// and the SVG widths are generated from it, so the list of charts cannot drift between places.
// Source datasets are read from each Vega-Lite spec instead of being typed in twice.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { DATA_PORTAL_URL } from "./portal-constants.ts";

export const CHART_CATALOG_PATH = "visualizations/charts.json";
export const README_AUTO_START = "<!-- AUTO:CHARTS:START -->";
export const README_AUTO_END = "<!-- AUTO:CHARTS:END -->";

const TopicSchema = z
  .object({
    id: z.string().regex(/^[a-z]+$/),
    cs: z.string().min(1),
    en: z.string().min(1),
  })
  .strict();

const ChartSchema = z
  .object({
    // The number prefix is the chart's permanent id: links and citations point to these names.
    file: z.string().regex(/^\d{2}-[a-z0-9-]+$/),
    topic: z.string(),
    name: z.string().min(1),
    form: z.string().min(1),
    why: z.string().min(1),
    featured: z.boolean(),
    status: z.enum(["web", "svg"]),
    svgWidth: z.number().int().min(320).max(880),
  })
  .strict();

// A dataset with no chart is listed with a reason: either it has its own page (a table fits it
// better) or a chart is still to come. tests/web/chart-coverage.test.ts checks the list.
const resourceName = z.string().regex(/^[a-z0-9-]+$/);
const WithoutChartSchema = z.discriminatedUnion("status", [
  z
    .object({
      resource: resourceName,
      status: z.literal("page"),
      page: z.string().regex(/^[a-z-]+\.html$/),
      reason: z.string().min(1),
    })
    .strict(),
  z
    .object({ resource: resourceName, status: z.literal("planned"), reason: z.string().min(1) })
    .strict(),
]);

export const ChartCatalogSchema = z
  .object({
    $comment: z.string().optional(),
    topics: z.array(TopicSchema).min(1),
    charts: z.array(ChartSchema).min(1),
    withoutChart: z.array(WithoutChartSchema).default([]),
  })
  .strict()
  .superRefine((catalog, ctx) => {
    const fail = (message: string) => ctx.addIssue({ code: "custom", message });
    const topicOrder = new Map<string, number>();
    for (const [i, topic] of catalog.topics.entries()) {
      if (topicOrder.has(topic.id)) fail(`duplicate topic "${topic.id}"`);
      topicOrder.set(topic.id, i);
    }
    const files = new Set<string>();
    const numbers = new Set<string>();
    let lastTopic = -1;
    for (const chart of catalog.charts) {
      const order = topicOrder.get(chart.topic);
      if (order === undefined) fail(`${chart.file}: unknown topic "${chart.topic}"`);
      // Web sections and README groups follow the catalog order, so one topic stays in one block.
      else if (order < lastTopic) fail(`${chart.file}: topic "${chart.topic}" is out of order`);
      else lastTopic = order;
      if (files.has(chart.file)) fail(`duplicate chart "${chart.file}"`);
      files.add(chart.file);
      const num = chart.file.slice(0, 2);
      if (numbers.has(num)) fail(`chart number ${num} is used twice`);
      numbers.add(num);
      if (chart.featured && chart.status !== "web") fail(`${chart.file}: featured but not on web`);
    }
    const listed = new Set<string>();
    for (const entry of catalog.withoutChart) {
      if (listed.has(entry.resource)) fail(`dataset "${entry.resource}" is listed twice`);
      listed.add(entry.resource);
    }
  });

export type ChartCatalog = z.infer<typeof ChartCatalogSchema>;
export type ChartEntry = ChartCatalog["charts"][number];
export type ChartLang = "cs" | "en";

export function parseChartCatalog(raw: unknown): ChartCatalog {
  return ChartCatalogSchema.parse(raw);
}

export async function loadChartCatalog(rootDir: string): Promise<ChartCatalog> {
  return parseChartCatalog(
    JSON.parse(await readFile(path.join(rootDir, CHART_CATALOG_PATH), "utf8"))
  );
}

/** Charts shown on the web, in page order (Obr. 1, 2, …). */
export function webCharts(catalog: ChartCatalog): ChartEntry[] {
  return catalog.charts.filter((c) => c.status === "web");
}

/** Every `url` a Vega-Lite spec loads (CSV, JSON, GeoJSON), in first-use order. */
export function collectSpecDataUrls(spec: unknown): string[] {
  const urls = new Set<string>();
  const walk = (node: unknown): void => {
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
    } else if (node && typeof node === "object") {
      for (const [key, value] of Object.entries(node)) {
        if (key === "url" && typeof value === "string") urls.add(value);
        else walk(value);
      }
    }
  };
  walk(spec);
  return [...urls];
}

/** Chart file stem → the URLs its Czech spec loads (relative to visualizations/). */
export async function loadChartDataUrls(
  rootDir: string,
  catalog: ChartCatalog
): Promise<Map<string, string[]>> {
  const dataByFile = new Map<string, string[]>();
  for (const chart of catalog.charts) {
    const specPath = path.join(rootDir, "visualizations", `${chart.file}.vl.json`);
    dataByFile.set(chart.file, collectSpecDataUrls(JSON.parse(await readFile(specPath, "utf8"))));
  }
  return dataByFile;
}

// Backslashes first: a trailing "\\" would otherwise eat the escape added to the next "|".
const cell = (text: string): string =>
  text
    .replace(/\\/g, "\\\\")
    .replace(/\|/g, "\\|")
    .replace(/\s*\n\s*/g, " ");

function renderChartRow(chart: ChartEntry, dataUrls: readonly string[]): string {
  const name = chart.status === "svg" ? `${chart.name} _(jen SVG, na webu není)_` : chart.name;
  const data = dataUrls.length
    ? dataUrls.map((url) => `[\`${path.posix.basename(url)}\`](${url})`).join(", ")
    : "–";
  const files = [
    `[CZ](./svg/${chart.file}.svg)`,
    `[EN](./svg/en/${chart.file}.svg)`,
    `[Vega-Lite](./${chart.file}.vl.json)`,
  ].join(" · ");
  const form = `**${chart.form}.** ${chart.why}`;
  return `| ${chart.file.slice(0, 2)} | ${cell(name)} | ${cell(form)} | ${data} | ${files} |`;
}

/**
 * The README table grouped by topic, in the catalog (= web) order.
 * `dataByFile` maps each chart file stem to the URLs its spec loads.
 */
export function renderChartsReadmeBlock(
  catalog: ChartCatalog,
  dataByFile: ReadonlyMap<string, readonly string[]>
): string {
  const parts: string[] = [];
  for (const topic of catalog.topics) {
    const charts = catalog.charts.filter((c) => c.topic === topic.id);
    if (!charts.length) continue;
    parts.push(
      `### ${topic.cs} (${charts.length})`,
      "",
      "| # | Graf | Forma a proč | Data | Soubory |",
      "| --- | --- | --- | --- | --- |",
      ...charts.map((c) => renderChartRow(c, dataByFile.get(c.file) ?? [])),
      ""
    );
  }
  parts.push(...renderWithoutChart(catalog.withoutChart));
  return parts.join("\n").trimEnd();
}

const datasetLink = (resource: string): string =>
  `[\`${resource}.csv\`](../data/processed/${resource}.csv)`;

const table = (title: string, header: string, rows: string[]): string[] =>
  rows.length
    ? [`#### ${title} (${rows.length})`, "", header, header.replace(/[^|]+/g, " --- "), ...rows, ""]
    : [];

/** The datasets without a chart, so contributors see what is still open and why. */
function renderWithoutChart(entries: ChartCatalog["withoutChart"]): string[] {
  if (!entries.length) return [];
  const pages = entries.flatMap((e) =>
    e.status === "page"
      ? [
          `| ${datasetLink(e.resource)} | [${e.page}](${DATA_PORTAL_URL}/docs/${e.page}) | ${cell(e.reason)} |`,
        ]
      : []
  );
  const planned = entries.flatMap((e) =>
    e.status === "planned" ? [`| ${datasetLink(e.resource)} | ${cell(e.reason)} |`] : []
  );
  return [
    `### Datové sady bez grafu (${entries.length})`,
    "",
    "Každá datová sada má graf, nebo je tady s důvodem. Hlídá to `tests/web/chart-coverage.test.ts`, takže nová sada nezůstane bez grafu omylem.",
    "",
    ...table("Mají vlastní stránku", "| Datová sada | Stránka | Proč bez grafu |", pages),
    ...table("Graf se chystá", "| Datová sada | Co má graf ukázat |", planned),
  ];
}

/** Replaces the text between two markers; both must exist once, in order. */
export function replaceAutoBlock(content: string, start: string, end: string, inner: string) {
  const s = content.indexOf(start);
  const e = content.indexOf(end);
  if (s < 0 || e < s || content.indexOf(start, s + 1) >= 0) {
    throw new Error(`markers ${start} … ${end} missing or repeated`);
  }
  return `${content.slice(0, s + start.length)}\n\n${inner}\n\n${content.slice(e)}`;
}

const escapeHtml = (text: string): string =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const TAB_RE =
  /(<button\b[^>]*class="chart-tab"[^>]*data-chart-group="([^"]+)"[^>]*>\s*)([^<]*?)(\s*<\/button>)/g;

/**
 * Rewrites the chart tab labels: topic tabs take their name from the catalog, every tab takes
 * its count from the charts shown on the web. Featured and "all" keep their own wording.
 */
export function syncChartTabLabels(html: string, catalog: ChartCatalog, lang: ChartLang): string {
  const shown = webCharts(catalog);
  const seen = new Set<string>();
  const next = html.replace(TAB_RE, (_m, open: string, group: string, label: string, close) => {
    seen.add(group);
    if (group === "all" || group === "featured") {
      const count = group === "all" ? shown.length : shown.filter((c) => c.featured).length;
      if (!/\(\d+\)/.test(label)) throw new Error(`tab "${group}" has no (N) count`);
      return `${open}${label.replace(/\(\d+\)/, `(${count})`)}${close}`;
    }
    const topic = catalog.topics.find((t) => t.id === group);
    if (!topic) throw new Error(`tab "${group}" is not a catalog topic`);
    const count = shown.filter((c) => c.topic === group).length;
    return `${open}${escapeHtml(topic[lang])} (${count})${close}`;
  });
  for (const topic of catalog.topics) {
    const hasWebCharts = shown.some((c) => c.topic === topic.id);
    if (hasWebCharts && !seen.has(topic.id)) throw new Error(`no tab for topic "${topic.id}"`);
  }
  return next;
}
