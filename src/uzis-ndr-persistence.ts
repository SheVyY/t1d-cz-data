// People without a reimbursed pump or sensor 1 to 3 years after their first one (NR-18-01, #3).
// The register only says whether an insurer paid for the device in a calendar year, so a year
// without payment is a gap, not proof that the person stopped: some of them come back.
// Everyone counted has a record in all three following years. That keeps one denominator per group,
// and neither deaths nor departures can be read from differences between the years.
import { runToFixedPoint } from "./fixed-point.ts";
import { isSmallCell, pct, type SuppressionFlag } from "./regions.ts";
import { checkPigeonholeLeak } from "./sdc.ts";
import { wilsonInterval95 } from "./stats.ts";
import { grownU32 } from "./typed-array-grow.ts";
import type { AgeRange, NdrSexStratum } from "./uzis-ndr-demographics.ts";

export const FOLLOW_UP_YEARS = [1, 2, 3] as const;
export const PERSISTENCE_BANDS = ["0-19", "20-39", "40+"] as const;
export type PersistenceDevice = "pump" | "sensor";
type Band = "all" | (typeof PERSISTENCE_BANDS)[number];

const BASE_YEAR = 2000;
const LAST_FOLLOW_UP = FOLLOW_UP_YEARS.length;
const BAND_ORDER: readonly Band[] = ["all", ...PERSISTENCE_BANDS];
const SEX_ORDER: readonly NdrSexStratum[] = ["all", "male", "female"];

/** First payment years. Pumps need the 2010-2012 washout; sensors were rarely paid before 2019. */
const WINDOWS: readonly { device: PersistenceDevice; from: number; to: number }[] = [
  { device: "pump", from: 2013, to: 2018 },
  { device: "pump", from: 2019, to: Infinity },
  { device: "sensor", from: 2019, to: Infinity },
];

type DeviceUse = {
  years: number;
  first: number;
  insulinOnly: boolean;
  band: Band | null;
  sex: number;
};

export type RawPersistenceCell = {
  device: PersistenceDevice;
  start_years: string;
  years_since_start: number;
  age_band: Band;
  sex: NdrSexStratum;
  followed: number;
  without: number;
};

export type NdrDevicePersistenceRow = {
  device: PersistenceDevice;
  start_years: string;
  years_since_start: number;
  age_band: Band;
  sex: NdrSexStratum;
  suppression_flag: SuppressionFlag;
  followed_patients: number | null;
  without_device: number | null;
  pct_without_device: number | null;
  pct_without_device_ci_low: number | null;
  pct_without_device_ci_high: number | null;
};

function bandOf(age: AgeRange | null): Band | null {
  if (!age) return null;
  if (age.to <= 19) return "0-19";
  if (age.from >= 20 && age.to <= 39) return "20-39";
  return age.from >= 40 ? "40+" : null;
}

const yearBit = (year: number): number => 1 << (year - BASE_YEAR);

export class DevicePersistenceAccumulator {
  // One bit per calendar year in which the person has any record.
  private present: Uint32Array = new Uint32Array(0);
  private readonly uses = {
    pump: new Map<number, DeviceUse>(),
    sensor: new Map<number, DeviceUse>(),
  };

  add(
    pid: number,
    year: number,
    age: AgeRange | null,
    sex: number,
    insulinOnly: boolean,
    has: Record<PersistenceDevice, boolean>
  ): void {
    if (pid <= 0) return;
    if (year < BASE_YEAR || year > BASE_YEAR + 30) {
      throw new Error(`NR-18-01: rok ${year} se nevejde do bitové mapy let`);
    }
    if (pid >= this.present.length) this.present = grownU32(this.present, pid);
    this.present[pid] = this.present[pid]! | yearBit(year);
    for (const device of ["pump", "sensor"] as const) {
      if (!has[device]) continue;
      const use = this.uses[device].get(pid);
      const years = (use?.years ?? 0) | yearBit(year);
      if (use && use.first <= year) use.years = years;
      else this.uses[device].set(pid, { years, first: year, insulinOnly, band: bandOf(age), sex });
    }
  }

