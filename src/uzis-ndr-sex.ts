// Female and male rows of the UZIS NDR trends, regions and youth onset (#258), published as three
// new tables whose `all` rows are the existing published rows, unchanged.
// Why: each sex first gets the usual `< 5` protection of its table; the cross-table audit then
// withholds more female/male cells until none can be recomputed from the all-sex row, the age-band
// tables, the strict cohort, the onset window or the regional and district sums.
import { assertNoSmallCells, isSmallCell, pct, type SuppressionFlag } from "./regions.ts";
import type { NdrDistrictSdcRow, NdrRegionSdcRow, NdrTrendSdcRow } from "./sdc.ts";
import { attachWilsonConfidenceIntervals } from "./stats.ts";
import type {
  NdrAgeSexTechRow,
  NdrSexStratum,
  RawAgeSexTechBucket,
} from "./uzis-ndr-demographics.ts";
import {
  finalizeYouthOnsetRows,
  type NdrYouthOnsetRow,
  type RawOnsetBucket,
} from "./uzis-ndr-onset.ts";
import type {
  NdrOnsetByAgeRow,
  NdrPediatricAgeBandRow,
  OnsetByAgeRaw,
  RawPedBucket,
} from "./uzis-ndr-pediatric.ts";
import {
  finalizeTrendRows,
  protectRegionRows,
  type RawRegionBucket,
  type RawTrendBucket,
} from "./uzis-ndr-rows.ts";
import { auditSexSplit, type SexSplitAuditReport } from "./uzis-ndr-sex-audit.ts";
import {
  AUDIT_COLS,
  type AuditPrefix,
  cellKey,
  NdrCellBook,
  SPLIT_SEXES,
} from "./uzis-ndr-sex-cells.ts";
import type { NdrStrictInsulinOnlyRow, RawStrictBucket } from "./uzis-ndr-strict.ts";

/** Wilson 95 % intervals of the regional pump and sensor shares. */
type RegionCi = {
  pct_pump_ci_low: number | null;
  pct_pump_ci_high: number | null;
  cgm_share_ci_low: number | null;
  cgm_share_ci_high: number | null;
};

/** One row of `t1d-ndr-trends-by-sex`. */
export type NdrTrendBySexRow = {
  year: number;
  cohort: NdrTrendSdcRow["cohort"];
  sex: NdrSexStratum;
  suppression_flag: SuppressionFlag;
  patients: number | null;
  with_insulin: number | null;
  with_pump: number | null;
  with_cgm: number | null;
  with_fgm: number | null;
  with_any_sensor: number | null;
  deaths_in_year: number | null;
  pct_pump: number | null;
  pct_any_sensor: number | null;
};

/** One row of `t1d-ndr-by-region-sex`. */
export type NdrRegionSexRow = {
  year: number;
  region_code: string;
  region_name: string;
  cohort: NdrRegionSdcRow["cohort"];
  sex: NdrSexStratum;
  suppression_flag: SuppressionFlag;
  patients: number | null;
  with_pump: number | null;
  with_cgm: number | null;
  with_fgm: number | null;
  with_any_sensor: number | null;
  pct_pump: number | null;
  pct_any_sensor: number | null;
} & RegionCi;

/** One row of `t1d-ndr-onset-adoption-by-sex`. */
export type NdrYouthOnsetBySexRow = { year: number; sex: NdrSexStratum } & Omit<
  NdrYouthOnsetRow,
  "year"
>;

type AnyRow = Readonly<Record<string, unknown>>;
type Linked<R, P> = { readonly raw: readonly R[]; readonly published: readonly P[] };

/** Raw district counts of the latest year, including records without a district (`CZ0999`). */
export type RawDistrictBucket = {
  year: number;
  region_code: string;
  district_code: string;
  cohort: string;
  patients: number;
  with_pump: number;
  with_any_sensor: number;
};

