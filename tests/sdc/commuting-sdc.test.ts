// Small-cell protection of the district commuting table (#231). The unit tests feed crafted rows to
// suppressCommutingRows; the published checks undo percentages without any helper from src/.
// A failure names table, row and column only, never a value.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  suppressCommutingRows,
  type DeviceCommutingDistrictRow,
  type RawCommutingRow,
} from "../../src/commuting-sdc.ts";

type Extra = Partial<Omit<RawCommutingRow, "district_code" | "total" | "same">>;

/** A district whose packages all leave for one destination outside the region, unless told otherwise. */
function raw(code: string, total: number, same: number, extra: Extra = {}): RawCommutingRow {
  const out = total - same;
  return {
    year: 2025,
    region_code: "CZ010",
    region_name: "Kraj",
    district_code: code,
    district_name: code,
    category: "cgm_sensor",
    total,
    same,
    out,
    outRegion: out,
    outDisp: out,
    topDestCode: out > 0 ? "CZ0201" : null,
    topDestName: out > 0 ? "Cíl" : null,
    topDest: out,
    ...extra,
  };
}

const big = (n: number) =>
  Array.from({ length: n }, (_, i) => raw(`D${10 + i}`, 400 + 50 * i, 200));
const counts = [
  "total_packages",
  "same_district_prescribed_packages",
  "out_of_district_prescribed_packages",
] as const;
const byCode = (rows: DeviceCommutingDistrictRow[], code: string) =>
  rows.find((r) => r.district_code === code)!;

test("rows without small cells stay whole and share one national value computed before hiding", () => {
  const rows = suppressCommutingRows(big(5));
  for (const r of rows) {
    assert.equal(r.suppression_flag, "none");
    assert.equal(
      r.same_district_prescribed_packages! + r.out_of_district_prescribed_packages!,
      r.total_packages
    );
  }
  const total = big(5).reduce((s, r) => s + r.total, 0);
  const out = big(5).reduce((s, r) => s + r.out, 0);
  for (const r of rows) {
    assert.equal(
      r.national_out_of_district_prescribing_pct,
      Math.round((out * 10000) / total) / 100
    );
  }
});

test("one small part hides a second row, so the national share cannot give it back", () => {
  const rows = suppressCommutingRows([raw("D01", 300, 2), ...big(4)]);
  const hidden = rows.filter((r) => r.same_district_prescribed_packages === null);
  assert.equal(hidden.length, 2);
  // The complement is the smallest row that can take it; ties would go to the lowest code.
  assert.deepEqual(
    hidden.map((r) => r.district_code),
    ["D01", "D10"]
  );
  for (const r of hidden) {
    assert.equal(r.suppression_flag, "partial");
    assert.notEqual(r.total_packages, null);
    assert.equal(r.out_of_district_prescribed_packages, null);
    assert.equal(r.out_of_district_prescribing_pct, null);
    assert.equal(r.out_of_region_prescribing_pct, null);
    assert.equal(r.top_dest_share_pct, null);
  }
});

test("a small total hides the whole row and one more, and keeps the national share", () => {
  const rows = suppressCommutingRows([raw("D01", 3, 1), ...big(4)]);
  const primary = rows.filter((r) => r.suppression_flag === "primary");
  assert.deepEqual(
    primary.map((r) => r.district_code),
    ["D01", "D10"]
  );
  for (const r of primary) {
    for (const c of counts) assert.equal(r[c], null);
    assert.equal(r.out_of_district_dispensing_pct, null);
    assert.equal(r.top_dest_district_code, null);
    assert.equal(typeof r.national_out_of_district_prescribing_pct, "number");
  }
});

test("a small part of a total of 5 or less hides the total too", () => {
  const rows = suppressCommutingRows([raw("D01", 5, 1), ...big(3)]);
  assert.equal(byCode(rows, "D01").suppression_flag, "primary");
  assert.equal(rows.filter((r) => r.suppression_flag === "primary").length, 2);
  // A total of 6 may stay: its two hidden parts could also be 1 and 5.
  const six = suppressCommutingRows([raw("D02", 6, 2), ...big(3)]);
  assert.equal(byCode(six, "D02").suppression_flag, "partial");
  assert.equal(byCode(six, "D02").total_packages, 6);
  assert.equal(byCode(six, "D02").same_district_prescribed_packages, null);
});

