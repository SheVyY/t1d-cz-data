// Turns raw NR-04-68 prescribing cells into the two published tables and applies disclosure
// control. A cell is published only when its busiest month counts at least 5 persons under one code
// (pumps: all codes) and it rests on at least 3 prescribing providers (IČO), so no value describes
// fewer than 5 people or the
// prescribing of one or two providers (one provider can run several sites, so IČZ is not enough).
// Complementary suppression then covers each national total, which both tables share.
import type { DeviceCategory } from "./classify.ts";
import {
  assertMinimumRows,
  DevicePrescribingRegionRowSchema,
  DevicePrescribingSiteTypeRowSchema,
} from "./contracts.ts";
import { roundHalfUpDiv } from "./money.ts";
import {
  loadProviderRegions,
  MULTI_REGION,
  PRESCRIBER_REGION_EXTRA_LABELS_CS,
  UNKNOWN_REGION,
} from "./prescriber-region.ts";
import { CZ_REGIONS, SMALL_CELL_THRESHOLD } from "./regions.ts";
import { applyLineSuppression, type LineCell } from "./sdc-lines.ts";
import {
  aggregateUzisDevicePrescribing,
  PRESCRIBING_AGE_GROUPS,
  PRESCRIBING_CATEGORIES,
  SITE_TYPES,
  type PrescribingAggregate,
  type PrescribingCell,
} from "./uzis-device-prescribing.ts";

/** Fewer distinct prescribing providers than this would let a cell describe one or two of them. */
export const MIN_PRESCRIBING_PROVIDERS = 3;

type Measures = {
  suppression_flag: "none" | "primary";
  prescribing_sites: number | null;
  person_months: number | null;
  mean_monthly_persons: number | null;
  quantity: number | null;
  reimbursement_czk: number | null;
};

type Common = {
  year: number;
  provisional: boolean;
  months_covered: number;
  device_category: string;
  age_group: string;
};

export type PrescribingRegionRow = Common & { region_code: string; region_name: string } & Measures;
export type PrescribingSiteTypeRow = Common & { site_type: string } & Measures;

export type PrescribingSdcStats = { primary: number; complementary: number; published: number };

/**
 * People in the busiest month, counted so one person cannot add up across codes (#232). A pump is
 * one device per person, so pump codes add up; consumables and CGM parts come under several codes.
 */
export function busiestMonthPersons(cell: PrescribingCell): number {
  const counts = cell.device_category === "insulin_pump" ? cell.monthly : cell.monthlyByCode;
  return Math.max(0, ...counts.values());
}

/** Primary rule: busiest month below 5 persons, or fewer than 3 prescribing providers (IČO). */
export function isPrimarySuppressed(cell: PrescribingCell): boolean {
  return (
    busiestMonthPersons(cell) < SMALL_CELL_THRESHOLD ||
    cell.providers.size < MIN_PRESCRIBING_PROVIDERS
  );
}

const ORDER = (list: readonly string[]) => (v: string) => {
  const i = list.indexOf(v);
  return i < 0 ? list.length : i;
};
const REGION_ORDER = ORDER([
  ...Object.keys(CZ_REGIONS).filter((c) => c !== "CZ099"),
  MULTI_REGION,
  UNKNOWN_REGION,
]);
const CATEGORY_ORDER = ORDER(PRESCRIBING_CATEGORIES);
const AGE_ORDER = ORDER(PRESCRIBING_AGE_GROUPS);
const SITE_ORDER = ORDER(SITE_TYPES);

function measures(cell: PrescribingCell, hidden: boolean, monthsCovered: number): Measures {
  if (hidden) {
    return {
      suppression_flag: "primary",
      prescribing_sites: null,
      person_months: null,
      mean_monthly_persons: null,
      quantity: null,
      reimbursement_czk: null,
    };
  }
  return {
    suppression_flag: "none",
    prescribing_sites: cell.sites.size,
    person_months: cell.person_months,
    mean_monthly_persons:
      monthsCovered > 0 ? Math.round((cell.person_months * 10) / monthsCovered) / 10 : null,
    quantity: Math.round(cell.quantity),
    reimbursement_czk: roundHalfUpDiv(cell.reimbursement_milli_czk, 1000),
  };
}

/**
 * Builds `t1d-device-prescribing-by-region` and `t1d-device-prescribing-by-site-type` with primary
 * and complementary suppression. Rows are ordered by year, code and category, never by value.
 */
