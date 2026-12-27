// Verification suite for Issue #102 standards pillars:
// 1. EU HealthDCAT-AP (EHDS) enrichment in data/catalog.healthdcat-ap.jsonld
// 2. Frictionless v2 top-level sources + Parquet/JSON distributions in data/datapackage.json
// 3. FAIR Signposting <link> headers & Schema.org DataCatalog JSON-LD on web pages
// 4. Extended docs/llms.txt (per-table CSV/Parquet/JSON, Citation + BibTeX, DuckDB/MCP Quickstart)
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { parseChecksums } from "../../src/checksums.ts";
import { buildDataCatalogJsonLd, syncDataCatalogJsonLd } from "../../src/datacatalog-ld.ts";
import {
  buildFrictionlessPackage,
  buildHealthDcatApCatalog,
  DATASET_SCHEMAS,
  mapCatalogSources,
  resolveProvenanceSources,
} from "../../src/standards.ts";
import {
  codingStandardsForDataset,
  healthCategoriesForDataset,
  healthThemeForDataset,
  personalDataDeclarationForDataset,
  populationCoverageForDataset,
  typicalAgeBoundsForDataset,
} from "../../src/standards-healthdcat.ts";

const ROOT = process.cwd();
const DATA_DIR = path.join(ROOT, "data");

