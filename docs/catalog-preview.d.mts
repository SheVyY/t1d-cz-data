export interface CatalogEntry {
  name: string;
  section?: string | number;
  excelSheetName?: string;
  titleCs: string;
  titleEn?: string;
  rowCount?: number;
  timeRange?: string;
  sdcModeCs?: string;
  sourceIds?: string[];
}

export interface CatalogResourceField {
  name: string;
  type?: string;
  description?: string;
  constraints?: { required?: boolean };
}

export interface CatalogResource {
  name?: string;
  description?: string;
  schema?: {
    fields?: CatalogResourceField[];
    primaryKey?: string[];
  };
}

export interface StarterSnippet {
  id: "duckdb" | "python" | "r" | "curl";
  label: string;
  code: string;
}

export interface TableCitations {
  apa: string;
  bibtex: string;
}

export interface FormattedPreviewCell {
  text: string;
  isSdc: boolean;
  isEmpty: boolean;
}

export const PORTAL_BASE: string;
export const DUCKDB_SHELL_URL: string;
export const PREVIEW_ROW_LIMIT: number;
export const SAFE_DATASET_ID: RegExp;

export function buildDatasetteLiteUrl(datasetName: string): string | null;
export function buildPreviewJsonUrl(datasetName: string, rootPrefix?: string): string | null;
export function buildPreviewsBundleUrl(rootPrefix?: string): string;
export function buildDuckDbQuery(datasetName: string): string;
export function buildStarterSnippets(datasetName: string): StarterSnippet[];
export function buildTableCitations(
  entry: CatalogEntry,
  opts?: {
    isEn?: boolean;
    snapshotDate?: string | null;
    version?: string | null;
    accessDate?: Date | null;
  }
): TableCitations;
export function extractPreviewRows(
  payload: unknown,
  limit?: number
): { totalRows: number; rows: Array<Record<string, unknown>> };
export function isSdcSuppressedCell(
  row: Record<string, unknown> | null | undefined,
  colName: string,
  entry: CatalogEntry | null | undefined
): boolean;
export function formatPreviewCell(
  value: unknown,
  colName: string,
  row: Record<string, unknown> | null | undefined,
  entry: CatalogEntry | null | undefined,
  isEn?: boolean
): FormattedPreviewCell;
export function renderPreviewContent(opts: {
  entry: CatalogEntry;
  payload: unknown;
  resource?: CatalogResource | null;
  isEn?: boolean;
  limit?: number;
}): any;
export function renderPreviewError(isEn?: boolean): any;
export function tableKeywordsFor(entry: CatalogEntry | null | undefined): string;
export function matchesCatalogQuery(
  entry: CatalogEntry,
  resource: CatalogResource | null | undefined,
  rawQuery: string
): boolean;
