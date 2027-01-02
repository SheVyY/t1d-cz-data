// Shared CSV + JSON table writer and build-output payload types imported downward by
// `src/build-outputs.ts`, `src/build-outputs-extended.ts`, and `src/cds-networks.ts`.
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { toCsv } from "./csv.ts";
import { DATASET_SCHEMAS } from "./schemas.ts";
import type { SuklBuild } from "./sukl-build.ts";
import type { Nr0468MonthlyEntry } from "./uzis-device-prescribing.ts";
import type { Nr0430MonthlyEntry } from "./uzis-insurers.ts";

export type TableRow = Record<string, string | number | boolean | null | undefined>;

const SCHEMA_BY_NAME = new Map(DATASET_SCHEMAS.map((s) => [s.name, s]));

/**
 * Projects rows to the canonical column list declared in `DATASET_SCHEMAS`, normalizes empty
 * nullable string/date cells to `null` in JSON, and writes both `<name>.json` and `<name>.csv`.
 */
export async function writeProcessedTable<T extends TableRow>(
  outDir: string,
  name: string,
  meta: Record<string, unknown>,
  rows: T[]
): Promise<void> {
  const spec = SCHEMA_BY_NAME.get(name);
  if (!spec) throw new Error(`Neznámé schéma tabulky v DATASET_SCHEMAS: ${name}`);
  const columns = spec.fields.map((f) => f.name);
  const nullableTextCols = new Set(
    spec.fields
      .filter((f) => f.nullable && (f.type === "string" || f.type === "date"))
      .map((f) => f.name)
  );
  const projected = rows.map((row) => {
    const out: TableRow = {};
    for (const col of columns) {
      const val = row[col];
      out[col] = nullableTextCols.has(col) && val === "" ? null : val;
    }
    return out;
  });
  await writeFile(
    path.join(outDir, `${name}.json`),
    `${JSON.stringify({ ...meta, rows: projected }, null, 2)}\n`
  );
  await writeFile(path.join(outDir, `${name}.csv`), toCsv(columns, projected));
}

export type BuildExportPayload = {
  outDir: string;
  generatedAt: string;
  srcUrl: (id: string) => string;
  /** Ids of the downloaded sources; yearly archives among them are found by name. */
  sourceIds: readonly string[];
  provenanceSources: Record<string, unknown>;
  historicalFallbackCount: number;
  vzpDevices: TableRow[];
  devices: {
    rowsScanned: number;
    diabetesRowsMatched: number;
    maxQuarterByYear: Record<number, number>;
    e10ByCode: TableRow[];
    allByCodeAge: TableRow[];
    quarterlyByCodeAge: TableRow[];
  };
  devicesByInsurer?: {
    rowsScanned: number;
    diabetesRowsMatched: number;
    years: number[];
    maxMonthByYear: Record<number, number>;
    rows: TableRow[];
    monthlyTotals?: Nr0430MonthlyEntry[];
  };
  insulinsByInsurer?: {
    rowsScanned: number;
    rowsMatched: number;
    maxMonthByYear: Record<number, number>;
    rows: TableRow[];
  };
  insulins: {
    rowsScanned: number;
    insulinRowsMatched: number;
    maxQuarterByYear: Record<number, number>;
    e10ByName: TableRow[];
    allByAtcAge: TableRow[];
    byProductAge: TableRow[];
  };
  clinics: {
    rowsScanned: number;
    totalSites: number;
    adultSites: number;
    paediatricSites: number;
    bothSites: number;
    excludedNaturalPersonSites: number;
    byRegionEnriched: TableRow[];
    byDistrict: Array<TableRow & { has_registered_paediatric_specialty: boolean }>;
    byMunicipality: TableRow[];
    sites: TableRow[];
  };
  ndr: {
    rowsScanned: number;
    years: number[];
    byYearCohort: TableRow[];
    byRegionYearCohort: TableRow[];
    transitionByAge: TableRow[];
    transitionCohort: TableRow[];
    byDistrictLatest: TableRow[];
    byAgeSexTech: TableRow[];
    byPediatricAgeBand: TableRow[];
    onsetByAge: TableRow[];
    strictInsulinOnly: TableRow[];
    adjunctTherapy: TableRow[];
    devicePersistence: TableRow[];
    youthOnsetByYear: TableRow[];
    trendsBySex: TableRow[];
    byRegionSex: TableRow[];
    youthOnsetBySex: TableRow[];
  };
  hosp: {
    rowsScanned: number;
    years: number[];
    byYear: TableRow[];
    byRegionEnriched: TableRow[];
    byAgeBandRecent: TableRow[];
  };
  hospSubcodes?: {
    rowsScanned: number;
    years: number[];
    rows: TableRow[];
    pregnancyYears?: number[];
    pregnancyRows?: TableRow[];
  };
  procs: {
    rowsScanned: number;
    e10RowsMatched: number;
    years: number[];
    rows: TableRow[];
  };
  diabetesTypesOverview: TableRow[];
  csuCoverage?: { rowsScanned: number; years: number[] };
  regionalRatesEsp?: TableRow[];
  districtRatesLatest?: TableRow[];
  onsetRatesByAgeSex?: TableRow[];
  mortalitySmr?: TableRow[];
  intensiveCare?: TableRow[];
  hospitalStay?: TableRow[];
  hospitalCommuting?: TableRow[];
  hospitalRowsScanned?: Record<string, number>;
  deathsByCause?: TableRow[];
  deathsRowsScanned?: number;
  specialtyProcs?: {
    rowsScanned: number;
    e10RowsMatched: number;
    years: number[];
    rows: TableRow[];
  };
  sukl?: SuklBuild;
  specialtyPatients?: {
    rowsScanned: number;
    e10RowsMatched: number;
    years: number[];
    suppressedCells: number;
    rows: TableRow[];
  };
  deviceCommuting?: { rowsScanned: number; matchedRows: number; years: number[]; rows: TableRow[] };
  devicePrescribing?: {
    rowsScanned: number;
    e10Rows: number;
    years: number[];
    monthsByYear: Record<string, number>;
    deviceRowsByRegion: Record<string, number>;
    stats: { primary: number; complementary: number; published: number };
    regionRows: TableRow[];
    siteTypeRows: TableRow[];
    monthlyRaw?: Nr0468MonthlyEntry[];
  } | null;
};
