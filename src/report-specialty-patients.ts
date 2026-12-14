// Markdown report renderer for deduplicated E10 patients by medical specialty (`NR-04-79`, #240).
import type { E10PatientSpecialtyRow } from "./uzis-specialty-patients.ts";
import { SPECIALTY_GROUP_LABELS_CS } from "./uzis-specialty-patients.ts";

function fmtInt(n: number | null): string {
  if (n === null) return "skryto (ochrana soukromí)";
  return n.toLocaleString("cs-CZ");
}

/**
 * Renders the latest-year cross-specialty clinical summary from `t1d-patients-by-specialty`
 * (`NR-04-79`) for `reports/cz-t1d-overview.md`, highlighting screening and multidisciplinary gaps.
 */
export function renderSpecialtyPatientsReportLines(
  rows: readonly E10PatientSpecialtyRow[]
): string[] {
  if (rows.length === 0) return [];
  const years = [...new Set(rows.map((r) => r.year))].sort((a, b) => a - b);
  const firstYear = years[0]!;
  const latestYear = years[years.length - 1]!;
  const latest = rows
    .filter((r) => r.year === latestYear && r.specialty_group !== "diagnostics_nursing")
    .sort(
      (a, b) =>
        (b.unique_patients ?? -1) - (a.unique_patients ?? -1) ||
        a.specialty_code.localeCompare(b.specialty_code)
    );

  const firstByCode = new Map(
    rows.filter((r) => r.year === firstYear).map((r) => [r.specialty_code, r.unique_patients])
  );

  const out: string[] = [
    `### Unikátní pacienti s hlavní diagnózou E10 podle klinických odborností (ÚZIS NR-04-79, ${firstYear}–${latestYear})`,
    "",
    `Na rozdíl od výkonové sady \`NR-04-78\` je tabulka \`t1d-patients-by-specialty\` (\`NR-04-79\`) na straně ÚZIS ČR přímo očištěna o duplicity na jednoho unikátního pacienta v kombinaci \`(rok, odbornost, hlavní diagnóza E10)\`. Počty pacientů se nikdy nesmějí sčítat napříč odbornostmi (tentýž pacient v jednom roce navštíví diabetologa i očního lékaře) a u dospělých odrážejí také známý historický překryv kódování \`E10\` u části inzulinem léčeného diabetu 2. typu.`,
    "",
    `| Kód | Klinická odbornost | Skupina péče | ${firstYear} | ${latestYear} |`,
    "| --- | --- | --- | ---: | ---: |",
  ];

  for (const r of latest.slice(0, 18)) {
    const startVal = firstByCode.get(r.specialty_code);
    const startLabel = startVal === undefined ? "-" : fmtInt(startVal);
    out.push(
      `| \`${r.specialty_code}\` | ${r.specialty_name_cs} | ${SPECIALTY_GROUP_LABELS_CS[r.specialty_group]} | ${startLabel} | **${fmtInt(r.unique_patients)}** |`
    );
  }
  out.push("");
  return out;
}
