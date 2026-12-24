// Deterministic multi-sheet Excel (.xlsx) workbook builder for t1d-cz-data.
// Produces both the lightweight reader overview (`t1d-cz-prehled.xlsx`) and the full
// thematic workbook (`t1d-cz-data.xlsx`, one sheet per table) with clickable TOC, column glossary, and normalized
// ZIP timestamps so repeated builds with the same `SOURCE_DATE_EPOCH` are bit-identical (#141).
import { readFile, stat, writeFile } from "node:fs/promises";
import writeXlsxFile, { type Row } from "write-excel-file/node";
import { buildCodelistRows, inferMissingSemantics, inferUnit } from "./codelists.ts";
import { DATA_VERSION, DATASET_SCHEMAS, REPO_URL, type DatasetSpec } from "./standards.ts";
import {
  convertXlsxInternalLinks,
  injectXlsxAutoFilters,
  injectXlsxFitToWidth,
  type WorksheetAutoFilterSpec,
  type RowSheet,
} from "./xlsx-format.ts";
import { coverDay, coverSourceIds } from "./xlsx-cover-sources.ts";
import { excelFieldLabelCs, splitExcelTitleCs } from "./xlsx-labels.ts";
import { normalizeZipTimestamps } from "./zip-timestamps.ts";

// Cover prose names sheets through their schema, so a rename cannot leave stale text behind.
const sheetNameOf = (dataset: string): string => {
  const schema = DATASET_SCHEMAS.find((s) => s.name === dataset);
  if (!schema) throw new Error(`Unknown dataset in cover text: ${dataset}`);
  return schema.excelSheetName;
};
const CLINICS_SHEET_NAME = sheetNameOf("t1d-clinics-sites");
const INSURER_SHEET_NAME = sheetNameOf("t1d-devices-by-insurer");
export const EXCEL_COVER_SHEET_NAME = "Obsah a metodika";
export const EXCEL_GLOSSARY_SHEET_NAME = "Slovníček sloupců";
export const EXCEL_COVERAGE_SHEET_NAME = "Co hradí pojišťovna";
/** Reader sheets in front of the data tables, in workbook order; sheet counts derive from this. */
export const EXCEL_SUPPORT_SHEET_NAMES = [
  EXCEL_COVER_SHEET_NAME,
  EXCEL_COVERAGE_SHEET_NAME,
  EXCEL_GLOSSARY_SHEET_NAME,
] as const;

// Explicit Czech mappings for every missing-value code, physical unit, and codelist name
// emitted by `src/codelists.ts` so the Excel glossary never leaks raw English snake_case tokens.
export const MISSING_SEMANTICS_CS: Record<string, string> = {
  none: "Vždy vyplněno",
  sdc_under_5: "Skryto (ochrana soukromí < 5 osob vč. sekundární ochrany)",
  not_yet_observable: "Následující rok (Y+1) ještě není v datech uzavřen",
  sdc_under_5_or_not_yet_observable:
    "Skryto (ochrana soukromí < 5) nebo neuzavřený následující rok (Y+1)",
  not_applicable: "Nevztahuje se na tento typ položky",
  sdc_under_5_or_not_applicable: "Skryto (ochrana soukromí < 5) nebo se na řádek nevztahuje",
  upstream_missing: "Zdrojový registr údaj neuvádí",
};

