/**
 * Rejection-path tests for src/contracts.ts: every superRefine invariant gets one case that breaks it.
 * Fixtures are synthetic, the counts are not real data.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { z } from "zod";
import {
  assertMinimumRows,
  assertRequiredHeaders,
  NdrAgeSexTechRowSchema,
  NdrDistrictRowSchema,
  NdrTransitionRowSchema,
  NdrYearRowSchema,
  NdrYouthOnsetRowSchema,
  DiabetesTypeOverviewRowSchema,
  RawManifestEntrySchema,
  SourceSpecSchema,
  SourcesCatalogSchema,
  VzpDeviceRowSchema,
} from "../../src/contracts.ts";

type Case = [name: string, patch: Record<string, unknown>, expected: RegExp];

/** Registers one test per case: the base must parse, each patched copy must fail with its message. */
function guard(label: string, schema: z.ZodType, base: Record<string, unknown>, cases: Case[]) {
  test(`${label}: synthetic base fixture is valid`, () => {
    assert.equal(schema.safeParse(base).success, true);
  });
  for (const [name, patch, expected] of cases) {
    test(`${label}: rejects ${name}`, () => {
      const result = schema.safeParse({ ...base, ...patch });
      assert.equal(result.success, false);
      const messages = result.error!.issues.map((i) => i.message);
      assert.ok(
        messages.some((m) => expected.test(m)),
        `expected ${expected}, got ${JSON.stringify(messages)}`
      );
    });
  }
}

const SHA = "a".repeat(64);
const GOOD_URL =
  "https://datanzis.uzis.gov.cz/data/NR-04-NRHZS/NR-04-82/Otevrena-data-NR-04-82.csv.gz";

const sourceBase = {
  id: "synthetic-source",
  name: "Synthetic source",
  publisher: "Synthetic publisher",
  license: "Open",
  format: "csv.gz",
  cadence: "yearly",
  url: GOOD_URL,
  t1dFilter: "all rows",
};

guard("SourceSpecSchema", SourceSpecSchema, sourceBase, [
  ["a host outside the allowlist", { url: "https://example.com/file.csv" }, /allowed|povolen/i],
  ["a plain http url", { url: "http://datanzis.uzis.gov.cz/x.csv" }, /https/i],
  ["a non-standard port", { metadataUrl: "https://datanzis.uzis.gov.cz:8443/x" }, /port/i],
  ["a non-https licenseUrl", { licenseUrl: "http://example.com/license" }, /https/i],
  ["a bad sha256", { sha256: "XYZ" }, /pattern|invalid/i],
  ["an unknown fetchPolicy", { fetchPolicy: "weekly" }, /invalid/i],
  ["a firstYear before 2000", { firstYear: 1999 }, /2000|too small/i],
  ["downloadTimeoutMs below 10000", { downloadTimeoutMs: 5000 }, /10000|too small/i],
  ["downloadTimeoutMs above 1800000", { downloadTimeoutMs: 3_600_000 }, /1800000|too big/i],
  ["a non-integer downloadTimeoutMs", { downloadTimeoutMs: 1.5 }, /integer|invalid/i],
]);

test("SourceSpecSchema: accepts downloadTimeoutMs 600000 and the bounds", () => {
  for (const ms of [600_000, 10_000, 1_800_000]) {
    assert.equal(
      SourceSpecSchema.safeParse({ ...sourceBase, downloadTimeoutMs: ms }).success,
      true
    );
  }
});

test("SourceSpecSchema: accepts the optional fields when present", () => {
  const full = {
    ...sourceBase,
    licenseUrl: "https://example.com/license",
    landingPageUrl: "https://example.com/landing",
    fetchPolicy: "yearly",
    sha256: SHA,
    metadataUrl: GOOD_URL,
    methodologyPdf: "https://example.com/m.pdf",
    indexUrl: GOOD_URL,
    archiveIndexUrl: GOOD_URL,
    firstYear: 2018,
  };
  assert.equal(SourceSpecSchema.safeParse(full).success, true);
});

test("SourcesCatalogSchema: rejects duplicate source ids", () => {
  const ok = { version: "1.0.0", updated: "2026-12-01", sources: [sourceBase] };
  assert.equal(SourcesCatalogSchema.safeParse(ok).success, true);
  const dup = { ...ok, sources: [sourceBase, { ...sourceBase }] };
  const result = SourcesCatalogSchema.safeParse(dup);
  assert.equal(result.success, false);
  assert.match(result.error!.issues[0]!.message, /Duplicate source id/);
});

const manifestBase = {
  sourceId: "synthetic-source",
  name: "Synthetic",
  publisher: "Synthetic",
  license: "Open",
  filename: "file-2024.csv.gz",
  url: GOOD_URL,
  finalUrl: GOOD_URL,
  bytes: 1024,
  sha256: SHA,
  lastModified: null,
  etag: null,
  fetchedAt: "2026-12-01T10:00:00Z",
};

