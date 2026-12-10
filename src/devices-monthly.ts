// Monthly Group 05 medical device prescription dynamics combining UZIS NR-04-30 (all 7 Czech
// insurers, all diagnoses, 2021-2025) and UZIS NR-04-68 (explicit E10 diagnosis, pumps & CGM,
// 2025-2026) to expose annual-cap reset seasonality and legislative inflections (#15).
import { DEVICE_CATEGORY_LABELS_CS, type DeviceCategory } from "./classify.ts";
import { compareCodeUnits } from "./text-format.ts";
import { MIN_PRESCRIBING_PROVIDERS } from "./device-prescribing-tables.ts";
import { roundHalfUpDiv } from "./money.ts";
import { SMALL_CELL_THRESHOLD } from "./regions.ts";
import type { Nr0468MonthlyEntry } from "./uzis-device-prescribing.ts";
import type { Nr0430MonthlyEntry } from "./uzis-insurers.ts";

export type MonthlySourceScope = "all_diagnoses_nr0430" | "e10_nr0468";
export type { Nr0430MonthlyEntry, Nr0468MonthlyEntry };

export type DeviceMonthlyRow = {
  source_scope: MonthlySourceScope;
  year: number;
  month: number;
  year_month: string;
  category: DeviceCategory;
  category_label_cs: string;
  suppression_flag: "none" | "primary";
  packages: number | null;
  reimbursement_czk: number | null;
  person_months: number | null;
};

const pad2 = (n: number) => String(n).padStart(2, "0");

function maxMonthlyPersons(entry: Nr0468MonthlyEntry): number {
  if (entry.category === "insulin_pump") return entry.person_months;
  return Math.max(0, ...entry.byCode.values());
}

/**
 * Builds the unified `t1d-devices-monthly` rows from `NR-04-30` (all diagnoses, 2021-2025) and
 * `NR-04-68` (explicit E10 pumps & CGM, 2025-2026) with `< 5` person and `< 3` provider SDC plus
 * secondary annual-line suppression on the `e10_nr0468` series.
 */
export function buildDevicesMonthlyRows({
  nr0430Monthly,
  nr0468Monthly,
}: {
  nr0430Monthly: readonly Nr0430MonthlyEntry[];
  nr0468Monthly: readonly Nr0468MonthlyEntry[];
}): DeviceMonthlyRow[] {
  const rows: DeviceMonthlyRow[] = [];

  for (const e of nr0430Monthly) {
    rows.push({
      source_scope: "all_diagnoses_nr0430",
      year: e.year,
      month: e.month,
      year_month: `${e.year}-${pad2(e.month)}`,
      category: e.category,
      category_label_cs: DEVICE_CATEGORY_LABELS_CS[e.category],
      suppression_flag: "none",
      packages: roundHalfUpDiv(e.milliPackages, 10) / 100,
      reimbursement_czk: e.hellers / 100,
      person_months: null,
    });
  }

  // Primary + secondary annual-line SDC for explicit E10 monthly prescribing rows (`NR-04-68`).
  const hiddenKeys = new Set<string>();
  const groups = new Map<string, Nr0468MonthlyEntry[]>();
  const keyOf = (e: Nr0468MonthlyEntry) => `${e.year}|${e.month}|${e.category}`;

  for (const e of nr0468Monthly) {
    const gk = `${e.year}|${e.category}`;
    let list = groups.get(gk);
    if (!list) {
      list = [];
      groups.set(gk, list);
    }
    list.push(e);
    if (
      maxMonthlyPersons(e) < SMALL_CELL_THRESHOLD ||
      e.providers.size < MIN_PRESCRIBING_PROVIDERS
    ) {
      hiddenKeys.add(keyOf(e));
    }
  }

  // If exactly one month in a (year, category) line is hidden, hide the smallest remaining month
  // so no hidden month can be back-solved from the annual sum in `t1d-device-prescribing-*`.
  for (const list of groups.values()) {
    const hidden = list.filter((e) => hiddenKeys.has(keyOf(e)));
    if (hidden.length === 1) {
      const sibling = list
        .filter((e) => !hiddenKeys.has(keyOf(e)) && e.person_months > 0)
        .sort((a, b) => a.person_months - b.person_months || a.month - b.month)[0];
      if (sibling) hiddenKeys.add(keyOf(sibling));
    }
  }

  for (const e of nr0468Monthly) {
    const hidden = hiddenKeys.has(keyOf(e));
    rows.push({
      source_scope: "e10_nr0468",
      year: e.year,
      month: e.month,
      year_month: `${e.year}-${pad2(e.month)}`,
      category: e.category,
      category_label_cs: DEVICE_CATEGORY_LABELS_CS[e.category],
      suppression_flag: hidden ? "primary" : "none",
      packages: hidden ? null : Math.round(e.quantity),
      reimbursement_czk: hidden ? null : roundHalfUpDiv(e.reimbursement_milli_czk, 1000),
      person_months: hidden ? null : e.person_months,
    });
  }

  rows.sort(
    (a, b) =>
      compareCodeUnits(a.source_scope, b.source_scope) ||
      a.year - b.year ||
      a.month - b.month ||
      compareCodeUnits(a.category, b.category)
  );
  return rows;
}