/** Raw counts and published rows of every NDR table the sex split is linked to. */
export type SexSplitInput = {
  trendRaw: (sex: NdrSexStratum) => ReadonlyMap<string, RawTrendBucket>;
  regionRaw: (sex: NdrSexStratum) => ReadonlyMap<string, RawRegionBucket>;
  onsetRaw: ReadonlyMap<NdrSexStratum, readonly RawOnsetBucket[]>;
  trends: readonly NdrTrendSdcRow[];
  regions: readonly (NdrRegionSdcRow & RegionCi)[];
  onset: readonly NdrYouthOnsetRow[];
  ageSexTech: Linked<RawAgeSexTechBucket, NdrAgeSexTechRow>;
  pediatric: Linked<RawPedBucket, NdrPediatricAgeBandRow>;
  strict: Linked<RawStrictBucket, NdrStrictInsulinOnlyRow>;
  onsetByAge: {
    readonly raw: OnsetByAgeRaw | null;
    readonly published: readonly NdrOnsetByAgeRow[];
  };
  districts: Linked<RawDistrictBucket, NdrDistrictSdcRow>;
  latestYear: number;
};

/** The three new tables and what the audit did. */
export type SexSplitTables = {
  trendsBySex: NdrTrendBySexRow[];
  byRegionSex: NdrRegionSexRow[];
  youthOnsetBySex: NdrYouthOnsetBySexRow[];
  report: SexSplitAuditReport;
};

/** The split tables of a build without the NDR file. */
export function emptySexSplit(): {
  trendsBySex: NdrTrendBySexRow[];
  byRegionSex: NdrRegionSexRow[];
  youthOnsetBySex: NdrYouthOnsetBySexRow[];
  sexAudit: SexSplitAuditReport;
} {
  return {
    trendsBySex: [],
    byRegionSex: [],
    youthOnsetBySex: [],
    sexAudit: {
      equations: [],
      targets: 0,
      preExisting: [],
      pinnedCells: 0,
      hiddenUnits: 0,
      hiddenCells: 0,
      pairsUnderMin: 0,
      ms: 0,
    },
  };
}

const trendId = (r: AnyRow) => `${r.year}|${r.cohort}`;
const regionId = (r: AnyRow) => `${r.year}|${r.region_code}|${r.cohort}`;
const onsetId = (r: AnyRow) => `${r.year}`;
const bandId = (r: AnyRow) => `${r.year}|${r.age_band}`;
const districtId = (r: AnyRow) => `${r.year}|${r.region_code}|${r.district_code}|${r.cohort}`;
const sexOf = (r: AnyRow) => (r.sex ?? "all") as NdrSexStratum;

/** A row of one sex after its own `< 5` protection, before the audit. */
type Protected = { row: AnyRow; flag: SuppressionFlag };

