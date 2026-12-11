// Every chart takes its colours from docs/chart-palette.mjs. These checks fail on a colour outside
// the palette, two series too alike to tell apart (also with colour blindness), a line too faint
// on the page, text in a series colour, or a light colour left behind in dark mode.
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import * as vegaLite from "vega-lite";
import {
  CATEGORICAL,
  DIVERGING,
  EMPTY,
  INK,
  NEUTRAL,
  ON_FILL,
  OTHER,
  SEQUENTIAL,
  SURFACE,
  contrastRatio,
  darkColorMap,
  onFillInk,
  paletteConfig,
  paletteTokens,
} from "../../docs/chart-palette.mjs";
import { adaptChartSpecForViewport } from "../../docs/chart-responsive.mjs";

// --- colour science (OKLab distance ×100 and Machado 2009 colour-blindness simulation) ---
type Rgb = [number, number, number];
const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const rgb = (hex: string): Rgb => {
  const h = hex.replace("#", "");
  return [0, 2, 4].map((i) => toLinear(parseInt(h.slice(i, i + 2), 16) / 255)) as Rgb;
};
function oklab([r, g, b]: Rgb): Rgb {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}
const CVD: Record<string, number[][]> = {
  protan: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deutan: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
};
const simulate = (c: Rgb, m: number[][]): Rgb =>
  m.map((row) => Math.min(1, Math.max(0, row[0]! * c[0] + row[1]! * c[1] + row[2]! * c[2]))) as Rgb;
const dist = (a: Rgb, b: Rgb) => {
  const [p, q] = [oklab(a), oklab(b)];
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) * 100;
};
const deltaE = (a: string, b: string) => dist(rgb(a), rgb(b));
const cvdDeltaE = (a: string, b: string) =>
  Math.min(...Object.values(CVD).map((m) => dist(simulate(rgb(a), m), simulate(rgb(b), m))));
const lightness = (hex: string) => oklab(rgb(hex))[0];

// --- the palette itself ---
const DARK = darkColorMap();
const toDark = (hex: string) => DARK.get(hex.toLowerCase()) ?? hex.toLowerCase();
const MODES = [
  { mode: "light", surface: SURFACE.light, pick: (hex: string) => hex.toLowerCase() },
  { mode: "dark", surface: SURFACE.dark, pick: toDark },
] as const;

