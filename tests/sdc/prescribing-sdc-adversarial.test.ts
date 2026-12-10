// Adversarial check of the NR-04-68 prescribing tables: the region table and the site-type table
// split the same national total, so an attacker can difference one against the other. The attacker
// below solves that shared equation per (year, category, age) and reports any hidden cell it can
// recover exactly or prove to be below 5. It runs on 200 synthetic cases and on the published files.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { buildDevicePrescribingTables } from "../../src/device-prescribing-tables.ts";
import { SMALL_CELL_THRESHOLD } from "../../src/regions.ts";
import { applyLineSuppression, type LineCell } from "../../src/sdc-lines.ts";
import type { PrescribingCell } from "../../src/uzis-device-prescribing.ts";

type PublishedRow = {
  year: number;
  device_category: string;
  age_group: string;
  person_months: number | null;
  quantity: number | null;
  reimbursement_czk: number | null;
};
const MEASURES = ["person_months", "quantity", "reimbursement_czk"] as const;

/**
 * Differencing attacker. Per group, `sum(region) = sum(site type)`. With hidden cells on one side
 * only, their sum is known: one hidden cell is recovered exactly, several are bounded by
 * `sum - (k - 1)`. With hidden cells on both sides the equation gives no upper bound.
 */
function attack(regionRows: PublishedRow[], siteRows: PublishedRow[]): string[] {
  const groups = new Map<string, { r: PublishedRow[]; s: PublishedRow[] }>();
  const key = (x: PublishedRow) => `${x.year}|${x.device_category}|${x.age_group}`;
  for (const x of regionRows) {
    const g = groups.get(key(x)) ?? { r: [], s: [] };
    g.r.push(x);
    groups.set(key(x), g);
  }
  for (const x of siteRows) {
    const g = groups.get(key(x)) ?? { r: [], s: [] };
    g.s.push(x);
    groups.set(key(x), g);
  }
  const leaks: string[] = [];
  for (const [k, { r, s }] of groups) {
    for (const m of MEASURES) {
      const hr = r.filter((x) => x[m] === null);
      const hs = s.filter((x) => x[m] === null);
      if (hr.length > 0 && hs.length > 0) continue;
      const hidden = hr.length > 0 ? hr : hs;
      if (hidden.length === 0) continue;
      const visible = (rows: PublishedRow[]) => rows.reduce((a, x) => a + (x[m] ?? 0), 0);
      const hiddenSum = Math.abs(visible(s) - visible(r));
      if (hidden.length === 1) leaks.push(`${k} ${m}: one hidden cell recovered = ${hiddenSum}`);
      else if (m === "person_months" && hiddenSum - (hidden.length - 1) < SMALL_CELL_THRESHOLD) {
        leaks.push(`${k} ${m}: ${hidden.length} hidden cells proven < 5 (sum ${hiddenSum})`);
      }
    }
  }
  return leaks;
}

test("applyLineSuppression closes single hidden cells, single-cell lines and narrow sums", () => {
  const mk = (hidden: boolean, weight: number): LineCell => ({ hidden, weight });
  const line = [mk(true, 3), mk(false, 50), mk(false, 20)];
  assert.equal(applyLineSuppression([line]), 1);
  assert.deepEqual(
    line.map((c) => c.hidden),
    [true, false, true]
  );

  // A line with one hidden cell and nothing else to hide pushes a second cell into its partner.
  const lone = [mk(true, 2)];
  const partner = [mk(false, 40), mk(false, 9)];
  assert.equal(applyLineSuppression([lone, partner], [[0, 1]]), 2);
  assert.deepEqual(
    partner.map((c) => c.hidden),
    [true, true]
  );

  // Two hidden cells summing to 4 would prove both are below 5: a third cell is hidden.
  const narrow = [mk(true, 2), mk(true, 2), mk(false, 30), mk(false, 7)];
  assert.equal(applyLineSuppression([narrow]), 1);
  assert.equal(narrow[3]!.hidden, true);
});

