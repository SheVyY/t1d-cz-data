export interface ColorPair {
  readonly light: string;
  readonly dark: string;
}
export const PUBLICATION_FONT: string;
export const CATEGORICAL: readonly (ColorPair & { readonly name: string })[];
export const OTHER: ColorPair;
export const EMPTY: ColorPair;
export const SEQUENTIAL: { readonly light: readonly string[]; readonly dark: readonly string[] };
export const DIVERGING: { readonly light: readonly string[]; readonly dark: readonly string[] };
export const NEUTRAL: {
  readonly band: ColorPair;
  readonly connector: ColorPair;
  readonly separator: ColorPair;
};
export const INK: readonly ColorPair[];
export const ON_FILL: ColorPair;
export const SURFACE: ColorPair;
export const GRID: ColorPair;
export const DOMAIN: ColorPair;
export function paletteTokens(): ColorPair[];
export function darkColorMap(tokens?: readonly ColorPair[]): Map<string, string>;
export function paletteConfig(isDark: boolean): {
  range: Record<"category" | "ordinal" | "ramp" | "heatmap" | "diverging", string[]>;
  mark: { color: string };
  text: { color: string };
  rule: { color: string };
};
export function luminance(hex: string): number;
export function contrastRatio(a: string, b: string): number;
export function onFillInk(fill: string): string;
