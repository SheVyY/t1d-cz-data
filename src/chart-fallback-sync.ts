// The pre-rendered chart images (`img.chart-fallback`) carry the size of their SVG, so the browser
// keeps their place before the file arrives, and load lazily, so charts in closed tabs cost nothing
// on the first visit. `pnpm sync:docs` copies the size from each SVG after `pnpm render:charts`.
import { readFile } from "node:fs/promises";
import path from "node:path";

export interface ImageSize {
  width: number;
  height: number;
}

const FALLBACK_IMG_RE = /<img\b[^>]*\bclass="chart-fallback"[^>]*>/g;
const MANAGED_ATTR_RE = /\s+(?:width|height|loading|decoding)="[^"]*"/g;

function attr(tag: string, name: string): string | null {
  const m = new RegExp(`\\s${name}="([^"]*)"`).exec(tag);
  return m ? (m[1] ?? null) : null;
}

/** Intrinsic size of an SVG file: its width and height attributes, else its viewBox. */
export function svgSize(svg: string): ImageSize {
  const tag = /<svg\b[^>]*>/.exec(svg)?.[0] ?? "";
  const width = Number(attr(tag, "width"));
  const height = Number(attr(tag, "height"));
  if (width > 0 && height > 0) return { width: Math.round(width), height: Math.round(height) };
  const box = (attr(tag, "viewBox") ?? "")
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  const [, , boxW = 0, boxH = 0] = box;
  if (box.length === 4 && boxW > 0 && boxH > 0) {
    return { width: Math.round(boxW), height: Math.round(boxH) };
  }
  throw new Error("SVG has neither width/height nor a viewBox");
}

/** The `src` of every chart fallback image in a page, in document order. */
export function chartFallbackSrcs(html: string): string[] {
  return [...html.matchAll(FALLBACK_IMG_RE)].map((m) => attr(m[0], "src") ?? "");
}

/** Writes width, height, loading="lazy" and decoding="async" into every chart fallback image. */
export function syncChartFallbacks(html: string, sizes: ReadonlyMap<string, ImageSize>): string {
  return html.replace(FALLBACK_IMG_RE, (tag) => {
    const src = attr(tag, "src") ?? "";
    const size = sizes.get(src);
    if (!size) throw new Error(`No SVG size for chart fallback image: ${src || tag}`);
    const want = {
      width: String(size.width),
      height: String(size.height),
      loading: "lazy",
      decoding: "async",
    };
    // A tag that already holds these values stays byte for byte, however the formatter split it.
    if (Object.entries(want).every(([name, value]) => attr(tag, name) === value)) return tag;
    const managed = Object.entries(want)
      .map(([name, value]) => ` ${name}="${value}"`)
      .join("");
    return tag.replace(MANAGED_ATTR_RE, "").replace(/\ssrc="[^"]*"/, (s) => `${s}${managed}`);
  });
}

/** Reads the size of each SVG a page points at, resolved from the page's own folder. */
export async function readFallbackSizes(
  html: string,
  pageAbsPath: string
): Promise<Map<string, ImageSize>> {
  const sizes = new Map<string, ImageSize>();
  for (const src of chartFallbackSrcs(html)) {
    if (sizes.has(src)) continue;
    const svgPath = path.resolve(path.dirname(pageAbsPath), src);
    sizes.set(src, svgSize(await readFile(svgPath, "utf8")));
  }
  return sizes;
}
