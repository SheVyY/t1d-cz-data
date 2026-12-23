// Deaths by underlying cause E10 and E11-E14 (CZSO DataStat OBY04PRIC05, copied from death certificates).
// E11-E14 stand next to E10 because deaths moved between these codes; E10 alone would read as a fall.
// Five-year periods: in single years the youngest band has 1 to 4 deaths.
import path from "node:path";
import { assertMinimumRows, DeathsByCauseRowSchema } from "./contracts.ts";
import { pathExists } from "./path-exists.ts";
import { assertNoSmallCells, pct } from "./regions.ts";
import { streamCsvRows } from "./uzis-stream.ts";

const LABEL = "ČSÚ OBY04PRIC05";
const TABLE = "t1d-deaths-underlying-cause";
const INDICATOR_DEATHS = "5393C";
const CAUSES = new Set(["E10", "E11", "E12", "E13", "E14"]);
const SEXES = { "0": "all", "1": "male", "2": "female" } as const;
const PERIOD_YEARS = 5;
const REGIONS = 14;
const FIVE_YEAR_BANDS = 21;

type Sex = (typeof SEXES)[keyof typeof SEXES];
type AgeBand = "all" | "0-39" | "40-59" | "60+";

export type DeathsByCauseRow = {
  death_years: string;
  age_band: AgeBand;
  sex: Sex;
  deaths_e10_e14: number;
  deaths_e10: number;
  deaths_e11_e14: number;
  pct_e10: number;
};

/** One published ČSÚ number; `ageFrom` is null for the total over all ages. */
export type DeathCell = {
  year: number;
  sex: Sex;
  area: string;
  cause: string;
  ageFrom: number | null;
  deaths: number;
};

/** First year of a five-year age code: `400000600001000` is 0, `410035610040000` is 35. */
export function deathAgeFrom(code: string): number | null {
  if (code === "VEKC") return null;
  if (!/^4[01]0\d{12}$/.test(code)) throw new Error(`${LABEL}: neznámý kód věku "${code}"`);
  return Number(code.slice(3, 6));
}

function ageBand(from: number): AgeBand {
  if (from < 40) return "0-39";
  return from < 60 ? "40-59" : "60+";
}

/** Consecutive 5-year periods ending with the newest year, oldest first. */
export function deathPeriods(years: readonly number[]): { from: number; to: number }[] {
  const sorted = [...new Set(years)].sort((a, b) => a - b);
  if (sorted.length === 0) return [];
  const last = sorted.at(-1)!;
  if (last - sorted[0]! + 1 !== sorted.length) {
    throw new Error(`${LABEL}: v řadě ${sorted[0]}–${last} chybí rok`);
  }
  const count = Math.floor(sorted.length / PERIOD_YEARS);
  return Array.from({ length: count }, (_, i) => {
    const to = last - (count - 1 - i) * PERIOD_YEARS;
    return { from: to - PERIOD_YEARS + 1, to };
  });
}

/**
 * ČSÚ publishes totals next to their parts. All three ways to add a year up (ages, sexes, regions)
 * must give the same number, so a cut or shifted file cannot get through.
 */
export function assertDeathsAddUp(cells: readonly DeathCell[]): void {
  const at = new Map<string, number>();
  const key = (c: Omit<DeathCell, "deaths">) =>
    [c.year, c.sex, c.area, c.cause, c.ageFrom ?? "all"].join("|");
  for (const c of cells) {
    if (at.has(key(c))) throw new Error(`${LABEL}: dvakrát stejný řádek ${key(c)}`);
    at.set(key(c), c.deaths);
  }
  const check = (group: string, parts: readonly DeathCell[], total: DeathCell, size: number) => {
    const sum = parts.reduce((n, c) => n + c.deaths, 0);
    if (parts.length !== size || sum !== total.deaths) {
      throw new Error(
        `${LABEL}: ${group} nedávají součet (${key(total)}: ${parts.length} částí, ${sum} místo ${total.deaths})`
      );
    }
  };
  const groups = Map.groupBy(cells, (c) => `${c.year}|${c.cause}`);
  for (const year of new Set(cells.map((c) => c.year))) {
    for (const cause of CAUSES) {
      const group = groups.get(`${year}|${cause}`) ?? [];
      const national = group.filter((c) => c.area === "CZ");
      for (const sex of Object.values(SEXES)) {
        const total = national.find((c) => c.sex === sex && c.ageFrom === null);
        if (!total) throw new Error(`${LABEL}: chybí součet ${year}/${cause}/${sex}`);
        const ages = national.filter((c) => c.sex === sex && c.ageFrom !== null);
        check("věkové skupiny", ages, total, FIVE_YEAR_BANDS);
        const regions = group.filter((c) => c.area !== "CZ" && c.sex === sex && c.ageFrom === null);
        check("kraje", regions, total, REGIONS);
        if (sex !== "all") continue;
        const sexes = national.filter((c) => c.sex !== "all" && c.ageFrom === null);
        check("pohlaví", sexes, total, 2);
      }
    }
  }
}

