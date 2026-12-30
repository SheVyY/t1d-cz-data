export const ALLOWED_SOURCE_HOSTS: Set<string>;
export const UHS_ANNUAL_LIMITS_2026: {
  "05.02.04.02": number;
  "05.02.05.01": number;
  "05.02.05.01_lower": number;
};

export type VzpDeviceRow = {
  vzp_code: string;
  category: string;
  name: string;
  supplement?: string | null;
  manufacturer?: string | null;
  manufacturer_name?: string | null;
  distributor?: string | null;
  reimbursement_group?: string | null;
  pack_size?: number | null;
  unit?: string | null;
  reimbursement_czk?: number | null;
  max_price_czk?: number | null;
  max_copay_czk?: number | null;
  unit_reimbursement_czk?: number | null;
  unit_max_copay_czk?: number | null;
  reimbursement_tier2_czk?: number | null;
  annual_uhs_limit_czk?: number | null;
  period_months?: number | null;
  approval_flag?: string | null;
  effective_date?: string | null;
};

export type DistrictRow = {
  district_code: string;
  district_name: string;
  region_code: string;
  region_name: string;
  cohort: string;
  patients: number | null;
  pct_any_sensor: number | null;
  pct_pump: number | null;
  clinics_total?: number | null;
  clinics_adult?: number | null;
  clinics_paediatric?: number | null;
};

export type ClinicDistrictRow = {
  district_code: string;
  total_sites: number;
  adult_diabetology_sites: number;
  paediatric_diabetology_sites: number;
  both_diabetology_sites?: number;
};

export type DistrictCommutingRow = {
  year: number;
  district_code: string;
  category: "cgm_sensor" | "insulin_pump" | string;
  out_of_district_prescribed_packages?: number | null;
  out_of_district_prescribing_pct?: number | null;
  out_of_region_prescribing_pct?: number | null;
  top_dest_district_name?: string | null;
  top_dest_share_pct?: number | null;
  national_out_of_district_prescribing_pct?: number | null;
  suppression_flag?: string;
};

export type DistrictRateRow = {
  year: number;
  district_code: string;
  pop_total?: number | null;
  pop_0_19?: number | null;
  youth_0_19_patients?: number | null;
  youth_0_19_per_100k?: number | null;
  youth_0_19_per_100k_ci_low?: number | null;
  youth_0_19_per_100k_ci_high?: number | null;
  insulin_only_all_patients?: number | null;
  insulin_only_all_crude_per_100k?: number | null;
  clinics_per_100k?: number | null;
  suppression_flag?: string;
};

export type EnrichedDistrictRow = DistrictRow & {
  clinics_total: number | null;
  clinics_adult: number | null;
  clinics_paediatric: number | null;
  clinics_both: number | null;
  commuting: { cgm: DistrictCommutingRow | null; pump: DistrictCommutingRow | null };
  rates: DistrictRateRow | null;
};

export type SortState = { key: string; dir: "asc" | "desc" };

export function isSafeOfficialUrl(raw: string): boolean;
export function fmtCzk(val: number | null | undefined, locale?: "cs" | "en"): string;
export function normQuery(s: unknown): string;
export function createTextMatcher(
  query: string | null | undefined,
  texts: Iterable<string>
): (text: string) => boolean;
export function compareNullableNum(
  a: number | null | undefined,
  b: number | null | undefined,
  dir: "asc" | "desc"
): number;
export function formatVzpLimitOrTerm(s: Partial<VzpDeviceRow>, locale?: "cs" | "en"): string;
export function districtHiddenLabel(locale?: "cs" | "en"): string;
export function formatDistrictPct(val: number | null | undefined): string;
export function formatClinicsCount(total: number | null | undefined, locale?: "cs" | "en"): string;
export function formatClinicsPaediatric(
  paediatric: number | null | undefined,
  locale?: "cs" | "en"
): string;
export function formatClinicsSummary(
  total: number | null | undefined,
  paediatric: number | null | undefined,
  locale?: "cs" | "en"
): string;
export type DistrictSortKey =
  "district_name" | "region_name" | "patients" | "pct_any_sensor" | "pct_pump" | "clinics_total";
