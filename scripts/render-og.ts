// Dynamic bilingual OpenGraph card renderer (`docs/og.png` and `docs/en/og.png`, 1200x630 px).
// Takes every headline figure from `data/processed/*.json` and inventory totals from
// `summary-metrics.json` (the same source the docs and README quote) so neither card can drift
// from published data. Embeds self-hosted Newsreader & Geist WOFF2 fonts offline as data URIs.
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, "data", "processed");
const FONTS_DIR = path.join(ROOT, "docs", "fonts");
const OG_CS_PATH = path.join(ROOT, "docs", "og.png");
const OG_EN_PATH = path.join(ROOT, "docs", "en", "og.png");
const TOTAL_CZ_REGIONS = 14;

type PlaywrightMod = {
  chromium: {
    launch: () => Promise<{
      newPage: (opts: {
        viewport: { width: number; height: number };
        deviceScaleFactor: number;
      }) => Promise<{
        setContent: (html: string, opts?: { waitUntil?: string }) => Promise<void>;
        evaluate: <T>(expr: string) => Promise<T>;
        screenshot: (opts: { path: string; type: "png" }) => Promise<void>;
        close: () => Promise<void>;
      }>;
      close: () => Promise<void>;
    }>;
  };
};

type KpiBlock = {
  kicker: string;
  value: string;
  tone: "teal" | "orange";
  descHtml: string;
};

type OgCardCopy = {
  lang: "cs" | "en";
  outPath: string;
  topMetaHtml: string;
  title: string;
  lead: string;
  kpis: [KpiBlock, KpiBlock, KpiBlock];
  footerSourceHtml: string;
  footerUrl: string;
};

function loadPlaywright(): PlaywrightMod {
  const req = createRequire(import.meta.url);
  const candidates = [
    process.env.PLAYWRIGHT_MODULE ? path.resolve(ROOT, process.env.PLAYWRIGHT_MODULE) : null,
    "playwright",
    path.resolve(ROOT, "node_modules/playwright"),
  ].filter((x): x is string => Boolean(x));
  for (const mod of candidates) {
    if (mod !== "playwright" && !existsSync(mod)) continue;
    try {
      return req(mod) as PlaywrightMod;
    } catch {
      // Try next candidate
    }
  }
  throw new Error(
    "Playwright není dostupný. Nastavte PLAYWRIGHT_MODULE nebo nainstalujte playwright."
  );
}

async function readJson<T>(filePath: string): Promise<T> {
  return JSON.parse(await readFile(filePath, "utf8")) as T;
}

/**
 * Inlines the portal's self-hosted Newsreader and Geist variable WOFF2 files as base64 data URIs
 * so `page.setContent` renders identical editorial typography offline without external requests.
 */
const LATIN_EXT_RANGE =
  "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF";
const LATIN_RANGE =
  "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD";

async function buildEmbeddedFontCss(): Promise<string> {
  const specs = [
    { family: "Newsreader", file: "newsreader-latin-ext.woff2", range: LATIN_EXT_RANGE },
    { family: "Newsreader", file: "newsreader-latin.woff2", range: LATIN_RANGE },
    { family: "Geist", file: "geist-latin-ext.woff2", range: LATIN_EXT_RANGE },
    { family: "Geist", file: "geist-latin.woff2", range: LATIN_RANGE },
  ];
  const rules = await Promise.all(
    specs.map(async (s) => {
      const b64 = (await readFile(path.join(FONTS_DIR, s.file))).toString("base64");
      return `@font-face { font-family: "${s.family}"; font-style: normal; font-weight: 400 700; font-display: block; src: url("data:font/woff2;base64,${b64}") format("woff2"); unicode-range: ${s.range}; }`;
    })
  );
  return rules.join("\n");
}

