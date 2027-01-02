// Extended Zod runtime contracts for clinics (district/site) and closed transition cohorts.
import { z } from "zod";
import { pctSchema, safeNonSmallCount, SuppressionFlagSchema } from "./contracts-shared.ts";

const siteCount = z.number().int().nonnegative();
export const MunicipalityClinicSummarySchema = z
  .strictObject({
    region_code: z.string().regex(/^CZ\d{3}$/),
    district_code: z.string().regex(/^CZ\d{3}[0-9A-Z]$/),
    municipality: z.string().min(1),
    total_sites: siteCount.min(1),
    adult_diabetology_sites: siteCount,
    paediatric_diabetology_sites: siteCount,
    listed_sites: siteCount,
    unlisted_sites: siteCount,
  })
  .refine((row) => row.district_code.startsWith(row.region_code), "district is not in the region")
  .refine((row) => row.listed_sites + row.unlisted_sites === row.total_sites, {
    message: "listed + unlisted must equal total_sites",
  });

export const DistrictClinicSummarySchema = z
  .strictObject({
    region_code: z.string().regex(/^CZ\d{3}$/),
    region_name: z.string().min(1),
    district_code: z.string().regex(/^CZ\d{3}[0-9A-Z]$/),
    district_name: z.string().min(1),
    total_sites: z.number().int().nonnegative(),
    adult_diabetology_sites: z.number().int().nonnegative(),
    paediatric_diabetology_sites: z.number().int().nonnegative(),
    both_diabetology_sites: z.number().int().nonnegative(),
    has_registered_paediatric_specialty: z.boolean(),
  })
  .superRefine((row, ctx) => {
    if (!row.district_code.startsWith(row.region_code)) {
      ctx.addIssue({
        code: "custom",
        message: `${row.district_code}: district_code must start with region_code ${row.region_code}`,
      });
    }
    if (
      row.adult_diabetology_sites +
        row.paediatric_diabetology_sites -
        row.both_diabetology_sites !==
      row.total_sites
    ) {
      ctx.addIssue({
        code: "custom",
        message: `${row.district_code}: adult + paediatric - both must equal total_sites`,
      });
    }
    if (row.has_registered_paediatric_specialty !== row.paediatric_diabetology_sites > 0) {
      ctx.addIssue({
        code: "custom",
        message: `${row.district_code}: has_registered_paediatric_specialty flag drifted from paediatric_diabetology_sites`,
      });
    }
  });

export const NdrTransitionCohortRowSchema = z
  .strictObject({
    cohort_id: z.enum(["cohort_2018_age14", "cohort_2018_age16"]),
    entry_year: z.number().int().min(2010).max(2100),
    entry_age: z.number().int().min(10).max(25),
    year: z.number().int().min(2010).max(2100),
    age: z.number().int().min(10).max(35),
    sex: z.enum(["all", "male", "female"]),
    suppression_flag: SuppressionFlagSchema,
    baseline_patients: safeNonSmallCount,
    observed_in_ndr: safeNonSmallCount,
    pct_retained: pctSchema.nullable(),
    with_pump: safeNonSmallCount,
    with_any_sensor: safeNonSmallCount,
    pct_pump: pctSchema.nullable(),
    pct_any_sensor: pctSchema.nullable(),
    cgm_share_ci_low: pctSchema.nullable(),
    cgm_share_ci_high: pctSchema.nullable(),
  })
  .superRefine((row, ctx) => {
    if (
      row.cgm_share_ci_low !== null &&
      row.cgm_share_ci_high !== null &&
      row.cgm_share_ci_low > row.cgm_share_ci_high
    ) {
      ctx.addIssue({
        code: "custom",
        message: `${row.cohort_id}/${row.year}/${row.sex}: CI low > high`,
      });
    }
    if (
      row.with_any_sensor === null &&
      (row.cgm_share_ci_low !== null || row.cgm_share_ci_high !== null)
    ) {
      ctx.addIssue({
        code: "custom",
        message: `${row.cohort_id}/${row.year}/${row.sex}: CI must be null when with_any_sensor is suppressed`,
      });
    }
  });