test("a share that multiplies back into 1 to 4 packages is hidden, the counts stay", () => {
  const region = raw("D01", 500, 100, { outRegion: 3, topDestCode: "CZ0101", topDest: 200 });
  const regionRest = raw("D02", 500, 100, { outRegion: 398, topDest: 300 });
  const disp = raw("D03", 500, 100, { outDisp: 2 });
  const dispRest = raw("D04", 500, 100, { outDisp: 497 });
  const dest = raw("D05", 500, 100, { topDest: 4 });
  const destRest = raw("D06", 500, 100, { topDest: 399 });
  const rows = suppressCommutingRows([region, regionRest, disp, dispRest, dest, destRest]);
  for (const r of rows) {
    assert.equal(r.suppression_flag, "partial");
    assert.equal(r.total_packages, 500);
    assert.equal(r.out_of_district_prescribed_packages, 400);
  }
  assert.equal(byCode(rows, "D01").out_of_region_prescribing_pct, null);
  assert.equal(byCode(rows, "D02").out_of_region_prescribing_pct, null);
  assert.equal(byCode(rows, "D03").out_of_district_dispensing_pct, null);
  assert.equal(byCode(rows, "D04").out_of_district_dispensing_pct, null);
  assert.equal(byCode(rows, "D05").top_dest_share_pct, null);
  assert.equal(byCode(rows, "D05").top_dest_district_code, null);
  assert.equal(byCode(rows, "D06").top_dest_share_pct, null);
});

test("the top destination hides when the rest of its side of the region border is 1 to 4", () => {
  // Destination outside the region with 300 packages, 302 leave the region: 2 go elsewhere outside.
  const outside = raw("D01", 500, 100, { outRegion: 302, topDest: 300 });
  // Destination inside the region: 400 leave the district, 100 the region, 297 go to the top one.
  const inside = raw("D02", 500, 100, { outRegion: 100, topDestCode: "CZ0101", topDest: 297 });
  const rows = suppressCommutingRows([outside, inside, ...big(2)]);
  assert.equal(byCode(rows, "D01").top_dest_share_pct, null);
  assert.notEqual(byCode(rows, "D01").out_of_region_prescribing_pct, null);
  assert.equal(byCode(rows, "D02").top_dest_share_pct, null);
});

