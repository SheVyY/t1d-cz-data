// Dataset schemas: Procedures and patients by medical specialty.
// Part of DATASET_SCHEMAS in schemas.ts; file order there is the published table order.
import type { DatasetSpec } from "./schema-types.ts";

export const SPECIALTY_SCHEMAS: readonly DatasetSpec[] = [
  {
    name: "t1d-procedures-by-specialty",
    excelSheetName: "2.7 Výkony podle odborností",
    titleCs: "ÚZIS NR-04-78: Výkony u hlavní diagnózy E10 podle lékařských odborností (2021–2025)",
    titleEn:
      "UZIS NR-04-78: Outpatient & Hospital Procedures for Primary ICD-10 E10 by Medical Specialty (2021–2025)",
    descriptionCs:
      "Roční přehled vykázaných výkonů s hlavní diagnózou E10 rozdělený podle 14 ověřených odborností (103 diabetologie, 104 endokrinologie, 301 ambulantní pediatrie, 3F1 lůžková pediatrie, 705 oftalmologie, 801 biochemie aj.).",
    descriptionEn:
      "Annual billed healthcare procedure volumes, contacts, SZV points, distinct procedure codes, and single-code peak unique patients under primary ICD-10 diagnosis E10 across 14 verified medical specialties from UZIS CR NR-04-78 (2021 to 2025). Never sum patient counts across procedure codes; specialty 302 in Czech coding is pediatric neurology, not pediatric diabetology.",
    methodologyNoteCs:
      "METODIKA ÚZIS (NR-04-78): Sloupec max_unique_patients_single_code udává maximum unikátních pacientů u jednoho výkonu dané odbornosti (počty pacientů napříč kódy nikdy nesčítejte). Oproti sadě NR-04-79 očištěné o duplicity (t1d-patients-by-specialty) zachytí NR-04-79 více osob u klinických ambulantních oborů s více kódy vyšetření (2025: diabetologie 103 53 353 vs. 51 671, interna 101 10 539 vs. 4 575, praktici 001 6 997 vs. 5 679, PLDD 002 563 vs. 189, chirurgie 501 1 900 vs. 1 795, neurologie 209 1 572 vs. 1 425), zatímco u laboratorní a vyžádané péče (801 biochemie 52 687 vs. 18 986, 818 hematologie 12 730 vs. 174) i části konziliárních či lůžkových odborností (705 oční 19 538 vs. 15 484, 301/3F1 pediatrie, 104 endokrinologie, 108 nefrologie, 925 domácí péče) vykazuje nejčetnější kód v NR-04-78 vyšší počet než přímé hlavičky s hlavní E10 v NR-04-79. Odbornost 302 v číselníku MZČR je dětská neurologie, nikoliv dětská diabetologie (dětská diabetologie vykazuje převážně pod 103, 104, 301 a 3F1).",
    sourceIds: ["uzis-nr-04-78"],
    primaryKey: ["year", "specialty_code"],
    fields: [
      {
        name: "year",
        type: "integer",
        unit: "calendar_year",
        descriptionCs: "Kalendářní rok vykázání výkonu",
      },
      {
        name: "specialty_code",
        type: "string",
        descriptionCs: "Kód odbornosti dle číselníku MZČR/VZP (např. 103, 301, 705)",
      },
      {
        name: "specialty_name_cs",
        type: "string",
        descriptionCs: "Český název lékařské odbornosti",
      },
      {
        name: "specialty_name_en",
        type: "string",
        descriptionCs: "Anglický název lékařské odbornosti",
      },
      {
        name: "distinct_procedure_codes",
        type: "integer",
        unit: "procedure_codes",
        descriptionCs: "Počet různých kódů výkonů vykázaných v dané odbornosti na dg. E10",
      },
      {
        name: "total_quantity",
        type: "integer",
        unit: "units",
        descriptionCs: "Celkový objem vykázaných výkonů (množství, sčitatelné)",
      },
      {
        name: "total_contacts",
        type: "integer",
        unit: "contacts",
        descriptionCs: "Součet vykázaných kontaktů přes výkony (nikoliv unikátní osoby)",
      },
      {
        name: "total_points",
        type: "integer",
        unit: "SZV_points",
        descriptionCs: "Celkový počet vykázaných bodů SZV (sčitatelné)",
      },
      {
        name: "max_unique_patients_single_code",
        type: "integer",
        unit: "unique_patients",
        descriptionCs: "Maximum unikátních pacientů na 1 výkon v odbornosti (dolní mez osob)",
      },
      {
        name: "top_procedure_code",
        type: "string",
        descriptionCs: "Kód výkonu s nejvyšším počtem unikátních pacientů v odbornosti",
      },
    ],
  },
  {
    name: "t1d-patients-by-specialty",
    excelSheetName: "2.9 Pacienti podle odborností",
    titleCs:
      "ÚZIS NR-04-79: Unikátní pacienti s hlavní diagnózou E10 podle lékařských odborností (2010–2025)",
    titleEn:
      "UZIS NR-04-79: Deduplicated Unique Patients with Primary ICD-10 E10 by Medical Specialty (2010–2025)",
    descriptionCs:
      "16letý přehled přesného počtu unikátních pacientů, kterým byla v daném kalendářním roce vykázána hlavní diagnóza E10 v dané smluvní odbornosti (ÚZIS NRHZS NR-04-79: živá sada 2021–2025 + neměnné archivy 2020 a 2010–2019), napříč 30 ověřenými odbornostmi v 6 funkčních skupinách (diabetologie, primární péče, screening komplikací, psychologie/nutriční péče/gynekologie/klinická farmacie, urgentní a lůžková péče, diagnostika a ošetřovatelská péče).",
    descriptionEn:
      "16-year series of exact deduplicated unique patients billed under primary ICD-10 diagnosis E10 in each of 30 verified Czech contracted medical specialties across 6 care groups from UZIS CR NRHZS NR-04-79 (2010 to 2025) under < 5 SDC. Never sum unique patients across specialties; long-term decline in specialty 103 reflects improved E10 vs. E11 coding specificity rather than falling type 1 diabetes prevalence.",
    methodologyNoteCs:
      "METODIKA ÚZIS (NR-04-79): Sada NR-04-79 je na straně ÚZIS ČR očištěna o duplicity na jednoho pojištěnce v kombinaci (rok, vykazující odbornost, 3znaková hlavní diagnóza E10). Oproti výkonové sadě NR-04-78 (t1d-procedures-by-specialty) zachytí NR-04-79 více unikátních osob u klinických ambulantních oborů s více kódy vyšetření (2025: diabetologie 103 53 353 vs. 51 671, interna 101 10 539 vs. 4 575, praktici 001 6 997 vs. 5 679, PLDD 002 563 vs. 189, chirurgie 501 1 900 vs. 1 795, neurologie 209 1 572 vs. 1 425), kdežto u laboratorních oborů a vyžádané či části konziliární péče (801 biochemie 18 986 vs. 52 687, 818 hematologie 174 vs. 12 730, 705 oční 15 484 vs. 19 538, 301/3F1 pediatrie, 104 endokrinologie, 108 nefrologie) má NR-04-79 nižší počty, protože zahrnuje jen doklady vyúčtované přímo danou odborností s hlavní diagnózou E10. Názvy odborností vycházejí z vyhlášky č. 134/1998 Sb. a číselníku VZP ODBORN; zkrácená upřesnění v závorce (specialty_name_cs), anglické názvy (specialty_name_en) a 6 skupin péče (specialty_group) přiřazuje repozitář. Chybějící kombinace (rok, odbornost) v tabulce znamená buď 0 vykázaných pacientů pod hlavní diagnózou E10 v daném roce, nebo neaktivní/neexistující kód odbornosti v číselníku ODBORN v daném roce (např. 719 od 2021, 006 od 2018, 911 jen 2010–2014). Počty pacientů se nikdy nesmějí sčítat napříč odbornostmi. U dospělých odrážejí počty pod E10 také historický překryv kódování u části inzulinem léčeného diabetu 2. typu (pokles v odb. 103 z 86 033 v roce 2010 na 53 353 v roce 2025 odpovídá zpřesňování kódování E10 vs. E11). Nízký počet pod hlavní dg. E10 u klinické psychologie (901: 26 osob v roce 2025) a samostatných nutričních terapeutů (916: 91 osob v roce 2025) odráží jak úzkou síť těchto pracovišť, tak vykazování psychologické péče pod diagnózami F43/F54 a nutriční péče pod odborností 103. Všechny buňky s 1 až 4 pacienty jsou skryty na null pod < 5 SDC.",
    sourceIds: ["uzis-nr-04-79", "uzis-nr-04-79-2020", "uzis-nr-04-79-2010-2019"],
    primaryKey: ["year", "specialty_code"],
    fields: [
      {
        name: "year",
        type: "integer",
        unit: "calendar_year",
        descriptionCs: "Kalendářní rok vykázání hlavní diagnózy E10 (2010–2025)",
      },
      {
        name: "specialty_code",
        type: "string",
        descriptionCs:
          "3znakový kód smluvní odbornosti dle vyhl. č. 134/1998 Sb. a číselníku VZP ODBORN (např. 103, 301, 705, 901, 916)",
      },
      {
        name: "specialty_name_cs",
        type: "string",
        descriptionCs:
          "Český název smluvní odbornosti podle vyhl. č. 134/1998 Sb. / číselníku VZP ODBORN se zkráceným upřesněním repozitáře pro grafy v závorce (např. ambulantní/lůžková péče, oční)",
      },
      {
        name: "specialty_name_en",
        type: "string",
        descriptionCs:
          "Zkrácený anglický název odbornosti přiřazený repozitářem podle českého číselníku VZP ODBORN",
      },
      {
        name: "specialty_group",
        type: "string",
        descriptionCs:
          "Zkrácená funkční skupina péče přiřazená repozitářem (číselník e10_specialty_group; není součástí VZP ODBORN): core_diabetes, primary_care, screening_complications, multidisciplinary, inpatient_acute, diagnostics_nursing",
      },
      {
        name: "suppression_flag",
        type: "string",
        descriptionCs:
          "Příznak ochrany malých buněk (< 5 SDC): none = neskryto, primary = buňka 1–4 skryta",
      },
      {
        name: "unique_patients",
        type: "integer",
        nullable: true,
        unit: "unique_patients",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Přesný počet unikátních pacientů bez duplicit s hlavní diagnózou E10 v dané odbornosti a roce (nesčítejte napříč odbornostmi; null při 1–4 osobách)",
      },
    ],
  },
];
