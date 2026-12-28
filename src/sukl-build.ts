// Build step for the SÚKL dispensing tables (#236): DLP index, every yearly eRecept zip from the
// manifest, then suppression. Lives in src/ so the build script stays a thin orchestrator.
import path from "node:path";
import { loadOptionalSource } from "./raw-files.ts";
import { buildAtcIndex, loadDlp, unmatchedLookalikes } from "./sukl-dlp.ts";
import type { CsuAreaPop } from "./csu-population.ts";
import {
  buildSuklDispensingTables,
  type GlucagonDispensingRow,
  type InsulinDispensingRow,
  type SuklDispensingResult,
} from "./sukl-dispensing-sdc.ts";
import { aggregateEreceptFile, emptyAggregate } from "./sukl-erecept.ts";
import { withPopulation, type WithPopulation } from "./sukl-population.ts";
import { SUKL_DLP_ID } from "./sukl-sources.ts";

export type SuklBuild = Pick<SuklDispensingResult, "hidden"> & {
  insulin: WithPopulation<InsulinDispensingRow>[];
  glucagon: WithPopulation<GlucagonDispensingRow>[];
  rowsScanned: number;
  relevantRows: number;
  negativeRows: number;
  emptyDistrictRows: number;
  years: number[];
  monthsByYear: Record<string, number>;
  /** Unmatched codes whose first name word equals a matched insulin or glucagon product. */
  lookalikes: { code: string; name: string }[];
  seconds: number;
};

export const EMPTY_SUKL: SuklBuild = {
  insulin: [],
  glucagon: [],
  hidden: { insulinPrimary: 0, insulinSecondary: 0, glucagonPrimary: 0, glucagonSecondary: 0 },
  rowsScanned: 0,
  relevantRows: 0,
  negativeRows: 0,
  emptyDistrictRows: 0,
  years: [],
  monthsByYear: {},
  lookalikes: [],
  seconds: 0,
};

const YEAR_KEY = /^sukl-erecept-vydej-(\d{4})$/;

/** Year files are taken from the manifest keys, so a stray file in the folder is never read. */
export function suklYearFiles(rawDir: string, manifestKeys: readonly string[]): string[] {
  return manifestKeys
    .filter((k) => YEAR_KEY.test(k))
    .sort()
    .map((k) => path.join(rawDir, `${k}.zip`));
}

export async function buildSukl(
  rawDir: string,
  manifestKeys: readonly string[],
  population: ReadonlyMap<string, CsuAreaPop>,
  log: (message: string) => void = console.log
): Promise<SuklBuild> {
  const files = suklYearFiles(rawDir, manifestKeys);
  if (files.length === 0) throw new Error("SÚKL: v manifestu chybí roční soubory eRecept");
  const started = Date.now();
  const index = buildAtcIndex(await loadDlp(path.join(rawDir, `${SUKL_DLP_ID}.zip`)));
  const agg = emptyAggregate();
  for (const file of files) {
    await aggregateEreceptFile(file, index, agg);
    log(`  ${path.basename(file)}: ${agg.rowsScanned.toLocaleString("cs-CZ")} řádků celkem`);
  }
  const tables = buildSuklDispensingTables(agg);
  const lookalikes = unmatchedLookalikes(agg.unmatched, agg.matchedFirstWords);
  for (const l of lookalikes) {
    log(
      `  VAROVÁNÍ: kód SÚKL ${l.code} (${l.name}) nemá ATC a jmenuje se jako zařazený přípravek.`
    );
  }
  if (agg.emptyDistrictRows > 0) {
    log(`  Řádky bez okresu (jen v celostátním součtu): ${agg.emptyDistrictRows}`);
  }
  const years = [...agg.monthsByYear.keys()].sort((a, b) => a - b);
  return {
    hidden: tables.hidden,
    insulin: withPopulation(tables.insulin, population),
    glucagon: withPopulation(tables.glucagon, population),
    rowsScanned: agg.rowsScanned,
    relevantRows: agg.relevantRows,
    negativeRows: agg.negativeRows,
    emptyDistrictRows: agg.emptyDistrictRows,
    years,
    monthsByYear: Object.fromEntries(years.map((y) => [String(y), agg.monthsByYear.get(y)!.size])),
    lookalikes,
    seconds: Math.round((Date.now() - started) / 1000),
  };
}

/** Optional like the other sources: without the SÚKL zips the two tables stay empty. */
export async function loadSukl(
  rawDir: string,
  manifestKeys: readonly string[],
  population: ReadonlyMap<string, CsuAreaPop>
): Promise<SuklBuild> {
  const sukl = await loadOptionalSource(
    path.join(rawDir, `${SUKL_DLP_ID}.zip`),
    "SÚKL",
    () => buildSukl(rawDir, manifestKeys, population),
    EMPTY_SUKL
  );
  if (sukl.rowsScanned > 0) {
    console.log(
      `[SÚKL] eRecept: ${sukl.rowsScanned.toLocaleString("cs-CZ")} řádků za ${sukl.seconds} s, ${sukl.insulin.length + sukl.glucagon.length} řádků tabulek`
    );
  }
  return sukl;
}

export function suklSqliteTables(s: SuklBuild): Record<string, unknown[]> {
  return s.rowsScanned > 0
    ? {
        "sukl-insulin-dispensing-by-region": s.insulin,
        "sukl-glucagon-dispensing-by-region": s.glucagon,
      }
    : {};
}
