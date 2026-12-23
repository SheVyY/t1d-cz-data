// Zod contracts for NRIP intensive care (NR-23-01), NRHZS length of stay (NR-04-09) and commuting
// for hospital care (NR-04-38).
// Day columns use the < 5 count rule too: a day total of 1 to 4 bounds the cases behind it.
import { z } from "zod";
import { safeNonSmallCount, SuppressionFlagSchema } from "./contracts-shared.ts";

const meanDays = z.number().nonnegative().max(365).nullable();
const year = z.number().int().min(2010).max(2100);

export const IntensiveCareRowSchema = z
  .strictObject({
    year,
    suppression_flag: SuppressionFlagSchema,
    intensive_cases: safeNonSmallCount,
    intensive_days: safeNonSmallCount,
    icu_days: safeNonSmallCount,
    resuscitation_days: safeNonSmallCount,
    pediatric_unit_days: safeNonSmallCount,
    mean_intensive_days: meanDays,
    youth_0_19_cases: safeNonSmallCount,
    youth_0_19_mean_intensive_days: meanDays,
    young_adult_20_39_cases: safeNonSmallCount,
    young_adult_20_39_mean_intensive_days: meanDays,
    adult_40_59_cases: safeNonSmallCount,
    adult_40_59_mean_intensive_days: meanDays,
    senior_60_plus_cases: safeNonSmallCount,
    senior_60_plus_mean_intensive_days: meanDays,
  })
  .superRefine((row, ctx) => {
    const { intensive_days: all, icu_days: icu, resuscitation_days: resus } = row;
    if (all !== null && icu !== null && resus !== null && icu + resus !== all) {
      ctx.addIssue({
        code: "custom",
        message: `${row.year}: icu_days + resuscitation_days must equal intensive_days`,
      });
    }
    if (all !== null && row.pediatric_unit_days !== null && row.pediatric_unit_days > all) {
      ctx.addIssue({
        code: "custom",
        message: `${row.year}: pediatric_unit_days cannot exceed intensive_days`,
      });
    }
  });

export const HospitalStayRowSchema = z
  .strictObject({
    year,
    hospital_type: z.enum(["all", "faculty", "other"]),
    hospital_type_label_cs: z.string().min(1),
    suppression_flag: SuppressionFlagSchema,
    acute_cases: safeNonSmallCount,
    standard_days: safeNonSmallCount,
    icu_days: safeNonSmallCount,
    total_bed_days: safeNonSmallCount,
    mean_length_of_stay_days: meanDays,
    youth_0_19_cases: safeNonSmallCount,
    youth_0_19_mean_stay_days: meanDays,
    young_adult_20_39_cases: safeNonSmallCount,
    young_adult_20_39_mean_stay_days: meanDays,
    adult_40_59_cases: safeNonSmallCount,
    adult_40_59_mean_stay_days: meanDays,
    senior_60_plus_cases: safeNonSmallCount,
    senior_60_plus_mean_stay_days: meanDays,
  })
  .superRefine((row, ctx) => {
    const { total_bed_days: all, standard_days: std, icu_days: icu } = row;
    if (all !== null && std !== null && icu !== null && std + icu !== all) {
      ctx.addIssue({
        code: "custom",
        message: `${row.year}/${row.hospital_type}: standard_days + icu_days must equal total_bed_days`,
      });
    }
  });

const visibleCount = z.number().int().min(5);
const share = z.number().min(0).max(100);

/** No column is ever hidden here; only the national row has no most common other region. */
export const HospitalCommutingRowSchema = z
  .strictObject({
    discharge_years: z.string().regex(/^20\d{2}-20\d{2}$/),
    region_code: z.string().regex(/^CZ(0\d{2})?$/),
    region_name: z.string().min(1),
    age_band: z.enum(["all", "0-19", "20+"]),
    total_cases: visibleCount,
    own_region_cases: visibleCount.or(z.literal(0)),
    other_region_cases: visibleCount.or(z.literal(0)),
    pct_other_region: share,
    top_other_region_code: z
      .string()
      .regex(/^CZ0\d{2}$/)
      .nullable(),
    top_other_region_name: z.string().min(1).nullable(),
    top_other_region_cases: visibleCount.nullable(),
    pct_top_other_region: share.nullable(),
  })
  .superRefine((row, ctx) => {
    const key = `${row.discharge_years}/${row.region_code}/${row.age_band}`;
    const issue = (message: string) =>
      ctx.addIssue({ code: "custom", message: `${key}: ${message}` });
    if (row.own_region_cases + row.other_region_cases !== row.total_cases) {
      issue("own_region_cases + other_region_cases must equal total_cases");
    }
    if ((row.top_other_region_cases ?? 0) > row.other_region_cases) {
      issue("top_other_region_cases cannot exceed other_region_cases");
    }
    if (row.top_other_region_code === row.region_code) {
      issue("top_other_region_code must be another region");
    }
  });
