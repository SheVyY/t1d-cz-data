// Small-cell protection for the district commuting table (NR-04-46, #231). Package counts bound
// the number of people from above (each person has at least one package), so a count of 1 to 4
// and any percentage that multiplies back into one are hidden. The national share is published,
// which makes every column total known: hidden rows in a year and category therefore always
// number 2 or more, with sums large enough that they cannot all be 1 to 4.
import { isSmallCell, pct, type SuppressionFlag } from "./regions.ts";

export type CommutingCategory = "cgm_sensor" | "insulin_pump";

/** One district, year and category before rounding and hiding; package volumes may be fractional. */
export type RawCommutingRow = {
  year: number;
  region_code: string;
  region_name: string;
  district_code: string;
  district_name: string;
  category: CommutingCategory;
  total: number;
  same: number;
  out: number;
  outRegion: number;
  outDisp: number;
  topDestCode: string | null;
  topDestName: string | null;
  topDest: number;
};

export type DeviceCommutingDistrictRow = {
  year: number;
  region_code: string;
  region_name: string;
  district_code: string;
  district_name: string;
  category: CommutingCategory;
  total_packages: number | null;
  same_district_prescribed_packages: number | null;
  out_of_district_prescribed_packages: number | null;
  out_of_district_prescribing_pct: number | null;
  out_of_region_prescribing_pct: number | null;
  out_of_district_dispensing_pct: number | null;
  top_dest_district_code: string | null;
  top_dest_district_name: string | null;
  top_dest_share_pct: number | null;
  national_out_of_district_prescribing_pct: number;
  suppression_flag: Exclude<SuppressionFlag, "secondary">;
};

type Counts = { total: number; same: number; out: number };

// Rounded once, so same + out = total holds for every published row.
function counts(r: RawCommutingRow): Counts {
  const total = Math.round(r.total);
  const same = Math.round(r.same);
  return { total, same, out: Math.max(0, total - same) };
}

/** Hidden sums are known once the national share is: k hidden cells summing to k + 3 or less are all 1 to 4. */
function protectGroup(
  rows: readonly Counts[],
  codes: readonly string[],
  hidden: Set<number>,
  columns: readonly (keyof Counts)[],
  label: string
): void {
  for (;;) {
    if (hidden.size === 0) return;
    const k = hidden.size;
    const sumOf = (c: keyof Counts) => [...hidden].reduce((s, i) => s + rows[i]![c], 0);
    const failing = columns.filter((c) => sumOf(c) <= k + 3);
    if (k >= 2 && failing.length === 0) return;
    let pick = -1;
    for (const [i, row] of rows.entries()) {
      if (hidden.has(i) || failing.some((c) => row[c] < 5)) continue;
      const better =
        pick < 0 ||
        row.total < rows[pick]!.total ||
        (row.total === rows[pick]!.total && codes[i]! < codes[pick]!);
      if (better) pick = i;
    }
    if (pick < 0) {
      throw new Error(`${label}: doplňkové skrytí nenašlo další řádek; rozhodněte ručně (#231)`);
    }
    hidden.add(pick);
  }
}

const HIDDEN_ROW = {
  total_packages: null,
  same_district_prescribed_packages: null,
  out_of_district_prescribed_packages: null,
  out_of_district_prescribing_pct: null,
  out_of_region_prescribing_pct: null,
  out_of_district_dispensing_pct: null,
  top_dest_district_code: null,
  top_dest_district_name: null,
  top_dest_share_pct: null,
} as const;