function renderCardHtml(card: OgCardCopy, fontFaceCss: string): string {
  const kpiHtml = card.kpis
    .map(
      (kpi) => `    <div class="kpi">
      <div class="kicker">${kpi.kicker}</div>
      <div class="num ${kpi.tone}">${kpi.value}</div>
      <div class="desc">${kpi.descHtml}</div>
    </div>`
    )
    .join("\n");

  return `<!doctype html>
<html lang="${card.lang}">
<head>
<meta charset="utf-8" />
<style>
${fontFaceCss}
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: 1200px; height: 630px; background: #faf9f6; color: #16181d;
    font-family: "Geist", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    border-top: 10px solid #0f766e; padding: 48px 68px 42px;
    display: flex; flex-direction: column; justify-content: space-between;
    -webkit-font-smoothing: antialiased;
  }
  .top { display: flex; justify-content: space-between; align-items: baseline; gap: 24px; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }
  .brand { color: #0f766e; font-size: 20px; font-weight: 700; letter-spacing: -0.02em; white-space: nowrap; }
  .meta { color: #525965; font-size: 16.5px; letter-spacing: -0.01em; white-space: nowrap; }
  .hero { margin-top: 34px; }
  h1 { font-family: "Newsreader", "Iowan Old Style", Georgia, serif; font-size: 60px; line-height: 1.06; letter-spacing: -0.026em; font-weight: 600; color: #16181d; white-space: nowrap; }
  .lead { font-size: 22.5px; line-height: 1.46; color: #3f4652; margin-top: 18px; max-width: 56ch; text-wrap: balance; }
  .metrics { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 36px; border-top: 1px solid #d6d3cb; border-bottom: 1px solid #d6d3cb; padding: 30px 0 32px; }
  .kicker { font-size: 14.5px; font-weight: 600; color: #5d6470; letter-spacing: -0.005em; margin-bottom: 6px; }
  .num { font-family: "Geist", -apple-system, BlinkMacSystemFont, sans-serif; font-size: 50px; font-weight: 700; letter-spacing: -0.03em; line-height: 1.06; font-variant-numeric: tabular-nums; }
  .num.teal { color: #0f766e; }
  .num.orange { color: #c2410c; }
  .desc { margin-top: 10px; font-size: 17.5px; line-height: 1.42; color: #3f4652; }
  .foot { display: flex; justify-content: space-between; align-items: baseline; gap: 24px; font-size: 17px; color: #525965; }
  .url { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-weight: 700; color: #16181d; font-size: 18.5px; white-space: nowrap; }
</style>
</head>
<body>
  <div>
    <div class="top">
      <span class="brand">t1d-cz-data</span>
      <span class="meta">${card.topMetaHtml}</span>
    </div>
    <div class="hero">
      <h1>${card.title}</h1>
      <p class="lead">${card.lead}</p>
    </div>
  </div>
  <div class="metrics">
${kpiHtml}
  </div>
  <div class="foot">
    <span>${card.footerSourceHtml}</span>
    <span class="url">${card.footerUrl}</span>
  </div>
</body>
</html>`;
}

