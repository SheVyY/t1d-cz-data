// Dataset schemas: Intensive care, length of stay, commuting and O24 pregnancy hospitalizations.
// Part of DATASET_SCHEMAS in schemas.ts; file order there is the published table order.
import type { DatasetSpec } from "./schema-types.ts";

export const HOSPITAL_CARE_SCHEMAS: readonly DatasetSpec[] = [
  {
    name: "t1d-hospitalizations-intensive-care",
    excelSheetName: "2.10 Hospitalizace JIP a ARO",
    titleCs: "ÚZIS NRIP NR-23-01: Hospitalizace E10 s intenzivní péčí na JIP a ARO (2010–2025)",
    titleEn:
      "UZIS NRIP NR-23-01: E10 Hospitalizations with Intensive Care in ICU and ARO Units (2010–2025)",
    descriptionCs:
      "Kolik hospitalizací s hlavní diagnózou E10 vyžadovalo pobyt na JIP nebo ARO, kolik dnů tam pacienti strávili (z toho JIP, ARO a dětská pracoviště) a průměrný počet dnů na hospitalizaci podle 4 věkových pásem.",
    descriptionEn:
      "Annual acute ICD-10 E10 hospitalization episodes requiring at least one day in an ICU or ARO resuscitation unit from the Czech National Register of Intensive Care (UZIS CR NRIP NR-23-01, 2010 to 2025), reporting ICU, ARO, and combined pediatric/neonatal intensive-care bed days and mean intensive-care stay across 4 age bands under < 5 SDC.",
    methodologyNoteCs:
      "Zdroj je Národní registr intenzivní péče (NRIP) ÚZIS, sestava NR-23-01, licence CC BY 4.0. Počítá jen hospitalizace s alespoň 1 dnem na JIP nebo ARO, ne všechny hospitalizace E10 (ty jsou v t1d-hospitalizations-length-of-stay). Jde o hospitalizační případy, ne unikátní osoby. Dny na JIP a ARO jsou zveřejněné jen za celou republiku; dětská pracoviště (dětská a novorozenecká JIP, dětské ARO) jsou jedno číslo. OCHRANA SOUKROMÍ (< 5 SDC): pravidlo < 5 platí pro případy i dny, protože součet dnů 1–4 prozradí malý počet případů. V roce 2010 je malý počet (< 5) případů s neznámým věkem, proto jsou toho roku skrytá všechna věková pásma.",
    sourceIds: ["uzis-nr-23-01"],
    primaryKey: ["year"],
    fields: [
      {
        name: "year",
        type: "integer",
        unit: "calendar_year",
        descriptionCs: "Rok propuštění z hospitalizace (2010–2025)",
      },
      {
        name: "suppression_flag",
        type: "string",
        descriptionCs: "Jednotný příznak ochrany malých buněk (< 5): none, partial, primary",
      },
      {
        name: "intensive_cases",
        type: "integer",
        nullable: true,
        unit: "hospitalization_cases",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Hospitalizace s hlavní diagnózou E10, při nichž pacient strávil alespoň 1 den na JIP nebo ARO",
      },
      {
        name: "intensive_days",
        type: "integer",
        nullable: true,
        unit: "bed_days",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Ošetřovací dny na JIP a ARO celkem (OD_ARO_JIP)",
      },
      {
        name: "icu_days",
        type: "integer",
        nullable: true,
        unit: "bed_days",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Z toho ošetřovací dny na JIP (jednotka intenzivní péče)",
      },
      {
        name: "resuscitation_days",
        type: "integer",
        nullable: true,
        unit: "bed_days",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Z toho ošetřovací dny na ARO (anesteziologicko-resuscitační oddělení)",
      },
      {
        name: "pediatric_unit_days",
        type: "integer",
        nullable: true,
        unit: "bed_days",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Z toho dny na dětských a novorozeneckých JIP a dětském ARO dohromady",
      },
      {
        name: "mean_intensive_days",
        type: "number",
        nullable: true,
        unit: "days_per_case",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Průměrný počet dnů intenzivní péče na 1 hospitalizaci",
      },
      {
        name: "youth_0_19_cases",
        type: "integer",
        nullable: true,
        unit: "hospitalization_cases",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Hospitalizace s intenzivní péčí ve věku 0–19 let",
      },
      {
        name: "youth_0_19_mean_intensive_days",
        type: "number",
        nullable: true,
        unit: "days_per_case",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Průměrný počet dnů na JIP a ARO na 1 hospitalizaci ve věku 0–19 let",
      },
      {
        name: "young_adult_20_39_cases",
        type: "integer",
        nullable: true,
        unit: "hospitalization_cases",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Hospitalizace s intenzivní péčí ve věku 20–39 let",
      },
      {
        name: "young_adult_20_39_mean_intensive_days",
        type: "number",
        nullable: true,
        unit: "days_per_case",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Průměrný počet dnů na JIP a ARO na 1 hospitalizaci ve věku 20–39 let",
      },
      {
        name: "adult_40_59_cases",
        type: "integer",
        nullable: true,
        unit: "hospitalization_cases",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Hospitalizace s intenzivní péčí ve věku 40–59 let",
      },
      {
        name: "adult_40_59_mean_intensive_days",
        type: "number",
        nullable: true,
        unit: "days_per_case",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Průměrný počet dnů na JIP a ARO na 1 hospitalizaci ve věku 40–59 let",
      },
      {
        name: "senior_60_plus_cases",
        type: "integer",
        nullable: true,
        unit: "hospitalization_cases",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Hospitalizace s intenzivní péčí ve věku 60 a více let",
      },
      {
        name: "senior_60_plus_mean_intensive_days",
        type: "number",
        nullable: true,
        unit: "days_per_case",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Průměrný počet dnů na JIP a ARO na 1 hospitalizaci ve věku 60 a více let",
      },
    ],
  },
  {
    name: "t1d-hospitalizations-length-of-stay",
    excelSheetName: "2.11 Délka hospitalizace",
    titleCs:
      "ÚZIS NRHZS NR-04-09: Akutní hospitalizace E10, ošetřovací dny a délka pobytu podle typu zařízení (2010–2025)",
    titleEn:
      "UZIS NRHZS NR-04-09: Acute E10 Hospitalizations, Bed Days and Length of Stay by Hospital Type (2010–2025)",
    descriptionCs:
      "Akutní hospitalizace s hlavní diagnózou E10, ošetřovací dny na standardním lůžku a na JIP a průměrná délka pobytu, pro všechna zařízení, fakultní nemocnice a ostatní nemocnice, podle 4 věkových pásem.",
    descriptionEn:
      "Annual acute ICD-10 E10 hospitalization episodes, standard-ward and ICU/ARO bed days, and mean hospital length of stay across all acute hospitals, university hospitals, and other inpatient facilities by 4 age bands from UZIS CR NRHZS (NR-04-09, 2010 to 2025) under < 5 SDC. Counts hospitalization episodes rather than unique patients; ICU days match NR-23-01.",
    methodologyNoteCs:
      "Zdroj je Národní registr hrazených zdravotních služeb (NRHZS) ÚZIS, sestava NR-04-09, licence CC BY 4.0. Typy zařízení 2 a 3 (nemocnice a ostatní) jsou sloučené do jednoho, aby žádná skupina nebyla malá. Jde o hospitalizační případy, ne unikátní osoby. Počty se liší od t1d-hospitalizations-e10 (NR-05-01), protože registry mají jiné pokrytí; dny na JIP se přesně shodují s NR-23-01. OCHRANA SOUKROMÍ (< 5 SDC): pravidlo < 5 platí pro případy i dny; když je skrytá jedna buňka z trojice všechna = fakultní + ostatní, je skrytá i druhá. V roce 2010 je malý počet (< 5) případů s neznámým věkem ve fakultní nemocnici, proto jsou toho roku skrytá věková pásma u všech a fakultních zařízení.",
    sourceIds: ["uzis-nr-04-09"],
    primaryKey: ["year", "hospital_type"],
    fields: [
      {
        name: "year",
        type: "integer",
        unit: "calendar_year",
        descriptionCs: "Rok propuštění z hospitalizace (2010–2025)",
      },
      {
        name: "hospital_type",
        type: "string",
        descriptionCs:
          "Typ zařízení (all = všechna, faculty = fakultní nemocnice, other = nemocnice a ostatní zařízení)",
      },
      {
        name: "hospital_type_label_cs",
        type: "string",
        descriptionCs: "Český název typu zařízení",
      },
      {
        name: "suppression_flag",
        type: "string",
        descriptionCs: "Jednotný příznak ochrany malých buněk (< 5): none, partial, primary",
      },
      {
        name: "acute_cases",
        type: "integer",
        nullable: true,
        unit: "hospitalization_cases",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Akutní hospitalizace s hlavní diagnózou E10",
      },
      {
        name: "standard_days",
        type: "integer",
        nullable: true,
        unit: "bed_days",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Ošetřovací dny na standardním lůžku",
      },
      {
        name: "icu_days",
        type: "integer",
        nullable: true,
        unit: "bed_days",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Ošetřovací dny na JIP a ARO (shodné s NR-23-01)",
      },
      {
        name: "total_bed_days",
        type: "integer",
        nullable: true,
        unit: "bed_days",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Ošetřovací dny celkem (standardní lůžko + JIP a ARO)",
      },
      {
        name: "mean_length_of_stay_days",
        type: "number",
        nullable: true,
        unit: "days_per_case",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Průměrná délka pobytu ve dnech (ošetřovací dny celkem / hospitalizace)",
      },
      {
        name: "youth_0_19_cases",
        type: "integer",
        nullable: true,
        unit: "hospitalization_cases",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Akutní hospitalizace ve věku 0–19 let",
      },
      {
        name: "youth_0_19_mean_stay_days",
        type: "number",
        nullable: true,
        unit: "days_per_case",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Průměrná délka pobytu ve dnech ve věku 0–19 let",
      },
      {
        name: "young_adult_20_39_cases",
        type: "integer",
        nullable: true,
        unit: "hospitalization_cases",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Akutní hospitalizace ve věku 20–39 let",
      },
      {
        name: "young_adult_20_39_mean_stay_days",
        type: "number",
        nullable: true,
        unit: "days_per_case",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Průměrná délka pobytu ve dnech ve věku 20–39 let",
      },
      {
        name: "adult_40_59_cases",
        type: "integer",
        nullable: true,
        unit: "hospitalization_cases",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Akutní hospitalizace ve věku 40–59 let",
      },
      {
        name: "adult_40_59_mean_stay_days",
        type: "number",
        nullable: true,
        unit: "days_per_case",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Průměrná délka pobytu ve dnech ve věku 40–59 let",
      },
      {
        name: "senior_60_plus_cases",
        type: "integer",
        nullable: true,
        unit: "hospitalization_cases",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Akutní hospitalizace ve věku 60 a více let",
      },
      {
        name: "senior_60_plus_mean_stay_days",
        type: "number",
        nullable: true,
        unit: "days_per_case",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Průměrná délka pobytu ve dnech ve věku 60 a více let",
      },
    ],
  },
  {
    name: "t1d-hospitalizations-commuting-by-region",
    excelSheetName: "2.12 Dojíždění do nemocnice",
    titleCs:
      "ÚZIS NRHZS NR-04-38: Akutní hospitalizace E10 mimo kraj bydliště podle věku (2011–2025)",
    titleEn:
      "UZIS NRHZS NR-04-38: Acute E10 Hospitalizations Outside the Region of Residence by Age (2011–2025)",
    descriptionCs:
      "Kolik akutních hospitalizací s hlavní diagnózou E10 proběhlo v kraji bydliště a kolik v jiném kraji, s nejčastějším jiným krajem, za 14 krajů a celé Česko, ve třech pětiletých obdobích a pro děti (0–19 let) a dospělé (20 a více let).",
    descriptionEn:
      "Acute ICD-10 E10 hospitalization episodes treated inside and outside the patient's region of residence, with the most common other region, for the 14 Czech NUTS-3 regions and the whole country, in three 5-year periods and for ages 0 to 19 and 20 and older, from UZIS CR NRHZS (NR-04-38, 2011 to 2025). Counts hospitalization episodes rather than unique patients. A hospital in another region may be the nearest one and says nothing about quality of care.",
    methodologyNoteCs:
      "Zdroj je Národní registr hrazených zdravotních služeb (NRHZS) ÚZIS, sestava NR-04-38, volný přístup. Jde o hospitalizační případy, ne unikátní osoby: jeden člověk může mít v období více případů. Rok je rok propuštění, kraj bydliště platí v době péče a kraj nemocnice je kraj poskytovatele. Období má pět let, protože počty jednoho kraje za jeden rok jsou příliš malé na srovnání. Případy bez uvedeného bydliště (CZ099) v tabulce nejsou. Roční součty zdroje se shodují s NR-04-09, sestavení dat to kontroluje. Podíl u dospělých ovlivňuje změna kódování: případů E10 u lidí nad 60 let ubylo, a tím se změnilo složení skupiny. Nemocnice v jiném kraji může být nejbližší (hlavně ve Středočeském kraji) a podíl nic neříká o kvalitě péče. OCHRANA SOUKROMÍ (< 5 SDC): žádný zveřejněný počet ani rozdíl dvou počtů není 1 až 4, proto není nic skryté; kdyby takový vznikl, sestavení dat se zastaví.",
    sourceIds: ["uzis-nr-04-38"],
    primaryKey: ["discharge_years", "region_code", "age_band"],
    fields: [
      {
        name: "discharge_years",
        type: "string",
        descriptionCs: "Pětileté období podle roku propuštění (např. 2021-2025)",
      },
      {
        name: "region_code",
        type: "string",
        descriptionCs: "Kód kraje bydliště pacienta (NUTS-3; CZ = celé Česko)",
      },
      {
        name: "region_name",
        type: "string",
        descriptionCs: "Kraj bydliště pacienta",
      },
      {
        name: "age_band",
        type: "string",
        descriptionCs: "Věkové pásmo: all (všechny věky), 0-19 nebo 20+",
      },
      {
        name: "total_cases",
        type: "integer",
        unit: "hospitalization_cases",
        descriptionCs: "Akutní hospitalizace E10 lidí s bydlištěm v kraji",
      },
      {
        name: "own_region_cases",
        type: "integer",
        unit: "hospitalization_cases",
        descriptionCs: "Z toho v nemocnici v kraji bydliště",
      },
      {
        name: "other_region_cases",
        type: "integer",
        unit: "hospitalization_cases",
        descriptionCs: "Z toho v nemocnici v jiném kraji",
      },
      {
        name: "pct_other_region",
        type: "number",
        unit: "%",
        descriptionCs: "Podíl hospitalizací v jiném kraji (%)",
      },
      {
        name: "top_other_region_code",
        type: "string",
        nullable: true,
        missingSemantics: "not_applicable",
        descriptionCs:
          "Kód jiného kraje, kde bylo hospitalizací nejvíc (prázdné v řádku za celé Česko)",
      },
      {
        name: "top_other_region_name",
        type: "string",
        nullable: true,
        missingSemantics: "not_applicable",
        descriptionCs: "Jiný kraj, kde bylo hospitalizací nejvíc (prázdné v řádku za celé Česko)",
      },
      {
        name: "top_other_region_cases",
        type: "integer",
        nullable: true,
        unit: "hospitalization_cases",
        missingSemantics: "not_applicable",
        descriptionCs:
          "Hospitalizace v tomto nejčastějším jiném kraji (prázdné v řádku za celé Česko)",
      },
      {
        name: "pct_top_other_region",
        type: "number",
        nullable: true,
        unit: "%",
        missingSemantics: "not_applicable",
        descriptionCs:
          "Podíl nejčastějšího jiného kraje na všech hospitalizacích lidí s bydlištěm v kraji (%)",
      },
    ],
  },
  {
    name: "t1d-pregnancy-hospitalizations-o24",
    excelSheetName: "2.8 Hospitalizace v těhotenství",
    titleCs:
      "ÚZIS NRHZS NR-04-40: Akutní hospitalizace v těhotenství podle 4znakové diagnózy O24.0–O24.9 (2010–2025)",
    titleEn:
      "UZIS NRHZS NR-04-40: Acute Pregnancy Diabetes Hospitalizations by 4-Character Subcode O24.0–O24.9 (2010–2025)",
    descriptionCs:
      "16letý vývoj akutních hospitalizačních případů v těhotenství, za porodu a v šestinedělí s hlavní 4znakovou diagnózou O24.0–O24.9 z NRHZS: pregestační diabetes 1. typu (O24.0), pregestační diabetes 2. typu (O24.1), gestační diabetes vzniklý v těhotenství (O24.4) a ostatní podkódy, rozdělené podle věku matky (do 29 let vs. 30+ let) a operačních výkonů.",
    descriptionEn:
      "16-year series of acute inpatient hospitalization episodes in pregnancy, delivery, and puerperium by 4-character primary ICD-10 subcode O24.0 to O24.9 from UZIS CR NRHZS (NR-04-40, 2010 to 2025), separating pre-existing type 1 diabetes (O24.0), pre-existing type 2 diabetes (O24.1), and gestational diabetes (O24.4) by maternal age (< 30 vs. 30+) and surgical procedures under < 5 SDC.",
    methodologyNoteCs:
      "Otevřený registr rodiček NR-12-16 uvádí pouze binární příznak diabetu bez rozlišení typu; 4znaková sada NR-04-40 odděluje O24.0 od O24.4 na úrovni hospitalizačních případů s hlavní diagnózou O24 (při samotném porodu bývá jako hlavní diagnóza často vykázána porodnická diagnóza O80–O84). Všechny malé buňky (1–4), doplňky, sekundární potlačení i ochrana proti dopočtu ze součtu skrytých podkódů a roční podíly v letech se skrytým podkódem jsou chráněny pod < 5 SDC.",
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
        descriptionCs: "4znakový kód hlavní diagnózy MKN-10 (O24.0–O24.4, O24.9)",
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
          "Celkem akutních hospitalizačních případů pro daný 4znakový kód O24 (prázdné při < 5 SDC)",
      },
      {
        name: "share_of_year_pct",
        type: "number",
        nullable: true,
        unit: "%",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Podíl podkódu ze všech akutních hospitalizací O24 v daném roce (%); sloupec je zachován pro stabilitu schématu v1.x a je vyplněn pouze v letech, kdy žádný podkód O24 není potlačen pod < 5 SDC (ve všech řádcích 2010–2025 je aktuálně null, protože v každém roce jsou vzácné podkódy O24 skryty)",
      },
      {
        name: "under_30_cases",
        type: "integer",
        nullable: true,
        unit: "hospitalization_cases",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Akutní hospitalizace u žen do 29 let včetně (prázdné při < 5 SDC)",
      },
      {
        name: "age_30_plus_cases",
        type: "integer",
        nullable: true,
        unit: "hospitalization_cases",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Akutní hospitalizace u žen ve věku 30 a více let (prázdné při < 5 SDC)",
      },
      {
        name: "with_surgery_cases",
        type: "integer",
        nullable: true,
        unit: "hospitalization_cases",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Akutní hospitalizace s operačním výkonem (operace > 0, např. císařský řez; prázdné při < 5 SDC)",
      },
      {
        name: "pct_surgery",
        type: "number",
        nullable: true,
        unit: "%",
        missingSemantics: "sdc_under_5_or_not_applicable",
        descriptionCs:
          "Podíl případů s operačním výkonem (%; null při potlačení nebo nulovém počtu případů)",
      },
    ],
  },
];
