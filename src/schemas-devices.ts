// Dataset schemas: ÚZIS device prescriptions for E10 (totals, quarters, age, insurer, months).
// Part of DATASET_SCHEMAS in schemas.ts; file order there is the published table order.
import type { DatasetSpec } from "./schema-types.ts";

export const DEVICE_SCHEMAS: readonly DatasetSpec[] = [
  {
    name: "t1d-devices-e10",
    excelSheetName: "3.6 Pomůcky s dg. E10",
    titleCs: "ÚZIS NR-04-82: Zdravotnické prostředky s explicitní diagnózou E10 (2024–2026)",
    titleEn: "UZIS NR-04-82: Medical Devices with Explicit ICD-10 E10 Diagnosis (2024–2026)",
    descriptionCs:
      "Roční počty unikátních pojištěnců s explicitně vykázanou diagnózou E10 podle kódu VZP a druhu dokladu, s historickým překladem vyřazených kódů.",
    descriptionEn:
      "Annual counts of unique insured patients with explicit ICD-10 E10 diagnosis billed for medical devices in UZIS CR NR-04-82 by 7-digit VZP code and document type, with historical translations for retired codes. Never sum unique patients across codes or E10 subcodes; years with max_quarter < 4 are provisional partial years.",
    methodologyNoteCs:
      "METODIKA ÚZIS: Unikátní pacienty nikdy nesčítejte napříč kódy ani podkódy MKN-10 (E100–E109, E1074). Na poukazech sk. 05 (doklad 13) je diagnóza vyplněna v 99,999 % záznamů; roky s max_quarter < 4 jsou předběžné.",
    sourceIds: [
      "uzis-nr-04-82",
      "uzis-nr-04-82-2024",
      "vzp-pzt-poukaz",
      "vzp-pzt-2026",
      "vzp-pzt-2025",
      "vzp-pzt-2024",
    ],
    primaryKey: ["year", "vzp_code", "document_type", "icd10"],
    fields: [
      { name: "year", type: "integer", descriptionCs: "Kalendářní rok vykázání" },
      {
        name: "max_quarter",
        type: "integer",
        descriptionCs: "Nejvyšší uzavřené čtvrtletí v daném roce (1–4)",
      },
      {
        name: "provisional",
        type: "boolean",
        descriptionCs: "True, pokud rok nemá uzavřena všechna 4 čtvrtletí",
      },
      { name: "vzp_code", type: "string", descriptionCs: "Sedmimístný kód VZP" },
      { name: "category", type: "string", descriptionCs: "Kategorie pomůcky" },
      {
        name: "active_in_current_vzp",
        type: "boolean",
        descriptionCs: "Zda je kód aktivní v aktuálním číselníku VZP",
      },
      {
        name: "vzp_name",
        type: "string",
        descriptionCs: "Název prostředku (vč. historického překladu 2024–2025)",
      },
      {
        name: "manufacturer",
        type: "string",
        nullable: true,
        descriptionCs:
          "Čitelný název výrobce / značky (případně distributor OHL; odpovídá vzp-diabetes-devices.manufacturer_name, nikoliv 3znakovému kódu VYR; u 4 nemapovaných nesledovaných položek mimo skupinu 05 s kódy 980, A93, FOT, 984, příp. u nemapovaných položek other_diabetes bez distributora, zůstává surový 3znakový kód VZP VYR; prázdné, pokud kód chybí nebo je 999)",
      },
      {
        name: "document_type",
        type: "string",
        descriptionCs: "Typ dokladu (např. 13 = poukaz, 03 = ZUM/ZULP)",
      },
      {
        name: "icd10",
        type: "string",
        descriptionCs: "Diagnóza MKN-10 (E10, E100–E109, případně 5znakové E1074)",
      },
      {
        name: "unique_patients_year",
        type: "integer",
        descriptionCs: "Počet unikátních pacientů v roce (nesčítat napříč kódy!)",
      },
    ],
  },
  {
    name: "t1d-devices-quarterly",
    excelSheetName: "3.5 Pomůcky čtvrtletně",
    titleCs:
      "ÚZIS NR-04-82: Čtvrtletní vývoj CGM senzorů, pump a zásobníků podle věku (2024 Q1–2026 Q2)",
    titleEn:
      "UZIS NR-04-82: Quarterly CGM Sensors, Insulin Pumps, and Consumables by Age (2024 Q1–2026 Q2)",
    descriptionCs:
      "Čtvrtletní počty unikátních pojištěnců (rok_ctvrtleti_kod_vek) pro moderní diabetologické technologie (CGM/FGM senzory, vysílače, inzulinové pumpy a sety/zásobníky) po 10letých věkových skupinách pro čisté meziroční srovnání stejných čtvrtletí.",
    descriptionEn:
      "Quarterly counts of unique insured patients (rok_ctvrtleti_kod_vek) for modern diabetes technologies (CGM/FGM sensors, transmitters, insulin pumps, and infusion sets/reservoirs) by 10-year NZIS age group from UZIS CR NR-04-82 for clean year-over-year quarter comparisons. Never sum unique patients across quarters or VZP codes.",
    methodologyNoteCs:
      "METODIKA ÚZIS: Unikátní pacienty nikdy nesčítejte napříč čtvrtletími (čtvrtletní součet > roční unikátní pacienti v t1d-devices-by-age) ani napříč kódy VZP. Slouží k čistému srovnání srovnatelných 3měsíčních období (např. 2025 Q2 vs. 2026 Q2) bez zkreslení neúplným rokem.",
    sourceIds: [
      "uzis-nr-04-82",
      "uzis-nr-04-82-2024",
      "vzp-pzt-poukaz",
      "vzp-pzt-2026",
      "vzp-pzt-2025",
      "vzp-pzt-2024",
    ],
    primaryKey: ["year", "quarter", "vzp_code", "age_group_code"],
    fields: [
      { name: "year", type: "integer", descriptionCs: "Kalendářní rok vykázání" },
      { name: "quarter", type: "integer", descriptionCs: "Kalendářní čtvrtletí (1–4)" },
      { name: "period", type: "string", descriptionCs: "Období ve tvaru YYYY-Q# (např. 2026-Q2)" },
      { name: "vzp_code", type: "string", descriptionCs: "Sedmimístný kód VZP" },
      {
        name: "category",
        type: "string",
        descriptionCs:
          "Kategorie pomůcky (cgm_sensor, cgm_transmitter_receiver, insulin_pump, pump_consumables)",
      },
      {
        name: "active_in_current_vzp",
        type: "boolean",
        descriptionCs: "Zda je kód aktivní v aktuálním číselníku VZP",
      },
      { name: "vzp_name", type: "string", descriptionCs: "Název prostředku" },
      {
        name: "manufacturer",
        type: "string",
        nullable: true,
        descriptionCs:
          "Čitelný název výrobce / značky (případně distributor OHL; odpovídá vzp-diabetes-devices.manufacturer_name, nikoliv 3znakovému kódu VYR)",
      },
      { name: "age_group_code", type: "integer", descriptionCs: "Kód 10leté věkové skupiny NZIS" },
      { name: "age_group", type: "string", descriptionCs: "Věková skupina (např. 0-9, 10-19)" },
      {
        name: "unique_patients_quarter",
        type: "integer",
        descriptionCs:
          "Počet unikátních pacientů v daném čtvrtletí (nikdy nesčítat napříč čtvrtletími ani kódy!)",
      },
    ],
  },
  {
    name: "t1d-devices-by-age",
    excelSheetName: "3.4 Pomůcky podle věku",
    titleCs: "ÚZIS NR-04-82: Diabetologické prostředky podle věkových skupin (2024–2026)",
    titleEn: "UZIS NR-04-82: Diabetes Medical Devices by 10-Year Age Group (2024–2026)",
    descriptionCs:
      "Celostátní počty unikátních pojištěnců podle kódu VZP diabetologických položek skupiny 05 a 10leté věkové skupiny NZIS bez omezení na vyplnění diagnózy. Neobsahuje neinzulinové infuzní pumpy a jejich příslušenství (UHS 05.03.04.* a 05.03.05.08–12, tj. CADD/imunoglobuliny a PAH), které do skupiny 05 patří, ale s cukrovkou nesouvisejí.",
    descriptionEn:
      "Nationwide annual unique patient counts by 7-digit VZP Group 05 diabetes device code and 10-year NZIS age group from UZIS CR NR-04-82 regardless of diagnosis completion (excludes non-diabetes infusion pumps and accessories UHS 05.03.04.* and 05.03.05.08-12). Pediatric age groups (0-9, 10-19) are predominantly type 1 diabetes while adult groups also include type 2 diabetes; never sum unique patients across codes.",
    methodologyNoteCs:
      "METODIKA ÚZIS: Unikátní pacienty nikdy nesčítejte napříč kódy. V dětských skupinách (0–9, 10–19) dominuje T1D; u dospělých zahrnuje i T2D.",
    sourceIds: [
      "uzis-nr-04-82",
      "uzis-nr-04-82-2024",
      "vzp-pzt-poukaz",
      "vzp-pzt-2026",
      "vzp-pzt-2025",
      "vzp-pzt-2024",
    ],
    primaryKey: ["year", "vzp_code", "age_group_code"],
    fields: [
      { name: "year", type: "integer", descriptionCs: "Kalendářní rok vykázání" },
      { name: "max_quarter", type: "integer", descriptionCs: "Nejvyšší uzavřené čtvrtletí (1–4)" },
      { name: "provisional", type: "boolean", descriptionCs: "Předběžný neúplný rok" },
      { name: "vzp_code", type: "string", descriptionCs: "Sedmimístný kód VZP" },
      { name: "category", type: "string", descriptionCs: "Kategorie pomůcky" },
      {
        name: "active_in_current_vzp",
        type: "boolean",
        descriptionCs: "Zda je kód aktivní v aktuálním číselníku VZP",
      },
      { name: "vzp_name", type: "string", descriptionCs: "Název prostředku" },
      {
        name: "manufacturer",
        type: "string",
        nullable: true,
        descriptionCs:
          "Čitelný název výrobce / značky (případně distributor OHL; odpovídá vzp-diabetes-devices.manufacturer_name, nikoliv 3znakovému kódu VYR)",
      },
      {
        name: "age_group_code",
        type: "integer",
        descriptionCs: "8místný kód věkové skupiny NZIS (66000009 = 0–9 let)",
      },
      {
        name: "age_group",
        type: "string",
        descriptionCs: "Čitelný štítek věkové skupiny (0-9, 10-19, ...)",
      },
      {
        name: "unique_patients_year",
        type: "integer",
        descriptionCs: "Unikátní pacienti v roce pro daný kód a věk (nesčítat!)",
      },
    ],
  },
  {
    name: "t1d-devices-by-insurer",
    excelSheetName: "3.3 Úhrady pojišťoven",
    titleCs:
      "ÚZIS NR-04-30: Roční úhrady (Kč) a balení diabetologických pomůcek podle 7 zdravotních pojišťoven (2021–2025)",
    titleEn:
      "UZIS NR-04-30: Annual CZK Reimbursements & Packages of Diabetes Devices Across All 7 Czech Health Insurers (2021–2025)",
    descriptionCs:
      "Roční objem vykázaných balení a celková úhrada zdravotních pojišťoven v Kč (uhrada_ZP) pro zdravotnické prostředky skupiny 05 (CGM senzory, vysílače, inzulinové pumpy, sety/zásobníky, proužky, glukometry, jehly/pera) rozdělená podle všech 7 českých veřejných zdravotních pojišťoven (111 VZP ČR, 201 VoZP, 205 ČPZP, 207 OZP, 209 ZPŠ, 211 ZPMV ČR, 213 RBP) v letech 2021–2025.",
    descriptionEn:
      "Annual package volumes and total health insurer reimbursements in CZK incl. VAT of the year (uhrada_ZP) for Group 05 diabetes medical devices across all 7 Czech statutory health insurers (VZP CR, VoZP, CPZP, OZP, ZPS, ZPMV CR, RBP) from UZIS CR NR-04-30 (2021 to 2025). Covers all diagnoses including type 2 diabetes meters, test strips, and part of CGM; excludes non-diabetes infusion pumps and zero-CZK signal codes. Unlike unique patient counts, CZK totals and packages are additive.",
    methodologyNoteCs:
      "METODIKA ÚZIS (NR-04-30): Zahrnuje všechny výkazy PZT skupiny 05 (typ = 05) napříč diagnózami (včetně T2D u glukometrů, proužků a části senzorů; neinzulinové infuzní pumpy a signální kódy s nulovou úhradou jsou vyloučeny). Kódy jsou klasifikovány z historických číselníků VZP 2021–2026 (100,0 % úhrad v letech 2022–2025; 96,7 % v roce 2021, zbylých 3,3 % tvoří položky vyřazené před 12/2021 vedené jako other_diabetes). Finanční objemy (Kč) i balení LZE sčítat napříč kategoriemi i pojišťovnami.",
    sourceIds: [
      "uzis-nr-04-30",
      "vzp-pzt-poukaz",
      "vzp-pzt-2026",
      "vzp-pzt-2025",
      "vzp-pzt-2024",
      "vzp-pzt-2023",
      "vzp-pzt-2021",
    ],
    primaryKey: ["year", "insurer_code", "category"],
    fields: [
      { name: "year", type: "integer", descriptionCs: "Kalendářní rok vykázání" },
      {
        name: "max_month",
        type: "integer",
        descriptionCs: "Nejvyšší uzavřený měsíc v daném roce (1–12)",
        unit: "month (1-12)",
      },
      {
        name: "provisional",
        type: "boolean",
        descriptionCs: "True, pokud rok nemá uzavřeno všech 12 měsíců",
      },
      {
        name: "insurer_code",
        type: "string",
        descriptionCs:
          "Trojmístný kód české zdravotní pojišťovny (111, 201, 205, 207, 209, 211, 213)",
      },
      {
        name: "insurer_name",
        type: "string",
        descriptionCs:
          "Zkrácený název zdravotní pojišťovny (VZP ČR, VoZP, ČPZP, OZP, ZPŠ, ZPMV ČR, RBP)",
      },
      {
        name: "category",
        type: "string",
        descriptionCs: "Standardizovaná kategorie diabetologického prostředku VZP sk. 05",
      },
      {
        name: "category_label_cs",
        type: "string",
        descriptionCs: "Český název kategorie prostředku",
      },
      {
        name: "packages",
        type: "number",
        descriptionCs: "Celkový počet vykázaných balení za rok (lze sčítat)",
        unit: "packages",
      },
      {
        name: "reimbursement_czk",
        type: "number",
        descriptionCs:
          "Celková úhrada zdravotní pojišťovny v Kč za rok včetně DPH platné v daném roce (uhrada_ZP; lze sčítat)",
      },
      {
        name: "insurer_share_of_category_czk_pct",
        type: "number",
        descriptionCs:
          "Podíl dané pojišťovny na celostátní roční úhradě dané kategorie prostředků (%)",
        unit: "%",
      },
    ],
  },
  {
    name: "t1d-devices-monthly",
    excelSheetName: "3.7 Pomůcky měsíčně",
    titleCs:
      "ÚZIS NR-04-30 + NR-04-68: Měsíční dynamika objemu balení a úhrad diabetologických pomůcek (2021–2026)",
    titleEn:
      "UZIS NR-04-30 + NR-04-68: Monthly Diabetes Medical Device Packages & CZK Reimbursements (2021–2026)",
    descriptionCs:
      "Měsíční časová řada objemu vykázaných balení a úhrad zdravotních pojišťoven v Kč (uhrada_ZP) pro pomůcky sk. 05 zachycující sezónnost (od roku 2023 zejména lednový vrchol po obnovení ročních limitů ÚHS a propad v listopadu a prosinci po jejich vyčerpání) a legislativní zlomy (např. zákon č. 288/2025 Sb. od ledna 2026). Kombinuje celostátní řadu všech 7 pojišťoven napříč diagnózami (source_scope = all_diagnoses_nr0430, 2021–2025) a řadu s explicitní diagnózou E10 pro pumpy a CGM (source_scope = e10_nr0468, 2025–2026, včetně osoboměsíců s < 5 SDC).",
    descriptionEn:
      "Monthly time series of Group 05 diabetes device packages and CZK reimbursements capturing seasonal patterns (since 2023 January peaks after annual UHS cap resets and late-year declines) and legislative breaks (Act No. 288/2025 Sb.). Combines two separate series that must never be summed together: nationwide all-diagnosis claims across all 7 insurers from UZIS CR NR-04-30 (2021 to 2025) and explicit ICD-10 E10 pump and CGM claims from UZIS CR NR-04-68 (2025 to 2026) with < 5 patients / < 3 prescribing providers SDC.",
    methodologyNoteCs:
      "Dvě zřetelně oddělené řady (nikdy je nesčítejte dohromady): (1) source_scope = all_diagnoses_nr0430 pochází z ÚZIS NR-04-30 (2021–2025, všech 7 pojišťoven, všechny diagnózy sk. 05; roční součet měsíců přesně odpovídá t1d-devices-by-insurer; sloupec person_months je null); (2) source_scope = e10_nr0468 pochází z ÚZIS NR-04-68 (2025–2026, explicitní diagnóza E10 na dokladu či položce, 4 kategorie pump a CGM; person_months je součet pojištěnců v měsíci napříč kódy a pracovišti, nikoliv unikátní osoby za rok). OCHRANA SOUKROMÍ: u e10_nr0468 skrývá měsíce s < 5 pojištěnci u jednoho kódu nebo < 3 předepisujícími poskytovateli (IČO) i doplňkově v roční řadě proti dopočtu z t1d-device-prescribing-by-site-type.",
    sourceIds: [
      "uzis-nr-04-30",
      "uzis-nr-04-68",
      "vzp-pzt-poukaz",
      "vzp-pzt-2026",
      "vzp-pzt-2025",
      "vzp-pzt-2024",
      "vzp-pzt-2023",
      "vzp-pzt-2021",
    ],
    primaryKey: ["source_scope", "year", "month", "category"],
    fields: [
      {
        name: "source_scope",
        type: "string",
        descriptionCs:
          "Rozsah a zdroj řady: all_diagnoses_nr0430 (všechny diagnózy sk. 05 z NR-04-30, 2021–2025) nebo e10_nr0468 (explicitní E10 pumpy/CGM z NR-04-68, 2025–2026)",
      },
      {
        name: "year",
        type: "integer",
        unit: "calendar_year",
        descriptionCs: "Kalendářní rok vykázání",
      },
      {
        name: "month",
        type: "integer",
        unit: "month (1-12)",
        descriptionCs: "Kalendářní měsíc (1–12)",
      },
      { name: "year_month", type: "string", descriptionCs: "Měsíc ve formátu YYYY-MM" },
      {
        name: "category",
        type: "string",
        descriptionCs: "Standardizovaná kategorie diabetologického prostředku VZP sk. 05",
      },
      {
        name: "category_label_cs",
        type: "string",
        descriptionCs: "Český název kategorie prostředku",
      },
      {
        name: "suppression_flag",
        type: "string",
        descriptionCs:
          "Příznak ochrany soukromí (none = zveřejněno, primary = skryto pod < 5 / < 3 IČO SDC)",
      },
      {
        name: "packages",
        type: "number",
        nullable: true,
        unit: "packages",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Vykázané množství balení za měsíc (v NR-04-30 na 2 desetinná místa, v NR-04-68 zaokrouhleno na celá balení)",
      },
      {
        name: "reimbursement_czk",
        type: "number",
        nullable: true,
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Celková úhrada zdravotních pojišťoven za měsíc v Kč včetně DPH platné v daném roce (uhrada_ZP)",
      },
      {
        name: "person_months",
        type: "integer",
        nullable: true,
        unit: "person_months",
        missingSemantics: "sdc_under_5_or_not_applicable",
        descriptionCs:
          "Součet vykázaných osoboměsíců v daném měsíci pro e10_nr0468 (u all_diagnoses_nr0430 vždy null)",
      },
    ],
  },
];
