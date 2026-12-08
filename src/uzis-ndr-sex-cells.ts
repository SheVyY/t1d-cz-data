// Cell book of the UZIS NDR sex split audit (#258): every count of the linked NDR tables as one
// keyed cell with its raw value, what the published tables reveal of it, and the exact linear
// relations between the tables.
// Why: a female or male value withheld in a new table must not be recoverable from the all-sex
// tables, the age-band tables or the regional sums that are already published.
import type { CellValues, Equation, Term } from "./linear-audit.ts";
import { NDR_AGE_BANDS, type NdrSexStratum } from "./uzis-ndr-demographics.ts";
import { ONSET_AGE_BANDS, PEDIATRIC_AGE_BANDS } from "./uzis-ndr-pediatric.ts";
import { NDR_STRICT_AGE_BANDS } from "./uzis-ndr-strict.ts";

/**
 * Tables in the audit: T trends, R regions, O youth onset (the three split by sex here),
 * B age-sex-tech, P pediatric bands, S strict cohort, A onset by age, D districts.
 */
export type AuditPrefix = "T" | "R" | "O" | "B" | "P" | "S" | "A" | "D";

/** One count column and the published fields that reveal it: `[field, denominator | null]`. */
export type ColSpec = {
  readonly col: string;
  readonly revealedBy?: readonly (readonly [field: string, den: string | null])[];
};

const SENSOR_COLS: readonly ColSpec[] = [
  { col: "with_cgm", revealedBy: [["pct_cgm", "patients"]] },
  { col: "with_fgm", revealedBy: [["pct_fgm", "patients"]] },
  { col: "with_any_sensor", revealedBy: [["pct_any_sensor", "patients"]] },
  { col: "with_pump", revealedBy: [["pct_pump", "patients"]] },
];

const TECH_COLS: readonly ColSpec[] = [
  { col: "patients" },
  ...SENSOR_COLS,
  {
    col: "with_pump_and_cgm",
    revealedBy: [
      ["pct_pump_and_cgm", "patients"],
      ["pct_cgm_among_pump", "with_pump"],
    ],
  },
];

/** Count columns per table, in published order. */
export const AUDIT_COLS: Readonly<Record<AuditPrefix, readonly ColSpec[]>> = {
  T: [
    { col: "patients" },
    { col: "with_insulin" },
    { col: "with_pump", revealedBy: [["pct_pump", "patients"]] },
    { col: "with_cgm" },
    { col: "with_fgm" },
    { col: "with_any_sensor", revealedBy: [["pct_any_sensor", "patients"]] },
    { col: "deaths_in_year" },
  ],
  R: [
    { col: "patients" },
    { col: "with_pump", revealedBy: [["pct_pump", "patients"]] },
    { col: "with_cgm" },
    { col: "with_fgm" },
    { col: "with_any_sensor", revealedBy: [["pct_any_sensor", "patients"]] },
  ],
  O: [
    { col: "new_patients" },
    { col: "with_sensor_y0", revealedBy: [["pct_sensor_y0", "new_patients"]] },
    { col: "with_cgm_y0", revealedBy: [["pct_cgm_y0", "new_patients"]] },
    { col: "with_fgm_y0" },
    { col: "with_pump_y0", revealedBy: [["pct_pump_y0", "new_patients"]] },
    { col: "with_pump_and_cgm_y0", revealedBy: [["pct_pump_and_cgm_y0", "new_patients"]] },
    { col: "observed_y1" },
    // Y+1 counts are never printed; their shares reveal them because `observed_y1` is public.
    { col: "with_sensor_y1", revealedBy: [["pct_sensor_y1", "observed_y1"]] },
    { col: "with_pump_y1", revealedBy: [["pct_pump_y1", "observed_y1"]] },
    { col: "with_pump_and_cgm_y1", revealedBy: [["pct_pump_and_cgm_y1", "observed_y1"]] },
  ],
  B: TECH_COLS,
  P: TECH_COLS,
  S: [
    { col: "patients", revealedBy: [["share_of_all_dm_pct", "all_dm_patients"]] },
    { col: "insulin_only_patients" },
    { col: "all_dm_patients" },
  ],
  A: [
    { col: "new_patients_y0" },
    {
      col: "persistent_y0_y1",
      revealedBy: [
        ["annual_avg_persistent", null],
        ["share_of_0_39_persistent_pct", null],
      ],
    },
    { col: "with_sensor_y0", revealedBy: [["pct_sensor_y0", "new_patients_y0"]] },
    { col: "with_pump_y0", revealedBy: [["pct_pump_y0", "new_patients_y0"]] },
  ],
  D: [
    { col: "patients" },
    { col: "with_pump", revealedBy: [["pct_pump", "patients"]] },
    { col: "with_any_sensor", revealedBy: [["pct_any_sensor", "patients"]] },
  ],
};

