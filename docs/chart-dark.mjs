// Dark mode for a chart spec: every palette colour becomes its own dark step, nothing else moves.
// One rule driven by the palette, so a colour outside it fails the palette test instead of glaring at night.
import { DIVERGING, ON_FILL, darkColorMap } from "./chart-palette.mjs";

const DARK = darkColorMap();
const HEX = /#[0-9a-f]{6}(?![0-9a-z])/gi;
// Rows are data, never colours.
const SKIP_KEYS = new Set(["data", "datasets"]);

const isDiverging = (list) =>
  list.length === DIVERGING.light.length &&
  list.every((v, i) => String(v).toLowerCase() === DIVERGING.light[i]);

/** A copy of a spec (or any part of it) with each light palette hex swapped for its dark step. */
export function darkenSpec(node) {
  if (typeof node === "string")
    return node.replace(HEX, (hex) => DARK.get(hex.toLowerCase()) ?? hex);
  // The diverging map keeps its light fills, see DIVERGING in chart-palette.mjs.
  if (Array.isArray(node)) return isDiverging(node) ? [...node] : node.map(darkenSpec);
  if (!node || typeof node !== "object") return node;
  return Object.fromEntries(
    Object.entries(node).map(([k, v]) => [k, SKIP_KEYS.has(k) ? v : darkenSpec(v)])
  );
}

const OPPOSITE_INK = new Map([
  [ON_FILL.light, ON_FILL.dark],
  [ON_FILL.dark, ON_FILL.light],
]);
const opposite = (color) => OPPOSITE_INK.get(String(color).toLowerCase());

/**
 * The halo under a map label: the same text in the opposite on-fill ink, or null when the label
 * does not wear on-fill ink. Fixed white labels get a dark halo; labels that switch ink with the
 * fill get the switched-around condition.
 */
export function labelHalo(layer) {
  const mark = layer.mark;
  if (typeof mark !== "object" || mark.type !== "text") return null;
  const stroke = { strokeWidth: 2.5, strokeJoin: "round" };
  const encoding = { ...layer.encoding, tooltip: null };
  if (String(mark.color).toLowerCase() === ON_FILL.light) {
    return {
      ...layer,
      mark: { ...mark, ...stroke, color: ON_FILL.dark, stroke: ON_FILL.dark },
      encoding,
    };
  }
  const color = layer.encoding?.color;
  const cond = color?.condition;
  if (!cond || Array.isArray(cond) || !opposite(cond.value) || !opposite(color.value)) return null;
  const flipped = {
    condition: { ...cond, value: opposite(cond.value) },
    value: opposite(color.value),
  };
  return {
    ...layer,
    mark: { ...mark, ...stroke },
    encoding: { ...encoding, color: flipped, stroke: flipped },
  };
}