export interface DistrictSort {
  key: DistrictSortKey;
  dir: "asc" | "desc";
}
export const DEFAULT_DISTRICT_SORT: Readonly<DistrictSort>;
export function defaultDistrictSortDir(key: string): "asc" | "desc";
export function parseDistrictSort(raw: string | null | undefined): DistrictSort;
export function serializeDistrictSort(
  sort: { key?: string; dir?: string } | null | undefined
): string;
export function formatExactDistrictPct(
  numerator: number | null | undefined,
  denominator: number | null | undefined,
  fallbackPct: number | null | undefined,
  locale?: "cs" | "en"
): string;
export function filterAndSortVzpRows(
  allRows: VzpDeviceRow[],
  opts: {
    category: string;
    query: string;
    zeroOnly: boolean;
    sort: SortState;
    locale?: "cs" | "en";
  }
): { inCategoryCount: number; rows: VzpDeviceRow[] };
export function mergeDistrictClinics(
  districtRows: DistrictRow[],
  clinicDistrictRows: ClinicDistrictRow[]
): DistrictRow[];
export function enrichDistrictRows(
  ndrRows: DistrictRow[],
  clinicRows: ClinicDistrictRow[],
  commutingRows: DistrictCommutingRow[],
  rateRows: DistrictRateRow[]
): {
  rows: EnrichedDistrictRow[];
  czRates: {
    youthPer100k: number | null;
    allCrudePer100k: number | null;
    clinicsPer100k: number | null;
  };
  commutingYear: number;
  commutingBenchmarks: { cgm: number | null; pump: number | null };
};
export function filterAndSortDistrictRows(
  allRows: DistrictRow[],
  opts: { cohort: string; query: string; region?: string; sort: SortState; locale?: "cs" | "en" }
): { cohortCount: number; rows: DistrictRow[] };
export function serializeSafeCsv(
  columns: Array<{ key: string; label: string }>,
  rows: Array<Record<string, unknown>>
): string;
export function inferSensorWearDays(row: Partial<VzpDeviceRow> | null | undefined): number;
export function resolveAnnualUhsLimit(
  sensor: Partial<VzpDeviceRow> | null | undefined,
  indicationTier?: "standard" | "lower_11_14"
): number;
export function calculateAnnualCgmBudget(opts: {
  sensor: VzpDeviceRow;
  transmitter?: VzpDeviceRow | null;
  transmitterCountPerYear?: number;
  indicationTier?: "standard" | "lower_11_14";
  wearDays?: number;
}): {
  uhsGroup: string;
  annualLimitCzk: number;
  wearDays: number;
  packSize: number;
  daysPerPack: number;
  neededPacksFor365: number;
  transmitterCount: number;
  transmitterReimbTotal: number;
  remainingLimitForSensors: number;
  reimbursedPacks: number;
  uncoveredPacks: number;
  coveredDays: number;
  uncoveredDays: number;
  reimbursedUsedCzk: number;
  unusedLimitCzk: number;
  inLimitCopayCzk: number;
  outOfLimitSelfPayCzk: number;
  totalAnnualPatientCostCzk: number;
  coversFullYear: boolean;
};

export type VzpChangelogRow = {
  previous_version: number;
  current_version: number;
  effective_date: string | null;
  change_type: "added" | "removed" | "changed";
  vzp_code: string;
  category: string;
  reimbursement_group: string | null;
  name: string;
  manufacturer_name: string | null;
  changed_field: string;
  before_value: string | null;
  after_value: string | null;
  reimbursement_czk: number | null;
  max_copay_czk: number | null;
};

export function withEditionDates(changelog: {
  rows?: VzpChangelogRow[];
  editions?: { version: number; effective_date: string }[];
}): (VzpChangelogRow & { edition_date: string })[];
export function formatVzpChangelogEntry(
  row: VzpChangelogRow & { edition_date?: string },
  locale?: "cs" | "en"
): {
  versionRange: string;
  effectiveDate: string;
  changeLabel: string;
  categoryLabel: string;
  detail: string;
  reimbursementText: string;
  copayText: string;
};
export function formatCgmDeviceOption(
  row: Partial<VzpDeviceRow>,
  locale?: "cs" | "en"
): {
  title: string;
  meta: string;
  groupKey: string;
  groupLabel: string;
};
export function getCompatibleTransmittersForSensor(
  sensor: Partial<VzpDeviceRow> | null | undefined,
  allTransmitters: VzpDeviceRow[]
): {
  items: VzpDeviceRow[];
  required: boolean;
  defaultCode: string;
  defaultCount: number;
  mayOutlastYear: boolean;
};
export function formatDaysCount(days: number, locale?: "cs" | "en"): string;
export const CZ_REGION_NAMES_EN: Record<string, string>;
export function translateRegionName(name: string | null | undefined, locale?: "cs" | "en"): string;
export function translateProvenanceField(
  value: string | null | undefined,
  locale?: "cs" | "en"
): string;
export function formatVzpTableDisplay(
  row: Partial<VzpDeviceRow>,
  locale?: "cs" | "en"
): { name: string; supplement: string };

export type CgmApprovalRegime = "none" | "first_prescription" | "after_month_8";

export type CgmIndicationOption = {
  value: string;
  label: string;
  budgetTier: "standard" | "lower_11_14";
  signalCode: string;
};

export type CgmSignalCodeEntry = {
  code: string;
  shortLabel: string;
  officialName: string;
  officialSupplement: string;
  effectiveDate: string | null;
  fromCatalog: boolean;
  approvalRegime: CgmApprovalRegime;
  approvalLabel: string;
};

export type CgmSignalCodeResult = CgmSignalCodeEntry & {
  uhsGroup: string;
  indication: string;
  budgetTier: "standard" | "lower_11_14";
  isContinuation: boolean;
  continuation: CgmSignalCodeEntry;
};

export function getCgmIndicationOptions(
  uhsGroup: string | null | undefined,
  locale?: "cs" | "en"
): CgmIndicationOption[];

export function resolveCgmSignalCode(opts: {
  uhsGroup: string | null | undefined;
  indication?: string | null;
  vzpRows?: VzpDeviceRow[] | null;
  locale?: "cs" | "en";
}): CgmSignalCodeResult | null;
