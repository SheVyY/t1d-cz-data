// Yearly archives must be found by name for any future year, so these tests use years the
// catalogue does not have yet (2026, 2031) next to today's ones.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { DATASET_SCHEMAS } from "../../src/schemas.ts";
import { archiveFiles, archiveIds, familyUrls, rawFileSpec } from "../../src/source-family.ts";

test("archiveIds finds single-year and range archives of one register, oldest first", () => {
  const ids = [
    "uzis-nr-04-79",
    "uzis-nr-04-79-2020",
    "uzis-nr-04-79-2031",
    "uzis-nr-04-79-2010-2019",
    "uzis-nr-04-79-2026",
    "uzis-nr-04-82-2024",
  ];
  assert.deepEqual(archiveIds(ids, "uzis-nr-04-79"), [
    "uzis-nr-04-79-2010-2019",
    "uzis-nr-04-79-2020",
    "uzis-nr-04-79-2026",
    "uzis-nr-04-79-2031",
  ]);
});

test("archiveIds ignores the live file, named siblings, other registers and reversed ranges", () => {
  const ids = [
    "vzp-pzt-poukaz",
    "vzp-pzt-prev",
    "vzp-pzt-2025",
    "vzp-pzt-2021",
    "vzp-pzt-2025-01",
    "vzp-pzt-2020-2010",
    "uzis-nr-04-8",
    "uzis-nr-04-80-2024",
  ];
  assert.deepEqual(archiveIds(ids, "vzp-pzt"), ["vzp-pzt-2021", "vzp-pzt-2025"]);
  assert.deepEqual(archiveIds(ids, "uzis-nr-04-8"), []);
});

test("archiveFiles maps raw file names to archive paths, oldest first", async () => {
  const names = [
    "manifest.json",
    "uzis-nr-04-82.csv.gz",
    "uzis-nr-04-82-2026.csv.gz",
    "uzis-nr-04-82-2024.csv.gz",
    "uzis-nr-04-82-2025.csv",
    "uzis-nr-04-82-2027.txt",
    "uzis-nr-04-80-2024.csv.gz",
  ];
  const files = await archiveFiles("/raw", "uzis-nr-04-82", async () => names);
  assert.deepEqual(files, [
    path.join("/raw", "uzis-nr-04-82-2024.csv.gz"),
    path.join("/raw", "uzis-nr-04-82-2025.csv"),
    path.join("/raw", "uzis-nr-04-82-2026.csv.gz"),
  ]);
});

test("archiveFiles treats a missing folder as no archives and rethrows other errors", async () => {
  const fail = (code: string) => async () => {
    throw Object.assign(new Error(code), { code });
  };
  assert.deepEqual(await archiveFiles("/none", "uzis-nr-04-82", fail("ENOENT")), []);
  await assert.rejects(archiveFiles("/locked", "uzis-nr-04-82", fail("EACCES")), /EACCES/);
});

test("familyUrls lists archives and the live file in reading order, without missing addresses", () => {
  const urls: Record<string, string> = {
    "uzis-nr-04-79": "live",
    "uzis-nr-04-79-2010-2019": "a2019",
    "uzis-nr-04-79-2020": "",
  };
  const ids = [...Object.keys(urls), "uzis-nr-04-79-2026"];
  const urlOf = (id: string) => urls[id] ?? "";
  assert.deepEqual(familyUrls(ids, "uzis-nr-04-79", urlOf), ["a2019", "live"]);
  assert.deepEqual(familyUrls(ids, "uzis-nr-04-79", urlOf, true), ["live", "a2019"]);
  assert.deepEqual(
    familyUrls([], "uzis-nr-04-68", () => "live68"),
    ["live68"]
  );
});

test("rawFileSpec derives the file name and magic-byte check from the catalogue format", () => {
  assert.deepEqual(rawFileSpec("uzis-nr-04-82-2026", "csv.gz"), {
    filename: "uzis-nr-04-82-2026.csv.gz",
    format: "gzip",
  });
  assert.deepEqual(rawFileSpec("uzis-nr-04-79", "csv"), {
    filename: "uzis-nr-04-79.csv",
    format: "csv",
  });
  assert.deepEqual(rawFileSpec("vzp-pzt-2026", "xlsx"), {
    filename: "vzp-pzt-2026.xlsx",
    format: "xlsx",
  });
  assert.deepEqual(rawFileSpec("sukl-dlp", "zip (CSV)"), { filename: "", format: "zip" });
  assert.throws(() => rawFileSpec("new-source", "json"), /new-source.*json/);
});

/**
 * Catalogue archives a table's `sourceIds` leave out. A table that names an archive must name every
 * newer one; a table that names only the live file must name all of them.
 */
function missingArchives(tableIds: readonly string[], catalogueIds: readonly string[]): string[] {
  const bases = new Set(catalogueIds.map((id) => id.replace(/-\d{4}(?:-\d{4})?$/, "")));
  const missing: string[] = [];
  for (const base of bases) {
    const all = archiveIds(catalogueIds, base);
    const listed = archiveIds(tableIds, base);
    const needed =
      listed.length > 0 ? all.slice(all.indexOf(listed[0]!)) : tableIds.includes(base) ? all : [];
    missing.push(...needed.filter((id) => !tableIds.includes(id)));
  }
  return missing;
}

test("every table names each catalogue archive its register family needs", () => {
  const catalogue = JSON.parse(readFileSync(path.join(process.cwd(), "sources.json"), "utf8")) as {
    sources: Array<{ id: string }>;
  };
  const ids = catalogue.sources.map((s) => s.id);
  // Older provider registers only place prescribers that have left, so clinic tables do not use them.
  const register = "uzis-nr-01-06";
  const withoutOldRegisters = ids.filter((id) => !archiveIds(ids, register).includes(id));
  for (const spec of DATASET_SCHEMAS) {
    const usesOld = spec.name === "t1d-device-prescribing-by-region";
    const needed = usesOld ? ids : withoutOldRegisters;
    assert.deepEqual(missingArchives(spec.sourceIds, needed), [], `${spec.name}: sourceIds`);
    assert.equal(archiveIds(spec.sourceIds, register).length > 0, usesOld, spec.name);
  }
  // A new January archive must make today's lists fail until they name it. The year is far ahead,
  // so the real catalogue does not reach it.
  const future = [...ids, "uzis-nr-04-82-2031", "vzp-pzt-2031"];
  const nr82 = [
    "uzis-nr-04-82",
    "uzis-nr-04-82-2024",
    "vzp-pzt-poukaz",
    "vzp-pzt-2024",
    "vzp-pzt-2025",
    "vzp-pzt-2026",
  ];
  assert.deepEqual(missingArchives(nr82, future), ["uzis-nr-04-82-2031", "vzp-pzt-2031"]);
  assert.deepEqual(missingArchives(["uzis-nr-04-68"], [...ids, "uzis-nr-04-68-2024"]), [
    "uzis-nr-04-68-2024",
  ]);
  assert.deepEqual(missingArchives(["vzp-pzt-prev", "vzp-pzt-poukaz"], future), []);
});