test("HealthDCAT-AP helpers classify EHDS categories, age bounds, coding standards, and DPV terms accurately", () => {
  const byName = new Map(DATASET_SCHEMAS.map((s) => [s.name, s]));

  assert.deepEqual(healthCategoriesForDataset(byName.get("vzp-diabetes-devices")!), [
    "https://hdeu-dcat.data.health.europa.eu/resource/authority/healthcategories/RMMD",
  ]);
  assert.deepEqual(healthCategoriesForDataset(byName.get("t1d-clinics-sites")!), [
    "https://hdeu-dcat.data.health.europa.eu/resource/authority/healthcategories/NRPE",
  ]);
  assert.deepEqual(healthCategoriesForDataset(byName.get("t1d-devices-by-insurer")!), [
    "https://hdeu-dcat.data.health.europa.eu/resource/authority/healthcategories/HRAD",
    "https://hdeu-dcat.data.health.europa.eu/resource/authority/healthcategories/NRPE",
  ]);
  assert.deepEqual(healthCategoriesForDataset(byName.get("sukl-insulin-dispensing-by-region")!), [
    "https://hdeu-dcat.data.health.europa.eu/resource/authority/healthcategories/HRAD",
    "https://hdeu-dcat.data.health.europa.eu/resource/authority/healthcategories/RMMD",
  ]);
  assert.deepEqual(healthCategoriesForDataset(byName.get("t1d-ndr-mortality-smr")!), [
    "https://hdeu-dcat.data.health.europa.eu/resource/authority/healthcategories/PHDR",
    "https://hdeu-dcat.data.health.europa.eu/resource/authority/healthcategories/MRMR",
  ]);
  assert.deepEqual(healthCategoriesForDataset(byName.get("t1d-diabetes-types-overview")!), [
    "https://hdeu-dcat.data.health.europa.eu/resource/authority/healthcategories/PHDR",
    "https://hdeu-dcat.data.health.europa.eu/resource/authority/healthcategories/HRAD",
  ]);
  assert.deepEqual(healthCategoriesForDataset(byName.get("t1d-regional-rates-esp2013")!), [
    "https://hdeu-dcat.data.health.europa.eu/resource/authority/healthcategories/PHDR",
    "https://hdeu-dcat.data.health.europa.eu/resource/authority/healthcategories/NRPE",
  ]);
  assert.deepEqual(healthCategoriesForDataset(byName.get("t1d-devices-e10")!), [
    "https://hdeu-dcat.data.health.europa.eu/resource/authority/healthcategories/HRAD",
  ]);
  assert.deepEqual(healthCategoriesForDataset(byName.get("t1d-ndr-trends")!), [
    "https://hdeu-dcat.data.health.europa.eu/resource/authority/healthcategories/PHDR",
  ]);

  assert.equal(
    healthThemeForDataset("t1d-pregnancy-hospitalizations-o24"),
    "Diabetes Mellitus in Pregnancy (ICD-10 O24)"
  );
  assert.equal(
    healthThemeForDataset("t1d-diabetes-types-overview"),
    "Diabetes Mellitus (ICD-10 E10-E14, O24, P70)"
  );
  for (const name of ["t1d-insulins-by-insurer", "t1d-devices-by-insurer", "t1d-insulins-by-age"]) {
    assert.equal(healthThemeForDataset(name), "Diabetes Mellitus (all types)");
  }
  assert.equal(healthThemeForDataset("t1d-insulins-e10"), "Type 1 Diabetes Mellitus (ICD-10 E10)");
  assert.equal(healthThemeForDataset("t1d-ndr-trends"), "Type 1 Diabetes Mellitus (ICD-10 E10)");

  assert.deepEqual(typicalAgeBoundsForDataset("t1d-ndr-pediatric-age-bands"), { min: 0, max: 19 });
  assert.deepEqual(typicalAgeBoundsForDataset("t1d-ndr-transition"), { min: 14, max: 25 });
  assert.deepEqual(typicalAgeBoundsForDataset("t1d-ndr-transition-cohort"), { min: 14, max: 23 });
  assert.deepEqual(
    typicalAgeBoundsForDataset("t1d-ndr-transition-cohort", { minAge: 14, maxAge: 24 }),
    { min: 14, max: 24 }
  );
  assert.deepEqual(typicalAgeBoundsForDataset("t1d-ndr-onset-by-age"), { min: 0, max: 59 });
  assert.deepEqual(typicalAgeBoundsForDataset("t1d-ndr-trends"), { min: 0 });
  assert.equal(typicalAgeBoundsForDataset("vzp-diabetes-devices"), null);
  assert.equal(typicalAgeBoundsForDataset("t1d-clinics-sites"), null);
  assert.equal(typicalAgeBoundsForDataset("t1d-pregnancy-hospitalizations-o24"), null);

  assert.equal(personalDataDeclarationForDataset("t1d-clinics-sites")["@id"], "dpv:PersonalData");
  assert.equal(personalDataDeclarationForDataset("t1d-devices-e10")["@id"], "dpv:NonPersonalData");
  assert.doesNotMatch(
    personalDataDeclarationForDataset("t1d-devices-e10")["dct:description"],
    /< 5/
  );
  assert.match(
    personalDataDeclarationForDataset("t1d-ndr-trends")["dct:description"],
    /< 5.*statistical disclosure control/
  );
  assert.equal(
    personalDataDeclarationForDataset("vzp-diabetes-devices")["@id"],
    "dpv:NonPersonalData"
  );

  // Coding standards stay truthful per domain (no false ICD-10/NUTS on pure VZP catalog).
  const vzpCoding = codingStandardsForDataset(byName.get("vzp-diabetes-devices")!);
  assert.deepEqual(vzpCoding.codingSystem, ["Czech VZP PZT Group 05"]);
  assert.deepEqual(vzpCoding.hasCodingSystem, []);

  const procCoding = codingStandardsForDataset(byName.get("t1d-procedures-e10")!);
  assert.ok(procCoding.codingSystem.includes("ICD-10"));
  assert.ok(procCoding.codingSystem.includes("Czech SZV Procedure Codes"));
  assert.ok(procCoding.hasCodingSystem.some((c) => c["@id"].endsWith("/PROC-CODES-NAT")));

  const distCoding = codingStandardsForDataset(byName.get("t1d-ndr-by-district")!);
  assert.ok(distCoding.codingSystem.includes("WHO ATC"));
  assert.ok(distCoding.codingSystem.includes("Eurostat NUTS 2021 (NUTS-3)"));
  assert.ok(distCoding.codingSystem.includes("Eurostat LAU-1"));
  assert.ok(distCoding.codingSystem.includes("Czech VZP PZT Group 05"));

  // Population coverage is always bilingual EN + CS.
  for (const spec of DATASET_SCHEMAS) {
    const cov = populationCoverageForDataset(spec);
    assert.equal(cov.length, 2, `${spec.name}: expected bilingual populationCoverage`);
    assert.deepEqual(
      cov.map((c) => c["@language"]),
      ["en", "cs"]
    );
  }

  // Minimal unit call without optional parquetSha256/jsonBytes/rowCount stays valid.
  const minimalCatalog = buildHealthDcatApCatalog(
    [
      {
        spec: byName.get("t1d-ndr-pediatric-age-bands")!,
        csvBytes: 100,
        csvSha256: "a".repeat(64),
        parquetBytes: 50,
        sourceUrls: ["https://datanzis.uzis.gov.cz/"],
      },
    ],
    "2026-12-01T00:00:00Z"
  );
  const minimalDs = (minimalCatalog["dcat:dataset"] as Array<Record<string, unknown>>)[0]!;
  assert.equal(minimalDs["healthdcatap:numberOfRecords"], undefined);
  assert.equal(minimalDs["healthdcatap:minTypicalAge"], 0);
  assert.equal(minimalDs["healthdcatap:maxTypicalAge"], 19);
});