/** Rows of one year and category: rounds, hides and adds the national share computed before hiding. */
function suppressGroup(group: readonly RawCommutingRow[]): DeviceCommutingDistrictRow[] {
  const c = group.map(counts);
  const codes = group.map((r) => r.district_code);
  const sumOut = group.reduce((s, r) => s + r.out, 0);
  const sumTotal = group.reduce((s, r) => s + r.total, 0);
  const national = pct(sumOut, sumTotal);

  const countsSmall = (i: number) => isSmallCell(c[i]!.same) || isSmallCell(c[i]!.out);
  // Two hidden parts summing to 5 or less are both 1 to 4, so such a row hides its total too.
  const primary = new Set(
    c.flatMap((x, i) => (isSmallCell(x.total) || (countsSmall(i) && x.total <= 5) ? [i] : []))
  );
  const label = `t1d-device-commuting-by-district ${group[0]?.year} ${group[0]?.category}`;
  protectGroup(c, codes, primary, ["total"], label);
  const hiddenCounts = new Set([...primary, ...c.flatMap((_, i) => (countsSmall(i) ? [i] : []))]);
  protectGroup(c, codes, hiddenCounts, ["same", "out"], label);

  return group.map((r, i) => {
    const base = {
      year: r.year,
      region_code: r.region_code,
      region_name: r.region_name,
      district_code: r.district_code,
      district_name: r.district_name,
      category: r.category,
    };
    if (primary.has(i)) {
      return {
        ...base,
        ...HIDDEN_ROW,
        national_out_of_district_prescribing_pct: national,
        suppression_flag: "primary",
      };
    }
    const { total, same, out } = c[i]!;
    const outRegion = Math.round(r.outRegion);
    const outDisp = Math.round(r.outDisp);
    const topDest = Math.round(r.topDest);
    // A percentage times the visible total gives the count back, so it hides with the count.
    const hideCounts = hiddenCounts.has(i);
    const hideRegion = hideCounts || isSmallCell(outRegion) || isSmallCell(out - outRegion);
    // With the regional share also shown, the rest of the top destination's side of the region
    // border is a count too: other regions when the destination lies outside, else this region.
    const destOutsideRegion = r.topDestCode?.slice(0, 5) !== r.region_code;
    const restOfSide = destOutsideRegion ? outRegion - topDest : out - outRegion - topDest;
    const hideDest =
      r.topDestCode !== null &&
      (hideCounts ||
        isSmallCell(topDest) ||
        isSmallCell(out - topDest) ||
        (!hideRegion && isSmallCell(restOfSide)));
    const hideDisp = isSmallCell(outDisp) || isSmallCell(total - outDisp);
    const showDest = r.topDestCode !== null && !hideDest;
    return {
      ...base,
      total_packages: total,
      same_district_prescribed_packages: hideCounts ? null : same,
      out_of_district_prescribed_packages: hideCounts ? null : out,
      out_of_district_prescribing_pct: hideCounts ? null : pct(r.out, r.total),
      out_of_region_prescribing_pct: hideRegion ? null : pct(r.outRegion, r.total),
      out_of_district_dispensing_pct: hideDisp ? null : pct(r.outDisp, r.total),
      top_dest_district_code: showDest ? r.topDestCode : null,
      top_dest_district_name: showDest ? r.topDestName : null,
      top_dest_share_pct: showDest ? pct(r.topDest, r.total) : null,
      national_out_of_district_prescribing_pct: national,
      suppression_flag: hideCounts || hideRegion || hideDest || hideDisp ? "partial" : "none",
    };
  });
}

/** Hides small cells per year and category; keeps the input order of rows. */
export function suppressCommutingRows(
  raw: readonly RawCommutingRow[]
): DeviceCommutingDistrictRow[] {
  const groups = new Map<string, RawCommutingRow[]>();
  for (const r of raw) {
    const key = `${r.year}|${r.category}`;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  const byDistrict = new Map<string, DeviceCommutingDistrictRow>();
  for (const group of groups.values()) {
    for (const row of suppressGroup(group)) {
      byDistrict.set(`${row.year}|${row.category}|${row.district_code}`, row);
    }
  }
  return raw.map((r) => byDistrict.get(`${r.year}|${r.category}|${r.district_code}`)!);
}