export const UNIT_CS: Record<string, string> = {
  "CZK (incl. 12% VAT)": "Kč (s 12 % DPH)",
  "CZK (VAT not stated by the source)": "Kč (zdroj neuvádí DPH)",
  "CZK (incl. VAT of the year: 15% until 2023, 12% from 2024)":
    "Kč včetně DPH platné v daném roce (15 % do roku 2023, 12 % od roku 2024)",
  "CZK (no VAT: health services are VAT-exempt)":
    "Kč (bez DPH, zdravotní výkony jsou od DPH osvobozeny)",
  CZK: "Kč",
  "%": "%",
  months: "měsíce",
  month: "měsíc",
  "month (1-12)": "měsíc (1–12)",
  years: "roky",
  calendar_year: "kalendářní rok",
  "quarter (1-4)": "čtvrtletí (1–4)",
  SZV_points: "body SZV",
  "patient-years": "osoboroky",
  patients_per_year: "pacienti / rok",
  sites: "pracoviště",
  sites_per_1000_patients: "pracoviště na 1 000 pacientů",
  sites_per_100k_inhabitants: "pracoviště na 100 000 obyvatel",
  hospitalization_cases: "hospitalizační případy",
  bed_days: "ošetřovací dny",
  days_per_case: "dny na 1 hospitalizaci",
  cases_per_1000_patients: "případy na 1 000 pacientů",
  cases_per_100k_inhabitants: "případy na 100 000 obyvatel",
  inhabitants: "obyvatelé (střední stav k 1. 7.)",
  per_100k_inhabitants: "osoby na 100 000 obyvatel",
  per_100k_youth: "děti na 100 000 obyvatel 0–19 let",
  unique_patients: "unikátní pacienti",
  contacts: "kontakty",
  procedure_codes: "kódy výkonů",
  person_months: "osoboměsíce",
  persons_per_month: "průměrný počet pojištěnců za měsíc",
  units: "kusy / balení",
  packages: "balení",
  degrees_north: "stupně severní šířky (°N)",
  degrees_east: "stupně východní délky (°E)",
  vzp_catalogue_version: "číslo verze katalogu VZP",
  expected_deaths: "očekávaná úmrtí podle úmrtnostních tabulek ČSÚ",
  ratio: "poměr (pozorované / očekávané)",
};

export const CODELIST_LABEL_CS: Record<string, string> = {
  ndr_cohort: "Kohorta NDR (NR-18-01)",
  device_category: "Kategorie pomůcky VZP",
  insulin_group: "Skupina inzulinu / glukagonu",
  insulin_product_class: "Třída moderního inzulinu",
  insulin_atc7: "Účinná látka (ATC)",
  key_diabetology_procedure: "Klíčový diabetologický výkon (SZV)",
  nzis_age_group: "Věková skupina NZIS (NRHZS)",
  age_band_ndr: "Věkové pásmo NDR",
  age_band_ndr_strict: "Věkové pásmo NDR (přísná kohorta jen na inzulinu)",
  age_band_ndr_persistence: "Věkové pásmo NDR v roce první úhrady (0–19, 20–39, 40+)",
  age_band_hosp_commuting: "Věkové pásmo dojíždění do nemocnice (0–19, 20+)",
  persistence_device: "Zařízení (pumpa nebo senzor)",
  age_band_ndr_smr: "Věkové pásmo NDR pro SMR (0–39, 40–59, 60+)",
  age_band_deaths: "Věkové pásmo při úmrtí (0–39, 40–59, 60+)",
  hospital_type: "Typ zařízení akutní lůžkové péče",
  age_band_hosp: "Věkové pásmo hospitalizací",
  region_nuts3: "Kraj ČR (NUTS-3)",
  district_lau1: "Okres ČR (LAU-1)",
  suppression_flag: "Příznak ochrany soukromí (< 5 SDC)",
  vzp_change_type: "Typ měsíční změny VZP",
  vzp_prescription_limit: "Preskripční omezení VZP (OME1)",
  vzp_approval_flag: "Schválení revizním lékařem (LIM1)",
  vzp_pack_type: "Typ balení VZP (TBAL)",
  vzp_unit: "Měrná jednotka VZP (MJD)",
  document_type: "Typ vykazovacího dokladu NRHZS",
  transition_sex: "Pohlaví (přechod do dospělé péče 14–25 let)",
  sex_stratum: "Pohlaví (vrstva)",
  icd10_diabetes_type: "Skupina diabetu MKN-10",
  clinic_facility_kind: "Druh zdravotnického zařízení (NRPZS)",
  closed_transition_cohort: "Uzavřená longitudinální kohorta (přechod do dospělé péče)",
  prescribing_site_type: "Typ předepisujícího pracoviště (NR-04-68)",
  prescriber_region_extra: "Kraj předepisujícího mimo 14 krajů (NR-04-68)",
  prescribing_age_group: "Věková skupina preskripce (NR-04-68)",
  e10_specialty_group: "Skupina klinických odborností péče o E10 (NR-04-79)",
};

