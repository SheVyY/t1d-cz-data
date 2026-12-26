// One wording for "how many people have type 1 diabetes", so every AI-facing text says the same.
// Sources and reasoning: METHODOLOGY.md, the section on the all-age estimate.

/** Orientational range around the strict register count, chosen by judgement, not computed. */
export const STRICT_ESTIMATE_RANGE = {
  low: 32_000,
  high: 42_000,
  wordingEn:
    "orientational range ~32,000 to 42,000 spanning cited point estimates 33,205 to 38,612 with reserve for adults outside the strict definition, not a statistical confidence interval",
} as const;

export const ADMINISTRATIVE_E10_WORDING =
  "administrative E10 billing codes (in 2025 50,666 people for procedure 13022, a targeted visit to a diabetologist, and 66,418 for procedure 09543, a routine examination of adults)";
