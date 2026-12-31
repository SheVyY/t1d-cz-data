// Net rules of the three NDR tables split by sex (#258). Why each split is here: female + male
// must equal the all-sex row, and the all-sex row must equal the older table, so a hidden female
// cell is never one subtraction away from two published numbers.
import { readFileSync } from "node:fs";
import path from "node:path";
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

const TREND_COUNTS = ["patients", "with_insulin", ...NDR_TECH, "deaths_in_year"];
const REGION_COUNTS = ["patients", ...NDR_TECH];
const ONSET_COUNTS = [
  "new_patients",
  "with_sensor_y0",
  "with_cgm_y0",
  "with_fgm_y0",
  "with_pump_y0",
  "with_pump_and_cgm_y0",
  "observed_y1",
];
const TREND_YEARS = 16;
// Female and male are printed only where all sexes count at least 10 (SPLIT_MIN_TOTAL in src),
// written out here because the net uses nothing from src.
const MIN_TOTAL = 10;
const ONSET_YEARS = 13;

/** Classification of the sex-split NDR tables, merged into the net's CLASSIFICATION. */
/** Years of the pooled window, read from the published table so that it follows new data. */
function windowYears(): string[] {
  const file = path.join(process.cwd(), "data", "processed", "t1d-ndr-onset-by-age.json");
  const { rows } = JSON.parse(readFileSync(file, "utf8")) as { rows: { window: string }[] };
  const [first, last] = rows[0]!.window.split("-").map(Number) as [number, number];
  return Array.from({ length: last - first + 1 }, (_, i) => String(first + i));
}

export const SEX_SPLIT_CLASSIFICATION: Readonly<Record<string, TableClass>> = {
  "t1d-ndr-trends-by-sex": own(NDR, {
    subsets: [
      ...within(["with_insulin", ...NDR_TECH], "patients"),
      ...within(["with_cgm", "with_fgm"], "with_any_sensor"),
    ],
    splits: [
      {
        name: "sexes add up to all",
        groupBy: ["year", "cohort"],
        parts: SEXES,
        total: ALL_SEXES,
        minTotal: MIN_TOTAL,
        columns: same(TREND_COUNTS),
        minLines: TREND_YEARS * 5 * TREND_COUNTS.length,
      },
      {
        name: "all-sex rows equal the national trends",
        groupBy: ["year", "cohort"],
        parts: { sex: ["all"] },
        total: { table: "t1d-ndr-trends" },
        columns: same(TREND_COUNTS),
        minLines: TREND_YEARS * 5 * TREND_COUNTS.length,
      },
    ],
  }),
  "t1d-ndr-by-region-sex": own(NDR, {
    subsets: [
      ...within(NDR_TECH, "patients"),
      ...within(["with_cgm", "with_fgm"], "with_any_sensor"),
    ],
    splits: [
      {
        name: "sexes add up to all",
        groupBy: ["year", "region_code", "cohort"],
        parts: SEXES,
        total: ALL_SEXES,
        minTotal: MIN_TOTAL,
        columns: same(REGION_COUNTS),
        minLines: TREND_YEARS * 14 * 4 * REGION_COUNTS.length,
      },
      {
        name: "regions add up to the national cohort by sex",
        groupBy: ["year", "cohort", "sex"],
        total: { table: "t1d-ndr-trends-by-sex" },
        columns: same(REGION_COUNTS),
        minLines: TREND_YEARS * 4 * 3 * REGION_COUNTS.length,
      },
    ],
  }),
  "t1d-ndr-onset-adoption-by-sex": own(NDR, {
    subsets: [
      ...within(ONSET_COUNTS.slice(1), "new_patients"),
      ...within(["with_cgm_y0", "with_fgm_y0"], "with_sensor_y0"),
      ["with_pump_and_cgm_y0", "with_pump_y0"],
      ["with_pump_and_cgm_y0", "with_cgm_y0"],
    ],
    splits: [
      {
        name: "sexes add up to all",
        groupBy: ["year"],
        parts: SEXES,
        total: ALL_SEXES,
        minTotal: MIN_TOTAL,
        columns: same(ONSET_COUNTS),
        // The latest year has no follow-up year yet, so its observed_y1 line is empty.
        minLines: ONSET_YEARS * ONSET_COUNTS.length - 1,
      },
      {
        // The pooled table also publishes these counts, by five-year age band.
        name: "window years add up to the pediatric bands of onset-by-age",
        groupBy: ["sex"],
        parts: { year: windowYears() },
        total: {
          table: "t1d-ndr-onset-by-age",
          where: { age_band: ["0-4", "5-9", "10-14", "15-19"] },
        },
        columns: {
          new_patients: "new_patients_y0",
          with_sensor_y0: "with_sensor_y0",
          with_pump_y0: "with_pump_y0",
        },
        minLines: 3 * 3,
      },
      {
        name: "all-sex rows equal onset adoption",
        groupBy: ["year"],
        parts: { sex: ["all"] },
        total: { table: "t1d-ndr-onset-adoption" },
        columns: same(ONSET_COUNTS),
        minLines: ONSET_YEARS * ONSET_COUNTS.length - 1,
      },
    ],
  }),
};
