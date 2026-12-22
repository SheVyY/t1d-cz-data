import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import type { z } from "zod";
import { SourcesCatalogSchema, type RawManifestEntrySchema } from "../../src/contracts.ts";
import { hostnameOf } from "../../src/host-queue.ts";
import {
  clearFetchMarkers,
  FETCH_MARKER_PATHS,
  mergeFetchResults,
  previousEntries,
  writeFetchMarker,
} from "../../src/partial-manifest.ts";
import { pathExists } from "../../src/path-exists.ts";
import {
  isFixedSource,
  parseHosts,
  planReuse,
  planReuseFromDisk,
  readPublishedSources,
  REUSE_PATHS,
  reusableHosts,
} from "../../src/stale-reuse.ts";

type Entry = z.infer<typeof RawManifestEntrySchema>;

const catalog = SourcesCatalogSchema.parse(
  JSON.parse(await readFile(path.join(process.cwd(), "sources.json"), "utf8"))
);
const UZIS = "datanzis.uzis.gov.cz";
const onUzis = catalog.sources.filter((s) => hostnameOf(s.url) === UZIS);
const pinned = onUzis.find((s) => s.sha256);
const unpinned = onUzis.find((s) => !s.sha256);
assert.ok(pinned && unpinned, "the catalogue has pinned and unpinned ÚZIS sources");

const sha = (text: string) => createHash("sha256").update(text).digest("hex");

function entry(id: string, text: string, over: Partial<Entry> = {}): Entry {
  return {
    sourceId: id,
    name: id,
    publisher: "ÚZIS ČR",
    license: "CC BY 4.0",
    filename: `${id}.csv`,
    url: `https://${UZIS}/${id}.csv`,
    finalUrl: `https://${UZIS}/${id}.csv`,
    bytes: Buffer.byteLength(text),
    sha256: sha(text),
    lastModified: "Mon, 01 Dec 2026 00:00:00 GMT",
    etag: null,
    fetchedAt: "2026-12-01T06:00:00.000Z",
    ...over,
  };
}

/** A raw folder holding one file for `id`, its manifest entry and the matching published entry. */
async function fixture(id: string, text = "rok;počet\n2025;10\n") {
  const rawDir = await mkdtemp(path.join(os.tmpdir(), "t1d-stale-"));
  await writeFile(path.join(rawDir, `${id}.csv`), text);
  const e = entry(id, text);
  return { rawDir, e, done: () => rm(rawDir, { recursive: true, force: true }) };
}

test("parseHosts trims, lowercases and drops duplicates and blanks", () => {
  assert.deepEqual(parseHosts(" Datanzis.UZIS.gov.cz, ,data.csu.gov.cz,datanzis.uzis.gov.cz"), [
    "datanzis.uzis.gov.cz",
    "data.csu.gov.cz",
  ]);
  assert.deepEqual(parseHosts(undefined), []);
  assert.deepEqual(parseHosts(""), []);
});

test("reusableHosts keeps hosts with only fixed files and leaves out listing-based ones", () => {
  const hosts = reusableHosts(catalog.sources);
  assert.deepEqual(hosts, ["data.csu.gov.cz", "data.mzcr.cz", UZIS]);
  assert.ok(!hosts.includes("media.vzpstatic.cz"), "VZP finds its newest file through an index");
  assert.ok(!hosts.includes("opendata.sukl.gov.cz"), "SÚKL expands to yearly files");
  assert.ok(onUzis.every(isFixedSource));
});

test("planReuse passes a file that matches main, the cache and the pin", async () => {
  const src = pinned!;
  const text = "pinned\n";
  const f = await fixture(src.id, text);
  try {
    const sources = [{ ...src, sha256: sha(text) }];
    const plan = await planReuse({
      sources,
      downHosts: [UZIS],
      previous: { [src.id]: f.e },
      published: { [src.id]: f.e },
      openPr: { [src.id]: f.e },
      rawDir: f.rawDir,
    });
    assert.deepEqual(plan, { ok: true, entries: { [src.id]: f.e }, failures: [] });
  } finally {
    await f.done();
  }
});

test("planReuse refuses every mismatch with a reason", async () => {
  const src = unpinned!;
  const f = await fixture(src.id);
  const other = entry(src.id, "jiný obsah\n");
  const base = {
    sources: [src],
    downHosts: [UZIS],
    previous: { [src.id]: f.e },
    published: { [src.id]: f.e },
    rawDir: f.rawDir,
  };
  const reason = async (over: Partial<Parameters<typeof planReuse>[0]>) => {
    const plan = await planReuse({ ...base, ...over });
    assert.equal(plan.ok, false);
    assert.deepEqual(plan.entries, {});
    return plan.failures[0]?.reason;
  };
  try {
    assert.equal(await reason({ published: null }), "v provenance.json na main chybí");
    assert.equal(
      await reason({ published: { [src.id]: { ...f.e, sourceId: "jiny" } } }),
      "záznam v provenance patří jinému zdroji"
    );
    assert.equal(
      await reason({ published: { [src.id]: { ...f.e, filename: "../x.csv" } } }),
      "záznam v provenance je neplatný"
    );
    assert.equal(await reason({ previous: undefined }), "v cache chybí záznam");
    assert.equal(await reason({ previous: { [src.id]: other } }), "cache má jiný soubor než main");
    assert.equal(
      await reason({ published: { [src.id]: other }, previous: { [src.id]: other } }),
      "soubor v cache neodpovídá otisku na main"
    );
    assert.equal(
      await reason({ sources: [{ ...src, sha256: other.sha256 }] }),
      "soubor neodpovídá připnutému otisku"
    );
    assert.equal(
      await reason({ openPr: { [src.id]: other } }),
      "otevřený datový PR už má novější soubor"
    );
    await rm(path.join(f.rawDir, f.e.filename));
    assert.equal(await reason({}), "v cache chybí soubor");
  } finally {
    await f.done();
  }
});

