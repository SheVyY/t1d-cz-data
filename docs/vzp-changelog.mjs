// Cumulative monthly VZP reimbursement changelog (#160).
import {
  formatVzpChangelogEntry,
  formatVzpTableDisplay,
  withEditionDates,
} from "./explorer-logic.mjs";
import { renderChangelogMobileCards } from "./mobile-views.mjs";
import { IS_EN, LOCALE, ROOT_PREFIX, setStatusRow } from "./page-env.mjs";

export function loadVzpChangelog({ onRows }) {
  if (document.getElementById("vzp-changelog-body")) {
    fetch(`${ROOT_PREFIX}/data/processed/vzp-reimbursement-changelog.json`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data) => {
        const tbody = document.getElementById("vzp-changelog-body");
        if (!tbody) return;
        const allRows = withEditionDates(data);
        onRows(allRows);
        const rows = allRows.slice(0, 60);
        const headingEl = document.getElementById("vzp-historie-heading");
        if (headingEl && rows.length > 0) {
          // The table shows the newest 60; the heading counts every recorded change.
          const total = allRows.length;
          const latestDate = rows[0]?.edition_date || "";
          const entryPhrase = IS_EN
            ? `${total} ${total === 1 ? "entry" : "entries"}`
            : total === 1
              ? "1 záznam"
              : total >= 2 && total <= 4
                ? `${total} záznamy`
                : `${total} záznamů`;
          headingEl.textContent = IS_EN
            ? `Monthly VZP reimbursement changelog (${entryPhrase}${latestDate ? `, latest ${latestDate}` : ""})`
            : `Historie měsíčních změn úhrad VZP (${entryPhrase}${latestDate ? `, nejnovější ${latestDate}` : ""})`;
        }
        if (rows.length === 0) {
          setStatusRow(
            tbody,
            9,
            IS_EN
              ? "No monthly changes recorded in watched categories yet."
              : "Zatím nebyly zaznamenány žádné měsíční změny ve sledovaných kategoriích."
          );
          return;
        }
        const fieldLabelMap = IS_EN
          ? {
              reimbursement_czk: "Reimbursement",
              max_copay_czk: "Max copay",
              max_price_czk: "Max price",
              reimbursement_group: "UHS group",
            }
          : {
              reimbursement_czk: "Úhrada VZP",
              max_copay_czk: "Max. doplatek",
              max_price_czk: "Max. cena",
              reimbursement_group: "ÚHS",
            };
        tbody.replaceChildren();
        renderChangelogMobileCards({
          rows,
          container: document.getElementById("vzp-changelog-cards"),
          isEn: IS_EN,
          locale: LOCALE,
          formatVzpChangelogEntry,
          formatVzpTableDisplay,
          fieldLabelMap,
        });
        for (const row of rows) {
          const fmt = formatVzpChangelogEntry(row, LOCALE);
          const niceDetail = fmt.detail.replace(
            /^(reimbursement_czk|max_copay_czk|max_price_czk|reimbursement_group):/,
            (_, k) => `${fieldLabelMap[k] || k}:`
          );
          const tr = document.createElement("tr");
          const cells = [
            { code: fmt.versionRange },
            { text: fmt.effectiveDate },
            { text: fmt.changeLabel },
            { code: row.vzp_code || "-" },
            { text: fmt.categoryLabel },
            {
              text: (() => {
                const displayName = formatVzpTableDisplay(row, LOCALE).name;
                return row.manufacturer_name
                  ? `${displayName} (${row.manufacturer_name})`
                  : displayName || "-";
              })(),
            },
            { text: niceDetail },
            { text: fmt.reimbursementText, num: true },
            { text: fmt.copayText, num: true },
          ];
          for (const c of cells) {
            const td = document.createElement("td");
            if (c.num) td.className = "num";
            if (c.code) {
              const el = document.createElement("code");
              el.textContent = c.code;
              td.appendChild(el);
            } else {
              td.textContent = c.text;
            }
            tr.appendChild(td);
          }
          tbody.appendChild(tr);
        }
      })
      .catch(() => {
        const tbody = document.getElementById("vzp-changelog-body");
        if (tbody) {
          setStatusRow(
            tbody,
            9,
            IS_EN
              ? "Open this page over HTTP / GitHub Pages or inspect data/processed/vzp-reimbursement-changelog.csv."
              : "Pro živé načtení historie změn otevřete stránku přes HTTP / GitHub Pages nebo zobrazte data/processed/vzp-reimbursement-changelog.csv."
          );
        }
      });
  }
}
