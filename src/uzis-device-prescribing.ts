// Streaming aggregator for ÚZIS NRHZS `NR-04-68` (medical devices by code, month, prescribing
// site and dispensing site). Keeps only E10 rows for pumps, pump consumables and CGM, and sums
// them into prescriber region and site-type cells. `pocet_UOP` counts insured persons in one row
// (one month, one prescriber, one code, one age band), so sums are person-months, never people.
import { CDS_PROVIDER_ICOS } from "./cds-centres.ts";
import { isE10Diagnosis, normalizeVzpCode, type DeviceCategory } from "./classify.ts";
import { parseFixedPoint } from "./money.ts";

export type Nr0468MonthlyEntry = {
  year: number;
  month: number;
  category: PrescribingCategory;
  person_months: number;
  quantity: number;
  reimbursement_milli_czk: number;
  providers: Set<string>;
  byCode: Map<string, number>;
};
import {
  normalizeIco,
  resolvePrescriberRegion,
  type ProviderRegionIndex,
} from "./prescriber-region.ts";
import { streamCsvRows } from "./uzis-stream.ts";

export const PRESCRIBING_CATEGORIES = [
  "insulin_pump",
  "pump_consumables",
  "cgm_sensor",
  "cgm_transmitter_receiver",
] as const satisfies readonly DeviceCategory[];
export type PrescribingCategory = (typeof PRESCRIBING_CATEGORIES)[number];

export const PRESCRIBING_AGE_GROUPS = ["0-19", "20+"] as const;
export type PrescribingAgeGroup = (typeof PRESCRIBING_AGE_GROUPS)[number];

export const SITE_TYPES = ["cds_centre", "diabetology", "paediatrics", "other"] as const;
export type SiteType = (typeof SITE_TYPES)[number];

export const SITE_TYPE_LABELS_CS: Readonly<Record<SiteType, string>> = {
  cds_centre: "Pracoviště poskytovatele, který provozuje centrum ČDS",
  diabetology: "Diabetologie (odbornost 103) mimo poskytovatele center ČDS",
  paediatrics: "Dětské lékařství (odbornost 301) mimo poskytovatele center ČDS",
  other: "Ostatní odbornosti mimo poskytovatele center ČDS",
};

/** Raw (unsuppressed) sums for one output cell; `monthly` holds person counts per month. */
export type PrescribingCell = {
  year: number;
  key: string;
  device_category: PrescribingCategory;
  age_group: PrescribingAgeGroup;
  person_months: number;
  quantity: number;
  /**
   * Reimbursement in thousandths of a CZK (the raw file carries 3 decimals), summed as integers
   * so the published CZK total is rounded once and never drifts by a crown.
   */
  reimbursement_milli_czk: number;
  sites: Set<string>;
  /** Distinct prescribing providers (IČO); one provider can hold several IČZ. */
  providers: Set<string>;
  monthly: Map<number, number>;
  /**
   * Person counts per month and VZP code. A month's total counts one person once per code, and
   * pump consumables or CGM parts come under several codes, so small cells are judged per code (#232).
   */
  monthlyByCode: Map<string, number>;
};

export type PrescribingAggregate = {
  rowsScanned: number;
  e10Rows: number;
  e10RowsWithItemDiagnosis: number;
  e10RowsWithoutAgeGroup: number;
  /** Device rows per resolved prescriber region (rows, not persons), for coverage reporting. */
  deviceRowsByRegion: Map<string, number>;
  monthsByYear: Map<number, Set<number>>;
  byRegion: Map<string, PrescribingCell>;
  bySiteType: Map<string, PrescribingCell>;
  byMonth?: Map<string, Nr0468MonthlyEntry>;
};

const REQUIRED_NR68_HEADERS = [
  "rok",
  "mesic",
  "kod",
  "vek",
  "diagnoza_polozky",
  "diagnoza_dokladu",
  "icz_predpis",
  "ico_predpis",
  "odbornost",
  "pocet_uop",
  "mnozstvi",
  "uhrada_zp",
] as const;