test("planReuse refuses a source found through a listing and ignores hosts that answer", async () => {
  const vzp = catalog.sources.find((s) => s.id === "vzp-pzt-poukaz")!;
  const plan = await planReuse({
    sources: [vzp, unpinned!],
    downHosts: [hostnameOf(vzp.url)],
    previous: {},
    published: {},
    rawDir: os.tmpdir(),
  });
  assert.equal(plan.ok, false);
  assert.deepEqual(
    plan.failures.map((f) => f.id),
    ["vzp-pzt-poukaz"],
    "the ÚZIS source answers, so it is not checked"
  );
});

test("planReuseFromDisk reads the cache, main's provenance and the open pull request", async () => {
  const src = unpinned!;
  const text = "rok;počet\n2025;10\n";
  const e = entry(src.id, text);
  const root = await mkdtemp(path.join(os.tmpdir(), "t1d-stale-root-"));
  const at = (p: string) => path.join(root, p);
  const provenance = (sources: Record<string, Entry>) =>
    JSON.stringify({
      generatedAt: "2026-12-01T06:00:00.000Z",
      license: "CC BY 4.0",
      methodology: "test",
      coverage: {},
      sources,
    });
  const run = () => planReuseFromDisk({ root, sources: [src], downHosts: [UZIS] });
  try {
    await mkdir(at(REUSE_PATHS.rawDir), { recursive: true });
    await mkdir(path.dirname(at(REUSE_PATHS.published)), { recursive: true });
    await writeFile(path.join(at(REUSE_PATHS.rawDir), e.filename), text);
    await writeFile(
      at(REUSE_PATHS.manifest),
      JSON.stringify({ updatedAt: e.fetchedAt, files: { [src.id]: e } })
    );
    assert.equal((await run()).failures[0]?.reason, "v provenance.json na main chybí");
    await writeFile(at(REUSE_PATHS.published), provenance({ [src.id]: e }));
    assert.deepEqual(await run(), { ok: true, entries: { [src.id]: e }, failures: [] });
    await writeFile(at(REUSE_PATHS.openPr), provenance({ [src.id]: entry(src.id, "nový\n") }));
    assert.equal((await run()).failures[0]?.reason, "otevřený datový PR už má novější soubor");
    await writeFile(at(REUSE_PATHS.manifest), "{ poškozený");
    assert.equal((await run()).failures[0]?.reason, "v cache chybí záznam");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("readPublishedSources returns null for a missing or invalid provenance file", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "t1d-stale-prov-"));
  try {
    assert.equal(await readPublishedSources(path.join(dir, "chybi.json")), null);
    await writeFile(path.join(dir, "bad.json"), JSON.stringify({ sources: "x" }));
    assert.equal(await readPublishedSources(path.join(dir, "bad.json")), null);
    const real = await readPublishedSources(
      path.join(process.cwd(), "data", "processed", "provenance.json")
    );
    assert.ok(real && real[unpinned!.id], "main's provenance names the ÚZIS sources");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("mergeFetchResults keeps the previous entry of a failed file and adds new downloads", () => {
  const old = entry("a", "stary\n");
  const fresh = entry("b", "novy\n");
  const reused = entry("c", "pouzity\n");
  const files = mergeFetchResults({
    base: { c: reused },
    previous: { a: old, b: entry("b", "predtim\n") },
    done: [{ key: "b", entry: fresh }],
    failed: ["a", "d"],
  });
  assert.deepEqual(files, { c: reused, a: old, b: fresh });
});

test("previousEntries takes the manifest first and main's provenance for a file it never recorded", () => {
  const cached = entry("a", "z cache\n");
  const published = entry("a", "z main\n");
  const archive = entry("b", "archiv\n");
  assert.deepEqual(previousEntries({ a: cached }, { a: published, b: archive }), {
    a: cached,
    b: archive,
  });
  assert.deepEqual(previousEntries(undefined, undefined), {});
});

test("fetch markers strictly separate complete and partial runs and clear cleanly", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "t1d-markers-"));
  const completePath = path.join(root, FETCH_MARKER_PATHS.complete);
  const partialPath = path.join(root, FETCH_MARKER_PATHS.partial);
  try {
    await writeFetchMarker(root, false, "2026-12-14T06:00:00.000Z");
    assert.equal(await pathExists(completePath), false);
    assert.equal(await pathExists(partialPath), true);

    await writeFetchMarker(root, true, "2026-12-14T07:00:00.000Z");
    assert.equal(await pathExists(completePath), true);
    assert.equal(await pathExists(partialPath), false);
    assert.equal((await readFile(completePath, "utf8")).trim(), "2026-12-14T07:00:00.000Z");

    await clearFetchMarkers(root);
    assert.equal(await pathExists(completePath), false);
    assert.equal(await pathExists(partialPath), false);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
