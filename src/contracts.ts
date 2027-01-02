// Runtime Zod contracts & fail-fast schema guards for all external I/O boundaries.
// Ensures upstream UZIS/VZP header renames, malformed JSON, or broken SDC invariants
// fail loudly instead of silently publishing zeroed or corrupted datasets.
import { z } from "zod";
import { pctSchema, safeNonSmallCount, SuppressionFlagSchema } from "./contracts-shared.ts";
import { assertAllowedUrl } from "./safe-fetch.ts";

const allowedHttpsUrlSchema = z
  .url()
  .startsWith("https://")
  .superRefine((val, ctx) => {
    try {
      assertAllowedUrl(val);
    } catch (err) {
      ctx.addIssue({
        code: "custom",
        message: err instanceof Error ? err.message : `URL outside allowlist: ${val}`,
      });
    }
  });

const httpsUrlSchema = z.url().startsWith("https://");

export const DeviceCategorySchema = z.enum([
  "cgm_sensor",
  "cgm_transmitter_receiver",
  "cgm_signal_code",
  "insulin_pump",
  "pump_consumables",
  "test_strips",
  "glucometer",
  "pens_needles_lancets",
  "non_diabetes_infusion",
  "non_group05_e10",
  "other_diabetes",
]);

export const FetchPolicySchema = z.enum(["immutable", "yearly", "quarterly", "monthly"]);

export const SourceSpecSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  publisher: z.string().min(1),
  license: z.string().min(1),
  licenseUrl: httpsUrlSchema.optional(),
  landingPageUrl: httpsUrlSchema.optional(),
  format: z.string().min(1),
  cadence: z.string().min(1),
  fetchPolicy: FetchPolicySchema.optional(),
  sha256: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .optional(),
  url: allowedHttpsUrlSchema,
  metadataUrl: allowedHttpsUrlSchema.optional(),
  methodologyPdf: httpsUrlSchema.optional(),
  indexUrl: allowedHttpsUrlSchema.optional(),
  /** Yearly sources: `url` holds `{YYYY}`, expanded from this year to the current one. */
  firstYear: z.number().int().min(2000).optional(),
  /**
   * Time limit for one downloaded file, in ms; the fetcher default is 3 minutes. Why: SÚKL serves
   * its 60 MB yearly files at about 0.6 MB/s to GitHub runners, so one slow file failed the
   * monthly full refresh (#263). Bounded so a typo cannot hold a runner for hours.
   */
  downloadTimeoutMs: z.number().int().min(10_000).max(1_800_000).optional(),
  archiveIndexUrl: allowedHttpsUrlSchema.optional(),
  t1dFilter: z.string().min(1),
});

export const SourcesCatalogSchema = z
  .object({
    version: z.string().min(1),
    updated: z.string().min(10),
    sources: z.array(SourceSpecSchema).min(1),
  })
  .superRefine((val, ctx) => {
    const seen = new Set<string>();
    for (const s of val.sources) {
      if (seen.has(s.id)) {
        ctx.addIssue({
          code: "custom",
          message: `Duplicate source id in sources.json: ${s.id}`,
        });
      }
      seen.add(s.id);
    }
  });

export const RawManifestEntrySchema = z.object({
  sourceId: z.string().min(1),
  name: z.string().min(1),
  publisher: z.string().min(1),
  license: z.string().min(1),
  filename: z
    .string()
    .regex(/^[A-Za-z0-9._-]+$/, "filename must not contain path separators")
    .refine((s) => s !== "." && s !== ".." && !s.includes(".."), "path traversal rejected"),
  url: allowedHttpsUrlSchema,
  finalUrl: allowedHttpsUrlSchema,
  bytes: z.number().int().positive(),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  lastModified: z.string().nullable(),
  etag: z.string().nullable(),
  fetchedAt: z.iso.datetime(),
});

export const RawManifestSchema = z.object({
  updatedAt: z.iso.datetime(),
  files: z.record(z.string(), RawManifestEntrySchema),
});