export const ClinicSiteRowSchema = z
  .strictObject({
    site_id: z.string().min(1),
    name: z.string().min(1),
    facility_type: z.string().min(1),
    facility_kind: z.enum(["hospital", "polyclinic", "practice"]),
    adult: z.boolean(),
    paediatric: z.boolean(),
    region_code: z.string().regex(/^CZ\d{3}$/),
    district_code: z.string().regex(/^CZ\d{3}[0-9A-Z]$/),
    municipality: z.string().min(1),
    street: z.string().nullable(),
    postcode: z.string().nullable(),
    lat: z.number().min(48.0).max(51.5).nullable(),
    lon: z.number().min(12.0).max(19.0).nullable(),
    phone: z.string().nullable(),
    web: z.string().nullable(),
  })
  .superRefine((row, ctx) => {
    if (!row.adult && !row.paediatric) {
      ctx.addIssue({
        code: "custom",
        message: `${row.site_id}: site must declare at least adult or paediatric diabetology`,
      });
    }
    if (!row.district_code.startsWith(row.region_code)) {
      ctx.addIssue({
        code: "custom",
        message: `${row.site_id}: district_code ${row.district_code} must start with region_code ${row.region_code}`,
      });
    }
    if ((row.lat === null) !== (row.lon === null)) {
      ctx.addIssue({
        code: "custom",
        message: `${row.site_id}: lat and lon must be either both present or both null`,
      });
    }
  });

export const InsulinProductAgeRowSchema = z.strictObject({
  year: z.number().int().min(2020).max(2100),
  max_quarter: z.number().int().min(1).max(4),
  provisional: z.boolean(),
  atc: z.string().regex(/^(A10A|H04AA01)/),
  substance_name: z.string().min(1),
  product_class: z.enum([
    "glucagon_nasal",
    "glucagon_injectable",
    "ultrarapid_bolus",
    "standard_rapid_bolus",
    "second_gen_basal",
    "first_gen_basal",
    "human_or_premix",
    "basal_glp1_combo",
  ]),
  medicine_name: z.string().min(1),
  age_group_code: z.number().int().nonnegative(),
  age_group: z.string().min(1),
  unique_patients_name_year: z.number().int().positive(),
});

export const HospE10SubcodeRowSchema = z
  .strictObject({
    year: z.number().int().min(2010).max(2100),
    icd10_code: z.string().regex(/^E10\.[0-9]$/),
    subcode_label_cs: z.string().min(1),
    subcode_label_en: z.string().min(1),
    suppression_flag: SuppressionFlagSchema,
    total_cases: safeNonSmallCount,
    share_of_year_pct: pctSchema.nullable(),
    youth_0_19_cases: safeNonSmallCount,
    young_adult_20_39_cases: safeNonSmallCount,
    adult_40_59_cases: safeNonSmallCount,
    senior_60_plus_cases: safeNonSmallCount,
    male_cases: safeNonSmallCount,
    female_cases: safeNonSmallCount,
    with_surgery_cases: safeNonSmallCount,
  })
  .superRefine((row, ctx) => {
    if (row.total_cases === null && row.share_of_year_pct !== null) {
      ctx.addIssue({
        code: "custom",
        message: `${row.year}/${row.icd10_code}: share_of_year_pct must be null when total_cases is suppressed`,
      });
    }
    if (
      row.total_cases !== null &&
      row.male_cases !== null &&
      row.female_cases !== null &&
      row.total_cases - row.male_cases - row.female_cases > 0 &&
      row.total_cases - row.male_cases - row.female_cases < 5
    ) {
      ctx.addIssue({
        code: "custom",
        message: `${row.year}/${row.icd10_code}: residual unknown sex in 1..4 must be suppressed`,
      });
    }
    if (
      row.total_cases !== null &&
      row.with_surgery_cases !== null &&
      row.total_cases - row.with_surgery_cases > 0 &&
      row.total_cases - row.with_surgery_cases < 5
    ) {
      ctx.addIssue({
        code: "custom",
        message: `${row.year}/${row.icd10_code}: complementary non-surgery count in 1..4 must be suppressed`,
      });
    }
  });