export type ExcelSection = {
  id: string;
  labelCs: string;
  headerBg: string;
  accentColor: string;
};

export const EXCEL_SECTIONS: readonly ExcelSection[] = [
  {
    id: "1",
    labelCs: "1. Technologie a Národní diabetologický registr",
    headerBg: "#E6F4F3",
    accentColor: "#0F766E",
  },
  {
    id: "2",
    labelCs: "2. Hospitalizace, 4znaková DKA a zdravotní výkony",
    headerBg: "#FBECE8",
    accentColor: "#9A3412",
  },
  {
    id: "3",
    labelCs: "3. Úhrady VZP, 7 zdravotních pojišťoven a pomůcky sk. 05",
    headerBg: "#EAF1FA",
    accentColor: "#1D4ED8",
  },
  {
    id: "4",
    labelCs: "4. Inzuliny (ATC A10A) a záchranný glukagon",
    headerBg: "#F1EEF8",
    accentColor: "#5B21B6",
  },
  {
    id: "5",
    labelCs: "5. Pracoviště diabetologie, sítě ČDS a preskripce",
    headerBg: "#EDF5EC",
    accentColor: "#166534",
  },
  {
    id: "6",
    labelCs: "6. Výdej inzulinu a glukagonu v lékárnách",
    headerBg: "#FEF3C7",
    accentColor: "#92400E",
  },
];

/** The 16 highest-signal clinical & public-health summary datasets in `t1d-cz-prehled.xlsx`. */
export const OVERVIEW_EXCEL_DATASETS: readonly string[] = [
  "t1d-ndr-trends",
  "t1d-ndr-strict-insulin-only",
  "t1d-ndr-by-region",
  "t1d-ndr-by-district",
  "t1d-ndr-transition",
  "t1d-ndr-age-sex-tech",
  "t1d-ndr-onset-by-age",
  "t1d-hospitalizations-e10",
  "t1d-hospitalizations-e10-subcodes",
  "t1d-pregnancy-hospitalizations-o24",
  "t1d-procedures-e10",
  "t1d-patients-by-specialty",
  "vzp-diabetes-devices",
  "t1d-devices-by-insurer",
  // By age, not 4.3 by E10: the e-prescription lacks a diagnosis for ~84 % of patients.
  "t1d-insulins-by-age",
  "t1d-clinics-by-region",
  "t1d-cds-networks-by-region",
];

export type ProvenanceSourceEntry = {
  publisher: string;
  license: string;
  lastModified?: string | null;
  sha256: string;
  finalUrl: string;
};

export type ExcelTocEntry = {
  spec: DatasetSpec;
  rowCount: number;
};

export type ExcelCoverOptions = {
  edition?: "overview" | "full";
  tocEntries?: ExcelTocEntry[];
};

/** Returns the thematic Excel section metadata for a dataset based on its `1.1`–`6.2` sheet prefix. */
export function getExcelSectionForSpec(spec: DatasetSpec): ExcelSection {
  const prefix = spec.excelSheetName.match(/^(\d+)\./)?.[1] ?? "1";
  return EXCEL_SECTIONS.find((s) => s.id === prefix) ?? EXCEL_SECTIONS[0]!;
}

/** Sorts dataset specs/entries naturally by their thematic `section.order` Excel sheet prefix (`1.1` -> `6.2`). */
export function orderExcelItems<T extends { spec: DatasetSpec }>(items: readonly T[]): T[] {
  const rank = (sheetName: string): [number, number] => {
    const m = sheetName.match(/^(\d+)\.(\d+)\s/);
    return m ? [Number(m[1]), Number(m[2])] : [99, 99];
  };
  return [...items].sort((a, b) => {
    const [as, ai] = rank(a.spec.excelSheetName);
    const [bs, bi] = rank(b.spec.excelSheetName);
    return as - bs || ai - bi || a.spec.excelSheetName.localeCompare(b.spec.excelSheetName);
  });
}

