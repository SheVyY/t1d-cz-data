// Unit tests for extracted export, codelist, XLSX normalization, and report section modules (#161).
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { writeProcessedTable } from "../../src/build-outputs.ts";
import {
  buildCodebookRows,
  buildCodelistRows,
  inferMissingSemantics,
  inferUnit,
} from "../../src/codelists.ts";
import { renderDevicesAndInsulinsSections } from "../../src/report-devices.ts";
import { renderRegistersAndProvenanceSections } from "../../src/report-registers.ts";
import { DATASET_SCHEMAS } from "../../src/schemas.ts";
import {
  buildExcelCoverSheet,
  CODELIST_LABEL_CS,
  EXCEL_COVER_SHEET_NAME,
  MISSING_SEMANTICS_CS,
  orderExcelItems,
  OVERVIEW_EXCEL_DATASETS,
  UNIT_CS,
  writeDeterministicWorkbook,
} from "../../src/xlsx-export.ts";
import { buildExcelSheet, EXCEL_DATA_HEADER_ROWS } from "../../src/xlsx-sheet.ts";
import { normalizeZipTimestamps } from "../../src/zip-timestamps.ts";

test("codelists & codebook helpers infer units, missing semantics, and DIA codelists accurately", () => {
  assert.equal(
    inferUnit("t1d-devices-quarterly", { name: "quarter", type: "integer", descriptionCs: "" }),
    "quarter (1-4)"
  );
  assert.equal(
    inferUnit("t1d-ndr-transition", { name: "patients", type: "integer", descriptionCs: "" }),
    "patient-years"
  );
  assert.equal(
    inferUnit("t1d-ndr-trends", { name: "patients", type: "integer", descriptionCs: "" }),
    "unique_patients"
  );
  assert.equal(
    inferUnit("vzp-diabetes-devices", { name: "max_copay_czk", type: "number", descriptionCs: "" }),
    "CZK (incl. 12% VAT)"
  );
  // CZK units say which VAT they carry: procedures none, multi-year device spending the VAT of
  // its year, the current catalogue today's 12%.
  const czkField = { name: "total_czk", type: "integer" as const, descriptionCs: "" };
  assert.equal(
    inferUnit("t1d-procedures-e10", czkField),
    "CZK (no VAT: health services are VAT-exempt)"
  );
  // Medicines had another VAT rate than devices, and NR-04-28 does not say which one is included.
  const insulinCzk = DATASET_SCHEMAS.find((s) => s.name === "t1d-insulins-by-insurer")!.fields.find(
    (f) => f.name === "reimbursement_czk"
  )!;
  assert.equal(
    inferUnit("t1d-insulins-by-insurer", insulinCzk),
    "CZK (VAT not stated by the source)"
  );
  for (const dataset of [
    "t1d-devices-by-insurer",
    "t1d-device-prescribing-by-region",
    "t1d-device-prescribing-by-site-type",
    "vzp-reimbursement-changelog",
  ]) {
    assert.equal(
      inferUnit(dataset, { ...czkField, name: "reimbursement_czk" }),
      "CZK (incl. VAT of the year: 15% until 2023, 12% from 2024)",
      dataset
    );
  }
  for (const spec of DATASET_SCHEMAS) {
    for (const f of spec.fields.filter((x) => x.name.endsWith("_czk"))) {
      assert.notEqual(inferUnit(spec.name, f), "CZK", `${spec.name}.${f.name} must say its VAT`);
      assert.ok(
        inferUnit(spec.name, f) in UNIT_CS,
        `${spec.name}.${f.name} unit has no Czech label`
      );
    }
  }

  assert.equal(
    inferMissingSemantics("t1d-ndr-trends", {
      name: "with_pump",
      type: "integer",
      nullable: true,
      descriptionCs: "",
    }),
    "sdc_under_5"
  );
  assert.equal(
    inferMissingSemantics("t1d-procedures-e10", {
      name: "total_czk",
      type: "number",
      nullable: true,
      descriptionCs: "",
    }),
    "not_applicable"
  );
  assert.equal(
    inferMissingSemantics("t1d-ndr-trends", {
      name: "year",
      type: "integer",
      nullable: false,
      descriptionCs: "",
    }),
    "none"
  );

  const codebook = buildCodebookRows(DATASET_SCHEMAS);
  assert.ok(
    codebook.length >= 200,
    "codebook should cover all fields across all registered DATASET_SCHEMAS"
  );
  assert.ok(
    codebook.some(
      (r) =>
        r.dataset === "t1d-devices-quarterly" &&
        r.column === "quarter" &&
        r.unit === "quarter (1-4)"
    )
  );

  const codelists = buildCodelistRows();
  assert.ok(codelists.some((r) => r.codelist === "suppression_flag" && r.code === "primary"));
  assert.ok(codelists.some((r) => r.codelist === "district_lau1" && r.code === "CZ0100"));

  // Every unit, missing-value code, and codelist emitted into Excel must have a Czech translation.
  for (const row of codebook) {
    if (row.unit) {
      assert.ok(
        UNIT_CS[row.unit],
        `Missing Czech Excel glossary mapping in UNIT_CS for unit "${row.unit}" (${row.dataset}.${row.column})`
      );
    }
    assert.ok(
      MISSING_SEMANTICS_CS[row.missing_value_semantics],
      `Missing Czech Excel glossary mapping in MISSING_SEMANTICS_CS for "${row.missing_value_semantics}"`
    );
  }
  for (const codelistName of new Set(codelists.map((r) => r.codelist))) {
    assert.ok(
      CODELIST_LABEL_CS[codelistName],
      `Missing Czech Excel glossary mapping in CODELIST_LABEL_CS for "${codelistName}"`
    );
  }
});