test("the build stops when no row can complement a hidden one", () => {
  assert.throws(() => suppressCommutingRows([raw("D01", 300, 2)]), /#231/);
  assert.throws(() => suppressCommutingRows([raw("D01", 300, 2), raw("D02", 300, 1)]), /#231/);
});

// Every integer a published share could stand for, given the published total: 2 decimals mean
// the count is known to within half a hundredth of a percent of the total.
function implied(pctValue: number, total: number): [number, number] {
  return [((pctValue - 0.005) * total) / 100, ((pctValue + 0.005) * total) / 100];
}
/** True when every integer of [lo, hi] is 1 to 4, and there is one. */
function surelySmall([lo, hi]: [number, number]): boolean {
  const from = Math.ceil(lo - 1e-9);
  const to = Math.floor(hi + 1e-9);
  return from <= to && from >= 1 && to <= 4;
}
const minus = (a: [number, number], b: [number, number]): [number, number] => [
  a[0] - b[1],
  a[1] - b[0],
];
type Published = Record<string, unknown>;

/** Names the row and column of every count a published share gives away. */
function shareLeaks(rows: readonly Published[]): string[] {
  const leaks: string[] = [];
  for (const r of rows) {
    const total = r.total_packages;
    if (typeof total !== "number") continue;
    const at = (column: string): [number, number] | null =>
      typeof r[column] === "number" ? implied(r[column] as number, total) : null;
    const whole: [number, number] = [total, total];
    const out = at("out_of_district_prescribing_pct");
    const region = at("out_of_region_prescribing_pct");
    const disp = at("out_of_district_dispensing_pct");
    const dest = at("top_dest_share_pct");
    const destOutside = String(r.top_dest_district_code ?? "").slice(0, 5) !== r.region_code;
    const checks: [string, [number, number] | null][] = [
      ["out_of_district_prescribing_pct", out],
      ["out_of_district_prescribing_pct (rest)", out && minus(whole, out)],
      ["out_of_region_prescribing_pct", region],
      ["out_of_region_prescribing_pct (rest)", out && region && minus(out, region)],
      ["out_of_district_dispensing_pct", disp],
      ["out_of_district_dispensing_pct (rest)", disp && minus(whole, disp)],
      ["top_dest_share_pct", dest],
      ["top_dest_share_pct (rest)", out && dest && minus(out, dest)],
      [
        "top_dest_share_pct (rest of side)",
        dest &&
          region &&
          (destOutside ? minus(region, dest) : out && minus(minus(out, region), dest)),
      ],
    ];
    for (const [column, range] of checks) {
      if (range && surelySmall(range))
        leaks.push(`${r.year} ${r.category} ${r.district_code} ${column}`);
    }
  }
  return leaks;
}

test("random districts: no visible count or share gives away 1 to 4, hidden groups have 2 rows or more", () => {
  let seed = 231;
  const next = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
  const pick = (max: number) => Math.floor(next() * (max + 1));
  for (let round = 0; round < 300; round += 1) {
    const group = Array.from({ length: 6 + pick(10) }, (_, i) => {
      const total = pick(4) === 0 ? pick(8) + 1 : 20 + pick(400);
      const same = pick(3) === 0 ? pick(Math.min(total, 6)) : pick(total);
      const out = total - same;
      const outRegion = pick(out);
      // The top destination lies on one side of the region border and holds part of that side.
      const outside = outRegion > 0 && (out === outRegion || pick(1) === 1);
      const side = outside ? outRegion : out - outRegion;
      return raw(`D${10 + i}`, total, same, {
        outRegion,
        outDisp: pick(total),
        topDestCode: out > 0 ? (outside ? "CZ0201" : "CZ0101") : null,
        topDest: out > 0 ? 1 + pick(side - 1) : 0,
      });
    });
    let rows: DeviceCommutingDistrictRow[];
    try {
      rows = suppressCommutingRows(group);
    } catch (error) {
      assert.match(String(error), /#231/);
      continue;
    }
    const rawOf = {
      total_packages: "total",
      same_district_prescribed_packages: "same",
      out_of_district_prescribed_packages: "out",
    } as const;
    for (const c of counts) {
      const hidden = rows.flatMap((r, i) => (r[c] === null ? [group[i]!] : []));
      assert.ok(hidden.length !== 1, `round ${round}: one hidden ${c}`);
      for (const r of rows) {
        const v = r[c];
        assert.ok(v === null || v === 0 || v >= 5, `round ${round}: visible small ${c}`);
      }
      // k hidden cells summing to k + 3 or less would all be 1 to 4.
      const sum = hidden.reduce((s, g) => s + g[rawOf[c]], 0);
      assert.ok(hidden.length === 0 || sum > hidden.length + 3, `round ${round}: ${c} sum`);
    }
    assert.deepEqual(shareLeaks(rows as unknown as Published[]), [], `round ${round}`);
  }
});

const published = JSON.parse(
  readFileSync(
    new URL("../../data/processed/t1d-device-commuting-by-district.json", import.meta.url),
    "utf8"
  )
) as { rows: Published[] };

test("published commuting table: one national share per year and category", () => {
  const national = new Map<string, Set<unknown>>();
  for (const r of published.rows) {
    const key = `${r.year} ${r.category}`;
    national.set(
      key,
      (national.get(key) ?? new Set()).add(r.national_out_of_district_prescribing_pct)
    );
  }
  for (const [key, values] of national) {
    assert.equal(values.size, 1, `${key}: national share differs between rows`);
    const [value] = [...values];
    assert.ok(typeof value === "number" && value >= 0 && value <= 100, key);
  }
});

test("published commuting table: hidden counts come two or more to a group, flags match", () => {
  const groups = new Map<string, Published[]>();
  for (const r of published.rows) {
    const key = `${r.year} ${r.category}`;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  for (const [key, rows] of groups) {
    for (const c of counts) {
      const hidden = rows.filter((r) => r[c] === null).length;
      assert.ok(hidden !== 1, `${key}: exactly one hidden ${c}`);
    }
    for (const r of rows) {
      const where = `${key} ${r.district_code}`;
      if (r.suppression_flag === "primary") assert.equal(r.total_packages, null, where);
      else assert.notEqual(r.total_packages, null, where);
      const anyHidden = [
        ...counts,
        "out_of_district_prescribing_pct",
        "out_of_region_prescribing_pct",
        "out_of_district_dispensing_pct",
      ].some((c) => r[c] === null);
      if (r.suppression_flag === "none") assert.ok(!anyHidden, `${where}: flag none with a gap`);
    }
  }
});

test("published commuting table: no share multiplies back into 1 to 4 packages", () => {
  assert.deepEqual(shareLeaks(published.rows), []);
});
