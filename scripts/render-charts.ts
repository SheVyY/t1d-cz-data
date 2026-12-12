// Pre-renders all portable Vega-Lite specs (`visualizations/*.vl.json`) into crisp,
// W3C-accessible standalone vector SVGs in both Czech (`visualizations/svg/*.svg`) and
// US English (`visualizations/en/*.vl.json` + `visualizations/svg/en/*.svg`) offline from data/processed/*.csv.
// Next to each SVG it writes the chart's own CSV (`visualizations/data/{,en/}*.csv`) with the
// values the tooltips show, and stops if a number printed in the chart is missing from it.
// A JSON beside each CSV holds the same rows as the tooltips print them, for the web table (#60).
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import * as vega from "vega";
import * as vegaLite from "vega-lite";
import { translateVegaLiteSpecToEn } from "../src/chart-i18n.ts";
import { escapeXml } from "../src/text-format.ts";
import { formatForRepo } from "../src/format-output.ts";
import { loadChartCatalog } from "../src/chart-catalog.ts";
import {
  buildChartTable,
  chartTableToCsv,
  chartTableToWebTable,
  collectLabelTexts,
  missingLabelNumbers,
  type ChartTable,
  type SceneNode,
} from "../src/chart-data.ts";
import { DOMAIN, GRID, paletteConfig } from "../docs/chart-palette.mjs";

const ROOT = process.cwd();
const VIS_DIR = path.join(ROOT, "visualizations");
const VIS_EN_DIR = path.join(VIS_DIR, "en");
const SVG_DIR = path.join(VIS_DIR, "svg");
const SVG_EN_DIR = path.join(SVG_DIR, "en");
const DATA_DIR = path.join(VIS_DIR, "data");
const DATA_EN_DIR = path.join(DATA_DIR, "en");

const PUBLICATION_FONT =
  "'Geist', system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const PUBLICATION_SERIF =
  "'Newsreader', 'Iowan Old Style', 'Palatino Linotype', Georgia, 'Times New Roman', serif";

const LOCALE_CS = {
  decimal: ",",
  thousands: "\u00a0",
  grouping: [3],
  currency: ["", "\u00a0Kč"] as [string, string],
};

const LOCALE_EN = {
  decimal: ".",
  thousands: ",",
  grouping: [3],
  currency: ["", "\u00a0CZK"] as [string, string],
};

type VlSpecLike = {
  title?: { text?: string; subtitle?: string | string[] };
  description?: string;
  vconcat?: Record<string, unknown>[];
  config?: Record<string, unknown>;
  [key: string]: unknown;
};

// Restrict Vega file loader strictly to local files inside this repository (zero network access).
function createLocalRepoLoader(baseDir: string): vega.Loader {
  const repoRoot = path.resolve(ROOT);
  const baseLoader = vega.loader({ mode: "file", baseURL: baseDir });
  return {
    ...baseLoader,
    load: async (uri: string) => {
      const resolved = path.resolve(baseDir, uri);
      if (!resolved.startsWith(`${repoRoot}${path.sep}`)) {
        throw new Error(`Odmítnut přístup mimo repozitář: ${resolved}`);
      }
      return readFile(resolved, "utf8");
    },
  };
}

