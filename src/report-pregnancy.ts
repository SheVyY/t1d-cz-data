// Markdown subsection renderer for 4-character pregnancy diabetes hospitalizations (O24.0-O24.9)
// from UZIS NRHZS NR-04-40 (#247).
import type { HospPregnancyO24Row } from "./uzis-hosp-pregnancy.ts";

const fmtInt = (n: number) => n.toLocaleString("cs-CZ");
const HIDDEN_CS = "skryto (ochrana soukromí)";
const fmtCell = (v: number | null) => (v === null ? HIDDEN_CS : fmtInt(v));
const fmtPct = (v: number | null) => (v === null ? HIDDEN_CS : `${v.toLocaleString("cs-CZ")} %`);

/** Renders the O24.0-O24.9 pregnancy hospitalization subsection for `reports/cz-t1d-overview.md`. */
export function renderPregnancyO24ReportLines(rows: readonly HospPregnancyO24Row[]): string[] {
  if (rows.length === 0) return [];
  const maxYear = Math.max(...rows.map((r) => r.year));
  const minYear = Math.min(...rows.map((r) => r.year));
  const latest = rows.filter((r) => r.year === maxYear);

  return [
    `### Těhotenství s diabetem podle 4znakové diagnózy O24.0–O24.9 (${maxYear}, NRHZS NR-04-40, pokrytí ${minYear}–${maxYear})`,
    "",
    "_Otevřený Národní registr rodiček (`NR-12-16`) uvádí pouze binární příznak diabetu bez rozlišení typu. Ze 4znakových akutních hospitalizací `NR-04-40` (`t1d-pregnancy-hospitalizations-o24.csv`) lze oddělit pregestační diabetes léčený inzulinem (`O24.0`, zahrnuje DM1 i část inzulinem léčeného DM2) od gestačního diabetu (`O24.4`). Jde o hospitalizační případy s hlavní diagnózou `O24` (nikoliv o všechny porody žen s DM1, protože při samotném porodu bývá na pozici hlavní diagnózy často vykázána porodnická diagnóza `O80–O84`). Sloupec `with_surgery_cases` zachycuje jen obecný příznak operace bez kódu výkonu. Výrazný pokles akutních hospitalizací pro `O24.4` od roku 2010 může souviset s přesunem diagnostiky a nastavení léčby gestačního diabetu do ambulantní péče; registr to neměří:_",
    "",
    "| MKN-10 | Podkód | Celkem | Do 29 let | 30+ let | S operací | Podíl s operací |",
    "| --- | --- | ---: | ---: | ---: | ---: | ---: |",
    ...latest.map(
      (r) =>
        `| \`${r.icd10_code}\` | ${r.subcode_label_cs} | ${fmtCell(r.total_cases)} | ${fmtCell(r.under_30_cases)} | ${fmtCell(r.age_30_plus_cases)} | ${fmtCell(r.with_surgery_cases)} | ${r.total_cases === 0 ? "-" : fmtPct(r.pct_surgery)} |`
    ),
    "",
  ];
}