// NZIS 10-year bands: 66000009 (0-9) and 66010019 (10-19) form the paediatric group.
const PAEDIATRIC_AGE_CODES = new Set(["66000009", "66010019"]);

/** Maps an NZIS 10-year age code to the published age group (null when not a valid band). */
export function prescribingAgeGroup(code: string): PrescribingAgeGroup | null {
  const clean = code.trim();
  if (PAEDIATRIC_AGE_CODES.has(clean)) return "0-19";
  return /^66\d{6}$/.test(clean) ? "20+" : null;
}

/**
 * A row counts as E10 when the document diagnosis or the item diagnosis is E10. ÚZIS fills the
 * item diagnosis only on some rows, so the document diagnosis carries most of the signal.
 */
export function isE10PrescribingRow(documentDiagnosis: string, itemDiagnosis: string): boolean {
  return isE10Diagnosis(documentDiagnosis) || isE10Diagnosis(itemDiagnosis);
}

/** Site type of one row: provider of a ČDS centre first, then the prescribing specialty. */
export function classifySiteType(ico: string, specialty: string): SiteType {
  if (CDS_PROVIDER_ICOS.has(ico)) return "cds_centre";
  if (specialty === "103") return "diabetology";
  if (specialty === "301") return "paediatrics";
  return "other";
}

type RowValues = {
  month: number;
  persons: number;
  quantity: number;
  milliCzk: number;
  site: string;
  provider: string;
  code: string;
};

function addToCell(
  map: Map<string, PrescribingCell>,
  base: Pick<PrescribingCell, "year" | "key" | "device_category" | "age_group">,
  v: RowValues
): void {
  const id = `${base.year}|${base.key}|${base.device_category}|${base.age_group}`;
  let cell = map.get(id);
  if (!cell) {
    cell = {
      ...base,
      person_months: 0,
      quantity: 0,
      reimbursement_milli_czk: 0,
      sites: new Set(),
      providers: new Set(),
      monthly: new Map(),
      monthlyByCode: new Map(),
    };
    map.set(id, cell);
  }
  cell.person_months += v.persons;
  cell.quantity += v.quantity;
  cell.reimbursement_milli_czk += v.milliCzk;
  if (v.site) cell.sites.add(v.site);
  if (v.provider) cell.providers.add(v.provider);
  cell.monthly.set(v.month, (cell.monthly.get(v.month) ?? 0) + v.persons);
  const mc = `${v.month}|${v.code}`;
  cell.monthlyByCode.set(mc, (cell.monthlyByCode.get(mc) ?? 0) + v.persons);
}

/** Parses a required finite numeric cell; rejects empty/whitespace and non-finite text while keeping 0 valid. */
const num = (raw: string | undefined, column: string): number => {
  const s = (raw ?? "").trim();
  if (s === "") {
    throw new Error(`ÚZIS NR-04-68: prázdná číselná hodnota ve sloupci "${column}"`);
  }
  const n = Number(s);
  if (!Number.isFinite(n)) {
    throw new Error(`ÚZIS NR-04-68: neplatné číslo "${s}" ve sloupci "${column}"`);
  }
  return n;
};

/**
 * Streams one or more `uzis-nr-04-68*.csv.gz` files (newest/live first, optional frozen archive
 * files after) and returns raw E10 cells by prescriber region and by site type for pumps, pump
 * consumables and CGM. Years already observed in an earlier file are skipped in subsequent archive
 * files so overlapping years are never double-counted (#222).
 */
