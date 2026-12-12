export type CoverageLang = "cs" | "en";

export type CoverageDeviceRow = {
  category: string;
  reimbursement_group?: string | null;
  prescription_limit?: string | null;
  approval_flag?: string | null;
  supplement?: string | null;
  unit?: string | null;
  reimbursement_czk?: number | null;
  reimbursement_tier2_czk?: number | null;
  max_copay_czk?: number | null;
  quantity_limit?: number | null;
  period_months?: number | null;
  annual_uhs_limit_czk?: number | null;
  effective_date?: string | null;
};

export type CoverageItem = {
  category: string;
  label: string;
  total: number;
  noCopay: number;
  noCopayText: string;
  copay: string;
  reimbursement: string;
  prescribers: string;
  approval: string;
  quantity: string;
  note: string;
};

export const COVERAGE_CATEGORY_ORDER: string[];
export const COVERAGE_EXCLUDED_CATEGORIES: string[];
export type CoverageField = Exclude<keyof CoverageItem, "category" | "total" | "noCopay">;
export const COVERAGE_FIELD_LABELS: Record<CoverageLang, Record<CoverageField, string>>;
export const COVERAGE_CATEGORY_LABELS: Record<CoverageLang, Record<string, string>>;
export function formatCoverageDate(iso: string, lang?: CoverageLang): string;
export function coverageAsOf(rows: CoverageDeviceRow[]): string | null;
export function coverageDisclaimer(asOfIso: string, lang?: CoverageLang): string;
export function coverageSummary(
  rows: CoverageDeviceRow[],
  options?: { lang?: CoverageLang; seeAlso?: string }
): CoverageItem[];
