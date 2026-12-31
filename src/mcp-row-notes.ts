// Notes about what a set of rows does not show: the newest year cut off or hidden, or several
// groups of people mixed. Why: assistants otherwise pass an old or a different figure off as the
// answer. Zero Node-only imports (Edge-safe).

type Row = Record<string, unknown>;

/** Counts of people that privacy protection can hide in a register row. */
const HIDEABLE = /^(?:patients|with_|new_patients|observed_)/;
const CHILDREN_COHORT = "youth_0_19_insulin_only";

const yearOf = (row: Row): number => (typeof row["year"] === "number" ? row["year"] : 0);

/** Columns hidden in every shown row of the newest year although an older shown row has them. */
function hiddenInNewest(shown: readonly Row[], newest: number): string[] {
  const latest = shown.filter((row) => yearOf(row) === newest);
  const older = shown.filter((row) => yearOf(row) < newest);
  if (latest.length === 0 || older.length === 0) return [];
  // Without a suppression mark an empty cell can mean "not measured yet", which is another thing.
  if (!latest.every((row) => row["suppression_flag"] && row["suppression_flag"] !== "none")) {
    return [];
  }
  return Object.keys(latest[0]!).filter(
    (col) =>
      HIDEABLE.test(col) &&
      latest.every((row) => row[col] === null) &&
      older.some((row) => typeof row[col] === "number")
  );
}

export function buildRowNotes(opts: {
  matched: readonly Row[];
  shown: readonly Row[];
  truncated: boolean;
  filters: Readonly<Record<string, unknown>>;
}): string[] {
  const { matched, shown, truncated, filters } = opts;
  const notes: string[] = [];
  const newest = matched.reduce((max, row) => Math.max(max, yearOf(row)), 0);

  if (newest > 0 && truncated && shown.every((row) => yearOf(row) < newest)) {
    // Many tables start with the oldest year, so a cut answer could look like the current one.
    notes.push(
      `NEWEST YEAR NOT SHOWN: these rows are only a part and none is from ${newest}. For the current figure add the filter year=${newest}.`
    );
  }

  const hidden = hiddenInNewest(shown, newest);
  if (hidden.length > 0) {
    notes.push(
      `HIDDEN IN ${newest}: ${hidden.join(", ")} ${hidden.length > 1 ? "are" : "is"} withheld for privacy in the newest year. Say that first, and that the size is unknown: larger counts are hidden too, so it need not be under 5. A figure of an earlier year may follow only with its year, never as the current one.`
    );
  }

  const cohorts = new Set(matched.map((row) => row["cohort"]).filter((c) => c !== undefined));
  if (!("cohort" in filters) && cohorts.size > 1) {
    const children = cohorts.has(CHILDREN_COHORT)
      ? ` For children add the filter cohort=${CHILDREN_COHORT}; the 0-39 and all-age groups are not about children.`
      : "";
    notes.push(
      `SEVERAL GROUPS OF PEOPLE: the matching rows mix ${cohorts.size} cohorts (${[...cohorts].join(", ")}). Compare rows of one cohort only and name it.${children}`
    );
  }
  return notes;
}
