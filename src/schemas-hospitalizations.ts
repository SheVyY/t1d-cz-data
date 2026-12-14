// Dataset schemas: E10 hospitalizations by year, region, age and subcode.
// Part of DATASET_SCHEMAS in schemas.ts; file order there is the published table order.
import type { DatasetSpec } from "./schema-types.ts";

export const HOSPITALIZATION_SCHEMAS: readonly DatasetSpec[] = [
  {
    name: "t1d-hospitalizations-e10",
    excelSheetName: "2.1 Hospitalizace 31 let",
    titleCs: "ÚZIS NRHOSP NR-05-01: Vývoj hospitalizací pro hlavní dg. E10 (1994–2024, 31 ročníků)",
    titleEn:
      "UZIS NRHOSP NR-05-01: Hospitalization Cases for Primary ICD-10 E10 (1994–2024, 31 Years)",
    descriptionCs:
      "Počty hospitalizačních případů v ČR s hlavní diagnózou E10 od roku 1994, rozdělené podle pohlaví (s ochranou < 5), na neodkladná (akutní) vs. plánovaná přijetí, mládež 0–19 let, operace a úmrtí.",
    descriptionEn:
      "31-year national time series of inpatient hospitalization episodes with primary 3-character ICD-10 diagnosis E10 from UZIS CR NRHOSP (NR-05-01, 1994 to 2024), broken down by sex (< 5 SDC), emergency (unscheduled) vs. planned vs. other admissions, youth aged 0 to 19, surgical procedures (note 2020 to 2021 diabetic foot coding break U69.74), and in-hospital deaths. Counts hospitalization episodes rather than unique patients.",
    methodologyNoteCs:
      "Jde o počty hospitalizačních případů (nikoliv unikátních pacientů). Z GDPR důvodů má otevřený NRHOSP diagnózu zkrácenou na 3 znaky (E10). Sloupce male_cases a female_cases jsou potlačeny na null v ročnících, kde počet případů s neuvedeným pohlavím spadá do intervalu 1–4.",
    sourceIds: ["uzis-nr-05-01"],
    primaryKey: ["year"],
    fields: [
      {
        name: "year",
        type: "integer",
        descriptionCs: "Rok propuštění z hospitalizace (1994–2024)",
      },
      {
        name: "total_cases",
        type: "integer",
        descriptionCs: "Celkem hospitalizačních případů s hlavní dg. E10",
      },
      {
        name: "male_cases",
        type: "integer",
        nullable: true,
        missingSemantics: "sdc_under_5",
        descriptionCs: "Hospitalizace mužů (pohlavi = 1; null při ochraně < 5 zbytkových případů)",
      },
      {
        name: "female_cases",
        type: "integer",
        nullable: true,
        missingSemantics: "sdc_under_5",
        descriptionCs: "Hospitalizace žen (pohlavi = 2; null při ochraně < 5 zbytkových případů)",
      },
      {
        name: "urgent_cases",
        type: "integer",
        descriptionCs: "Neodkladná (akutní) přijetí (druh_prijeti = 1)",
      },
      {
        name: "planned_cases",
        type: "integer",
        descriptionCs: "Plánovaná přijetí (druh_prijeti = 2)",
      },
      {
        name: "other_admission_cases",
        type: "integer",
        descriptionCs: "Ostatní typy přijetí (druh_prijeti = 3)",
      },
      {
        name: "youth_0_19_cases",
        type: "integer",
        descriptionCs: "Hospitalizace E10 ve věku 0–19 let",
      },
      {
        name: "youth_0_19_urgent_cases",
        type: "integer",
        descriptionCs: "Neodkladná přijetí E10 ve věku 0–19 let",
      },
      {
        name: "with_surgery_cases",
        type: "integer",
        descriptionCs:
          "Hospitalizace s operačním výkonem (operace > 0; pozor na zlom 2020–2021: od roku 2021 smí být syndrom diabetické nohy U69.74 hlavní diagnózou podle Pravidel kódování v03, pravidlo 4.22.2.4, čemuž odpovídá pokles operací u E10)",
      },
      { name: "in_hospital_deaths", type: "integer", descriptionCs: "Úmrtí během hospitalizace" },
      { name: "urgent_share_pct", type: "number", descriptionCs: "Podíl neodkladných přijetí (%)" },
    ],
  },
  {
    name: "t1d-hospitalizations-by-region",
    excelSheetName: "2.3 Hospitalizace podle krajů",
    titleCs: "ÚZIS NRHOSP NR-05-01: Hospitalizace E10 podle krajů ČR (2010–2024)",
    titleEn: "UZIS NRHOSP NR-05-01: E10 Hospitalizations by Czech Region (2010–2024)",
    descriptionCs:
      "Roční počty hospitalizačních případů s hlavní diagnózou E10 v jednotlivých krajích ČR od roku 2010.",
    descriptionEn:
      "Annual counts of inpatient hospitalization episodes with primary ICD-10 diagnosis E10 across Czech NUTS-3 regions of patient residence from UZIS CR NRHOSP (NR-05-01, 2010 to 2024), including emergency vs. planned splits, youth aged 0 to 19 episodes, and crude rates per 1,000 insulin-only NDR patients under < 5 SDC.",
    methodologyNoteCs:
      "Kraj odpovídá kraji bydliště pacienta; obsahuje absolutní počty případů a orientační hrubý přepočet hosp_per_1000_ndr (bez věkové standardizace na 100 tis. obyvatel ČSÚ; u CZ099 vzniká meziregistrový artefakt).",
    sourceIds: ["uzis-nr-05-01"],
    primaryKey: ["year", "region_code"],
    foreignKeys: [
      {
        fields: ["year"],
        reference: { resource: "t1d-hospitalizations-e10", fields: ["year"] },
      },
    ],
    fields: [
      { name: "year", type: "integer", descriptionCs: "Rok propuštění" },
      { name: "region_code", type: "string", descriptionCs: "NUTS-3 kód kraje" },
      { name: "region_name", type: "string", descriptionCs: "Název kraje" },
      {
        name: "suppression_flag",
        type: "string",
        descriptionCs:
          "Příznak ochrany malých buněk (<5): none, partial (potlačena dílčí metrika), primary (potlačen celý řádek); veřejný příznak záměrně nerozlišuje primární vs. sekundární ochranu",
      },
      {
        name: "total_cases",
        type: "integer",
        nullable: true,
        descriptionCs: "Celkem hospitalizací E10 (prázdné při <5)",
      },
      {
        name: "urgent_cases",
        type: "integer",
        nullable: true,
        descriptionCs: "Neodkladná přijetí E10 (prázdné při <5)",
      },
      {
        name: "planned_cases",
        type: "integer",
        nullable: true,
        descriptionCs: "Plánovaná přijetí E10 (prázdné při <5)",
      },
      {
        name: "youth_0_19_cases",
        type: "integer",
        nullable: true,
        descriptionCs: "Hospitalizace E10 ve věku 0–19 let (prázdné při <5)",
      },
      {
        name: "hosp_per_1000_ndr",
        type: "number",
        nullable: true,
        unit: "cases_per_1000_patients",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Hrubý přepočet hospitalizací E10 na 1 000 pacientů čistě na inzulinu v NDR ve stejném roce a kraji (insulin_only_all; null při potlačení čitatele nebo jmenovatele)",
      },
    ],
  },
  {
    name: "t1d-hospitalizations-by-age",
    excelSheetName: "2.4 Hospitalizace podle věku",
    titleCs: "ÚZIS NRHOSP NR-05-01: Hospitalizace E10 podle 5letých věkových pásem (2015–2024)",
    titleEn: "UZIS NRHOSP NR-05-01: E10 Hospitalizations by 5-Year Age Band (2015–2024)",
    descriptionCs:
      "Hospitalizační případy s hlavní diagnózou E10 rozdělené do 5letých věkových pásem včetně přímého srovnání 15–19 vs. 20–24 let a ostatních typů přijetí/překladů.",
    descriptionEn:
      "Annual inpatient hospitalization episodes with primary ICD-10 diagnosis E10 by 5-year age band (0-4 through 80+) from UZIS CR NRHOSP (NR-05-01, 2015 to 2024), enabling direct 15-19 vs. 20-24 transition comparisons across emergency, planned, and other admission types under < 5 SDC. Counts hospitalization episodes rather than unique patients.",
    methodologyNoteCs:
      "Počty hospitalizačních případů (ne unikátních osob); 80+ sdružuje starší 5letá pásma.",
    sourceIds: ["uzis-nr-05-01"],
    primaryKey: ["year", "age_from"],
    foreignKeys: [
      {
        fields: ["year"],
        reference: { resource: "t1d-hospitalizations-e10", fields: ["year"] },
      },
    ],
    fields: [
      { name: "year", type: "integer", descriptionCs: "Rok propuštění" },
      {
        name: "age_band",
        type: "string",
        descriptionCs: "5leté věkové pásmo (0-4, 5-9, ..., 15-19, 20-24, ..., 80+)",
      },
      {
        name: "age_from",
        type: "integer",
        descriptionCs: "Spodní hranice věkového pásma pro řazení",
      },
      {
        name: "total_cases",
        type: "integer",
        nullable: true,
        descriptionCs: "Celkem hospitalizačních případů s hlavní dg. E10 (prázdné při <5)",
      },
      {
        name: "urgent_cases",
        type: "integer",
        nullable: true,
        descriptionCs: "Neodkladná (akutní) přijetí s hlavní dg. E10 (prázdné při <5)",
      },
      {
        name: "planned_cases",
        type: "integer",
        nullable: true,
        descriptionCs: "Plánovaná přijetí s hlavní dg. E10 (prázdné při <5)",
      },
      {
        name: "other_admission_cases",
        type: "integer",
        nullable: true,
        descriptionCs: "Ostatní typy přijetí včetně překladů (druh_prijeti = 3; prázdné při <5)",
      },
      {
        name: "urgent_share_pct",
        type: "number",
        nullable: true,
        descriptionCs: "Podíl neodkladných přijetí (%, prázdné při <5)",
      },
    ],
  },
  {
    name: "t1d-hospitalizations-e10-subcodes",
    excelSheetName: "2.2 Hospitalizace E10.0-E10.9",
    titleCs:
      "ÚZIS NRHZS NR-04-40: Akutní hospitalizace podle 4znakové diagnózy E10.0–E10.9 (2010–2025)",
    titleEn:
      "UZIS NRHZS NR-04-40: Acute Hospitalizations by 4-Character ICD-10 Subcode E10.0–E10.9 (2010–2025)",
    descriptionCs:
      "16letý vývoj akutních hospitalizačních případů s hlavní 4znakovou diagnózou E10.0–E10.9 z NRHZS (metodika CZ-DRG): diabetická ketoacidóza (E10.1 DKA), kóma (E10.0), ledvinné/oční/neurologické/cévní komplikace (E10.2–E10.5) i nekomplikovaná přijetí (E10.9), rozdělené podle 4 věkových pásem, pohlaví a operací.",
    descriptionEn:
      "16-year series of acute inpatient hospitalization episodes by 4-character primary ICD-10 subcode E10.0 to E10.9 from UZIS CR NRHZS (NR-04-40, CZ-DRG methodology, 2010 to 2025), separating diabetic ketoacidosis (E10.1 DKA), coma (E10.0), organ complications (E10.2 to E10.5), and uncomplicated stays (E10.9) by 4 age bands, sex, and surgery under < 5 SDC. Counts acute episodes rather than unique patients and cannot separate onset DKA from recurrent DKA.",
    methodologyNoteCs:
      "Jde o počty akutních hospitalizačních případů (nikoliv unikátních osob; neobsahuje následnou/dlouhodobou péči ani samoplátce). Bez vazby na id_pacient neoddělí DKA při prvním záchytu (manifestaci) od opakované DKA u již známého T1D. Všechny malé buňky (1–4), doplňky, druhé pohlaví ve dvojici i sekundární buňky napříč věkovými pásmy a podkódy jsou chráněny pod < 5 SDC.",
    sourceIds: ["uzis-nr-04-40"],
    primaryKey: ["year", "icd10_code"],
    fields: [
      {
        name: "year",
        type: "integer",
        descriptionCs: "Rok propuštění z hospitalizace (2010–2025)",
      },
      {
        name: "icd10_code",
        type: "string",
        descriptionCs: "4znakový kód hlavní diagnózy MKN-10 (E10.0–E10.9)",
      },
      { name: "subcode_label_cs", type: "string", descriptionCs: "Český název podkódu MKN-10" },
      { name: "subcode_label_en", type: "string", descriptionCs: "Anglický název podkódu MKN-10" },
      {
        name: "suppression_flag",
        type: "string",
        descriptionCs: "Jednotný příznak ochrany malých buněk (< 5): none, partial, primary",
      },
      {
        name: "total_cases",
        type: "integer",
        nullable: true,
        unit: "hospitalization_cases",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Celkem akutních hospitalizačních případů pro daný 4znakový kód (prázdné při < 5)",
      },
      {
        name: "share_of_year_pct",
        type: "number",
        nullable: true,
        unit: "%",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Podíl podkódu ze všech akutních hospitalizací E10 v daném roce (%)",
      },
      {
        name: "youth_0_19_cases",
        type: "integer",
        nullable: true,
        unit: "hospitalization_cases",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Akutní hospitalizace ve věku 0–19 let (prázdné při < 5 SDC)",
      },
      {
        name: "young_adult_20_39_cases",
        type: "integer",
        nullable: true,
        unit: "hospitalization_cases",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Akutní hospitalizace ve věku 20–39 let (prázdné při < 5 SDC)",
      },
      {
        name: "adult_40_59_cases",
        type: "integer",
        nullable: true,
        unit: "hospitalization_cases",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Akutní hospitalizace ve věku 40–59 let (prázdné při < 5 SDC)",
      },
      {
        name: "senior_60_plus_cases",
        type: "integer",
        nullable: true,
        unit: "hospitalization_cases",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Akutní hospitalizace ve věku 60+ let (prázdné při < 5 SDC)",
      },
      {
        name: "male_cases",
        type: "integer",
        nullable: true,
        unit: "hospitalization_cases",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Akutní hospitalizace u mužů (pohlavi = 1; prázdné při < 5 SDC)",
      },
      {
        name: "female_cases",
        type: "integer",
        nullable: true,
        unit: "hospitalization_cases",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Akutní hospitalizace u žen (pohlavi = 2; prázdné při < 5 SDC)",
      },
      {
        name: "with_surgery_cases",
        type: "integer",
        nullable: true,
        unit: "hospitalization_cases",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Akutní hospitalizace s operačním výkonem (operace = 1; prázdné při < 5 SDC; pozor na zlom 2020–2021: od roku 2021 smí být syndrom diabetické nohy U69.74 hlavní diagnózou podle Pravidel kódování v03, pravidlo 4.22.2.4, čemuž odpovídá pokles operací u E10 a téměř zmizelá E10.5)",
      },
    ],
  },
];
