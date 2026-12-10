/**
 * Rejection-path tests for src/contracts-extended.ts: every superRefine invariant gets one case that
 * breaks it. Fixtures are synthetic, the counts are not real data.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { z } from "zod";
import {
  CdsRegionNetworkRowSchema,
  ClinicSiteRowSchema,
  DevicePrescribingRegionRowSchema,
  DevicePrescribingSiteTypeRowSchema,
  DistrictClinicSummarySchema,
  HospE10SubcodeRowSchema,
  HospPregnancyO24RowSchema,
  NdrStrictInsulinOnlyRowSchema,
  NdrTransitionCohortRowSchema,
  SpecialtyPatientRowSchema,
} from "../../src/contracts-extended.ts";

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

function accepts(label: string, schema: z.ZodType, row: Record<string, unknown>) {
  test(`${label}: accepts a valid variant`, () => {
    assert.equal(schema.safeParse(row).success, true);
  });
}

const clinicSummaryBase = {
  region_code: "CZ010",
  region_name: "Synthetic region",
  district_code: "CZ0100",
  district_name: "Synthetic district",
  total_sites: 5,
  adult_diabetology_sites: 3,
  paediatric_diabetology_sites: 3,
  both_diabetology_sites: 1,
  has_registered_paediatric_specialty: true,
};

guard("DistrictClinicSummarySchema", DistrictClinicSummarySchema, clinicSummaryBase, [
  ["a district outside its region", { district_code: "CZ0200" }, /must start with region_code/],
  ["a total that does not add up", { total_sites: 6 }, /must equal total_sites/],
  [
    "a paediatric flag that drifted",
    { has_registered_paediatric_specialty: false },
    /flag drifted/,
  ],
]);

const cohortBase = {
  cohort_id: "cohort_2018_age14",
  entry_year: 2018,
  entry_age: 14,
  year: 2020,
  age: 16,
  sex: "all",
  suppression_flag: "none",
  baseline_patients: 100,
  observed_in_ndr: 90,
  pct_retained: 90,
  with_pump: 40,
  with_any_sensor: 50,
  pct_pump: 40,
  pct_any_sensor: 50,
  cgm_share_ci_low: 30,
  cgm_share_ci_high: 50,
};

guard("NdrTransitionCohortRowSchema", NdrTransitionCohortRowSchema, cohortBase, [
  ["a CI with low above high", { cgm_share_ci_low: 60 }, /CI low > high/],
  [
    "a CI under a suppressed sensor count",
    { with_any_sensor: null },
    /CI must be null when with_any_sensor is suppressed/,
  ],
  [
    "a CI high under a suppressed sensor count",
    { with_any_sensor: null, cgm_share_ci_low: null },
    /CI must be null/,
  ],
]);

const siteBase = {
  site_id: "S1",
  name: "Synthetic clinic",
  facility_type: "Synthetic type",
  facility_kind: "hospital",
  adult: true,
  paediatric: false,
  region_code: "CZ010",
  district_code: "CZ0100",
  municipality: "Synthetic town",
  street: null,
  postcode: null,
  lat: 50,
  lon: 14,
  phone: null,
  web: null,
};

guard("ClinicSiteRowSchema", ClinicSiteRowSchema, siteBase, [
  ["a site with neither adult nor paediatric", { adult: false }, /at least adult or paediatric/],
  ["a district outside its region", { district_code: "CZ0200" }, /must start with region_code/],
  ["a lat without lon", { lon: null }, /both present or both null/],
  ["a lon without lat", { lat: null }, /both present or both null/],
  ["a lat outside Czechia", { lat: 40 }, /too small|48/i],
]);
accepts("ClinicSiteRowSchema", ClinicSiteRowSchema, { ...siteBase, lat: null, lon: null });

const strictBase = {
  year: 2024,
  age_band: "all",
  sex: "all",
  suppression_flag: "none",
  patients: 50,
  all_dm_patients: 100,
  share_of_all_dm_pct: 50,
  insulin_only_patients: 80,
  prior_history_years: 0,
};

guard("NdrStrictInsulinOnlyRowSchema", NdrStrictInsulinOnlyRowSchema, strictBase, [
  [
    "nested counts that decrease",
    { patients: 90, share_of_all_dm_pct: 90 },
    /nested counts must not decrease/,
  ],
  ["a difference of 1..4", { insulin_only_patients: 52 }, /difference of 1\.\.4/],
  ["a wrong share", { share_of_all_dm_pct: 49 }, /share_of_all_dm_pct must equal/],
  ["a wrong flag", { suppression_flag: "partial" }, /suppression_flag must be none/],
]);
accepts("NdrStrictInsulinOnlyRowSchema (primary)", NdrStrictInsulinOnlyRowSchema, {
  ...strictBase,
  patients: null,
  share_of_all_dm_pct: null,
  suppression_flag: "primary",
});
accepts("NdrStrictInsulinOnlyRowSchema (partial)", NdrStrictInsulinOnlyRowSchema, {
  ...strictBase,
  insulin_only_patients: null,
  suppression_flag: "partial",
});
accepts("NdrStrictInsulinOnlyRowSchema (zero total)", NdrStrictInsulinOnlyRowSchema, {
  ...strictBase,
  patients: 0,
  insulin_only_patients: 0,
  all_dm_patients: 0,
  share_of_all_dm_pct: null,
});

const e10Base = {
  year: 2024,
  icd10_code: "E10.1",
  subcode_label_cs: "Synthetic",
  subcode_label_en: "Synthetic",
  suppression_flag: "none",
  total_cases: 100,
  share_of_year_pct: 10,
  youth_0_19_cases: 25,
  young_adult_20_39_cases: 25,
  adult_40_59_cases: 25,
  senior_60_plus_cases: 25,
  male_cases: 50,
  female_cases: 50,
  with_surgery_cases: 20,
};

guard("HospE10SubcodeRowSchema", HospE10SubcodeRowSchema, e10Base, [
  ["a share with a suppressed total", { total_cases: null }, /share_of_year_pct must be null/],
  ["an unknown-sex residual of 2", { female_cases: 48 }, /residual unknown sex/],
  ["a non-surgery complement of 3", { with_surgery_cases: 97 }, /non-surgery count/],
  ["a bad icd10 code", { icd10_code: "E11.1" }, /pattern|invalid/i],
]);

const prescribingBase = {
  year: 2024,
  provisional: false,
  months_covered: 12,
  device_category: "insulin_pump",
  age_group: "0-19",
  suppression_flag: "none",
  prescribing_sites: 5,
  person_months: 50,
  mean_monthly_persons: 4.2,
  quantity: 100,
  reimbursement_czk: 1000,
};
const hidden = {
  suppression_flag: "primary",
  prescribing_sites: null,
  person_months: null,
  mean_monthly_persons: null,
  quantity: null,
  reimbursement_czk: null,
};
const suppressionCases: Case[] = [
  [
    "a primary flag with visible measures",
    { suppression_flag: "primary" },
    /whole-row suppression/,
  ],
  ["a none flag with null person_months", { person_months: null }, /whole-row suppression/],
  ["a none flag with null quantity", { quantity: null }, /whole-row suppression/],
  ["a primary flag with visible quantity", { ...hidden, quantity: 5 }, /whole-row suppression/],
  ["fewer than 3 sites", { prescribing_sites: 2 }, /too small|3/i],
  ["an unknown extra key", { prescriber_ico: "123" }, /unrecognized/i],
];
const regionBase = { ...prescribingBase, region_code: "CZ010", region_name: "Synthetic region" };
guard(
  "DevicePrescribingRegionRowSchema",
  DevicePrescribingRegionRowSchema,
  regionBase,
  suppressionCases
);
accepts("DevicePrescribingRegionRowSchema", DevicePrescribingRegionRowSchema, {
  ...regionBase,
  ...hidden,
});
const siteTypeBase = { ...prescribingBase, site_type: "cds_centre" };
guard(
  "DevicePrescribingSiteTypeRowSchema",
  DevicePrescribingSiteTypeRowSchema,
  siteTypeBase,
  suppressionCases
);
accepts("DevicePrescribingSiteTypeRowSchema", DevicePrescribingSiteTypeRowSchema, {
  ...siteTypeBase,
  ...hidden,
});

const o24Base = {
  year: 2024,
  icd10_code: "O24.1",
  subcode_label_cs: "Synthetic",
  subcode_label_en: "Synthetic",
  suppression_flag: "none",
  total_cases: 100,
  share_of_year_pct: 5,
  under_30_cases: 40,
  age_30_plus_cases: 60,
  with_surgery_cases: 20,
  pct_surgery: 20,
};

guard("HospPregnancyO24RowSchema", HospPregnancyO24RowSchema, o24Base, [
  [
    "derived columns under a suppressed total",
    { total_cases: null },
    /all derived columns must be null/,
  ],
  ["a half-present age split", { age_30_plus_cases: null }, /both present or both null/],
  ["an age split that does not add up", { under_30_cases: 45 }, /must equal total_cases/],
  ["a non-surgery complement of 2", { with_surgery_cases: 98 }, /non-surgery count/],
  ["pct_surgery with suppressed surgery", { with_surgery_cases: null }, /pct_surgery must be null/],
  [
    "pct_surgery with a zero total",
    {
      total_cases: 0,
      share_of_year_pct: null,
      under_30_cases: 0,
      age_30_plus_cases: 0,
      with_surgery_cases: 0,
    },
    /pct_surgery must be null/,
  ],
]);

const cdsBase = {
  region_code: "CZ010",
  region_name: "Synthetic region",
  adult_centres: 3,
  paediatric_centres: 2,
  total_centres: 5,
  podiatry_sites: 1,
  education_sites: 1,
  psychology_sites: 4,
  psychology_paediatric_sites: 2,
  nutrition_sites: 1,
  institutional_network_sites: 1,
};

guard("CdsRegionNetworkRowSchema", CdsRegionNetworkRowSchema, cdsBase, [
  ["centres that do not add up", { total_centres: 6 }, /must equal total_centres/],
  [
    "more paediatric psychology sites than psychology sites",
    { psychology_paediatric_sites: 5 },
    /cannot exceed psychology_sites/,
  ],
]);

const specialtyBase = {
  year: 2024,
  specialty_code: "902",
  specialty_name_cs: "Synthetic",
  specialty_name_en: "Synthetic",
  specialty_group: "core_diabetes",
  suppression_flag: "none",
  unique_patients: 100,
};

guard("SpecialtyPatientRowSchema", SpecialtyPatientRowSchema, specialtyBase, [
  [
    "a primary flag with a visible count",
    { suppression_flag: "primary" },
    /must match unique_patients nullability/,
  ],
  ["a none flag with a null count", { unique_patients: null }, /must match unique_patients/],
]);
accepts("SpecialtyPatientRowSchema", SpecialtyPatientRowSchema, {
  ...specialtyBase,
  suppression_flag: "primary",
  unique_patients: null,
});
