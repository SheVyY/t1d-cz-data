// One plain sentence per table on whom or what its numbers count. Why: assistants give the right
// number but leave out the group, and a register proxy then reads like everybody with type 1.
// Zero Node-only imports (Edge-safe).

const INSULIN_ONLY =
  "people in the diabetes register treated with insulin only, used as a stand-in for type 1 diabetes, not a confirmed diagnosis";
const E10_PEOPLE =
  "people whose care was billed under type 1 diabetes (code E10), a billing code and not a confirmed diagnosis, so some older people with type 2 are among them";
const E10_STAYS =
  "hospital stays with type 1 diabetes (code E10) as the main diagnosis, not different people";
const ALL_TYPES = "all types of diabetes together, not only type 1";
const SITES = "registered places of care, not doctors and not free capacity";

/** One table can hold several groups, and only some of them stand in for type 1 diabetes. */
const COHORTS: Readonly<Record<string, string>> = {
  all_dm: "everyone in the diabetes register, all types of diabetes, mostly type 2",
  youth_0_19: "everyone aged 0-19 in the diabetes register, whatever the treatment, mostly type 1",
  youth_0_19_insulin_only: `aged 0-19, ${INSULIN_ONLY}`,
  insulin_only_0_39: `aged 0-39, ${INSULIN_ONLY}`,
  insulin_only_all: `all ages, ${INSULIN_ONLY}; among older adults many have type 2`,
};

/** First match wins, so exceptions stand before the group they belong to. */
const WHO: ReadonlyArray<readonly [table: RegExp, counted: string]> = [
  [/^vzp-/, "items of the VZP price list, not people"],
  [/^t1d-devices-e10$/, `${E10_PEOPLE}; only those billed for the item in that year`],
  [
    /^t1d-devices-(?:by-age|quarterly)$/,
    `people billed for the item in the period, ${ALL_TYPES}; under 20 years it is mostly type 1`,
  ],
  [/^t1d-devices-by-insurer$/, `packages and money, not people, for ${ALL_TYPES}`],
  [
    /^t1d-devices-monthly$/,
    "packages and money, not people; source_scope says whether a row covers all types of diabetes or type 1 (code E10)",
  ],
  [
    /^t1d-insulins-e10$/,
    `${E10_PEOPLE}; most prescriptions carry no diagnosis, so it is a minimum`,
  ],
  [/^t1d-insulins-by-insurer$/, `packages and money, not people, for ${ALL_TYPES}`],
  [/^t1d-insulins-/, `people with the medicine dispensed in that year, ${ALL_TYPES}`],
  [/^t1d-clinics-|^t1d-cds-/, SITES],
  [
    /^t1d-ndr-(?:trends|by-region|by-district)/,
    "people in the diabetes register; the cohort column says which group, and only the insulin_only groups stand in for type 1 diabetes",
  ],
  [
    /^t1d-ndr-onset-/,
    `newly recorded ${INSULIN_ONLY}; the first record is not always the day of diagnosis`,
  ],
  [/^t1d-ndr-transition/, `${INSULIN_ONLY}, by single year of age around the move to adult care`],
  [/^t1d-ndr-device-persistence$/, `${INSULIN_ONLY}, who got their first reimbursed device`],
  [/^t1d-ndr-adjunct-therapy$/, "people in the diabetes register who started on insulin only"],
  [/^t1d-ndr-/, INSULIN_ONLY],
  [/^t1d-hospitalizations-/, E10_STAYS],
  [
    /^t1d-pregnancy-/,
    "hospital stays in pregnancy, birth and after it with diabetes (code O24) as the main diagnosis, not different women",
  ],
  [/^t1d-procedures-|^t1d-patients-by-specialty$/, E10_PEOPLE],
  [
    /^t1d-diabetes-types-overview$/,
    "people with billed care and hospital stays, by type of diabetes (the first three characters of the diagnosis code)",
  ],
  [
    /^t1d-(?:regional|district)-rates/,
    `${INSULIN_ONLY}; columns on hospital stays and places of care count those instead`,
  ],
  [
    /^t1d-deaths-/,
    "deaths with diabetes as the underlying cause, not everyone with diabetes who died",
  ],
  [
    /^t1d-device-commuting-/,
    `packages, not people, for ${ALL_TYPES} and all ages, by district of residence`,
  ],
  [
    /^t1d-device-prescribing-/,
    "months of use and packages for people with type 1 diabetes (code E10), by the place of the prescribing doctor, not by residence",
  ],
  [/^sukl-/, `packages from pharmacies, not people, for ${ALL_TYPES} and all ages`],
];

export function whoIsCounted(table: string, cohorts: readonly unknown[] = []): string | null {
  const groups = [...new Set(cohorts)].filter(
    (cohort): cohort is string => typeof cohort === "string" && Object.hasOwn(COHORTS, cohort)
  );
  if (groups.length === 1) return COHORTS[groups[0]!]!;
  if (groups.length > 1) return groups.map((group) => `${group}: ${COHORTS[group]}`).join(". ");
  return WHO.find(([pattern]) => pattern.test(table))?.[1] ?? null;
}