function wrapEditorialLine(text: string, maxChars: number): string[] {
  if (text.length <= maxChars) return [text];
  // Balance 2-line wraps near midpoint (CSS `text-wrap: balance` equivalent) to avoid 1-word orphans.
  if (text.length <= maxChars * 1.85) {
    const mid = Math.ceil(text.length / 2);
    let bestIdx = -1;
    let bestDist = Infinity;
    for (let i = 0; i < text.length; i++) {
      if (text[i] !== " ") continue;
      const left = i;
      const right = text.length - i - 1;
      if (left <= maxChars && right <= maxChars && Math.abs(i - mid) < bestDist) {
        bestDist = Math.abs(i - mid);
        bestIdx = i;
      }
    }
    if (bestIdx > 0) return [text.slice(0, bestIdx), text.slice(bestIdx + 1)];
  }
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if (!cur) cur = w;
    else if (cur.length + 1 + w.length <= maxChars) cur = `${cur} ${w}`;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

function splitSubtitleAndFooter(
  subtitle: string | string[] | undefined,
  lang: "cs" | "en"
): { topLines: string[]; footerLines: string[] } {
  const rawLines = Array.isArray(subtitle) ? subtitle : subtitle ? [subtitle] : [];
  const sourceParts: string[] = [];
  const topLines: string[] = [];
  for (const raw of rawLines) {
    const parts = raw
      .split(" · ")
      .map((p) => p.trim())
      .filter((p) => p && !/^CC BY 4\.0$/i.test(p));
    const kept: string[] = [];
    for (const p of parts) {
      // Match only publisher attribution lines (never definitional lines like "ČDS center = ...").
      if (/^(ÚZIS(?:\s+ČR)?|VZP(?:\s+ČR)?|ČDS\s+ČLS\s+JEP|Czech Diabetes Society)\b/i.test(p)) {
        sourceParts.push(p);
      } else {
        kept.push(p);
      }
    }
    if (kept.length > 0) {
      for (const wrapped of wrapEditorialLine(kept.join(" · "), 86)) {
        topLines.push(wrapped);
      }
    }
  }
  const prefix = lang === "en" ? "Source: " : "Zdroj: ";
  const fullFooter = `${prefix}${sourceParts.join(" · ")} · CC BY 4.0 · data.sjednickou.cz`;
  if (fullFooter.length <= 92) {
    return { topLines, footerLines: [fullFooter] };
  }
  return {
    topLines,
    footerLines: [`${prefix}${sourceParts.join(" · ")}`, "CC BY 4.0 · data.sjednickou.cz"],
  };
}

function injectEditorialFrame(
  svg: string,
  title: string,
  desc: string,
  footerLines: string[],
  lang: "cs" | "en"
): string {
  const safeTitle = escapeXml(title);
  const safeDesc = escapeXml(desc);
  const widthMatch = svg.match(/\bwidth="(\d+(?:\.\d+)?)"/);
  const heightMatch = svg.match(/\bheight="(\d+(?:\.\d+)?)"/);
  const w = widthMatch ? Number(widthMatch[1]) : 700;
  const h = heightMatch ? Number(heightMatch[1]) : 400;
  const footerPad = footerLines.length > 1 ? 42 : 28;
  const nextH = Math.round(h + footerPad);

  let out = svg
    .replace(/\bheight="\d+(?:\.\d+)?"/, `height="${nextH}"`)
    .replace(/\bviewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/, `viewBox="0 0 $1 ${nextH}"`);
  // Vega emits the paper background rect as `<rect width="..." height="..." fill="#faf9f6"/>`
  // without `class="background"`; extend whichever form appears first to cover the footer strip.
  out = out.replace(
    /(<rect\b[^>]*?(?:\bclass="background"|\bfill="#faf9f6")[^>]*\bheight=")(\d+(?:\.\d+)?)(")|(<rect\b[^>]*\bheight=")(\d+(?:\.\d+)?)("[^>]*?(?:\bclass="background"|\bfill="#faf9f6")[^>]*\/?>)/,
    (_m, p1, _h1, p3, p4, _h2, p6) => (p1 ? `${p1}${nextH}${p3}` : `${p4}${nextH}${p6}`)
  );

  const openEnd = out.indexOf(">");
  if (openEnd === -1) return out;
  const openTag = out.slice(0, openEnd);
  const withAttrs = openTag.includes('role="img"')
    ? openTag
    : `${openTag} xml:lang="${lang}" role="img" aria-label="${safeTitle}"`;
  const styleTag = "<style>text{font-variant-numeric:tabular-nums;}</style>";
  const topBar = `<rect x="0" y="0" width="${w}" height="3" fill="#0f766e" aria-hidden="true"/>`;
  const ruleY = Math.round(h + 2);
  const textEls = footerLines
    .map(
      (line, idx) =>
        `<text x="18" y="${ruleY + 17 + idx * 14}" font-family="${escapeXml(PUBLICATION_FONT)}" font-size="10" fill="#5d6470">${escapeXml(line)}</text>`
    )
    .join("");
  const footerGroup = `<g class="editorial-footer"><line x1="18" y1="${ruleY}" x2="${Math.max(36, Math.round(w - 18))}" y2="${ruleY}" stroke="#e4e1d8" stroke-width="1"/>${textEls}</g>`;

  const body = out.slice(openEnd + 1);
  const closeIdx = body.lastIndexOf("</svg>");
  if (closeIdx === -1) return out;
  return `${withAttrs}><title>${safeTitle}</title><desc>${safeDesc}</desc>${styleTag}${body.slice(0, closeIdx)}${topBar}${footerGroup}</svg>`;
}

async function renderSpecToSvg(
  file: string,
  fixedWidth: number,
  vlSpec: VlSpecLike,
  loader: vega.Loader,
  lang: "cs" | "en"
): Promise<{ svg: string; table: ChartTable; missing: string[] }> {
  vega.formatLocale(lang === "en" ? LOCALE_EN : LOCALE_CS);

  // Publication width, warm paper background, and unified typography so standalone SVGs
  // stay compact (<= 880 px), untruncated, and legible in light/dark themes and print.
  const baseConfig = (vlSpec.config ?? {}) as Record<string, unknown>;
  const { topLines, footerLines } = splitSubtitleAndFooter(vlSpec.title?.subtitle, lang);
  const wrappedTitleText = vlSpec.title?.text
    ? wrapEditorialLine(vlSpec.title.text, 62)
    : undefined;
  // Only the figure's own heading is serif; panel titles inside the chart follow config.title (sans).
  const renderTitle = vlSpec.title
    ? {
        ...vlSpec.title,
        font: PUBLICATION_SERIF,
        fontSize: 15,
        lineHeight: 20,
        text:
          wrappedTitleText && wrappedTitleText.length === 1
            ? wrappedTitleText[0]
            : wrappedTitleText,
        subtitle: topLines.length > 0 ? topLines : undefined,
      }
    : undefined;
  const renderSpec: Record<string, unknown> = {
    ...vlSpec,
    ...(renderTitle ? { title: renderTitle } : {}),
    padding: { left: 18, top: 22, right: 24, bottom: 14 },
    background: "#faf9f6",
    config: {
      // Palette defaults first: a spec that names its own colours still wins.
      ...paletteConfig(false),
      ...baseConfig,
      font: PUBLICATION_FONT,
      title: {
        font: PUBLICATION_FONT,
        fontSize: 12.5,
        fontWeight: 600,
        color: "#111827",
        subtitleFont: PUBLICATION_FONT,
        subtitleFontSize: 11.5,
        subtitleColor: "#4b5563",
        subtitlePadding: 9,
        subtitleLineHeight: 16,
        limit: 0,
        offset: 14,
      },
      legend: {
        labelFontSize: 11.5,
        labelColor: "#1f2937",
        labelLimit: 320,
        titleLimit: 320,
        symbolSize: 220,
        symbolStrokeWidth: 2.5,
        padding: 4,
      },
      axis: {
        ...((baseConfig.axis as Record<string, unknown>) ?? {}),
        domainColor: DOMAIN.light,
        tickColor: DOMAIN.light,
        gridColor: GRID.light,
        labelColor: "#374151",
        titleColor: "#1f2937",
        labelFontSize: 11.2,
        labelLimit: 260,
        titleFontSize: 11.5,
        titleFontWeight: 500,
        titlePadding: 10,
      },
      axisY: {
        ...((baseConfig.axisY as Record<string, unknown>) ?? {}),
        domain: false,
        ticks: false,
        labelPadding: 8,
        labelLimit: 260,
      },
      axisBand: {
        ...((baseConfig.axisBand as Record<string, unknown>) ?? {}),
        labelLimit: 260,
      },
    },
  };
  if (Array.isArray(vlSpec.vconcat)) {
    renderSpec.vconcat = vlSpec.vconcat.map((panel) => ({ ...panel, width: fixedWidth }));
  } else {
    renderSpec.width = fixedWidth;
  }

  const compiled = vegaLite.compile(renderSpec as unknown as vegaLite.TopLevelSpec);
  const runtime = vega.parse(compiled.spec);
  const view = new vega.View(runtime, { renderer: "none", loader });
  const rawSvg = await view.toSVG();
  // The scene now holds the formatted tooltips and labels exactly as drawn.
  const scene = (view.scenegraph() as unknown as { root: SceneNode }).root;
  const panelTitles = (vlSpec.vconcat ?? []).map((panel) => panelName(panel as PanelSpec));
  const table = buildChartTable(scene, lang, panelTitles);
  const missing = missingLabelNumbers(collectLabelTexts(scene), table, lang);
  view.finalize();

  const titleText = vlSpec.title?.text ?? file;
  const descText =
    vlSpec.description ??
    (Array.isArray(vlSpec.title?.subtitle)
      ? vlSpec.title.subtitle.join(" ")
      : vlSpec.title?.subtitle) ??
    titleText;
  const svg = injectEditorialFrame(rawSvg, titleText, descText, footerLines, lang);
  return { svg, table, missing: missing.map((m) => `${file} (${lang}): ${m}`) };
}

type PanelSpec = {
  title?: unknown;
  encoding?: AxisEncoding;
  layer?: { encoding?: AxisEncoding }[];
};
type AxisEncoding = { y?: { title?: unknown } };

/** A panel without its own title is named by its y-axis title, so the CSV says "Pumpa + rtCGM (%)"
 * instead of a bare panel number. The number stays only when neither exists. */
function panelName(panel: PanelSpec): string | undefined {
  const own = titleText(panel.title);
  if (own) return own;
  const encodings = [panel.encoding, ...(panel.layer ?? []).map((l) => l.encoding)];
  for (const encoding of encodings) {
    const axis = titleText(encoding?.y?.title);
    if (axis) return axis;
  }
  return undefined;
}

function titleText(title: unknown): string | undefined {
  if (typeof title === "string") return title || undefined;
  const text = (title as { text?: unknown } | null | undefined)?.text;
  return typeof text === "string" ? text : Array.isArray(text) ? text.join(" ") : undefined;
}

async function writeWebTable(filePath: string, table: ChartTable): Promise<void> {
  await writeFile(
    filePath,
    await formatForRepo(JSON.stringify(chartTableToWebTable(table)), filePath)
  );
}

async function main() {
  await mkdir(SVG_DIR, { recursive: true });
  await mkdir(VIS_EN_DIR, { recursive: true });
  await mkdir(SVG_EN_DIR, { recursive: true });
  await mkdir(DATA_EN_DIR, { recursive: true });
  const files = (await readdir(VIS_DIR)).filter((f) => f.endsWith(".vl.json")).sort();
  // Widths come from the chart catalog; a spec missing there is an error, not a silent default.
  const catalog = await loadChartCatalog(ROOT);
  const widthOf = new Map(catalog.charts.map((c) => [`${c.file}.vl.json`, c.svgWidth]));
  const missing = files.filter((f) => !widthOf.has(f));
  if (missing.length) {
    throw new Error(`${missing.join(", ")}: not in visualizations/charts.json`);
  }
  const csLoader = createLocalRepoLoader(VIS_DIR);
  const enLoader = createLocalRepoLoader(VIS_EN_DIR);
  // Every chart is rendered before failing, so one run lists all label/CSV mismatches.
  const mismatches: string[] = [];

  for (const file of files) {
    const width = widthOf.get(file)!;
    const raw = await readFile(path.join(VIS_DIR, file), "utf8");
    const csSpec = JSON.parse(raw) as VlSpecLike;

    const cs = await renderSpecToSvg(file, width, csSpec, csLoader, "cs");
    const id = file.replace(/\.vl\.json$/, "");
    const outName = `${id}.svg`;
    await writeFile(path.join(SVG_DIR, outName), `${cs.svg}\n`);
    await writeFile(path.join(DATA_DIR, `${id}.csv`), chartTableToCsv(cs.table));
    await writeWebTable(path.join(DATA_DIR, `${id}.json`), cs.table);
    mismatches.push(...cs.missing);

    const enSpec = translateVegaLiteSpecToEn(file, csSpec) as VlSpecLike;
    const enSpecPath = path.join(VIS_EN_DIR, file);
    await writeFile(enSpecPath, await formatForRepo(JSON.stringify(enSpec, null, 2), enSpecPath));
    const en = await renderSpecToSvg(file, width, enSpec, enLoader, "en");
    await writeFile(path.join(SVG_EN_DIR, outName), `${en.svg}\n`);
    await writeFile(path.join(DATA_EN_DIR, `${id}.csv`), chartTableToCsv(en.table));
    await writeWebTable(path.join(DATA_EN_DIR, `${id}.json`), en.table);
    mismatches.push(...en.missing);

    console.log(
      `[render] ${file} -> svg/${outName} (${(cs.svg.length / 1024).toFixed(1)} KB) + en/${outName} (${(en.svg.length / 1024).toFixed(1)} KB) + data/${id}.csv (${cs.table.rows.length} rows)`
    );
  }
  if (mismatches.length) {
    throw new Error(
      `Numbers printed in a chart are missing from its CSV:\n${mismatches.join("\n")}`
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
