// One net over every published table: each table is classified once, and a new table fails here
// until someone decides which disclosure rule applies to it. The focused suites
// (sdc-adversarial, prescribing-sdc-adversarial, procedures-sdc, diabetes-types-sdc) test how the
// pipeline hides cells; this file only reads what was published and tries to undo the hiding.
import { AGE_BAND_CLASSIFICATION } from "./sdc-all-tables-rules-age.ts";
import { SEX_SPLIT_CLASSIFICATION } from "./sdc-all-tables-rules-sex.ts";
import {
  ALL_SEXES,
  NDR,
  NDR_TECH,
  own,
  same,
  SEXES,
  type TableClass,
  within,
} from "./sdc-rules-helpers.ts";

// Units of the published codebook (data/processed/codebook.csv) that count people or cases.
export const COUNT_UNITS = new Set([
  "unique_patients",
  "hospitalization_cases",
  "patient-years",
  "person_months",
]);
// Every other unit a numeric column may carry. A new unit fails until it is put on one side.
export const OTHER_UNITS = new Set([
  "%",
  "calendar_year",
  "years",
  "months",
  "quarter (1-4)",
  "month (1-12)",
  "CZK",
  "CZK (incl. 12% VAT)",
  "CZK (VAT not stated by the source)",
  "CZK (incl. VAT of the year: 15% until 2023, 12% from 2024)",
  "CZK (no VAT: health services are VAT-exempt)",
  "SZV_points",
  "packages",
  "units",
  "contacts",
  "sites",
  "procedure_codes",
  "inhabitants",
  "vzp_catalogue_version",
  "degrees_north",
  "degrees_east",
  // Rates and averages: a mean of 2 people a month or a year is not a cell of 2 people.
  "per_100k_youth",
  "per_100k_inhabitants",
  "cases_per_100k_inhabitants",
  "cases_per_1000_patients",
  "sites_per_100k_inhabitants",
  "sites_per_1000_patients",
  "patients_per_year",
  "persons_per_month",
  "expected_deaths",
  "ratio",
  // Bed days count days, not people; the columns that bound people are listed in EXTRA_COUNTS.
  "bed_days",
  "days_per_case",
]);
// Numeric columns without a unit: codes, not measures.
export const CODE_COLUMNS = new Set(["age_group_code"]);
// Not counts of people by unit, but each bounds the number of people from above (every person
// has at least one contact and one unit), so a published 1 to 4 would give a small count away.
export const EXTRA_COUNTS: Readonly<Record<string, readonly string[]>> = {
  "t1d-procedures-e10": ["contacts", "quantity"],
  "t1d-procedures-by-specialty": ["total_contacts", "total_quantity"],
  "t1d-device-commuting-by-district": [
    "total_packages",
    "same_district_prescribed_packages",
    "out_of_district_prescribed_packages",
  ],
  "sukl-insulin-dispensing-by-region": ["packages"],
  "sukl-glucagon-dispensing-by-region": ["packages"],
  // Bed days: every case lies at least 1 day, so 1 to 4 days means 1 to 4 cases.
  "t1d-hospitalizations-intensive-care": [
    "intensive_days",
    "icu_days",
    "resuscitation_days",
    "pediatric_unit_days",
  ],
  "t1d-hospitalizations-length-of-stay": ["standard_days", "icu_days", "total_bed_days"],
};
/** Case columns of the four NZIS age bands in the NR-23-01 and NR-04-09 tables. */
const HOSP_BAND_CASES = [
  "youth_0_19_cases",
  "young_adult_20_39_cases",
  "adult_40_59_cases",
  "senior_60_plus_cases",
];
const STAY_DAYS = ["standard_days", "icu_days", "total_bed_days"];

const UZIS_CELLS_WHY =
  "ÚZIS publishes these cells itself, including 1 to 4, in a free-access open dataset; each row here is one ÚZIS cell, never a sum";
const fromNr0482 = (count: string): TableClass => ({
  kind: "uzis-cells",
  why: UZIS_CELLS_WHY,
  source: "uzis-nr-04-82",
  counts: [count],
});
const fromNr0480 = (...counts: string[]): TableClass => ({
  kind: "uzis-cells",
  why: UZIS_CELLS_WHY,
  source: "uzis-nr-04-80",
  counts,
});
const noPeople = (why: string): TableClass => ({ kind: "no-person-counts", why });
const NRHOSP = "summed here from NR-05-01 hospitalization rows";