/** Quotes a sheet name for a `#'Sheet'!A1` hyperlink. */
export function escapeExcelSheetRef(sheetName: string): string {
  return sheetName.replaceAll("'", "''");
}

/** Builds the clickable Czech table-of-contents, methodology, privacy, and SHA-256 cover sheet. */
export function buildExcelCoverSheet(
  generatedAt: string,
  sources: Record<string, ProvenanceSourceEntry>,
  options: ExcelCoverOptions = {}
): RowSheet {
  const edition = options.edition ?? "full";
  const orderedToc = orderExcelItems(options.tocEntries ?? []);
  const subtitle =
    edition === "overview"
      ? `Přehledový sešit (${orderedToc.length} klíčových tabulek pro lékaře, novináře a pacienty) · Kompletní verze se všemi ${DATASET_SCHEMAS.length} tabulkami: data/excel/t1d-cz-data.xlsx`
      : `Kompletní sešit (všech ${orderedToc.length || DATASET_SCHEMAS.length} tabulek v ${EXCEL_SECTIONS.length} tematických sekcích) · Lehký přehled: data/excel/t1d-cz-prehled.xlsx`;

  const tocRows: Row[] = [];
  if (orderedToc.length > 0) {
    tocRows.push([
      { value: "OBSAH SEŠITU (klikněte na „Otevřít“ pro přechod na list)", fontWeight: "bold" },
    ]);
    tocRows.push([
      { value: "List", fontWeight: "bold", backgroundColor: "#F3F4F6" },
      { value: "Odkaz", fontWeight: "bold", backgroundColor: "#F3F4F6" },
      { value: "Řádků", fontWeight: "bold", backgroundColor: "#F3F4F6" },
      { value: "Název tabulky", fontWeight: "bold", backgroundColor: "#F3F4F6" },
      { value: "Zdroj", fontWeight: "bold", backgroundColor: "#F3F4F6" },
      { value: "Identifikátor (CSV/Parquet)", fontWeight: "bold", backgroundColor: "#F3F4F6" },
      { value: "Stručná metodická poznámka", fontWeight: "bold", backgroundColor: "#F3F4F6" },
    ]);

    const coverageRef = escapeExcelSheetRef(EXCEL_COVERAGE_SHEET_NAME);
    const coverageBg = { backgroundColor: "#FEF3C7" } as const;
    // The coverage sheet exists exactly when the device catalog does (see export-standards).
    const hasDevices = orderedToc.some((e) => e.spec.name === "vzp-diabetes-devices");
    if (hasDevices)
      tocRows.push([
        { value: EXCEL_COVERAGE_SHEET_NAME, fontWeight: "bold", ...coverageBg },
        {
          type: "Formula",
          value: `HYPERLINK("#'${coverageRef}'!A1", "Otevřít")`,
          textColor: "#0F766E",
          fontWeight: "bold",
          ...coverageBg,
        },
        { value: "", ...coverageBg },
        {
          value: "Přehled úhrad pomůcek pro diabetes na jednu stránku",
          fontWeight: "bold",
          ...coverageBg,
        },
        { value: "VZP", ...coverageBg },
        { value: "vzp-diabetes-devices", ...coverageBg },
        {
          value: "Neoficiální orientační přehled k tisku. Vše ověřte u pojišťovny.",
          ...coverageBg,
        },
      ]);

    const totalFields = orderedToc.reduce((acc, e) => acc + e.spec.fields.length, 0);
    const glossaryRef = escapeExcelSheetRef(EXCEL_GLOSSARY_SHEET_NAME);
    tocRows.push([
      { value: EXCEL_GLOSSARY_SHEET_NAME, fontWeight: "bold", backgroundColor: "#FEFCE8" },
      {
        type: "Formula",
        value: `HYPERLINK("#'${glossaryRef}'!A1", "Otevřít")`,
        textColor: "#0F766E",
        fontWeight: "bold",
        backgroundColor: "#FEFCE8",
      },
      { type: Number, value: totalFields, backgroundColor: "#FEFCE8" },
      {
        value: "Vysvětlivky všech sloupců, jednotek, prázdných buněk (< 5) a kódů",
        fontWeight: "bold",
        backgroundColor: "#FEFCE8",
      },
      { value: "", backgroundColor: "#FEFCE8" },
      { value: "codebook.csv + codelists.csv", backgroundColor: "#FEFCE8" },
      {
        value:
          "Začněte zde, když není jasné, co znamená sloupec, kohorta (např. youth_0_19_insulin_only) nebo prázdná buňka.",
        backgroundColor: "#FEFCE8",
      },
    ]);

    for (const section of EXCEL_SECTIONS) {
      const sectionItems = orderedToc.filter(
        (e) => getExcelSectionForSpec(e.spec).id === section.id
      );
      if (sectionItems.length === 0) continue;
      tocRows.push([
        {
          value: section.labelCs,
          fontWeight: "bold",
          backgroundColor: section.headerBg,
          textColor: section.accentColor,
        },
        { value: "", backgroundColor: section.headerBg },
        { value: "", backgroundColor: section.headerBg },
        { value: "", backgroundColor: section.headerBg },
        { value: "", backgroundColor: section.headerBg },
        { value: "", backgroundColor: section.headerBg },
        { value: "", backgroundColor: section.headerBg },
      ]);
      for (const item of sectionItems) {
        const ref = escapeExcelSheetRef(item.spec.excelSheetName);
        const { source, title } = splitExcelTitleCs(item.spec.titleCs);
        tocRows.push([
          { value: item.spec.excelSheetName, fontWeight: "bold" },
          {
            type: "Formula",
            value: `HYPERLINK("#'${ref}'!A1", "Otevřít")`,
            textColor: section.accentColor,
            fontWeight: "bold",
          },
          { type: Number, value: item.rowCount },
          { value: title },
          { value: source },
          { value: item.spec.name },
          { value: item.spec.methodologyNoteCs },
        ]);
      }
    }
    tocRows.push([{ value: "" }]);
  }

  const coverRows: Row[] = [
    [
      {
        value: "t1d-cz-data: Otevřená data o diabetu 1. typu v Česku (MKN-10 E10)",
        fontWeight: "bold",
      },
    ],
    [{ value: subtitle }],
    [
      {
        value: `Vygenerováno: ${generatedAt.slice(0, 10)} · Licence kompilace: CC BY 4.0 · Licence každého zdroje je v tabulce zdrojů na konci listu · Repozitář: ${REPO_URL}`,
      },
    ],
    [{ value: "" }],
    ...tocRows,
    [{ value: "ZÁSADNÍ METODICKÁ PRAVIDLA (ÚZIS ČR)", fontWeight: "bold" }],
    [
      {
        value: `1. Počty unikátních pacientů v NR-04-82, NR-04-80 a NR-04-77 NIKDY nesčítejte napříč kódy, léky ani výkony. Naopak korunové úhrady a balení v listu '${INSURER_SHEET_NAME}' (NR-04-30) lze sčítat.`,
      },
    ],
    [
      {
        value:
          "2. Na eReceptech (doklad 10, NR-04-80) diagnóza chybí u ~84,5 % pacientů, zatímco na poukazech sk. 05 (doklad 13, NR-04-82) je vyplněna v 99,999 % záznamů; proto uvádíme odděleně věkový a E10 pohled.",
      },
    ],
    [
      {
        value:
          "3. Národní diabetologický registr (NR-18-01) neodděluje E10/E11; čistě inzulinové kohorty (youth_0_19_insulin_only, insulin_only_0_39) slouží jako transparentní odhad (binární příznak = min. 1 poukaz za rok, ne 365 dní).",
      },
    ],
    [
      {
        value:
          "4. Význam prázdných buněk a SDC: v listech NDR a Hospitalizace značí prázdná buňka ochranu malých buněk (< 5 SDC) nebo neuzavřený následující rok (2025 Y+1); ve VZP a Výkonech značí údaj, který se na položku nevztahuje.",
      },
    ],
    [
      {
        value:
          orderedToc.length === 0 || orderedToc.some((e) => e.spec.name === "t1d-clinics-sites")
            ? `5. GDPR: ${DATASET_SCHEMAS.length - 1} tabulek obsahuje výhradně anonymní agregace/katalog bez osobních údajů; list '${CLINICS_SHEET_NAME}' (t1d-clinics-sites) uvádí veřejné údaje právnických osob a nemocnic z NRPZS (čl. 6 odst. 1 písm. f) GDPR). Citace (ČSN ISO 690): HOZÁK, Sebastian. t1d-cz-data: Otevřená data o diabetu 1. typu v Česku [datová sada]. Verze ${DATA_VERSION}. ${generatedAt.slice(0, 4)}. Dostupné z: ${REPO_URL}`
            : `5. GDPR: Všech ${orderedToc.length} datových listů v tomto přehledovém sešitu obsahuje výhradně anonymní agregace a úhradové katalogy bez osobních údajů (adresář t1d-clinics-sites je samostatně v kompletním sešitu t1d-cz-data.xlsx). Citace (ČSN ISO 690): HOZÁK, Sebastian. t1d-cz-data: Otevřená data o diabetu 1. typu v Česku [datová sada]. Verze ${DATA_VERSION}. ${generatedAt.slice(0, 4)}. Dostupné z: ${REPO_URL}`,
      },
    ],
    [{ value: "" }],
    [
      { value: "ID zdroje", fontWeight: "bold", backgroundColor: "#E8F4F4" },
      { value: "Správce", fontWeight: "bold", backgroundColor: "#E8F4F4" },
      { value: "Licence", fontWeight: "bold", backgroundColor: "#E8F4F4" },
      { value: "Poslední změna", fontWeight: "bold", backgroundColor: "#E8F4F4" },
      { value: "SHA-256", fontWeight: "bold", backgroundColor: "#E8F4F4" },
      { value: "Oficiální URL", fontWeight: "bold", backgroundColor: "#E8F4F4" },
    ],
    ...coverSourceIds(
      Object.keys(sources),
      orderedToc.map((e) => e.spec)
    ).map((id): Row => {
      const s = sources[id]!;
      return [
        { value: id },
        { value: s.publisher },
        { value: s.license },
        { value: coverDay(s.lastModified) },
        { value: s.sha256 },
        { value: s.finalUrl },
      ];
    }),
  ];

  return {
    sheet: EXCEL_COVER_SHEET_NAME,
    columns: [
      { width: 24 },
      { width: 14 },
      { width: 12 },
      { width: 44 },
      { width: 24 },
      { width: 32 },
      { width: 64 },
    ],
    data: coverRows,
  };
}

