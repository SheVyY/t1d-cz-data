// Dataset schemas: ESP2013 standardized regional rates and district rates.
// Part of DATASET_SCHEMAS in schemas.ts; file order there is the published table order.
import type { DatasetSpec } from "./schema-types.ts";

export const STANDARDIZED_RATE_SCHEMAS: readonly DatasetSpec[] = [
  {
    name: "t1d-regional-rates-esp2013",
    excelSheetName: "1.10 Krajské míry ESP",
    titleCs:
      "ÚZIS + ČSÚ OBY02D: Krajské míry na 100 000 obyvatel a věková standardizace ESP 2013 (2010–2025)",
    titleEn:
      "UZIS + CZSO OBY02D: Regional Rates per 100,000 Inhabitants & Direct ESP 2013 Age Standardization (2010–2025)",
    descriptionCs:
      "Přepočty krajských kohort NDR (mládež 0–19 let, 0–39 let a všichni čistě na inzulinu), hospitalizací E10 (NR-05-01) a pracovišť diabetologie (NR-01-06) na 100 000 obyvatel podle středního stavu obyvatelstva ČSÚ OBY02D k 1. 7., včetně přímé věkové standardizace dle European Standard Population 2013 (18 pětiletých pásem) a 95% intervalů spolehlivosti (Byar / Fay-Feuer).",
    descriptionEn:
      "Population-standardized Czech regional rates per 100,000 mid-year inhabitants across all 14 NUTS-3 regions combining UZIS CR NDR cohorts, E10 hospitalizations (NR-05-01), registered diabetology care sites (NR-01-06), and CZSO OBY02D population denominators (2010 to 2025), including direct European Standard Population 2013 (18 five-year bands) age standardization and 95% Byar and Fay-Feuer gamma CIs under < 5 SDC.",
    methodologyNoteCs:
      "ČSÚ OBY02D (IndicatorType 9379, střední stav k 1. 7.; od roku 2021 navazuje jmenovatel na sčítání lidu 2021, takže přechod 2020–2021 nese změnu demografického základu; čitatel z NDR používá věk k 31. 12.). Pacienti s neznámým bydlištěm (CZ099) nejsou v čitateli krajských měr podle bydliště, zatímco jmenovatel zahrnuje celou populaci kraje, takže krajské součty nedávají všechny pacienty celostátní kohorty. Všechny počty dědí < 5 SDC ochranu z NDR/NRHOSP; ASR ESP 2013 je publikováno pouze při neskrytém krajském součtu (>= 20 osob). Pracoviště na 100 tis. jsou přiřazena k poslednímu uzavřenému ročníku NDR.",
    sourceIds: ["uzis-nr-18-01", "csu-oby02d", "uzis-nr-05-01", "uzis-nr-01-06"],
    primaryKey: ["year", "region_code"],
    fields: [
      { name: "year", type: "integer", descriptionCs: "Kalendářní rok (2010–2025)" },
      { name: "region_code", type: "string", descriptionCs: "NUTS-3 kód kraje (CZ010–CZ080)" },
      { name: "region_name", type: "string", descriptionCs: "Název kraje" },
      {
        name: "pop_total",
        type: "integer",
        unit: "inhabitants",
        descriptionCs: "Střední stav obyvatel kraje k 1. 7. (ČSÚ OBY02D)",
      },
      {
        name: "pop_0_19",
        type: "integer",
        unit: "inhabitants",
        descriptionCs: "Střední stav obyvatel 0–19 let v kraji k 1. 7. (ČSÚ OBY02D)",
      },
      {
        name: "pop_0_39",
        type: "integer",
        unit: "inhabitants",
        descriptionCs: "Střední stav obyvatel 0–39 let v kraji k 1. 7. (ČSÚ OBY02D)",
      },
      {
        name: "youth_0_19_patients",
        type: "integer",
        nullable: true,
        unit: "unique_patients",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Děti a dospívající 0–19 let čistě na inzulinu v NDR (< 5 SDC)",
      },
      {
        name: "youth_0_19_per_100k",
        type: "number",
        nullable: true,
        unit: "per_100k_youth",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Prevalence čistě inzulinové kohorty 0–19 let na 100 000 obyvatel 0–19 let (bez pacientů s neznámým bydlištěm CZ099 v čitateli)",
      },
      {
        name: "youth_0_19_per_100k_ci_low",
        type: "number",
        nullable: true,
        unit: "per_100k_youth",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Dolní mez 95% Poissonova/Byarova CI na 100 000 obyvatel 0–19 let",
      },
      {
        name: "youth_0_19_per_100k_ci_high",
        type: "number",
        nullable: true,
        unit: "per_100k_youth",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Horní mez 95% Poissonova/Byarova CI na 100 000 obyvatel 0–19 let",
      },
      {
        name: "insulin_only_0_39_patients",
        type: "integer",
        nullable: true,
        unit: "unique_patients",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Pacienti 0–39 let čistě na inzulinu v NDR (< 5 SDC)",
      },
      {
        name: "insulin_only_0_39_per_100k",
        type: "number",
        nullable: true,
        unit: "per_100k_inhabitants",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Hrubá prevalence kohorty 0–39 let na 100 000 obyvatel 0–39 let",
      },
      {
        name: "insulin_only_all_patients",
        type: "integer",
        nullable: true,
        unit: "unique_patients",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Všichni pacienti čistě na inzulinu v NDR (< 5 SDC)",
      },
      {
        name: "insulin_only_all_crude_per_100k",
        type: "number",
        nullable: true,
        unit: "per_100k_inhabitants",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Hrubá prevalence kohorty všech věků na 100 000 obyvatel",
      },
      {
        name: "insulin_only_all_asr_esp2013",
        type: "number",
        nullable: true,
        unit: "per_100k_inhabitants",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Přímo věkově standardizovaná míra (ESP 2013, 18 pětiletých pásem) na 100 000 obyvatel",
      },
      {
        name: "asr_esp2013_ci_low",
        type: "number",
        nullable: true,
        unit: "per_100k_inhabitants",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Dolní mez 95% Fay-Feuer gama CI pro ASR ESP 2013",
      },
      {
        name: "asr_esp2013_ci_high",
        type: "number",
        nullable: true,
        unit: "per_100k_inhabitants",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Horní mez 95% Fay-Feuer gama CI pro ASR ESP 2013",
      },
      {
        name: "hosp_e10_per_100k",
        type: "number",
        nullable: true,
        unit: "cases_per_100k_inhabitants",
        missingSemantics: "sdc_under_5_or_not_yet_observable",
        descriptionCs: "Hospitalizace E10 (NR-05-01) na 100 000 obyvatel kraje",
      },
      {
        name: "clinics_per_100k",
        type: "number",
        nullable: true,
        unit: "sites_per_100k_inhabitants",
        missingSemantics: "not_applicable",
        descriptionCs:
          "Registrovaná diabetologická pracoviště (NRPZS) na 100 000 obyvatel (jen poslední ročník)",
      },
      {
        name: "paediatric_clinics_per_100k_youth",
        type: "number",
        nullable: true,
        unit: "sites_per_100k_inhabitants",
        missingSemantics: "not_applicable",
        descriptionCs:
          "Pracoviště s oborem dětská endokrinologie a diabetologie na 100 000 obyvatel 0–19 let (jen poslední ročník)",
      },
      {
        name: "suppression_flag",
        type: "string",
        descriptionCs: "Neprůhledný příznak ochrany malých buněk (< 5): none, partial, primary",
      },
    ],
  },
  {
    name: "t1d-district-rates",
    excelSheetName: "1.11 Okresní míry",
    titleCs:
      "ÚZIS + ČSÚ OBY02D: Okresní míry mládeže 0–19 let a pracovišť na 100 000 obyvatel (77 okresů)",
    titleEn:
      "UZIS + CZSO OBY02D: District Rates per 100,000 Inhabitants for Youth 0–19 & Diabetology Sites (77 Districts)",
    descriptionCs:
      "Přepočet okresní čistě inzulinové kohorty NDR (0–19 let i všechny věky) a registrovaných diabetologických pracovišť (NRPZS) na 100 000 obyvatel pro všech 77 okresů ČR (LAU-1, nejnovější ročník) s 95% Byarovými intervaly spolehlivosti a < 5 SDC ochranou.",
    descriptionEn:
      "District-level population-standardized rates per 100,000 mid-year inhabitants across all 77 LAU-1 districts with 95% Byar Poisson CIs and < 5 SDC for the latest closed NDR year, combining UZIS CR NR-18-01 insulin-only cohorts (youth 0 to 19 and all ages), registered diabetology care sites (NR-01-06), and CZSO OBY02D denominators. Excludes unknown residence CZ0999 from numerators.",
    methodologyNoteCs:
      "Střední stav obyvatel k 1. 7. z ČSÚ OBY02D (od roku 2021 navazuje na sčítání lidu 2021; čitatel z NDR používá věk k 31. 12.; okres Praha CZ0100 přebírá NUTS-3 CZ010). Pacienti s neznámým bydlištěm (CZ0999) nejsou v čitateli okresních měr podle bydliště, takže okresní součty nedávají všechny pacienty celostátní kohorty. U menších okresů (Jeseník, Rokycany aj.) vždy sledujte šířku 95% CI.",
    sourceIds: ["uzis-nr-18-01", "csu-oby02d", "uzis-nr-01-06"],
    primaryKey: ["year", "district_code"],
    fields: [
      { name: "year", type: "integer", descriptionCs: "Kalendářní rok (2025)" },
      { name: "region_code", type: "string", descriptionCs: "NUTS-3 kód kraje" },
      { name: "region_name", type: "string", descriptionCs: "Název kraje" },
      { name: "district_code", type: "string", descriptionCs: "LAU-1 kód okresu ČR (77 okresů)" },
      { name: "district_name", type: "string", descriptionCs: "Název okresu" },
      {
        name: "pop_total",
        type: "integer",
        unit: "inhabitants",
        descriptionCs: "Střední stav obyvatel okresu k 1. 7. (ČSÚ OBY02D)",
      },
      {
        name: "pop_0_19",
        type: "integer",
        unit: "inhabitants",
        descriptionCs: "Střední stav obyvatel 0–19 let v okrese k 1. 7. (ČSÚ OBY02D)",
      },
      {
        name: "youth_0_19_patients",
        type: "integer",
        nullable: true,
        unit: "unique_patients",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Děti a dospívající 0–19 let čistě na inzulinu v NDR (< 5 SDC)",
      },
      {
        name: "youth_0_19_per_100k",
        type: "number",
        nullable: true,
        unit: "per_100k_youth",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Prevalence kohorty 0–19 let na 100 000 obyvatel 0–19 let v okrese (bez pacientů s neznámým bydlištěm CZ0999 v čitateli)",
      },
      {
        name: "youth_0_19_per_100k_ci_low",
        type: "number",
        nullable: true,
        unit: "per_100k_youth",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Dolní mez 95% Byarova CI na 100 000 obyvatel 0–19 let",
      },
      {
        name: "youth_0_19_per_100k_ci_high",
        type: "number",
        nullable: true,
        unit: "per_100k_youth",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Horní mez 95% Byarova CI na 100 000 obyvatel 0–19 let",
      },
      {
        name: "insulin_only_all_patients",
        type: "integer",
        nullable: true,
        unit: "unique_patients",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Všichni pacienti čistě na inzulinu v okrese (< 5 SDC)",
      },
      {
        name: "insulin_only_all_crude_per_100k",
        type: "number",
        nullable: true,
        unit: "per_100k_inhabitants",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Hrubá prevalence všech čistě na inzulinu na 100 000 obyvatel okresu",
      },
      {
        name: "clinics_per_100k",
        type: "number",
        nullable: true,
        unit: "sites_per_100k_inhabitants",
        missingSemantics: "not_applicable",
        descriptionCs: "Registrovaná diabetologická pracoviště (NRPZS) na 100 000 obyvatel okresu",
      },
      {
        name: "suppression_flag",
        type: "string",
        descriptionCs: "Neprůhledný příznak ochrany malých buněk (< 5): none, partial, primary",
      },
    ],
  },
];