const SUKL = "summed here from SÚKL eRecept dispensing rows";
const COMMUTING_CASES = ["total_cases", "own_region_cases", "other_region_cases"];
const KRAJE = [
  "CZ010",
  "CZ020",
  "CZ031",
  "CZ032",
  "CZ041",
  "CZ042",
  "CZ051",
  "CZ052",
  "CZ053",
  "CZ063",
  "CZ064",
  "CZ071",
  "CZ072",
  "CZ080",
];
// The 14 kraje add up to the national row of the same table; hidden cells must stay unrecoverable.
const kraje = (groupBy: string[], minLines: number, columns: readonly string[] = ["packages"]) => ({
  name: "kraje add up to the national row",
  groupBy,
  parts: { region_code: KRAJE },
  total: { where: { region_code: ["CZ"] } },
  columns: same(columns),
  minLines,
});

export const CLASSIFICATION: Readonly<Record<string, TableClass>> = {
  ...SEX_SPLIT_CLASSIFICATION,
  ...AGE_BAND_CLASSIFICATION,
  "vzp-diabetes-devices": noPeople("VZP reimbursement catalogue: codes, prices and limits"),
  "vzp-reimbursement-changelog": noPeople("differences between two catalogue editions"),
  "t1d-clinics-by-region": noPeople("counts of care sites from the provider register"),
  "t1d-clinics-by-district": noPeople("counts of care sites from the provider register"),
  "t1d-clinics-by-municipality": noPeople("counts of care sites from the provider register"),
  "t1d-clinics-sites": noPeople("list of care sites run by legal entities"),
  "t1d-cds-networks-by-region": noPeople("counts of specialised ČDS care sites by region"),
  "t1d-ndr-onset-rates-by-age-sex": own(NDR, {
    subsets: [["persistent_y0_y1", "new_patients_y0"]],
    splits: [
      {
        name: "sexes add up to all",
        groupBy: ["year", "age_band"],
        parts: SEXES,
        total: ALL_SEXES,
        columns: same(["new_patients_y0", "persistent_y0_y1"]),
        minLines: 10 * 12 * 2,
      },
      {
        name: "annual years add up to pooled onset-by-age window",
        groupBy: ["age_band", "sex"],
        // The table holds one window, and its end moves with every new year of the register.
        total: { table: "t1d-ndr-onset-by-age" },
        columns: same(["new_patients_y0", "persistent_y0_y1"]),
        minLines: 12 * 3 * 2,
      },
      {
        name: "pediatric five-year bands add up to onset-adoption-by-sex",
        groupBy: ["year", "sex"],
        parts: { age_band: ["0-4", "5-9", "10-14", "15-19"] },
        total: { table: "t1d-ndr-onset-adoption-by-sex" },
        columns: { new_patients_y0: "new_patients" },
        minLines: 10 * 3,
      },
    ],
  }),
  "t1d-ndr-adjunct-therapy": own(NDR, {
    subsets: [
      ...within(
        ["with_metformin", "with_sglt2", "with_glp1", "with_other_non_insulin"],
        "with_any_adjunct"
      ),
      ["with_any_adjunct", "baseline_insulin_only_patients"],
    ],
    splits: [
      {
        name: "age bands add up to all",
        groupBy: ["year"],
        parts: { age_band: ["0-19", "20-39", "40-59", "60+"] },
        total: { where: { age_band: ["all"] } },
        columns: same([
          "baseline_insulin_only_patients",
          "with_any_adjunct",
          "with_metformin",
          "with_sglt2",
          "with_glp1",
          "with_other_non_insulin",
        ]),
        minLines: 11 * 6,
      },
    ],
  }),
  "t1d-devices-monthly": own(
    "built here from NR-04-30 (all diagnoses, no person counts) and NR-04-68 (E10 person-months)",
    {}
  ),
  "t1d-insulins-by-insurer": noPeople("packages and CZK by insurer (NR-04-28), no people"),
  "t1d-devices-by-insurer": noPeople("packages and CZK by insurer (NR-04-30), no people"),
  // The national share column is checked in tests/commuting-sdc.test.ts: the net has no rule for
  // percentages.
  "t1d-device-commuting-by-district": own("summed here from NR-04-46 package rows", {
    subsets: [
      ["same_district_prescribed_packages", "total_packages"],
      ["out_of_district_prescribed_packages", "total_packages"],
    ],
    rowLines: [
      {
        parts: ["same_district_prescribed_packages", "out_of_district_prescribed_packages"],
        total: "total_packages",
        exhaustive: true,
      },
    ],
  }),
  "t1d-devices-e10": fromNr0482("unique_patients_year"),
  "t1d-devices-by-age": fromNr0482("unique_patients_year"),
  "t1d-devices-quarterly": fromNr0482("unique_patients_quarter"),
  "t1d-insulins-e10": fromNr0480("unique_patients_name_year", "unique_patients_atc_year"),
  "t1d-insulins-by-age": fromNr0480("unique_patients_atc_year"),
  "t1d-insulins-products-by-age": fromNr0480("unique_patients_name_year"),
  "t1d-ndr-trends": own(NDR, {
    subsets: [
      ...within(["with_insulin", ...NDR_TECH], "patients"),
      ...within(["with_cgm", "with_fgm"], "with_any_sensor"),
    ],
  }),
  "t1d-ndr-strict-insulin-only": own(NDR, {
    subsets: [
      ["patients", "insulin_only_patients"],
      ["patients", "all_dm_patients"],
      ["insulin_only_patients", "all_dm_patients"],
    ],
    splits: [
      {
        name: "sexes add up to all",
        groupBy: ["year", "age_band"],
        parts: SEXES,
        total: ALL_SEXES,
        columns: same(["patients", "insulin_only_patients", "all_dm_patients"]),
        minLines: 16 * 5 * 3,
      },
      {
        name: "age bands add up to all",
        groupBy: ["year", "sex"],
        parts: { age_band: ["0-19", "20-39", "40-59", "60+"] },
        total: { where: { age_band: ["all"] } },
        columns: same(["patients", "insulin_only_patients", "all_dm_patients"]),
        minLines: 16 * 3 * 3,
      },
    ],
  }),
  "t1d-ndr-by-region": own(NDR, {
    subsets: [
      ...within(NDR_TECH, "patients"),
      ...within(["with_cgm", "with_fgm"], "with_any_sensor"),
    ],
    splits: [
      {
        name: "regions add up to the national cohort",
        groupBy: ["year", "cohort"],
        total: { table: "t1d-ndr-trends" },
        columns: same(["patients", ...NDR_TECH]),
        minLines: 16 * 4 * 5,
      },
    ],
  }),
  "t1d-ndr-by-district": own(NDR, {
    subsets: within(["with_pump", "with_any_sensor"], "patients"),
    splits: [
      {
        name: "districts add up to their region",
        groupBy: ["year", "region_code", "cohort"],
        total: { table: "t1d-ndr-by-region" },
        columns: same(["patients", "with_pump", "with_any_sensor"]),
        minLines: 14 * 2 * 3,
      },
    ],
  }),
  "t1d-ndr-transition": own(NDR, {
    subsets: [
      ...within(["with_pump", "with_any_sensor", "eligible_next_year"], "patient_years"),
      ["observed_next_year", "eligible_next_year"],
    ],
    rowLines: [
      {
        parts: ["observed_next_year", "care_gap_next_year"],
        total: "eligible_next_year",
        exhaustive: true,
      },
    ],
    splits: [
      {
        name: "sexes add up to all",
        groupBy: ["age"],
        parts: SEXES,
        total: ALL_SEXES,
        columns: same([
          "patient_years",
          "with_pump",
          "with_any_sensor",
          "eligible_next_year",
          "observed_next_year",
          "care_gap_next_year",
        ]),
        minLines: 12 * 6,
      },
    ],
  }),
  "t1d-ndr-transition-cohort": own(NDR, {
    subsets: [
      ...within(["observed_in_ndr", "with_pump", "with_any_sensor"], "baseline_patients"),
      ...within(["with_pump", "with_any_sensor"], "observed_in_ndr"),
    ],
    splits: [
      {
        name: "sexes add up to all",
        groupBy: ["cohort_id", "year"],
        parts: SEXES,
        total: ALL_SEXES,
        columns: same(["baseline_patients", "observed_in_ndr", "with_pump", "with_any_sensor"]),
        minLines: 16 * 4,
      },
    ],
  }),
  "t1d-ndr-onset-by-age": own(NDR, {
    subsets: within(["persistent_y0_y1", "with_sensor_y0", "with_pump_y0"], "new_patients_y0"),
    splits: [
      {
        name: "sexes add up to all",
        groupBy: ["window", "age_band"],
        parts: SEXES,
        total: ALL_SEXES,
        columns: same(["new_patients_y0", "persistent_y0_y1", "with_sensor_y0", "with_pump_y0"]),
        minLines: 12 * 4,
      },
    ],
  }),
  "t1d-ndr-onset-adoption": own(NDR, {
    subsets: [
      ...within(
        [
          "with_sensor_y0",
          "with_cgm_y0",
          "with_fgm_y0",
          "with_pump_y0",
          "with_pump_and_cgm_y0",
          "observed_y1",
        ],
        "new_patients"
      ),
      ...within(["with_cgm_y0", "with_fgm_y0"], "with_sensor_y0"),
      ["with_pump_and_cgm_y0", "with_pump_y0"],
      ["with_pump_and_cgm_y0", "with_cgm_y0"],
    ],
  }),
  "t1d-hospitalizations-e10": own(NRHOSP, {
    subsets: [
      ...within(
        [
          "male_cases",
          "female_cases",
          "urgent_cases",
          "planned_cases",
          "other_admission_cases",
          "youth_0_19_cases",
          "with_surgery_cases",
          "in_hospital_deaths",
        ],
        "total_cases"
      ),
      ["youth_0_19_urgent_cases", "youth_0_19_cases"],
      ["youth_0_19_urgent_cases", "urgent_cases"],
    ],
    rowLines: [
      {
        parts: ["urgent_cases", "planned_cases", "other_admission_cases"],
        total: "total_cases",
        exhaustive: true,
      },
      // Cases with unknown sex are the unpublished remainder.
      { parts: ["male_cases", "female_cases"], total: "total_cases", exhaustive: false },
    ],
  }),
  "t1d-hospitalizations-by-region": own(NRHOSP, {
    subsets: within(["urgent_cases", "planned_cases", "youth_0_19_cases"], "total_cases"),
    rowLines: [
      // Other admissions are the unpublished remainder.
      { parts: ["urgent_cases", "planned_cases"], total: "total_cases", exhaustive: false },
    ],
    splits: [
      {
        name: "regions add up to the national year",
        groupBy: ["year"],
        total: { table: "t1d-hospitalizations-e10" },
        columns: same(["total_cases", "urgent_cases", "planned_cases", "youth_0_19_cases"]),
        minLines: 15 * 4,
      },
    ],
  }),
  "t1d-hospitalizations-by-age": own(NRHOSP, {
    subsets: within(["urgent_cases", "planned_cases", "other_admission_cases"], "total_cases"),
    rowLines: [
      {
        parts: ["urgent_cases", "planned_cases", "other_admission_cases"],
        total: "total_cases",
        exhaustive: true,
      },
    ],
    splits: [
      {
        name: "age bands add up to the national year",
        groupBy: ["year"],
        total: { table: "t1d-hospitalizations-e10" },
        columns: same(["total_cases", "urgent_cases", "planned_cases", "other_admission_cases"]),
        minLines: 10 * 4,
      },
      {
        name: "bands to 19 add up to the national youth columns",
        groupBy: ["year"],
        parts: { age_band: ["0-4", "5-9", "10-14", "15-19"] },
        total: { table: "t1d-hospitalizations-e10" },
        columns: { total_cases: "youth_0_19_cases", urgent_cases: "youth_0_19_urgent_cases" },
        minLines: 10 * 2,
      },
    ],
  }),
  "t1d-hospitalizations-e10-subcodes": own("summed here from NR-04-40 acute episodes", {
    subsets: within(
      [
        "youth_0_19_cases",
        "young_adult_20_39_cases",
        "adult_40_59_cases",
        "senior_60_plus_cases",
        "male_cases",
        "female_cases",
        "with_surgery_cases",
      ],
      "total_cases"
    ),
    rowLines: [
      {
        parts: [
          "youth_0_19_cases",
          "young_adult_20_39_cases",
          "adult_40_59_cases",
          "senior_60_plus_cases",
        ],
        total: "total_cases",
        exhaustive: true,
      },
      { parts: ["male_cases", "female_cases"], total: "total_cases", exhaustive: false },
    ],
  }),
  "t1d-hospitalizations-intensive-care": own("summed here from NR-23-01 NRIP rows", {
    subsets: [
      ...within(HOSP_BAND_CASES, "intensive_cases"),
      ...within(["icu_days", "resuscitation_days", "pediatric_unit_days"], "intensive_days"),
    ],
    rowLines: [
      // 2010 has a small number (< 5) of unknown-age cases; that year every band is withheld, so the line never closes.
      { parts: HOSP_BAND_CASES, total: "intensive_cases", exhaustive: true },
      { parts: ["icu_days", "resuscitation_days"], total: "intensive_days", exhaustive: true },
    ],
  }),
  "t1d-hospitalizations-length-of-stay": own("summed here from NR-04-09 acute stays", {
    subsets: [
      ...within(HOSP_BAND_CASES, "acute_cases"),
      ...within(["standard_days", "icu_days"], "total_bed_days"),
    ],
    rowLines: [
      { parts: HOSP_BAND_CASES, total: "acute_cases", exhaustive: true },
      { parts: ["standard_days", "icu_days"], total: "total_bed_days", exhaustive: true },
    ],
    splits: [
      {
        name: "faculty and other hospitals add up to all hospitals",
        groupBy: ["year"],
        parts: { hospital_type: ["faculty", "other"] },
        total: { where: { hospital_type: ["all"] } },
        columns: same([...STAY_DAYS, ...HOSP_BAND_CASES, "acute_cases"]),
        minLines: 16 * 8,
      },
      {
        name: "ICU days of all hospitals equal the NRIP intensive days",
        groupBy: ["year"],
        parts: { hospital_type: ["all"] },
        total: { table: "t1d-hospitalizations-intensive-care" },
        columns: { icu_days: "intensive_days" },
        minLines: 16,
      },
    ],
  }),
  "t1d-hospitalizations-commuting-by-region": own("summed here from NR-04-38 acute cases", {
    subsets: [
      ...within(COMMUTING_CASES.slice(1), "total_cases"),
      ["top_other_region_cases", "other_region_cases"],
    ],
    rowLines: [{ parts: COMMUTING_CASES.slice(1), total: "total_cases", exhaustive: true }],
    splits: [
      kraje(["discharge_years", "age_band"], 3 * 3 * 3, COMMUTING_CASES),
      {
        name: "both age bands add up to all ages",
        groupBy: ["discharge_years", "region_code"],
        parts: { age_band: ["0-19", "20+"] },
        total: { where: { age_band: ["all"] } },
        columns: same(COMMUTING_CASES),
        minLines: 3 * 15 * 3,
      },
    ],
  }),
  "t1d-pregnancy-hospitalizations-o24": own("summed here from NR-04-40 acute episodes", {
    subsets: within(["under_30_cases", "age_30_plus_cases", "with_surgery_cases"], "total_cases"),
    rowLines: [
      {
        parts: ["under_30_cases", "age_30_plus_cases"],
        total: "total_cases",
        exhaustive: true,
      },
    ],
  }),
  "t1d-procedures-e10": own("ÚZIS NR-04-77 cells, with rows of 1 to 4 people hidden since PR #220"),
  "t1d-procedures-by-specialty": own("summed here from NR-04-78 rows by specialty"),
  "t1d-patients-by-specialty": own(
    "ÚZIS NR-04-79 deduplicated cells by specialty, with rows of 1 to 4 people hidden"
  ),
  "t1d-diabetes-types-overview": own(
    "NR-04-77 cells and NR-05-01 sums, with 1 to 4 hidden in every column since PR #223",
    { subsets: [["hospitalizations_urgent", "hospitalizations_total"]] }
  ),
  "t1d-regional-rates-esp2013": own("NDR counts by region next to population rates", {
    subsets: [
      ["youth_0_19_patients", "insulin_only_0_39_patients"],
      ["insulin_only_0_39_patients", "insulin_only_all_patients"],
    ],
  }),
  "t1d-district-rates": own("NDR counts by district next to population rates", {
    subsets: [["youth_0_19_patients", "insulin_only_all_patients"]],
  }),
  "t1d-device-prescribing-by-region": own("summed here from NR-04-68 monthly rows", {
    splits: [
      {
        name: "regions and site types share one national total",
        groupBy: ["year", "device_category", "age_group"],
        total: { table: "t1d-device-prescribing-by-site-type" },
        columns: same(["person_months"]),
        minLines: 8,
      },
    ],
  }),
  "t1d-device-prescribing-by-site-type": own("summed here from NR-04-68 monthly rows"),
  "sukl-insulin-dispensing-by-region": own(SUKL, {
    splits: [kraje(["year", "month", "insulin_group", "container"], 20)],
  }),
  "sukl-glucagon-dispensing-by-region": own(SUKL, {
    splits: [kraje(["year", "form"], 4)],
  }),
};
