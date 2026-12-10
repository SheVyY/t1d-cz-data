import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { ALLOWED_FACILITY_TYPES, NOT_A_CLINIC_HARD } from "../../src/clinics.ts";
import {
  assertMinimumRows,
  assertRequiredHeaders,
  ClinicSiteRowSchema,
  DiabetesTypeOverviewRowSchema,
  DistrictClinicSummarySchema,
  InsulinProductAgeRowSchema,
  NdrAgeSexTechRowSchema,
  NdrDistrictRowSchema,
  NdrTransitionCohortRowSchema,
  NdrTransitionRowSchema,
  NdrYearRowSchema,
  NdrYouthOnsetRowSchema,
  ProvenanceSchema,
  SourcesCatalogSchema,
  VzpDeviceRowSchema,
} from "../../src/contracts.ts";

test("assertRequiredHeaders fails loudly when an upstream CSV column is renamed or missing", () => {
  const valid = new Map([
    ["rok", 0],
    ["body", 1],
    ["kc", 2],
  ]);
  assert.doesNotThrow(() =>
    assertRequiredHeaders(valid, ["rok", ["body", "suma_body"], ["kc", "suma_kc"]], "NR-04-77")
  );

  const broken = new Map([
    ["rok", 0],
    ["pocet_bodu", 1],
  ]);
  assert.throws(
    () => assertRequiredHeaders(broken, ["rok", ["body", "suma_body"]], "NR-04-77"),
    /Chybí povinné sloupce: body\|suma_body/
  );
  assert.throws(() => assertMinimumRows(0, 10, "NR-18-01"), /Podezřele nízký počet/);
});

test("Zod runtime contracts reject invalid SDC cells, signal-code limits, and non-reimbursed copays", () => {
  assert.throws(() =>
    VzpDeviceRowSchema.parse({
      vzp_code: "0142754",
      group_code: "05",
      reimbursement_group: "",
      name: "PUMPA",
      supplement: "",
      manufacturer: "MNM",
      manufacturer_name: "Medtronic",
      distributor: "Medtronic",
      prescription_limit: "",
      prescription_limit_tier2: "",
      approval_flag: "Z",
      unit: "KS",
      pack_size: 1,
      pack_type: "ks",
      max_price_czk: 90000,
      reimbursement_czk: 0,
      reimbursement_tier2_czk: null,
      max_copay_czk: 90000, // illegal: reimbursement is 0
      unit_reimbursement_czk: null,
      unit_max_copay_czk: null,
      quantity_limit: 1,
      period_months: 48,
      effective_date: "2022-01-01",
      previous_code: "",
      annual_uhs_limit_czk: null,
      category: "insulin_pump",
    })
  );

  assert.throws(() =>
    NdrDistrictRowSchema.parse({
      year: 2025,
      region_code: "CZ041",
      region_name: "Karlovarský kraj",
      district_code: "CZ0411",
      cohort: "youth_0_19_insulin_only",
      suppression_flag: "none",
      patients: 3, // illegal small cell 1..4!
      with_pump: null,
      with_any_sensor: null,
      pct_pump: null,
      pct_any_sensor: null,
    })
  );
});

