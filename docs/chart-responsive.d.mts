export { attachChartTapReadout, fitSvgTextsToViewport } from "./chart-touch.mjs";
export function buildVegaEmbedOpts(opts: {
  expressionInterpreter?: unknown;
  formatLocale?: unknown;
  isDark?: boolean;
  font?: string;
}): any;
export function adaptChartSpecForViewport(
  spec: any,
  mountWidth: number,
  opts?: { isDark?: boolean }
): any;
export function growRowsAfterRender(view: any, spec: any): Promise<boolean>;
export function concatOverflowPx(view: any, spec: any, mountWidth: number): number;
export function narrowConcatPanels(spec: any, excess: number): any;
export function labelChartSvg(mount: any, spec: any): void;