/** Builds a human-readable Czech column glossary & codelist reference sheet for the workbook. */
export function buildExcelGlossarySheet(specs: readonly DatasetSpec[]): RowSheet {
  const ordered = orderExcelItems(specs.map((spec) => ({ spec }))).map((x) => x.spec);
  const rows: Row[] = [
    [
      {
        value: "SLOVNÍČEK SLOUPCŮ A KÓDŮ (vysvětlivky ke všem datovým listům v tomto sešitu)",
        fontWeight: "bold",
      },
    ],
    [
      {
        value:
          "Každý datový list má nahoře český název sloupce (tučně) a nad ním šedě strojový název z CSV. Kódy jsou v listech přeložené do češtiny, CSV a Parquet je drží beze změny.",
      },
    ],
    [{ value: "" }],
    [
      { value: "List", fontWeight: "bold", backgroundColor: "#E6F4F3" },
      { value: "Sloupec v Excelu", fontWeight: "bold", backgroundColor: "#E6F4F3" },
      { value: "Název v CSV", fontWeight: "bold", backgroundColor: "#E6F4F3" },
      { value: "Typ", fontWeight: "bold", backgroundColor: "#E6F4F3" },
      { value: "Jednotka", fontWeight: "bold", backgroundColor: "#E6F4F3" },
      { value: "Co sloupec znamená (česky)", fontWeight: "bold", backgroundColor: "#E6F4F3" },
      { value: "Význam prázdné buňky", fontWeight: "bold", backgroundColor: "#E6F4F3" },
    ],
  ];

  for (const spec of ordered) {
    for (const f of spec.fields) {
      const rawUnit = inferUnit(spec.name, f);
      const rawMissing = inferMissingSemantics(spec.name, f);
      rows.push([
        { value: spec.excelSheetName },
        { value: excelFieldLabelCs(spec.name, f.name), fontWeight: "bold" },
        { value: f.name, textColor: "#6B7280" },
        { value: f.type },
        { value: UNIT_CS[rawUnit] ?? rawUnit },
        { value: f.descriptionCs },
        { value: MISSING_SEMANTICS_CS[rawMissing] ?? rawMissing },
      ]);
    }
  }

  rows.push([{ value: "" }]);
  rows.push([
    {
      value: "ČÍSELNÍK KOHORT, ÚHRADOVÝCH SKUPIN A HLAVNÍCH KÓDŮ",
      fontWeight: "bold",
    },
  ]);
  rows.push([
    { value: "Kategorie číselníku", fontWeight: "bold", backgroundColor: "#EAF1FA" },
    { value: "Kód v tabulce", fontWeight: "bold", backgroundColor: "#EAF1FA" },
    { value: "Význam (česky)", fontWeight: "bold", backgroundColor: "#EAF1FA" },
  ]);

  for (const entry of buildCodelistRows()) {
    // Skip the 78 LAU-1 district codes in the summary glossary (districts have their own dedicated sheet).
    if (entry.codelist === "district_lau1") continue;
    rows.push([
      { value: CODELIST_LABEL_CS[entry.codelist] ?? entry.codelist },
      { value: entry.code, fontWeight: "bold" },
      { value: entry.label_cs },
    ]);
  }

  return {
    sheet: EXCEL_GLOSSARY_SHEET_NAME,
    stickyRowsCount: 4,
    columns: [
      { width: 24 },
      { width: 28 },
      { width: 28 },
      { width: 12 },
      { width: 22 },
      { width: 66 },
      { width: 46 },
    ],
    data: rows,
  };
}