test("real sources.json, provenance.json, and core processed JSON datasets pass strict Zod validation", async () => {
  const root = process.cwd();
  SourcesCatalogSchema.parse(JSON.parse(await readFile(path.join(root, "sources.json"), "utf8")));

  const outDir = path.join(root, "data", "processed");
  ProvenanceSchema.parse(JSON.parse(await readFile(path.join(outDir, "provenance.json"), "utf8")));

  const vzp = JSON.parse(
    await readFile(path.join(outDir, "vzp-diabetes-devices.json"), "utf8")
  ) as { rows: unknown[] };
  for (const r of vzp.rows) VzpDeviceRowSchema.parse(r);

  const ndr = JSON.parse(await readFile(path.join(outDir, "t1d-ndr-trends.json"), "utf8")) as {
    rows: unknown[];
  };
  for (const r of ndr.rows) NdrYearRowSchema.parse(r);

  const trans = JSON.parse(
    await readFile(path.join(outDir, "t1d-ndr-transition.json"), "utf8")
  ) as { rows: unknown[] };
  for (const r of trans.rows) NdrTransitionRowSchema.parse(r);

  const transCohort = JSON.parse(
    await readFile(path.join(outDir, "t1d-ndr-transition-cohort.json"), "utf8")
  ) as { rows: unknown[] };
  assert.ok(transCohort.rows.length >= 24, "expected >= 24 closed-cohort transition rows");
  for (const r of transCohort.rows) NdrTransitionCohortRowSchema.parse(r);

  const dist = JSON.parse(
    await readFile(path.join(outDir, "t1d-ndr-by-district.json"), "utf8")
  ) as { rows: unknown[] };
  for (const r of dist.rows) NdrDistrictRowSchema.parse(r);

  const ageSex = JSON.parse(
    await readFile(path.join(outDir, "t1d-ndr-age-sex-tech.json"), "utf8")
  ) as { rows: unknown[] };
  assert.ok(
    ageSex.rows.length >= 100,
    `expected >= 100 age-sex-tech rows, got ${ageSex.rows.length}`
  );
  for (const r of ageSex.rows) NdrAgeSexTechRowSchema.parse(r);

  const onset = JSON.parse(
    await readFile(path.join(outDir, "t1d-ndr-onset-adoption.json"), "utf8")
  ) as { rows: unknown[] };
  assert.ok(onset.rows.length >= 10, `expected >= 10 onset rows, got ${onset.rows.length}`);
  for (const r of onset.rows) NdrYouthOnsetRowSchema.parse(r);

  const types = JSON.parse(
    await readFile(path.join(outDir, "t1d-diabetes-types-overview.json"), "utf8")
  ) as { rows: unknown[] };
  assert.ok(types.rows.length >= 28, `expected >= 28 diabetes-type rows, got ${types.rows.length}`);
  for (const r of types.rows) DiabetesTypeOverviewRowSchema.parse(r);

  const distClinics = JSON.parse(
    await readFile(path.join(outDir, "t1d-clinics-by-district.json"), "utf8")
  ) as { rows: unknown[] };
  assert.equal(
    distClinics.rows.length,
    77,
    "t1d-clinics-by-district must cover all 77 LAU-1 districts"
  );
  for (const r of distClinics.rows) DistrictClinicSummarySchema.parse(r);

  const siteClinics = JSON.parse(
    await readFile(path.join(outDir, "t1d-clinics-sites.json"), "utf8")
  ) as {
    totalSitesAll: number;
    publishedLegalEntitySites: number;
    excludedNaturalPersonSites: number;
    rows: unknown[];
  };
  assert.ok(siteClinics.rows.length >= 500, "expected >= 500 legal-entity clinic sites");
  assert.equal(
    siteClinics.publishedLegalEntitySites + siteClinics.excludedNaturalPersonSites,
    siteClinics.totalSitesAll,
    "legal-entity + excluded natural-person sites must equal totalSitesAll"
  );
  for (const r of siteClinics.rows) ClinicSiteRowSchema.parse(r);

  const prodIns = JSON.parse(
    await readFile(path.join(outDir, "t1d-insulins-products-by-age.json"), "utf8")
  ) as { rows: unknown[] };
  assert.ok(prodIns.rows.length >= 200, "expected >= 200 insulin/glucagon product-by-age rows");
  for (const r of prodIns.rows) InsulinProductAgeRowSchema.parse(r);
});