guard("RawManifestEntrySchema", RawManifestEntrySchema, manifestBase, [
  ["a path separator in filename", { filename: "a/b.csv" }, /path separators/],
  ["a dot-dot in filename", { filename: "a..b.csv" }, /path traversal/],
  ["a bare dot-dot filename", { filename: ".." }, /path traversal/],
  ["a single-dot filename", { filename: "." }, /path traversal/],
  ["a final url outside the allowlist", { finalUrl: "https://example.com/x" }, /allowed|povolen/i],
  ["zero bytes", { bytes: 0 }, /too small|>0/i],
  ["a non-iso fetchedAt", { fetchedAt: "yesterday" }, /datetime|invalid/i],
]);

const vzpBase = {
  vzp_code: "1234567",
  group_code: "G1",
  reimbursement_group: null,
  name: "Synthetic device",
  supplement: null,
  manufacturer: null,
  manufacturer_name: null,
  distributor: null,
  prescription_limit: null,
  prescription_limit_tier2: null,
  approval_flag: null,
  unit: null,
  pack_size: 1,
  pack_type: null,
  max_price_czk: 100,
  reimbursement_czk: 80,
  reimbursement_tier2_czk: null,
  max_copay_czk: 20,
  unit_reimbursement_czk: null,
  unit_max_copay_czk: null,
  quantity_limit: null,
  period_months: null,
  effective_date: null,
  previous_code: null,
  annual_uhs_limit_czk: null,
  category: "test_strips",
};

guard("VzpDeviceRowSchema", VzpDeviceRowSchema, vzpBase, [
  ["a copay with zero reimbursement", { reimbursement_czk: 0 }, /max_copay_czk must be null/],
  [
    "an annual limit on a signal code",
    { category: "cgm_signal_code", annual_uhs_limit_czk: 5000 },
    /signal code must not carry/,
  ],
  ["a short vzp_code", { vzp_code: "123" }, /pattern|invalid/i],
  ["an unknown category", { category: "other" }, /invalid/i],
]);

const yearBase = {
  year: 2024,
  cohort: "all_dm",
  patients: 100,
  with_insulin: 80,
  with_pump: 10,
  with_cgm: 10,
  with_fgm: 10,
  with_any_sensor: 20,
  deaths_in_year: 0,
  pct_pump: 10,
  pct_any_sensor: 20,
};

guard("NdrYearRowSchema", NdrYearRowSchema, yearBase, [
  ["a small cell of 3", { with_pump: 3 }, /Small cell/],
  ["a percentage above 100", { pct_pump: 101 }, /too big|100/i],
  ["an unknown cohort", { cohort: "everyone" }, /invalid/i],
]);

const transitionBase = {
  age: 18,
  sex: "all",
  window: "2018-2019",
  patient_years: 100,
  with_pump: 40,
  with_any_sensor: 50,
  pct_pump: 40,
  pct_any_sensor: 50,
  eligible_next_year: 100,
  observed_next_year: 90,
  care_gap_next_year: 10,
  care_gap_pct: 10,
  sensor_dropped_next_year_pct: null,
};

guard("NdrTransitionRowSchema", NdrTransitionRowSchema, transitionBase, [
  [
    "a 1..4 gap between patient_years and eligible",
    { eligible_next_year: 97, observed_next_year: 90, care_gap_next_year: 7 },
    /exposes 1\.\.4 deaths/,
  ],
  [
    "care_gap_pct with a suppressed care gap",
    { care_gap_next_year: null },
    /care_gap_pct must be null/,
  ],
  [
    "care_gap_pct with a suppressed eligible count",
    { eligible_next_year: null },
    /care_gap_pct must be null/,
  ],
  ["observed + gap not equal to eligible", { observed_next_year: 80 }, /must equal eligible/],
  ["an unknown extra key", { extra: 1 }, /unrecognized/i],
]);

const districtBase = {
  year: 2024,
  region_code: "CZ010",
  region_name: "Synthetic region",
  district_code: "CZ0100",
  district_name: "Synthetic district",
  cohort: "insulin_only_all",
  suppression_flag: "none",
  patients: 100,
  with_pump: 50,
  with_any_sensor: 60,
  pct_pump: 50,
  pct_any_sensor: 60,
};
const nulled = { patients: null, with_pump: null, with_any_sensor: null };

guard("NdrDistrictRowSchema", NdrDistrictRowSchema, districtBase, [
  ["a district outside its region", { district_code: "CZ0200" }, /must start with region_code/],
  [
    "a primary row that keeps a metric",
    { suppression_flag: "primary", ...nulled, pct_pump: null, pct_any_sensor: 60 },
    /primary suppressed row must null/,
  ],
  [
    "a secondary row with nothing nulled",
    { suppression_flag: "secondary" },
    /secondary suppressed/,
  ],
  [
    "derived values under a null patients count",
    { patients: null, suppression_flag: "partial" },
    /when patients is null/,
  ],
  ["a with_pump complement of 2", { with_pump: 98 }, /complementary cell patients - with_pump = 2/],
  [
    "a with_any_sensor complement of 4",
    { with_any_sensor: 96 },
    /complementary cell patients - with_any_sensor = 4/,
  ],
]);

