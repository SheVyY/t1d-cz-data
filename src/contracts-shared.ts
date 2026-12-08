// Zod building blocks shared by every row contract.
// Why one module: the small-cell rule and the flag list must read the same in every table.
import { z } from "zod";

/** Public suppression flags; see `sdc.ts` for which tables may print which flag. */
export const SuppressionFlagSchema = z.enum(["none", "partial", "primary", "secondary"]);

/** A share in percent. */
export const pctSchema = z.number().min(0).max(100);

/** A published count of people: 0, at least 5, or withheld as null. */
export const safeNonSmallCount = z
  .number()
  .int()
  .nonnegative()
  .refine((n) => n === 0 || n >= 5, "Small cell 1..4 must be suppressed to null")
  .nullable();