/** Builds the female/male tables, audits them against every linked table and adds the all rows. */
export function buildSexSplitTables(input: SexSplitInput): SexSplitTables {
  const book = new NdrCellBook();
  registerLinked(book, "B", input.ageSexTech, bandId);
  registerLinked(book, "P", input.pediatric, bandId);
  registerLinked(book, "S", input.strict, bandId);
  registerLinked(
    book,
    "A",
    {
      raw: [...(input.onsetByAge.raw?.buckets.values() ?? [])],
      published: input.onsetByAge.published,
    },
    (r) => String(r.age_band)
  );
  registerLinked(book, "D", input.districts, districtId);

  const trendAll = input.trendRaw("all");
  const regionAll = input.regionRaw("all");
  const onsetAll = new Map((input.onsetRaw.get("all") ?? []).map((r) => [onsetId(r), r]));
  const split = {
    T: perSex((sex) => protectTrends(withZeros("T", trendAll, input.trendRaw(sex)))),
    R: perSex((sex) => protectRegions(withZeros("R", regionAll, input.regionRaw(sex)))),
    O: perSex((sex) => {
      const own = new Map((input.onsetRaw.get(sex) ?? []).map((r) => [onsetId(r), r]));
      return protectOnset(withZeros("O", onsetAll, own));
    }),
  };
  registerSplit(book, "T", trendAll, input.trends, trendId, (sex) => input.trendRaw(sex), split.T);
  registerSplit(
    book,
    "R",
    regionAll,
    input.regions,
    regionId,
    (sex) => input.regionRaw(sex),
    split.R
  );
  registerSplit(book, "O", onsetAll, input.onset, onsetId, (sex) => onsetMap(input, sex), split.O);

  const before = new Map(book.published);
  // Before the audit, so it searches for leaks in what is actually printed.
  book.pairSplitHiding();
  const report = auditSexSplit(book, {
    latestYear: input.latestYear,
    onsetWindow: input.onsetByAge.raw,
  });
  const read = (prefix: AuditPrefix, id: string, sex: NdrSexStratum) => ({
    get: (col: string): number | null => {
      const value = book.published.get(cellKey(prefix, id, sex, col));
      return typeof value === "number" ? value : null;
    },
    touched: AUDIT_COLS[prefix].some(({ col }) => {
      const key = cellKey(prefix, id, sex, col);
      return typeof before.get(key) === "number" && book.published.get(key) === null;
    }),
  });

  const trendsBySex = input.trends.flatMap((r) => [
    trendRow(r, "all", trendFlag(r), (col) => r[col as keyof NdrTrendSdcRow] as number | null),
    ...SPLIT_SEXES.map((sex) => {
      const cell = read("T", trendId(r), sex);
      const den = cell.get("patients");
      const flag = finalFlag(split.T.get(sex)!.get(trendId(r))!.flag, cell.touched, den);
      return trendRow(r, sex, flag, cell.get);
    }),
  ]);
  const byRegionSex = input.regions.flatMap((r) => {
    const splitRows = SPLIT_SEXES.map((sex) => {
      const cell = read("R", regionId(r), sex);
      const den = cell.get("patients");
      const flag = finalFlag(split.R.get(sex)!.get(regionId(r))!.flag, cell.touched, den);
      return regionRow(r, sex, flag, cell.get);
    });
    return [
      {
        ...regionRow(
          r,
          "all",
          r.suppression_flag,
          (col) => r[col as keyof typeof r] as number | null
        ),
        ...ciOf(r),
      },
      ...attachWilsonConfidenceIntervals(splitRows),
    ];
  });
  const youthOnsetBySex = input.onset.flatMap((r) => [
    { year: r.year, sex: "all" as const, ...withoutYear(r) },
    ...SPLIT_SEXES.map((sex) => {
      const cell = read("O", onsetId(r), sex);
      const den = cell.get("new_patients");
      const flag = finalFlag(split.O.get(sex)!.get(onsetId(r))!.flag, cell.touched, den);
      return onsetRow(r.year, sex, flag, cell.get);
    }),
  ]);

  // Why female and male rows only: the all rows are byte copies of the older tables, which own
  // their protection; asserting them here would fail synthetic fixtures the older tables accept.
  const splitOnly = <T extends { sex: NdrSexStratum }>(rows: T[]) =>
    rows.filter((row) => row.sex !== "all");
  assertNoSmallCells("t1d-ndr-trends-by-sex", splitOnly(trendsBySex), [
    "patients",
    "with_insulin",
    "with_pump",
    "with_cgm",
    "with_fgm",
    "with_any_sensor",
    "deaths_in_year",
  ]);
  assertNoSmallCells("t1d-ndr-by-region-sex", splitOnly(byRegionSex), [
    "patients",
    "with_pump",
    "with_cgm",
    "with_fgm",
    "with_any_sensor",
  ]);
  assertNoSmallCells("t1d-ndr-onset-adoption-by-sex", splitOnly(youthOnsetBySex), [
    "new_patients",
    "with_sensor_y0",
    "with_cgm_y0",
    "with_fgm_y0",
    "with_pump_y0",
    "with_pump_and_cgm_y0",
    "observed_y1",
  ]);
  return { trendsBySex, byRegionSex, youthOnsetBySex, report };
}

const perSex = (build: (sex: NdrSexStratum) => Map<string, Protected>) =>
  new Map(SPLIT_SEXES.map((sex) => [sex, build(sex)]));

const onsetMap = (input: SexSplitInput, sex: NdrSexStratum) =>
  new Map((input.onsetRaw.get(sex) ?? []).map((r) => [onsetId(r), r]));

