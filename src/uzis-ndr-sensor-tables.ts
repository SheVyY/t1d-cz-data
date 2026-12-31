// Range protection of the all-sex trend and region tables (`t1d-ndr-trends`,
// `t1d-ndr-by-region`), run before districts and the split tables are derived from them.
// Why: what a cohort adds to the one nested in it can be bounded to 1 to 4 people from these two
// tables alone, so no hiding in a later table could repair it.
import {
  applySecondaryRegionSuppression,
  type NdrRegionSdcRow,
  type NdrTrendSdcRow,
} from "./sdc.ts";
import { closeRangeLeaks, rangeUnits, type RangeUnit } from "./uzis-ndr-range-protect.ts";
import type { RawRegionBucket, RawTrendBucket } from "./uzis-ndr-rows.ts";
import { SensorGroupAudit } from "./uzis-ndr-sensor-groups.ts";
import { NESTED_PAIRS } from "./uzis-ndr-sex-audit.ts";
import { AUDIT_COLS, buildEquations, NdrCellBook } from "./uzis-ndr-sex-cells.ts";

type Rows = {
  trends: readonly NdrTrendSdcRow[];
  regions: NdrRegionSdcRow[];
};

type Raw = {
  trends: ReadonlyMap<string, RawTrendBucket>;
  regions: ReadonlyMap<string, RawRegionBucket>;
  latestYear: number;
};

type AnyRow = Record<string, unknown>;

const rowId = (prefix: "T" | "R", r: AnyRow) =>
  prefix === "T" ? `${r.year}|${r.cohort}` : `${r.year}|${r.region_code}|${r.cohort}`;

function bookOf(rows: Rows, raw: Raw): NdrCellBook {
  const book = new NdrCellBook();
  const register = (prefix: "T" | "R", counts: Iterable<object>, published: readonly object[]) => {
    for (const r of counts) book.addRaw(prefix, rowId(prefix, r as AnyRow), "all", r as AnyRow);
    for (const r of published) {
      book.publish(prefix, rowId(prefix, r as AnyRow), "all", r as AnyRow);
    }
  };
  register("T", raw.trends.values(), rows.trends);
  register("R", raw.regions.values(), rows.regions);
  return book;
}

/** Blanks the cells of the chosen units, with the shares that would give them back. */
function withhold(rows: Rows, units: readonly RangeUnit[]): void {
  const hidden = new Set(units.flatMap((unit) => unit.keys));
  const apply = (prefix: "T" | "R", row: AnyRow) => {
    for (const { col, revealedBy } of AUDIT_COLS[prefix]) {
      if (!hidden.has(`${prefix}|${rowId(prefix, row)}|all|${col}`)) continue;
      row[col] = null;
      for (const [field] of revealedBy ?? []) row[field] = null;
    }
  };
  for (const row of rows.trends) apply("T", row as unknown as AnyRow);
  for (const row of rows.regions) apply("R", row as unknown as AnyRow);
}

/**
 * Mutates the rows until no count of 1 to 4 people is bounded by the two tables, then lets the
 * regional secondary suppression cover the new gaps. Returns how many cells the audit chose.
 */
export function protectSensorRanges(rows: Rows, raw: Raw): number {
  let chosen = 0;
  // Each round hides at least one cell, so the loop ends.
  for (;;) {
    const book = bookOf(rows, raw);
    const { equations } = buildEquations(book, { latestYear: raw.latestYear, onsetWindow: null });
    const audit = new SensorGroupAudit({ book, equations, pairs: NESTED_PAIRS, sexes: ["all"] });
    const units = closeRangeLeaks(audit, book.published, rangeUnits(book, ["all"]));
    if (units.length === 0) return chosen;
    chosen += units.length;
    withhold(rows, units);
    applySecondaryRegionSuppression(rows.regions, raw.regions);
  }
}