export const ProvenanceSchema = z.object({
  generatedAt: z.iso.datetime(),
  pipelineVersion: z.string().min(1).optional(),
  nodeVersion: z.string().min(1).optional(),
  license: z.string().min(1),
  methodology: z.string().min(1),
  coverage: z.record(z.string(), z.unknown()),
  sources: z.record(z.string(), RawManifestEntrySchema),
});

export const VzpDeviceRowSchema = z
  .object({
    vzp_code: z.string().regex(/^\d{7}$/),
    group_code: z.string().min(1),
    reimbursement_group: z.string().nullable(),
    name: z.string().min(1),
    supplement: z.string().nullable(),
    manufacturer: z.string().nullable(),
    manufacturer_name: z.string().nullable(),
    distributor: z.string().nullable(),
    prescription_limit: z.string().nullable(),
    prescription_limit_tier2: z.string().nullable(),
    approval_flag: z.string().nullable(),
    unit: z.string().nullable(),
    pack_size: z.number().int().positive().nullable(),
    pack_type: z.string().nullable(),
    max_price_czk: z.number().nonnegative().nullable(),
    reimbursement_czk: z.number().nonnegative().nullable(),
    reimbursement_tier2_czk: z.number().positive().nullable(),
    max_copay_czk: z.number().nonnegative().nullable(),
    unit_reimbursement_czk: z.number().positive().nullable(),
    unit_max_copay_czk: z.number().nonnegative().nullable(),
    quantity_limit: z.number().int().positive().nullable(),
    period_months: z.number().int().positive().nullable(),
    effective_date: z.string().nullable(),
    previous_code: z.string().nullable(),
    annual_uhs_limit_czk: z.number().positive().nullable(),
    category: DeviceCategorySchema,
  })
  .superRefine((row, ctx) => {
    if (row.reimbursement_czk === 0 && row.max_copay_czk !== null) {
      ctx.addIssue({
        code: "custom",
        message: `VZP ${row.vzp_code}: max_copay_czk must be null when reimbursement_czk is 0`,
      });
    }
    if (row.category === "cgm_signal_code" && row.annual_uhs_limit_czk !== null) {
      ctx.addIssue({
        code: "custom",
        message: `VZP ${row.vzp_code}: signal code must not carry an annual financial limit`,
      });
    }
  });

export const NdrYearRowSchema = z.object({
  year: z.number().int().min(2000).max(2100),
  cohort: z.enum([
    "youth_0_19_insulin_only",
    "youth_0_19",
    "insulin_only_0_39",
    "insulin_only_all",
    "all_dm",
  ]),
  patients: z.number().int().nonnegative(),
  with_insulin: z.number().int().nonnegative(),
  with_pump: safeNonSmallCount,
  with_cgm: safeNonSmallCount,
  with_fgm: safeNonSmallCount,
  with_any_sensor: safeNonSmallCount,
  deaths_in_year: safeNonSmallCount,
  pct_pump: pctSchema.nullable(),
  pct_any_sensor: pctSchema.nullable(),
});

