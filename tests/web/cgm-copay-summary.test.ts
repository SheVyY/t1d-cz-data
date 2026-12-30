// The copay sentence above the coverage block must agree with the calculator under it, so it is
// checked against the real catalog and the calculator's own budget function, not pinned numbers.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import {
  type CgmCopaySummary,
  cgmCopayAnswer,
  cgmCopaySentence,
  summarizeCgmAnnualCopay,
} from "../../docs/cgm-copay-summary.mjs";
import { renderCgmCopayAnswer } from "../../docs/coverage-view.mjs";
import {
  calculateAnnualCgmBudget,
  getCompatibleTransmittersForSensor,
  inferSensorWearDays,
  type VzpDeviceRow,
} from "../../docs/explorer-logic.mjs";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const loadRows = async () =>
  (
    JSON.parse(
      await readFile(path.join(ROOT, "data", "processed", "vzp-diabetes-devices.json"), "utf8")
    ) as { rows: VzpDeviceRow[] }
  ).rows;

const covered = (rows: VzpDeviceRow[], category: string) =>
  rows.filter((r) => r.category === category && Number(r.reimbursement_czk) > 0);

test("the summary matches the calculator for every covered sensor in the catalog", async () => {
  const rows = await loadRows();
  const sensors = covered(rows, "cgm_sensor");
  const transmitters = covered(rows, "cgm_transmitter_receiver");
  const costs = sensors.map((sensor) => {
    const compat = getCompatibleTransmittersForSensor(sensor, transmitters);
    const budget = calculateAnnualCgmBudget({
      sensor,
      transmitter: transmitters.find((t) => String(t.vzp_code) === compat.defaultCode) ?? null,
      transmitterCountPerYear: compat.defaultCount,
      wearDays: inferSensorWearDays(sensor),
    });
    return Math.round(budget.totalAnnualPatientCostCzk);
  });
  const positive = costs.filter((c) => c > 0);
  const summary = summarizeCgmAnnualCopay(rows);
  assert.ok(summary.total > 0, "the catalog should list covered CGM sensors");
  assert.equal(summary.total, sensors.length);
  assert.equal(summary.zero, costs.length - positive.length);
  assert.equal(summary.minPositive, positive.length ? Math.min(...positive) : null);
  assert.equal(summary.max, positive.length ? Math.max(...positive) : null);
  for (const lang of ["cs", "en"] as const) {
    const sentence = cgmCopaySentence(summary, lang);
    assert.ok(sentence?.includes(String(summary.total)), `${lang} sentence names the count`);
    assert.doesNotMatch(sentence ?? "", /—/);
  }
});

test("phrases all-zero, none-zero, mixed and single-amount answers in both languages", () => {
  const all: CgmCopaySummary = { total: 3, zero: 3, minPositive: null, max: null };
  assert.equal(
    cgmCopayAnswer(all)?.body,
    "S běžnou výdrží senzoru a vysílače vychází doplatek 0\u00a0Kč za rok u všech 3 senzorů."
  );
  assert.equal(
    cgmCopayAnswer(all, "en")?.body,
    "With typical sensor and transmitter life, the copay is CZK\u00a00 a year for all 3 sensors."
  );

  const none: CgmCopaySummary = { total: 2, zero: 0, minPositive: 1012, max: 24722 };
  assert.equal(
    cgmCopayAnswer(none)?.body,
    "S běžnou výdrží senzoru a vysílače vychází doplatek 1 012 až 24 722\u00a0Kč za rok (horní odhad)."
  );
  assert.equal(
    cgmCopayAnswer(none, "en")?.body,
    "With typical sensor and transmitter life, the copay is CZK\u00a01,012 to 24,722 a year (upper estimate)."
  );

  const mixed: CgmCopaySummary = { total: 29, zero: 8, minPositive: 1012, max: 24722 };
  assert.match(
    cgmCopayAnswer(mixed)?.body ?? "",
    /0\u00a0Kč za rok u 8 z 29 senzorů, u ostatních 1/
  );
  assert.match(
    cgmCopayAnswer(mixed, "en")?.body ?? "",
    /for 8 of 29 sensors and CZK\u00a01,012 to/
  );

  const single: CgmCopaySummary = { total: 1, zero: 0, minPositive: 500, max: 500 };
  assert.match(cgmCopayAnswer(single)?.body ?? "", /doplatek 500\u00a0Kč za rok/);
  assert.match(cgmCopayAnswer(single, "en")?.body ?? "", /copay is CZK\u00a0500 a year/);
});

test("returns no answer when nothing is covered and ignores input that is not a list", () => {
  const empty = summarizeCgmAnnualCopay([]);
  assert.deepEqual(empty, { total: 0, zero: 0, minPositive: null, max: null });
  assert.equal(cgmCopayAnswer(empty), null);
  assert.equal(cgmCopaySentence(empty, "en"), null);
  assert.equal(cgmCopayAnswer(null), null);
  assert.equal(
    summarizeCgmAnnualCopay(undefined as unknown as VzpDeviceRow[]).total,
    0,
    "a missing catalog must not throw"
  );
});

type FakeNode = { tag: string; textContent: string; href: string; children: unknown[] };
function el(tag: string) {
  const node = {
    tag,
    textContent: "",
    href: "",
    children: [] as unknown[],
    replaceChildren: (...n: unknown[]) => {
      node.children = n;
    },
    append: (...n: unknown[]) => {
      node.children.push(...n);
    },
  };
  return node;
}

test("renders a bold lead paragraph, then the figures and a calculator link, without parsing HTML", async (t) => {
  const g = globalThis as { document?: unknown };
  g.document = { createElement: el };
  t.after(() => {
    delete g.document;
  });
  const rows = await loadRows();
  const target = el("div");
  assert.equal(
    renderCgmCopayAnswer(
      target as unknown as Parameters<typeof renderCgmCopayAnswer>[0],
      rows,
      "cs"
    ),
    true,
    "the real catalog yields an answer"
  );
  const [leadP, figures] = target.children as [FakeNode, FakeNode];
  assert.equal(leadP.tag, "p");
  assert.equal(figures.tag, "p");
  const [lead] = leadP.children as [FakeNode];
  const [text, link, after] = figures.children as [string, FakeNode, string];
  const expected = cgmCopayAnswer(summarizeCgmAnnualCopay(rows), "cs");
  assert.equal(lead.tag, "strong");
  assert.equal(lead.textContent, expected?.lead);
  assert.equal(text, `${expected?.body} ${expected?.before}`);
  assert.equal(link.tag, "a");
  assert.equal(link.href, "#cgm-kalkulacka");
  assert.equal(after, expected?.after);

  const untouched = el("div");
  assert.equal(
    renderCgmCopayAnswer(
      untouched as unknown as Parameters<typeof renderCgmCopayAnswer>[0],
      [],
      "en"
    ),
    false
  );
  assert.deepEqual(untouched.children, []);
  assert.equal(renderCgmCopayAnswer(null, rows), false);
});
