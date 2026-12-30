// The one colour palette for every chart, the map and the region explorer, in light and dark mode.
// Specs name only the light hex; dark mode swaps it through darkColorMap(). The rules (colour
// distance, contrast, colour blindness) are checked in tests/web/chart-palette.test.ts.

/** Fonts written out in full: a downloaded chart leaves the page and its CSS variables behind. */
export const PUBLICATION_FONT =
  "'Geist', system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

/** Series hues in a fixed order: the first series is blue, the second orange, and so on. */
export const CATEGORICAL = Object.freeze([
  { name: "blue", light: "#0072b2", dark: "#3d9ee0" },
  { name: "orange", light: "#b45309", dark: "#e07f2c" },
  { name: "green", light: "#009e73", dark: "#1fae82" },
  { name: "violet", light: "#6d28d9", dark: "#8b4efa" },
  { name: "magenta", light: "#b5226d", dark: "#e85fc1" },
]);

/** "Other" and "rest" groups: a gray that stays apart from every series hue. */
export const OTHER = Object.freeze({ light: "#a8adb4", dark: "#5b656c" });

/** Missing or hidden data cells. */
export const EMPTY = Object.freeze({ light: "#e7e5e0", dark: "#26343c" });

// One hue from low to high. Fills only: the lightest light step is too faint for a line.
// Dark step 1 holds only 4.4:1 against either label ink, so no labels sit on it.
export const SEQUENTIAL = Object.freeze({
  light: Object.freeze(["#98c3e8", "#4293cf", "#096399", "#003658"]),
  dark: Object.freeze(["#1a547d", "#3184bf", "#6eb5ef", "#c9e5fe"]),
});

// Below / at / above a benchmark. The map keeps its light fills in dark mode, so labels inside
// the regions keep their contrast; the whole array is matched before single colours are swapped.
export const DIVERGING = Object.freeze({
  light: Object.freeze(["#0072b2", "#f5f4ef", "#b45309"]),
  dark: Object.freeze(["#0072b2", "#f5f4ef", "#b45309"]),
});

/** Supporting marks: highlight bands, connector lines, gaps between touching shapes. */
export const NEUTRAL = Object.freeze({
  band: Object.freeze({ light: "#e2e8f0", dark: "#2f3d4b" }),
  connector: Object.freeze({ light: "#838d98", dark: "#62778a" }),
  separator: Object.freeze({ light: "#faf9f6", dark: "#132028" }),
});

/** Text inks, darkest first. */
export const INK = Object.freeze([
  { light: "#111827", dark: "#e9f0f2" },
  { light: "#1f2937", dark: "#dce6eb" },
  { light: "#1e293b", dark: "#dce6eb" },
  { light: "#374151", dark: "#c0ced5" },
  { light: "#334155", dark: "#c0ced5" },
  { light: "#475569", dark: "#a4b5be" },
  { light: "#4b5563", dark: "#a4b5be" },
  { light: "#64748b", dark: "#8fa4af" },
]);

/**
 * Label inks that sit on a filled shape; the same in both modes because the fill decides.
 * Pure black, not slate: with a slate ink, mid-blue fills (luminance ~0.18-0.21) stay under 4.5:1
 * with both inks. White or black clears 4.58:1 on any fill.
 */
export const ON_FILL = Object.freeze({ light: "#ffffff", dark: "#000000" });

// Theme-only colours. SURFACE is what charts sit on; it is never written into a spec, because
// the white on-fill ink would then have two meanings in dark mode.
export const SURFACE = Object.freeze({ light: "#ffffff", dark: "#132028" });
export const GRID = Object.freeze({ light: "#e6e3da", dark: "#253844" });
export const DOMAIN = Object.freeze({ light: "#b8b4a8", dark: "#354e5e" });

/** Every light/dark pair a spec may use, for the dark swap and the palette test. */
export function paletteTokens() {
  return [
    ...CATEGORICAL,
    OTHER,
    EMPTY,
    ...SEQUENTIAL.light.map((light, i) => ({ light, dark: SEQUENTIAL.dark[i] })),
    ...Object.values(NEUTRAL),
    ...INK,
  ];
}

/** Light hex -> dark hex. Throws when one light colour would need two dark ones. */
export function darkColorMap(tokens = paletteTokens()) {
  const map = new Map();
  for (const { light, dark } of tokens) {
    const prev = map.get(light);
    if (prev && prev !== dark) throw new Error(`Palette: ${light} maps to ${prev} and ${dark}`);
    map.set(light, dark);
  }
  return map;
}

/** Ranges and defaults for the Vega-Lite config, so a colour a spec leaves out still comes from here. */
export function paletteConfig(isDark) {
  const mode = isDark ? "dark" : "light";
  return {
    range: {
      category: CATEGORICAL.map((c) => c[mode]),
      ordinal: [...SEQUENTIAL[mode]],
      ramp: [...SEQUENTIAL[mode]],
      heatmap: [...SEQUENTIAL[mode]],
      diverging: [...DIVERGING[mode]],
    },
    mark: { color: CATEGORICAL[0][mode] },
    text: { color: INK[0][mode] },
    rule: { color: NEUTRAL.connector[mode] },
  };
}

function channel(c) {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

/** WCAG relative luminance of a #rrggbb colour. */
export function luminance(hex) {
  const h = String(hex).replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => channel(parseInt(h.slice(i, i + 2), 16)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two #rrggbb colours. */
export function contrastRatio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** The label ink (white or black) that reads best on a fill. */
export function onFillInk(fill) {
  const white = contrastRatio(fill, ON_FILL.light);
  return white >= contrastRatio(fill, ON_FILL.dark) ? ON_FILL.light : ON_FILL.dark;
}
