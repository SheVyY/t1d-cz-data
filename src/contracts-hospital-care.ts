// Zod contracts for NRIP intensive care (NR-23-01) and NRHZS length of stay (NR-04-09) tables.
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
