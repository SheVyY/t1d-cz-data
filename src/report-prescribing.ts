// Report section for the NR-04-68 prescribing tables. Regions are listed by NUTS-3 code and site
// types in a fixed order, never by value, because the tables describe where prescriptions are
// written, not how well a region does.
import type { PrescribingRegionRow, PrescribingSiteTypeRow } from "./device-prescribing-tables.ts";
import { SITE_TYPE_LABELS_CS } from "./uzis-device-prescribing.ts";

const HIDDEN = "skryto";
// A missing row means no E10 prescription in that cell (0); a null value means it is hidden.
const cell = (row: Row | undefined, value: (r: Row) => number | null, digits: number): string => {
  if (!row) return "0";
  const v = value(row);
  if (v === null) return HIDDEN;
  return v.toLocaleString("cs-CZ", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
};
const meanOf = (r: Row) => r.mean_monthly_persons;
const personMonthsOf = (r: Row) => r.person_months;

type Row = PrescribingRegionRow | PrescribingSiteTypeRow;

function pick<T extends Row>(rows: T[], key: (r: T) => string, cat: string, age: string) {
  const out = new Map<string, T>();
  for (const r of rows) if (r.device_category === cat && r.age_group === age) out.set(key(r), r);
  return out;
}

/** Renders the prescribing subsection for the latest complete year (empty when no data). */
export function renderPrescribingSection(
  regionRows: PrescribingRegionRow[],
  siteTypeRows: PrescribingSiteTypeRow[]
): string[] {
  const fullYears = regionRows.filter((r) => !r.provisional).map((r) => r.year);
  if (fullYears.length === 0) return [];
  const year = Math.max(...fullYears);
  const regions = regionRows.filter((r) => r.year === year);
  const sites = siteTypeRows.filter((r) => r.year === year);
  const regionCodes = [...new Set(regions.map((r) => r.region_code))];
  const name = new Map(regions.map((r) => [r.region_code, r.region_name]));
  const cols = [
    ["cgm_sensor", "0-19"],
    ["cgm_sensor", "20+"],
    ["pump_consumables", "0-19"],
    ["pump_consumables", "20+"],
  ] as const;
  const regionMaps = cols.map(([c, a]) => pick(regions, (r) => r.region_code, c, a));
  const siteMaps = cols.map(([c, a]) => pick(sites, (r) => r.site_type, c, a));
  const pumps = [
    pick(sites, (r) => r.site_type, "insulin_pump", "0-19"),
    pick(sites, (r) => r.site_type, "insulin_pump", "20+"),
  ];
  const header =
    "| CGM/FGM senzory 0–19 | CGM/FGM senzory 20+ | Sety a zásobníky 0–19 | Sety a zásobníky 20+ |";
  const align = "| ---: | ---: | ---: | ---: |";

  return [
    `### Kde se předepisují pumpy a CGM u diagnózy E10 (${year}, ÚZIS NR-04-68)`,
    "",
    `Tabulky \`t1d-device-prescribing-by-region\` a \`t1d-device-prescribing-by-site-type\` sčítají poukazy s diagnózou E10 podle kraje předepisujícího poskytovatele a podle typu pracoviště. Hodnoty níže jsou **průměrný počet pojištěnců za měsíc** v roce ${year} (pojištěnec-měsíce / 12); jeden člověk se počítá v každém měsíci, kdy dostal prostředek, a s více kódy v jednom měsíci i víckrát, takže nejde o počet lidí za rok. Kraj je kraj předepisujícího, ne bydliště pacienta. Řádky pod 5 pojištěnci u jednoho kódu v nejsilnějším měsíci nebo pod 3 předepisujícími poskytovateli jsou skryty spolu s doplňkovou ochranou. Kraje jsou seřazeny podle kódu NUTS-3.`,
    "",
    `| Kraj předepisujícího ${header}`,
    `| --- ${align}`,
    ...regionCodes.map(
      (code) =>
        `| ${name.get(code)} | ${regionMaps.map((m) => cell(m.get(code), meanOf, 1)).join(" | ")} |`
    ),
    "",
    `Celostátně podle typu pracoviště (\`cds_centre\` = pracoviště poskytovatele, který provozuje centrum ČDS; jedno IČO může mít i další ambulance). Poslední dva sloupce jsou pojištěnec-měsíce u samotných inzulinových pump, tedy přibližně počet vydaných pump za rok:`,
    "",
    `| Typ pracoviště ${header} Pumpy 0–19 | Pumpy 20+ |`,
    `| --- ${align} ---: | ---: |`,
    ...Object.entries(SITE_TYPE_LABELS_CS).map(
      ([code, label]) =>
        `| ${label} | ${siteMaps.map((m) => cell(m.get(code), meanOf, 1)).join(" | ")} | ${pumps.map((m) => cell(m.get(code), personMonthsOf, 0)).join(" | ")} |`
    ),
    "",
  ];
}
