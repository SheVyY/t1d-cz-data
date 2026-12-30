// Loads the VZP catalog once and hands it to the summary, the table and the calculator.
import { populateCgmCalculator } from "./cgm-calculator.mjs";
import { renderCgmCopayAnswer, renderCoverageSummary } from "./coverage-view.mjs";
import { IS_EN, ROOT_PREFIX, setStatusRow } from "./page-env.mjs";

export function loadVzpDevices({ catalog, devicesPane }) {
  const coverageRoot = document.querySelector("[data-coverage-summary]");
  if (
    document.getElementById("vzp-cgm-body") ||
    document.getElementById("calc-sensor") ||
    coverageRoot
  ) {
    fetch(`${ROOT_PREFIX}/data/processed/vzp-diabetes-devices.json`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((vzp) => {
        if (!Array.isArray(vzp.rows)) return;
        // The summary is extra: if it fails, the catalog and calculator below must still render.
        if (coverageRoot) {
          try {
            renderCoverageSummary(coverageRoot, vzp.rows, IS_EN ? "en" : "cs");
          } catch (err) {
            console.error(err);
          }
        }
        try {
          renderCgmCopayAnswer(
            document.querySelector("[data-cgm-copay-answer]"),
            vzp.rows,
            IS_EN ? "en" : "cs"
          );
        } catch (err) {
          console.error(err);
        }
        const { focusedCode } = catalog.showRows(vzp.rows);
        populateCgmCalculator({
          vzpRows: vzp.rows,
          devicesPane,
          getActiveVzpCategory: catalog.getActiveVzpCategory,
        });
        if (focusedCode) {
          const tray = document.getElementById("vzp-compare-tray");
          if (tray && !tray.hidden && typeof tray.scrollIntoView === "function") {
            const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
            tray.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "nearest" });
          }
        }
      })
      .catch(() => {
        const tbody = document.getElementById("vzp-cgm-body");
        if (tbody) {
          setStatusRow(
            tbody,
            7,
            IS_EN
              ? "Open this page over HTTP / GitHub Pages or download data/processed/vzp-diabetes-devices.csv directly."
              : "Tabulku otevřete přes HTTP / GitHub Pages nebo si stáhněte přímo data/processed/vzp-diabetes-devices.csv."
          );
        }
        const uhsEl = document.getElementById("calc-out-uhs");
        if (uhsEl) {
          uhsEl.textContent = IS_EN
            ? "Calculator requires loading the VZP catalog over HTTP / GitHub Pages."
            : "Kalkulačka vyžaduje načtení katalogu VZP přes HTTP / GitHub Pages.";
        }
      });
  }
}
