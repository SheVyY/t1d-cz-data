import assert from "node:assert/strict";
import { access, readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import * as vegaLite from "vega-lite";
import { splitCsvLine } from "../../src/csv.ts";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const VIS_DIR = path.join(ROOT, "visualizations");

type AxisSpecLike = {
  labelOverlap?: unknown;
  values?: unknown[];
};

type SpecNode = {
  transform?: { fold?: string[]; as?: string | string[]; pivot?: string }[];
  encoding?: {
    x?: {
      field?: string;
      type?: string;
      scale?: { domain?: unknown[] };
      axis?: AxisSpecLike | null;
    };
    y?: {
      field?: string;
      type?: string;
      scale?: { domain?: unknown[] };
      axis?: AxisSpecLike | null;
    };
    color?: { scale?: { domain?: string[]; range?: string[] } };
    tooltip?: { field?: string; type?: string; title?: string }[];
  };
  layer?: SpecNode[];
  vconcat?: SpecNode[];
  hconcat?: SpecNode[];
};

function walkSpecNodes(node: SpecNode, out: SpecNode[] = []): SpecNode[] {
  out.push(node);
  for (const child of node.layer ?? []) walkSpecNodes(child, out);
  for (const child of node.vconcat ?? []) walkSpecNodes(child, out);
  for (const child of node.hconcat ?? []) walkSpecNodes(child, out);
  return out;
}

// Headless Vega does not reliably drop colliding parity ticks across fallback fonts;
// require explicit editorial axis.values instead of bare labelOverlap="parity".
function assertNoBareParityOverlap(label: string, spec: SpecNode): void {
  for (const node of walkSpecNodes(spec)) {
    for (const axis of [node.encoding?.x?.axis, node.encoding?.y?.axis]) {
      if (axis && axis.labelOverlap === "parity") {
        assert.ok(
          Array.isArray(axis.values) && axis.values.length > 0,
          `${label}: axis must not rely on labelOverlap="parity" without explicit axis.values`
        );
      }
    }
  }
}

test("all Vega-Lite specs have explicit CSV parse types, color domains, typed tooltips, valid columns, and accessible compact SVGs", async () => {
  const files = (await readdir(VIS_DIR)).filter((f) => f.endsWith(".vl.json")).sort();
  assert.ok(files.length >= 6, `expected at least 6 Vega-Lite specs, got ${files.length}`);

  for (const file of files) {
    const raw = await readFile(path.join(VIS_DIR, file), "utf8");
    const spec = JSON.parse(raw) as SpecNode & {
      $schema?: string;
      title?: { text?: string; subtitle?: string | string[] };
      description?: string;
      data?: { url?: string; format?: { type?: string; parse?: Record<string, string> } };
    };

    assert.equal(
      spec.$schema,
      "https://vega.github.io/schema/vega-lite/v6.json",
      `${file}: must use Vega-Lite v6 schema`
    );
    assert.ok(spec.title?.text && spec.title.text.length > 5, `${file}: missing Czech title`);
    const subtitleStr = Array.isArray(spec.title?.subtitle)
      ? spec.title.subtitle.join(" ")
      : (spec.title?.subtitle ?? "");
    assert.ok(
      /ÚZIS|VZP/.test(subtitleStr),
      `${file}: subtitle must attribute official source (ÚZIS/VZP)`
    );
    assert.ok(
      /CC BY 4\.0/.test(subtitleStr),
      `${file}: subtitle must attribute dataset license (CC BY 4.0)`
    );
    assert.ok(spec.data?.url, `${file}: missing data.url`);

    // Compile via Vega-Lite with a strict logger so legend/encoding warnings fail CI immediately.
    const warnings: string[] = [];
    const strictLogger = {
      level: () => 2,
      warn: (...args: unknown[]) => {
        warnings.push(args.map(String).join(" "));
        return strictLogger;
      },
      error: (...args: unknown[]) => {
        warnings.push(args.map(String).join(" "));
        return strictLogger;
      },
      info: () => strictLogger,
      debug: () => strictLogger,
    };
    vegaLite.compile(spec as unknown as vegaLite.TopLevelSpec, {
      logger: strictLogger as unknown as NonNullable<
        Parameters<typeof vegaLite.compile>[1]
      >["logger"],
    });
    assert.deepEqual(warnings, [], `${file}: Vega-Lite emitted compile warnings`);

    // Stacked vconcat panels sharing an ordinal x-axis must pin identical explicit scale.domain
    // so SDC < 5 suppression gaps never shift bars between panels.
    if (Array.isArray(spec.vconcat) && spec.vconcat.length >= 2) {
      const panelDomains = spec.vconcat.map((panel) => {
        const panelNodes = walkSpecNodes(panel);
        return panelNodes
          .map((n) => n.encoding?.x)
          .filter((x) => x?.type === "ordinal")
          .map((x) => x?.scale?.domain);
      });
      const firstDomain = panelDomains[0]?.[0];
      if (firstDomain) {
        for (const domains of panelDomains) {
          for (const d of domains) {
            assert.deepEqual(
              d,
              firstDomain,
              `${file}: every ordinal x-axis across vconcat panels must share an identical explicit scale.domain`
            );
          }
        }
      }
    }

    // Explicit CSV type parsing prevents string-sorting bugs (e.g. "84" > "175").
    assert.equal(spec.data.format?.type, "csv", `${file}: data.format.type must be "csv"`);
    assert.ok(
      spec.data.format?.parse && Object.keys(spec.data.format.parse).length >= 2,
      `${file}: data.format.parse must explicitly type numeric columns`
    );

    const nodes = walkSpecNodes(spec);
    for (const node of nodes) {
      const colorScale = node.encoding?.color?.scale;
      if (colorScale?.range) {
        assert.ok(
          Array.isArray(colorScale.domain) && colorScale.domain.length === colorScale.range.length,
          `${file}: encoding.color.scale.domain must match range length explicitly`
        );
        // Sex-stratified charts must use intuitive, colorblind-safe semantics: blue (#0072B2) for men, never for women.
        for (let i = 0; i < colorScale.domain.length; i++) {
          const label: string = String(colorScale.domain[i] ?? "");
          const color: string = String(colorScale.range[i] ?? "").toUpperCase();
          if (/žen/i.test(label)) {
            assert.notEqual(
              color,
              "#0072B2",
              `${file}: female series '${label}' must not use blue (#0072B2)`
            );
          }
          if (/muž/i.test(label)) {
            assert.equal(
              color,
              "#0072B2",
              `${file}: male series '${label}' should use consistent Okabe-Ito blue (#0072B2)`
            );
          }
        }
      }
      for (const tip of node.encoding?.tooltip ?? []) {
        assert.ok(tip.type, `${file}: tooltip field '${tip.field}' must declare explicit 'type'`);
      }
    }
    assertNoBareParityOverlap(file, spec);

    const resolvedDataPath = path.resolve(VIS_DIR, spec.data.url);
    await access(resolvedDataPath);

    const headerLine = (await readFile(resolvedDataPath, "utf8")).split(/\r?\n/)[0] ?? "";
    const headers = new Set(splitCsvLine(headerLine, ","));
    for (const parsedCol of Object.keys(spec.data.format.parse)) {
      assert.ok(
        headers.has(parsedCol),
        `${file}: format.parse field '${parsedCol}' missing from ${spec.data.url}`
      );
    }
    const hasPivot = nodes.some((n) => (n.transform ?? []).some((t) => Boolean(t.pivot)));
    for (const node of nodes) {
      const available = new Set(headers);
      for (const t of node.transform ?? []) {
        if (!hasPivot) {
          for (const col of t.fold ?? []) {
            assert.ok(
              available.has(col),
              `${file}: transform fold field '${col}' missing from ${spec.data.url} (and prior calculate transforms)`
            );
          }
        }
        if (typeof t.as === "string") available.add(t.as);
        else if (Array.isArray(t.as)) {
          for (const col of t.as) available.add(col);
        }
      }
    }

    // Verify pre-rendered standalone vector SVG exists, is compact (<= 880px), has zero truncated
    // legend/axis text ('…'), and carries W3C accessibility markup.
    const svgPath = path.join(VIS_DIR, "svg", file.replace(/\.vl\.json$/, ".svg"));
    await access(svgPath);
    const svgText = await readFile(svgPath, "utf8");
    assert.match(
      svgText,
      /<svg\b[^>]*xmlns="http:\/\/www\.w3\.org\/2000\/svg"/,
      `${svgPath}: invalid SVG root`
    );
    const widthMatch = svgText.match(/<svg\b[^>]*\bwidth="(\d+(?:\.\d+)?)"/);
    assert.ok(widthMatch, `${svgPath}: missing explicit width attribute`);
    assert.ok(
      Number(widthMatch[1]) <= 880,
      `${svgPath}: SVG width ${widthMatch[1]}px exceeds compact 880px publication budget`
    );
    assert.equal(
      svgText.includes("…"),
      false,
      `${svgPath}: contains truncated label ellipsis ('…') in rendered SVG`
    );
    if (file === "06-transition-14-25.vl.json") {
      // Ensure age 16 is rendered on BOTH top and bottom x-axes (no panel misalignment).
      const age16Ticks = (svgText.match(/>16<\/text>/g) ?? []).length;
      assert.equal(
        age16Ticks,
        2,
        `${svgPath}: expected age 16 tick on both panels, found ${age16Ticks}`
      );
    }
    // Horizontal discrete/ordinal X-axes (years, ages, age bands) must center tick labels under
    // their data points (text-anchor="middle"), never default to text-anchor="end" (#115).
    const xAxisGroups = [
      ...svgText.matchAll(
        /<g class="mark-group role-axis"[^>]*aria-label="X-axis[^"]*discrete scale[^"]*">[\s\S]*?<g class="mark-text role-axis-label"[^>]*>([\s\S]*?)<\/g>/g
      ),
    ];
    for (const match of xAxisGroups) {
      const labelsChunk = match[1] ?? "";
      assert.equal(
        labelsChunk.includes('text-anchor="end"'),
        false,
        `${svgPath}: horizontal discrete X-axis tick labels must use text-anchor="middle" (set labelAlign: "center")`
      );
    }
    const legendCount = (svgText.match(/class="mark-group role-legend"/g) ?? []).length;
    const maxLegends = Array.isArray(spec.vconcat) ? spec.vconcat.length : 1;
    assert.ok(
      legendCount <= maxLegends,
      `${svgPath}: expected <= ${maxLegends} merged legend(s), found ${legendCount} (split color/strokeDash legend)`
    );
    assert.ok(svgText.includes('role="img"'), `${svgPath}: missing role="img" accessibility attr`);
    assert.ok(svgText.includes("<title>"), `${svgPath}: missing <title> accessibility element`);
    assert.ok(svgText.includes("<desc>"), `${svgPath}: missing <desc> accessibility element`);
    assert.ok(svgText.includes("</svg>"), `${svgPath}: truncated SVG`);
    assert.ok(svgText.length > 2000, `${svgPath}: suspiciously empty SVG`);
    const vbMatch = svgText.match(/\bviewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/);
    const bgRect = svgText.match(/<rect\b[^>]*\bfill="#faf9f6"[^>]*\/>/);
    const bgHeightMatch = bgRect?.[0].match(/\bheight="(\d+(?:\.\d+)?)"/);
    assert.ok(
      vbMatch && bgHeightMatch && Number(bgHeightMatch[1]) >= Number(vbMatch[2]),
      `${svgPath}: paper background <rect> height (${bgHeightMatch?.[1]}) must cover full viewBox height (${vbMatch?.[2]})`
    );
    if (file === "22-cds-specialized-networks-by-region.vl.json") {
      const xs = [
        ...svgText.matchAll(/<text[^>]*transform="translate\((\d+(?:\.\d+)?),-13\)"[^>]*>/g),
      ].map((m) => Number(m[1]));
      assert.equal(xs.length, 6, `${svgPath}: expected 6 column headers`);
      for (let i = 1; i < xs.length; i++) {
        assert.ok(
          xs[i]! - xs[i - 1]! >= 85,
          `${svgPath}: X-axis header gap ${xs[i]! - xs[i - 1]!}px < 85px risks label overlap`
        );
      }
    }
  }

  // Cross-domain parity: every .vl.json chart must have a valid English mirror in visualizations/en/
  // + visualizations/svg/en/ with zero Czech leaks, be mounted in docs/app.js, and README.md +
  // README.en.md must embed the exact same set of existing SVG charts (CS in README.md, EN in README.en.md).
  const CZECH_LEAK_RE =
    /\b(kraj|Kč|mld|mil|předb|dětská|mládež|dospěl|pojištěn|unikátní|případ|záchyt|kóma|pumpa|pumpy|senzor|senzory|ženy|muži|rok|věk|průměr|podíl|pásmo|ostatní)\b/i;
  const CZECH_DIACRITIC_RE = /[áčďéěíňóřšťúůýžÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ]/;
  const stripProperNouns = (s: string) =>
    s.replace(
      /(?:^|[^\p{L}])(ÚZIS|ČR|ČSÚ|ČDS|ČLS|SÚKL|Plzeň|Ústí|Králové|Vysočina|Zlín)(?=$|[^\p{L}])/gu,
      " "
    );
  for (const file of files) {
    const enSpecPath = path.join(VIS_DIR, "en", file);
    await access(enSpecPath);
    const enSpec = JSON.parse(await readFile(enSpecPath, "utf8")) as SpecNode & {
      title?: { text?: string; subtitle?: string | string[] };
      data?: { url?: string };
    };
    assert.ok(enSpec.title?.text && enSpec.title.text.length > 5, `en/${file}: missing EN title`);
    assert.ok(
      enSpec.data?.url?.startsWith("../../data/"),
      `en/${file}: data.url must start with ../../data/`
    );
    // Reject untranslated Czech strings inside EN tooltip titles and conditional `test` expressions.
    for (const node of walkSpecNodes(enSpec)) {
      const enc = node.encoding ?? {};
      const tooltips = Array.isArray(enc.tooltip) ? enc.tooltip : [];
      for (const tip of tooltips) {
        if (tip && typeof tip.title === "string") {
          const clean = stripProperNouns(tip.title);
          assert.equal(
            CZECH_LEAK_RE.test(clean) || CZECH_DIACRITIC_RE.test(clean),
            false,
            `en/${file}: untranslated Czech tooltip title "${tip.title}"`
          );
        }
      }
      for (const ch of Object.values(enc)) {
        if (!ch || typeof ch !== "object" || Array.isArray(ch)) continue;
        const cond = (ch as { condition?: unknown }).condition;
        const conds = Array.isArray(cond) ? cond : cond ? [cond] : [];
        for (const c of conds) {
          const expr = c && typeof c === "object" ? (c as { test?: unknown }).test : undefined;
          if (typeof expr === "string") {
            const clean = stripProperNouns(expr);
            assert.equal(
              CZECH_LEAK_RE.test(clean) || CZECH_DIACRITIC_RE.test(clean),
              false,
              `en/${file}: untranslated Czech string in condition.test "${expr}"`
            );
          }
        }
      }
    }
    assertNoBareParityOverlap(`en/${file}`, enSpec);
    const enWarnings: string[] = [];
    const enLogger = {
      level: () => 2,
      warn: (...args: unknown[]) => {
        enWarnings.push(args.map(String).join(" "));
        return enLogger;
      },
      error: (...args: unknown[]) => {
        enWarnings.push(args.map(String).join(" "));
        return enLogger;
      },
      info: () => enLogger,
      debug: () => enLogger,
    };
    vegaLite.compile(enSpec as unknown as vegaLite.TopLevelSpec, {
      logger: enLogger as unknown as NonNullable<Parameters<typeof vegaLite.compile>[1]>["logger"],
    });
    assert.deepEqual(enWarnings, [], `en/${file}: Vega-Lite emitted compile warnings`);

    const enSvgPath = path.join(VIS_DIR, "svg", "en", file.replace(/\.vl\.json$/, ".svg"));
    await access(enSvgPath);
    const enSvg = await readFile(enSvgPath, "utf8");
    const enWidth = Number((enSvg.match(/<svg\b[^>]*\bwidth="(\d+(?:\.\d+)?)"/) ?? [])[1] ?? 0);
    assert.ok(enWidth > 0 && enWidth <= 880, `${enSvgPath}: width ${enWidth}px exceeds 880px`);
    const enVb = enSvg.match(/\bviewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/);
    const enBg = enSvg.match(/<rect\b[^>]*\bfill="#faf9f6"[^>]*\/>/);
    const enBgH = enBg?.[0].match(/\bheight="(\d+(?:\.\d+)?)"/);
    assert.ok(
      enVb && enBgH && Number(enBgH[1]) >= Number(enVb[2]),
      `${enSvgPath}: paper background <rect> height (${enBgH?.[1]}) must cover full viewBox height (${enVb?.[2]})`
    );
    assert.equal(enSvg.includes("…"), false, `${enSvgPath}: truncated label ellipsis ('…')`);
    assert.ok(enSvg.includes('xml:lang="en"'), `${enSvgPath}: missing xml:lang="en"`);
    const enTexts = [...enSvg.matchAll(/<text[^>]*>([^<]+)<\/text>/g)].map((m) => m[1] ?? "");
    const leaked = enTexts.filter((t) => CZECH_LEAK_RE.test(t));
    assert.deepEqual(leaked, [], `${enSvgPath}: Czech label leaked into English SVG`);
    const ukSpellings = enTexts.filter((t) => /\b(paediatr\w*|paed\.|centres?)\b/i.test(t));
    assert.deepEqual(ukSpellings, [], `${enSvgPath}: UK spelling leaked into US English SVG`);
    const commaDecimals = enTexts.filter((t) => /\d,\d{1,2}(?:\s*%|[BM]\b)/.test(t));
    assert.deepEqual(
      commaDecimals,
      [],
      `${enSvgPath}: Czech decimal comma leaked into English SVG`
    );
    if (file === "14-cz-map-youth-prevalence.vl.json") {
      const joined = enTexts.join(" | ");
      for (const expectedAbbr of ["CB ", "SB ", "UL ", "SM ", "Prague "]) {
        assert.ok(
          joined.includes(expectedAbbr),
          `${enSvgPath}: missing EN map label '${expectedAbbr}'`
        );
      }
      for (const czAbbr of ["SČ ", "JČ ", "ÚL ", "JM ", "PH "]) {
        assert.equal(
          joined.includes(czAbbr),
          false,
          `${enSvgPath}: Czech map abbreviation '${czAbbr}' leaked`
        );
      }
    }
    if (file === "16-device-prescribers-by-site-type.vl.json") {
      assert.ok(
        enSvg.includes('fill="#ffffff"'),
        `${enSvgPath}: white text fill (#ffffff) missing on dark #0072B2 bars (WCAG AA contrast)`
      );
      const footerIdx = enSvg.indexOf('class="editorial-footer"');
      const subtitlePart = footerIdx > 0 ? enSvg.slice(0, footerIdx) : enSvg;
      assert.ok(
        subtitlePart.includes("ČDS center ="),
        `${enSvgPath}: "ČDS center =" definition must stay in subtitle, not move to footer`
      );
    }
  }

  const appJs = await readFile(path.join(ROOT, "docs", "app.js"), "utf8");
  for (const file of files) {
    assert.ok(
      appJs.includes(`../visualizations/${file}`),
      `docs/app.js: missing Vega-Lite chart mount for ${file}`
    );
  }
  const readmeCs = await readFile(path.join(ROOT, "README.md"), "utf8");
  const readmeEn = await readFile(path.join(ROOT, "README.en.md"), "utf8");
  const csSvgs = [...readmeCs.matchAll(/visualizations\/svg\/([a-z0-9-]+\.svg)/g)]
    .map((m) => m[1]!)
    .sort();
  const enSvgs = [...readmeEn.matchAll(/visualizations\/svg\/en\/([a-z0-9-]+\.svg)/g)]
    .map((m) => m[1]!)
    .sort();
  assert.ok(
    csSvgs.length >= 3,
    `README.md: expected >= 3 embedded SVG charts, got ${csSvgs.length}`
  );
  assert.deepEqual(
    csSvgs,
    enSvgs,
    "README.md (svg/) and README.en.md (svg/en/) must embed the same SVG charts"
  );
  for (const svgName of csSvgs) {
    assert.ok(
      files.includes(svgName.replace(/\.svg$/, ".vl.json")),
      `README references ${svgName} without a matching visualizations/*.vl.json spec`
    );
  }
});

// Chart 15 once typed the national averages by hand and went stale on refresh (#231). The
// dashed lines and their labels now come from the data; this pins the rendered text to it.
test("chart 15 averages match the newest national commuting shares in the data", async () => {
  const csv = await readFile(
    path.join(ROOT, "data", "processed", "t1d-device-commuting-by-district.csv"),
    "utf8"
  );
  const [header, ...lines] = csv.trim().split("\n");
  const cols = splitCsvLine(header!);
  const at = (row: string[], name: string) => row[cols.indexOf(name)]!;
  const rows = lines.map((line) => splitCsvLine(line));
  const latest = Math.max(...rows.map((r) => Number(at(r, "year"))));
  const national = (category: string) => {
    const values = new Set(
      rows
        .filter((r) => Number(at(r, "year")) === latest && at(r, "category") === category)
        .map((r) => Number(at(r, "national_out_of_district_prescribing_pct")))
    );
    assert.equal(values.size, 1, `${category} ${latest}: one national share per year and category`);
    return [...values][0]!.toFixed(1);
  };
  const cgm = national("cgm_sensor");
  const pump = national("insulin_pump");

  const spec = await readFile(
    path.join(VIS_DIR, "15-device-commuting-by-district.vl.json"),
    "utf8"
  );
  assert.ok(!/"avg"\s*:\s*\d/.test(spec), "chart 15: the averages must not be typed into the spec");

  const csSvg = await readFile(
    path.join(VIS_DIR, "svg", "15-device-commuting-by-district.svg"),
    "utf8"
  );
  const enSvg = await readFile(
    path.join(VIS_DIR, "svg", "en", "15-device-commuting-by-district.svg"),
    "utf8"
  );
  assert.ok(csSvg.includes(`Průměr ČR CGM: ${cgm.replace(".", ",")} %`), `cs SVG: CGM ${cgm}`);
  assert.ok(csSvg.includes(`Pumpy: ${pump.replace(".", ",")} %`), `cs SVG: pumps ${pump}`);
  assert.ok(enSvg.includes(`CZ avg CGM: ${cgm}%`), `en SVG: CGM ${cgm}`);
  assert.ok(enSvg.includes(`Pumps: ${pump}%`), `en SVG: pumps ${pump}`);
});