/** All ages by sex, and the three age bands for both sexes together. */
export function buildDeathsByCauseRows(cells: readonly DeathCell[]): DeathsByCauseRow[] {
  const national = cells.filter((c) => c.area === "CZ");
  const groups: { age_band: AgeBand; sex: Sex }[] = [
    { age_band: "all", sex: "all" },
    { age_band: "all", sex: "male" },
    { age_band: "all", sex: "female" },
    { age_band: "0-39", sex: "all" },
    { age_band: "40-59", sex: "all" },
    { age_band: "60+", sex: "all" },
  ];
  const rows = deathPeriods(national.map((c) => c.year)).flatMap(({ from, to }) =>
    groups.map(({ age_band, sex }) => {
      let e10 = 0;
      let other = 0;
      for (const c of national) {
        if (c.year < from || c.year > to || c.sex !== sex) continue;
        if (age_band === "all" ? c.ageFrom !== null : c.ageFrom === null) continue;
        if (c.ageFrom !== null && ageBand(c.ageFrom) !== age_band) continue;
        if (c.cause === "E10") e10 += c.deaths;
        else other += c.deaths;
      }
      return {
        death_years: `${from}-${to}`,
        age_band,
        sex,
        deaths_e10_e14: e10 + other,
        deaths_e10: e10,
        deaths_e11_e14: other,
        pct_e10: pct(e10, e10 + other),
      };
    })
  );
  assertNoSmallCells(TABLE, rows, ["deaths_e10_e14", "deaths_e10", "deaths_e11_e14"]);
  return rows;
}

function parseCount(raw: string, where: string): number {
  if (!/^\d+(\.0+)?$/.test(raw)) throw new Error(`${LABEL}: neplatný počet "${raw}" (${where})`);
  return Number(raw);
}

/** Reads the optional `.local/raw/csu-oby04pric05.csv` and builds `t1d-deaths-underlying-cause`. */
export async function loadDeathsByCause(
  rawDir: string
): Promise<{ deathsRowsScanned: number; deathsByCause: DeathsByCauseRow[] }> {
  const filePath = path.join(rawDir, "csu-oby04pric05.csv");
  if (!(await pathExists(filePath))) return { deathsRowsScanned: 0, deathsByCause: [] };
  const cells: DeathCell[] = [];
  const deathsRowsScanned = await streamCsvRows(
    filePath,
    (cols, h) => {
      const at = (name: string) => (cols[h.get(name)!] ?? "").trim();
      const cause = at("pricsmrte");
      if (!CAUSES.has(cause) || at("indicatortype") !== INDICATOR_DEATHS) return;
      const area = at("uz02a");
      const ageFrom = deathAgeFrom(at("vek5c"));
      if (area !== "CZ" && ageFrom !== null) return;
      const sex = SEXES[at("pohl2") as keyof typeof SEXES];
      const year = Number(at("casr"));
      const where = `${at("casr")}/${area}/${cause}`;
      if (!sex || !Number.isInteger(year) || year < 1990) {
        throw new Error(`${LABEL}: neplatný rok nebo pohlaví (${where})`);
      }
      cells.push({ year, sex, area, cause, ageFrom, deaths: parseCount(at("hodnota"), where) });
    },
    {
      requiredHeaders: ["indicatortype", "casr", "pohl2", "vek5c", "uz02a", "pricsmrte", "hodnota"],
      datasetLabel: LABEL,
    }
  );
  assertDeathsAddUp(cells);
  const deathsByCause = buildDeathsByCauseRows(cells);
  // One 5-year period has 6 rows.
  assertMinimumRows(deathsByCause.length, 6, LABEL);
  for (const row of deathsByCause) DeathsByCauseRowSchema.parse(row);
  return { deathsRowsScanned, deathsByCause };
}