// Mulberry32 deterministic PRNG so every run checks the same 200 synthetic tables.
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test("200 synthetic region × site-type tables leave no hidden cell recoverable by differencing", () => {
  const rand = mulberry32(190);
  const regions = ["CZ010", "CZ020", "CZ031", "CZ041", "multi", "unknown"];
  const types = ["cds_centre", "diabetology", "paediatrics", "other"];
  let hiddenTotal = 0;
  for (let run = 0; run < 200; run++) {
    const byRegion = new Map<string, PrescribingCell>();
    const bySiteType = new Map<string, PrescribingCell>();
    const add = (
      map: Map<string, PrescribingCell>,
      k: string,
      month: number,
      n: number,
      icz: string
    ) => {
      let c: PrescribingCell | undefined = map.get(k);
      if (!c) {
        c = {
          year: 2025,
          key: k,
          device_category: "cgm_sensor",
          age_group: "0-19",
          person_months: 0,
          quantity: 0,
          reimbursement_milli_czk: 0,
          sites: new Set(),
          providers: new Set(),
          monthly: new Map(),
          monthlyByCode: new Map(),
        };
        map.set(k, c);
      }
      c.person_months += n;
      c.quantity += n * 3;
      c.reimbursement_milli_czk += n * 1_000_000;
      c.sites.add(icz);
      c.providers.add(`provider-of-${icz}`);
      c.monthly.set(month, (c.monthly.get(month) ?? 0) + n);
      c.monthlyByCode.set(`${month}|5015875`, (c.monthlyByCode.get(`${month}|5015875`) ?? 0) + n);
    };
    const rows = 5 + Math.floor(rand() * 60);
    for (let i = 0; i < rows; i++) {
      // Skewed draws so small regions and rare site types appear often.
      const region = regions[Math.floor(rand() ** 2 * regions.length)]!;
      const type = types[Math.floor(rand() ** 1.5 * types.length)]!;
      const month = 1 + Math.floor(rand() * 12);
      const n = 1 + Math.floor(rand() * (rand() < 0.3 ? 12 : 3));
      const icz = `site${Math.floor(rand() * 12)}`;
      add(byRegion, region, month, n, icz);
      add(bySiteType, type, month, n, icz);
    }
    const { regionRows, siteTypeRows, stats } = buildDevicePrescribingTables({
      rowsScanned: 0,
      e10Rows: 0,
      e10RowsWithItemDiagnosis: 0,
      e10RowsWithoutAgeGroup: 0,
      deviceRowsByRegion: new Map(),
      monthsByYear: new Map([[2025, new Set(Array.from({ length: 12 }, (_, i) => i + 1))]]),
      byRegion,
      bySiteType,
    });
    hiddenTotal += stats.primary + stats.complementary;
    assert.deepEqual(attack(regionRows, siteTypeRows), [], `run ${run}`);
  }
  assert.ok(hiddenTotal > 200, "synthetic cases must exercise suppression");
});

test("published prescribing tables resist differencing between regions and site types", async () => {
  const outDir = path.join(process.cwd(), "data", "processed");
  const read = async (name: string) =>
    (
      JSON.parse(await readFile(path.join(outDir, `${name}.json`), "utf8")) as {
        rows: PublishedRow[];
      }
    ).rows;
  const regionRows = await read("t1d-device-prescribing-by-region").catch(() => null);
  const siteRows = await read("t1d-device-prescribing-by-site-type").catch(() => null);
  assert.ok(
    regionRows && regionRows.length > 0,
    "missing published t1d-device-prescribing-by-region.json"
  );
  assert.ok(
    siteRows && siteRows.length > 0,
    "missing published t1d-device-prescribing-by-site-type.json"
  );
  assert.ok(
    regionRows.some((r) => r.person_months === null),
    "expected suppressed cells"
  );
  assert.deepEqual(attack(regionRows, siteRows), []);
  // Every visible cell rests on at least 5 person-months; hidden rows hide every measure.
  for (const r of [...regionRows, ...siteRows]) {
    if (r.person_months !== null) assert.ok(r.person_months >= SMALL_CELL_THRESHOLD);
    else assert.equal(r.quantity ?? r.reimbursement_czk, null);
  }
});