test("published data/catalog.healthdcat-ap.jsonld satisfies EHDS HealthDCAT-AP parity across all 48 datasets", async () => {
  const [rawCatalog, sumsRaw] = await Promise.all([
    readFile(path.join(DATA_DIR, "catalog.healthdcat-ap.jsonld"), "utf8"),
    readFile(path.join(DATA_DIR, "SHA256SUMS"), "utf8"),
  ]);
  const sums = parseChecksums(sumsRaw);
  const catalog = JSON.parse(rawCatalog) as {
    "@context": Record<string, string>;
    "dcat:contactPoint": {
      "@type": string;
      "vcard:fn": string;
      "vcard:hasEmail": { "@id": string };
    };
    "dcat:dataset": Array<{
      "dct:identifier": string;
      "dct:description": Array<{ "@language": string; "@value": string }>;
      "dcat:contactPoint": {
        "@type": string;
        "vcard:fn": string;
        "vcard:hasEmail": { "@id": string };
      };
      "dct:conformsTo": Array<{ "@id": string; "dct:title": string }>;
      "healthdcatap:healthCategory": Array<{ "@id": string }>;
      "healthdcatap:populationCoverage": Array<{ "@language": string; "@value": string }>;
      "healthdcatap:numberOfRecords": number;
      "healthdcatap:minTypicalAge"?: number;
      "healthdcatap:maxTypicalAge"?: number;
      "dpv:hasPersonalData": { "@id": string; "dct:description": string };
      "dcat:distribution": Array<{
        "dcat:mediaType": string;
        "dcat:downloadURL": { "@id": string };
        "dcat:byteSize": number;
        "spdx:checksum": { "spdx:checksumValue": string };
      }>;
    }>;
  };

  assert.equal(catalog["@context"].vcard, "http://www.w3.org/2006/vcard/ns#");
  assert.equal(catalog["dcat:contactPoint"]["vcard:hasEmail"]["@id"], "mailto:data@sjednickou.cz");
  assert.equal(catalog["dcat:dataset"].length, DATASET_SCHEMAS.length);
  for (const ds of catalog["dcat:dataset"]) {
    const id = ds["dct:identifier"];
    assert.equal(
      ds["dcat:contactPoint"]["vcard:hasEmail"]["@id"],
      "mailto:data@sjednickou.cz",
      `${id}: missing HealthDCAT-AP dcat:contactPoint`
    );
    assert.ok(ds["dct:description"].length === 2, `${id}: missing bilingual dct:description`);
    assert.ok(
      ds["healthdcatap:healthCategory"].length >= 1,
      `${id}: missing healthdcatap:healthCategory`
    );
    for (const cat of ds["healthdcatap:healthCategory"]) {
      assert.match(
        cat["@id"],
        /^https:\/\/hdeu-dcat\.data\.health\.europa\.eu\/resource\/authority\/healthcategories\/[A-Z]{4}$/
      );
    }
    assert.ok(ds["dct:conformsTo"].length >= 1, `${id}: missing dct:conformsTo`);
    assert.equal(ds["healthdcatap:populationCoverage"].length, 2, `${id}: bilingual coverage`);
    assert.equal(
      ds["dpv:hasPersonalData"]["@id"],
      id === "t1d-clinics-sites" ? "dpv:PersonalData" : "dpv:NonPersonalData"
    );

    const parsed = JSON.parse(
      await readFile(path.join(DATA_DIR, "processed", `${id}.json`), "utf8")
    ) as { rows: unknown[] };
    assert.equal(
      ds["healthdcatap:numberOfRecords"],
      parsed.rows.length,
      `${id}: healthdcatap:numberOfRecords mismatch`
    );

    assert.equal(ds["dcat:distribution"].length, 3, `${id}: expected CSV, Parquet, JSON`);
    for (const dist of ds["dcat:distribution"]) {
      const rel = dist["dcat:downloadURL"]["@id"].replace("https://data.sjednickou.cz/data/", "");
      assert.equal(
        dist["spdx:checksum"]["spdx:checksumValue"],
        sums.get(rel),
        `${id}: HealthDCAT-AP SHA-256 mismatch for ${rel}`
      );
      assert.ok(dist["dcat:byteSize"] > 0, `${id}: byteSize missing for ${rel}`);
    }
  }
});

