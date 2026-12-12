// The "Co hradí pojišťovna" summary is printed and read on phones, so its wording and its
// numbers are pinned here against the published device catalog.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  COVERAGE_CATEGORY_LABELS,
  COVERAGE_CATEGORY_ORDER,
  COVERAGE_EXCLUDED_CATEGORIES,
  type CoverageDeviceRow,
  coverageAsOf,
  coverageDisclaimer,
  coverageSummary,
  formatCoverageDate,
} from "../../docs/coverage-logic.mjs";
import { DEVICE_CATEGORY_LABELS_CS } from "../../src/classify.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const loadRows = async () =>
  (
    JSON.parse(
      await readFile(path.join(ROOT, "data/processed/vzp-diabetes-devices.json"), "utf8")
    ) as { rows: CoverageDeviceRow[] }
  ).rows;

test("every catalog category is either summarised or excluded on purpose", () => {
  const placed = [...COVERAGE_CATEGORY_ORDER, ...COVERAGE_EXCLUDED_CATEGORIES].sort();
  assert.deepEqual(placed, Object.keys(DEVICE_CATEGORY_LABELS_CS).sort());
  assert.deepEqual(COVERAGE_CATEGORY_LABELS.cs, DEVICE_CATEGORY_LABELS_CS);
  assert.deepEqual(
    Object.keys(COVERAGE_CATEGORY_LABELS.en).sort(),
    Object.keys(COVERAGE_CATEGORY_LABELS.cs).sort()
  );
});

test("an unknown category stops the build instead of vanishing from the printout", () => {
  assert.throws(
    () => coverageSummary([{ category: "new_device_type" }]),
    /unplaced category new_device_type/
  );
});

test("the disclaimer says unofficial and no warranty in both languages", () => {
  const cs = coverageDisclaimer("2026-12-01", "cs");
  const en = coverageDisclaimer("2026-12-01", "en");
  assert.match(cs, /^Neoficiální orientační přehled bez záruky\. .*číselníku VZP k 1\. 12\. 2026,/);
  assert.match(cs, /Vše ověřte u své pojišťovny nebo diabetologa\.$/);
  assert.match(en, /^Unofficial overview with no warranty\. .* as of 1 December 2026;/);
  // The page intro says the statutory limits are the same at every insurer; the warning must agree.
  assert.match(cs, /limity stanoví zákon a platí u všech 7 pojišťoven/);
  assert.match(en, /limits are set by law and apply at all 7 insurers/);
  for (const text of [cs, en]) assert.doesNotMatch(text, /—|[Jj]iné pojišťovny|[Oo]ther insurers/);
  assert.equal(formatCoverageDate("2027-01-05", "cs"), "5. 1. 2027");
});

test("published catalog: rows, order, CGM split by limit group and folded approval", async () => {
  const rows = await loadRows();
  assert.match(coverageAsOf(rows) ?? "", /^\d{4}-\d{2}-\d{2}$/);
  const items = coverageSummary(rows, { lang: "cs", seeAlso: "list 3.1" });
  const shown = new Set(items.map((i) => i.category));
  for (const c of COVERAGE_EXCLUDED_CATEGORIES) assert.ok(!shown.has(c), `${c} must not show`);
  const order = items.map((i) => COVERAGE_CATEGORY_ORDER.indexOf(i.category));
  assert.deepEqual(
    order,
    [...order].sort((a, b) => a - b),
    "rows follow COVERAGE_CATEGORY_ORDER"
  );

  const included = rows.filter((r) => !COVERAGE_EXCLUDED_CATEGORIES.includes(r.category));
  assert.equal(
    items.reduce((n, i) => n + i.total, 0),
    included.length,
    "every included product is counted exactly once"
  );

  const cgm = items.filter((i) => i.category === "cgm_sensor");
  const groups = new Set(
    rows.filter((r) => r.category === "cgm_sensor").map((r) => r.reimbursement_group)
  );
  assert.equal(cgm.length, groups.size, "one CGM sensor row per reimbursement group");
  for (const item of cgm) {
    // Each limit group carries a plain name before its code, so nobody has to know what 05.02.05.01 is.
    assert.match(item.label, /: (plnohodnotné|základní) CGM, skupina \d/);
    if (item.label.includes("05.02.04.02")) {
      assert.match(item.approval, /u DM1, dětí, těhotných a pokračování bez RL/);
      assert.match(item.approval, /po 8\. měsíci/);
    } else if (item.label.includes("05.02.05.01")) {
      assert.match(
        item.approval,
        /u dětí s DM1, těhotných, po transplantaci a při pokračování bez RL/
      );
      assert.match(item.approval, /u dospělých s DM1 při 1\. preskripci/);
    }
    assert.match(item.note, /^společný roční limit [\d\s ,]+ Kč/);
  }
  const pump = items.find((i) => i.category === "insulin_pump");
  assert.ok(pump, "insulin_pump row must be present");
  assert.match(pump.prescribers, /smluvní diabetologické centrum/);
  for (const item of items) {
    assert.ok(item.noCopay <= item.total);
    assert.equal(item.noCopayText, `${item.noCopay} z ${item.total}`);
    for (const v of Object.values(item)) assert.doesNotMatch(String(v), /—|undefined|NaN|null/);
  }
});

test("pump row reports the unpaid product and the partial quantity limit honestly", () => {
  const pump = (over: Partial<CoverageDeviceRow>): CoverageDeviceRow => ({
    category: "insulin_pump",
    prescription_limit: "DIA",
    approval_flag: "Z",
    unit: "ks",
    reimbursement_czk: 80000,
    max_copay_czk: 0,
    quantity_limit: 1,
    period_months: 48,
    effective_date: "2026-12-01",
    ...over,
  });
  const rows = [
    pump({}),
    pump({ reimbursement_tier2_czk: 73043 }),
    pump({ reimbursement_czk: 0, max_copay_czk: null, quantity_limit: null, period_months: null }),
  ];
  const [cs] = coverageSummary(rows, { lang: "cs" });
  assert.equal(cs!.quantity, "1 ks za 4 roky (u 2 z 3)");
  assert.equal(cs!.approval, "ano, revizní lékař");
  assert.equal(cs!.note, "1 bez úhrady v číselníku; u některých výrobků druhá, nižší úhrada");
  assert.equal(cs!.reimbursement, "80 000 Kč".replace(" ", " "));
  const [en] = coverageSummary(rows, { lang: "en" });
  assert.equal(en!.quantity, "1 pcs per 4 years (for 2 of 3)");
  assert.equal(en!.prescribers, "diabetologist (contracted diabetes center)");
});

test("prescribers list the common specialty first and the rest as 'u některých'", () => {
  const rows: CoverageDeviceRow[] = [
    { category: "glucometer", prescription_limit: "DIA" },
    { category: "glucometer", prescription_limit: "DIA,INT,PRL" },
  ];
  const [item] = coverageSummary(rows, { lang: "cs" });
  assert.equal(item!.prescribers, "diabetolog; u některých výrobků i internista, praktický lékař");
  assert.equal(item!.approval, "v číselníku neuvedeno", "a missing flag is never shown as 'ne'");
});