/** Every all-sex row id gets a bucket for this sex too: a sex without records counts as zeros. */
function withZeros<T extends object>(
  prefix: AuditPrefix,
  all: ReadonlyMap<string, T>,
  own: ReadonlyMap<string, T>
): Map<string, T> {
  const zeros = Object.fromEntries(AUDIT_COLS[prefix].map(({ col }) => [col, 0]));
  return new Map([...all].map(([key, row]) => [key, own.get(key) ?? { ...row, ...zeros }]));
}

/** One sex of the trends with the protection of `t1d-ndr-trends`, plus small totals withheld. */
function protectTrends(raw: ReadonlyMap<string, RawTrendBucket>): Map<string, Protected> {
  const out = new Map<string, Protected>();
  for (const r of finalizeTrendRows(raw)) {
    // The all-sex totals are far above 5; a sex can be small, so its totals get the usual check.
    if (isSmallCell(r.patients)) {
      out.set(trendId(r), { row: { ...r, ...nulls(AUDIT_COLS.T) }, flag: "primary" });
      continue;
    }
    const insulinSmall = isSmallCell(r.with_insulin) || isSmallCell(r.patients - r.with_insulin);
    const row = { ...r, with_insulin: insulinSmall ? null : r.with_insulin };
    out.set(trendId(r), { row, flag: trendFlag(row) });
  }
  return out;
}

function protectRegions(raw: ReadonlyMap<string, RawRegionBucket>): Map<string, Protected> {
  return new Map(
    protectRegionRows(raw).map((r) => [regionId(r), { row: r, flag: r.suppression_flag }])
  );
}

function protectOnset(raw: ReadonlyMap<string, RawOnsetBucket>): Map<string, Protected> {
  const rows = finalizeYouthOnsetRows([...raw.values()].sort((a, b) => a.year - b.year));
  return new Map(rows.map((r) => [onsetId(r), { row: r, flag: r.suppression_flag }]));
}

const nulls = (cols: readonly { col: string }[]) =>
  Object.fromEntries(cols.map(({ col }) => [col, null]));

/** `partial` when a trend count is withheld; the trends table itself has no flag column. */
function trendFlag(row: AnyRow): SuppressionFlag {
  if (row.patients === null) return "primary";
  return AUDIT_COLS.T.some(({ col }) => row[col] === null) ? "partial" : "none";
}

/**
 * Flag after the audit: a row it emptied is `primary`, a row it thinned is at least `partial`.
 * Why not `secondary`: as in `sdc.ts`, the public flag must not tell which row was small.
 */
function finalFlag(base: SuppressionFlag, touched: boolean, den: number | null): SuppressionFlag {
  if (!touched) return base;
  if (den === null) return "primary";
  return base === "none" ? "partial" : base;
}

/** Records the linked table's raw counts and what its published rows reveal. */
function registerLinked(
  book: NdrCellBook,
  prefix: AuditPrefix,
  table: Linked<AnyRow, AnyRow>,
  idOf: (row: AnyRow) => string
): void {
  const printed = new Map(table.published.map((row) => [`${idOf(row)}#${sexOf(row)}`, row]));
  for (const row of table.raw) book.addRaw(prefix, idOf(row), sexOf(row), row);
  const done = new Set<string>();
  for (const row of [...table.raw, ...table.published]) {
    const key = `${idOf(row)}#${sexOf(row)}`;
    if (done.has(key)) continue;
    done.add(key);
    book.publish(prefix, idOf(row), sexOf(row), printed.get(key));
  }
}

/** Records one split table: raw counts of all three strata, the published all rows, the sex rows. */
function registerSplit(
  book: NdrCellBook,
  prefix: "T" | "R" | "O",
  rawAll: ReadonlyMap<string, AnyRow>,
  published: readonly AnyRow[],
  idOf: (row: AnyRow) => string,
  rawOfSex: (sex: NdrSexStratum) => ReadonlyMap<string, AnyRow>,
  split: ReadonlyMap<NdrSexStratum, ReadonlyMap<string, Protected>>
): void {
  for (const row of rawAll.values()) book.addRaw(prefix, idOf(row), "all", row);
  for (const sex of SPLIT_SEXES) {
    for (const row of rawOfSex(sex).values()) book.addRaw(prefix, idOf(row), sex, row);
  }
  const printed = new Map(published.map((row) => [idOf(row), row]));
  for (const id of new Set([...[...rawAll.values()].map(idOf), ...printed.keys()])) {
    book.publish(prefix, id, "all", printed.get(id));
    for (const sex of SPLIT_SEXES) book.publish(prefix, id, sex, split.get(sex)?.get(id)?.row);
  }
}

