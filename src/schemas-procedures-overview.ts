// Dataset schemas: E10 procedures and the diabetes types overview.
// Part of DATASET_SCHEMAS in schemas.ts; file order there is the published table order.
import type { DatasetSpec } from "./schema-types.ts";

export const PROCEDURES_OVERVIEW_SCHEMAS: readonly DatasetSpec[] = [
  {
    name: "t1d-procedures-e10",
    excelSheetName: "2.5 Výkony E10",
    titleCs: "ÚZIS NR-04-77: Zdravotní výkony u hlavní diagnózy E10 (2021–2025)",
    titleEn:
      "UZIS NR-04-77: Reimbursed Healthcare Procedures for Primary Diagnosis E10 (2021–2025)",
    descriptionCs:
      "Klíčové diabetologické výkony odbornosti 103 (19 kódů) a sesterské výkony odbornosti 911 (3 kódy) dle vyhl. č. 134/1998 Sb., 7 VZP-specifických kódů HbA1c a AI screeningu retinopatie (13111–13114, 13117–13119, pouze VZP ČR), 20 výkonů s nejvíce pacienty v daném roce a 4 vždy ponechané rutinní screeningové kódy (81675, 81449, 09543, 01445) u hlavní diagnózy E10.",
    descriptionEn:
      "Annual reimbursed Czech SZV healthcare procedures billed under primary ICD-10 diagnosis E10 from UZIS CR NR-04-77 (2021 to 2025), covering all 29 key diabetology procedures (19 specialty 103 codes, 3 nursing specialty 911 codes, and 7 VZP-only HbA1c/AI retinopathy signal codes), top-20 annual codes by patient count, and 4 always-retained routine screening codes under < 5 SDC. Never sum unique patients across procedure codes.",
    methodologyNoteCs:
      "METODIKA ÚZIS: Unikátní pacienty (unique_patients) nikdy nesčítejte napříč různými kódy výkonů. Pravidlo výběru řádků za každý rok: všech 29 klíčových kódů v KEY_DIABETOLOGY_PROCEDURES (19 kódů odb. 103, 3 sesterské kódy odb. 911 a 7 kódů VZP 13111–13114, 13117–13119; is_key_diabetology = true), dále 20 výkonů s nejvyšším počtem unikátních pacientů v daném roce (včetně klíčových) a 4 vždy ponechané rutinní kódy (81675 UACR, 81449 laboratorní HbA1c, 09543 signální vyšetření specialisty, 01445 POCT HbA1c; is_key_diabetology = false). Výkony označené (VZP) pokrývají pouze pojištěnce VZP ČR (~60 % populace). Bodové výkony mají total_czk = null (úhrada se stanovuje přes úhradovou vyhlášku / PURO). OCHRANA SOUKROMÍ (SDC): u výkonů s 1–4 pacienty v roce jsou všechny počty řádku null a suppression_flag = primary.",
    sourceIds: ["uzis-nr-04-77"],
    primaryKey: ["year", "procedure_code"],
    fields: [
      { name: "year", type: "integer", descriptionCs: "Rok vykázání výkonu" },
      {
        name: "procedure_code",
        type: "string",
        descriptionCs: "5místný kód výkonu dle Seznamu zdravotních výkonů MZČR / VZP",
      },
      {
        name: "procedure_label",
        type: "string",
        descriptionCs: "Zkrácený název výkonu podle číselníku VZP",
      },
      {
        name: "is_key_diabetology",
        type: "boolean",
        descriptionCs:
          "Zda kód patří do výběru 29 klíčových diabetologických výkonů (19 kódů odb. 103, 3 sesterské kódy odb. 911 a 7 kódů VZP 13111–13114, 13117–13119); false u rutinních výkonů z roční top 20 nebo vždy ponechané čtveřice 81675, 81449, 09543, 01445",
      },
      {
        name: "suppression_flag",
        type: "string",
        descriptionCs:
          "Příznak ochrany malých buněk (<5 pacientů): none, nebo primary (skryty všechny počty řádku, protože množství, kontakty i body by počet pacientů prozradily)",
      },
      {
        name: "total_points",
        type: "integer",
        nullable: true,
        descriptionCs: "Celková suma vykázaných bodů (null u řádků pod 5 pacientů)",
      },
      {
        name: "total_czk",
        type: "integer",
        nullable: true,
        descriptionCs:
          "Celková přímá úhrada v Kč (prázdné/null u bodových výkonů, kde zdrojové pole KC není vyplněno)",
      },
      {
        name: "quantity",
        type: "integer",
        nullable: true,
        descriptionCs: "Celkové množství vykázaných výkonů (null u řádků pod 5 pacientů)",
      },
      {
        name: "unique_patients",
        type: "integer",
        nullable: true,
        descriptionCs:
          "Unikátní pacienti s daným výkonem v roce (nesčítat napříč výkony!; null, pokud jich bylo 1–4)",
      },
      {
        name: "contacts",
        type: "integer",
        nullable: true,
        descriptionCs: "Počet kontaktů pacienta se systémem (null u řádků pod 5 pacientů)",
      },
    ],
  },
  {
    name: "t1d-diabetes-types-overview",
    excelSheetName: "2.6 Typy diabetu E10-P70",
    titleCs:
      "ÚZIS NRHZS + NRHOSP: Srovnání všech typů diabetu v MKN-10 (E10–E14, O24, P70; 2021–2025)",
    titleEn:
      "UZIS NRHZS + NRHOSP: Cross-Register Comparison of All ICD-10 Diabetes Types (E10–E14, O24, P70; 2021–2025)",
    descriptionCs:
      "Roční přehled všech 7 diabetických kategorií MKN-10 (E10 T1D, E11 T2D, E12 spojený s podvýživou, E13 jiný určený včetně typu 3c/CFRD/PTDM/části MODY, E14 neurčený, O24 těhotenský a P70 novorozenecký) v ambulantních výkonech (NR-04-77) a hospitalizacích (NR-05-01).",
    descriptionEn:
      "Cross-register annual comparison of all 7 three-character ICD-10 diabetes categories (E10 type 1, E11 type 2, E12 malnutrition-related, E13 other specified including type 3c/CFRD/PTDM/part of MODY, E14 unspecified, O24 pregnancy, and P70 neonatal) combining UZIS CR outpatient procedures (NR-04-77) and inpatient hospitalizations (NR-05-01, 2021 to 2025) under < 5 SDC. Never sum outpatient procedure columns across codes.",
    methodologyNoteCs:
      "Ambulantní sloupce z NR-04-77 představují unikátní pacienty u jednoho konkrétního výkonu na přesnou 3znakovou hlavní diagnózu (nikdy nesčítejte sloupce mezi sebou) a stejně jako hospitalizace z NR-05-01 uplatňují < 5 SDC ochranu malých počtů (rok 2025 v NRHOSP zatím není uzavřen). LADA a MODY nemají vlastní 3znakový kód MKN-10.",
    sourceIds: ["uzis-nr-04-77", "uzis-nr-05-01"],
    primaryKey: ["year", "icd10_code"],
    fields: [
      { name: "year", type: "integer", descriptionCs: "Kalendářní rok (2021–2025)" },
      {
        name: "icd10_code",
        type: "string",
        descriptionCs: "3znakový kód MKN-10 (E10, E11, E12, E13, E14, O24, P70)",
      },
      {
        name: "type_label_cs",
        type: "string",
        descriptionCs: "Český klinický popis kategorie diabetu v MKN-10",
      },
      {
        name: "suppression_flag",
        type: "string",
        descriptionCs: "Stav SDC potlačení malých buněk (< 5): none, partial, primary",
      },
      {
        name: "outpatient_diab_patients_13022",
        type: "integer",
        nullable: true,
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Unikátní pacienti na cíleném diabetologickém vyšetření (výkon 13022, NR-04-77; null při < 5 SDC)",
      },
      {
        name: "outpatient_complex_patients_13021",
        type: "integer",
        nullable: true,
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Unikátní pacienti na komplexním diabetologickém vyšetření (výkon 13021, NR-04-77; null při < 5 SDC)",
      },
      {
        name: "pump_care_patients_13081",
        type: "integer",
        nullable: true,
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Unikátní pacienti s vykázanou optimalizací inzulinové pumpy (výkon 13081, NR-04-77; null při < 5 SDC)",
      },
      {
        name: "hba1c_lab_patients_81449",
        type: "integer",
        nullable: true,
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Unikátní pacienti s laboratorním HbA1c pod danou hlavní dg. (výkon 81449, NR-04-77; null při < 5 SDC)",
      },
      {
        name: "hospitalizations_total",
        type: "integer",
        nullable: true,
        missingSemantics: "sdc_under_5_or_not_yet_observable",
        descriptionCs:
          "Ukončené hospitalizační případy pro hlavní dg. (NR-05-01; null pro neuzavřený rok či < 5 SDC)",
      },
      {
        name: "hospitalizations_urgent",
        type: "integer",
        nullable: true,
        missingSemantics: "sdc_under_5_or_not_yet_observable",
        descriptionCs: "Neodkladná (akutní) hospitalizační přijetí (druh_prijeti = 1, < 5 SDC)",
      },
      {
        name: "hospitalizations_urgent_pct",
        type: "number",
        nullable: true,
        missingSemantics: "sdc_under_5_or_not_yet_observable",
        descriptionCs: "Podíl neodkladných přijetí mezi hospitalizacemi daného typu (%)",
      },
    ],
  },
];