export async function aggregateUzisDevicePrescribing(
  filePaths: string | readonly string[],
  codeToCategory: ReadonlyMap<string, DeviceCategory>,
  regions: ProviderRegionIndex
): Promise<PrescribingAggregate> {
  const paths = typeof filePaths === "string" ? [filePaths] : [...filePaths];
  const out: PrescribingAggregate = {
    rowsScanned: 0,
    e10Rows: 0,
    e10RowsWithItemDiagnosis: 0,
    e10RowsWithoutAgeGroup: 0,
    deviceRowsByRegion: new Map(),
    monthsByYear: new Map(),
    byRegion: new Map(),
    bySiteType: new Map(),
    byMonth: new Map(),
  };
  const categories = new Set<string>(PRESCRIBING_CATEGORIES);
  const coveredYears = new Set<number>();

  for (const filePath of paths) {
    const fileYears = new Set<number>();
    out.rowsScanned += await streamCsvRows(
      filePath,
      (cols, h) => {
        const year = num(cols[h.get("rok")!], "rok");
        const month = num(cols[h.get("mesic")!], "mesic");
        if (!Number.isInteger(year) || year < 2010 || month < 1 || month > 12) return;
        // Skip years already covered by a newer file to avoid double-counting overlapping archives.
        if (coveredYears.has(year)) return;
        fileYears.add(year);
        // Coverage counts every row, so a month with no E10 rows still shows as covered.
        const months = out.monthsByYear.get(year) ?? new Set<number>();
        months.add(month);
        out.monthsByYear.set(year, months);

        const docDiag = cols[h.get("diagnoza_dokladu")!] ?? "";
        const itemDiag = cols[h.get("diagnoza_polozky")!] ?? "";
        if (!isE10PrescribingRow(docDiag, itemDiag)) return;
        out.e10Rows += 1;
        if (isE10Diagnosis(itemDiag)) out.e10RowsWithItemDiagnosis += 1;

        const code = normalizeVzpCode(cols[h.get("kod")!] ?? "");
        const category = codeToCategory.get(code);
        if (!category || !categories.has(category)) return;
        const ageGroup = prescribingAgeGroup(cols[h.get("vek")!] ?? "");
        if (!ageGroup) {
          out.e10RowsWithoutAgeGroup += 1;
          return;
        }

        const ico = normalizeIco(cols[h.get("ico_predpis")!] ?? "");
        const specialty = (cols[h.get("odbornost")!] ?? "").trim().toUpperCase();
        const values: RowValues = {
          code,
          month,
          persons: num(cols[h.get("pocet_uop")!], "pocet_uop"),
          quantity: num(cols[h.get("mnozstvi")!], "mnozstvi"),
          milliCzk: parseFixedPoint(cols[h.get("uhrada_zp")!], 3),
          site: (cols[h.get("icz_predpis")!] ?? "").trim(),
          provider: ico,
        };
        const shared = {
          year,
          device_category: category as PrescribingCategory,
          age_group: ageGroup,
        };
        const region = resolvePrescriberRegion(regions, ico, specialty);
        out.deviceRowsByRegion.set(region, (out.deviceRowsByRegion.get(region) ?? 0) + 1);
        addToCell(out.byRegion, { ...shared, key: region }, values);
        const siteType = classifySiteType(ico, specialty);
        addToCell(out.bySiteType, { ...shared, key: siteType }, values);

        const mKey = `${year}|${month}|${category}`;
        let mCell = out.byMonth!.get(mKey);
        if (!mCell) {
          mCell = {
            year,
            month,
            category: category as PrescribingCategory,
            person_months: 0,
            quantity: 0,
            reimbursement_milli_czk: 0,
            providers: new Set(),
            byCode: new Map(),
          };
          out.byMonth!.set(mKey, mCell);
        }
        mCell.person_months += values.persons;
        mCell.quantity += values.quantity;
        mCell.reimbursement_milli_czk += values.milliCzk;
        if (values.provider) mCell.providers.add(values.provider);
        mCell.byCode.set(values.code, (mCell.byCode.get(values.code) ?? 0) + values.persons);
      },
      { requiredHeaders: [...REQUIRED_NR68_HEADERS], datasetLabel: "ÚZIS NR-04-68" }
    );
    for (const y of fileYears) coveredYears.add(y);
  }
  return out;
}
