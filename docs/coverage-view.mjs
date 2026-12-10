// Renders "what insurance covers" on the devices pages from the shared logic, so the web list says
// exactly what the printable Excel sheet says. DOM APIs only: catalog text is never parsed as HTML.
import {
  COVERAGE_FIELD_LABELS,
  coverageAsOf,
  coverageDisclaimer,
  coverageSummary,
} from "./coverage-logic.mjs";

const FACTS = [
  "noCopayText",
  "copay",
  "reimbursement",
  "prescribers",
  "approval",
  "quantity",
  "note",
];
const SEE_ALSO = { cs: "katalog níže", en: "the catalog below" };

/**
 * Fills `[data-coverage-list]` and the dated `[data-coverage-disclaimer]` inside `root`.
 * Returns false and leaves the static fallback text when the catalog has no date.
 */
export function renderCoverageSummary(root, rows, lang = "cs") {
  const l = lang === "en" ? "en" : "cs";
  const list = root.querySelector("[data-coverage-list]");
  const warning = root.querySelector("[data-coverage-disclaimer]");
  const asOf = coverageAsOf(rows);
  if (!list || !warning || !asOf) return false;
  const labels = COVERAGE_FIELD_LABELS[l];
  const items = coverageSummary(rows, { lang: l, seeAlso: SEE_ALSO[l] });
  warning.textContent = coverageDisclaimer(asOf, l);
  list.replaceChildren(
    ...items.map((item) => {
      const li = document.createElement("li");
      li.className = "coverage-item";
      const name = document.createElement("p");
      name.className = "coverage-name";
      name.textContent = item.label;
      const facts = document.createElement("dl");
      facts.className = "coverage-facts";
      for (const key of FACTS) {
        if (!item[key]) continue;
        const pair = document.createElement("div");
        pair.dataset.fact = key;
        const dt = document.createElement("dt");
        const dd = document.createElement("dd");
        dt.textContent = labels[key];
        dd.textContent = item[key];
        pair.append(dt, dd);
        facts.append(pair);
      }
      li.append(name, facts);
      return li;
    })
  );
  return true;
}