test("writeDeterministicWorkbook produces bit-identical XLSX binaries and rejects corrupted ZIPs", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "t1d-xlsx-test-"));
  try {
    const spec = DATASET_SCHEMAS.find((s) => s.name === "t1d-clinics-by-region")!;
    const cover = buildExcelCoverSheet(
      "2026-11-27T10:42:11.000Z",
      {
        "uzis-nr-01-06": {
          publisher: "ÚZIS ČR",
          license: "volný přístup",
          lastModified: "2026-11-01",
          sha256: "a".repeat(64),
          finalUrl: "https://datanzis.uzis.gov.cz/",
        },
      },
      { edition: "overview", tocEntries: [{ spec, rowCount: 1 }] }
    );
    assert.equal(cover.sheet, EXCEL_COVER_SHEET_NAME);
    const ordered = orderExcelItems(DATASET_SCHEMAS.map((s) => ({ spec: s })));
    assert.equal(ordered[0]!.spec.excelSheetName, "1.1 NDR trendy");
    assert.equal(ordered[ordered.length - 1]!.spec.excelSheetName, "6.2 SÚKL glukagon, kraje");
    // No fixed count: the overview may grow, but every entry must be a known table, once.
    const known = new Set(DATASET_SCHEMAS.map((s) => s.name));
    assert.equal(new Set(OVERVIEW_EXCEL_DATASETS).size, OVERVIEW_EXCEL_DATASETS.length);
    for (const name of OVERVIEW_EXCEL_DATASETS) assert.ok(known.has(name), name);
    assert.ok(OVERVIEW_EXCEL_DATASETS.length < DATASET_SCHEMAS.length);
    const sheet = buildExcelSheet(spec, [
      {
        region_code: "CZ010",
        region_name: "Hlavní město Praha",
        total_sites: 156,
        adult_diabetology_sites: 156,
        paediatric_diabetology_sites: 4,
        both_diabetology_sites: 4,
        clinics_per_1000_ndr: 10.2,
      },
    ]);
    assert.equal(sheet.data.length, EXCEL_DATA_HEADER_ROWS + 1);
    assert.equal(sheet.stickyRowsCount, EXCEL_DATA_HEADER_ROWS);
    const p1 = path.join(dir, "a.xlsx");
    const p2 = path.join(dir, "b.xlsx");
    await writeDeterministicWorkbook([cover, sheet], p1, "2026-11-27T10:42:11.000Z");
    await writeDeterministicWorkbook([cover, sheet], p2, "2026-11-27T10:42:11.000Z");
    const [b1, b2] = await Promise.all([readFile(p1), readFile(p2)]);
    assert.deepEqual(b1, b2, "two XLSX exports at the same timestamp must be bit-identical");

    assert.throws(
      () => normalizeZipTimestamps(Buffer.from("not-a-zip"), new Date("2026-01-01T00:00:00Z")),
      /End of Central Directory/
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("writeProcessedTable projects to canonical schema columns and normalizes empty nullable strings to null", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "t1d-out-test-"));
  try {
    await writeProcessedTable(
      dir,
      "t1d-devices-quarterly",
      { generatedAt: "2026-11-27T00:00:00Z" },
      [
        {
          year: 2026,
          quarter: 2,
          period: "2026-Q2",
          vzp_code: "5016549",
          category: "cgm_sensor",
          active_in_current_vzp: true,
          vzp_name: "Senzor Dexcom G7",
          manufacturer: "",
          age_group_code: 66010019,
          age_group: "10-19",
          unique_patients_quarter: 1077,
          extra_unlisted_field: "must_be_dropped",
        },
      ]
    );
    const json = JSON.parse(
      await readFile(path.join(dir, "t1d-devices-quarterly.json"), "utf8")
    ) as {
      rows: Array<Record<string, unknown>>;
    };
    assert.equal(json.rows[0]!.manufacturer, null);
    assert.equal("extra_unlisted_field" in json.rows[0]!, false);
    const csv = await readFile(path.join(dir, "t1d-devices-quarterly.csv"), "utf8");
    assert.ok(csv.startsWith("year,quarter,period,vzp_code,category,"));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("report section builders render valid Czech Markdown sections on minimal synthetic fixtures", () => {
  const dev = renderDevicesAndInsulinsSections({
    vzpRows: [],
    devE10Rows: [],
    devAgeRows: [],
    devQuarterlyRows: [],
    insE10Rows: [],
    insAgeRows: [],
    insProductsAgeRows: [],
    uzisDevicesMaxQuarterByYear: { "2025": 4 },
    uzisInsulinsMaxQuarterByYear: { "2025": 4 },
  });
  assert.equal(dev.fullDevYear, 2025);
  assert.ok(dev.lines.some((l) => l.startsWith("## 1. Hrazené diabetologické pomůcky")));
  assert.ok(dev.lines.some((l) => l.startsWith("## 4. Inzuliny (A10A) a glukagon")));

  const reg = renderRegistersAndProvenanceSections({
    clinics: { totalSites: 10, adultSites: 10, paediatricSites: 2, bothSites: 2, rows: [] },
    clinicsByDistrict: null,
    clinicsSites: null,
    ndrTrends: null,
    ndrRegions: null,
    ndrTransition: null,
    ndrTransitionCohort: null,
    ndrAgeSex: null,
    ndrOnset: null,
    ndrPedBands: null,
    ndrOnsetByAge: null,
    hosp: null,
    hospByAge: null,
    procs: null,
    diabetesTypes: null,
    fullDevYear: 2025,
    latestDevYear: 2025,
    uzisDevicesMaxQuarterByYear: { "2025": 4 },
    sources: {
      "uzis-nr-18-01": {
        finalUrl: "https://datanzis.uzis.gov.cz/",
        sha256: "b".repeat(64),
        lastModified: null,
      },
    },
  });
  assert.ok(reg.some((l) => l.startsWith("## 5. Diabetologická pracoviště")));
  assert.ok(reg.some((l) => l.startsWith("## 9. Ověření původu dat (SHA-256)")));
});
