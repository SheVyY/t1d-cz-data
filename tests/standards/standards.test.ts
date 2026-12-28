import assert from "node:assert/strict";
import { access, readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { parquetMetadata, parquetReadObjects } from "hyparquet";
import { splitCsvLine } from "../../src/csv.ts";
import { sha256File } from "../../src/safe-fetch.ts";
import {
  buildCsvwMetadata,
  buildDcatApCzCatalog,
  buildDcatApCzDataset,
  buildFrictionlessPackage,
  buildHealthDcatApCatalog,
  buildPublisherAgent,
  DATA_LICENSE_SCOPE_URL,
  DATASET_SCHEMAS,
  datasetLicenseUri,
  DCAT_CATALOG_CONTEXT,
  DCAT_DATASET_CONTEXT,
  OPEN_DATA_LEGISLATION_ELI,
  publisherSummary,
} from "../../src/standards.ts";
import { SUKL_TERMS_URL } from "../../src/standards-dcat-parts.ts";

async function exists(p: string): Promise<boolean> {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}

test("DATASET_SCHEMAS has unique names, valid Excel sheet names (<=31 chars), and non-empty fields", () => {
  const names = new Set<string>();
  const sheets = new Set<string>();
  for (const spec of DATASET_SCHEMAS) {
    assert.ok(!names.has(spec.name), `duplicate dataset name: ${spec.name}`);
    names.add(spec.name);
    assert.ok(
      spec.excelSheetName.length <= 31,
      `Excel sheet name too long: ${spec.excelSheetName}`
    );
    assert.equal(/[:\\/?*[\]]/.test(spec.excelSheetName), false);
    assert.ok(!sheets.has(spec.excelSheetName), `duplicate Excel sheet: ${spec.excelSheetName}`);
    sheets.add(spec.excelSheetName);
    assert.ok(spec.fields.length >= 3);
    assert.ok(spec.primaryKey.length >= 1);
    const fieldNames = new Set(spec.fields.map((f) => f.name));
    for (const pk of spec.primaryKey) {
      assert.ok(fieldNames.has(pk), `primaryKey '${pk}' missing in ${spec.name}`);
    }
    for (const fk of spec.foreignKeys ?? []) {
      const targetSpec = DATASET_SCHEMAS.find((s) => s.name === fk.reference.resource);
      assert.ok(
        targetSpec,
        `foreignKey target '${fk.reference.resource}' missing in DATASET_SCHEMAS`
      );
      for (const f of fk.fields) {
        assert.ok(fieldNames.has(f), `foreignKey field '${f}' missing in ${spec.name}`);
      }
      const targetFields = new Set(targetSpec.fields.map((f) => f.name));
      for (const rf of fk.reference.fields) {
        assert.ok(
          targetFields.has(rf),
          `foreignKey target field '${rf}' missing in ${targetSpec.name}`
        );
      }
    }
  }
});

test("CSVW, Frictionless datapackage, and DCAT-AP-CZ builders produce valid structured metadata", () => {
  const spec = DATASET_SCHEMAS[0]!;
  const csvw = buildCsvwMetadata(spec, {
    generatedAt: "2026-11-25T12:00:00Z",
    sourceUrls: ["https://media.vzpstatic.cz/pzt1151p.xlsx"],
  });
  assert.equal(csvw.url, `${spec.name}.csv`);
  assert.ok(Array.isArray(csvw["@context"]));

  const pkg = buildFrictionlessPackage(
    [
      {
        spec,
        csvBytes: 1234,
        csvSha256: "a".repeat(64),
        rowCount: 10,
        sourceUrls: ["https://media.vzpstatic.cz/pzt1151p.xlsx"],
      },
    ],
    "2026-11-25T12:00:00Z"
  );
  assert.equal(pkg.name, "t1d-cz-data");
  assert.equal(pkg.homepage, "https://data.sjednickou.cz");
  assert.equal((pkg.resources as unknown[]).length, 1);

  const dcat = buildDcatApCzCatalog(
    [
      {
        spec,
        csvBytes: 1234,
        csvSha256: "a".repeat(64),
        parquetBytes: 456,
        sourceUrls: ["https://media.vzpstatic.cz/pzt1151p.xlsx"],
      },
    ],
    "2026-11-25T12:00:00Z"
  );
  assert.equal(dcat["@context"], DCAT_CATALOG_CONTEXT);
  assert.equal(dcat.typ, "Katalog");
  assert.equal(dcat["přístupový_bod"], "https://data.sjednickou.cz/data/catalog.dcat.jsonld");
  assert.equal(dcat["přístupový_bod"], dcat.iri);
  assert.equal(dcat["domovská_stránka"], "https://data.sjednickou.cz");
  assert.equal(
    (dcat["kontaktní_bod"] as Record<string, unknown>)["e-mail"],
    "mailto:data@sjednickou.cz"
  );
  const dsIris = dcat["datová_sada"] as string[];
  assert.equal(dsIris.length, 1);
  assert.match(dsIris[0]!, /^https:\/\/data\.sjednickou\.cz\/data\/dcat\/.+\.jsonld$/);
  assert.equal(dcat["poskytovatel"], "https://data.sjednickou.cz/data/publisher.jsonld#agent");

  const pubAgent = buildPublisherAgent();
  assert.equal(pubAgent["@id"], "https://data.sjednickou.cz/data/publisher.jsonld#agent");

  const healthCatalog = buildHealthDcatApCatalog(
    [
      {
        spec,
        csvBytes: 1234,
        csvSha256: "a".repeat(64),
        parquetBytes: 456,
        rowCount: 10,
        sourceUrls: ["https://media.vzpstatic.cz/pzt1151p.xlsx"],
      },
    ],
    "2026-11-25T12:00:00Z"
  );
  assert.equal(healthCatalog["@type"], "dcat:Catalog");
  assert.equal((healthCatalog["dcat:dataset"] as unknown[]).length, 1);

  // Publisher attribution handles SUKL and CZSO explicitly and joins 3+ institutions cleanly.
  assert.deepEqual(publisherSummary(["sukl-erecept-vydej", "sukl-dlp"]), {
    cs: "SÚKL",
    en: "SUKL",
  });
  assert.deepEqual(publisherSummary(["uzis-nr-18-01", "csu-oby02d", "vzp-pzt-poukaz"]), {
    cs: "ÚZIS ČR, ČSÚ a VZP ČR",
    en: "UZIS CR, CZSO and VZP CR",
  });

  // Multi-source CC BY dataset (t1d-regional-rates-esp2013) credits BOTH NR-18-01 and NR-05-01.
  const espSpec = DATASET_SCHEMAS.find((s) => s.name === "t1d-regional-rates-esp2013")!;
  const espCsvw = buildCsvwMetadata(espSpec, {
    generatedAt: "2026-12-01T00:00:00Z",
    sourceUrls: ["https://datanzis.uzis.gov.cz/"],
  });
  assert.match(String(espCsvw["dc:rights"]), /Benešová K\. a kol\./);
  assert.match(String(espCsvw["dc:rights"]), /Davidová H\. a kol\./);
  const espDcat = buildDcatApCzDataset(
    {
      spec: espSpec,
      csvBytes: 100,
      csvSha256: "b".repeat(64),
      parquetBytes: 100,
      sourceUrls: ["https://datanzis.uzis.gov.cz/"],
    },
    "2026-12-01T00:00:00Z"
  );
  assert.equal(espDcat["@context"], DCAT_DATASET_CONTEXT);
  assert.deepEqual(espDcat["právní_předpis"], [OPEN_DATA_LEGISLATION_ELI]);
  assert.equal(
    espDcat["vstupní_stránka"],
    "https://data.sjednickou.cz/docs/metodika.html?tabulka=t1d-regional-rates-esp2013"
  );
  const espDists = espDcat["distribuce"] as Array<{
    právní_předpis: string[];
    podmínky_užití: { autor_databáze: { cs: string; en: string } };
  }>;
  for (const dist of espDists) {
    assert.deepEqual(dist.právní_předpis, [OPEN_DATA_LEGISLATION_ELI]);
  }
  const espTerms = espDists[0]!.podmínky_užití.autor_databáze;
  assert.match(espTerms.cs, /Benešová K\. a kol\..*Davidová H\. a kol\./);
  assert.match(espTerms.en, /Benešová K\. et al\..*Davidová H\. et al\./);

  // SUKL dataset uses SUKL publisher, SUKL terms URI, MONTHLY cadence, and SUKL keywords.
  const suklSpec = DATASET_SCHEMAS.find((s) => s.name === "sukl-insulin-dispensing-by-region")!;
  const suklCsvw = buildCsvwMetadata(suklSpec, {
    generatedAt: "2026-12-01T00:00:00Z",
    sourceUrls: ["https://opendata.sukl.gov.cz/"],
  });
  assert.equal((suklCsvw["dc:license"] as { "@id": string })["@id"], SUKL_TERMS_URL);
  assert.match(
    String((suklCsvw["dc:publisher"] as { "schema:name": string })["schema:name"]),
    /SÚKL/
  );
  assert.match(String(suklCsvw["dc:rights"]), /podminky-uziti-otevrenych-dat/);
  const suklDcat = buildDcatApCzDataset(
    {
      spec: suklSpec,
      csvBytes: 100,
      csvSha256: "c".repeat(64),
      parquetBytes: 100,
      sourceUrls: ["https://opendata.sukl.gov.cz/"],
      temporalStart: "2018-01-01",
      temporalEnd: "2026-10-31",
    },
    "2026-12-01T00:00:00Z"
  );
  assert.match(String(suklDcat["periodicita_aktualizace"]), /MONTHLY$/);
  assert.equal((suklDcat["časové_pokrytí"] as { konec: string }).konec, "2026-10-31");
  assert.match((suklDcat["popis"] as { en: string }).en, /derived from CZSO and SUKL/);

  // Frictionless resource licenses distinguish CC BY multi-source, SUKL terms, and free access.
  const multiPkg = buildFrictionlessPackage(
    [
      {
        spec: espSpec,
        csvBytes: 100,
        csvSha256: "b".repeat(64),
        rowCount: 14,
        sourceUrls: ["https://datanzis.uzis.gov.cz/"],
      },
      {
        spec: suklSpec,
        csvBytes: 100,
        csvSha256: "c".repeat(64),
        rowCount: 14,
        sourceUrls: ["https://opendata.sukl.gov.cz/"],
      },
    ],
    "2026-12-01T00:00:00Z"
  );
  const resList = multiPkg.resources as Array<{
    name: string;
    licenses: Array<{ name: string; title: string; path: string }>;
  }>;
  assert.match(resList[0]!.licenses[0]!.title, /NR-18-01.*NR-05-01/);
  assert.equal(resList[1]!.licenses[0]!.path, SUKL_TERMS_URL);
});

test("every published CSV matches its canonical schema 1:1 and has CSVW + Parquet when exported", async () => {
  const outDir = path.join(process.cwd(), "data", "processed");
  const parquetDir = path.join(process.cwd(), "data", "parquet");
  const pkgPath = path.join(process.cwd(), "data", "datapackage.json");
  assert.equal(await exists(pkgPath), true, "missing data/datapackage.json");

  let checked = 0;
  for (const spec of DATASET_SCHEMAS) {
    const csvPath = path.join(outDir, `${spec.name}.csv`);
    assert.equal(await exists(csvPath), true, `missing published CSV: ${spec.name}.csv`);
    checked += 1;
    const firstLine = (await readFile(csvPath, "utf8")).split(/\r?\n/)[0] ?? "";
    const actualHeaders = splitCsvLine(firstLine, ",");
    const expectedHeaders = spec.fields.map((f) => f.name);
    assert.deepEqual(
      actualHeaders,
      expectedHeaders,
      `CSV header drift detected in ${spec.name}.csv`
    );

    assert.equal(
      await exists(path.join(outDir, `${spec.name}.csv-metadata.json`)),
      true,
      `missing CSVW sidecar for ${spec.name}`
    );
    assert.equal(
      await exists(path.join(parquetDir, `${spec.name}.parquet`)),
      true,
      `missing Parquet file for ${spec.name}`
    );
    assert.equal(
      await exists(path.join(process.cwd(), "data", "dcat", `${spec.name}.jsonld`)),
      true,
      `missing DCAT-AP-CZ LKOD dataset file for ${spec.name}`
    );

    // Strict DIA / data.gov.cz cell-level CSV validation:
    // - exact column count on every row
    // - no literal "null" strings
    // - strict xsd:integer / xsd:double (decimal dot, no thousands spaces) / boolean typing
    const lines = (await readFile(csvPath, "utf8")).split(/\r?\n/).filter((l) => l.length > 0);
    for (let rIdx = 1; rIdx < lines.length; rIdx++) {
      const cells = splitCsvLine(lines[rIdx]!, ",");
      assert.equal(
        cells.length,
        spec.fields.length,
        `${spec.name}.csv row ${rIdx + 1}: column count mismatch (${cells.length} vs ${spec.fields.length})`
      );
      for (let cIdx = 0; cIdx < spec.fields.length; cIdx++) {
        const field = spec.fields[cIdx]!;
        const val = cells[cIdx]!;
        assert.notEqual(
          val.toLowerCase(),
          "null",
          `${spec.name}.csv row ${rIdx + 1} col ${field.name}: literal "null" violates DIA CSV rules`
        );
        if (val === "") {
          assert.equal(
            Boolean(field.nullable),
            true,
            `${spec.name}.csv row ${rIdx + 1} col ${field.name}: non-nullable ${field.type} is empty`
          );
          continue;
        }
        if (field.type === "integer") {
          assert.match(
            val,
            /^-?\d+$/,
            `${spec.name}.csv row ${rIdx + 1} col ${field.name}: invalid integer '${val}'`
          );
        } else if (field.type === "number") {
          assert.match(
            val,
            /^-?\d+(\.\d+)?$/,
            `${spec.name}.csv row ${rIdx + 1} col ${field.name}: invalid decimal '${val}'`
          );
        } else if (field.type === "boolean") {
          assert.ok(
            val === "true" || val === "false",
            `${spec.name}.csv row ${rIdx + 1} col ${field.name}: invalid boolean '${val}'`
          );
        } else if (field.type === "date") {
          assert.match(
            val,
            /^\d{4}-\d{2}-\d{2}$/,
            `${spec.name}.csv row ${rIdx + 1} col ${field.name}: invalid ISO date '${val}'`
          );
        }
      }
    }

    // Verify JSON encodes empty nullable text/date fields as `null`, matching Parquet NULL (#117).
    const jsonPath = path.join(outDir, `${spec.name}.json`);
    assert.equal(await exists(jsonPath), true, `missing published JSON: ${spec.name}.json`);
    const parsed = JSON.parse(await readFile(jsonPath, "utf8")) as {
      rows: Record<string, unknown>[];
    };
    const nullableTextFields = spec.fields
      .filter((f) => f.nullable && (f.type === "string" || f.type === "date"))
      .map((f) => f.name);
    for (let rIdx = 0; rIdx < parsed.rows.length; rIdx++) {
      const row = parsed.rows[rIdx]!;
      for (const col of nullableTextFields) {
        assert.notEqual(
          row[col],
          "",
          `${spec.name}.json row ${rIdx + 1} col ${col}: nullable text must be null, not ""`
        );
      }
    }

    // Per W3C CSVW §5.5, standalone single-table sidecars must NOT declare cross-file foreignKeys
    // pointing outside a Table Group (relational foreignKeys live in Frictionless datapackage.json).
    const csvw = JSON.parse(
      await readFile(path.join(outDir, `${spec.name}.csv-metadata.json`), "utf8")
    ) as { tableSchema?: { foreignKeys?: unknown[] } };
    assert.equal(
      csvw.tableSchema?.foreignKeys,
      undefined,
      `${spec.name}.csv-metadata.json must not declare cross-file foreignKeys outside a CSVW Table Group (§5.5)`
    );
  }
  assert.equal(
    checked,
    DATASET_SCHEMAS.length,
    `expected all ${DATASET_SCHEMAS.length} datasets to be checked, checked ${checked}`
  );

  {
    assert.equal(await exists(path.join(outDir, "codebook.csv")), true, "missing codebook.csv");
    assert.equal(await exists(path.join(outDir, "codelists.csv")), true, "missing codelists.csv");

    // Verify codebook units & missing_value_semantics invariants (#116):
    // 1. Every numeric non-code column must declare a non-empty unit.
    // 2. A row with suppression_flag = "none" must never have an empty cell in a pure `sdc_under_5` column.
    const cbLines = (await readFile(path.join(outDir, "codebook.csv"), "utf8"))
      .trim()
      .split(/\r?\n/);
    const cbHeader = splitCsvLine(cbLines[0]!, ",");
    const idxDs = cbHeader.indexOf("dataset");
    const idxCol = cbHeader.indexOf("column");
    const idxType = cbHeader.indexOf("type");
    const idxUnit = cbHeader.indexOf("unit");
    const idxSem = cbHeader.indexOf("missing_value_semantics");
    const pureSdcColsByDs = new Map<string, string[]>();
    for (let i = 1; i < cbLines.length; i++) {
      const cells = splitCsvLine(cbLines[i]!, ",");
      const ds = cells[idxDs]!;
      const col = cells[idxCol]!;
      const type = cells[idxType]!;
      const unit = cells[idxUnit]!;
      const sem = cells[idxSem]!;
      if ((type === "integer" || type === "number") && !col.endsWith("_code")) {
        assert.ok(unit.length > 0, `codebook.csv: numeric column ${ds}.${col} is missing a unit`);
      }
      if (sem === "sdc_under_5") {
        const list = pureSdcColsByDs.get(ds) ?? [];
        list.push(col);
        pureSdcColsByDs.set(ds, list);
      }
    }
    for (const [ds, sdcCols] of pureSdcColsByDs) {
      const csvLines = (await readFile(path.join(outDir, `${ds}.csv`), "utf8"))
        .trim()
        .split(/\r?\n/);
      const hdr = splitCsvLine(csvLines[0]!, ",");
      const flagIdx = hdr.indexOf("suppression_flag");
      if (flagIdx < 0) continue;
      for (let i = 1; i < csvLines.length; i++) {
        const cells = splitCsvLine(csvLines[i]!, ",");
        if (cells[flagIdx] !== "none") continue;
        for (const col of sdcCols) {
          const ci = hdr.indexOf(col);
          if (ci < 0) continue;
          assert.notEqual(
            cells[ci],
            "",
            `${ds}.csv row ${i + 1}: suppression_flag=none has empty cell in pure sdc_under_5 column ${col}`
          );
        }
      }
    }

    const codelistsText = await readFile(path.join(outDir, "codelists.csv"), "utf8");
    for (const expectedList of [
      "district_lau1",
      "insulin_atc7",
      "nzis_age_group",
      "region_nuts3",
      "key_diabetology_procedure",
      "age_band_ndr",
      "age_band_hosp",
      "icd10_diabetes_type",
      "sex_stratum",
      "clinic_facility_kind",
      "closed_transition_cohort",
      "insulin_product_class",
      "vzp_change_type",
    ]) {
      assert.ok(
        codelistsText.includes(`${expectedList},`),
        `codelists.csv missing expected codelist '${expectedList}'`
      );
    }
    const pkgJson = JSON.parse(await readFile(pkgPath, "utf8")) as {
      snapshot_date?: string;
      resources: Array<{ name: string; schema: { foreignKeys?: unknown[] } }>;
    };
    assert.match(pkgJson.snapshot_date ?? "", /^\d{4}-\d{2}-\d{2}$/);
    const fkResources = pkgJson.resources.filter((r) => (r.schema.foreignKeys?.length ?? 0) > 0);
    assert.ok(fkResources.length >= 4, "expected >= 4 resources with Frictionless foreignKeys");
    const sumsPath = path.join(process.cwd(), "data", "SHA256SUMS");
    assert.equal(await exists(sumsPath), true, "missing data/SHA256SUMS");
    const sumsText = await readFile(sumsPath, "utf8");
    const sumLines = sumsText.trim().split(/\r?\n/);
    assert.ok(
      sumLines.length >= 25,
      `expected >= 25 entries in SHA256SUMS, got ${sumLines.length}`
    );
    const listedFiles = new Set<string>();
    for (const line of sumLines) {
      assert.match(line, /^[a-f0-9]{64}  \S+$/, `invalid SHA256SUMS line: ${line}`);
      const [expectedHash, relFile] = line.split("  ");
      listedFiles.add(relFile!);
      const actualHash = await sha256File(path.join(process.cwd(), "data", relFile!));
      assert.equal(actualHash, expectedHash, `SHA256SUMS mismatch for data/${relFile}`);
    }
    // Verify 1:1 completeness: EVERY file under data/ (except SHA256SUMS itself) is checksummed (#117).
    const walkData = async (dir: string, relPrefix = ""): Promise<string[]> => {
      const entries = await readdir(dir, { withFileTypes: true });
      const found: string[] = [];
      for (const e of entries) {
        if (e.name.startsWith(".")) continue;
        const rel = relPrefix ? `${relPrefix}/${e.name}` : e.name;
        if (e.isDirectory()) found.push(...(await walkData(path.join(dir, e.name), rel)));
        else if (rel !== "SHA256SUMS") found.push(rel);
      }
      return found.sort();
    };
    const diskDataFiles = await walkData(path.join(process.cwd(), "data"));
    assert.deepEqual(
      [...listedFiles].sort(),
      diskDataFiles,
      "data/SHA256SUMS must cover every single file under data/ 1:1 (including LICENSE.md)"
    );

    // Verify published DCAT/CSVW metadata for SUKL latest published coverage and multi-source CC BY credits.
    const suklInsulinJson = JSON.parse(
      await readFile(
        path.join(process.cwd(), "data", "processed", "sukl-insulin-dispensing-by-region.json"),
        "utf8"
      )
    ) as { rows: Array<{ year: number; month: number }> };
    const latestYear = Math.max(...suklInsulinJson.rows.map((r) => r.year));
    const latestMonth = Math.max(
      ...suklInsulinJson.rows.filter((r) => r.year === latestYear).map((r) => r.month)
    );
    const expectedSuklEnd = new Date(Date.UTC(latestYear, latestMonth, 0))
      .toISOString()
      .slice(0, 10);
    for (const suklName of [
      "sukl-insulin-dispensing-by-region",
      "sukl-glucagon-dispensing-by-region",
    ]) {
      const suklDcat = JSON.parse(
        await readFile(path.join(process.cwd(), "data", "dcat", `${suklName}.jsonld`), "utf8")
      ) as {
        časové_pokrytí: { konec: string };
        periodicita_aktualizace: string;
        popis: { en: string };
      };
      assert.equal(
        suklDcat["časové_pokrytí"].konec,
        expectedSuklEnd,
        `${suklName}: latest SUKL end date`
      );
      assert.match(suklDcat.periodicita_aktualizace, /MONTHLY$/, `${suklName}: MONTHLY cadence`);
      assert.match(
        suklDcat.popis.en,
        /derived from CZSO and SUKL/,
        `${suklName}: SUKL publisher in EN`
      );
    }
    const espDcat = JSON.parse(
      await readFile(
        path.join(process.cwd(), "data", "dcat", "t1d-regional-rates-esp2013.jsonld"),
        "utf8"
      )
    ) as {
      distribuce: Array<{ podmínky_užití: { autor_databáze: { cs: string; en: string } } }>;
    };
    const espAuthorsCs = espDcat.distribuce[0]!.podmínky_užití.autor_databáze.cs;
    assert.ok(
      espAuthorsCs.includes("Benešová K.") && espAuthorsCs.includes("Davidová H."),
      "t1d-regional-rates-esp2013.jsonld must credit both NR-18-01 and NR-05-01 authors"
    );
  }
});

test("all exported Apache Parquet files roundtrip cleanly via hyparquet with intact rows and provenance kvMetadata", async () => {
  const parquetDir = path.join(process.cwd(), "data", "parquet");
  const outDir = path.join(process.cwd(), "data", "processed");

  let checked = 0;
  for (const spec of DATASET_SCHEMAS) {
    const name = spec.name;
    const pqPath = path.join(parquetDir, `${name}.parquet`);
    await access(pqPath);

    const buf = await readFile(pqPath);
    const arrayBuffer = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    const meta = parquetMetadata(arrayBuffer);
    const kv = new Map((meta.key_value_metadata ?? []).map((e) => [e.key, e.value]));
    assert.equal(kv.get("dataset"), name, `${name}.parquet missing dataset kvMetadata`);
    assert.equal(
      kv.get("license"),
      datasetLicenseUri(spec.sourceIds),
      `${name}.parquet license must match DCAT/CSVW license`
    );
    assert.equal(
      kv.get("license_scope"),
      DATA_LICENSE_SCOPE_URL,
      `${name}.parquet missing license_scope link to data/LICENSE.md`
    );
    assert.ok(
      (kv.get("sources") ?? "").includes("https://"),
      `${name}.parquet missing HTTPS source`
    );

    const rows = await parquetReadObjects({ file: arrayBuffer });
    const csvLines = (await readFile(path.join(outDir, `${name}.csv`), "utf8"))
      .split(/\r?\n/)
      .filter((l) => l.length > 0);
    assert.equal(
      rows.length,
      csvLines.length - 1,
      `${name}.parquet row count (${rows.length}) does not match CSV (${csvLines.length - 1})`
    );
    checked += 1;
  }
  assert.equal(
    checked,
    DATASET_SCHEMAS.length,
    `expected all ${DATASET_SCHEMAS.length} Parquet datasets verified, got ${checked}`
  );
});