/** Key of one cell: table, row id (year, region, cohort or band joined by `|`), sex, column. */
export const cellKey = (prefix: AuditPrefix, rowId: string, sex: NdrSexStratum, col: string) =>
  `${prefix}|${rowId}|${sex}|${col}`;

type AnyRow = Readonly<Record<string, unknown>>;

/** Smallest all-sex count whose female and male cells may be printed (#258). */
export const SPLIT_MIN_TOTAL = 10;

/** Raw and published values of every audited cell. */
export class NdrCellBook {
  readonly raw = new Map<string, number>();
  readonly published: CellValues = new Map();
  readonly rowIds = new Map<AuditPrefix, Set<string>>();

  /** Records the raw counts of one row. */
  addRaw(prefix: AuditPrefix, rowId: string, sex: NdrSexStratum, row: AnyRow): void {
    let ids = this.rowIds.get(prefix);
    if (!ids) this.rowIds.set(prefix, (ids = new Set()));
    ids.add(rowId);
    for (const { col } of AUDIT_COLS[prefix]) {
      const value = row[col];
      if (typeof value === "number") this.raw.set(cellKey(prefix, rowId, sex, col), value);
    }
  }

  /**
   * Records what one published row reveals (`undefined` when the row is not published). A key
   * left out means a published 0, so it is set only when the raw value is not 0 or the row exists.
   */
  publish(prefix: AuditPrefix, rowId: string, sex: NdrSexStratum, row: AnyRow | undefined): void {
    for (const spec of AUDIT_COLS[prefix]) {
      const key = cellKey(prefix, rowId, sex, spec.col);
      const rawValue = this.raw.get(key) ?? 0;
      if (!row) {
        if (rawValue !== 0) this.published.set(key, null);
        continue;
      }
      const printed = row[spec.col];
      if (typeof printed === "number" && printed !== rawValue) {
        throw new Error(`Sex split audit: ${key} je publikováno jinak než v surových datech`);
      }
      this.published.set(key, isRevealed(row, spec) ? rawValue : null);
    }
  }

  /**
   * Withholds the female and the male cell of one row and column together in the split tables:
   * when either is withheld, and when the all-sex count is withheld or 1 to SPLIT_MIN_TOTAL - 1.
   * Returns how many cells it hid.
   * Why: with the all-sex row printed, a lone hidden sex is the all-sex value minus the other.
   * A pair hidden only around small values says one of them is small; below the threshold the
   * pair is hidden whatever it holds, 0 included, so hiding tells nothing the total does not.
   */
  pairSplitHiding(): number {
    let hidden = 0;
    for (const prefix of ["T", "R", "O"] as const) {
      for (const rowId of this.ids(prefix)) {
        for (const { col } of AUDIT_COLS[prefix]) {
          const keys = SPLIT.map((sex) => cellKey(prefix, rowId, sex, col));
          // A key left out of `published` is a printed 0; `null` is a withheld total.
          const printed = this.published.get(cellKey(prefix, rowId, "all", col));
          const all = printed === undefined ? 0 : printed;
          const belowMin = all === null || (all > 0 && all < SPLIT_MIN_TOTAL);
          if (!belowMin && !keys.some((key) => this.published.get(key) === null)) continue;
          for (const key of keys) {
            if (this.published.get(key) === null) continue;
            this.published.set(key, null);
            hidden += 1;
          }
        }
      }
    }
    return hidden;
  }

  /** Raw value, `0` for a cell without records. */
  rawOf(key: string): number {
    return this.raw.get(key) ?? 0;
  }

  /** Row ids of one table. */
  ids(prefix: AuditPrefix): readonly string[] {
    return [...(this.rowIds.get(prefix) ?? [])];
  }
}

function isRevealed(row: AnyRow, spec: ColSpec): boolean {
  if (typeof row[spec.col] === "number") return true;
  return (spec.revealedBy ?? []).some(
    ([field, den]) =>
      typeof row[field] === "number" && (den === null || typeof row[den] === "number")
  );
}

