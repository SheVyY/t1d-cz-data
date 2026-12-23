// Net rules of the NDR tables split by age band. Bands and sexes must add up to their "all" rows
// and to the national cohorts, so a hidden band cell is never one subtraction away.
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

const DEATH_COUNTS = ["deaths_e10_e14", "deaths_e10", "deaths_e11_e14"];

export const AGE_BAND_CLASSIFICATION: Readonly<Record<string, TableClass>> = {
  "t1d-ndr-device-persistence": own(NDR, {
    subsets: [["without_device", "followed_patients"]],
    splits: [
      {
        name: "sexes add up to all",
        groupBy: ["device", "start_years", "years_since_start", "age_band"],
        parts: SEXES,
        total: ALL_SEXES,
        columns: same(["followed_patients", "without_device"]),
        minLines: 3 * 3 * 4 * 2,
      },
      {
        name: "age bands add up to all",
        groupBy: ["device", "start_years", "years_since_start", "sex"],
        parts: { age_band: ["0-19", "20-39", "40+"] },
        total: { where: { age_band: ["all"] } },
        columns: same(["followed_patients", "without_device"]),
        minLines: 3 * 3 * 3 * 2,
      },
    ],
  }),
  "t1d-deaths-underlying-cause": own("summed here from ČSÚ OBY04PRIC05 rows", {
    subsets: within(["deaths_e10", "deaths_e11_e14"], "deaths_e10_e14"),
    splits: [
      {
        name: "sexes add up to all",
        groupBy: ["death_years", "age_band"],
        parts: SEXES,
        total: ALL_SEXES,
        columns: same(DEATH_COUNTS),
        minLines: 5 * 3,
      },
      {
        name: "age bands add up to all",
        groupBy: ["death_years", "sex"],
        parts: { age_band: ["0-39", "40-59", "60+"] },
        total: { where: { age_band: ["all"] } },
        columns: same(DEATH_COUNTS),
        minLines: 5 * 3,
      },
    ],
  }),
  "t1d-ndr-mortality-smr": own(NDR, {
    subsets: [["observed_deaths", "patients"]],
    splits: [
      {
        name: "sexes add up to all",
        groupBy: ["year", "age_band"],
        parts: SEXES,
        total: ALL_SEXES,
        columns: same(["patients", "observed_deaths"]),
        minLines: 11 * 4 * 2,
      },
      {
        name: "age bands add up to all",
        groupBy: ["year", "sex"],
        parts: { age_band: ["0-39", "40-59", "60+"] },
        total: { where: { age_band: ["all"] } },
        columns: same(["patients", "observed_deaths"]),
        minLines: 11 * 3 * 2,
      },
    ],
  }),
  "t1d-ndr-age-sex-tech": own(NDR, {
    subsets: [
      ...within([...NDR_TECH, "with_pump_and_cgm"], "patients"),
      ...within(["with_cgm", "with_fgm"], "with_any_sensor"),
      ["with_pump_and_cgm", "with_pump"],
      ["with_pump_and_cgm", "with_cgm"],
    ],
    splits: [
      {
        name: "sexes add up to all",
        groupBy: ["year", "age_band"],
        parts: SEXES,
        total: ALL_SEXES,
        columns: same(["patients", ...NDR_TECH, "with_pump_and_cgm"]),
        minLines: 8 * 6 * 6,
      },
      {
        name: "band 0-19 equals the national youth cohort",
        groupBy: ["year"],
        parts: { sex: ["all"], age_band: ["0-19"] },
        total: { table: "t1d-ndr-trends", where: { cohort: ["youth_0_19_insulin_only"] } },
        columns: same(["patients", ...NDR_TECH]),
        minLines: 8 * 5,
      },
      {
        name: "bands to 39 add up to the national cohort to 39",
        groupBy: ["year"],
        parts: { sex: ["all"], age_band: ["0-19", "20-29", "30-39"] },
        total: { table: "t1d-ndr-trends", where: { cohort: ["insulin_only_0_39"] } },
        columns: same(["patients", ...NDR_TECH]),
        minLines: 8 * 5,
      },
      {
        name: "all bands add up to the national cohort",
        groupBy: ["year"],
        parts: { sex: ["all"] },
        total: { table: "t1d-ndr-trends", where: { cohort: ["insulin_only_all"] } },
        columns: same(["patients", ...NDR_TECH]),
        minLines: 8 * 5,
      },
    ],
  }),
  "t1d-ndr-pediatric-age-bands": own(NDR, {
    subsets: [
      ...within([...NDR_TECH, "with_pump_and_cgm"], "patients"),
      ...within(["with_cgm", "with_fgm"], "with_any_sensor"),
      ["with_pump_and_cgm", "with_pump"],
      ["with_pump_and_cgm", "with_cgm"],
    ],
    splits: [
      {
        name: "sexes add up to all",
        groupBy: ["year", "age_band"],
        parts: SEXES,
        total: ALL_SEXES,
        columns: same(["patients", ...NDR_TECH, "with_pump_and_cgm"]),
        minLines: 11 * 4 * 6,
      },
      {
        name: "five-year bands add up to band 0-19 by sex",
        groupBy: ["year", "sex"],
        total: { table: "t1d-ndr-age-sex-tech", where: { age_band: ["0-19"] } },
        columns: same(["patients", ...NDR_TECH, "with_pump_and_cgm"]),
        minLines: 8 * 3 * 6,
      },
      {
        name: "five-year bands add up to the national youth cohort",
        groupBy: ["year"],
        parts: { sex: ["all"] },
        total: { table: "t1d-ndr-trends", where: { cohort: ["youth_0_19_insulin_only"] } },
        columns: same(["patients", ...NDR_TECH]),
        minLines: 11 * 5,
      },
    ],
  }),
};