export const NdrTransitionRowSchema = z
  .strictObject({
    age: z.number().int().min(14).max(25),
    sex: z.enum(["all", "male", "female"]),
    window: z.string().min(4),
    patient_years: z.number().int().positive(),
    with_pump: z.number().int().nonnegative(),
    with_any_sensor: z.number().int().nonnegative(),
    pct_pump: pctSchema,
    pct_any_sensor: pctSchema,
    eligible_next_year: z.number().int().nonnegative().nullable(),
    observed_next_year: z.number().int().nonnegative().nullable(),
    care_gap_next_year: safeNonSmallCount,
    care_gap_pct: pctSchema.nullable(),
    sensor_dropped_next_year_pct: pctSchema.nullable(),
  })
  .superRefine((row, ctx) => {
    if (
      row.eligible_next_year !== null &&
      row.patient_years - row.eligible_next_year > 0 &&
      row.patient_years - row.eligible_next_year < 5
    ) {
      ctx.addIssue({
        code: "custom",
        message: `age ${row.age} (${row.sex}): patient_years - eligible_next_year exposes 1..4 deaths`,
      });
    }
    if (
      (row.eligible_next_year === null || row.care_gap_next_year === null) &&
      row.care_gap_pct !== null
    ) {
      ctx.addIssue({
        code: "custom",
        message: `age ${row.age} (${row.sex}): care_gap_pct must be null when eligible_next_year or care_gap_next_year is suppressed`,
      });
    }
    if (
      row.eligible_next_year !== null &&
      row.observed_next_year !== null &&
      row.care_gap_next_year !== null &&
      row.observed_next_year + row.care_gap_next_year !== row.eligible_next_year
    ) {
      ctx.addIssue({
        code: "custom",
        message: `age ${row.age} (${row.sex}): observed + care_gap must equal eligible_next_year`,
      });
    }
  });

export const NdrDistrictRowSchema = z
  .strictObject({
    year: z.number().int().min(2000).max(2100),
    region_code: z.string().regex(/^CZ\d{3}$/),
    region_name: z.string().min(1),
    district_code: z.string().regex(/^CZ\d{3}[0-9A-Z]$/),
    district_name: z.string().min(1),
    cohort: z.enum(["youth_0_19_insulin_only", "insulin_only_all"]),
    suppression_flag: SuppressionFlagSchema,
    patients: safeNonSmallCount,
    with_pump: safeNonSmallCount,
    with_any_sensor: safeNonSmallCount,
    pct_pump: pctSchema.nullable(),
    pct_any_sensor: pctSchema.nullable(),
    pct_pump_ci_low: pctSchema.nullable().optional(),
    pct_pump_ci_high: pctSchema.nullable().optional(),
    cgm_share_ci_low: pctSchema.nullable().optional(),
    cgm_share_ci_high: pctSchema.nullable().optional(),
  })
  .superRefine((row, ctx) => {
    if (!row.district_code.startsWith(row.region_code)) {
      ctx.addIssue({
        code: "custom",
        message: `${row.district_code}: district_code must start with region_code ${row.region_code}`,
      });
    }
    if (
      row.suppression_flag === "primary" &&
      (row.patients !== null ||
        row.with_pump !== null ||
        row.with_any_sensor !== null ||
        row.pct_pump !== null ||
        row.pct_any_sensor !== null)
    ) {
      ctx.addIssue({
        code: "custom",
        message: `${row.district_code}: primary suppressed row must null patients and all metrics`,
      });
    }
    if (
      row.suppression_flag === "secondary" &&
      row.patients !== null &&
      row.with_pump !== null &&
      row.with_any_sensor !== null
    ) {
      ctx.addIssue({
        code: "custom",
        message: `${row.district_code}: secondary suppressed row must null patients or at least one metric`,
      });
    }
    if (
      row.patients === null &&
      (row.with_pump !== null ||
        row.with_any_sensor !== null ||
        row.pct_pump !== null ||
        row.pct_any_sensor !== null)
    ) {
      ctx.addIssue({
        code: "custom",
        message: `${row.district_code}: when patients is null, all derived counts and percentages must be null`,
      });
    }
    if (row.patients !== null) {
      for (const [label, val] of [
        ["with_pump", row.with_pump],
        ["with_any_sensor", row.with_any_sensor],
      ] as const) {
        if (val !== null) {
          const comp = row.patients - val;
          if (comp > 0 && comp < 5) {
            ctx.addIssue({
              code: "custom",
              message: `${row.district_code}: complementary cell patients - ${label} = ${comp} (1..4) must be suppressed`,
            });
          }
        }
      }
    }
  });

