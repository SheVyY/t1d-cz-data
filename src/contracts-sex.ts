// Zod contracts of the three NDR tables split by sex (#258).
// Why separate rules: a female or male row is small far more often than an all-sex row, so every
// difference of two printed counts is checked too, and the flag must never name a secondary cell.
import { z } from "zod";
import { pctSchema, safeNonSmallCount } from "./contracts-shared.ts";

const SexSchema = z.enum(["all", "male", "female"]);
// Why no `secondary`: as in `sdc.ts`, the public flag must not tell which row of a pair was small.
const SplitFlagSchema = z.enum(["none", "partial", "primary"]);
const yearSchema = z.number().int().min(2010).max(2100);
const ciSchema = pctSchema.nullable();

type Row = Readonly<Record<string, unknown>>;
type Pair = readonly [minuend: string, subtrahend: string];

/** The columns of one split table that the row rules read. */
type SplitSpec = {
  den: string;
  counts: readonly string[];
  /** Differences of two printed counts that count people too. */
  pairs: readonly Pair[];
  /** `[pct, part, den]`: a share is printed only with both of its counts. */
  shares: readonly (readonly [string, string, string])[];
  /** CGM + FGM - any sensor: people with both sensors in one year. */
  bothSensors: readonly [string, string, string];
};

const num = (row: Row, col: string) => (typeof row[col] === "number" ? (row[col] as number) : null);
const isSmall = (n: number) => n > 0 && n < 5;

function refineSplitRow(spec: SplitSpec) {
  return (row: Row, ctx: z.RefinementCtx) => {
    const where = [row.year, row.region_code, row.cohort, row.sex]
      .filter((v) => v !== undefined)
      .join("/");
    const fail = (message: string) =>
      ctx.addIssue({ code: "custom", message: `${where}: ${message}` });
    const den = num(row, spec.den);
    if ((row.suppression_flag === "primary") !== (den === null)) {
      fail(`suppression_flag is primary exactly when ${spec.den} is withheld`);
    }
    if (den === null && Object.keys(row).some((k) => typeof row[k] === "number" && k !== "year")) {
      fail(`a row without ${spec.den} prints no other number`);
    }
    if (row.suppression_flag === "none" && spec.counts.some((c) => num(row, c) === null)) {
      fail("suppression_flag none with a withheld count");
    }
    for (const [a, b] of spec.pairs) {
      const x = num(row, a);
      const y = num(row, b);
      if (x !== null && y !== null && isSmall(x - y)) fail(`${a} - ${b} exposes 1..4 people`);
    }
    const [cgm, fgm, any] = spec.bothSensors.map((c) => num(row, c));
    if (cgm != null && fgm != null && any != null && isSmall(cgm + fgm - any)) {
      fail("CGM + FGM - any sensor exposes 1..4 people with both sensors");
    }
    for (const [share, part, total] of spec.shares) {
      if (num(row, share) !== null && (num(row, part) === null || num(row, total) === null)) {
        fail(`${share} must be null when ${part} or ${total} is withheld`);
      }
    }
  };
}

const minus = (den: string, cols: readonly string[]): Pair[] => cols.map((c) => [den, c] as const);
const SENSOR_OVERLAPS: readonly Pair[] = [
  ["with_any_sensor", "with_cgm"],
  ["with_any_sensor", "with_fgm"],
];
const DEVICE_COUNTS = ["with_pump", "with_cgm", "with_fgm", "with_any_sensor"] as const;
const DEVICE_SHARES = [
  ["pct_pump", "with_pump", "patients"],
  ["pct_any_sensor", "with_any_sensor", "patients"],
] as const;
const BOTH_SENSORS = ["with_cgm", "with_fgm", "with_any_sensor"] as const;
const COHORTS = [
  "youth_0_19_insulin_only",
  "youth_0_19",
  "insulin_only_0_39",
  "insulin_only_all",
] as const;

