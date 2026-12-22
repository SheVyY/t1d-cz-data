// The edition list of the VZP reimbursement changelog (#229): the date each edition applies from,
// read from the codebook itself, and the merge that keeps "compared" from being lost between runs.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import writeXlsxFile from "write-excel-file/node";
import { diffVzpCatalogues, WATCHED_DIABETES_CATEGORIES } from "../../src/vzp-diff.ts";
import { buildVzpChangelogRows, type VzpChangelogRow } from "../../src/vzp-changelog.ts";
import {
  editionsAfterRun,
  mergeVzpEditions,
  parseKnownVzpEditions,
  type VzpEdition,
} from "../../src/vzp-editions.ts";
import {
  extractVzpVersion,
  newestVzpValidityDate,
  parseVzpDiabetesXlsx,
  readVzpEditionDate,
} from "../../src/vzp.ts";

const url = (version: number) =>
  `https://media.vzpstatic.cz/media/Default/dokumenty/ciselniky/zp/pzt${version}p.xlsx`;
const edition = (version: number, effective_date: string, compared: boolean): VzpEdition => ({
  version,
  effective_date,
  compared,
  url: url(version),
});

test("the edition date is the newest DAT in the whole sheet, whatever the group or format", () => {
  const rows = [
    ["Číselník ZP"],
    ["KOD", "TYP", "DAT"],
    ["5000001", "05", "01112026"],
    ["1000001", "01", "1122026"], // a leading zero lost in a numeric cell, not a diabetes row
    ["5000002", "05", new Date("2026-10-01T00:00:00Z")],
    ["5000003", "05", ""],
    ["5000004", "05", "neplatí"],
  ];
  assert.equal(newestVzpValidityDate(rows), "2026-12-01");
});

test("a codebook without the DAT column or without any valid date stops the run", () => {
  assert.throws(
    () =>
      newestVzpValidityDate([
        ["KOD", "NAZ"],
        ["5000001", "Senzor"],
      ]),
    /DAT/
  );
  assert.throws(
    () =>
      newestVzpValidityDate([
        ["KOD", "DAT"],
        ["5000001", ""],
      ]),
    /platné datum/
  );
});