/** Context the relations need beyond the row ids. */
export type RelationContext = {
  latestYear: number;
  /** Pooled onset window of `t1d-ndr-onset-by-age`, `null` when the table is empty. */
  onsetWindow: { minOnsetYear: number; maxOnsetYear: number } | null;
};

/** Candidate relations of one family and how many of them hold on the raw counts. */
export type EquationFamily = { family: string; kept: number; dropped: number };

const SEXES: readonly NdrSexStratum[] = ["all", "male", "female"];
const SPLIT: readonly NdrSexStratum[] = ["male", "female"];
const TECH = ["patients", "with_pump", "with_cgm", "with_fgm", "with_any_sensor"] as const;
const YIO = "youth_0_19_insulin_only";

const sum = (keys: readonly string[], coef = 1): Term[] => keys.map((key) => [key, coef]);

/**
 * Builds every candidate relation and keeps those that hold exactly on the raw counts: a relation
 * that does not hold (records without region, age outside a band) gives an attacker nothing exact.
 */
export function buildEquations(
  book: NdrCellBook,
  ctx: RelationContext
): { equations: Equation[]; families: EquationFamily[] } {
  const families: EquationFamily[] = [];
  const equations: Equation[] = [];
  const add = (family: string, candidates: Iterable<Equation>) => {
    let kept = 0;
    let dropped = 0;
    for (const eq of candidates) {
      if (eq.reduce((acc, [key, coef]) => acc + coef * book.rawOf(key), 0) === 0) {
        equations.push(eq);
        kept += 1;
      } else dropped += 1;
    }
    families.push({ family, kept, dropped });
  };
  add("sex", sexEquations(book));
  add("regions-national", regionEquations(book));
  add("trends-age-bands", trendBandEquations(book));
  add("pediatric-bands", pediatricEquations(book));
  add("strict-cohort", strictEquations(book));
  add("insulin", insulinEquations(book));
  add("onset-by-age", onsetEquations(book, ctx));
  add("districts", districtEquations(book, ctx));
  return { equations, families };
}

function* sexEquations(book: NdrCellBook): Generator<Equation> {
  for (const prefix of ["T", "R", "O", "B", "P", "S", "A"] as const) {
    for (const rowId of book.ids(prefix)) {
      for (const { col } of AUDIT_COLS[prefix]) {
        const k = (sex: NdrSexStratum) => cellKey(prefix, rowId, sex, col);
        yield [
          [k("all"), 1],
          [k("male"), -1],
          [k("female"), -1],
        ];
      }
    }
  }
}

function* regionEquations(book: NdrCellBook): Generator<Equation> {
  const byYearCohort = new Map<string, string[]>();
  for (const rowId of book.ids("R")) {
    const [year, region, cohort] = rowId.split("|");
    const group = `${year}|${cohort}`;
    byYearCohort.set(group, [...(byYearCohort.get(group) ?? []), `${year}|${region}|${cohort}`]);
  }
  for (const [group, rowIds] of byYearCohort) {
    for (const sex of SEXES) {
      for (const { col } of AUDIT_COLS.R) {
        const regions = rowIds.map((id) => cellKey("R", id, sex, col));
        yield [...sum(regions), [cellKey("T", group, sex, col), -1]];
      }
    }
  }
}

const yearsOf = (book: NdrCellBook): number[] => [
  ...new Set(book.ids("T").map((id) => Number(id.split("|")[0]))),
];

function* trendBandEquations(book: NdrCellBook): Generator<Equation> {
  const nested: readonly [string, readonly string[]][] = [
    [YIO, ["0-19"]],
    ["insulin_only_0_39", ["0-19", "20-29", "30-39"]],
    ["insulin_only_all", NDR_AGE_BANDS],
  ];
  for (const year of yearsOf(book)) {
    for (const sex of SEXES) {
      for (const col of TECH) {
        for (const [cohort, bands] of nested) {
          const parts = bands.map((band) => cellKey("B", `${year}|${band}`, sex, col));
          yield [...sum(parts), [cellKey("T", `${year}|${cohort}`, sex, col), -1]];
        }
      }
    }
  }
}

