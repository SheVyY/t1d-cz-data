// A district with a hidden sensor count, for tests that must see one. The published table had a
// single such district in 2025 and a newer year may have none, so the cell is fixed here.
type Rows = { rows: Record<string, unknown>[] };

export function hideBenesovSensors<T>(file: T): T {
  const { rows } = file as Rows;
  return {
    ...file,
    rows: rows.map((r) =>
      r.district_code === "CZ0201" && r.cohort === "youth_0_19_insulin_only"
        ? {
            ...r,
            suppression_flag: "partial",
            patients: 43,
            with_pump: 33,
            pct_pump: 76.74,
            pct_pump_ci_low: 62.26,
            pct_pump_ci_high: 86.85,
            with_any_sensor: null,
            pct_any_sensor: null,
            cgm_share_ci_low: null,
            cgm_share_ci_high: null,
          }
        : r
    ),
  };
}

/** Wraps a loader so that only the district table carries the fixed cell. */
export const withHiddenCell =
  (load: (name: string) => Promise<unknown>) =>
  async (name: string): Promise<unknown> => {
    const file = await load(name);
    return name === "t1d-ndr-by-district.json" ? hideBenesovSensors(file) : file;
  };