export function buildDevicePrescribingTables(agg: PrescribingAggregate): {
  regionRows: PrescribingRegionRow[];
  siteTypeRows: PrescribingSiteTypeRow[];
  stats: PrescribingSdcStats;
} {
  const state = new Map<PrescribingCell, LineCell>();
  const lineCell = (c: PrescribingCell) => {
    let s = state.get(c);
    if (!s) {
      s = { hidden: isPrimarySuppressed(c), weight: c.person_months };
      state.set(c, s);
    }
    return s;
  };
  const group = (map: Map<string, PrescribingCell>) => {
    const out = new Map<string, LineCell[]>();
    for (const c of map.values()) {
      const k = `${c.year}|${c.device_category}|${c.age_group}`;
      out.set(k, [...(out.get(k) ?? []), lineCell(c)]);
    }
    return out;
  };
  const regionLines = group(agg.byRegion);
  const siteLines = group(agg.bySiteType);
  const primary = [...state.values()].filter((s) => s.hidden).length;

  // Each national (year, category, age) total is split by region in one table and by site type in
  // the other, so both lines are protected and paired as partners sharing one total.
  const lines: LineCell[][] = [];
  const partners: Array<[number, number]> = [];
  for (const key of new Set([...regionLines.keys(), ...siteLines.keys()])) {
    const r = regionLines.get(key) ?? [];
    const s = siteLines.get(key) ?? [];
    lines.push(r, s);
    partners.push([lines.length - 2, lines.length - 1]);
  }
  const complementary = applyLineSuppression(lines, partners);

  const monthsCovered = (year: number) => agg.monthsByYear.get(year)?.size ?? 0;
  const common = (c: PrescribingCell): Common => ({
    year: c.year,
    provisional: monthsCovered(c.year) < 12,
    months_covered: monthsCovered(c.year),
    device_category: c.device_category,
    age_group: c.age_group,
  });
  const compare = (a: Common, b: Common, ka: number, kb: number) =>
    a.year - b.year ||
    ka - kb ||
    CATEGORY_ORDER(a.device_category) - CATEGORY_ORDER(b.device_category) ||
    AGE_ORDER(a.age_group) - AGE_ORDER(b.age_group);

  const regionRows: PrescribingRegionRow[] = [...agg.byRegion.values()]
    .map((c) => ({
      ...common(c),
      region_code: c.key,
      region_name: CZ_REGIONS[c.key] ?? PRESCRIBER_REGION_EXTRA_LABELS_CS[c.key] ?? c.key,
      ...measures(c, state.get(c)!.hidden, monthsCovered(c.year)),
    }))
    .sort((a, b) => compare(a, b, REGION_ORDER(a.region_code), REGION_ORDER(b.region_code)));
  const siteTypeRows: PrescribingSiteTypeRow[] = [...agg.bySiteType.values()]
    .map((c) => ({
      ...common(c),
      site_type: c.key,
      ...measures(c, state.get(c)!.hidden, monthsCovered(c.year)),
    }))
    .sort((a, b) => compare(a, b, SITE_ORDER(a.site_type), SITE_ORDER(b.site_type)));

  const published = [...state.values()].filter((s) => !s.hidden).length;
  return { regionRows, siteTypeRows, stats: { primary, complementary, published } };
}

/** Runs the NR-04-68 step of the build: region index, streaming aggregation and both tables. */
export async function buildDevicePrescribing(
  nr68Paths: string | readonly string[],
  nrpzsPaths: string | readonly string[],
  codeToCategory: ReadonlyMap<string, DeviceCategory>
) {
  const agg = await aggregateUzisDevicePrescribing(
    nr68Paths,
    codeToCategory,
    await loadProviderRegions(nrpzsPaths)
  );
  const tables = buildDevicePrescribingTables(agg);
  assertMinimumRows(tables.regionRows.length, 20, "ÚZIS NR-04-68 kraje");
  for (const r of tables.regionRows) DevicePrescribingRegionRowSchema.parse(r);
  for (const r of tables.siteTypeRows) DevicePrescribingSiteTypeRowSchema.parse(r);
  const years = [...agg.monthsByYear.keys()].sort((a, b) => a - b);
  return {
    rowsScanned: agg.rowsScanned,
    e10Rows: agg.e10Rows,
    years,
    monthsByYear: Object.fromEntries(years.map((y) => [y, agg.monthsByYear.get(y)!.size])),
    deviceRowsByRegion: Object.fromEntries([...agg.deviceRowsByRegion].sort()),
    monthlyRaw: [...(agg.byMonth?.values() ?? [])],
    ...tables,
  };
}