function* pediatricEquations(book: NdrCellBook): Generator<Equation> {
  for (const year of yearsOf(book)) {
    for (const sex of SEXES) {
      for (const { col } of AUDIT_COLS.P) {
        const parts = PEDIATRIC_AGE_BANDS.map((band) => cellKey("P", `${year}|${band}`, sex, col));
        yield [...sum(parts), [cellKey("B", `${year}|0-19`, sex, col), -1]];
      }
    }
  }
}

function* strictEquations(book: NdrCellBook): Generator<Equation> {
  const io = "insulin_only_patients";
  const dm = "all_dm_patients";
  for (const year of yearsOf(book)) {
    const s = (band: string, sex: NdrSexStratum, col: string) =>
      cellKey("S", `${year}|${band}`, sex, col);
    const t = (cohort: string, sex: NdrSexStratum) =>
      cellKey("T", `${year}|${cohort}`, sex, "patients");
    const b = (bands: readonly string[], sex: NdrSexStratum) =>
      sum(
        bands.map((band) => cellKey("B", `${year}|${band}`, sex, "patients")),
        -1
      );
    for (const sex of SEXES) {
      yield [
        [s("all", sex, io), 1],
        [t("insulin_only_all", sex), -1],
      ];
      yield [
        [s("all", sex, dm), 1],
        [t("all_dm", sex), -1],
      ];
      yield [
        [s("0-19", sex, io), 1],
        [t(YIO, sex), -1],
      ];
      yield [
        [s("0-19", sex, dm), 1],
        [t("youth_0_19", sex), -1],
      ];
      yield [
        [s("0-19", sex, io), 1],
        [s("20-39", sex, io), 1],
        [t("insulin_only_0_39", sex), -1],
      ];
      yield [[s("0-19", sex, io), 1], ...b(["0-19"], sex)];
      yield [[s("20-39", sex, io), 1], ...b(["20-29", "30-39"], sex)];
      yield [[s("40-59", sex, io), 1], ...b(["40-49", "50-59"], sex)];
      yield [[s("60+", sex, io), 1], ...b(["60+"], sex)];
      for (const { col } of AUDIT_COLS.S) {
        const parts = NDR_STRICT_AGE_BANDS.map((band) => s(band, sex, col));
        yield [...sum(parts), [s("all", sex, col), -1]];
      }
    }
  }
}

function* insulinEquations(book: NdrCellBook): Generator<Equation> {
  for (const rowId of book.ids("T")) {
    for (const sex of SEXES) {
      yield [
        [cellKey("T", rowId, sex, "with_insulin"), 1],
        [cellKey("T", rowId, sex, "patients"), -1],
      ];
    }
  }
}

function* onsetEquations(book: NdrCellBook, ctx: RelationContext): Generator<Equation> {
  if (!ctx.onsetWindow) return;
  const { minOnsetYear, maxOnsetYear } = ctx.onsetWindow;
  const years = book.ids("O").filter((id) => {
    const year = Number(id);
    return year >= minOnsetYear && year <= maxOnsetYear;
  });
  const youthBands = ONSET_AGE_BANDS.slice(0, 4);
  const pairs = [
    ["new_patients", "new_patients_y0"],
    ["with_sensor_y0", "with_sensor_y0"],
    ["with_pump_y0", "with_pump_y0"],
    ["observed_y1", "persistent_y0_y1"],
  ] as const;
  for (const sex of SEXES) {
    for (const [oCol, aCol] of pairs) {
      yield [
        ...sum(years.map((id) => cellKey("O", id, sex, oCol))),
        ...sum(
          youthBands.map((band) => cellKey("A", band, sex, aCol)),
          -1
        ),
      ];
    }
  }
}

function* districtEquations(book: NdrCellBook, ctx: RelationContext): Generator<Equation> {
  const byRegionCohort = new Map<string, string[]>();
  for (const rowId of book.ids("D")) {
    const [year, region, , cohort] = rowId.split("|");
    const group = `${year}|${region}|${cohort}`;
    byRegionCohort.set(group, [...(byRegionCohort.get(group) ?? []), rowId]);
  }
  for (const [group, rowIds] of byRegionCohort) {
    if (!group.startsWith(`${ctx.latestYear}|`)) continue;
    for (const { col } of AUDIT_COLS.D) {
      const districts = rowIds.map((id) => cellKey("D", id, "all", col));
      yield [...sum(districts), [cellKey("R", group, "all", col), -1]];
    }
  }
}

/** Sex strata whose cells the new tables publish and the protector may hide. */
export const SPLIT_SEXES = SPLIT;
