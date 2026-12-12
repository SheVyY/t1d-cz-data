// Measures the fallback faces for docs/styles.css from the real page text: for each web font weight,
// size-adjust = width of all its text in the web font / width in the local font. Text set in the
// scaled fallback then wraps like the web font, so nothing moves when the web font swaps in.
// Run after a font file changes: `pnpm fonts:fit`, then paste the printed faces into styles.css.
import { loadPlaywright } from "../src/playwright-loader.ts";
import { listDocsHtml } from "../src/meta-date-sync.ts";
import type { AuditBrowserType } from "./web-audit/audit-web-snap.ts";
import { FIT_FACES, WEB_METRICS, type FitFace } from "./web-audit/font-fit-faces.ts";
import { startStaticServer } from "./web-audit/static-server.ts";

const ROOT = process.cwd();
// Wide enough that the desktop layout shows every block; text width does not depend on it.
const VIEWPORT = { width: 1350, height: 940 };
// app.js fills tables and lists after the data loads; their text counts too.
const RENDER_WAIT_MS = 2500;

type Totals = { web: number; local: number; chars: number };

/** Browser-side measurement as an expression string: the scripts have no DOM types. */
function measureScript(faces: FitFace[]): string {
  const css = faces
    .map(
      (f, i) =>
        `@font-face{font-family:"Fit ${i}";src:${f.src.map((s) => `local("${s}")`).join(",")}}`
    )
    .join("\n");
  return `(async () => {
    const faces = ${JSON.stringify(faces.map((f) => ({ web: f.web, weights: f.weights })))};
    const style = document.createElement("style");
    style.textContent = ${JSON.stringify(css)};
    document.head.append(style);
    await new Promise((r) => setTimeout(r, ${RENDER_WAIT_MS}));
    await document.fonts.ready;
    await Promise.all(faces.map((_, i) => document.fonts.load('100px "Fit ' + i + '"')));
    const ctx = document.createElement("canvas").getContext("2d");
    const totals = faces.map(() => ({ web: 0, local: 0, chars: 0 }));
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = n.textContent.replace(/\\s+/g, " ").trim();
      const el = n.parentElement;
      if (text.length < 2 || !el || el.closest("svg,script,style") || !el.checkVisibility()) continue;
      const cs = getComputedStyle(el);
      if (cs.fontStyle !== "normal") continue;
      const family = cs.fontFamily.split(",")[0].replace(/"/g, "").trim();
      // Every face for this font and weight measures the same text: each is a fallback on another system.
      faces.forEach((f, i) => {
        if (f.web !== family || !f.weights.includes(cs.fontWeight)) return;
        ctx.font = cs.fontWeight + ' 100px "' + family + '"';
        totals[i].web += ctx.measureText(text).width;
        ctx.font = '100px "Fit ' + i + '"';
        totals[i].local += ctx.measureText(text).width;
        totals[i].chars += text.length;
      });
    }
    return totals;
  })()`;
}

const pct = (n: number, digits: number) => `${Number(n.toFixed(digits))}%`;

/** The @font-face block for styles.css: overrides keep the web font's ascent and descent. */
function faceCss(face: FitFace, sizeAdjust: number): string {
  const { ascent, descent } = WEB_METRICS[face.web];
  return [
    "@font-face {",
    `  font-family: "${face.family}";`,
    `  src: ${face.src.map((s) => `local("${s}")`).join(", ")};`,
    `  font-weight: ${face.cssWeight};`,
    `  ascent-override: ${pct((ascent / sizeAdjust) * 100, 4)};`,
    `  descent-override: ${pct((descent / sizeAdjust) * 100, 4)};`,
    "  line-gap-override: 0%;",
    `  size-adjust: ${pct(sizeAdjust, 2)};`,
    "}",
  ].join("\n");
}

async function main() {
  const { chromium } = loadPlaywright<{ chromium: AuditBrowserType }>(ROOT);
  const pages = await listDocsHtml(ROOT);
  const { server, baseUrl } = await startStaticServer(ROOT);
  const sums: Totals[] = FIT_FACES.map(() => ({ web: 0, local: 0, chars: 0 }));
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: VIEWPORT });
    const page = await context.newPage();
    for (const rel of pages) {
      await page.goto(`${baseUrl}/${rel}`, { waitUntil: "load" });
      const totals = await page.evaluate<Totals[]>(measureScript(FIT_FACES));
      totals.forEach((t, i) => {
        sums[i]!.web += t.web;
        sums[i]!.local += t.local;
        sums[i]!.chars += t.chars;
      });
    }
    await context.close();
  } finally {
    await browser.close();
    server.close();
  }

  console.log(`[fonts:fit] ${pages.length} stránek, šířka textu webového písma / místního:`);
  const blocks: string[] = [];
  FIT_FACES.forEach((face, i) => {
    const { web, local, chars } = sums[i]!;
    if (chars === 0 || local === 0) {
      throw new Error(
        `${face.family} ${face.cssWeight}: žádný text k měření, nebo chybí ${face.src[0]}.`
      );
    }
    const sizeAdjust = (web / local) * 100;
    console.log(
      `  ${face.web} ${face.weights.join("/")} ← ${face.src[0]}: ${chars} znaků, size-adjust ${pct(sizeAdjust, 2)}`
    );
    blocks.push(faceCss(face, sizeAdjust));
  });
  console.log(`\n${blocks.join("\n\n")}`);
}

main().catch((err) => {
  console.error("[fonts:fit] FAIL:", err instanceof Error ? err.message : err);
  process.exit(1);
});
