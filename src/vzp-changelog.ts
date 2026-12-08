// Cumulative append-only monthly VZP Group 05 reimbursement changelog helpers (#36).
import type { DeviceCategory } from "./classify.ts";
import { splitCsvLine } from "./csv.ts";
import type { VzpCatalogueDiff } from "./vzp-diff.ts";
import type { VzpDeviceRow } from "./vzp.ts";

export type VzpChangeType = "added" | "removed" | "changed";

export type VzpChangelogRow = {
  previous_version: number;
  current_version: number;
  effective_date: string | null;
  change_type: VzpChangeType;
  vzp_code: string;
  category: DeviceCategory;
  reimbursement_group: string | null;
  name: string;
  manufacturer_name: string | null;
  changed_field: string;
  before_value: string | null;
  after_value: string | null;
  reimbursement_czk: number | null;
  max_copay_czk: number | null;
  supplement: string | null;
  prescription_limit: string | null;
  approval_flag: string | null;
  pack_size: number | null;
  unit: string | null;
  quantity_limit: number | null;
  period_months: number | null;
  annual_uhs_limit_czk: number | null;
};

export const VZP_CHANGELOG_HEADERS = [
  "previous_version",
  "current_version",
  "effective_date",
  "change_type",
  "vzp_code",
  "category",
  "reimbursement_group",
  "name",
  "manufacturer_name",
  "changed_field",
  "before_value",
  "after_value",
  "reimbursement_czk",
  "max_copay_czk",
  "supplement",
  "prescription_limit",
  "approval_flag",
  "pack_size",
  "unit",
  "quantity_limit",
  "period_months",
  "annual_uhs_limit_czk",
] as const;

const CHANGE_TYPE_ORDER: Record<VzpChangeType, number> = {
  added: 0,
  removed: 1,
  changed: 2,
};

function nullableText(v: string | number | null | undefined): string | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s.length > 0 ? s : null;
}

function sortChangelogRows(rows: VzpChangelogRow[]): VzpChangelogRow[] {
  return rows.sort(
    (a, b) =>
      b.current_version - a.current_version ||
      b.previous_version - a.previous_version ||
      CHANGE_TYPE_ORDER[a.change_type] - CHANGE_TYPE_ORDER[b.change_type] ||
      a.category.localeCompare(b.category) ||
      a.vzp_code.localeCompare(b.vzp_code) ||
      a.changed_field.localeCompare(b.changed_field)
  );
}

function prescribingMeta(r: VzpDeviceRow) {
  return {
    supplement: nullableText(r.supplement),
    prescription_limit: nullableText(r.prescription_limit),
    approval_flag: nullableText(r.approval_flag),
    pack_size: r.pack_size,
    unit: nullableText(r.unit),
    quantity_limit: r.quantity_limit,
    period_months: r.period_months,
    annual_uhs_limit_czk: r.annual_uhs_limit_czk,
  };
}

/**
 * Converts a single monthly VZP diff into flat, tidy changelog rows suitable for
 * appending to `data/processed/vzp-reimbursement-changelog.csv` (#36).
 */
export function buildVzpChangelogRows(
  diff: VzpCatalogueDiff,
  meta: { previousVersion: number | null; currentVersion: number | null }
): VzpChangelogRow[] {
  if (meta.previousVersion === null || meta.currentVersion === null) return [];
  const rows: VzpChangelogRow[] = [];

  for (const r of diff.added) {
    rows.push({
      previous_version: meta.previousVersion,
      current_version: meta.currentVersion,
      effective_date: nullableText(r.effective_date),
      change_type: "added",
      vzp_code: r.vzp_code,
      category: r.category,
      reimbursement_group: nullableText(r.reimbursement_group),
      name: r.name,
      manufacturer_name: nullableText(r.manufacturer_name || r.distributor || r.manufacturer),
      changed_field: "record",
      before_value: null,
      after_value: null,
      reimbursement_czk: r.reimbursement_czk,
      max_copay_czk: r.max_copay_czk,
      ...prescribingMeta(r),
    });
  }

  for (const r of diff.removed) {
    rows.push({
      previous_version: meta.previousVersion,
      current_version: meta.currentVersion,
      effective_date: nullableText(r.effective_date),
      change_type: "removed",
      vzp_code: r.vzp_code,
      category: r.category,
      reimbursement_group: nullableText(r.reimbursement_group),
      name: r.name,
      manufacturer_name: nullableText(r.manufacturer_name || r.distributor || r.manufacturer),
      changed_field: "record",
      before_value: null,
      after_value: null,
      reimbursement_czk: r.reimbursement_czk,
      max_copay_czk: r.max_copay_czk,
      ...prescribingMeta(r),
    });
  }

  for (const c of diff.changed) {
    for (const d of c.deltas) {
      rows.push({
        previous_version: meta.previousVersion,
        current_version: meta.currentVersion,
        effective_date: nullableText(c.after.effective_date),
        change_type: "changed",
        vzp_code: c.vzp_code,
        category: c.category,
        reimbursement_group: nullableText(c.after.reimbursement_group),
        name: c.after.name,
        manufacturer_name: nullableText(
          c.after.manufacturer_name || c.after.distributor || c.after.manufacturer
        ),
        changed_field: d.field,
        before_value: nullableText(d.before),
        after_value: nullableText(d.after),
        reimbursement_czk: c.after.reimbursement_czk,
        max_copay_czk: c.after.max_copay_czk,
        ...prescribingMeta(c.after),
      });
    }
  }

  return sortChangelogRows(rows);
}

