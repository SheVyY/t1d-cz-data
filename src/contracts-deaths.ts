// Zod contract for deaths by underlying cause of death (CZSO OBY04PRIC05).
import { z } from "zod";

const visibleCount = z.number().int().min(5);

/** No count is ever hidden here: the build stops when one would be 1 to 4. */
export const DeathsByCauseRowSchema = z
  .strictObject({
    death_years: z.string().regex(/^20\d{2}-20\d{2}$/),
    age_band: z.enum(["all", "0-39", "40-59", "60+"]),
    sex: z.enum(["all", "male", "female"]),
    deaths_e10_e14: visibleCount,
    deaths_e10: visibleCount.or(z.literal(0)),
    deaths_e11_e14: visibleCount.or(z.literal(0)),
    pct_e10: z.number().min(0).max(100),
  })
  .superRefine((row, ctx) => {
    const issue = (message: string) =>
      ctx.addIssue({
        code: "custom",
        message: `${row.death_years}/${row.age_band}/${row.sex}: ${message}`,
      });
    if (row.deaths_e10 + row.deaths_e11_e14 !== row.deaths_e10_e14) {
      issue("deaths_e10 + deaths_e11_e14 must equal deaths_e10_e14");
    }
    if (row.age_band !== "all" && row.sex !== "all") {
      issue("age bands are published for both sexes together only");
    }
  });