  /** Unsuppressed counts. `isStrict` tells whether the whole therapy history fits the strict cohort. */
  raw(sortedYears: readonly number[], isStrict: (pid: number) => boolean): RawPersistenceCell[] {
    const lastStart = (sortedYears.at(-1) ?? 0) - LAST_FOLLOW_UP;
    return WINDOWS.filter((w) => w.from <= lastStart).flatMap(({ device, from, to: limit }) => {
      const to = Math.min(limit, lastStart);
      const cells = new Map<string, RawPersistenceCell>();
      for (const years_since_start of FOLLOW_UP_YEARS)
        for (const age_band of BAND_ORDER)
          for (const sex of SEX_ORDER)
            cells.set(`${years_since_start}|${age_band}|${sex}`, {
              device,
              start_years: `${from}-${to}`,
              years_since_start,
              age_band,
              sex,
              followed: 0,
              without: 0,
            });
      for (const [pid, use] of this.uses[device]) {
        const sex = use.sex === 1 ? "male" : use.sex === 2 ? "female" : null;
        if (use.first < from || use.first > to || !use.insulinOnly || !use.band || !sex) continue;
        const present = this.present[pid]!;
        if (FOLLOW_UP_YEARS.some((k) => (present & yearBit(use.first + k)) === 0)) continue;
        if (!isStrict(pid)) continue;
        for (const k of FOLLOW_UP_YEARS) {
          const without = (use.years & yearBit(use.first + k)) === 0 ? 1 : 0;
          for (const b of ["all", use.band] as const) {
            for (const s of ["all", sex] as const) {
              const cell = cells.get(`${k}|${b}|${s}`)!;
              cell.followed += 1;
              cell.without += without;
            }
          }
        }
      }
      return [...cells.values()];
    });
  }
}

/**
 * Hides counts of 1 to 4 people with or without the device, and enough neighbours that no hidden
 * count follows from the sex or age totals.
 */
export function finalizePersistenceRows(
  raw: readonly RawPersistenceCell[]
): NdrDevicePersistenceRow[] {
  const cells = raw.map((c) => ({
    ...c,
    hidden: isSmallCell(c.without) || isSmallCell(c.followed - c.without),
  }));
  type Cell = (typeof cells)[number];
  const groups = Map.groupBy(cells, (c) => `${c.device}|${c.start_years}|${c.years_since_start}`);
  for (const [label, group] of groups) {
    // A hidden group size would need its own protection; the wide bands never come near it.
    if (group.some((c) => isSmallCell(c.followed))) {
      throw new Error(
        `t1d-ndr-device-persistence ${label}: skupina má méně než 5 sledovaných lidí`
      );
    }
    const lines: Cell[][] = [
      ...BAND_ORDER.map((b) => group.filter((c) => c.age_band === b)),
      ...SEX_ORDER.map((s) => group.filter((c) => c.sex === s)),
    ];
    runToFixedPoint(`t1d-ndr-device-persistence ${label}`, group.length + 1, () => {
      let changed = false;
      for (const line of lines) {
        const hidden = line.filter((c) => c.hidden);
        if (hidden.length === 0 || hidden.length === line.length) continue;
        const parts = hidden.filter((c) => c.age_band !== "all" || c.sex !== "all");
        const sum = (of: (c: Cell) => number) => parts.reduce((acc, c) => acc + of(c), 0);
        const leaks =
          hidden.length === 1 ||
          checkPigeonholeLeak(
            hidden.length,
            line.length,
            sum((c) => c.without),
            sum((c) => c.followed - c.without)
          ) !== null;
        if (!leaks) continue;
        const next = line.filter((c) => !c.hidden).sort((a, b) => a.followed - b.followed)[0]!;
        next.hidden = true;
        changed = true;
      }
      return changed;
    });
  }
  return cells.map(({ followed, without, hidden, ...key }) => {
    const ci = wilsonInterval95(without, followed);
    return {
      ...key,
      suppression_flag: hidden ? "partial" : "none",
      followed_patients: followed,
      without_device: hidden ? null : without,
      pct_without_device: hidden ? null : pct(without, followed),
      pct_without_device_ci_low: hidden ? null : ci.low,
      pct_without_device_ci_high: hidden ? null : ci.high,
    };
  });
}
