// The watch must flag files for any future year (2027, 2031) without a code change, and stay quiet
// about files we already know. Listings below copy the shape of the real ÚZIS autoindex pages.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  ArchiveWatchSchema,
  listingFolders,
  missingVzpYear,
  parseListing,
  renderWatchIssue,
  unknownFiles,
} from "../../src/archive-watch.ts";

const BASE = "https://datanzis.uzis.gov.cz/data/NR-04-NRHZS";

const LISTING = `<table>
<tr><th><a href="?C=N;O=D">Name</a></th><th><a href="?C=M;O=A">Last modified</a></th></tr>
<tr><td><a href="/data/NR-04-NRHZS/">Parent Directory</a></td></tr>
<tr><td><a href="Archiv/">Archiv/</a></td></tr>
<tr><td><a href="Otevrena-data-NR-04-82.csv.gz">Otevrena-data-NR-04-82.csv.gz</a></td></tr>
<tr><td><a href="Otevrena-data-NR-04-82.csv-metadata.json">Otevrena-data-NR-04-82.csv-metadata.json</a></td></tr>
<tr><td><a href="Nov%C3%BD%20soubor.csv">Nový soubor.csv</a></td></tr>
<tr><td><a href="https://example.org/x.csv">jinam</a></td></tr>
</table>`;

test("parseListing keeps files and folders, drops sort links, parents and other hosts", () => {
  assert.deepEqual(parseListing(LISTING), {
    files: [
      "Otevrena-data-NR-04-82.csv.gz",
      "Otevrena-data-NR-04-82.csv-metadata.json",
      "Nový soubor.csv",
    ],
    folders: ["Archiv/"],
  });
  assert.deepEqual(parseListing("<html>chyba</html>"), { files: [], folders: [] });
});

test("listingFolders maps archives to their register folder and skips other hosts", () => {
  const urls = [
    `${BASE}/NR-04-82/Otevrena-data-NR-04-82.csv.gz`,
    `${BASE}/NR-04-82/Archiv/Otevrena-data-NR-04-82-2024.csv.gz`,
    `${BASE}/NR-04-80/Archiv/Otevrena-data-NR-04-80-2031.csv.gz`,
    "https://data.mzcr.cz/data/distribuce/nr-05-01.csv",
    "https://media.vzpstatic.cz/media/Default/ciselniky/pzt.xlsx",
  ];
  assert.deepEqual(listingFolders(urls), [`${BASE}/NR-04-80/`, `${BASE}/NR-04-82/`]);
});

test("unknownFiles flags a new year's archive and ignores known, metadata and monthly files", () => {
  const archiv = `${BASE}/NR-04-82/Archiv/`;
  const catalogued = [`${archiv}Otevrena-data-NR-04-82-2024.csv.gz`];
  const notUsed = [`${archiv}Otevrena-data-NR-04-82-2020.csv.gz`];
  const listed = [
    ...catalogued,
    ...notUsed,
    `${archiv}Otevrena-data-NR-04-82-2031.csv.gz`,
    `${archiv}Otevrena-data-NR-04-82-2027.csv.gz`,
    `${archiv}Otevrena-data-NR-04-82-2027.csv-metadata.json`,
    `${BASE}/NR-01-06/Archiv/Otevrena-data-NR-01-06-2027-01.csv`,
  ];
  assert.deepEqual(unknownFiles(listed, catalogued, notUsed), [
    `${archiv}Otevrena-data-NR-04-82-2027.csv.gz`,
    `${archiv}Otevrena-data-NR-04-82-2031.csv.gz`,
  ]);
});

test("missingVzpYear asks for last year's closing snapshot in any year", () => {
  const ids = ["vzp-pzt-poukaz", "vzp-pzt-prev", "vzp-pzt-2021", "vzp-pzt-2025"];
  assert.equal(missingVzpYear(ids, new Date("2026-12-31T12:00:00Z")), null);
  assert.equal(missingVzpYear(ids, new Date("2027-01-02T06:00:00Z")), 2026);
  assert.equal(missingVzpYear([...ids, "vzp-pzt-2026"], new Date("2027-01-02T06:00:00Z")), null);
  assert.equal(missingVzpYear(ids, new Date("2031-06-01T06:00:00Z")), 2030);
  assert.equal(missingVzpYear(["vzp-pzt-poukaz"], new Date("2027-01-02T06:00:00Z")), 2026);
});

test("renderWatchIssue is null when all is known and lists each finding with a checklist", () => {
  assert.equal(
    renderWatchIssue({
      problems: [],
      waiting: [],
      overdue: [],
      revised: [],
      unknown: [],
      vzpYear: null,
    }),
    null
  );
  const body = renderWatchIssue({
    problems: ["uzis-nr-04-82: HTTP 404"],
    waiting: [
      "`sukl-dlp`: u zdroje je soubor z 26. 12. 2026, data jsou ze souboru z 27. 11. 2026.",
    ],
    overdue: ["`sukl-dlp`: nejnovější soubor je z 27. 11. 2026"],
    revised: ["vzp-pzt-2025"],
    unknown: [`${BASE}/NR-04-82/Archiv/Otevrena-data-NR-04-82-2027.csv.gz`],
    vzpYear: 2026,
  });
  assert.ok(body);
  const parts = [
    "## Zdroj neodpovídá",
    "## Nová data čekají déle než 7 dní",
    "## Zdroj nevyšel",
    "## Zmrazený",
    "## Nové soubory",
    "## Číselník VZP",
  ];
  for (const part of parts) {
    assert.ok(body.includes(part), part);
  }
  assert.match(body, /`vzp-pzt-2026`/);
  assert.match(body, /- \[ \] /);
  assert.ok(!body.includes("—"), "bez dlouhé pomlčky");
  const onlyVzp = renderWatchIssue({
    problems: [],
    waiting: [],
    overdue: [],
    revised: [],
    unknown: [],
    vzpYear: 2030,
  });
  assert.ok(onlyVzp && !onlyVzp.includes("## Zdroj") && onlyVzp.includes("vzp-pzt-2030"));
});

test("archive-watch.json parses and names only files on the ÚZIS data portal", () => {
  const file = path.join(process.cwd(), ".github", "archive-watch.json");
  const watch = ArchiveWatchSchema.parse(JSON.parse(readFileSync(file, "utf8")));
  assert.ok(watch.notUsed.length > 0);
  for (const { url } of watch.notUsed) {
    assert.equal(new URL(url).hostname, "datanzis.uzis.gov.cz", url);
    assert.match(url, /\/Archiv\//, url);
  }
  const catalogue = JSON.parse(readFileSync(path.join(process.cwd(), "sources.json"), "utf8")) as {
    sources: Array<{ url: string }>;
  };
  const used = new Set(catalogue.sources.map((s) => s.url));
  for (const { url } of watch.notUsed)
    assert.ok(!used.has(url), `v katalogu i mezi nepoužitými: ${url}`);
});
