export interface ExplorerMetricDef {
  id: string;
  source: "ndr" | "rates";
  cohort?: string;
  field: string;
  ciLow: string;
  ciHigh: string;
  patientsField: string;
  popField?: string;
  unit: "pct" | "rate";
  scaleMode: "sequential" | "diverging";
  domain: [number, number];
  labelCs: string;
  labelEn: string;
  unitLabelCs: string;
  unitLabelEn: string;
}

export interface RegionPoint {
  year: number;
  value: number | null;
  ciLow: number | null;
  ciHigh: number | null;
  patients: number | null;
  suppressed: boolean;
}

export interface RegionSeriesItem {
  code: string;
  name: string;
  nameCs: string;
  points: Map<number, RegionPoint>;
}

export interface MetricSeriesBundle {
  metric: ExplorerMetricDef;
  years: number[];
  latestYear: number;
  czByYear: Map<number, number | null>;
  benchmarkMode: "national_exact" | "weighted_regional_mean";
  byRegion: Map<string, RegionSeriesItem>;
  regions: RegionSeriesItem[];
}

export const MAX_SELECTED_REGIONS: number;
export function regionSeriesColor(index: number, dark?: boolean): string | null;
export const DEFAULT_SELECTED_REGIONS: string[];
export const REGION_ABBR_CS: Record<string, string>;
export const REGION_ABBR_EN: Record<string, string>;
export const EXPLORER_METRICS: ExplorerMetricDef[];

export function getMetricDef(metricId: string): ExplorerMetricDef;
export function buildMetricSeries(
  metricId: string,
  opts: {
    regionRows?: Record<string, unknown>[];
    trendRows?: Record<string, unknown>[];
    rateRows?: Record<string, unknown>[];
    locale?: "cs" | "en";
  }
): MetricSeriesBundle;
export function resolveDirectLabelY<T extends { id: string; targetY: number }>(
  items: T[],
  opts?: { minY?: number; maxY?: number; minGap?: number }
): Array<T & { labelY: number; shifted: boolean }>;
export function projectCzEqualArea(lon: number, lat: number): [number, number];
export function buildCzMapPaths(
  features: Array<{
    properties?: Record<string, unknown>;
    geometry?: { type: string; coordinates: unknown };
  }>,
  width?: number,
  height?: number,
  pad?: number
): Array<{
  code: string;
  nameCs: string;
  nameEn: string;
  d: string;
  labelX: number;
  labelY: number;
  calloutX: number;
  calloutY: number;
}>;
export function resolveMapFill(
  value: number | null,
  benchmark: number | null,
  metric: ExplorerMetricDef,
  dark?: boolean
): { fill: string; ink: string; suppressed: boolean };
export function formatMetricValue(
  val: number | null,
  unit: "pct" | "rate",
  locale?: "cs" | "en"
): string;
export function formatBenchmarkDiff(
  val: number | null,
  benchmark: number | null,
  unit: "pct" | "rate",
  locale?: "cs" | "en",
  opts?: { withUnit?: boolean }
): string;
export function filterRegionsByQuery(
  regions: RegionSeriesItem[],
  query: string
): RegionSeriesItem[];
export function buildRegionTableRows(
  seriesData: MetricSeriesBundle,
  year: number,
  sort?: { key: string; dir: "asc" | "desc" },
  locale?: "cs" | "en"
): Array<{
  year: number;
  code: string;
  name: string;
  value: number | null;
  diff: number | null;
  ciLow: number | null;
  ciHigh: number | null;
  patients: number | null;
  suppressed: boolean;
}>;

export interface ExplorerUrlState {
  metricId?: string;
  view?: "line" | "map" | "table";
  selected?: string[];
  year?: number;
}
export const DEFAULT_METRIC_ID: string;
export function parseExplorerUrlState(
  params: URLSearchParams,
  opts?: { maxSelected?: number }
): ExplorerUrlState;
export function writeExplorerUrlState(
  params: URLSearchParams,
  state: {
    metricId: string;
    view: "line" | "map" | "table";
    selected: string[];
    year: number;
    latestYear: number;
  }
): void;
export function shortRegionName(name: string): string;
export function explorerSourceLine(metric: ExplorerMetricDef, locale?: "cs" | "en"): string;
export function explorerLimitLine(metric: ExplorerMetricDef, locale?: "cs" | "en"): string;
export function explorerExportFilename(
  metricId: string,
  view: "line" | "map" | "table",
  range: { years?: number[]; year?: number },
  ext: string
): string;
export interface ExplorerCsvRow {
  year: number;
  code: string;
  name: string;
  value: number | null;
  ciLow: number | null;
  ciHigh: number | null;
  patients: number | null;
}
export function buildLineCsvRows(
  seriesData: MetricSeriesBundle,
  selectedCodes: string[],
  benchmarkName: string
): ExplorerCsvRow[];
