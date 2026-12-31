// Every chart says in its own picture what it does not show, so a cropped screenshot keeps the
// warning. The sentence lives once, as the last subtitle line of the Vega-Lite spec; `pnpm sync:docs`
// copies it under the chart on the page, where the title of the spec is not drawn.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { chartFallbackSrcs } from "./chart-fallback-sync.ts";
import { escapeXml } from "./text-format.ts";

export const CHART_LIMIT_RE = /^(?:Graf neukazuje,? |Not shown: )/;

const MOUNT_RE =
  /(<div class="chart-mount"[^>]*>\s*<img\b[^>]*\bsrc="([^"]+)"[^>]*>\s*<\/div>)(?:\s*<p class="chart-limit">[\s\S]*?<\/p>)?/g;

interface SpecWithTitle {
  title?: { subtitle?: string | string[] };
}

/** The sentence on what a chart does not show. A chart without one must not be published. */
export function chartLimit(spec: SpecWithTitle, name: string): string {
  const last = [spec.title?.subtitle ?? []].flat().at(-1) ?? "";
  if (!CHART_LIMIT_RE.test(last)) {
    throw new Error(`${name}: the last subtitle line must say what the chart does not show`);
  }
  return last;
}

/** Writes the sentence right under every chart of a page, by the `src` of its fallback image. */
export function syncChartLimits(html: string, limits: ReadonlyMap<string, string>): string {
  return html.replace(MOUNT_RE, (whole, mount: string, src: string) => {
    const limit = limits.get(src);
    if (!limit) throw new Error(`No limit sentence for chart image: ${src}`);
    const current = /<p class="chart-limit">([\s\S]*?)<\/p>$/.exec(whole)?.[1];
    // The formatter may split the sentence into lines, which is not a change.
    if (current?.replace(/\s+/g, " ").trim() === escapeXml(limit)) return whole;
    return `${mount}<p class="chart-limit">${escapeXml(limit)}</p>`;
  });
}

/** Reads the sentence of each chart a page shows from the spec beside its SVG. */
export async function readChartLimits(
  html: string,
  pageAbsPath: string
): Promise<Map<string, string>> {
  const limits = new Map<string, string>();
  for (const src of chartFallbackSrcs(html)) {
    const svg = path.resolve(path.dirname(pageAbsPath), src);
    const spec = svg.replace(/([\\/])svg([\\/])/, "$1").replace(/\.svg$/, ".vl.json");
    limits.set(src, chartLimit(JSON.parse(await readFile(spec, "utf8")) as SpecWithTitle, src));
  }
  return limits;
}