export const NdrAgeSexTechRowSchema = z
  .strictObject({
    year: z.number().int().min(2018).max(2100),
    age_band: z.enum(["0-19", "20-29", "30-39", "40-49", "50-59", "60+"]),
    sex: z.enum(["all", "male", "female"]),
    suppression_flag: SuppressionFlagSchema,
    patients: safeNonSmallCount,
    with_cgm: safeNonSmallCount,
    with_fgm: safeNonSmallCount,
    with_any_sensor: safeNonSmallCount,
    with_pump: safeNonSmallCount,
    with_pump_and_cgm: safeNonSmallCount,
    pct_cgm: pctSchema.nullable(),
    pct_fgm: pctSchema.nullable(),
    pct_any_sensor: pctSchema.nullable(),
    pct_pump: pctSchema.nullable(),
    pct_pump_and_cgm: pctSchema.nullable(),
    pct_cgm_among_pump: pctSchema.nullable(),
  })
  .superRefine((row, ctx) => {
    if (
      row.patients === null &&
      (row.with_cgm !== null ||
        row.with_fgm !== null ||
        row.with_any_sensor !== null ||
        row.with_pump !== null ||
        row.with_pump_and_cgm !== null)
    ) {
      ctx.addIssue({
        code: "custom",
        message: `${row.year}/${row.age_band}/${row.sex}: when patients is null, all metrics must be null`,
      });
    }
    if (row.patients !== null) {
      for (const [label, val] of [
        ["with_cgm", row.with_cgm],
        ["with_fgm", row.with_fgm],
        ["with_any_sensor", row.with_any_sensor],
        ["with_pump", row.with_pump],
        ["with_pump_and_cgm", row.with_pump_and_cgm],
      ] as const) {
        if (val !== null) {
          const comp = row.patients - val;
          if (comp > 0 && comp < 5) {
            ctx.addIssue({
              code: "custom",
              message: `${row.year}/${row.age_band}/${row.sex}: complementary cell patients - ${label} = ${comp} (1..4) must be suppressed`,
            });
          }
        }
      }
    }
    if (
      (row.with_pump === null || row.with_pump === 0 || row.with_pump_and_cgm === null) &&
      row.pct_cgm_among_pump !== null
    ) {
      ctx.addIssue({
        code: "custom",
        message: `${row.year}/${row.age_band}/${row.sex}: pct_cgm_among_pump must be null when pump or pump_and_cgm is null/0`,
      });
    }
  });

export const NdrYouthOnsetRowSchema = z
  .strictObject({
    year: z.number().int().min(2010).max(2100),
    suppression_flag: SuppressionFlagSchema,
    new_patients: safeNonSmallCount,
    with_sensor_y0: safeNonSmallCount,
    with_cgm_y0: safeNonSmallCount,
    with_fgm_y0: safeNonSmallCount,
    with_pump_y0: safeNonSmallCount,
    with_pump_and_cgm_y0: safeNonSmallCount,
    pct_sensor_y0: pctSchema.nullable(),
    pct_cgm_y0: pctSchema.nullable(),
    pct_pump_y0: pctSchema.nullable(),
    pct_pump_and_cgm_y0: pctSchema.nullable(),
    observed_y1: safeNonSmallCount,
    pct_sensor_y1: pctSchema.nullable(),
    pct_pump_y1: pctSchema.nullable(),
    pct_pump_and_cgm_y1: pctSchema.nullable(),
  })
  .superRefine((row, ctx) => {
    if (
      row.new_patients !== null &&
      row.observed_y1 !== null &&
      row.new_patients - row.observed_y1 > 0 &&
      row.new_patients - row.observed_y1 < 5
    ) {
      ctx.addIssue({
        code: "custom",
        message: `onset ${row.year}: new_patients - observed_y1 exposes 1..4 attrition cases`,
      });
    }
    if (
      row.observed_y1 === null &&
      (row.pct_sensor_y1 !== null || row.pct_pump_y1 !== null || row.pct_pump_and_cgm_y1 !== null)
    ) {
      ctx.addIssue({
        code: "custom",
        message: `onset ${row.year}: Y+1 percentages must be null when observed_y1 is null`,
      });
    }
  });

