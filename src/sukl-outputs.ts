// Writes the two SÚKL dispensing tables and their provenance coverage (#236). Kept apart from
// build-outputs.ts, which is at its size limit. Coverage holds counts only, never hidden values.
import type { SuklBuild } from "./sukl-build.ts";
import { SUKL_DLP_ID, SUKL_ERECEPT_ID } from "./sukl-sources.ts";

export function suklCoverage(s: SuklBuild): Record<string, unknown> {
  if (s.rowsScanned === 0) return {};
  return {
    suklEreceptRowsScanned: s.rowsScanned,
    suklEreceptRelevantRows: s.relevantRows,
    suklEreceptYears: s.years,
    suklEreceptMonthsByYear: s.monthsByYear,
    suklEreceptNegativeRows: s.negativeRows,
    suklEreceptEmptyDistrictRows: s.emptyDistrictRows,
    suklUnmatchedLookalikeCodes: s.lookalikes.length,
    suklHiddenCells: s.hidden,
  };
}

type Write = (name: string, meta: Record<string, unknown>, rows: never[]) => Promise<void>;

export async function writeSuklTables(
  write: Write,
  generatedAt: string,
  srcUrl: (id: string) => string,
  s: SuklBuild
): Promise<void> {
  if (s.rowsScanned === 0) return;
  const sources = [
    ...s.years.map((y) => srcUrl(`${SUKL_ERECEPT_ID}-${y}`)),
    srcUrl(SUKL_DLP_ID),
    srcUrl("csu-oby02d"),
  ]
    .filter(Boolean)
    .sort();
  const meta = (note: string) => ({
    generatedAt,
    source: srcUrl(`${SUKL_ERECEPT_ID}-${s.years.at(-1)}`),
    sources,
    note,
    monthsByYear: s.monthsByYear,
  });
  const common =
    "Zdroj: SÚKL, otevřená data eRecept a číselník DLP. Počet vydaných balení, ne počet lidí. Součty 1 až 4 balení jsou skryté, včetně doplňkové ochrany. Počet obyvatel (pop_total): ČSÚ OBY02D, střední stav k 1. 7. stejného roku.";
  await write(
    "sukl-insulin-dispensing-by-region",
    meta(
      `Inzuliny (ATC A10A) podle kraje, měsíce, skupiny a obalu. Platí pro všechny uživatele inzulinu. ${common}`
    ),
    s.insulin as never[]
  );
  await write(
    "sukl-glucagon-dispensing-by-region",
    meta(
      `Glukagon (ATC H04AA) podle kraje, roku a formy; months_covered ukazuje neúplný rok. ${common}`
    ),
    s.glucagon as never[]
  );
}
