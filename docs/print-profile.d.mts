import type { ClinicDistrictRow, DistrictCommutingRow, DistrictRow } from "./explorer-logic.mjs";

export const PRINT_SUPPRESSED_LABEL: Readonly<{ cs: string; en: string }>;

export interface PrintDomNode {
  textContent: string | null;
  getAttribute: (name: string) => string | null;
  setAttribute: (name: string, value: string) => void;
  replaceChildren: (...nodes: unknown[]) => void;
}

export interface PrintDomDocument {
  body?: { appendChild: (node: unknown) => unknown } | null;
  getElementById?: (id: string) => PrintDomNode | null;
  createElement: (tag: string) => PrintDomNode;
}

export interface PrintMetricItem {
  label: string;
  value: string;
  suppressed: boolean;
  detail: string;
}

export interface PrintTableSection {
  heading: string;
  columns: string[];
  rows: string[][];
}

export interface PrintProfileModel {
  kind: "district" | "region";
  locale: "cs" | "en";
  eyebrow: string;
  title: string;
  subtitle: string;
  canonicalUrl: string;
  metrics: PrintMetricItem[];
  sections: PrintTableSection[];
  caveats: string[];
  sourcesLine: string;
  citationLine: string;
}

export function buildDistrictPrintModel(opts: {
  districtCode: string;
  ndrDistrictRows?: Array<Record<string, unknown>>;
  ndrTrendRows?: Array<Record<string, unknown>>;
  clinicDistrictRows?: ClinicDistrictRow[];
  clinicSiteRows?: Array<{ district_code?: string; region_code?: string }> | null;
  commutingRows?: DistrictCommutingRow[];
  cdsRegionRows?: Array<Record<string, unknown>>;
  hospRegionRows?: Array<Record<string, unknown>>;
  snapshotDate?: string;
  locale?: "cs" | "en";
}): PrintProfileModel | null;

export function buildRegionPrintModel(opts: {
  regionCode: string;
  ndrRegionRows?: Array<Record<string, unknown>>;
  ndrTrendRows?: Array<Record<string, unknown>>;
  clinicRegionRows?: Array<Record<string, unknown>>;
  clinicSiteRows?: Array<{ district_code?: string; region_code?: string }> | null;
  cdsRegionRows?: Array<Record<string, unknown>>;
  hospRegionRows?: Array<Record<string, unknown>>;
  prescribingRegionRows?: Array<Record<string, unknown>>;
  snapshotDate?: string;
  locale?: "cs" | "en";
}): PrintProfileModel | null;

export function ensurePrintSheetContainer(doc?: PrintDomDocument): PrintDomNode;

export function renderPrintProfileSheet(
  model: PrintProfileModel | null,
  container?: PrintDomNode | null
): boolean;

export function openDistrictPrintProfile(opts: {
  districtCode: string;
  rootPrefix?: string;
  locale?: "cs" | "en";
  ndrDistrictRows?: DistrictRow[];
  ndrTrendRows?: Array<Record<string, unknown>>;
  clinicDistrictRows?: ClinicDistrictRow[];
  commutingRows?: DistrictCommutingRow[];
  snapshotDate?: string;
  announceStatus?: (msg: string) => void;
}): Promise<boolean>;

export function openRegionPrintProfile(opts: {
  regionCode: string;
  rootPrefix?: string;
  locale?: "cs" | "en";
  ndrRegionRows?: Array<Record<string, unknown>>;
  ndrTrendRows?: Array<Record<string, unknown>>;
  snapshotDate?: string;
  announceStatus?: (msg: string) => void;
}): Promise<boolean>;
