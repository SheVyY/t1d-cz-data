// Renders the regional ČDS specialised care networks subsection for Section 5 of reports/cz-t1d-overview.md (#242).
import type { CdsRegionNetworkRow } from "./cds-networks.ts";

export function renderCdsNetworksReportLines(rows: readonly CdsRegionNetworkRow[]): string[] {
  if (rows.length === 0) return [];
  const sum = (fn: (r: CdsRegionNetworkRow) => number) => rows.reduce((s, r) => s + fn(r), 0);
  const zeroRegions = (fn: (r: CdsRegionNetworkRow) => number) =>
    rows.filter((r) => fn(r) === 0).map((r) => r.region_name);

  const zeroPaedCentres = zeroRegions((r) => r.paediatric_centres);
  const zeroPsych = zeroRegions((r) => r.psychology_sites);
  const zeroNutri = zeroRegions((r) => r.nutrition_sites);

  return [
    "### Garantované specializované sítě ČDS ČLS JEP podle krajů ČR (`t1d-cds-networks-by-region`)",
    "",
    `Párování pěti veřejných seznamů České diabetologické společnosti ČLS JEP na \`diab.cz\` s registrem \`NR-01-06\` (NRPZS) ukazuje rozložení multidisciplinární týmové péče (dospělá centra **${sum((r) => r.adult_centres)}**, dětská VSPC centra **${sum((r) => r.paediatric_centres)}**, podiatrie **${sum((r) => r.podiatry_sites)}**, edukace **${sum((r) => r.education_sites)}**, psychologové v síti ČDS, tzv. „pevné body“, **${sum((r) => r.psychology_sites)}**, diabetologické ambulance s nutričním terapeutem **${sum((r) => r.nutrition_sites)}**):`,
    "",
    `- **Psychologové v síti ČDS (tzv. „pevné body“):** chybí ve **${zeroPsych.length} ze 14 krajů** (${zeroPsych.join(", ")}).`,
    `- **Diabetologické ambulance s nutričním terapeutem (ČDS a VZP ČR):** zatím působí jen v **${14 - zeroNutri.length} ze 14 krajů** (${zeroNutri.length} krajů má \`0\` pracovišť).`,
    `- **Dětská centra VSPC ČDS:** sídlí v **${14 - zeroPaedCentres.length} ze 14 krajů** (rodiny z ostatních ${zeroPaedCentres.length} krajů využívají regionální dětské ambulance v síti ČENDA nebo dojíždějí do sousedního kraje).`,
    "",
    "| Kód | Kraj | Centra dospělá | Centra dětská | Podiatrie | Edukace | Psychologie (z toho děti) | Nutriční terapie | Institucionální místa NRPZS |",
    "| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    ...rows.map(
      (r) =>
        `| \`${r.region_code}\` | ${r.region_name} | ${r.adult_centres} | ${r.paediatric_centres} | ${r.podiatry_sites} | ${r.education_sites} | ${r.psychology_sites} (${r.psychology_paediatric_sites}) | ${r.nutrition_sites} | ${r.institutional_network_sites} |`
    ),
    "",
  ];
}