/** One row of `t1d-ndr-trends-by-sex`. */
export const NdrTrendBySexRowSchema = z
  .strictObject({
    year: yearSchema,
    cohort: z.enum([...COHORTS, "all_dm"]),
    sex: SexSchema,
    suppression_flag: SplitFlagSchema,
    patients: safeNonSmallCount,
    with_insulin: safeNonSmallCount,
    with_pump: safeNonSmallCount,
    with_cgm: safeNonSmallCount,
    with_fgm: safeNonSmallCount,
    with_any_sensor: safeNonSmallCount,
    deaths_in_year: safeNonSmallCount,
    pct_pump: pctSchema.nullable(),
    pct_any_sensor: pctSchema.nullable(),
  })
  .superRefine(
    refineSplitRow({
      den: "patients",
      counts: ["with_insulin", ...DEVICE_COUNTS, "deaths_in_year"],
      pairs: [...minus("patients", ["with_insulin", ...DEVICE_COUNTS]), ...SENSOR_OVERLAPS],
      shares: DEVICE_SHARES,
      bothSensors: BOTH_SENSORS,
    })
  );

/** One row of `t1d-ndr-by-region-sex`. */
export const NdrRegionSexRowSchema = z
  .strictObject({
    year: yearSchema,
    region_code: z.string().regex(/^CZ\d{3}$/),
    region_name: z.string().min(1),
    cohort: z.enum(COHORTS),
    sex: SexSchema,
    suppression_flag: SplitFlagSchema,
    patients: safeNonSmallCount,
    with_pump: safeNonSmallCount,
    with_cgm: safeNonSmallCount,
    with_fgm: safeNonSmallCount,
    with_any_sensor: safeNonSmallCount,
    pct_pump: pctSchema.nullable(),
    pct_any_sensor: pctSchema.nullable(),
    pct_pump_ci_low: ciSchema,
    pct_pump_ci_high: ciSchema,
    cgm_share_ci_low: ciSchema,
    cgm_share_ci_high: ciSchema,
  })
  .superRefine(
    refineSplitRow({
      den: "patients",
      counts: DEVICE_COUNTS,
      pairs: [...minus("patients", DEVICE_COUNTS), ...SENSOR_OVERLAPS],
      // An interval gives its count back as surely as a share does.
      shares: [
        ...DEVICE_SHARES,
        ["pct_pump_ci_low", "with_pump", "patients"],
        ["pct_pump_ci_high", "with_pump", "patients"],
        ["cgm_share_ci_low", "with_any_sensor", "patients"],
        ["cgm_share_ci_high", "with_any_sensor", "patients"],
      ],
      bothSensors: BOTH_SENSORS,
    })
  );

const Y0_COUNTS = [
  "with_sensor_y0",
  "with_cgm_y0",
  "with_fgm_y0",
  "with_pump_y0",
  "with_pump_and_cgm_y0",
] as const;