async function main() {
  const [summary, trends, regions, districts, fontFaceCss] = await Promise.all([
    readJson<{
      inventory: {
        datasetsCount: number;
        chartsCount: number;
        totalSourceRowsMillionsCs: string;
        totalSourceRowsMillionsEn: string;
      };
      latestYears: { devicesLatestYear: number };
    }>(path.join(OUT_DIR, "summary-metrics.json")),
    readJson<{
      rows: Array<{
        year: number;
        cohort: string;
        patients: number;
        pct_any_sensor: number;
        pct_pump: number;
      }>;
    }>(path.join(OUT_DIR, "t1d-ndr-trends.json")),
    readJson<{
      rows: Array<{ year: number; region_code: string; cohort: string; pct_pump: number | null }>;
    }>(path.join(OUT_DIR, "t1d-ndr-by-region.json")),
    readJson<{ rows: Array<{ cohort: string }> }>(path.join(OUT_DIR, "t1d-ndr-by-district.json")),
    buildEmbeddedFontCss(),
  ]);

  const { datasetsCount, chartsCount, totalSourceRowsMillionsCs, totalSourceRowsMillionsEn } =
    summary.inventory;
  const devicesYear = summary.latestYears.devicesLatestYear;

  const youthRows = trends.rows
    .filter((r) => r.cohort === "youth_0_19_insulin_only")
    .sort((a, b) => a.year - b.year);
  const latestYouth = youthRows[youthRows.length - 1]!;
  const y2015Youth = youthRows.find((r) => r.year === 2015)!;
  const latestYear = latestYouth.year;

  const regPumps = regions.rows
    .filter(
      (r) =>
        r.year === latestYear &&
        r.cohort === "youth_0_19_insulin_only" &&
        r.region_code !== "CZ099" &&
        r.pct_pump !== null
    )
    .map((r) => r.pct_pump!)
    .sort((a, b) => a - b);
  const minPump = Math.round(regPumps[0]!);
  const maxPump = Math.round(regPumps[regPumps.length - 1]!);
  const publishedRegions = regPumps.length;
  const suppressedRegions = Math.max(0, TOTAL_CZ_REGIONS - publishedRegions);
  const districtCount = districts.rows.filter((r) => r.cohort === "youth_0_19_insulin_only").length;

  const fmtCs1 = (n: number) => n.toFixed(1).replace(".", ",");
  const fmtEn1 = (n: number) => n.toFixed(1);
  const fmtIntCs = (n: number) => n.toLocaleString("en-US").replaceAll(",", "&nbsp;");
  const fmtIntEn = (n: number) => n.toLocaleString("en-US");

  const cards: OgCardCopy[] = [
    {
      lang: "cs",
      outPath: OG_CS_PATH,
      topMetaHtml:
        "ÚZIS&nbsp;ČR · ČSÚ · VZP&nbsp;ČR · SÚKL · CC BY 4.0 · Bez osobních údajů pacientů",
      title: "Diabetes 1. typu v Česku: otevřená data",
      lead: `${totalSourceRowsMillionsCs} vstupních řádků (1994–${devicesYear}) ve ${datasetsCount} tabulkách (Parquet, CSV, Excel, DCAT, MCP) a ${chartsCount} vektorových grafech.`,
      kpis: [
        {
          kicker: "Senzory CGM/FGM u mládeže 0–19 let",
          value: `${fmtCs1(latestYouth.pct_any_sensor)}&nbsp;%`,
          tone: "teal",
          descHtml: `čistě na inzulinu (${latestYear}, n&nbsp;=&nbsp;${fmtIntCs(latestYouth.patients)}; v&nbsp;roce&nbsp;2015: ${fmtCs1(y2015Youth.pct_any_sensor)}&nbsp;%)`,
        },
        {
          kicker: "Dětské inzulinové pumpy v krajích",
          value: `${minPump}–${maxPump}&nbsp;%`,
          tone: "orange",
          descHtml:
            suppressedRegions > 0
              ? `rozpětí napříč ${publishedRegions} zveřejněnými kraji ČR (${latestYear}; ${suppressedRegions} pod &lt;&nbsp;5 SDC)`
              : `rozpětí napříč všemi ${publishedRegions} kraji ČR (${latestYear})`,
        },
        {
          kicker: "Okresy, pracoviště a úhrady",
          value: `${districtCount} okresů`,
          tone: "teal",
          descHtml: `s počty pracovišť NRPZS, katalogem VZP&nbsp;${devicesYear} a ochranou &lt;&nbsp;5 SDC`,
        },
      ],
      footerSourceHtml:
        "Zdroj: ÚZIS&nbsp;ČR, ČSÚ (OBY02D), VZP&nbsp;ČR (sk.&nbsp;05) a SÚKL (eRecept)",
      footerUrl: "data.sjednickou.cz",
    },
    {
      lang: "en",
      outPath: OG_EN_PATH,
      topMetaHtml: "ÚZIS&nbsp;ČR · CZSO · VZP&nbsp;ČR · SÚKL · CC BY 4.0 · No direct patient PII",
      title: "Type 1 Diabetes in Czechia: Open Data",
      lead: `${totalSourceRowsMillionsEn} source rows (1994–${devicesYear}) across ${datasetsCount} tables (Parquet, CSV, Excel, DCAT, MCP) and ${chartsCount} vector charts.`,
      kpis: [
        {
          kicker: "CGM/FGM sensors in youth (0–19)",
          value: `${fmtEn1(latestYouth.pct_any_sensor)}%`,
          tone: "teal",
          descHtml: `of insulin-only youth (${latestYear}, n&nbsp;=&nbsp;${fmtIntEn(latestYouth.patients)}; ${fmtEn1(y2015Youth.pct_any_sensor)}% in&nbsp;2015)`,
        },
        {
          kicker: "Pediatric insulin pumps by region",
          value: `${minPump}–${maxPump}%`,
          tone: "orange",
          descHtml:
            suppressedRegions > 0
              ? `range across ${publishedRegions} published Czech regions (${latestYear}; ${suppressedRegions} under &lt;&nbsp;5 SDC)`
              : `range across all ${publishedRegions} Czech regions (${latestYear})`,
        },
        {
          kicker: "District & reimbursement coverage",
          value: `${districtCount} districts`,
          tone: "teal",
          descHtml: `with NRPZS care sites, ${devicesYear} VZP copay catalog &amp; &lt;&nbsp;5 SDC privacy`,
        },
      ],
      footerSourceHtml:
        "Sources: ÚZIS&nbsp;ČR, CZSO (OBY02D), VZP&nbsp;ČR (Group&nbsp;05) &amp; SÚKL (eRecept)",
      footerUrl: "data.sjednickou.cz/docs/en",
    },
  ];

  const pw = loadPlaywright();
  const browser = await pw.chromium.launch();
  try {
    for (const card of cards) {
      const page = await browser.newPage({
        viewport: { width: 1200, height: 630 },
        deviceScaleFactor: 1,
      });
      await page.setContent(renderCardHtml(card, fontFaceCss), { waitUntil: "load" });
      await page.evaluate("document.fonts.ready");
      const fontsLoaded = await page.evaluate<boolean>(
        "document.fonts.check('600 60px \"Newsreader\"') && document.fonts.check('400 22px \"Geist\"')"
      );
      if (!fontsLoaded) {
        throw new Error(`Embedded webfonts failed to load for ${card.outPath}`);
      }
      const overflowPx = await page.evaluate<number>(
        "Math.max(document.documentElement.scrollWidth - 1200, document.documentElement.scrollHeight - 630)"
      );
      if (overflowPx > 0) {
        throw new Error(
          `OG card overflowed 1200x630 canvas by ${overflowPx}px for ${card.outPath}`
        );
      }
      await page.screenshot({ path: card.outPath, type: "png" });
      await page.close();
      console.log(`[render:og] Vygenerováno ${path.relative(ROOT, card.outPath)} (1200x630)`);
    }
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