test("data/datapackage.json populates top-level sources from sources.json and exposes Parquet/JSON distributions", async () => {
  const [pkgRaw, sourcesRaw, sumsRaw] = await Promise.all([
    readFile(path.join(DATA_DIR, "datapackage.json"), "utf8"),
    readFile(path.join(ROOT, "sources.json"), "utf8"),
    readFile(path.join(DATA_DIR, "SHA256SUMS"), "utf8"),
  ]);
  const sums = parseChecksums(sumsRaw);
  const sourcesCatalog = JSON.parse(sourcesRaw) as {
    sources: Array<{
      name: string;
      publisher: string;
      license: string;
      url: string;
      landingPageUrl?: string;
    }>;
  };
  const pkg = JSON.parse(pkgRaw) as {
    sources: Array<{ title: string; path: string }>;
    resources: Array<{
      name: string;
      path: string;
      format: string;
      distributions: Array<{
        format: string;
        mediatype: string;
        path: string;
        url: string;
        bytes: number;
        hash: string;
      }>;
    }>;
  };

  assert.equal(pkg.resources.length, DATASET_SCHEMAS.length);
  assert.ok(
    pkg.sources.length >= 25,
    `expected >= 25 top-level sources, got ${pkg.sources.length}`
  );
  const expectedSources = mapCatalogSources(sourcesCatalog.sources);
  assert.equal(pkg.sources.length, new Set(expectedSources.map((s) => s.path)).size);
  for (const s of pkg.sources) {
    assert.ok(s.title.length > 0);
    assert.match(s.path, /^https:\/\//);
    assert.ok(
      !s.path.includes("{"),
      `template placeholder leaked into datapackage.json: ${s.path}`
    );
  }

  for (const res of pkg.resources) {
    assert.equal(res.format, "csv");
    assert.equal(res.distributions.length, 2, `${res.name}: expected Parquet and JSON`);
    const pq = res.distributions.find((d) => d.format === "parquet");
    const js = res.distributions.find((d) => d.format === "json");
    assert.ok(pq && js, `${res.name}: missing parquet or json distribution`);
    assert.equal(pq.mediatype, "application/vnd.apache.parquet");
    assert.equal(pq.url, `https://data.sjednickou.cz/data/parquet/${res.name}.parquet`);
    assert.equal(pq.hash, `sha256:${sums.get(`parquet/${res.name}.parquet`)}`);
    assert.equal(pq.bytes, (await stat(path.join(DATA_DIR, pq.path))).size);
    assert.equal(js.mediatype, "application/json");
    assert.equal(js.url, `https://data.sjednickou.cz/data/processed/${res.name}.json`);
    assert.equal(js.hash, `sha256:${sums.get(`processed/${res.name}.json`)}`);
    assert.equal(js.bytes, (await stat(path.join(DATA_DIR, js.path))).size);
  }

  // Unit coverage for resolveProvenanceSources (direct + yearly expansion) & fallback sources dedup.
  const resolved = resolveProvenanceSources(["direct-id", "yearly-id"], {
    "direct-id": {
      name: "Direct",
      publisher: "UZIS",
      license: "Volný přístup",
      finalUrl: "https://example.org/direct.csv",
    },
    "yearly-id-2025": {
      name: "Yearly 2025",
      publisher: "SUKL",
      license: "SUKL",
      finalUrl: "https://example.org/2025.zip",
    },
    "yearly-id-2024": {
      name: "Yearly 2024",
      publisher: "SUKL",
      license: "SUKL",
      finalUrl: "https://example.org/2024.zip",
    },
  });
  assert.deepEqual(
    resolved.map((r) => r.id),
    ["direct-id", "yearly-id-2024", "yearly-id-2025"]
  );

  const fallbackPkg = buildFrictionlessPackage(
    [
      {
        spec: DATASET_SCHEMAS[0]!,
        csvBytes: 100,
        csvSha256: "a".repeat(64),
        rowCount: 1,
        sourceUrls: ["https://example.org/a.xlsx", "https://example.org/a.xlsx"],
      },
    ],
    "2026-12-01T00:00:00Z"
  );
  assert.equal((fallbackPkg.sources as unknown[]).length, 1);
  assert.deepEqual(
    mapCatalogSources([
      {
        name: "Template",
        publisher: "SUKL",
        license: "Open",
        url: "https://example.org/file_{YYYY}.zip",
      },
    ])[0]!.path,
    "https://example.org/file_{YYYY}.zip"
  );
});

test("FAIR Signposting links and Schema.org DataCatalog JSON-LD stay valid and synchronized", async () => {
  const prov = JSON.parse(
    await readFile(path.join(DATA_DIR, "processed", "provenance.json"), "utf8")
  ) as { generatedAt: string };

  const signpostingLinks = [
    'rel="describedby"',
    'href="https://data.sjednickou.cz/data/catalog.dcat.jsonld"',
    'href="https://data.sjednickou.cz/data/catalog.healthdcat-ap.jsonld"',
    'href="https://data.sjednickou.cz/data/datapackage.json"',
    '<link rel="cite-as" href="https://data.sjednickou.cz/" />',
    '<link rel="license" href="https://creativecommons.org/licenses/by/4.0/" />',
  ];

  for (const rel of [
    "docs/index.html",
    "docs/en/index.html",
    "docs/metodika.html",
    "docs/en/methodology.html",
  ]) {
    const html = await readFile(path.join(ROOT, rel), "utf8");
    const head = html.slice(0, html.indexOf("</head>"));
    for (const token of signpostingLinks) {
      assert.ok(head.includes(token), `${rel}: <head> missing FAIR Signposting token ${token}`);
    }
  }

  for (const [rel, lang] of [
    ["docs/metodika.html", "cs"],
    ["docs/en/methodology.html", "en"],
  ] as const) {
    const html = await readFile(path.join(ROOT, rel), "utf8");
    const m = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    assert.ok(m, `${rel}: missing Schema.org DataCatalog JSON-LD`);
    const actual = JSON.parse(m[1]!) as Record<string, unknown>;
    const expected = buildDataCatalogJsonLd(lang, prov.generatedAt);
    assert.deepEqual(
      actual,
      expected,
      `${rel}: DataCatalog JSON-LD out of sync; run pnpm sync:docs`
    );
    assert.equal(actual["@type"], "DataCatalog");
    assert.equal(actual.license, "https://creativecommons.org/licenses/by/4.0/");
    assert.equal((actual.dataset as unknown[]).length, DATASET_SCHEMAS.length);
  }

  // Unit coverage for syncDataCatalogJsonLd insertion/replacement fallback branches.
  const replaced = syncDataCatalogJsonLd(
    '<html><head><script type="application/ld+json">{"old":true}</script></head></html>',
    "cs",
    "2026-12-01T00:00:00Z"
  );
  assert.ok(replaced.includes('"@type": "DataCatalog"'));
  assert.ok(!replaced.includes('"old":true'));

  const beforeStylesheet = syncDataCatalogJsonLd(
    '<html><head><link rel="stylesheet" href="./styles.css" /></head></html>',
    "en",
    "2026-12-01T00:00:00Z"
  );
  assert.ok(
    beforeStylesheet.indexOf('"@type": "DataCatalog"') < beforeStylesheet.indexOf("styles.css")
  );

  const beforeHeadClose = syncDataCatalogJsonLd(
    "<html><head><title>X</title></head></html>",
    "en",
    "2026-12-01T00:00:00Z"
  );
  assert.ok(beforeHeadClose.includes('"@type": "DataCatalog"'));

  const noHead = syncDataCatalogJsonLd("<html><body>X</body></html>", "en", "2026-12-01T00:00:00Z");
  assert.equal(noHead, "<html><body>X</body></html>");
});

test("docs/llms.txt exposes HealthDCAT-AP, per-table CSV/Parquet/JSON URLs, Citation, and Quickstart", async () => {
  const llms = await readFile(path.join(ROOT, "docs", "llms.txt"), "utf8");
  assert.ok(llms.includes("https://data.sjednickou.cz/data/catalog.healthdcat-ap.jsonld"));
  assert.ok(llms.includes("## Quickstart"));
  assert.ok(
    llms.includes("read_parquet('https://data.sjednickou.cz/data/parquet/t1d-ndr-trends.parquet')")
  );
  assert.ok(llms.includes("pnpm mcp:stdio"));
  const parsedUrls = (llms.match(/https:\/\/[^\s)`"'>]+/g) ?? []).map(
    (u) => new URL(u.replace(/[.,;:]+$/, ""))
  );
  const hrefs = new Set(parsedUrls.map((u) => u.href));
  const hosts = new Set(parsedUrls.map((u) => u.host));
  assert.ok(hrefs.has("https://sjednickou.cz/"));
  assert.deepEqual([...hosts].sort(), [
    "data.sjednickou.cz",
    "github.com",
    "mcp.data.sjednickou.cz",
    "sjednickou.cz",
  ]);
  assert.ok(llms.includes("## Citation"));
  assert.ok(llms.includes("https://data.sjednickou.cz/CITATION.cff"));
  assert.ok(llms.includes("@dataset{hozak_t1d_cz_data_"));

  for (const spec of DATASET_SCHEMAS) {
    assert.ok(
      llms.includes(`CSV: https://data.sjednickou.cz/data/processed/${spec.name}.csv`),
      `docs/llms.txt missing CSV URL for ${spec.name}`
    );
    assert.ok(
      llms.includes(`Parquet: https://data.sjednickou.cz/data/parquet/${spec.name}.parquet`),
      `docs/llms.txt missing Parquet URL for ${spec.name}`
    );
    assert.ok(
      llms.includes(`JSON: https://data.sjednickou.cz/data/processed/${spec.name}.json`),
      `docs/llms.txt missing JSON URL for ${spec.name}`
    );
  }
});