/** One row of `t1d-ndr-onset-adoption-by-sex`. */
export const NdrYouthOnsetBySexRowSchema = z
  .strictObject({
    year: yearSchema,
    sex: SexSchema,
    suppression_flag: SplitFlagSchema,
    new_patients: safeNonSmallCount,
    with_sensor_y0: safeNonSmallCount,
    with_cgm_y0: safeNonSmallCount,
    with_fgm_y0: safeNonSmallCount,
    with_pump_y0: safeNonSmallCount,
    with_pump_and_cgm_y0: safeNonSmallCount,
    pct_sensor_y0: pctSchema.nullable(),
    pct_cgm_y0: pctSchema.nullable(),
    pct_pump_y0: pctSchema.nullable(),
    pct_pump_and_cgm_y0: pctSchema.nullable(),
    observed_y1: safeNonSmallCount,
    pct_sensor_y1: pctSchema.nullable(),
    pct_pump_y1: pctSchema.nullable(),
    pct_pump_and_cgm_y1: pctSchema.nullable(),
  })
  .superRefine(
    refineSplitRow({
      den: "new_patients",
      // Not observed_y1: the latest year has no follow-up year yet, so it is empty, not withheld.
      counts: Y0_COUNTS,
      pairs: [
        ...minus("new_patients", [...Y0_COUNTS, "observed_y1"]),
        ["with_sensor_y0", "with_cgm_y0"],
        ["with_sensor_y0", "with_fgm_y0"],
        ["with_pump_y0", "with_pump_and_cgm_y0"],
        ["with_cgm_y0", "with_pump_and_cgm_y0"],
        ["with_sensor_y0", "with_pump_and_cgm_y0"],
      ],
      shares: [
        ["pct_sensor_y0", "with_sensor_y0", "new_patients"],
        ["pct_cgm_y0", "with_cgm_y0", "new_patients"],
        ["pct_pump_y0", "with_pump_y0", "new_patients"],
        ["pct_pump_and_cgm_y0", "with_pump_and_cgm_y0", "new_patients"],
        ...["pct_sensor_y1", "pct_pump_y1", "pct_pump_and_cgm_y1"].map(
          (c) => [c, "observed_y1", "observed_y1"] as const
        ),
      ],
      bothSensors: ["with_cgm_y0", "with_fgm_y0", "with_sensor_y0"],
    })
  );

/**
 * Cells where female + male differs from the all-sex row, all three printed.
 * Why: the register has no record without sex, so any gap means a broken split.
 */
export function sexSumMismatches(
  rows: readonly Row[],
  keyCols: readonly string[],
  countCols: readonly string[]
): string[] {
  const bySex = new Map<string, Map<string, Row>>();
  for (const row of rows) {
    const key = keyCols.map((c) => String(row[c])).join("|");
    bySex.set(key, (bySex.get(key) ?? new Map()).set(String(row.sex), row));
  }
  const out: string[] = [];
  for (const [key, sexes] of bySex) {
    for (const col of countCols) {
      const all = num(sexes.get("all") ?? {}, col);
      const male = num(sexes.get("male") ?? {}, col);
      const female = num(sexes.get("female") ?? {}, col);
      if (all !== null && male !== null && female !== null && male + female !== all) {
        out.push(`${key}|${col}`);
      }
    }
  }
  return out;
}

type SplitCheck = readonly [
  name: string,
  schema: z.ZodType,
  keys: readonly string[],
  counts: readonly string[],
];
const TREND_CHECK: SplitCheck = [
  "t1d-ndr-trends-by-sex",
  NdrTrendBySexRowSchema,
  ["year", "cohort"],
  ["patients", "with_insulin", ...DEVICE_COUNTS, "deaths_in_year"],
];
const REGION_CHECK: SplitCheck = [
  "t1d-ndr-by-region-sex",
  NdrRegionSexRowSchema,
  ["year", "region_code", "cohort"],
  ["patients", ...DEVICE_COUNTS],
];
const ONSET_CHECK: SplitCheck = [
  "t1d-ndr-onset-adoption-by-sex",
  NdrYouthOnsetBySexRowSchema,
  ["year"],
  ["new_patients", ...Y0_COUNTS, "observed_y1"],
];

/** Parses the three split tables and fails when female + male differs from the all-sex row. */
export function assertSexSplitContracts(tables: {
  trendsBySex: readonly object[];
  byRegionSex: readonly object[];
  youthOnsetBySex: readonly object[];
}): void {
  const runs = [
    [TREND_CHECK, tables.trendsBySex],
    [REGION_CHECK, tables.byRegionSex],
    [ONSET_CHECK, tables.youthOnsetBySex],
  ] as const;
  for (const [[name, schema, keys, counts], rows] of runs) {
    for (const row of rows) schema.parse(row);
    const bad = sexSumMismatches(rows as Row[], keys, counts);
    if (bad.length > 0) {
      throw new Error(`${name}: ženy + muži ≠ celkem v ${bad.length} buňkách (první ${bad[0]})`);
    }
  }
}
