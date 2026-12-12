import type { VzpChangelogRow, VzpDeviceRow } from "./explorer-logic.mjs";

export type CompareDeviceRow = VzpDeviceRow & {
  prescription_limit?: string | null;
  prescription_limit_tier2?: string | null;
  quantity_limit?: number | null;
  effective_date?: string | null;
};

export interface CompareDomNode {
  hidden: boolean;
  replaceChildren: (...nodes: unknown[]) => void;
}

export interface CompareDomButton {
  textContent: string | null;
}

export const MAX_COMPARE_DEVICES: number;

export function isValidVzpCode(raw: unknown): boolean;

export function parseDeviceUrlState(
  params: URLSearchParams,
  validCodes?: ReadonlySet<string> | null
): {
  focusedCode: string;
  compareCodes: string[];
  category: string;
};

export function writeDeviceUrlState(
  params: URLSearchParams,
  opts?: {
    focusedCode?: string;
    compareCodes?: string[];
    locale?: "cs" | "en";
  }
): void;

export function buildDeviceShareUrl(
  baseHref: string,
  opts?: {
    code?: string;
    compareCodes?: string[];
    locale?: "cs" | "en";
  }
): string;

export function toggleCompareCode(
  currentCodes: string[],
  code: string,
  max?: number
): {
  codes: string[];
  changed: boolean;
  action: "added" | "removed" | "limit" | "invalid";
  limitReached: boolean;
};

export function matchDeviceChangelog(
  vzpCode: string,
  changelogRows: VzpChangelogRow[]
): VzpChangelogRow[];

export interface DeviceComparisonRow {
  key: string;
  label: string;
  isCode?: boolean;
  isList?: boolean;
  values: Array<string | string[]>;
}

export function buildDeviceComparisonRows(
  devices: CompareDeviceRow[],
  changelogRows?: VzpChangelogRow[],
  locale?: "cs" | "en"
): DeviceComparisonRow[];

export function renderDeviceCompareTray(opts: {
  container: CompareDomNode | null;
  devices: CompareDeviceRow[];
  changelogRows?: VzpChangelogRow[];
  locale?: "cs" | "en";
  onRemove?: (vzpCode: string) => void;
  onClear?: () => void;
  onCopyCompareLink?: (btn: CompareDomButton) => void;
  onSelectForCalc?: (vzpCode: string) => void;
}): boolean;
