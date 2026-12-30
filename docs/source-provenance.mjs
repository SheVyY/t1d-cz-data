// Snapshot date, source dates and the SHA-256 provenance table from provenance.json, with a strict
// HTTPS allowlist for the links.
import { isSafeOfficialUrl, translateProvenanceField } from "./explorer-logic.mjs";
import { renderProvenanceMobileCards } from "./mobile-views.mjs";
import { IS_EN, LOCALE, ROOT_PREFIX, setStatusRow } from "./page-env.mjs";

// Register snapshots (e.g. NRPZS) change monthly, so the "as of" date under a chart comes from
// the source's own publication date in provenance.json, never from text that would go stale.
function fillSourceDates(sources) {
  if (!sources) return;
  const fmt = new Intl.DateTimeFormat(IS_EN ? "en-GB" : "cs-CZ", {
    day: "numeric",
    month: IS_EN ? "short" : "numeric",
    year: "numeric",
    timeZone: "Europe/Prague",
  });
  for (const el of document.querySelectorAll("[data-source-date]")) {
    const src = sources[el.getAttribute("data-source-date")];
    const when = src && new Date(src.lastModified || src.fetchedAt);
    if (!when || Number.isNaN(when.getTime())) continue;
    el.textContent = IS_EN ? `(as of ${fmt.format(when)})` : `(stav k ${fmt.format(when)})`;
  }
}

export function loadProvenance({ onSnapshotDate, onCiteMeta }) {
  if (
    document.getElementById("meta-date") ||
    document.getElementById("provenance-body") ||
    document.querySelector("[data-source-date]")
  ) {
    fetch(`${ROOT_PREFIX}/data/processed/provenance.json`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((prov) => {
        if (prov.generatedAt) onSnapshotDate(String(prov.generatedAt).slice(0, 10));
        const strip = document.getElementById("meta-date");
        if (strip && prov.generatedAt) {
          strip.textContent = IS_EN
            ? `Data snapshot: ${prov.generatedAt.slice(0, 10)}`
            : `Data k: ${prov.generatedAt.slice(0, 10)}`;
        }
        fillSourceDates(prov.sources);
        if (prov.generatedAt || prov.pipelineVersion) {
          const citeMeta = {
            snapshotDate: prov.generatedAt ? prov.generatedAt.slice(0, 10) : null,
            version: prov.pipelineVersion || null,
          };
          onCiteMeta(citeMeta);
        }
        const tbody = document.getElementById("provenance-body");
        if (!tbody || !prov.sources) return;
        tbody.replaceChildren();
        const mobileProvEntries = [];
        for (const [id, s] of Object.entries(prov.sources)) {
          const tr = document.createElement("tr");
          const parsedMod = s.lastModified ? Date.parse(s.lastModified) : Number.NaN;
          const cleanMod = Number.isFinite(parsedMod)
            ? new Date(parsedMod).toISOString().slice(0, 10)
            : s.lastModified || (IS_EN ? "n/a" : "neuvedeno");
          const publisher = translateProvenanceField(s.publisher, LOCALE);
          const license = translateProvenanceField(s.license, LOCALE);
          const shaPrefix = (s.sha256 || "").slice(0, 16);
          mobileProvEntries.push({
            id,
            publisher,
            license,
            lastModified: cleanMod,
            shaPrefix,
            url: s.finalUrl,
          });
          const cols = [
            { code: id },
            { text: publisher },
            { text: license },
            { text: cleanMod },
            { code: shaPrefix },
            { url: s.finalUrl, id },
          ];
          for (const c of cols) {
            const td = document.createElement("td");
            if (c.code) {
              const el = document.createElement("code");
              el.textContent = c.code;
              td.appendChild(el);
            } else if (c.url) {
              if (isSafeOfficialUrl(c.url)) {
                const a = document.createElement("a");
                a.href = c.url;
                a.target = "_blank";
                a.rel = "noopener noreferrer";
                a.setAttribute(
                  "aria-label",
                  IS_EN
                    ? `Open official source file ${c.id}`
                    : `Otevřít oficiální soubor zdroje ${c.id}`
                );
                a.textContent = IS_EN ? "Open official file" : "Otevřít oficiální soubor";
                td.appendChild(a);
              } else {
                td.textContent = IS_EN ? "Unverified URL" : "Neověřená URL";
              }
            } else {
              td.textContent = c.text;
            }
            tr.appendChild(td);
          }
          tbody.appendChild(tr);
        }
        renderProvenanceMobileCards({
          entries: mobileProvEntries,
          container: document.getElementById("provenance-cards"),
          isEn: IS_EN,
          isSafeOfficialUrl,
        });
      })
      .catch(() => {
        const tbody = document.getElementById("provenance-body");
        if (tbody) {
          setStatusRow(
            tbody,
            6,
            IS_EN
              ? "Open this page over HTTP / GitHub Pages or inspect data/processed/provenance.json."
              : "Pro živé načtení tabulky otevřete stránku přes HTTP / GitHub Pages nebo zobrazte data/processed/provenance.json."
          );
        }
      });
  }
}