test("every light colour has one dark colour, and none maps twice", () => {
  for (const { light, dark } of paletteTokens()) {
    assert.match(light, /^#[0-9a-f]{6}$/);
    assert.match(dark, /^#[0-9a-f]{6}$/);
    assert.equal(DARK.get(light), dark);
  }
  const clash = [
    { light: "#111111", dark: "#eeeeee" },
    { light: "#111111", dark: "#dddddd" },
  ];
  assert.throws(() => darkColorMap(clash), /#111111 maps to #eeeeee and #dddddd/);
});

test("series hues stay apart for every reader, in both modes", () => {
  for (const mode of ["light", "dark"] as const) {
    const hues = [...CATEGORICAL.map((c) => c[mode]), OTHER[mode]];
    for (let i = 0; i < hues.length; i++) {
      for (let j = i + 1; j < hues.length; j++) {
        const [a, b] = [hues[i]!, hues[j]!];
        assert.ok(deltaE(a, b) >= 15, `${mode} ${a}/${b} ΔE ${deltaE(a, b).toFixed(1)}`);
        assert.ok(cvdDeltaE(a, b) >= 6, `${mode} ${a}/${b} CVD ΔE ${cvdDeltaE(a, b).toFixed(1)}`);
      }
    }
  }
  // Pinned so a "small" tweak of blue or green shows up in review.
  assert.equal(deltaE("#0072b2", "#009e73").toFixed(1), "18.7");
});

test("series hues and connectors are visible on the page, labels readable on every fill", () => {
  for (const { mode, surface } of MODES) {
    for (const c of [...CATEGORICAL, NEUTRAL.connector]) {
      assert.ok(contrastRatio(c[mode], surface) >= 3, `${mode} ${c[mode]} on ${surface}`);
    }
    const fills = [
      ...CATEGORICAL.map((c) => c[mode]),
      OTHER[mode],
      EMPTY[mode],
      ...DIVERGING[mode],
    ];
    for (const fill of fills) {
      assert.ok(contrastRatio(fill, onFillInk(fill)) >= 4.5, `${mode} label on ${fill}`);
    }
  }
  for (const fill of [...SEQUENTIAL.light, ...SEQUENTIAL.dark]) {
    assert.ok(contrastRatio(fill, onFillInk(fill)) >= 4.5, fill);
  }
  // Every grey from black to white, so no fill a spec or the map can produce falls between the inks.
  for (let v = 0; v <= 255; v++) {
    const grey = `#${v.toString(16).padStart(2, "0").repeat(3)}`;
    assert.ok(contrastRatio(grey, onFillInk(grey)) >= 4.5, grey);
  }
  assert.equal(onFillInk("#003658"), ON_FILL.light);
  assert.equal(onFillInk("#f5f4ef"), ON_FILL.dark);
  assert.equal(contrastRatio("#ffffff", "#000000").toFixed(0), "21");
});

test("the magnitude scale is one hue, evenly stepped from light to dark", () => {
  for (const mode of ["light", "dark"] as const) {
    const ramp = SEQUENTIAL[mode];
    const ls = ramp.map(lightness);
    const falling = ls.every((l, i) => i === 0 || l < ls[i - 1]!);
    const rising = ls.every((l, i) => i === 0 || l > ls[i - 1]!);
    assert.ok(mode === "light" ? falling : rising, `${mode} ramp runs towards stronger contrast`);
    for (let i = 1; i < ramp.length; i++) {
      const d = deltaE(ramp[i - 1]!, ramp[i]!);
      assert.ok(d >= 15, `${mode} ${ramp[i - 1]}/${ramp[i]} ΔE ${d.toFixed(1)}`);
    }
  }
});

test("the diverging scale has two series poles and a gray middle", () => {
  const [low, mid, high] = DIVERGING.light;
  assert.equal(low, CATEGORICAL[0]!.light);
  assert.equal(high, CATEGORICAL[1]!.light);
  const [, a, b] = oklab(rgb(mid!));
  assert.ok(Math.hypot(a, b) < 0.02, "the middle carries no hue");
  assert.deepEqual([...DIVERGING.dark], [...DIVERGING.light]);
});

test("the theme config hands Vega-Lite only palette colours", () => {
  const light = paletteConfig(false);
  const dark = paletteConfig(true);
  assert.deepEqual(
    light.range.category,
    CATEGORICAL.map((c) => c.light)
  );
  assert.deepEqual(
    dark.range.category,
    CATEGORICAL.map((c) => c.dark)
  );
  assert.deepEqual(dark.range.ramp, [...SEQUENTIAL.dark]);
  assert.equal(light.mark.color, "#0072b2");
  assert.equal(dark.text.color, INK[0]!.dark);
  assert.equal(dark.rule.color, NEUTRAL.connector.dark);
});

// --- the chart specs ---
const VIS = path.join(process.cwd(), "visualizations");
type Spec = Record<string, unknown>;
async function loadSpecs(): Promise<{ name: string; spec: Spec }[]> {
  const out = [];
  for (const dir of [VIS, path.join(VIS, "en")]) {
    for (const file of (await readdir(dir)).filter((f) => f.endsWith(".vl.json")).sort()) {
      const spec = JSON.parse(await readFile(path.join(dir, file), "utf8")) as Spec;
      out.push({ name: path.relative(VIS, path.join(dir, file)), spec });
    }
  }
  return out;
}

const HEX = /#(?:[0-9a-f]{6}|[0-9a-f]{3})(?![0-9a-z])/gi;
const SKIP_KEYS = new Set(["data", "datasets", "resolve"]);
const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const sameArray = (a: unknown, b: readonly string[]) =>
  Array.isArray(a) && a.length === b.length && a.every((v, i) => String(v).toLowerCase() === b[i]);

/** Every string in a spec outside its data, with the key it sits under. */
function* strings(node: unknown, key = "", where = ""): Generator<[string, string, string]> {
  if (typeof node === "string") yield [node, key, where];
  else if (Array.isArray(node)) {
    if (sameArray(node, DIVERGING.light)) return;
    for (const [i, v] of node.entries()) yield* strings(v, key, `${where}[${i}]`);
  } else if (isObj(node)) {
    for (const [k, v] of Object.entries(node)) {
      if (!SKIP_KEYS.has(k)) yield* strings(v, k, `${where}.${k}`);
    }
  }
}

/** Every view node (with mark or encoding) in a spec, layers and panels included. */
function* views(node: unknown): Generator<Record<string, unknown>> {
  if (!isObj(node)) return;
  if ("mark" in node || "encoding" in node) yield node;
  for (const key of ["layer", "vconcat", "hconcat", "concat"]) {
    const kids = node[key];
    if (Array.isArray(kids)) for (const kid of kids) yield* views(kid);
  }
  if (isObj(node.spec)) yield* views(node.spec);
}

const IN_SPEC = new Set([
  ...paletteTokens().map((t) => t.light),
  ...DIVERGING.light,
  ON_FILL.light,
  ON_FILL.dark,
]);
const COLOR_KEY = /^(color|fill|stroke)$|Color$/;

test("charts use only palette colours, written as hex", async () => {
  const bad: string[] = [];
  for (const { name, spec } of await loadSpecs()) {
    for (const [value, key, where] of strings(spec)) {
      for (const hex of value.match(HEX) ?? []) {
        if (!IN_SPEC.has(hex.toLowerCase())) bad.push(`${name}${where}: ${hex}`);
      }
      const colorSlot =
        COLOR_KEY.test(key) || /\.(color|fill|stroke)(\.condition)?\.value$/.test(where);
      if (colorSlot && !value.startsWith("#") && value !== "transparent") {
        bad.push(`${name}${where}: "${value}" is not a palette hex`);
      }
      if (key === "scheme") bad.push(`${name}${where}: named scheme "${value}"`);
    }
  }
  assert.deepEqual(bad, []);
});

type Channel = Record<string, unknown>;
const channelOf = (view: Spec, ch: string) => {
  const enc = view.encoding;
  return isObj(enc) && isObj(enc[ch]) ? (enc[ch] as Channel) : undefined;
};
const rangeOf = (ch?: Channel) => (isObj(ch?.scale) ? ch.scale.range : undefined);
const domainOf = (ch?: Channel) => (isObj(ch?.scale) ? ch.scale.domain : undefined);

/** The dash or opacity a category gets, so two lines of one hue can still be told apart. */
function secondary(view: Spec, color: Channel, i: number): string {
  const parts = ["strokeDash", "opacity"].map((name) => {
    const other = channelOf(view, name);
    const range = rangeOf(other);
    if (!Array.isArray(range) || other?.field !== color.field) return "";
    const domain = domainOf(color);
    const otherDomain = domainOf(other);
    const at =
      Array.isArray(domain) && Array.isArray(otherDomain) ? otherDomain.indexOf(domain[i]) : i;
    return JSON.stringify(range[at] ?? null);
  });
  return parts.join("|");
}

test("series in one chart are told apart by colour, or by dash where colour is not enough", async () => {
  const bad: string[] = [];
  for (const { name, spec } of await loadSpecs()) {
    for (const view of views(spec)) {
      for (const chName of ["color", "fill", "stroke"]) {
        const ch = channelOf(view, chName);
        const range = rangeOf(ch);
        if (!ch || !Array.isArray(range) || sameArray(range, DIVERGING.light)) continue;
        const hexes = range.map((c) => String(c).toLowerCase());
        if (ch.type === "quantitative") continue;
        for (let i = 0; i < hexes.length; i++) {
          for (let j = i + 1; j < hexes.length; j++) {
            const tell = secondary(view, ch, i) !== secondary(view, ch, j);
            const pair = `${name} ${chName} ${hexes[i]}/${hexes[j]}`;
            for (const { mode, pick } of MODES) {
              const [a, b] = [pick(hexes[i]!), pick(hexes[j]!)];
              if (a === b) {
                if (!tell) bad.push(`${pair}: same colour without a dash or opacity`);
                continue;
              }
              if (deltaE(a, b) < 15) bad.push(`${pair}: ${mode} ΔE ${deltaE(a, b).toFixed(1)}`);
              const cvd = cvdDeltaE(a, b);
              if (cvd < 6 || (cvd < 8 && !tell)) bad.push(`${pair}: ${mode} CVD ${cvd.toFixed(1)}`);
            }
          }
        }
      }
    }
  }
  assert.deepEqual([...new Set(bad)], []);
});

const markType = (view: Spec) => (isObj(view.mark) ? view.mark.type : view.mark) as string;
/** Fixed colours a view paints with: mark properties, channel values and scale ranges. */
function viewColors(view: Spec, props: string[]): string[] {
  const out: string[] = [];
  const mark = isObj(view.mark) ? view.mark : {};
  for (const p of props) if (typeof mark[p] === "string") out.push(mark[p] as string);
  for (const ch of props) {
    const def = channelOf(view, ch);
    if (typeof def?.value === "string") out.push(def.value);
    const conds = def?.condition;
    for (const c of Array.isArray(conds) ? conds : conds ? [conds] : []) {
      if (isObj(c) && typeof c.value === "string") out.push(c.value);
    }
    const range = rangeOf(def);
    if (Array.isArray(range) && !sameArray(range, DIVERGING.light)) {
      out.push(...range.filter((c): c is string => typeof c === "string"));
    }
  }
  return out.filter((c) => c.startsWith("#")).map((c) => c.toLowerCase());
}

const ON_FILL_INKS = new Set([ON_FILL.light, ON_FILL.dark]);
const INKS = new Set(INK.map((t) => t.light));

test("lines stand out from the page and text wears ink, never a series colour", async () => {
  const bad: string[] = [];
  for (const { name, spec } of await loadSpecs()) {
    for (const view of views(spec)) {
      const type = markType(view);
      if (type === "line" || type === "rule" || type === "trail") {
        for (const hex of viewColors(view, ["color", "stroke"])) {
          for (const { mode, surface, pick } of MODES) {
            const ratio = contrastRatio(pick(hex), surface);
            if (ratio < 3) bad.push(`${name} ${type} ${hex}: ${mode} ${ratio.toFixed(2)}:1`);
          }
        }
      }
      if (type === "text") {
        for (const hex of viewColors(view, ["color", "fill"])) {
          if (!INKS.has(hex) && !ON_FILL_INKS.has(hex)) bad.push(`${name} text in ${hex}`);
        }
      }
    }
  }
  assert.deepEqual([...new Set(bad)], []);
});

test("scales named in expressions exist after compiling", async () => {
  const bad: string[] = [];
  for (const { name, spec } of await loadSpecs()) {
    const used = new Set<string>();
    for (const [value] of strings(spec)) {
      for (const m of value.matchAll(/scale\(\s*['"]([^'"]+)['"]/g)) used.add(m[1]!);
    }
    if (used.size === 0) continue;
    const compiled = JSON.stringify(vegaLite.compile(spec as never).spec);
    for (const scale of used) {
      if (!compiled.includes(`"name":"${scale}"`)) bad.push(`${name}: no scale "${scale}"`);
    }
  }
  assert.deepEqual(bad, []);
});

test("dark mode leaves no light palette colour behind", async () => {
  const lightOnly = new Set(
    paletteTokens()
      .filter((t) => t.light !== t.dark)
      .map((t) => t.light)
  );
  const bad: string[] = [];
  for (const { name, spec } of await loadSpecs()) {
    for (const width of [360, 1024]) {
      const dark = adaptChartSpecForViewport(spec, width, { isDark: true });
      for (const [value, , where] of strings(dark)) {
        for (const hex of value.match(HEX) ?? []) {
          if (lightOnly.has(hex.toLowerCase())) bad.push(`${name}@${width}${where}: ${hex}`);
        }
      }
    }
  }
  assert.deepEqual([...new Set(bad)], []);
});
