// Shared NDR demographic and pediatric type definitions imported downward by
// `uzis-ndr-demographics.ts`, `uzis-ndr-onset.ts`, `uzis-ndr-pediatric.ts`,
// and `uzis-ndr-pediatric-bounds.ts` to keep the `src/` import graph strictly acyclic.

export type AgeRange = { from: number; to: number };

export type NdrSexStratum = "all" | "male" | "female";

export type AgeSexStratum = NdrSexStratum;

export type PediatricAgeBand = "0-4" | "5-9" | "10-14" | "15-19";

export const PEDIATRIC_AGE_BANDS: readonly PediatricAgeBand[] = [
  "0-4",
  "5-9",
  "10-14",
  "15-19",
] as const;

/** Unsuppressed counts of one `t1d-ndr-pediatric-age-bands` row. */
export type RawPedBucket = {
  year: number;
  age_band: PediatricAgeBand;
  sex: AgeSexStratum;
  patients: number;
  with_any_sensor: number;
  with_cgm: number;
  with_fgm: number;
  with_pump: number;
  with_pump_and_cgm: number;
};