test("readVzpEditionDate reads the date from an xlsx file", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "vzp-editions-"));
  try {
    const file = path.join(dir, "pzt.xlsx");
    const cells = [
      ["KOD", "DAT"],
      ["5000001", "01112026"],
      ["5000002", "01122026"],
    ].map((row) => row.map((value) => ({ type: String, value })));
    await writeXlsxFile(cells).toFile(file);
    assert.equal(await readVzpEditionDate(file), "2026-12-01");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("known editions: none before the field existed, a broken list throws", () => {
  assert.deepEqual(parseKnownVzpEditions({ rows: [] }), []);
  assert.deepEqual(parseKnownVzpEditions(null), []);
  const known = [edition(1152, "2026-12-01", true)];
  assert.deepEqual(parseKnownVzpEditions({ editions: known }), known);
  assert.throws(() => parseKnownVzpEditions({ editions: [{ ...known[0], version: "1152" }] }));
  assert.throws(() =>
    parseKnownVzpEditions({ editions: [{ ...known[0], effective_date: "1.12." }] })
  );
});

test("merge keeps one entry per version, newest first, fresh data wins and compared stays true", () => {
  const known = [edition(1151, "2026-11-01", true), edition(1150, "2026-10-01", false)];
  const seen = [
    { ...edition(1151, "2026-11-02", false), url: `${url(1151)}?v=2` },
    edition(1152, "2026-12-01", true),
  ];
  assert.deepEqual(mergeVzpEditions(known, seen), [
    edition(1152, "2026-12-01", true),
    { ...edition(1151, "2026-11-02", true), url: `${url(1151)}?v=2` },
    edition(1150, "2026-10-01", false),
  ]);
});

test("a run marks the newer file compared, and the older one only if rows or the list say so", () => {
  const file = (version: number, effective_date: string) => ({
    version,
    effective_date,
    url: url(version),
  });
  const run = { previous: file(1151, "2026-11-01"), current: file(1152, "2026-12-01") };

  // A changelog from before `editions`: 1151 was the newer edition of the 1150 -> 1151 rows.
  const legacy = editionsAfterRun([], [{ current_version: 1151 }, { current_version: 1152 }], run);
  assert.deepEqual(legacy, [edition(1152, "2026-12-01", true), edition(1151, "2026-11-01", true)]);
  assert.deepEqual(Object.keys(legacy[0]!), ["version", "effective_date", "compared", "url"]);

  // A first run ever: nothing says 1151 was compared with 1150.
  assert.deepEqual(editionsAfterRun([], [{ current_version: 1152 }], run), [
    edition(1152, "2026-12-01", true),
    edition(1151, "2026-11-01", false),
  ]);

  // 1151 brought no watched change, so it has no rows, but the list remembers the comparison.
  assert.deepEqual(editionsAfterRun([edition(1151, "2026-11-01", true)], [], run), legacy);

  // A file whose version could not be read is left out.
  assert.deepEqual(editionsAfterRun([], [], { previous: null, current: run.current }), [
    edition(1152, "2026-12-01", true),
  ]);
});

test("published VZP changelog includes edition 1150, all compared sources, and matches raw catalog diff (#42)", async () => {
  const root = process.cwd();
  const ch = JSON.parse(
    await readFile(path.join(root, "data/processed/vzp-reimbursement-changelog.json"), "utf8")
  ) as {
    sources: string[];
    editions: VzpEdition[];
    rows: VzpChangelogRow[];
  };

  const editionVersions = new Set(ch.editions.map((e) => e.version));
  for (const row of ch.rows) {
    if (row.previous_version !== null) {
      assert.ok(
        editionVersions.has(row.previous_version),
        `missing edition ${row.previous_version}`
      );
    }
    if (row.current_version !== null) {
      assert.ok(editionVersions.has(row.current_version), `missing edition ${row.current_version}`);
    }
  }
  assert.equal(
    ch.sources.length,
    2,
    "sources[] keeps the latest [older, newer] comparison pair (v1.x contract)"
  );
  for (const ed of ch.editions) {
    assert.match(ed.url, new RegExp(`pzt${ed.version}p\\.xlsx$`));
  }

  assert.ok(editionVersions.has(1150), "edition 1150 must be present in editions[]");
  const codes1150 = new Set(
    ch.rows
      .filter((r) => r.previous_version === 1150 && r.current_version === 1151)
      .map((r) => r.vzp_code)
  );
  for (const code of ["5002618", "5003012", "5011839", "5014034", "5014035"]) {
    assert.ok(codes1150.has(code), `missing 1150->1151 code ${code}`);
  }

  const prevXlsx = path.join(root, ".local/raw/vzp-pzt-prev.xlsx");
  const currXlsx = path.join(root, ".local/raw/vzp-pzt-poukaz.xlsx");
  if (existsSync(prevXlsx) && existsSync(currXlsx)) {
    const [prevRows, currRows] = await Promise.all([
      parseVzpDiabetesXlsx(prevXlsx),
      parseVzpDiabetesXlsx(currXlsx),
    ]);
    // The pair moves with every monthly codebook, so it comes from the downloaded files themselves.
    const { files } = JSON.parse(
      await readFile(path.join(root, ".local/raw/manifest.json"), "utf8")
    ) as { files: Record<string, { finalUrl: string }> };
    const previousVersion = extractVzpVersion(files["vzp-pzt-prev"]?.finalUrl ?? "");
    const currentVersion = extractVzpVersion(files["vzp-pzt-poukaz"]?.finalUrl ?? "");
    assert.ok(previousVersion && currentVersion && previousVersion < currentVersion);
    const fresh = buildVzpChangelogRows(
      diffVzpCatalogues(prevRows, currRows, WATCHED_DIABETES_CATEGORIES),
      { previousVersion, currentVersion }
    );
    const published = ch.rows.filter(
      (r) => r.previous_version === previousVersion && r.current_version === currentVersion
    );
    assert.equal(published.length, fresh.length, "the newest pair must match the live diff");
    assert.deepEqual(
      published.map((r) => `${r.change_type}:${r.vzp_code}:${r.changed_field}`).sort(),
      fresh.map((r) => `${r.change_type}:${r.vzp_code}:${r.changed_field}`).sort()
    );
  }
});