/**
 * Fills missing clinician prescribing fields on older changelog rows using the current VZP
 * catalogue by `vzp_code`, without overwriting fields already recorded on a row.
 */
export function backfillChangelogPrescribingMeta(
  rows: readonly VzpChangelogRow[],
  catalogRows: readonly VzpDeviceRow[]
): VzpChangelogRow[] {
  const byCode = new Map(catalogRows.map((r) => [r.vzp_code, r]));
  return rows.map((row) => {
    const match = byCode.get(row.vzp_code);
    if (!match) return row;
    const meta = prescribingMeta(match);
    return {
      ...row,
      supplement: row.supplement ?? meta.supplement,
      prescription_limit: row.prescription_limit ?? meta.prescription_limit,
      approval_flag: row.approval_flag ?? meta.approval_flag,
      pack_size: row.pack_size ?? meta.pack_size,
      unit: row.unit ?? meta.unit,
      quantity_limit: row.quantity_limit ?? meta.quantity_limit,
      period_months: row.period_months ?? meta.period_months,
      annual_uhs_limit_czk: row.annual_uhs_limit_czk ?? meta.annual_uhs_limit_czk,
    };
  });
}

/**
 * Deterministically merges incoming monthly changelog rows into existing history.
 * Re-running the same `(previous_version, current_version)` pair replaces only that pair's
 * rows so repeated executions remain strictly idempotent with zero duplicates (#36).
 */
export function mergeVzpChangelogRows(
  existing: readonly VzpChangelogRow[],
  incoming: readonly VzpChangelogRow[],
  pair?: { previousVersion: number | null; currentVersion: number | null }
): VzpChangelogRow[] {
  const replacedPairs = new Set<string>();
  if (pair && pair.previousVersion !== null && pair.currentVersion !== null) {
    replacedPairs.add(`${pair.previousVersion}->${pair.currentVersion}`);
  }
  for (const row of incoming) {
    replacedPairs.add(`${row.previous_version}->${row.current_version}`);
  }

  const byPk = new Map<string, VzpChangelogRow>();
  const pk = (r: VzpChangelogRow) =>
    `${r.previous_version}|${r.current_version}|${r.change_type}|${r.vzp_code}|${r.changed_field}`;

  for (const row of existing) {
    if (replacedPairs.has(`${row.previous_version}->${row.current_version}`)) continue;
    byPk.set(pk(row), row);
  }
  for (const row of incoming) {
    byPk.set(pk(row), row);
  }

  return sortChangelogRows([...byPk.values()]);
}

/** Parses an existing `vzp-reimbursement-changelog.csv` back into typed changelog rows. */
export function parseVzpChangelogCsv(csvText: string): VzpChangelogRow[] {
  const lines = csvText
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter((l) => l.length > 0);
  if (lines.length <= 1) return [];
  const header = splitCsvLine(lines[0]!, ",");
  const idx = (col: string) => header.indexOf(col);
  const parseNullableNumber = (raw: string | undefined): number | null => {
    const s = (raw ?? "").trim();
    if (!s) return null;
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  };

  const cell = (cells: string[], col: string): string | undefined => {
    const pos = idx(col);
    return pos >= 0 ? cells[pos] : undefined;
  };
  const parseNullableInt = (raw: string | undefined): number | null => {
    const n = parseNullableNumber(raw);
    return n !== null && Number.isInteger(n) ? n : null;
  };

  const out: VzpChangelogRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cells = splitCsvLine(lines[i]!, ",");
    const prevVer = Number(cell(cells, "previous_version") ?? "");
    const currVer = Number(cell(cells, "current_version") ?? "");
    const changeType = (cell(cells, "change_type") ?? "") as VzpChangeType;
    if (
      !Number.isInteger(prevVer) ||
      !Number.isInteger(currVer) ||
      !(changeType in CHANGE_TYPE_ORDER)
    ) {
      continue;
    }
    out.push({
      previous_version: prevVer,
      current_version: currVer,
      effective_date: nullableText(cell(cells, "effective_date")),
      change_type: changeType,
      vzp_code: cell(cells, "vzp_code") ?? "",
      category: (cell(cells, "category") ?? "other_diabetes") as DeviceCategory,
      reimbursement_group: nullableText(cell(cells, "reimbursement_group")),
      name: cell(cells, "name") ?? "",
      manufacturer_name: nullableText(cell(cells, "manufacturer_name")),
      changed_field: cell(cells, "changed_field") ?? "record",
      before_value: nullableText(cell(cells, "before_value")),
      after_value: nullableText(cell(cells, "after_value")),
      reimbursement_czk: parseNullableNumber(cell(cells, "reimbursement_czk")),
      max_copay_czk: parseNullableNumber(cell(cells, "max_copay_czk")),
      supplement: nullableText(cell(cells, "supplement")),
      prescription_limit: nullableText(cell(cells, "prescription_limit")),
      approval_flag: nullableText(cell(cells, "approval_flag")),
      pack_size: parseNullableNumber(cell(cells, "pack_size")),
      unit: nullableText(cell(cells, "unit")),
      quantity_limit: parseNullableInt(cell(cells, "quantity_limit")),
      period_months: parseNullableInt(cell(cells, "period_months")),
      annual_uhs_limit_czk: parseNullableNumber(cell(cells, "annual_uhs_limit_czk")),
    });
  }
  return sortChangelogRows(out);
}