/** Writes the multi-sheet `.xlsx` workbook with AutoFilters and normalized ZIP timestamps. */
export async function writeDeterministicWorkbook(
  sheets: RowSheet[],
  xlsxPath: string,
  generatedAt: string
): Promise<number> {
  await writeXlsxFile(sheets).toFile(xlsxPath);
  const rawXlsx = await readFile(xlsxPath);
  const autoFilters: WorksheetAutoFilterSpec[] = [];
  const landscape: number[] = [];
  for (let i = 0; i < sheets.length; i++) {
    const s = sheets[i]!;
    if (s.orientation === "landscape") landscape.push(i + 1);
    if (s.sheet === EXCEL_COVER_SHEET_NAME || s.sheet === EXCEL_COVERAGE_SHEET_NAME) continue;
    const headerRow = s.stickyRowsCount ?? 1;
    const colCount = s.columns?.length ?? s.data[headerRow - 1]?.length ?? 0;
    if (colCount > 0 && s.data.length >= headerRow) {
      autoFilters.push({
        sheetIndex: i + 1,
        headerRow,
        lastRow: s.data.length,
        columnCount: colCount,
      });
    }
  }
  const withFilters = convertXlsxInternalLinks(
    injectXlsxFitToWidth(injectXlsxAutoFilters(rawXlsx, autoFilters), landscape)
  );
  const deterministicDate = new Date(generatedAt);
  await writeFile(
    xlsxPath,
    normalizeZipTimestamps(
      withFilters,
      Number.isFinite(deterministicDate.getTime())
        ? deterministicDate
        : new Date("2026-01-01T00:00:00Z")
    )
  );
  return (await stat(xlsxPath)).size;
}
