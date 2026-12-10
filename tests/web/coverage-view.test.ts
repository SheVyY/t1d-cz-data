// The web summary must say what the printed sheet says and never parse catalog text as HTML.
// A tiny fake DOM is enough: the module only uses createElement, dataset, textContent and append.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  COVERAGE_FIELD_LABELS,
  type CoverageDeviceRow,
  coverageAsOf,
  coverageDisclaimer,
  coverageSummary,
} from "../../docs/coverage-logic.mjs";
import { renderCoverageSummary } from "../../docs/coverage-view.mjs";

type FakeNode = {
  tag: string;
  className: string;
  textContent: string;
  dataset: Record<string, string>;
  children: FakeNode[];
  append: (...n: FakeNode[]) => void;
  replaceChildren: (...n: FakeNode[]) => void;
};

function el(tag: string): FakeNode {
  const node: FakeNode = {
    tag,
    className: "",
    textContent: "",
    dataset: {},
    children: [],
    append: (...n) => node.children.push(...n),
    replaceChildren: (...n) => {
      node.children = n;
    },
  };
  return node;
}

function fakeRoot(withList = true) {
  const list = el("ul");
  const warning = el("p");
  warning.textContent = "fallback";
  const root = {
    querySelector: (sel: string) =>
      sel === "[data-coverage-list]" ? (withList ? list : null) : warning,
  };
  return { root: root as unknown as Parameters<typeof renderCoverageSummary>[0], list, warning };
}

// Node has no document; the module only needs createElement while the test runs.
const g = globalThis as { document?: unknown };
function withFakeDocument(t: { after: (fn: () => void) => void }): void {
  g.document = { createElement: el };
  t.after(() => {
    delete g.document;
  });
}

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const loadRows = async () =>
  (
    JSON.parse(
      await readFile(path.join(ROOT, "data/processed/vzp-diabetes-devices.json"), "utf8")
    ) as { rows: CoverageDeviceRow[] }
  ).rows;

test("renders one item per summarised type with labelled facts and the dated disclaimer", async (t) => {
  const rows = await loadRows();
  withFakeDocument(t);
  for (const lang of ["cs", "en"] as const) {
    const { root, list, warning } = fakeRoot();
    assert.equal(renderCoverageSummary(root, rows, lang), true);
    const expected = coverageSummary(rows, { lang });
    assert.equal(list.children.length, expected.length);
    assert.equal(warning.textContent, coverageDisclaimer(coverageAsOf(rows)!, lang));
    const [name, dl] = list.children[0]?.children ?? [];
    assert.equal(name?.textContent, expected[0]?.label);
    const facts = dl?.children ?? [];
    for (const pair of facts) {
      const key = pair.dataset.fact as keyof (typeof COVERAGE_FIELD_LABELS)["cs"];
      assert.equal(pair.children[0]?.textContent, COVERAGE_FIELD_LABELS[lang][key]);
    }
    assert.ok(facts.some((p) => p.dataset.fact === "copay"));
  }
});

test("keeps the static fallback when the date or the list is missing", async (t) => {
  withFakeDocument(t);
  const rows = await loadRows();
  const undated = rows.map((r) => ({ ...r, effective_date: "" }));
  const a = fakeRoot();
  assert.equal(renderCoverageSummary(a.root, undated, "cs"), false);
  assert.equal(a.warning.textContent, "fallback");
  const b = fakeRoot(false);
  assert.equal(renderCoverageSummary(b.root, rows, "cs"), false);
  assert.equal(b.warning.textContent, "fallback");
});