export const DeviceInsurerRowSchema = z.strictObject({
  year: z.number().int().min(2015).max(2100),
  max_month: z.number().int().min(1).max(12),
  provisional: z.boolean(),
  insurer_code: z.enum(["111", "201", "205", "207", "209", "211", "213"]),
  insurer_name: z.string().min(1),
  category: z.enum([
    "cgm_sensor",
    "cgm_transmitter_receiver",
    "insulin_pump",
    "pump_consumables",
    "test_strips",
    "glucometer",
    "pens_needles_lancets",
    "non_group05_e10",
    "other_diabetes",
  ]),
  category_label_cs: z.string().min(1),
  packages: z.number().nonnegative(),
  reimbursement_czk: z.number().nonnegative(),
  insurer_share_of_category_czk_pct: pctSchema,
});

export const InsulinInsurerRowSchema = DeviceInsurerRowSchema.pick({
  year: true,
  max_month: true,
  provisional: true,
  insurer_code: true,
  insurer_name: true,
  packages: true,
  reimbursement_czk: true,
}).extend({
  // `other_insulin` is left out on purpose: a new ATC group must stop the build and get a name.
  insulin_group: z.enum([
    "fast_bolus",
    "intermediate",
    "premix",
    "long_basal",
    "basal_glp1_combo",
    "inhaled",
    "glucagon",
  ]),
  insurer_share_of_group_czk_pct: pctSchema,
});

// NR-04-68 prescribing rows: strict objects, so a prescriber identifier (IČP, IČZ, IČO) or a site
// name can never slip into the published tables; a published row always rests on >= 3 providers, hence >= 3 sites.
const prescribingRowBase = {
  year: z.number().int().min(2015).max(2100),
  provisional: z.boolean(),
  months_covered: z.number().int().min(1).max(12),
  device_category: z.enum([
    "insulin_pump",
    "pump_consumables",
    "cgm_sensor",
    "cgm_transmitter_receiver",
  ]),
  age_group: z.enum(["0-19", "20+"]),
  suppression_flag: z.enum(["none", "primary"]),
  prescribing_sites: z.number().int().min(3).nullable(),
  person_months: z.number().int().min(5).nullable(),
  mean_monthly_persons: z.number().nonnegative().nullable(),
  quantity: z.number().int().nonnegative().nullable(),
  reimbursement_czk: z.number().int().nonnegative().nullable(),
};

function checkPrescribingSuppression(
  row: { suppression_flag: string; person_months: number | null; quantity: number | null },
  ctx: z.RefinementCtx
): void {
  const hidden = row.suppression_flag === "primary";
  if (hidden !== (row.person_months === null) || hidden !== (row.quantity === null)) {
    ctx.addIssue({
      code: "custom",
      message: "suppression_flag must match nulled measures (whole-row suppression)",
    });
  }
}

export const DevicePrescribingRegionRowSchema = z
  .strictObject({
    ...prescribingRowBase,
    region_code: z.string().regex(/^(CZ0\d{2}|multi|unknown)$/),
    region_name: z.string().min(1),
  })
  .superRefine(checkPrescribingSuppression);

export const DevicePrescribingSiteTypeRowSchema = z
  .strictObject({
    ...prescribingRowBase,
    site_type: z.enum(["cds_centre", "diabetology", "paediatrics", "other"]),
  })
  .superRefine(checkPrescribingSuppression);