type Get = (col: string) => number | null;
const share = (part: number | null, total: number | null) =>
  part === null || total === null ? null : pct(part, total);

function trendRow(
  r: NdrTrendSdcRow,
  sex: NdrSexStratum,
  flag: SuppressionFlag,
  get: Get
): NdrTrendBySexRow {
  const patients = get("patients");
  const with_pump = get("with_pump");
  const with_any_sensor = get("with_any_sensor");
  return {
    year: r.year,
    cohort: r.cohort,
    sex,
    suppression_flag: flag,
    patients,
    with_insulin: get("with_insulin"),
    with_pump,
    with_cgm: get("with_cgm"),
    with_fgm: get("with_fgm"),
    with_any_sensor,
    deaths_in_year: get("deaths_in_year"),
    // The all rows keep their published shares; female and male shares follow their counts.
    pct_pump: sex === "all" ? r.pct_pump : share(with_pump, patients),
    pct_any_sensor: sex === "all" ? r.pct_any_sensor : share(with_any_sensor, patients),
  };
}

function regionRow(
  r: NdrRegionSdcRow,
  sex: NdrSexStratum,
  flag: SuppressionFlag,
  get: Get
): Omit<NdrRegionSexRow, keyof RegionCi> {
  const patients = get("patients");
  const with_pump = get("with_pump");
  const with_any_sensor = get("with_any_sensor");
  return {
    year: r.year,
    region_code: r.region_code,
    region_name: r.region_name,
    cohort: r.cohort,
    sex,
    suppression_flag: flag,
    patients,
    with_pump,
    with_cgm: get("with_cgm"),
    with_fgm: get("with_fgm"),
    with_any_sensor,
    pct_pump: sex === "all" ? r.pct_pump : share(with_pump, patients),
    pct_any_sensor: sex === "all" ? r.pct_any_sensor : share(with_any_sensor, patients),
  };
}

const ciOf = (r: RegionCi): RegionCi => ({
  pct_pump_ci_low: r.pct_pump_ci_low,
  pct_pump_ci_high: r.pct_pump_ci_high,
  cgm_share_ci_low: r.cgm_share_ci_low,
  cgm_share_ci_high: r.cgm_share_ci_high,
});

const withoutYear = ({ year: _year, ...rest }: NdrYouthOnsetRow) => rest;

function onsetRow(
  year: number,
  sex: NdrSexStratum,
  flag: SuppressionFlag,
  get: Get
): NdrYouthOnsetBySexRow {
  const n = get("new_patients");
  const observed = get("observed_y1");
  const y0 = {
    with_sensor_y0: get("with_sensor_y0"),
    with_cgm_y0: get("with_cgm_y0"),
    with_fgm_y0: get("with_fgm_y0"),
    with_pump_y0: get("with_pump_y0"),
    with_pump_and_cgm_y0: get("with_pump_and_cgm_y0"),
  };
  return {
    year,
    sex,
    suppression_flag: flag,
    new_patients: n,
    ...y0,
    pct_sensor_y0: share(y0.with_sensor_y0, n),
    pct_cgm_y0: share(y0.with_cgm_y0, n),
    pct_pump_y0: share(y0.with_pump_y0, n),
    pct_pump_and_cgm_y0: share(y0.with_pump_and_cgm_y0, n),
    observed_y1: observed,
    // Y+1 counts stay unprinted, as in the all-sex table; only their shares are published.
    pct_sensor_y1: share(get("with_sensor_y1"), observed),
    pct_pump_y1: share(get("with_pump_y1"), observed),
    pct_pump_and_cgm_y1: share(get("with_pump_and_cgm_y1"), observed),
  };
}
