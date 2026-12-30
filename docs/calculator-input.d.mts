export const WEAR_DAYS_MIN: number;
export const WEAR_DAYS_MAX: number;
export function parseWearDays(raw: unknown): number | null;
export function wearDaysError(locale?: "cs" | "en"): string;
export function partialPackNote(
  budget: {
    uncoveredPacks: number;
    uncoveredDays: number;
    daysPerPack: number;
    outOfLimitSelfPayCzk: number;
  },
  locale?: "cs" | "en"
): string;
export function transmitterLifeNote(
  compat: { mayOutlastYear?: boolean } | null | undefined,
  transmitterCount: number,
  locale?: "cs" | "en"
): string;