test("NdrDistrictRowSchema: accepts valid primary, secondary and null-metric rows", () => {
  const primary = {
    ...districtBase,
    suppression_flag: "primary",
    ...nulled,
    pct_pump: null,
    pct_any_sensor: null,
  };
  const secondary = {
    ...districtBase,
    suppression_flag: "secondary",
    with_pump: null,
    pct_pump: null,
  };
  const nullMetric = { ...districtBase, with_any_sensor: null, pct_any_sensor: null };
  for (const row of [primary, secondary, nullMetric]) {
    assert.equal(NdrDistrictRowSchema.safeParse(row).success, true);
  }
});

const ageSexBase = {
  year: 2024,
  age_band: "0-19",
  sex: "all",
  suppression_flag: "none",
  patients: 100,
  with_cgm: 50,
  with_fgm: 20,
  with_any_sensor: 70,
  with_pump: 50,
  with_pump_and_cgm: 20,
  pct_cgm: 50,
  pct_fgm: 20,
  pct_any_sensor: 70,
  pct_pump: 50,
  pct_pump_and_cgm: 20,
  pct_cgm_among_pump: null,
};

guard("NdrAgeSexTechRowSchema", NdrAgeSexTechRowSchema, ageSexBase, [
  ["metrics under a null patients count", { patients: null }, /when patients is null/],
  ["a with_cgm complement of 3", { with_cgm: 97 }, /patients - with_cgm = 3/],
  ["a with_fgm complement of 1", { with_fgm: 99 }, /patients - with_fgm = 1/],
  ["a with_any_sensor complement of 2", { with_any_sensor: 98 }, /with_any_sensor = 2/],
  ["a with_pump complement of 4", { with_pump: 96 }, /patients - with_pump = 4/],
  ["a with_pump_and_cgm complement of 2", { with_pump_and_cgm: 98 }, /with_pump_and_cgm = 2/],
  [
    "pct_cgm_among_pump without pump_and_cgm",
    { with_pump_and_cgm: null, pct_cgm_among_pump: 40 },
    /pct_cgm_among_pump must be null/,
  ],
  [
    "pct_cgm_among_pump with zero pumps",
    { with_pump: 0, with_pump_and_cgm: 0, pct_cgm_among_pump: 40 },
    /pct_cgm_among_pump must be null/,
  ],
  ["a year before 2018", { year: 2017 }, /too small|2018/i],
]);

const onsetBase = {
  year: 2024,
  suppression_flag: "none",
  new_patients: 100,
  with_sensor_y0: 50,
  with_cgm_y0: 40,
  with_fgm_y0: 10,
  with_pump_y0: 20,
  with_pump_and_cgm_y0: 10,
  pct_sensor_y0: 50,
  pct_cgm_y0: 40,
  pct_pump_y0: 20,
  pct_pump_and_cgm_y0: 10,
  observed_y1: 90,
  pct_sensor_y1: 55,
  pct_pump_y1: 25,
  pct_pump_and_cgm_y1: 12,
};

guard("NdrYouthOnsetRowSchema", NdrYouthOnsetRowSchema, onsetBase, [
  ["an attrition of 3", { observed_y1: 97 }, /exposes 1\.\.4 attrition/],
  ["Y+1 percentages without observed_y1", { observed_y1: null }, /Y\+1 percentages must be null/],
]);

const overviewBase = {
  year: 2024,
  icd10_code: "E10",
  type_label_cs: "Synthetic",
  suppression_flag: "none",
  outpatient_diab_patients_13022: 100,
  outpatient_complex_patients_13021: 50,
  pump_care_patients_13081: 20,
  hba1c_lab_patients_81449: 80,
  hospitalizations_total: 100,
  hospitalizations_urgent: 50,
  hospitalizations_urgent_pct: 50,
};

guard("DiabetesTypeOverviewRowSchema", DiabetesTypeOverviewRowSchema, overviewBase, [
  ["a non-urgent complement of 3", { hospitalizations_urgent: 97 }, /non-urgent hospitalizations/],
  [
    "a pct with a suppressed total",
    { hospitalizations_total: null },
    /hospitalizations_urgent_pct must be null/,
  ],
  [
    "a pct with a suppressed urgent count",
    { hospitalizations_urgent: null },
    /hospitalizations_urgent_pct must be null/,
  ],
]);

test("assertRequiredHeaders: passes with a plain name or any alias, names the missing ones", () => {
  const headers = new Map([
    ["a", 0],
    ["b2", 1],
  ]);
  assert.doesNotThrow(() => assertRequiredHeaders(headers, ["a", ["b1", "b2"]], "DS"));
  assert.throws(
    () => assertRequiredHeaders(headers, ["c", ["d1", "d2"]], "DS"),
    /\[DS\].*c, d1\|d2.*\[a, b2\]/
  );
});

test("assertMinimumRows: throws only below the minimum", () => {
  assert.doesNotThrow(() => assertMinimumRows(10, 10, "DS"));
  assert.throws(() => assertMinimumRows(9, 10, "DS"), /\[DS\].*9 < 10/);
});