/** `t1d-ndr-device-persistence`: people without a reimbursed device among those followed. */
export const NdrDevicePersistenceRowSchema = z
  .strictObject({
    device: z.enum(["pump", "sensor"]),
    start_years: z.string().regex(/^\d{4}-\d{4}$/),
    years_since_start: z.number().int().min(1).max(3),
    age_band: z.enum(["all", "0-19", "20-39", "40+"]),
    sex: z.enum(["all", "male", "female"]),
    suppression_flag: z.enum(["none", "partial"]),
    followed_patients: safeNonSmallCount,
    without_device: safeNonSmallCount,
    pct_without_device: pctSchema.nullable(),
    pct_without_device_ci_low: pctSchema.nullable(),
    pct_without_device_ci_high: pctSchema.nullable(),
  })
  .superRefine((row, ctx) => {
    const issue = (message: string) =>
      ctx.addIssue({ code: "custom", message: `${row.device}/${row.start_years}: ${message}` });
    const { followed_patients: all, without_device: part, pct_without_device: share } = row;
    if (all !== null && part !== null) {
      const rest = all - part;
      if (rest < 0 || (rest > 0 && rest < 5)) issue("people with the device must be 0 or >= 5");
    }
    const hidden = part === null;
    const shares = [share, row.pct_without_device_ci_low, row.pct_without_device_ci_high];
    if (shares.some((v) => (v === null) !== hidden)) issue("share must be hidden with its count");
    if (hidden !== (row.suppression_flag === "partial")) issue("suppression_flag does not match");
  });

/**
 * `t1d-ndr-strict-insulin-only`: three nested counts per `(year, age_band, sex)`. Guards the
 * nesting, differences 1-4 between published counts, the share and the opaque suppression flag.
 */
export const NdrStrictInsulinOnlyRowSchema = z
  .strictObject({
    year: z.number().int().min(2010).max(2100),
    age_band: z.enum(["all", "0-19", "20-39", "40-59", "60+"]),
    sex: z.enum(["all", "male", "female"]),
    suppression_flag: z.enum(["none", "partial", "primary"]),
    patients: safeNonSmallCount,
    all_dm_patients: safeNonSmallCount,
    share_of_all_dm_pct: pctSchema.nullable(),
    insulin_only_patients: safeNonSmallCount,
    prior_history_years: z.number().int().nonnegative(),
  })
  .superRefine((row, ctx) => {
    const tag = `${row.year}/${row.age_band}/${row.sex}`;
    const chain = [row.patients, row.insulin_only_patients, row.all_dm_patients];
    for (let inner = 0; inner < chain.length; inner++) {
      for (let outer = inner + 1; outer < chain.length; outer++) {
        const a = chain[inner];
        const b = chain[outer];
        if (a == null || b == null) continue;
        if (a > b || (b - a > 0 && b - a < 5)) {
          ctx.addIssue({
            code: "custom",
            message: `${tag}: nested counts must not decrease and a difference of 1..4 must be suppressed`,
          });
        }
      }
    }
    const shareExpected =
      row.patients === null || row.all_dm_patients === null || row.all_dm_patients === 0
        ? null
        : Math.round((row.patients * 10000) / row.all_dm_patients) / 100;
    if (row.share_of_all_dm_pct !== shareExpected) {
      ctx.addIssue({
        code: "custom",
        message: `${tag}: share_of_all_dm_pct must equal patients / all_dm_patients or be null with them`,
      });
    }
    const flagExpected =
      row.patients === null
        ? "primary"
        : row.insulin_only_patients === null || row.all_dm_patients === null
          ? "partial"
          : "none";
    if (row.suppression_flag !== flagExpected) {
      ctx.addIssue({ code: "custom", message: `${tag}: suppression_flag must be ${flagExpected}` });
    }
  });