export const DiabetesTypeOverviewRowSchema = z
  .strictObject({
    year: z.number().int().min(2015).max(2100),
    icd10_code: z.enum(["E10", "E11", "E12", "E13", "E14", "O24", "P70"]),
    type_label_cs: z.string().min(1),
    suppression_flag: z.enum(["none", "partial", "primary"]),
    outpatient_diab_patients_13022: safeNonSmallCount,
    outpatient_complex_patients_13021: safeNonSmallCount,
    pump_care_patients_13081: safeNonSmallCount,
    hba1c_lab_patients_81449: safeNonSmallCount,
    hospitalizations_total: safeNonSmallCount,
    hospitalizations_urgent: safeNonSmallCount,
    hospitalizations_urgent_pct: pctSchema.nullable(),
  })
  .superRefine((row, ctx) => {
    if (
      row.hospitalizations_total !== null &&
      row.hospitalizations_urgent !== null &&
      row.hospitalizations_total - row.hospitalizations_urgent > 0 &&
      row.hospitalizations_total - row.hospitalizations_urgent < 5
    ) {
      ctx.addIssue({
        code: "custom",
        message: `${row.year}/${row.icd10_code}: complementary non-urgent hospitalizations in 1..4 must be suppressed`,
      });
    }
    if (
      (row.hospitalizations_total === null || row.hospitalizations_urgent === null) &&
      row.hospitalizations_urgent_pct !== null
    ) {
      ctx.addIssue({
        code: "custom",
        message: `${row.year}/${row.icd10_code}: hospitalizations_urgent_pct must be null when total or urgent is suppressed`,
      });
    }
  });

export {
  CdsRegionNetworkRowSchema,
  ClinicSiteRowSchema,
  DeviceInsurerRowSchema,
  DevicePrescribingRegionRowSchema,
  DevicePrescribingSiteTypeRowSchema,
  DistrictClinicSummarySchema,
  HospE10SubcodeRowSchema,
  HospPregnancyO24RowSchema,
  InsulinInsurerRowSchema,
  InsulinProductAgeRowSchema,
  MunicipalityClinicSummarySchema,
  NdrDevicePersistenceRowSchema,
  NdrStrictInsulinOnlyRowSchema,
  NdrTransitionCohortRowSchema,
  SpecialtyPatientRowSchema,
} from "./contracts-extended.ts";
export {
  HospitalCommutingRowSchema,
  HospitalStayRowSchema,
  IntensiveCareRowSchema,
} from "./contracts-hospital-care.ts";

export { DeathsByCauseRowSchema } from "./contracts-deaths.ts";

export type HeaderRequirement = string | readonly string[];

// Fails immediately on line 1 if an upstream register renames or drops any required CSV column.
export function assertRequiredHeaders(
  headerIndex: ReadonlyMap<string, number>,
  required: readonly HeaderRequirement[],
  datasetLabel: string
): void {
  const missing: string[] = [];
  for (const req of required) {
    if (typeof req === "string") {
      if (!headerIndex.has(req)) missing.push(req);
    } else if (!req.some((alias) => headerIndex.has(alias))) {
      missing.push(req.join("|"));
    }
  }
  if (missing.length > 0) {
    const actual = [...headerIndex.keys()].join(", ");
    throw new Error(
      `[${datasetLabel}] Schéma CSV se změnilo! Chybí povinné sloupce: ${missing.join(", ")}. Nalezená hlavička: [${actual}]`
    );
  }
}

export function assertMinimumRows(actual: number, minimum: number, datasetLabel: string): void {
  if (actual < minimum) {
    throw new Error(
      `[${datasetLabel}] Podezřele nízký počet výstupních řádků (${actual} < ${minimum}). Pravděpodobně se změnil formát zdrojových dat.`
    );
  }
}