test("core v1.x downstream consumer contract (#109): NDR trends/onset/age-sex, procedures, clinics & VZP", async () => {
  const outDir = path.join(process.cwd(), "data", "processed");
  const trends = JSON.parse(await readFile(path.join(outDir, "t1d-ndr-trends.json"), "utf8")) as {
    generatedAt: string;
    source: string;
    years: number[];
    rows: Array<Record<string, unknown>>;
  };
  assert.ok(trends.generatedAt && trends.source && Array.isArray(trends.years));
  const youthRows = trends.rows.filter((r) => r.cohort === "youth_0_19_insulin_only");
  assert.ok(youthRows.length >= 10, "youth_0_19_insulin_only cohort must remain intact");
  for (const field of [
    "year",
    "cohort",
    "patients",
    "with_pump",
    "with_any_sensor",
    "pct_pump",
    "pct_any_sensor",
  ]) {
    assert.ok(field in youthRows[0]!, `consumer contract broken: missing t1d-ndr-trends.${field}`);
  }

  const clinics = JSON.parse(
    await readFile(path.join(outDir, "t1d-clinics-by-region.json"), "utf8")
  ) as {
    generatedAt: string;
    source: string;
    totalSites: number;
    paediatricSites: number;
    rows: Array<Record<string, unknown>>;
  };
  assert.equal(typeof clinics.totalSites, "number");
  assert.equal(typeof clinics.paediatricSites, "number");
  assert.equal(clinics.rows.length, 14);
  for (const field of [
    "region_code",
    "region_name",
    "total_sites",
    "adult_diabetology_sites",
    "paediatric_diabetology_sites",
    "both_diabetology_sites",
  ]) {
    assert.ok(
      field in clinics.rows[0]!,
      `consumer contract broken: missing t1d-clinics-by-region.${field}`
    );
  }

  // Extended consumer contract (#109 comment): VZP device codes + clinics filter constants + t1d-clinics-sites (#108).
  const vzp = JSON.parse(
    await readFile(path.join(outDir, "vzp-diabetes-devices.json"), "utf8")
  ) as {
    source: string;
    rows: Array<Record<string, unknown>>;
  };
  assert.ok(vzp.source && vzp.rows.length >= 400);
  assert.ok(
    "vzp_code" in vzp.rows[0]!,
    "consumer contract broken: missing vzp-diabetes-devices.vzp_code"
  );

  assert.equal(ALLOWED_FACILITY_TYPES instanceof Set, true);
  assert.equal(ALLOWED_FACILITY_TYPES.size, 8);
  assert.equal(NOT_A_CLINIC_HARD instanceof RegExp, true);
  const clinicsSrc = await readFile(path.join(process.cwd(), "src", "clinics.ts"), "utf8");
  assert.match(clinicsSrc, /export const ALLOWED_FACILITY_TYPES\s*=\s*new Set\(/);
  assert.match(clinicsSrc, /export const NOT_A_CLINIC_HARD\s*=/);

  const sites = JSON.parse(await readFile(path.join(outDir, "t1d-clinics-sites.json"), "utf8")) as {
    totalSitesAll: number;
    publishedLegalEntitySites: number;
    excludedNaturalPersonSites: number;
    rows: Array<Record<string, unknown>>;
  };
  assert.equal(sites.totalSitesAll, clinics.totalSites);
  assert.equal(sites.rows.length, sites.publishedLegalEntitySites);
  for (const field of [
    "site_id",
    "name",
    "facility_type",
    "facility_kind",
    "adult",
    "paediatric",
    "region_code",
    "district_code",
    "municipality",
    "street",
    "postcode",
    "lat",
    "lon",
    "phone",
    "web",
  ]) {
    assert.ok(
      field in sites.rows[0]!,
      `consumer contract broken: missing t1d-clinics-sites.${field}`
    );
  }

  // Extended consumer contract (#109): onset adoption, age-sex-tech (latest year sex=all up to 39),
  // procedures (13022 & 09543), districts, transition cohort, hospitalizations, and VZP diffs/changelog.
  const onset = JSON.parse(
    await readFile(path.join(outDir, "t1d-ndr-onset-adoption.json"), "utf8")
  ) as { rows: Array<Record<string, unknown>> };
  assert.ok(onset.rows.length >= 10, "t1d-ndr-onset-adoption must retain multi-year rows");
  for (const field of [
    "year",
    "new_patients",
    "with_sensor_y0",
    "with_pump_y0",
    "with_pump_and_cgm_y0",
  ]) {
    assert.ok(
      field in onset.rows[0]!,
      `consumer contract broken: missing t1d-ndr-onset-adoption.${field}`
    );
  }

  const ageSex = JSON.parse(
    await readFile(path.join(outDir, "t1d-ndr-age-sex-tech.json"), "utf8")
  ) as { rows: Array<Record<string, unknown>> };
  const maxAgeSexYear = Math.max(...ageSex.rows.map((r) => Number(r.year)));
  for (const band of ["0-19", "20-29", "30-39"]) {
    const row = ageSex.rows.find(
      (r) => Number(r.year) === maxAgeSexYear && r.sex === "all" && r.age_band === band
    );
    assert.ok(
      row,
      `consumer contract broken: missing t1d-ndr-age-sex-tech ${maxAgeSexYear} ${band}`
    );
    for (const field of [
      "age_band",
      "patients",
      "with_any_sensor",
      "with_pump",
      "with_pump_and_cgm",
    ]) {
      assert.equal(
        typeof row[field],
        field === "age_band" ? "string" : "number",
        `consumer contract broken: t1d-ndr-age-sex-tech.${field} (${band})`
      );
    }
  }

  const procs = JSON.parse(
    await readFile(path.join(outDir, "t1d-procedures-e10.json"), "utf8")
  ) as { rows: Array<Record<string, unknown>> };
  const maxProcYear = Math.max(...procs.rows.map((r) => Number(r.year)));
  for (const code of ["13022", "09543"]) {
    const row = procs.rows.find((r) => Number(r.year) === maxProcYear && r.procedure_code === code);
    assert.ok(row, `consumer contract broken: missing t1d-procedures-e10 ${maxProcYear} ${code}`);
    assert.equal(
      typeof row.unique_patients,
      "number",
      `consumer contract broken: t1d-procedures-e10.${code}.unique_patients`
    );
  }

  // District tables, closed transition cohort, hospitalizations, and VZP diff/changelog (#109).
});

test("extended v1.x downstream consumer contract (#109): districts, closed cohort, hospitalizations & VZP diff/changelog", async () => {
  const outDir = path.join(process.cwd(), "data", "processed");
  const clinicsDist = JSON.parse(
    await readFile(path.join(outDir, "t1d-clinics-by-district.json"), "utf8")
  ) as { rows: Array<Record<string, unknown>> };
  assert.equal(clinicsDist.rows.length, 77);
  for (const field of [
    "district_code",
    "district_name",
    "region_code",
    "total_sites",
    "paediatric_diabetology_sites",
  ]) {
    assert.ok(
      field in clinicsDist.rows[0]!,
      `consumer contract broken: missing t1d-clinics-by-district.${field}`
    );
  }

  const ndrDist = JSON.parse(
    await readFile(path.join(outDir, "t1d-ndr-by-district.json"), "utf8")
  ) as { rows: Array<Record<string, unknown>> };
  assert.ok(ndrDist.rows.length >= 154);
  for (const field of [
    "year",
    "district_code",
    "cohort",
    "suppression_flag",
    "patients",
    "pct_any_sensor",
    "pct_pump",
    "cgm_share_ci_low",
    "cgm_share_ci_high",
  ]) {
    assert.ok(
      field in ndrDist.rows[0]!,
      `consumer contract broken: missing t1d-ndr-by-district.${field}`
    );
  }

  const transCohort = JSON.parse(
    await readFile(path.join(outDir, "t1d-ndr-transition-cohort.json"), "utf8")
  ) as { rows: Array<Record<string, unknown>> };
  assert.ok(transCohort.rows.some((r) => r.cohort_id === "cohort_2018_age14"));
  assert.ok(transCohort.rows.some((r) => r.cohort_id === "cohort_2018_age16"));
  for (const field of [
    "cohort_id",
    "year",
    "age",
    "baseline_patients",
    "observed_in_ndr",
    "pct_any_sensor",
    "pct_pump",
  ]) {
    assert.ok(
      field in transCohort.rows[0]!,
      `consumer contract broken: missing t1d-ndr-transition-cohort.${field}`
    );
  }

  const hosp = JSON.parse(
    await readFile(path.join(outDir, "t1d-hospitalizations-e10.json"), "utf8")
  ) as { rows: Array<Record<string, unknown>> };
  assert.ok(hosp.rows.length >= 30);
  for (const field of [
    "year",
    "total_cases",
    "urgent_cases",
    "planned_cases",
    "youth_0_19_cases",
    "youth_0_19_urgent_cases",
  ]) {
    assert.ok(
      field in hosp.rows[0]!,
      `consumer contract broken: missing t1d-hospitalizations-e10.${field}`
    );
  }

  // Additional consumer tables read by Život s jedničkou (#218):
  const onsetByAge = JSON.parse(
    await readFile(path.join(outDir, "t1d-ndr-onset-by-age.json"), "utf8")
  ) as { rows: Array<Record<string, unknown>> };
  for (const sex of ["all", "female", "male"]) {
    assert.ok(
      onsetByAge.rows.some((r) => r.sex === sex && r.age_band === "0-4"),
      `consumer contract broken: missing t1d-ndr-onset-by-age sex=${sex}`
    );
  }
  for (const field of [
    "window",
    "sex",
    "age_band",
    "suppression_flag",
    "new_patients_y0",
    "persistent_y0_y1",
  ]) {
    assert.ok(
      field in onsetByAge.rows[0]!,
      `consumer contract broken: missing t1d-ndr-onset-by-age.${field}`
    );
  }

  for (const field of ["with_any_sensor", "with_pump"]) {
    assert.ok(
      field in transCohort.rows[0]!,
      `consumer contract broken: missing t1d-ndr-transition-cohort.${field}`
    );
  }

  const hospAge = JSON.parse(
    await readFile(path.join(outDir, "t1d-hospitalizations-by-age.json"), "utf8")
  ) as { rows: Array<Record<string, unknown>> };
  for (const band of ["20-24", "25-29", "30-34", "35-39"]) {
    assert.ok(
      hospAge.rows.some((r) => r.age_band === band),
      `consumer contract broken: missing t1d-hospitalizations-by-age band ${band}`
    );
  }
  for (const field of ["year", "age_band", "total_cases", "urgent_cases"]) {
    assert.ok(
      field in hospAge.rows[0]!,
      `consumer contract broken: missing t1d-hospitalizations-by-age.${field}`
    );
  }

  const pedBands = JSON.parse(
    await readFile(path.join(outDir, "t1d-ndr-pediatric-age-bands.json"), "utf8")
  ) as { rows: Array<Record<string, unknown>> };
  for (const band of ["0-4", "5-9", "10-14", "15-19"]) {
    assert.ok(
      pedBands.rows.some((r) => r.sex === "all" && r.age_band === band),
      `consumer contract broken: missing t1d-ndr-pediatric-age-bands ${band}`
    );
  }
  for (const field of [
    "year",
    "age_band",
    "sex",
    "suppression_flag",
    "patients",
    "with_pump",
    "with_any_sensor",
  ]) {
    assert.ok(
      field in pedBands.rows[0]!,
      `consumer contract broken: missing t1d-ndr-pediatric-age-bands.${field}`
    );
  }

  const quarterly = JSON.parse(
    await readFile(path.join(outDir, "t1d-devices-quarterly.json"), "utf8")
  ) as { maxQuarterByYear: Record<string, number>; rows: Array<Record<string, unknown>> };
  assert.ok(
    quarterly.maxQuarterByYear && Object.keys(quarterly.maxQuarterByYear).length > 0,
    "consumer contract broken: missing t1d-devices-quarterly.maxQuarterByYear"
  );
  for (const field of ["year", "quarter", "vzp_code"]) {
    assert.ok(
      field in quarterly.rows[0]!,
      `consumer contract broken: missing t1d-devices-quarterly.${field}`
    );
  }

  const vzpFull = JSON.parse(
    await readFile(path.join(outDir, "vzp-diabetes-devices.json"), "utf8")
  ) as { rows: Array<Record<string, unknown>> };
  for (const field of [
    "vzp_code",
    "category",
    "reimbursement_group",
    "period_months",
    "prescription_limit",
    "approval_flag",
    "reimbursement_czk",
    "quantity_limit",
  ]) {
    assert.ok(
      field in vzpFull.rows[0]!,
      `consumer contract broken: missing vzp-diabetes-devices.${field}`
    );
  }

  const procsAll = JSON.parse(
    await readFile(path.join(outDir, "t1d-procedures-e10.json"), "utf8")
  ) as { rows: Array<Record<string, unknown>> };
  assert.ok(
    "suppression_flag" in procsAll.rows[0]!,
    "consumer contract broken: missing t1d-procedures-e10.suppression_flag"
  );

  const vzpDiff = JSON.parse(
    await readFile(path.join(outDir, "vzp-monthly-diff.json"), "utf8")
  ) as {
    previous?: { version?: unknown };
    current?: { version?: unknown };
    counts?: Record<string, unknown>;
    added?: unknown[];
    removed?: unknown[];
    changed?: unknown[];
  };
  assert.equal(typeof vzpDiff.previous?.version, "number");
  assert.equal(typeof vzpDiff.current?.version, "number");
  assert.ok(
    vzpDiff.counts &&
      Array.isArray(vzpDiff.added) &&
      Array.isArray(vzpDiff.removed) &&
      Array.isArray(vzpDiff.changed)
  );

  const vzpChangelog = JSON.parse(
    await readFile(path.join(outDir, "vzp-reimbursement-changelog.json"), "utf8")
  ) as { source?: string; rows: Array<Record<string, unknown>> };
  assert.ok(vzpChangelog.source && vzpChangelog.rows.length >= 1);
  for (const field of [
    "previous_version",
    "current_version",
    "change_type",
    "vzp_code",
    "category",
    "changed_field",
  ]) {
    assert.ok(
      field in vzpChangelog.rows[0]!,
      `consumer contract broken: missing vzp-reimbursement-changelog.${field}`
    );
  }
});