export const HospPregnancyO24RowSchema = z
  .strictObject({
    year: z.number().int().min(2010).max(2100),
    icd10_code: z.enum(["O24.0", "O24.1", "O24.2", "O24.3", "O24.4", "O24.9"]),
    subcode_label_cs: z.string().min(1),
    subcode_label_en: z.string().min(1),
    suppression_flag: SuppressionFlagSchema,
    total_cases: safeNonSmallCount,
    share_of_year_pct: pctSchema.nullable(),
    under_30_cases: safeNonSmallCount,
    age_30_plus_cases: safeNonSmallCount,
    with_surgery_cases: safeNonSmallCount,
    pct_surgery: pctSchema.nullable(),
  })
  .superRefine((row, ctx) => {
    const tag = `${row.year}/${row.icd10_code}`;
    if (
      row.total_cases === null &&
      (row.share_of_year_pct !== null ||
        row.under_30_cases !== null ||
        row.age_30_plus_cases !== null ||
        row.with_surgery_cases !== null ||
        row.pct_surgery !== null)
    ) {
      ctx.addIssue({
        code: "custom",
        message: `${tag}: all derived columns must be null when total_cases is suppressed`,
      });
    }
    if ((row.under_30_cases === null) !== (row.age_30_plus_cases === null)) {
      ctx.addIssue({
        code: "custom",
        message: `${tag}: two-way maternal age split must be both present or both null`,
      });
    }
    if (
      row.total_cases !== null &&
      row.under_30_cases !== null &&
      row.age_30_plus_cases !== null &&
      row.under_30_cases + row.age_30_plus_cases !== row.total_cases
    ) {
      ctx.addIssue({
        code: "custom",
        message: `${tag}: under_30_cases + age_30_plus_cases must equal total_cases`,
      });
    }
    if (
      row.total_cases !== null &&
      row.with_surgery_cases !== null &&
      row.total_cases - row.with_surgery_cases > 0 &&
      row.total_cases - row.with_surgery_cases < 5
    ) {
      ctx.addIssue({
        code: "custom",
        message: `${tag}: complementary non-surgery count in 1..4 must be suppressed`,
      });
    }
    if ((row.with_surgery_cases === null || row.total_cases === 0) && row.pct_surgery !== null) {
      ctx.addIssue({
        code: "custom",
        message: `${tag}: pct_surgery must be null when surgery is suppressed or total_cases is 0`,
      });
    }
  });

export const CdsRegionNetworkRowSchema = z
  .strictObject({
    region_code: z.string().regex(/^CZ0\d{2}$/),
    region_name: z.string().min(1),
    adult_centres: z.number().int().nonnegative(),
    paediatric_centres: z.number().int().nonnegative(),
    total_centres: z.number().int().nonnegative(),
    podiatry_sites: z.number().int().nonnegative(),
    education_sites: z.number().int().nonnegative(),
    psychology_sites: z.number().int().nonnegative(),
    psychology_paediatric_sites: z.number().int().nonnegative(),
    nutrition_sites: z.number().int().nonnegative(),
    institutional_network_sites: z.number().int().nonnegative(),
  })
  .superRefine((row, ctx) => {
    if (row.adult_centres + row.paediatric_centres !== row.total_centres) {
      ctx.addIssue({
        code: "custom",
        message: `${row.region_code}: adult_centres + paediatric_centres must equal total_centres`,
      });
    }
    if (row.psychology_paediatric_sites > row.psychology_sites) {
      ctx.addIssue({
        code: "custom",
        message: `${row.region_code}: psychology_paediatric_sites cannot exceed psychology_sites`,
      });
    }
  });

export const SpecialtyPatientRowSchema = z
  .strictObject({
    year: z.number().int().min(2010).max(2100),
    specialty_code: z.string().regex(/^[0-9A-Z]{3}$/),
    specialty_name_cs: z.string().min(1),
    specialty_name_en: z.string().min(1),
    specialty_group: z.enum([
      "core_diabetes",
      "primary_care",
      "screening_complications",
      "multidisciplinary",
      "inpatient_acute",
      "diagnostics_nursing",
    ]),
    suppression_flag: z.enum(["none", "primary"]),
    unique_patients: safeNonSmallCount,
  })
  .superRefine((row, ctx) => {
    const hidden = row.suppression_flag === "primary";
    if (hidden !== (row.unique_patients === null)) {
      ctx.addIssue({
        code: "custom",
        message: `${row.year}/${row.specialty_code}: suppression_flag must match unique_patients nullability`,
      });
    }
  });
