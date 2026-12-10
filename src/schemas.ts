// Canonical open-data schema registry & metadata builders for:
// - Frictionless Data Package (`data/datapackage.json`)
// - W3C CSV on the Web (`data/processed/*.csv-metadata.json`)
// - Czech NKOD / DIA DCAT-AP-CZ JSON-LD (`data/catalog.dcat.jsonld`)
// - Apache Parquet column specs + Excel workbook sheet specs

export type FieldType = "string" | "integer" | "number" | "boolean" | "date";

export type MissingValueSemantics =
  | "none"
  | "sdc_under_5"
  | "not_applicable"
  | "upstream_missing"
  | "not_yet_observable"
  | "sdc_under_5_or_not_yet_observable"
  | "sdc_under_5_or_not_applicable";

export type FieldSpec = {
  name: string;
  type: FieldType;
  descriptionCs: string;
  nullable?: boolean;
  unit?: string;
  missingSemantics?: MissingValueSemantics;
};

export type ForeignKeySpec = {
  fields: string[];
  reference: {
    resource: string;
    fields: string[];
  };
};

export type DatasetSpec = {
  name: string;
  excelSheetName: string; // max 31 chars for Excel compatibility
  titleCs: string;
  titleEn: string;
  descriptionCs: string;
  methodologyNoteCs: string;
  sourceIds: string[];
  primaryKey: string[];
  foreignKeys?: ForeignKeySpec[];
  fields: FieldSpec[];
};

export const REPO_URL = "https://github.com/SheVyY/t1d-cz-data";
export const LICENSE_CC_BY_4 = "https://creativecommons.org/licenses/by/4.0/";

export const DATASET_SCHEMAS: readonly DatasetSpec[] = [
  {
    name: "vzp-diabetes-devices",
    excelSheetName: "3.1 VZP katalog 05",
    titleCs: "VZP ČR: Hrazené diabetologické pomůcky (skupina 05)",
    titleEn: "VZP CR: Reimbursed Diabetes Medical Devices (Group 05)",
    descriptionCs:
      "Aktuální Úhradový katalog VZP ČR (PZT na poukaz, skupina 05) s deterministickou klasifikací dle 4úrovňových úhradových skupin UHS.",
    methodologyNoteCs:
      "Položky UHS 05.03.04.* a 05.03.05.08–12 jsou označeny jako non_diabetes_infusion (CADD/imunoglobuliny a jehly/stříkačky pro PAH dle zákona č. 288/2025 Sb.) a nepatří do diabetologických souhrnů.",
    sourceIds: ["vzp-pzt-poukaz"],
    primaryKey: ["vzp_code"],
    fields: [
      {
        name: "vzp_code",
        type: "string",
        descriptionCs: "Sedmimístný kód zdravotnického prostředku VZP",
      },
      { name: "group_code", type: "string", descriptionCs: "Hlavní skupina ZP (05)" },
      {
        name: "reimbursement_group",
        type: "string",
        nullable: true,
        descriptionCs: "4úrovňový kód úhradové skupiny VZP (UHS)",
      },
      {
        name: "category",
        type: "string",
        descriptionCs: "Standardizovaná kategorie (cgm_sensor, insulin_pump, ...)",
      },
      { name: "name", type: "string", descriptionCs: "Obchodní název prostředku dle VZP" },
      {
        name: "supplement",
        type: "string",
        nullable: true,
        descriptionCs: "Doplněk názvu / specifikace dle VZP",
      },
      {
        name: "manufacturer",
        type: "string",
        nullable: true,
        descriptionCs: "Kód výrobce (VYR) dle VZP",
      },
      {
        name: "manufacturer_name",
        type: "string",
        nullable: true,
        descriptionCs:
          "Čitelný název výrobce / značky (převod kódu VYR, případně distributor OHL; u fyzických osob nahrazeno kódem VYR)",
      },
      {
        name: "distributor",
        type: "string",
        nullable: true,
        descriptionCs: "Ohlašovatel / distributor v ČR (OHL) dle VZP",
      },
      {
        name: "prescription_limit",
        type: "string",
        nullable: true,
        descriptionCs:
          "Omezení preskripce 1. pásma (OME1): jednotlivý kód nebo čárkou oddělená seřazená kombinace kódů odborností z codelists.csv (např. DIA, INT, PRL)",
      },
      {
        name: "prescription_limit_tier2",
        type: "string",
        nullable: true,
        descriptionCs:
          "Omezení preskripce 2. pásma (OME2): jednotlivý kód nebo čárkou oddělená seřazená kombinace kódů odborností z codelists.csv",
      },
      {
        name: "approval_flag",
        type: "string",
        nullable: true,
        descriptionCs: "Příznak schválení revizním lékařem pojišťovny (LIM1 = Z)",
      },
      {
        name: "unit",
        type: "string",
        nullable: true,
        descriptionCs: "Měrná jednotka uvnitř balení (ks, set, bal)",
      },
      {
        name: "pack_size",
        type: "integer",
        nullable: true,
        descriptionCs:
          "Počet měrných jednotek v jednom balení (MJD, např. 5 senzorů, 10 setů, 50 proužků)",
      },
      {
        name: "pack_type",
        type: "string",
        nullable: true,
        descriptionCs: "Typ balení dle VZP (TBAL: bal, ks, set, sys)",
      },
      {
        name: "max_price_czk",
        type: "number",
        nullable: true,
        descriptionCs: "Maximální cena za balení v Kč (MFC, vč. 12 % DPH)",
      },
      {
        name: "reimbursement_czk",
        type: "number",
        nullable: true,
        descriptionCs: "Úhrada zdravotní pojišťovny za balení v 1. pásmu v Kč (UHR1, vč. 12 % DPH)",
      },
      {
        name: "reimbursement_tier2_czk",
        type: "number",
        nullable: true,
        descriptionCs:
          "Úhrada za balení ve 2. pásmu v Kč (UHR2: 2.–4. rok náplasťových pump nebo vyšší pásmo proužků)",
      },
      {
        name: "max_copay_czk",
        type: "number",
        nullable: true,
        descriptionCs:
          "Maximální zákonný doplatek za balení v Kč u hrazených položek (reimbursement_czk > 0; horní mez MFC - UHR1)",
      },
      {
        name: "unit_reimbursement_czk",
        type: "number",
        nullable: true,
        descriptionCs: "Přepočtená úhrada VZP na 1 měrnou jednotku (UHR1 / MJD) v Kč vč. 12 % DPH",
      },
      {
        name: "unit_max_copay_czk",
        type: "number",
        nullable: true,
        descriptionCs:
          "Přepočtený maximální zákonný doplatek na 1 měrnou jednotku (max_copay_czk / MJD) v Kč",
      },
      {
        name: "quantity_limit",
        type: "integer",
        nullable: true,
        descriptionCs:
          "Množstevní limit za užitnou dobu dle VZP (UDOKS, např. 1 pumpa, 500 jehel, 2 500 proužků)",
      },
      {
        name: "period_months",
        type: "integer",
        nullable: true,
        descriptionCs:
          "Užitná doba / opakovací cyklus v měsících (UDO, např. 48 měs. u pump, 12 měs. u proužků/jehel)",
      },
      {
        name: "effective_date",
        type: "date",
        nullable: true,
        descriptionCs:
          "Datum účinnosti aktuálního zařazení nebo úpravy ceny v číselníku VZP (DAT, ISO-8601 YYYY-MM-DD; v Parquet uloženo jako ISO STRING)",
      },
      {
        name: "previous_code",
        type: "string",
        nullable: true,
        descriptionCs: "Předchozí sedmimístný kód VZP při přečíslování položky (PKOD)",
      },
      {
        name: "annual_uhs_limit_czk",
        type: "number",
        nullable: true,
        descriptionCs:
          "Sdružený kalendářní roční limit UHS skupiny v Kč vč. 12 % DPH (zákon č. 288/2025 Sb.: 05.02.04.02 = 36 433,84 Kč; 05.02.05.01 = 53 144 Kč pro standardní indikace DM1/děti/těhotné ř. 7–10, pro ř. 11–14 platí 38 959,84 Kč; null u signálních kódů)",
      },
    ],
  },
  {
    name: "vzp-reimbursement-changelog",
    excelSheetName: "3.2 VZP historie zmen",
    titleCs: "VZP ČR: Kumulativní historie měsíčních změn úhrad (skupina 05)",
    titleEn: "VZP CR: Cumulative Monthly Reimbursement Changelog (Group 05)",
    descriptionCs:
      "Idempotentní append-only historie nově zařazených, vyřazených a upravených diabetologických pomůcek skupiny 05 (CGM senzory, vysílače, inzulinové pumpy, sety, proužky, pera, jehly, lancety i glukometry) v Úhradovém katalogu VZP ČR, včetně preskripčního omezení, souhlasu revizního lékaře a velikosti balení.",
    methodologyNoteCs:
      "Každý řádek zachycuje jednu změnu mezi dvěma po sobě jdoucími verzemi číselníku VZP PZT (např. v1150 -> v1151). U typů added a removed má sloupec changed_field hodnotu 'record'; u typu changed obsahuje název konkrétního sledovaného pole a hodnoty před/po změně.",
    sourceIds: ["vzp-pzt-prev", "vzp-pzt-poukaz"],
    primaryKey: ["previous_version", "current_version", "change_type", "vzp_code", "changed_field"],
    fields: [
      {
        name: "previous_version",
        type: "integer",
        unit: "vzp_catalogue_version",
        descriptionCs: "Předchozí číslo verze číselníku VZP PZT (např. 1150)",
      },
      {
        name: "current_version",
        type: "integer",
        unit: "vzp_catalogue_version",
        descriptionCs: "Nové číslo verze číselníku VZP PZT (např. 1151)",
      },
      {
        name: "effective_date",
        type: "date",
        nullable: true,
        missingSemantics: "upstream_missing",
        descriptionCs:
          "Datum platnosti položky ze sloupce DAT číselníku VZP (ISO YYYY-MM-DD; u vyřazených položek removed jde o původní datum nabytí platnosti položky, nikoli datum vyřazení); datum účinnosti každého vydání číselníku je v JSON metadatech v poli editions[].effective_date",
      },
      {
        name: "change_type",
        type: "string",
        descriptionCs: "Typ změny z číselníku vzp_change_type: added, removed nebo changed",
      },
      {
        name: "vzp_code",
        type: "string",
        descriptionCs: "Sedmimístný kód zdravotnického prostředku VZP",
      },
      {
        name: "category",
        type: "string",
        descriptionCs: "Standardizovaná kategorie sledované T1D pomůcky (device_category)",
      },
      {
        name: "reimbursement_group",
        type: "string",
        nullable: true,
        missingSemantics: "not_applicable",
        descriptionCs: "4úrovňový kód úhradové skupiny VZP (UHS)",
      },
      {
        name: "name",
        type: "string",
        descriptionCs: "Obchodní název zdravotnického prostředku dle VZP",
      },
      {
        name: "manufacturer_name",
        type: "string",
        nullable: true,
        missingSemantics: "upstream_missing",
        descriptionCs: "Čitelný název výrobce / značky (převod kódu VYR, případně distributor)",
      },
      {
        name: "changed_field",
        type: "string",
        descriptionCs:
          "Změněné pole (u added/removed hodnota 'record', u changed název změněného pole)",
      },
      {
        name: "before_value",
        type: "string",
        nullable: true,
        missingSemantics: "not_applicable",
        descriptionCs: "Původní hodnota před změnou (vyplněno u typu changed)",
      },
      {
        name: "after_value",
        type: "string",
        nullable: true,
        missingSemantics: "not_applicable",
        descriptionCs: "Nová hodnota po změně (vyplněno u typu changed)",
      },
      {
        name: "reimbursement_czk",
        type: "number",
        nullable: true,
        missingSemantics: "not_applicable",
        descriptionCs:
          "Úhrada VZP za balení v Kč vč. 12 % DPH (u added/changed nová, u removed původní)",
      },
      {
        name: "max_copay_czk",
        type: "number",
        nullable: true,
        missingSemantics: "not_applicable",
        descriptionCs:
          "Maximální zákonný doplatek za balení v Kč vč. 12 % DPH (u added/changed nový, u removed původní)",
      },
      {
        name: "supplement",
        type: "string",
        nullable: true,
        missingSemantics: "upstream_missing",
        descriptionCs: "Doplněk názvu z číselníku VZP (např. délka nošení, rozměry, ks v balení)",
      },
      {
        name: "prescription_limit",
        type: "string",
        nullable: true,
        missingSemantics: "not_applicable",
        descriptionCs: "Odbornost oprávněná k preskripci (např. DIA, INT, PRL, J4)",
      },
      {
        name: "approval_flag",
        type: "string",
        nullable: true,
        missingSemantics: "not_applicable",
        descriptionCs: "Příznak povinného schválení revizním lékařem pojišťovny (LIM1 = Z)",
      },
      {
        name: "pack_size",
        type: "number",
        nullable: true,
        missingSemantics: "upstream_missing",
        descriptionCs: "Počet měrných jednotek v jednom balení (MJD)",
      },
      {
        name: "unit",
        type: "string",
        nullable: true,
        missingSemantics: "upstream_missing",
        descriptionCs: "Měrná jednotka balení dle číselníku VZP (např. ks, set, bal)",
      },
      {
        name: "quantity_limit",
        type: "integer",
        nullable: true,
        missingSemantics: "not_applicable",
        descriptionCs: "Množstevní limit úhrady za užitnou dobu (UDOKS)",
      },
      {
        name: "period_months",
        type: "integer",
        nullable: true,
        missingSemantics: "not_applicable",
        descriptionCs: "Užitná doba v měsících pro obnovu nebo množstevní limit (UDO)",
      },
      {
        name: "annual_uhs_limit_czk",
        type: "number",
        nullable: true,
        missingSemantics: "not_applicable",
        descriptionCs: "Zákonný roční finanční limit úhradové skupiny ÚHS v Kč vč. 12 % DPH",
      },
    ],
  },
  {
    name: "t1d-devices-e10",
    excelSheetName: "3.6 ZP explicitni E10",
    titleCs: "ÚZIS NR-04-82: Zdravotnické prostředky s explicitní diagnózou E10 (2024–2026)",
    titleEn: "UZIS NR-04-82: Medical Devices with Explicit ICD-10 E10 Diagnosis (2024–2026)",
    descriptionCs:
      "Roční počty unikátních pojištěnců s explicitně vykázanou diagnózou E10 podle kódu VZP a druhu dokladu, s historickým překladem vyřazených kódů.",
    methodologyNoteCs:
      "METODIKA ÚZIS: Unikátní pacienty nikdy nesčítejte napříč kódy ani podkódy MKN-10 (E100–E109, E1074). Na poukazech sk. 05 (doklad 13) je diagnóza vyplněna v 99,999 % záznamů; roky s max_quarter < 4 jsou předběžné.",
    sourceIds: [
      "uzis-nr-04-82",
      "uzis-nr-04-82-2024",
      "vzp-pzt-poukaz",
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
    excelSheetName: "3.5 ZP ctvrtletne",
    titleCs:
      "ÚZIS NR-04-82: Čtvrtletní vývoj CGM senzorů, pump a zásobníků podle věku (2024 Q1–2026 Q2)",
    titleEn:
      "UZIS NR-04-82: Quarterly CGM Sensors, Insulin Pumps, and Consumables by Age (2024 Q1–2026 Q2)",
    descriptionCs:
      "Čtvrtletní počty unikátních pojištěnců (rok_ctvrtleti_kod_vek) pro moderní diabetologické technologie (CGM/FGM senzory, vysílače, inzulinové pumpy a sety/zásobníky) po 10letých věkových skupinách pro čisté meziroční srovnání stejných čtvrtletí.",
    methodologyNoteCs:
      "METODIKA ÚZIS: Unikátní pacienty nikdy nesčítejte napříč čtvrtletími (čtvrtletní součet > roční unikátní pacienti v t1d-devices-by-age) ani napříč kódy VZP. Slouží k čistému srovnání srovnatelných 3měsíčních období (např. 2025 Q2 vs. 2026 Q2) bez zkreslení neúplným rokem.",
    sourceIds: [
      "uzis-nr-04-82",
      "uzis-nr-04-82-2024",
      "vzp-pzt-poukaz",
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
    excelSheetName: "3.4 ZP dle veku",
    titleCs: "ÚZIS NR-04-82: Diabetologické prostředky podle věkových skupin (2024–2026)",
    titleEn: "UZIS NR-04-82: Diabetes Medical Devices by 10-Year Age Group (2024–2026)",
    descriptionCs:
      "Celostátní počty unikátních pojištěnců podle kódu VZP diabetologických položek skupiny 05 a 10leté věkové skupiny NZIS bez omezení na vyplnění diagnózy. Neobsahuje neinzulinové infuzní pumpy a jejich příslušenství (UHS 05.03.04.* a 05.03.05.08–12, tj. CADD/imunoglobuliny a PAH), které do skupiny 05 patří, ale s cukrovkou nesouvisejí.",
    methodologyNoteCs:
      "METODIKA ÚZIS: Unikátní pacienty nikdy nesčítejte napříč kódy. V dětských skupinách (0–9, 10–19) dominuje T1D; u dospělých zahrnuje i T2D.",
    sourceIds: [
      "uzis-nr-04-82",
      "uzis-nr-04-82-2024",
      "vzp-pzt-poukaz",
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
    excelSheetName: "3.3 Uhrady pojistoven",
    titleCs:
      "ÚZIS NR-04-30: Roční úhrady (Kč) a balení diabetologických pomůcek podle 7 zdravotních pojišťoven (2021–2025)",
    titleEn:
      "UZIS NR-04-30: Annual CZK Reimbursements & Packages of Diabetes Devices Across All 7 Czech Health Insurers (2021–2025)",
    descriptionCs:
      "Roční objem vykázaných balení a celková úhrada zdravotních pojišťoven v Kč (uhrada_ZP) pro zdravotnické prostředky skupiny 05 (CGM senzory, vysílače, inzulinové pumpy, sety/zásobníky, proužky, glukometry, jehly/pera) rozdělená podle všech 7 českých veřejných zdravotních pojišťoven (111 VZP ČR, 201 VoZP, 205 ČPZP, 207 OZP, 209 ZPŠ, 211 ZPMV ČR, 213 RBP) v letech 2021–2025.",
    methodologyNoteCs:
      "METODIKA ÚZIS (NR-04-30): Zahrnuje všechny výkazy PZT skupiny 05 (typ = 05) napříč diagnózami (včetně T2D u glukometrů, proužků a části senzorů; neinzulinové infuzní pumpy a 0-Kč signální kódy jsou vyloučeny). Kódy jsou klasifikovány z historických číselníků VZP 2021–2026 (100,0 % úhrad v letech 2022–2025; 96,7 % v roce 2021, zbylých 3,3 % tvoří položky vyřazené před 12/2021 vedené jako other_diabetes). Finanční objemy (Kč) i balení LZE sčítat napříč kategoriemi i pojišťovnami.",
    sourceIds: [
      "uzis-nr-04-30",
      "vzp-pzt-poukaz",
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
    excelSheetName: "3.7 ZP mesicne",
    titleCs:
      "ÚZIS NR-04-30 + NR-04-68: Měsíční dynamika objemu balení a úhrad diabetologických pomůcek (2021–2026)",
    titleEn:
      "UZIS NR-04-30 + NR-04-68: Monthly Diabetes Medical Device Packages & CZK Reimbursements (2021–2026)",
    descriptionCs:
      "Měsíční časová řada objemu vykázaných balení a úhrad zdravotních pojišťoven v Kč (uhrada_ZP) pro pomůcky sk. 05 zachycující sezónnost (zejména lednový vrchol po resetu ročních limitů ÚHS a propad v listopadu a prosinci po jejich vyčerpání) a legislativní zlomy (např. zákon č. 288/2025 Sb. od ledna 2026). Kombinuje celostátní řadu všech 7 pojišťoven napříč diagnózami (source_scope = all_diagnoses_nr0430, 2021–2025) a řadu s explicitní diagnózou E10 pro pumpy a CGM (source_scope = e10_nr0468, 2025–2026, včetně pojištěnec-měsíců s < 5 SDC).",
    methodologyNoteCs:
      "Dvě zřetelně oddělené řady (nikdy je nesčítejte dohromady): (1) source_scope = all_diagnoses_nr0430 pochází z ÚZIS NR-04-30 (2021–2025, všech 7 pojišťoven, všechny diagnózy sk. 05; roční součet měsíců přesně odpovídá t1d-devices-by-insurer; sloupec person_months je null); (2) source_scope = e10_nr0468 pochází z ÚZIS NR-04-68 (2025–2026, explicitní diagnóza E10 na dokladu či položce, 4 kategorie pump a CGM; person_months je součet pojištěnců v měsíci napříč kódy a pracovišti, nikoliv unikátní osoby za rok). OCHRANA SOUKROMÍ: u e10_nr0468 skrývá měsíce s < 5 pojištěnci u jednoho kódu nebo < 3 předepisujícími poskytovateli (IČO) i doplňkově v roční řadě proti dopočtu z t1d-device-prescribing-by-site-type.",
    sourceIds: [
      "uzis-nr-04-30",
      "uzis-nr-04-68",
      "vzp-pzt-poukaz",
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
          "Součet vykázaných pojištěnec-měsíců v daném měsíci pro e10_nr0468 (u all_diagnoses_nr0430 vždy null)",
      },
    ],
  },
  {
    name: "t1d-insulins-e10",
    excelSheetName: "4.3 Inzuliny E10",
    titleCs: "ÚZIS NR-04-80: Inzuliny (A10A) a glukagon (H04AA01) s diagnózou E10 (2024–2026)",
    titleEn: "UZIS NR-04-80: Insulins (A10A) & Glucagon (H04AA01) with Explicit E10 (2024–2026)",
    descriptionCs:
      "Unikátní pojištěnci s explicitní diagnózou E10 podle názvu léčivého přípravku, ATC skupiny a typu dokladu.",
    methodologyNoteCs:
      "METODIKA ÚZIS: Na receptech (doklad 10) často chybí diagnóza. Nikdy nesčítejte unikátní pacienty napříč přípravky ani ATC skupinami.",
    sourceIds: ["uzis-nr-04-80", "uzis-nr-04-80-2024"],
    primaryKey: ["year", "atc", "medicine_name", "document_type", "icd10"],
    fields: [
      { name: "year", type: "integer", descriptionCs: "Kalendářní rok" },
      { name: "max_quarter", type: "integer", descriptionCs: "Nejvyšší uzavřené čtvrtletí (1–4)" },
      { name: "provisional", type: "boolean", descriptionCs: "Předběžný neúplný rok" },
      { name: "atc", type: "string", descriptionCs: "ATC kód léčiva (A10A* nebo H04AA01)" },
      {
        name: "substance_name",
        type: "string",
        descriptionCs: "Účinná látka dle WHO ATC / SÚKL (např. inzulin aspart, glukagon)",
      },
      {
        name: "insulin_group",
        type: "string",
        descriptionCs: "Klasifikovaná skupina (fast_bolus, long_basal, glucagon, ...)",
      },
      {
        name: "medicine_name",
        type: "string",
        descriptionCs: "Název léčivého přípravku dle SÚKL/ÚZIS",
      },
      {
        name: "document_type",
        type: "string",
        descriptionCs: "Typ dokladu vyúčtování ÚZIS/NRHZS (např. 10 = recept, 03 = ZULP)",
      },
      {
        name: "icd10",
        type: "string",
        descriptionCs:
          "Kód vykázané diagnózy MKN-10 na dokladu/řádku (E10, E100–E109, příp. 5znakové podkódy)",
      },
      {
        name: "unique_patients_name_year",
        type: "integer",
        descriptionCs:
          "Unikátní pacienti pro daný název přípravku v roce, kombinaci dokladu a diagnózy (nesčítat napříč řádky!)",
      },
      {
        name: "unique_patients_atc_year",
        type: "integer",
        descriptionCs: "Unikátní pacienti pro ATC skupinu a doklad (nesčítat!)",
      },
    ],
  },
  {
    name: "t1d-insulins-by-age",
    excelSheetName: "4.2 Inzuliny dle veku",
    titleCs: "ÚZIS NR-04-80: Inzuliny (A10A) a glukagon podle ATC a věkových skupin (2024–2026)",
    titleEn: "UZIS NR-04-80: Insulins (A10A) & Glucagon by ATC and Age Group (2024–2026)",
    descriptionCs:
      "Celostátní počty unikátních pojištěnců podle ATC skupiny inzulinu / glukagonu a věkové skupiny bez omezení na vyplnění diagnózy.",
    methodologyNoteCs:
      "METODIKA ÚZIS: Jeden pacient často kombinuje bazální (A10AE) a bolusový (A10AB) inzulin, proto hodnoty nesčítejte napříč ATC skupinami.",
    sourceIds: ["uzis-nr-04-80", "uzis-nr-04-80-2024"],
    primaryKey: ["year", "atc", "age_group_code"],
    fields: [
      { name: "year", type: "integer", descriptionCs: "Kalendářní rok" },
      { name: "max_quarter", type: "integer", descriptionCs: "Nejvyšší uzavřené čtvrtletí (1–4)" },
      { name: "provisional", type: "boolean", descriptionCs: "Předběžný neúplný rok" },
      { name: "atc", type: "string", descriptionCs: "ATC kód" },
      {
        name: "substance_name",
        type: "string",
        descriptionCs: "Účinná látka dle WHO ATC / SÚKL (např. inzulin aspart, glukagon)",
      },
      { name: "insulin_group", type: "string", descriptionCs: "Skupina inzulinu / glukagonu" },
      { name: "age_group_code", type: "integer", descriptionCs: "8místný kód věkové skupiny NZIS" },
      { name: "age_group", type: "string", descriptionCs: "Čitelný štítek věkové skupiny" },
      {
        name: "unique_patients_atc_year",
        type: "integer",
        descriptionCs: "Unikátní pacienti v roce pro ATC a věk (nesčítat!)",
      },
    ],
  },
  {
    name: "t1d-insulins-products-by-age",
    excelSheetName: "4.1 Glukagon inzuliny",
    titleCs:
      "ÚZIS NR-04-80: Záchranný glukagon (nosní vs. injekční) a inzuliny podle přípravku a věku (2024–2026)",
    titleEn:
      "UZIS NR-04-80: Rescue Glucagon (Nasal vs. Injectable) & Insulins by Brand and Age Group (2024–2026)",
    descriptionCs:
      "Celopopulační roční počty unikátních pojištěnců podle přesného názvu přípravku a 10leté věkové skupiny (sloupec rok_nazev_vek, bez zkreslení 84,5 % chybějících diagnóz na eReceptech): rozlišuje nosní glukagon (Baqsimi) vs. injekční (GlucaGen), ultra-rychlá prandiální analoga (Fiasp, Lyumjev) a 2. generaci bazálů (Toujeo, Tresiba).",
    methodologyNoteCs:
      "METODIKA ÚZIS: Jeden pacient může během roku přejít mezi přípravky nebo kombinovat bazální a bolusový inzulin; hodnoty unique_patients_name_year NIKDY nesčítejte napříč přípravky ani řádky. Roky s max_quarter < 4 (2026 Q1–Q2) jsou předběžné a zejména u glukagonu (preskripce po 1–2 letech) nelze půlrok přímo srovnávat s celým rokem.",
    sourceIds: ["uzis-nr-04-80", "uzis-nr-04-80-2024"],
    primaryKey: ["year", "atc", "medicine_name", "age_group_code"],
    fields: [
      { name: "year", type: "integer", descriptionCs: "Kalendářní rok" },
      { name: "max_quarter", type: "integer", descriptionCs: "Nejvyšší uzavřené čtvrtletí (1–4)" },
      { name: "provisional", type: "boolean", descriptionCs: "Předběžný neúplný rok" },
      { name: "atc", type: "string", descriptionCs: "ATC kód (A10A* nebo H04AA01)" },
      {
        name: "substance_name",
        type: "string",
        descriptionCs: "Účinná látka dle WHO ATC / SÚKL",
      },
      {
        name: "product_class",
        type: "string",
        descriptionCs:
          "Klinická třída přípravku (glucagon_nasal, glucagon_injectable, ultrarapid_bolus, standard_rapid_bolus, second_gen_basal, first_gen_basal, human_or_premix, basal_glp1_combo)",
      },
      {
        name: "medicine_name",
        type: "string",
        descriptionCs:
          "Název léčivého přípravku dle SÚKL / ÚZIS (např. BAQSIMI, GLUCAGEN HYPOKIT, FIASP FLEXTOUCH)",
      },
      { name: "age_group_code", type: "integer", descriptionCs: "8místný kód věkové skupiny NZIS" },
      { name: "age_group", type: "string", descriptionCs: "Čitelný štítek 10leté věkové skupiny" },
      {
        name: "unique_patients_name_year",
        type: "integer",
        descriptionCs:
          "Unikátní pacienti v roce pro daný název přípravku a věk (rok_nazev_vek; nesčítat!)",
      },
    ],
  },
  {
    name: "t1d-clinics-by-region",
    excelSheetName: "5.1 Pracoviste kraje",
    titleCs: "ÚZIS NRPZS NR-01-06: Diabetologická pracoviště v krajích ČR",
    titleEn: "UZIS NRPZS NR-01-06: Adult & Pediatric Diabetology Sites by Czech Region",
    descriptionCs:
      "Počty unikátních míst poskytování zdravotních služeb s přesným oborem endokrinologie a diabetologie nebo dětská endokrinologie a diabetologie po 14 krajích ČR (bez lékáren, samostatných laboratoří, lázní, psychiatrických nemocnic, LDN a samostatných fyzioterapií).",
    methodologyNoteCs:
      "Registr NRPZS eviduje registrovaná místa poskytování, nikoliv úvazky (FTE), smlouvy s pojišťovnami ani akreditovaná Diabetologická centra. Platí adult_diabetology_sites + paediatric_diabetology_sites - both_diabetology_sites = total_sites.",
    // Derived column `clinics_per_1000_ndr` joins UZIS NR-18-01 (CC BY 4.0) onto NR-01-06.
    sourceIds: ["uzis-nr-01-06", "uzis-nr-18-01"],
    primaryKey: ["region_code"],
    fields: [
      { name: "region_code", type: "string", descriptionCs: "NUTS-3 kód kraje (CZ010–CZ080)" },
      { name: "region_name", type: "string", descriptionCs: "Název kraje" },
      {
        name: "total_sites",
        type: "integer",
        descriptionCs: "Celkem unikátních míst poskytování s oborem diabetologie (počet pracovišť)",
      },
      {
        name: "adult_diabetology_sites",
        type: "integer",
        descriptionCs: "Místa poskytování s oborem endokrinologie a diabetologie (počet pracovišť)",
      },
      {
        name: "paediatric_diabetology_sites",
        type: "integer",
        descriptionCs:
          "Místa poskytování s oborem dětská endokrinologie a diabetologie (počet pracovišť)",
      },
      {
        name: "both_diabetology_sites",
        type: "integer",
        descriptionCs:
          "Smíšená místa poskytování s oběma obory současně (např. fakultní a krajské nemocnice)",
      },
      {
        name: "clinics_per_1000_ndr",
        type: "number",
        nullable: true,
        unit: "sites_per_1000_patients",
        missingSemantics: "upstream_missing",
        descriptionCs:
          "Hrubý přepočet registrovaných diabetologických pracovišť na 1 000 pacientů čistě na inzulinu v NDR (insulin_only_all, poslední uzavřený rok; nejde o úvazky FTE ani populační míru ČSÚ)",
      },
    ],
  },
  {
    name: "t1d-clinics-by-district",
    excelSheetName: "5.2 Pracoviste okresy",
    titleCs: "ÚZIS NRPZS NR-01-06: Diabetologická pracoviště po 77 okresech ČR (LAU-1)",
    titleEn: "UZIS NRPZS NR-01-06: Diabetology Sites Across All 77 Czech Districts (LAU-1)",
    descriptionCs:
      "Všech 77 oficiálních českých okresů (LAU-1) s počty registrovaných míst poskytování dospělé a dětské diabetologie z NRPZS (NR-01-06), připojitelné 1:1 přes district_code na t1d-ndr-by-district.",
    methodologyNoteCs:
      "Hodnota 0 u paediatric_diabetology_sites (has_registered_paediatric_specialty = false) neznamená absenci dětské péče: část reálných dětských center je v NRPZS zapsána pod obecným dětským lékařstvím + diabetologií a rodiny dojíždějí do krajských/fakultních center.",
    sourceIds: ["uzis-nr-01-06"],
    primaryKey: ["district_code"],
    foreignKeys: [
      {
        fields: ["region_code"],
        reference: { resource: "t1d-clinics-by-region", fields: ["region_code"] },
      },
    ],
    fields: [
      { name: "region_code", type: "string", descriptionCs: "NUTS-3 kód kraje (CZ010–CZ080)" },
      { name: "region_name", type: "string", descriptionCs: "Název kraje" },
      { name: "district_code", type: "string", descriptionCs: "LAU-1 kód okresu (CZ0100–CZ0806)" },
      { name: "district_name", type: "string", descriptionCs: "Oficiální název okresu ČR" },
      {
        name: "total_sites",
        type: "integer",
        descriptionCs: "Celkem unikátních registrovaných míst s oborem diabetologie v okrese",
      },
      {
        name: "adult_diabetology_sites",
        type: "integer",
        descriptionCs: "Místa s oborem endokrinologie a diabetologie v okrese",
      },
      {
        name: "paediatric_diabetology_sites",
        type: "integer",
        descriptionCs: "Místa s přesným oborem dětská endokrinologie a diabetologie v okrese",
      },
      {
        name: "both_diabetology_sites",
        type: "integer",
        descriptionCs: "Smíšená místa s oběma obory současně",
      },
      {
        name: "has_registered_paediatric_specialty",
        type: "boolean",
        descriptionCs: "Zda má okres alespoň 1 zápis přesného oboru dětské diabetologie v NRPZS",
      },
    ],
  },
  {
    name: "t1d-clinics-sites",
    excelSheetName: "5.3 Pracoviste seznam",
    titleCs:
      "ÚZIS NRPZS NR-01-06: Seznam diabetologických pracovišť právnických osob a nemocnic v ČR",
    titleEn:
      "UZIS NRPZS NR-01-06: Diabetology Care Sites Operated by Legal Entities & Hospitals in Czechia",
    descriptionCs:
      "Jednotlivá místa poskytování dospělé a dětské diabetologie (ZZ_misto_poskytovani_ID) provozovaná právnickými osobami a nemocnicemi v ČR, určená pro mapové odběratele. Soukromé ordinace fyzických osob a pojmenovaná s.r.o. s akademickým titulem lékaře zůstávají pouze v krajských a okresních součtech; v DCAT-AP-CZ vedeno pod obsahuje-osobní-údaje/ dle čl. 6 odst. 1 písm. f) GDPR.",
    methodologyNoteCs:
      "Filtrováno shodně s t1d-clinics-by-region a t1d-clinics-by-district (ALLOWED_FACILITY_TYPES + NOT_A_CLINIC_HARD), zúženo na poskytovatel_osoba_typ = právnická osoba bez akademických titulů lékařů (MUDr., doc., prof. aj.). Mobilní telefonní čísla a osobní mudr domény jsou odstraněny, adresy bez protokolu doplněny o https:// (ponechané pevné linky a weby nejsou jinak ověřovány); 3 fakultní nemocnice mají v NRPZS prázdné GPS (lat/lon = null).",
    sourceIds: ["uzis-nr-01-06"],
    primaryKey: ["site_id"],
    foreignKeys: [
      {
        fields: ["region_code"],
        reference: { resource: "t1d-clinics-by-region", fields: ["region_code"] },
      },
      {
        fields: ["district_code"],
        reference: { resource: "t1d-clinics-by-district", fields: ["district_code"] },
      },
    ],
    fields: [
      {
        name: "site_id",
        type: "string",
        descriptionCs: "Stabilní identifikátor místa poskytování v NRPZS (ZZ_misto_poskytovani_ID)",
      },
      { name: "name", type: "string", descriptionCs: "Název místa poskytování (ZZ_nazev)" },
      {
        name: "facility_type",
        type: "string",
        descriptionCs: "Oficiální druh zdravotnického zařízení dle NRPZS (ZZ_druh_nazev)",
      },
      {
        name: "facility_kind",
        type: "string",
        descriptionCs:
          "Zjednodušená kategorie pro mapové zobrazení (hospital, polyclinic, practice)",
      },
      {
        name: "adult",
        type: "boolean",
        descriptionCs: "Přesná shoda oboru endokrinologie a diabetologie pro dospělé",
      },
      {
        name: "paediatric",
        type: "boolean",
        descriptionCs: "Přesná shoda oboru dětská endokrinologie a diabetologie",
      },
      { name: "region_code", type: "string", descriptionCs: "NUTS-3 kód kraje (CZ010–CZ080)" },
      { name: "district_code", type: "string", descriptionCs: "LAU-1 kód okresu (CZ0100–CZ0806)" },
      { name: "municipality", type: "string", descriptionCs: "Obec místa poskytování (ZZ_obec)" },
      {
        name: "street",
        type: "string",
        nullable: true,
        missingSemantics: "upstream_missing",
        descriptionCs: "Ulice a číslo domovní/orientační (ZZ_ulice + ZZ_cislo_domovni_orientacni)",
      },
      {
        name: "postcode",
        type: "string",
        nullable: true,
        missingSemantics: "upstream_missing",
        descriptionCs: "PSČ místa poskytování (ZZ_PSC)",
      },
      {
        name: "lat",
        type: "number",
        nullable: true,
        unit: "degrees_north",
        missingSemantics: "upstream_missing",
        descriptionCs: "Zeměpisná šířka WGS-84 z ZZ_GPS (prázdné u fakultních nemocnic bez GPS)",
      },
      {
        name: "lon",
        type: "number",
        nullable: true,
        unit: "degrees_east",
        missingSemantics: "upstream_missing",
        descriptionCs: "Zeměpisná délka WGS-84 z ZZ_GPS (prázdné u fakultních nemocnic bez GPS)",
      },
      {
        name: "phone",
        type: "string",
        nullable: true,
        missingSemantics: "upstream_missing",
        descriptionCs:
          "Telefon poskytovatele z NRPZS (údaj poskytovatele, nikoliv konkrétní ambulance)",
      },
      {
        name: "web",
        type: "string",
        nullable: true,
        missingSemantics: "upstream_missing",
        descriptionCs: "Webová adresa poskytovatele z NRPZS (neověřovaná, převzatá z registru)",
      },
    ],
  },
  {
    name: "t1d-ndr-trends",
    excelSheetName: "1.1 NDR trendy",
    titleCs: "ÚZIS NDR NR-18-01: Vývoj využívání CGM/FGM a pump v ČR (2010–2025, 16 ročníků)",
    titleEn:
      "UZIS NDR NR-18-01: CGM/FGM & Insulin Pump Adoption Trends (2010–2025, 16 Annual Snapshots)",
    descriptionCs:
      "Dlouhodobý vývoj z Národního diabetologického registru (16 mil. paciento-roků, 2010–2025) rozdělený na kohorty: youth_0_19_insulin_only (primární dětská), youth_0_19, insulin_only_0_39, insulin_only_all a all_dm.",
    methodologyNoteCs:
      "NR-18-01 neobsahuje MKN-10 rozlišení E10/E11. Primární dětskou kohortou je youth_0_19_insulin_only (A10A bez A10B). Hodnoty 1–4 a rozdíly 1–4 mezi vnořenými kohortami jsou potlačeny (null).",
    sourceIds: ["uzis-nr-18-01"],
    primaryKey: ["year", "cohort"],
    fields: [
      { name: "year", type: "integer", descriptionCs: "Hodnocený rok (2010–2025)" },
      {
        name: "cohort",
        type: "string",
        descriptionCs:
          "Kohorta (youth_0_19_insulin_only, youth_0_19, insulin_only_0_39, insulin_only_all, all_dm)",
      },
      {
        name: "patients",
        type: "integer",
        descriptionCs: "Unikátní pacienti v daném roce a kohortě",
      },
      {
        name: "with_insulin",
        type: "integer",
        descriptionCs: "Pacienti s vykázaným inzulinem (ATC A10A)",
      },
      {
        name: "with_pump",
        type: "integer",
        nullable: true,
        descriptionCs:
          "Pacienti s inzulinovou pumpou / sety (DM_prostredky_IP dle dokumentace NZIP 1768: https://www.nzip.cz/data/1768-diabetes-mellitus-epidemiologie-otevrena-data; prázdné při SDC <5)",
      },
      {
        name: "with_cgm",
        type: "integer",
        nullable: true,
        descriptionCs:
          "Pacienti s CGM (DM_prostredky_CGM dle dokumentace NZIP 1768: https://www.nzip.cz/data/1768-diabetes-mellitus-epidemiologie-otevrena-data; prázdné při SDC <5)",
      },
      {
        name: "with_fgm",
        type: "integer",
        nullable: true,
        descriptionCs:
          "Pacienti s FGM (DM_prostredky_FGM dle dokumentace NZIP 1768: https://www.nzip.cz/data/1768-diabetes-mellitus-epidemiologie-otevrena-data; prázdné při SDC <5)",
      },
      {
        name: "with_any_sensor",
        type: "integer",
        nullable: true,
        descriptionCs: "Pacienti s jakýmkoliv senzorem CGM nebo FGM (prázdné při SDC <5)",
      },
      {
        name: "deaths_in_year",
        type: "integer",
        nullable: true,
        descriptionCs:
          "Úmrtí v daném roce bez ohledu na příčinu (prázdné při potlačení 1–4 osob). Počítá jen pacienty se záznamem v registru v roce úmrtí, proto je o něco nižší než celková úmrtnost ÚZIS NR-18-02, která zahrnuje i zemřelé léčené jen v předchozím roce.",
      },
      {
        name: "pct_pump",
        type: "number",
        nullable: true,
        descriptionCs: "Podíl pacientů s inzulinovou pumpou (%, prázdné při SDC <5)",
      },
      {
        name: "pct_any_sensor",
        type: "number",
        nullable: true,
        descriptionCs: "Podíl pacientů se senzorem CGM/FGM (%, prázdné při SDC <5)",
      },
    ],
  },
  {
    name: "t1d-ndr-by-region",
    excelSheetName: "1.2 NDR kraje",
    titleCs: "ÚZIS NDR NR-18-01: Krajské využívání CGM/FGM a pump v ČR (2010–2025)",
    titleEn:
      "UZIS NDR NR-18-01: Regional CGM/FGM & Insulin Pump Adoption Across 14 Czech Regions (2010–2025)",
    descriptionCs:
      "Podíly pacientů se senzory CGM/FGM a inzulinovými pumpami napříč 14 kraji ČR pro mládež 0–19 let a čistě inzulinové kohorty.",
    methodologyNoteCs: "Kraj odpovídá kraji bydliště pacienta (CZ010–CZ080; CZ099 = neuvedeno).",
    sourceIds: ["uzis-nr-18-01"],
    primaryKey: ["year", "region_code", "cohort"],
    foreignKeys: [
      {
        fields: ["year", "cohort"],
        reference: { resource: "t1d-ndr-trends", fields: ["year", "cohort"] },
      },
    ],
    fields: [
      { name: "year", type: "integer", descriptionCs: "Hodnocený rok" },
      { name: "region_code", type: "string", descriptionCs: "NUTS-3 kód kraje bydliště" },
      { name: "region_name", type: "string", descriptionCs: "Název kraje" },
      {
        name: "cohort",
        type: "string",
        descriptionCs:
          "Kohorta (youth_0_19_insulin_only, youth_0_19, insulin_only_0_39, insulin_only_all)",
      },
      {
        name: "suppression_flag",
        type: "string",
        descriptionCs:
          "Příznak ochrany malých buněk (<5): none, partial (potlačena dílčí metrika), primary (potlačen celý řádek); veřejný příznak záměrně nerozlišuje primární vs. sekundární ochranu",
      },
      {
        name: "patients",
        type: "integer",
        nullable: true,
        descriptionCs: "Počet pacientů v kraji a kohortě (prázdné při <5)",
      },
      {
        name: "with_pump",
        type: "integer",
        nullable: true,
        descriptionCs: "Pacienti s pumpou (prázdné při <5)",
      },
      {
        name: "with_cgm",
        type: "integer",
        nullable: true,
        descriptionCs: "Pacienti s CGM (prázdné při <5)",
      },
      {
        name: "with_fgm",
        type: "integer",
        nullable: true,
        descriptionCs: "Pacienti s FGM (prázdné při <5)",
      },
      {
        name: "with_any_sensor",
        type: "integer",
        nullable: true,
        descriptionCs: "Pacienti s CGM nebo FGM (prázdné při <5)",
      },
      {
        name: "pct_pump",
        type: "number",
        nullable: true,
        descriptionCs: "Podíl pacientů s pumpou (%)",
      },
      {
        name: "pct_any_sensor",
        type: "number",
        nullable: true,
        descriptionCs: "Podíl pacientů se senzorem (%)",
      },
      {
        name: "pct_pump_ci_low",
        type: "number",
        nullable: true,
        unit: "%",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Dolní mez 95% Wilsonova intervalu spolehlivosti pro podíl pump (%)",
      },
      {
        name: "pct_pump_ci_high",
        type: "number",
        nullable: true,
        unit: "%",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Horní mez 95% Wilsonova intervalu spolehlivosti pro podíl pump (%)",
      },
      {
        name: "cgm_share_ci_low",
        type: "number",
        nullable: true,
        unit: "%",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Dolní mez 95% Wilsonova intervalu spolehlivosti pro podíl libovolného senzoru pct_any_sensor (rtCGM + FGM dohromady, %)",
      },
      {
        name: "cgm_share_ci_high",
        type: "number",
        nullable: true,
        unit: "%",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Horní mez 95% Wilsonova intervalu spolehlivosti pro podíl libovolného senzoru pct_any_sensor (rtCGM + FGM dohromady, %)",
      },
    ],
  },
  {
    name: "t1d-ndr-transition",
    excelSheetName: "1.4 Tranzice 14-25",
    titleCs:
      "ÚZIS NDR NR-18-01: Přechod z dětské do dospělé péče (14–25 let, průřez + 1roční návaznost)",
    titleEn:
      "UZIS NDR NR-18-01: Pediatric-to-Adult Transition (Ages 14–25, Cross-Sectional & 1-Year Follow-Up)",
    descriptionCs:
      "Sledování unikátních pojištěnců čistě na inzulinu (A10A bez A10B) ve věku 14–25 let napříč roky rozdělené podle pohlaví (all / male / female): podíl senzorů a pump, skutečný výpadek z NDR a ztráta senzoru v následujícím roce.",
    methodologyNoteCs:
      "Přítomnost v následujícím roce se ověřuje vůči celému NDR (přidání metforminu není započteno jako výpadek) a nezahrnuje zemřelé (rok_umrti). Pohlaví male odděluje zkreslení těhotenským diabetem (GDM).",
    sourceIds: ["uzis-nr-18-01"],
    primaryKey: ["age", "sex"],
    fields: [
      { name: "age", type: "integer", descriptionCs: "Přesný věk pacienta k 31. 12. (14–25 let)" },
      {
        name: "sex",
        type: "string",
        descriptionCs: "Stratifikace pohlaví (all = celkem, male = muži bez GDM, female = ženy)",
      },
      {
        name: "window",
        type: "string",
        descriptionCs: "Sledované časové okno s plným následným rokem (např. 2020-2024)",
      },
      {
        name: "patient_years",
        type: "integer",
        descriptionCs: "Počet paciento-roků čistě na inzulinu v daném věku",
      },
      { name: "with_pump", type: "integer", descriptionCs: "Paciento-roky s inzulinovou pumpou" },
      {
        name: "with_any_sensor",
        type: "integer",
        descriptionCs: "Paciento-roky se senzorem CGM/FGM",
      },
      { name: "pct_pump", type: "number", descriptionCs: "Podíl s pumpou (%)" },
      { name: "pct_any_sensor", type: "number", descriptionCs: "Podíl se senzorem CGM/FGM (%)" },
      {
        name: "eligible_next_year",
        type: "integer",
        nullable: true,
        descriptionCs:
          "Žijící pacienti s možností sledování v následujícím roce (prázdné při potlačení 1–4 úmrtí)",
      },
      {
        name: "observed_next_year",
        type: "integer",
        nullable: true,
        descriptionCs:
          "Pacienti zachycení v NDR i v následujícím roce (prázdné při ochraně malých buněk <5)",
      },
      {
        name: "care_gap_next_year",
        type: "integer",
        nullable: true,
        descriptionCs: "Pacienti bez záznamu v NDR v následujícím roce (prázdné při <5)",
      },
      {
        name: "care_gap_pct",
        type: "number",
        nullable: true,
        descriptionCs:
          "Podíl meziročního výpadku z evidence NDR (%, prázdné při ochraně malých buněk <5 u úmrtí nebo výpadku)",
      },
      {
        name: "sensor_dropped_next_year_pct",
        type: "number",
        nullable: true,
        descriptionCs:
          "Podíl uživatelů senzoru zůstávajících v NDR, kteří v následujícím roce neměli hrazený senzor (rok bez hrazeného senzoru; nezahrnuje samoplátce a příčinu data neukazují; %, prázdné při <5)",
      },
    ],
  },
  {
    name: "t1d-ndr-transition-cohort",
    excelSheetName: "1.5 Tranzice kohorta",
    titleCs:
      "ÚZIS NDR NR-18-01: Uzavřená longitudinální kohorta přechodu do dospělosti (2018–2025)",
    titleEn:
      "UZIS NDR NR-18-01: Closed Longitudinal Transition Cohorts Followed by Patient ID (2018–2025)",
    descriptionCs:
      "Sledování fixních uzavřených kohort týchž pojištěnců čistě na inzulinu podle anonymního id_pacient napříč 8 roky (cohort_2018_age14: věk 14 až 21 let; cohort_2018_age16: věk 16 až 23 let), stratifikované podle pohlaví (all, male, female).",
    methodologyNoteCs:
      "Odděluje skutečnou individuální trajektorii přechodu od efektu ročníku narození a nově zachycených dospělých. Podíly senzorů a pump používají pevný intention-to-treat jmenovatel baseline_patients, takže neumožňují zpětný dopočet skrytých 1–4 úmrtí či odchodů z NDR (< 5 SDC).",
    sourceIds: ["uzis-nr-18-01"],
    primaryKey: ["cohort_id", "year", "sex"],
    fields: [
      {
        name: "cohort_id",
        type: "string",
        descriptionCs: "Identifikátor uzavřené kohorty (cohort_2018_age14, cohort_2018_age16)",
      },
      {
        name: "entry_year",
        type: "integer",
        unit: "calendar_year",
        descriptionCs: "Výchozí kalendářní rok zařazení do kohorty (2018)",
      },
      {
        name: "entry_age",
        type: "integer",
        unit: "years",
        descriptionCs: "Přesný věk při zařazení v entry_year (14 nebo 16 let)",
      },
      { name: "year", type: "integer", descriptionCs: "Sledovaný kalendářní rok (2018–2025)" },
      { name: "age", type: "integer", descriptionCs: "Věk členů kohorty v daném roce" },
      { name: "sex", type: "string", descriptionCs: "Pohlaví (all, male, female)" },
      {
        name: "suppression_flag",
        type: "string",
        descriptionCs: "Příznak ochrany malých buněk (< 5): none, partial, primary",
      },
      {
        name: "baseline_patients",
        type: "integer",
        nullable: true,
        unit: "unique_patients",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Pevný počet unikátních pojištěnců zařazených do kohorty v entry_year (ITT jmenovatel)",
      },
      {
        name: "observed_in_ndr",
        type: "integer",
        nullable: true,
        unit: "unique_patients",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Počet členů kohorty zachycených v NDR v daném roce (skryto při úbytku 1–4 osob)",
      },
      {
        name: "pct_retained",
        type: "number",
        nullable: true,
        unit: "%",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Podíl výchozí kohorty zachycený v NDR v daném roce (%)",
      },
      {
        name: "with_pump",
        type: "integer",
        nullable: true,
        missingSemantics: "sdc_under_5",
        descriptionCs: "Členové výchozí kohorty s inzulinovou pumpou v daném roce",
      },
      {
        name: "with_any_sensor",
        type: "integer",
        nullable: true,
        missingSemantics: "sdc_under_5",
        descriptionCs: "Členové výchozí kohorty se senzorem CGM/FGM v daném roce",
      },
      {
        name: "pct_pump",
        type: "number",
        nullable: true,
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Podíl výchozí kohorty s inzulinovou pumpou (%, ITT jmenovatel baseline_patients)",
      },
      {
        name: "pct_any_sensor",
        type: "number",
        nullable: true,
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Podíl výchozí kohorty se senzorem CGM/FGM (%, ITT jmenovatel baseline_patients)",
      },
      {
        name: "cgm_share_ci_low",
        type: "number",
        nullable: true,
        unit: "%",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Dolní mez 95% Wilsonova intervalu spolehlivosti pro podíl senzorů (%)",
      },
      {
        name: "cgm_share_ci_high",
        type: "number",
        nullable: true,
        unit: "%",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Horní mez 95% Wilsonova intervalu spolehlivosti pro podíl senzorů (%)",
      },
    ],
  },
  {
    name: "t1d-ndr-by-district",
    excelSheetName: "1.3 NDR 77 okresu",
    titleCs: "ÚZIS NDR NR-18-01: Okresní přehled adopce CGM a pump (77 okresů LAU-1)",
    titleEn: "UZIS NDR NR-18-01: District-Level (LAU-1) CGM & Pump Adoption with <5 Suppression",
    descriptionCs:
      "Podíly senzorů a inzulinových pump v 77 okresech ČR (LAU-1 kódy CZ0100–CZ0806) za poslední uzavřený rok NDR se statistickou ochranou malých buněk (< 5).",
    methodologyNoteCs:
      "Pacienti s neznámým nebo neuvedeným okresem bydliště (CZ0999) nejsou zahrnuti v řádcích 77 okresů, takže součet okresních počtů se nemusí rovnat celostátní kohortě NDR (t1d-ndr-trends). OCHRANA SOUKROMÍ (SDC): Buňky s 1–4 osobami i komplementární/sekundární buňky jsou nahrazeny prázdnou hodnotou (null) a označeny neprůhledným příznakem suppression_flag (none / partial / primary).",
    sourceIds: ["uzis-nr-18-01"],
    primaryKey: ["year", "district_code", "cohort"],
    foreignKeys: [
      {
        fields: ["year", "region_code", "cohort"],
        reference: {
          resource: "t1d-ndr-by-region",
          fields: ["year", "region_code", "cohort"],
        },
      },
    ],
    fields: [
      { name: "year", type: "integer", descriptionCs: "Hodnocený rok" },
      { name: "region_code", type: "string", descriptionCs: "NUTS-3 kód kraje" },
      { name: "region_name", type: "string", descriptionCs: "Název kraje" },
      {
        name: "district_code",
        type: "string",
        descriptionCs: "LAU-1 kód okresu bydliště (CZ0100–CZ0806)",
      },
      {
        name: "district_name",
        type: "string",
        descriptionCs: "Oficiální název okresu ČR dle ČSÚ LAU-1 (CIS0101)",
      },
      {
        name: "cohort",
        type: "string",
        descriptionCs: "Kohorta (youth_0_19_insulin_only nebo insulin_only_all)",
      },
      {
        name: "suppression_flag",
        type: "string",
        descriptionCs:
          "Příznak ochrany malých buněk (<5): none, partial (potlačena dílčí metrika), primary (potlačen celý řádek); veřejný příznak záměrně nerozlišuje primární vs. sekundární ochranu",
      },
      {
        name: "patients",
        type: "integer",
        nullable: true,
        descriptionCs:
          "Počet pacientů v okrese (prázdné při primární nebo celořádkové sekundární ochraně)",
      },
      {
        name: "with_pump",
        type: "integer",
        nullable: true,
        descriptionCs: "Pacienti s pumpou (prázdné při <5)",
      },
      {
        name: "with_any_sensor",
        type: "integer",
        nullable: true,
        descriptionCs: "Pacienti se senzorem (prázdné při <5)",
      },
      { name: "pct_pump", type: "number", nullable: true, descriptionCs: "Podíl s pumpou (%)" },
      {
        name: "pct_any_sensor",
        type: "number",
        nullable: true,
        descriptionCs: "Podíl se senzorem (%)",
      },
      {
        name: "pct_pump_ci_low",
        type: "number",
        nullable: true,
        unit: "%",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Dolní mez 95% Wilsonova intervalu spolehlivosti pro podíl pump (%)",
      },
      {
        name: "pct_pump_ci_high",
        type: "number",
        nullable: true,
        unit: "%",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Horní mez 95% Wilsonova intervalu spolehlivosti pro podíl pump (%)",
      },
      {
        name: "cgm_share_ci_low",
        type: "number",
        nullable: true,
        unit: "%",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Dolní mez 95% Wilsonova intervalu spolehlivosti pro podíl senzorů CGM/FGM (%)",
      },
      {
        name: "cgm_share_ci_high",
        type: "number",
        nullable: true,
        unit: "%",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Horní mez 95% Wilsonova intervalu spolehlivosti pro podíl senzorů CGM/FGM (%)",
      },
    ],
  },
  {
    name: "t1d-ndr-age-sex-tech",
    excelSheetName: "1.6 Vek pohlavi AID",
    titleCs:
      "ÚZIS NDR NR-18-01: Technologie (rtCGM, FGM, pumpa + rtCGM proxy AID) podle věkových pásem a pohlaví (2018–2025)",
    titleEn:
      "UZIS NDR NR-18-01: Technology Adoption (rtCGM, FGM, Pump + rtCGM AID Proxy) by Age Band & Sex (2018–2025)",
    descriptionCs:
      "Rozpad čistě inzulinové kohorty (ATC A10A bez A10B a GLP-1 RA) do 6 věkových pásem (0–19 až 60+) a 3 pohlavních vrstev (all, male, female). Měří přechod z FGM na rtCGM a souběh pumpy s rtCGM (proxy pro hybridní uzavřenou smyčku / AID).",
    methodologyNoteCs:
      "U mladých žen (20–39 let) může kohorta zahrnovat podíl těhotenského diabetu (GDM) na inzulinu; pro čistě ne-GDM srovnání použijte vrstvu sex = male. Všechny malé buňky (1–4), doplňky, duální překryvy i sourozenecké pohlaví jsou chráněny potlačením (< 5 SDC).",
    sourceIds: ["uzis-nr-18-01"],
    primaryKey: ["year", "age_band", "sex"],
    fields: [
      { name: "year", type: "integer", descriptionCs: "Kalendářní rok (2018–2025)" },
      {
        name: "age_band",
        type: "string",
        descriptionCs: "Věkové pásmo (0-19, 20-29, 30-39, 40-49, 50-59, 60+)",
      },
      {
        name: "sex",
        type: "string",
        descriptionCs: "Pohlaví (all = celkem, male = muži, female = ženy)",
      },
      {
        name: "suppression_flag",
        type: "string",
        descriptionCs:
          "Příznak ochrany malých buněk (< 5): none = bez potlačení, partial = potlačena metrika, primary = potlačen celý řádek",
      },
      {
        name: "patients",
        type: "integer",
        nullable: true,
        descriptionCs: "Počet pacientů čistě na inzulinu v daném věku a pohlaví",
      },
      {
        name: "with_cgm",
        type: "integer",
        nullable: true,
        descriptionCs: "Pacienti se senzorem rtCGM (dm_prostredky_cgm = 1)",
      },
      {
        name: "with_fgm",
        type: "integer",
        nullable: true,
        descriptionCs: "Pacienti se senzorem FGM / isCGM (dm_prostredky_fgm = 1)",
      },
      {
        name: "with_any_sensor",
        type: "integer",
        nullable: true,
        descriptionCs: "Pacienti s libovolným senzorem (rtCGM nebo FGM)",
      },
      {
        name: "with_pump",
        type: "integer",
        nullable: true,
        descriptionCs: "Pacienti s inzulinovou pumpou (dm_prostredky_ip = 1)",
      },
      {
        name: "with_pump_and_cgm",
        type: "integer",
        nullable: true,
        descriptionCs: "Pacienti současně s pumpou i rtCGM v daném roce (proxy pro AID / HCL)",
      },
      {
        name: "pct_cgm",
        type: "number",
        nullable: true,
        descriptionCs: "Podíl pacientů s rtCGM (%)",
      },
      {
        name: "pct_fgm",
        type: "number",
        nullable: true,
        descriptionCs: "Podíl pacientů s FGM (%)",
      },
      {
        name: "pct_any_sensor",
        type: "number",
        nullable: true,
        descriptionCs: "Podíl pacientů s libovolným senzorem (%)",
      },
      {
        name: "pct_pump",
        type: "number",
        nullable: true,
        descriptionCs: "Podíl pacientů s inzulinovou pumpou (%)",
      },
      {
        name: "pct_pump_and_cgm",
        type: "number",
        nullable: true,
        descriptionCs: "Podíl pacientů se souběhem pumpy a rtCGM (proxy AID, %)",
      },
      {
        name: "pct_cgm_among_pump",
        type: "number",
        nullable: true,
        descriptionCs: "Podíl uživatelů pumpy, kteří současně používají rtCGM (%)",
      },
    ],
  },
  {
    name: "t1d-ndr-pediatric-age-bands",
    excelSheetName: "1.7 Deti 5leta pasma",
    titleCs:
      "ÚZIS NDR NR-18-01: Jemný dětský rozpad 0–4, 5–9, 10–14 a 15–19 let podle pohlaví (2015–2025)",
    titleEn:
      "UZIS NDR NR-18-01: Pediatric 5-Year Age Bands (0–4, 5–9, 10–14, 15–19) by Sex (2015–2025)",
    descriptionCs:
      "Rozpad primární dětské čistě inzulinové kohorty (youth_0_19_insulin_only) na 4 pětiletá pásma (0–4 předškoláci, 5–9 1. stupeň, 10–14 2. stupeň, 15–19 SŠ) podle pohlaví (all, male, female) v letech 2015–2025.",
    methodologyNoteCs:
      "Veškeré malé buňky (1–4), doplňky, duální překryvy, sourozenecké pohlaví i křížové součty napříč 4 věkovými pásmy proti celku 0–19 let jsou potlačeny (< 5 SDC) s neprůhledným příznakem suppression_flag.",
    sourceIds: ["uzis-nr-18-01"],
    primaryKey: ["year", "age_band", "sex"],
    fields: [
      { name: "year", type: "integer", descriptionCs: "Kalendářní rok (2015–2025)" },
      {
        name: "age_band",
        type: "string",
        descriptionCs: "Dětské 5leté pásmo (0-4, 5-9, 10-14, 15-19)",
      },
      {
        name: "sex",
        type: "string",
        descriptionCs: "Pohlaví (all = celkem, male = chlapci, female = dívky)",
      },
      {
        name: "suppression_flag",
        type: "string",
        descriptionCs: "Neprůhledný příznak ochrany malých buněk (< 5): none, partial, primary",
      },
      {
        name: "patients",
        type: "integer",
        nullable: true,
        descriptionCs: "Počet dětí čistě na inzulinu",
      },
      {
        name: "with_any_sensor",
        type: "integer",
        nullable: true,
        descriptionCs: "Děti s jakýmkoliv senzorem (rtCGM/FGM)",
      },
      {
        name: "with_cgm",
        type: "integer",
        nullable: true,
        descriptionCs: "Děti se senzorem rtCGM",
      },
      {
        name: "with_fgm",
        type: "integer",
        nullable: true,
        descriptionCs: "Děti se senzorem FGM / isCGM",
      },
      {
        name: "with_pump",
        type: "integer",
        nullable: true,
        descriptionCs: "Děti s inzulinovou pumpou",
      },
      {
        name: "with_pump_and_cgm",
        type: "integer",
        nullable: true,
        descriptionCs: "Děti s pumpou a rtCGM (proxy AID)",
      },
      {
        name: "pct_any_sensor",
        type: "number",
        nullable: true,
        descriptionCs: "Podíl se senzorem (%)",
      },
      { name: "pct_cgm", type: "number", nullable: true, descriptionCs: "Podíl s rtCGM (%)" },
      { name: "pct_fgm", type: "number", nullable: true, descriptionCs: "Podíl s FGM (%)" },
      {
        name: "pct_pump",
        type: "number",
        nullable: true,
        descriptionCs: "Podíl s inzulinovou pumpou (%)",
      },
      {
        name: "pct_pump_and_cgm",
        type: "number",
        nullable: true,
        descriptionCs: "Podíl s pumpou + rtCGM (proxy AID, %)",
      },
    ],
  },
  {
    name: "t1d-ndr-onset-by-age",
    excelSheetName: "1.8 Zachyt dle veku",
    titleCs:
      "ÚZIS NDR NR-18-01: Věkový profil při prvním záznamu čistě na inzulinu 0–59 let (okno 2015–2024, Y0 vs. trvalí Y0+Y+1)",
    titleEn:
      "UZIS NDR NR-18-01: Age Profile at First Insulin-Only Record Ages 0–59 (2015–2024 Window, Y0 vs. Persistent Y0+Y+1)",
    descriptionCs:
      "Sloučené 10leté okno (2015–2024 po 5letém očistném období 2010–2014 dle NZIP 1768) zachycující věkové rozdělení nově evidovaných osob čistě na inzulinu v 5letých pásmech 0–4 až 55–59 let podle pohlaví. Odděluje první výskyt (new_patients_y0) od trvale čistě inzulinových pacientů setrvávajících i v následujícím roce (persistent_y0_y1), čímž u žen 25–39 let odpadne 82,9 % nových záznamů (5 505 → 944), převážně přechodný těhotenský diabetes.",
    methodologyNoteCs:
      "Podíl share_of_0_39_persistent_pct je počítán jen pro pásma 0–39 let (od 40 let roste příměs T2D a LADA na inzulinu, proto je pro 40–59 null). Všechny buňky 1–4, doplňky i sourozenecké pohlaví jsou chráněny pod < 5 SDC.",
    sourceIds: ["uzis-nr-18-01"],
    primaryKey: ["window", "age_band", "sex"],
    fields: [
      {
        name: "window",
        type: "string",
        descriptionCs: "Sloučené okno prvního záznamu (např. 2015-2024)",
      },
      {
        name: "age_band",
        type: "string",
        descriptionCs: "5leté věkové pásmo při prvním záznamu (0-4 až 55-59)",
      },
      {
        name: "sex",
        type: "string",
        descriptionCs: "Pohlaví (all = celkem, male = muži, female = ženy)",
      },
      {
        name: "suppression_flag",
        type: "string",
        descriptionCs: "Neprůhledný příznak ochrany malých buněk (< 5): none, partial, primary",
      },
      {
        name: "new_patients_y0",
        type: "integer",
        nullable: true,
        unit: "unique_patients",
        descriptionCs:
          "Nově zachycené osoby čistě na inzulinu v roce Y0 (u žen 20–39 zahrnuje i přechodný GDM); první záznam v registru nejdřív v roce 2015, po 5letém očistném okně 2010–2014 (NZIP 1768). Dětská tabulka t1d-ndr-onset-adoption začíná už rokem 2013, protože dítě na inzulinu z registru na roky nevypadává",
      },
      {
        name: "persistent_y0_y1",
        type: "integer",
        nullable: true,
        unit: "unique_patients",
        descriptionCs:
          "Osoby, které zůstaly čistě na inzulinu i v roce Y+1 (čistší odhad trvalého T1D bez přechodného GDM)",
      },
      {
        name: "annual_avg_persistent",
        type: "number",
        nullable: true,
        unit: "patients_per_year",
        descriptionCs: "Průměrný roční počet trvale čistě inzulinových nových záchytů v okně",
      },
      {
        name: "share_of_0_39_persistent_pct",
        type: "number",
        nullable: true,
        unit: "%",
        missingSemantics: "not_applicable",
        descriptionCs:
          "Podíl věkového pásma ze všech trvalých čistě inzulinových záchytů 0–39 let (%; null pro 40+)",
      },
      {
        name: "with_sensor_y0",
        type: "integer",
        nullable: true,
        descriptionCs: "Osoby se senzorem už v roce prvního záznamu Y0",
      },
      {
        name: "with_pump_y0",
        type: "integer",
        nullable: true,
        descriptionCs: "Osoby s pumpou už v roce prvního záznamu Y0",
      },
      {
        name: "pct_sensor_y0",
        type: "number",
        nullable: true,
        descriptionCs: "Podíl se senzorem v roce Y0 (%)",
      },
      {
        name: "pct_pump_y0",
        type: "number",
        nullable: true,
        descriptionCs: "Podíl s pumpou v roce Y0 (%)",
      },
    ],
  },
  {
    name: "t1d-ndr-onset-adoption",
    excelSheetName: "1.9 1. rok zachytu",
    titleCs:
      "ÚZIS NDR NR-18-01: Rychlost nasazení senzoru, pumpy a proxy AID v kalendářním roce prvního záznamu dětí 0–19 let (2013–2025)",
    titleEn:
      "UZIS NDR NR-18-01: Sensor, Pump & AID-Proxy Adoption in Calendar Year of First NDR Record (Youth 0–19, 2013–2025)",
    descriptionCs:
      "Nově zachycené děti a dospívající (0–19 let, čistě na inzulinu) při prvním výskytu v NDR po 3letém washout okně (2010–2012): podíl nasazení senzoru, rtCGM, pumpy a kombinace pumpa + rtCGM (proxy AID) v kalendářním roce prvního záznamu (Y0, ITT jmenovatel new_patients) a v následujícím roce (Y+1, podmíněný per-protocol jmenovatel observed_y1).",
    methodologyNoteCs:
      "Rok 2022 (n = 754) pravděpodobně zahrnuje i děti, které v tom roce nově vstoupily do českého veřejného zdravotního pojištění. Registr důvod ani státní příslušnost neuvádí, z dat to ověřit nejde. Pro poslední uzavřený rok (2025) jsou sloupce Y+1 prázdné (rok 2026 ještě není uzavřen). Veškeré malé buňky (1–4), doplňky, duální překryvy i úbytek new_patients - observed_y1 v intervalu 1–4 jsou potlačeny (< 5 SDC).",
    sourceIds: ["uzis-nr-18-01"],
    primaryKey: ["year"],
    fields: [
      { name: "year", type: "integer", descriptionCs: "Rok prvního výskytu v NDR (2013–2025)" },
      {
        name: "suppression_flag",
        type: "string",
        descriptionCs:
          "Příznak ochrany malých buněk (< 5): none = bez potlačení, partial = potlačena metrika, primary = potlačen celý řádek",
      },
      {
        name: "new_patients",
        type: "integer",
        nullable: true,
        descriptionCs:
          "Počet nově zachycených dětí 0–19 let čistě na inzulinu v roce Y0; první záznam v registru nejdřív v roce 2013, po 3letém očistném okně 2010–2012, protože dítě na inzulinu z registru na roky nevypadává. Tabulka t1d-ndr-onset-by-age pro všechny věky začíná rokem 2015 (5leté okno, NZIP 1768)",
      },
      {
        name: "with_sensor_y0",
        type: "integer",
        nullable: true,
        descriptionCs: "Nově zachycené děti s jakýmkoliv senzorem (rtCGM/FGM) už v roce záchytu Y0",
      },
      {
        name: "with_cgm_y0",
        type: "integer",
        nullable: true,
        descriptionCs: "Nově zachycené děti s rtCGM už v roce záchytu Y0",
      },
      {
        name: "with_fgm_y0",
        type: "integer",
        nullable: true,
        descriptionCs: "Nově zachycené děti s FGM už v roce záchytu Y0",
      },
      {
        name: "with_pump_y0",
        type: "integer",
        nullable: true,
        descriptionCs: "Nově zachycené děti s inzulinovou pumpou už v roce záchytu Y0",
      },
      {
        name: "with_pump_and_cgm_y0",
        type: "integer",
        nullable: true,
        descriptionCs: "Nově zachycené děti s pumpou + rtCGM (proxy AID) už v roce záchytu Y0",
      },
      {
        name: "pct_sensor_y0",
        type: "number",
        nullable: true,
        descriptionCs: "Podíl se senzorem v roce prvního záznamu Y0 (%, jmenovatel new_patients)",
      },
      {
        name: "pct_cgm_y0",
        type: "number",
        nullable: true,
        descriptionCs: "Podíl s rtCGM v roce prvního záznamu Y0 (%, jmenovatel new_patients)",
      },
      {
        name: "pct_pump_y0",
        type: "number",
        nullable: true,
        descriptionCs: "Podíl s pumpou v roce prvního záznamu Y0 (%, jmenovatel new_patients)",
      },
      {
        name: "pct_pump_and_cgm_y0",
        type: "number",
        nullable: true,
        descriptionCs: "Podíl s pumpou + rtCGM (proxy AID) v roce Y0 (%, jmenovatel new_patients)",
      },
      {
        name: "observed_y1",
        type: "integer",
        nullable: true,
        missingSemantics: "sdc_under_5_or_not_yet_observable",
        descriptionCs: "Počet dětí z daného ročníku sledovaných v NDR v následujícím roce Y+1",
      },
      {
        name: "pct_sensor_y1",
        type: "number",
        nullable: true,
        missingSemantics: "sdc_under_5_or_not_yet_observable",
        descriptionCs:
          "Podíl se senzorem v následujícím roce Y+1 (%, podmíněný jmenovatel observed_y1)",
      },
      {
        name: "pct_pump_y1",
        type: "number",
        nullable: true,
        missingSemantics: "sdc_under_5_or_not_yet_observable",
        descriptionCs:
          "Podíl s pumpou v následujícím roce Y+1 (%, podmíněný jmenovatel observed_y1)",
      },
      {
        name: "pct_pump_and_cgm_y1",
        type: "number",
        nullable: true,
        missingSemantics: "sdc_under_5_or_not_yet_observable",
        descriptionCs:
          "Podíl s pumpou + rtCGM (proxy AID) v následujícím roce Y+1 (%, podmíněný jmenovatel observed_y1)",
      },
    ],
  },
  {
    name: "t1d-ndr-onset-rates-by-age-sex",
    excelSheetName: "1.16 Nove pripady 100k",
    titleCs:
      "ÚZIS NDR + ČSÚ OBY02D: Roční počty nových případů čistě na inzulinu a zástupná míra na 100 000 obyvatel podle věku a pohlaví (2015–2024)",
    titleEn:
      "UZIS NDR + CZSO OBY02D: Annual Newly Recorded Insulin-Only Cases & Proxy Rates per 100,000 Inhabitants by Age Band and Sex (2015–2024)",
    descriptionCs:
      "Roční celostátní počty nově zachycených osob čistě na inzulinu (po 5letém očistném okně 2010–2014) a zástupné míry incidence na 100 000 obyvatel ČR s 95% Byarovými intervaly spolehlivosti pro 12 pětiletých věkových pásem (0–4 až 55–59 let) a pohlaví (all, male, female) v letech 2015–2024.",
    methodologyNoteCs:
      "Čitatel pochází z ÚZIS NDR (NR-18-01, věk k 31. 12. v roce prvního záznamu Y0 po 5letém washout okně 2010–2014); jmenovatel je střední stav obyvatel ČR k 1. 7. daného roku z ČSÚ DataStat OBY02D (IndicatorType 9379, území CZ) pro shodný rok, pětileté věkové pásmo a pohlaví (od roku 2021 navazuje ČSÚ na sčítání lidu 2021). Sloupec new_patients_y0 uvádí počet nových případů v roce Y0 (u žen 20–39 let zahrnuje přechodný těhotenský diabetes); persistent_y0_y1 vyžaduje čistě inzulinovou léčbu i v roce Y+1. Jde o zástupnou míru incidence podle léčby (srov. klinický registr PMC9538386), nikoliv laboratorně potvrzený registr T1D. OCHRANA SOUKROMÍ (< 5 SDC): skrývá počty 1–4, rozdíly y0 - persistent v 1–4, zbytkové neznámé pohlaví v 1–4, párově obě pohlaví i doplňkovou sekundární ochranu přes 10leté okno proti dopočtu z t1d-ndr-onset-by-age.",
    sourceIds: ["uzis-nr-18-01", "csu-oby02d"],
    primaryKey: ["year", "age_band", "sex"],
    fields: [
      {
        name: "year",
        type: "integer",
        unit: "calendar_year",
        descriptionCs:
          "Kalendářní rok prvního záznamu v NDR i rok jmenovatele ČSÚ OBY02D (2015–2024)",
      },
      {
        name: "age_band",
        type: "string",
        descriptionCs:
          "5leté věkové pásmo (0-4 až 55-59 let; věk k 31. 12. v NDR, k 1. 7. v ČSÚ OBY02D)",
      },
      {
        name: "sex",
        type: "string",
        descriptionCs: "Pohlaví (all = celkem, male = muži, female = ženy)",
      },
      {
        name: "suppression_flag",
        type: "string",
        descriptionCs:
          "Neprůhledný příznak ochrany malých buněk (< 5): none = bez potlačení, partial = skryto persistent_y0_y1 a odvozená míra, primary = skryty oba počty i míry",
      },
      {
        name: "csu_pop_midyear",
        type: "integer",
        unit: "inhabitants",
        descriptionCs:
          "Jmenovatel: střední stav obyvatel ČR k 1. 7. daného roku (year) pro dané věkové pásmo a pohlaví podle ČSÚ OBY02D (IndicatorType 9379)",
      },
      {
        name: "new_patients_y0",
        type: "integer",
        nullable: true,
        unit: "unique_patients",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Počet nových případů čistě na inzulinu v roce Y0 (po 5letém washoutu 2010–2014; u žen 20–39 let vč. GDM; prázdné při < 5 SDC)",
      },
      {
        name: "rate_y0_per_100k",
        type: "number",
        nullable: true,
        unit: "per_100k_inhabitants",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Zástupná míra nových případů Y0 na 100 000 obyvatel ČR téhož roku, věkového pásma a pohlaví (jmenovatel csu_pop_midyear z ČSÚ OBY02D k 1. 7.)",
      },
      {
        name: "rate_y0_ci_low",
        type: "number",
        nullable: true,
        unit: "per_100k_inhabitants",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Dolní mez 95% Byarova Poissonova CI míry Y0 na 100 000 obyvatel",
      },
      {
        name: "rate_y0_ci_high",
        type: "number",
        nullable: true,
        unit: "per_100k_inhabitants",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Horní mez 95% Byarova Poissonova CI míry Y0 na 100 000 obyvatel",
      },
      {
        name: "persistent_y0_y1",
        type: "integer",
        nullable: true,
        unit: "unique_patients",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Počet přetrvávajících nových případů čistě na inzulinu v Y0 i Y+1 (filtruje přechodný GDM; prázdné při < 5 SDC nebo doplňkové ochraně)",
      },
      {
        name: "rate_persistent_per_100k",
        type: "number",
        nullable: true,
        unit: "per_100k_inhabitants",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Zástupná míra přetrvávajících nových případů (Y0 + Y+1) na 100 000 obyvatel ČR téhož roku, věkového pásma a pohlaví (jmenovatel csu_pop_midyear z ČSÚ OBY02D k 1. 7.)",
      },
      {
        name: "rate_persistent_ci_low",
        type: "number",
        nullable: true,
        unit: "per_100k_inhabitants",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Dolní mez 95% Byarova Poissonova CI přetrvávající míry na 100 000 obyvatel",
      },
      {
        name: "rate_persistent_ci_high",
        type: "number",
        nullable: true,
        unit: "per_100k_inhabitants",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Horní mez 95% Byarova Poissonova CI přetrvávající míry na 100 000 obyvatel",
      },
    ],
  },
  {
    name: "t1d-ndr-adjunct-therapy",
    excelSheetName: "1.17 Pridatna lecba",
    titleCs:
      "ÚZIS NDR NR-18-01: Přídatná neinzulinová léčba (metformin, SGLT2i, GLP-1 RA) u původně čistě inzulinových pacientů (2015–2025)",
    titleEn:
      "UZIS NDR NR-18-01: Add-on Non-Insulin Therapy (Metformin, SGLT2i, GLP-1 RA) Among Initially Insulin-Only Patients (2015–2025)",
    descriptionCs:
      "Longitudinální roční rozpad pacientů aktivně léčených inzulinem v letech 2015–2025, kteří do registru vstoupili čistě na inzulinu (inzulin do 1 roku od prvního záznamu a bez neinzulinových antidiabetik v roce zahájení inzulinu ani dříve), a v daném roce k inzulinu užívají přídatné neinzulinové antidiabetikum: metformin, SGLT2i, GLP-1 RA nebo jiná A10B podle věkového pásma (all, 0-19, 20-39, 40-59, 60+).",
    methodologyNoteCs:
      "Výchozí kohorta (baseline_insulin_only_patients) v roce Y zahrnuje pacienty v NR-18-01 na inzulinu v roce Y, kteří zahájili léčbu čistě inzulinem do 1 roku od prvního záznamu v registru bez předchozí či souběžné neinzulinové léčby v roce zahájení. Klasifikace přídatných lékových tříd zahrnuje i starší kódy WHO ATC před rokem 2017 (SGLT2i: A10BK* a A10BX09/11/12; GLP-1 RA: A10BJ*, fixní kombinace A10AE5*, A10BX04/07/10 a duální GIP/GLP-1 A10BX16; metformin: A10BA* a metforminové fixní kombinace A10BD* včetně A10BD15/16/20/23 počítaných do metforminu i SGLT2i). Třídy se mohou překrývat (pacient může mít současně metformin i SGLT2i), takže jejich součet může převýšit with_any_adjunct. KLÍČOVÉ OMEZENÍ: registr nerozlišuje T1D a T2D; ve věkových pásmech 40–59 a 60+ zahrnuje kohorta i pacienty s T2D zahájeným inzulinem (nejčistší signál přídatné léčby u T1D je v pásmech 0–19 a 20–39 let). OCHRANA SOUKROMÍ (< 5 SDC): skrývá buňky 1–4, rozdíly 1–4 a provádí doplňkovou sekundární ochranu přes věková pásma proti součtu all.",
    sourceIds: ["uzis-nr-18-01"],
    primaryKey: ["year", "age_band"],
    fields: [
      {
        name: "year",
        type: "integer",
        unit: "calendar_year",
        descriptionCs: "Kalendářní rok sledování (2015–2025)",
      },
      {
        name: "age_band",
        type: "string",
        descriptionCs:
          "Věkové pásmo pacienta v daném roce k 31. 12. (all, 0-19, 20-39, 40-59, 60+)",
      },
      {
        name: "suppression_flag",
        type: "string",
        descriptionCs: "Příznak ochrany malých buněk (< 5 SDC: none, partial, primary, secondary)",
      },
      {
        name: "baseline_insulin_only_patients",
        type: "integer",
        nullable: true,
        unit: "unique_patients",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Unikátní pacienti na inzulinu v roce Y, kteří v NDR začali čistě na inzulinu bez předchozích neinzulinových antidiabetik",
      },
      {
        name: "with_any_adjunct",
        type: "integer",
        nullable: true,
        unit: "unique_patients",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Počet pacientů z výchozí kohorty s alespoň jedním přídatným neinzulinovým antidiabetikem (A10B* nebo A10AE5*) v roce Y",
      },
      {
        name: "with_metformin",
        type: "integer",
        nullable: true,
        unit: "unique_patients",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Pacienti s přídatným metforminem (A10BA* nebo metforminová fixní kombinace A10BD*)",
      },
      {
        name: "with_sglt2",
        type: "integer",
        nullable: true,
        unit: "unique_patients",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Pacienti s přídatným inhibitorem SGLT2 (A10BK*, A10BD15/16/20/23 nebo před-2017 A10BX09/11/12)",
      },
      {
        name: "with_glp1",
        type: "integer",
        nullable: true,
        unit: "unique_patients",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Pacienti s přídatným GLP-1 RA či duálním GIP/GLP-1 (A10BJ*, A10AE5*, před-2017 A10BX04/07/10, A10BX16)",
      },
      {
        name: "with_other_non_insulin",
        type: "integer",
        nullable: true,
        unit: "unique_patients",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Pacienti s jiným neinzulinovým antidiabetikem (např. sulfonylurea A10BB*, DPP-4i A10BH*, pioglitazon A10BG*)",
      },
      {
        name: "pct_any_adjunct",
        type: "number",
        nullable: true,
        unit: "%",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Podíl výchozí kohorty s jakoukoli přídatnou neinzulinovou léčbou (%)",
      },
      {
        name: "pct_metformin",
        type: "number",
        nullable: true,
        unit: "%",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Podíl výchozí kohorty s přídatným metforminem (%)",
      },
      {
        name: "pct_sglt2",
        type: "number",
        nullable: true,
        unit: "%",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Podíl výchozí kohorty s přídatným inhibitorem SGLT2 (%)",
      },
      {
        name: "pct_glp1",
        type: "number",
        nullable: true,
        unit: "%",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Podíl výchozí kohorty s přídatným GLP-1 RA / GIP-GLP-1 (%)",
      },
    ],
  },
  {
    name: "t1d-ndr-mortality-smr",
    excelSheetName: "1.18 Nadumrtnost SMR",
    titleCs:
      "ÚZIS NDR + ČSÚ OBY04BCR: Věkově a pohlavně standardizovaný poměr úmrtnosti (SMR) přísné kohorty jen na inzulinu (2015–2025)",
    titleEn:
      "UZIS NDR + CZSO OBY04BCR: Age- & Sex-Standardized Mortality Ratio (SMR) of the Strict Insulin-Only Cohort (2015–2025)",
    descriptionCs:
      "Roční celková úmrtnost přísné kohorty jen na inzulinu v NR-18-01 (bez neinzulinových antidiabetik od roku 2010, start inzulinu do 1 roku, prior_history_years >= 5) porovnaná s očekávanými úmrtími podle oficiálních úmrtnostních tabulek ČSÚ OBY04BCR (roční pravděpodobnost úmrtí qx pro jednoleté věky 0–84 let a Px-vážený průměr 85+ podle pohlaví) jako poměr SMR = O/E s 95% Byarovými Poissonovými CI pro pásma all, 0-39, 40-59 a 60+ a pohlaví.",
    methodologyNoteCs:
      "Nepřímá standardizace (SMR = observed_deaths / expected_deaths): pro každou osobu v přísné kohortě jen na inzulinu (se známým jednoletým věkem či 85+ a pohlavím 1/2) se přičítá roční pravděpodobnost úmrtí qx (IndicatorType 5500UT) z úmrtnostních tabulek ČSÚ OBY04BCR pro týž rok, věk a pohlaví (u 85+ váženo populací Px 9379UT). DVĚ ZKRESLENÍ OPAČNÝM SMĚREM: observed_deaths vychází z příznaku rok_umrti === rok v NR-18-01, který zachycuje jen zemřelé se záznamem v registru v samotném roce úmrtí (o 4,3–7,0 % méně než celková úmrtnost NR-18-02), což SMR snižuje. Přísná kohorta se ale vymezuje za celé období 2010–2025: kdo zemřel, už nemůže být později vyřazen kvůli neinzulinovému antidiabetiku, kdežto přeživší ano, což SMR zvyšuje, nejvíc v prvních letech. Roky proto nesrovnávejte jako trend. Na rozdíl od prvotní příčiny smrti E10 (NR-06-34) jde o celkovou úmrtnost ze všech příčin (vč. kardiovaskulárních). Ve věku 60+ kohorta obsahuje i starší pacienty s inzulinovaným T2D (čistší odhad T1D poskytuje pásmo 0–39 a 40–59 let). OCHRANA SOUKROMÍ (< 5 SDC): skrývá buňky 1–4 u observed_deaths i patients, rozdíly 1–4, párově obě pohlaví i sekundární věkové pásmo proti součtu all.",
    sourceIds: ["uzis-nr-18-01", "csu-oby04bcr"],
    primaryKey: ["year", "age_band", "sex"],
    fields: [
      {
        name: "year",
        type: "integer",
        unit: "calendar_year",
        descriptionCs: "Kalendářní rok sledování (2015–2025)",
      },
      {
        name: "age_band",
        type: "string",
        descriptionCs: "Věkové pásmo k 31. 12. (all, 0-39, 40-59, 60+)",
      },
      { name: "sex", type: "string", descriptionCs: "Pohlaví (all, male, female)" },
      {
        name: "suppression_flag",
        type: "string",
        descriptionCs: "Příznak ochrany malých buněk (< 5 SDC: none, partial, primary)",
      },
      {
        name: "prior_history_years",
        type: "integer",
        unit: "years",
        descriptionCs:
          "Počet předchozích let lékové historie v NR-18-01 před rokem Y (>= 5 od roku 2015)",
      },
      {
        name: "patients",
        type: "integer",
        nullable: true,
        unit: "unique_patients",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Počet osob v přísné kohortě jen na inzulinu se známým věkem a pohlavím spárovaným s ČSÚ OBY04BCR",
      },
      {
        name: "observed_deaths",
        type: "integer",
        nullable: true,
        unit: "unique_patients",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Pozorovaný počet úmrtí ze všech příčin v daném roce (rok_umrti === rok v NR-18-01; o 4,3–7,0 % méně než NR-18-02)",
      },
      {
        name: "expected_deaths",
        type: "number",
        nullable: true,
        unit: "expected_deaths",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Očekávaný počet úmrtí při úmrtnosti obecné populace ČR stejného věku, pohlaví a roku (součet qx z ČSÚ OBY04BCR)",
      },
      {
        name: "smr",
        type: "number",
        nullable: true,
        unit: "ratio",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Standardizovaný poměr úmrtnosti SMR = observed_deaths / expected_deaths (1,00 = úroveň obecné populace ČR)",
      },
      {
        name: "smr_ci_low",
        type: "number",
        nullable: true,
        unit: "ratio",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Dolní mez 95% Byarova Poissonova intervalu spolehlivosti pro SMR",
      },
      {
        name: "smr_ci_high",
        type: "number",
        nullable: true,
        unit: "ratio",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Horní mez 95% Byarova Poissonova intervalu spolehlivosti pro SMR",
      },
    ],
  },
  {
    name: "t1d-ndr-strict-insulin-only",
    excelSheetName: "1.12 Prisna kohorta inzulin",
    titleCs:
      "ÚZIS NDR NR-18-01: Přísná kohorta jen na inzulinu podle věku a pohlaví (odhad diabetu 1. typu z historie léčby, 2010–2025)",
    titleEn:
      "UZIS NDR NR-18-01: Strict Insulin-Only Cohort by Age Band & Sex (Type 1 Diabetes Estimate from Therapy History, 2010–2025)",
    descriptionCs:
      "Počet osob v Národním diabetologickém registru, které mají v daném roce vykázaný jen inzulin (ATC A10A bez A10B a bez fixních kombinací A10AE5*), v žádném roce souboru nemají vykázané neinzulinové antidiabetikum a inzulin dostaly nejpozději rok po prvním záznamu. Rozpad na 4 věková pásma (0–19, 20–39, 40–59, 60+) a pohlaví, vždy se součtovým řádkem all. Pro srovnání obsahuje i širší kohortu jen na inzulinu (insulin_only_patients) a všechny osoby s diabetem v daném roce (all_dm_patients).",
    methodologyNoteCs:
      "Registr nerozlišuje diabetes 1. a 2. typu, proto jde o odhad z historie léčby, ne o diagnózu. Podmínky pro rok Y: (1) v roce Y jen inzulin, tedy aspoň jeden kód A10A a žádný kód A10B ani A10AE5* (fixní kombinace inzulinu s GLP-1, léčba diabetu 2. typu); (2) žádné neinzulinové antidiabetikum v žádném roce od 2010 do posledního roku souboru, takže se s každým vydáním přepočítávají i starší roky; (3) první rok s inzulinem je nejvýše o 1 rok později než první záznam v registru. Věk je věk k 31. 12. daného roku, pohlaví je pohlaví uvedené v záznamu daného roku. Kohorta nezachytí lidi s diabetem 1. typu, kteří k inzulinu brali nebo berou další lék (LADA, metformin, SGLT2, GLP-1): v roce 2025 mimo ni zůstává 17,2 % lidí s inzulinovou pumpou a inzulinem (1 963 z 11 402; u 0–19 jen 2,8 %, u 20–39 15,8 %, u 40–59 25,4 %, u 60+ 34,4 %). Naopak zahrnuje jednorázový těhotenský diabetes na inzulinu v posledním roce (odhadem 300 až 370 žen v roce 2025; z ročníku 2024 zmizelo v dalším roce 63,7 % nově zachycených žen 15–49 let oproti 14,8 % mužů) a část neinzulinově neevidovaných případů 60+ (2 759 osob s prvním záznamem od roku 2011 má jen 1,7 % pump; 7 626 osob vstoupilo už v roce 2010 bez předchozí lékové historie). Obě chyby působí opačným směrem a celostátně se částečně vyrovnávají. Roky blízko roku 2010 jsou nadsazené (sloupec prior_history_years): pokles 2010–2023 je artefakt délky historie, ne úbytek prevalence. Hodnoty 1–4, rozdíly 1–4 mezi vnořenými počty a buňky, které by šly dopočítat z věkových pásem nebo pohlaví, jsou skryté (< 5 SDC).",
    sourceIds: ["uzis-nr-18-01"],
    primaryKey: ["year", "age_band", "sex"],
    fields: [
      { name: "year", type: "integer", descriptionCs: "Kalendářní rok (2010–2025)" },
      {
        name: "age_band",
        type: "string",
        descriptionCs:
          "Věkové pásmo podle věku k 31. 12. (all = všechny věky, 0-19, 20-39, 40-59, 60+)",
      },
      {
        name: "sex",
        type: "string",
        descriptionCs: "Pohlaví (all = celkem, male = muži, female = ženy)",
      },
      {
        name: "suppression_flag",
        type: "string",
        descriptionCs:
          "Příznak ochrany malých buněk (< 5): none = bez potlačení, partial = skrytý srovnávací počet nebo podíl, primary = skrytý počet přísné kohorty",
      },
      {
        name: "patients",
        type: "integer",
        nullable: true,
        unit: "unique_patients",
        descriptionCs:
          "Osoby v přísné kohortě: v daném roce jen inzulin, v žádném roce souboru neinzulinové antidiabetikum a inzulin nejpozději rok po prvním záznamu",
      },
      {
        name: "all_dm_patients",
        type: "integer",
        nullable: true,
        unit: "unique_patients",
        descriptionCs:
          "Všechny osoby se záznamem v NDR v daném roce, věkovém pásmu a pohlaví (jmenovatel podílu)",
      },
      {
        name: "share_of_all_dm_pct",
        type: "number",
        nullable: true,
        unit: "%",
        descriptionCs:
          "Podíl přísné kohorty ze všech osob se záznamem v NDR ve stejném roce, věkovém pásmu a pohlaví (%, patients / all_dm_patients)",
      },
      {
        name: "insulin_only_patients",
        type: "integer",
        nullable: true,
        unit: "unique_patients",
        descriptionCs:
          "Širší kohorta pro srovnání: osoby, které mají v daném roce jen inzulin, bez ohledu na ostatní roky (pro all/all shodné s kohortou insulin_only_all v t1d-ndr-trends)",
      },
      {
        name: "prior_history_years",
        type: "integer",
        unit: "years",
        descriptionCs:
          "Počet let registru před daným rokem (2010 = 0). Při krátké historii projde podmínkami i část lidí, kteří neinzulinový lék brali před rokem 2010, proto jsou první roky nadsazené",
      },
    ],
  },
  {
    name: "t1d-ndr-trends-by-sex",
    excelSheetName: "1.13 NDR trendy pohlavi",
    titleCs: "ÚZIS NDR NR-18-01: Vývoj využívání CGM/FGM a pump podle pohlaví (2010–2025)",
    titleEn: "UZIS NDR NR-18-01: CGM/FGM & Insulin Pump Adoption Trends by Sex (2010–2025)",
    descriptionCs:
      "Tabulka t1d-ndr-trends rozdělená na ženy a muže, se stejnými kohortami a sloupci. Řádky sex = all se přesně shodují s t1d-ndr-trends a u každého zveřejněného počtu platí ženy + muži = all.",
    methodologyNoteCs:
      "Pohlaví je pohlaví uvedené v záznamu daného roku; záznam bez pohlaví v datech není. Kohorty jsou odhad z historie léčby, ne diagnóza: insulin_only_0_39 a insulin_only_all zahrnují u žen i část těhotenského diabetu léčeného inzulinem a insulin_only_all u lidí nad 60 let i jiné typy diabetu na inzulinu. Rozdíl žen a mužů v těchto kohortách proto není jen rozdíl ve výskytu diabetu 1. typu. Hodnoty 1–4, jejich doplňky do celku, rozdíly 1–4 mezi vnořenými kohortami a buňky, které by šly dopočítat z jiných tabulek NDR (kraje, okresy, věková pásma, přísná kohorta), jsou skryté (< 5 SDC). Když je skrytá buňka jednoho pohlaví, je skrytá i buňka druhého, aby ji nešlo dopočítat z řádku all.",
    sourceIds: ["uzis-nr-18-01"],
    primaryKey: ["year", "cohort", "sex"],
    foreignKeys: [
      {
        fields: ["year", "cohort"],
        reference: { resource: "t1d-ndr-trends", fields: ["year", "cohort"] },
      },
    ],
    fields: [
      { name: "year", type: "integer", descriptionCs: "Hodnocený rok (2010–2025)" },
      {
        name: "cohort",
        type: "string",
        descriptionCs:
          "Kohorta (youth_0_19_insulin_only, youth_0_19, insulin_only_0_39, insulin_only_all, all_dm)",
      },
      {
        name: "sex",
        type: "string",
        descriptionCs: "Pohlaví (all = celkem, male = muži, female = ženy)",
      },
      {
        name: "suppression_flag",
        type: "string",
        descriptionCs:
          "Příznak ochrany malých buněk (< 5): none = bez potlačení, partial = skrytá aspoň jedna metrika, primary = skrytý celý řádek; příznak záměrně nerozlišuje primární a sekundární ochranu",
      },
      {
        name: "patients",
        type: "integer",
        nullable: true,
        descriptionCs: "Unikátní pacienti v daném roce, kohortě a pohlaví (jmenovatel podílů)",
      },
      {
        name: "with_insulin",
        type: "integer",
        nullable: true,
        descriptionCs: "Pacienti s vykázaným inzulinem (ATC A10A)",
      },
      {
        name: "with_pump",
        type: "integer",
        nullable: true,
        descriptionCs: "Pacienti s inzulinovou pumpou / sety (DM_prostredky_IP)",
      },
      {
        name: "with_cgm",
        type: "integer",
        nullable: true,
        descriptionCs: "Pacienti s CGM (DM_prostredky_CGM)",
      },
      {
        name: "with_fgm",
        type: "integer",
        nullable: true,
        descriptionCs: "Pacienti s FGM (DM_prostredky_FGM)",
      },
      {
        name: "with_any_sensor",
        type: "integer",
        nullable: true,
        descriptionCs: "Pacienti s jakýmkoliv senzorem CGM nebo FGM",
      },
      {
        name: "deaths_in_year",
        type: "integer",
        nullable: true,
        descriptionCs:
          "Úmrtí v daném roce bez ohledu na příčinu. Počítá jen pacienty se záznamem v registru v roce úmrtí, proto je o něco nižší než celková úmrtnost ÚZIS NR-18-02, která zahrnuje i zemřelé léčené jen v předchozím roce.",
      },
      {
        name: "pct_pump",
        type: "number",
        nullable: true,
        unit: "%",
        descriptionCs: "Podíl pacientů s inzulinovou pumpou (%, jmenovatel patients)",
      },
      {
        name: "pct_any_sensor",
        type: "number",
        nullable: true,
        unit: "%",
        descriptionCs: "Podíl pacientů se senzorem CGM/FGM (%, jmenovatel patients)",
      },
    ],
  },
  {
    name: "t1d-ndr-by-region-sex",
    excelSheetName: "1.14 NDR kraje pohlavi",
    titleCs: "ÚZIS NDR NR-18-01: Krajské využívání CGM/FGM a pump podle pohlaví (2010–2025)",
    titleEn: "UZIS NDR NR-18-01: Regional CGM/FGM & Insulin Pump Adoption by Sex (2010–2025)",
    descriptionCs:
      "Tabulka t1d-ndr-by-region rozdělená na ženy a muže: 14 krajů bydliště a CZ099, 4 kohorty. Řádky sex = all se přesně shodují s t1d-ndr-by-region.",
    methodologyNoteCs:
      "Kraj je kraj bydliště pacienta (CZ010–CZ080; CZ099 = neuvedeno), pohlaví je pohlaví uvedené v záznamu daného roku. Po rozdělení na pohlaví bývají počty v menších krajích a kohortách malé, proto je zde skrytých buněk víc než v t1d-ndr-by-region a součet krajů jednoho pohlaví často nejde sečíst. Ochrana malých buněk a výhrady ke kohortám jako v t1d-ndr-trends-by-sex. Intervaly spolehlivosti se počítají jen ze zveřejněných počtů.",
    sourceIds: ["uzis-nr-18-01"],
    primaryKey: ["year", "region_code", "cohort", "sex"],
    foreignKeys: [
      {
        fields: ["year", "region_code", "cohort"],
        reference: {
          resource: "t1d-ndr-by-region",
          fields: ["year", "region_code", "cohort"],
        },
      },
    ],
    fields: [
      { name: "year", type: "integer", descriptionCs: "Hodnocený rok (2010–2025)" },
      { name: "region_code", type: "string", descriptionCs: "NUTS-3 kód kraje bydliště" },
      { name: "region_name", type: "string", descriptionCs: "Název kraje" },
      {
        name: "cohort",
        type: "string",
        descriptionCs:
          "Kohorta (youth_0_19_insulin_only, youth_0_19, insulin_only_0_39, insulin_only_all)",
      },
      {
        name: "sex",
        type: "string",
        descriptionCs: "Pohlaví (all = celkem, male = muži, female = ženy)",
      },
      {
        name: "suppression_flag",
        type: "string",
        descriptionCs:
          "Příznak ochrany malých buněk (< 5): none = bez potlačení, partial = skrytá aspoň jedna metrika, primary = skrytý celý řádek; příznak záměrně nerozlišuje primární a sekundární ochranu",
      },
      {
        name: "patients",
        type: "integer",
        nullable: true,
        descriptionCs: "Počet pacientů v kraji, kohortě a pohlaví (jmenovatel podílů)",
      },
      { name: "with_pump", type: "integer", nullable: true, descriptionCs: "Pacienti s pumpou" },
      { name: "with_cgm", type: "integer", nullable: true, descriptionCs: "Pacienti s CGM" },
      { name: "with_fgm", type: "integer", nullable: true, descriptionCs: "Pacienti s FGM" },
      {
        name: "with_any_sensor",
        type: "integer",
        nullable: true,
        descriptionCs: "Pacienti s CGM nebo FGM",
      },
      {
        name: "pct_pump",
        type: "number",
        nullable: true,
        unit: "%",
        descriptionCs: "Podíl pacientů s pumpou (%, jmenovatel patients)",
      },
      {
        name: "pct_any_sensor",
        type: "number",
        nullable: true,
        unit: "%",
        descriptionCs: "Podíl pacientů se senzorem (%, jmenovatel patients)",
      },
      {
        name: "pct_pump_ci_low",
        type: "number",
        nullable: true,
        unit: "%",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Dolní mez 95% Wilsonova intervalu spolehlivosti pro podíl pump (%)",
      },
      {
        name: "pct_pump_ci_high",
        type: "number",
        nullable: true,
        unit: "%",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Horní mez 95% Wilsonova intervalu spolehlivosti pro podíl pump (%)",
      },
      {
        name: "cgm_share_ci_low",
        type: "number",
        nullable: true,
        unit: "%",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Dolní mez 95% Wilsonova intervalu spolehlivosti pro podíl libovolného senzoru pct_any_sensor (rtCGM + FGM dohromady, %)",
      },
      {
        name: "cgm_share_ci_high",
        type: "number",
        nullable: true,
        unit: "%",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Horní mez 95% Wilsonova intervalu spolehlivosti pro podíl libovolného senzoru pct_any_sensor (rtCGM + FGM dohromady, %)",
      },
    ],
  },
  {
    name: "t1d-ndr-onset-adoption-by-sex",
    excelSheetName: "1.15 1. rok zachytu pohlavi",
    titleCs:
      "ÚZIS NDR NR-18-01: Nasazení senzoru a pumpy v roce prvního záznamu u dívek a chlapců 0–19 let (2013–2025)",
    titleEn:
      "UZIS NDR NR-18-01: Sensor & Pump Adoption in Year of First NDR Record by Sex (Youth 0–19, 2013–2025)",
    descriptionCs:
      "Tabulka t1d-ndr-onset-adoption rozdělená na dívky a chlapce: nově zachycené děti a dospívající 0–19 let čistě na inzulinu a podíl se senzorem, rtCGM, pumpou a pumpou + rtCGM (proxy AID) v roce prvního záznamu (Y0) a v následujícím roce (Y+1). Řádky sex = all se přesně shodují s t1d-ndr-onset-adoption.",
    methodologyNoteCs:
      "Pohlaví je pohlaví uvedené v záznamu roku Y0. Ročník nově zachycených dětí má jen několik set osob, takže po rozdělení na pohlaví bývají malé hlavně počty s pumpou nebo pumpou + rtCGM v roce Y0; takové buňky jsou skryté u obou pohlaví. Pro poslední rok (2025) jsou sloupce Y+1 prázdné i v řádku all, protože navazující rok 2026 ještě není uzavřen; nejde o potlačení. Rok 2022 (n = 754) pravděpodobně zahrnuje i děti, které v tom roce nově vstoupily do českého veřejného zdravotního pojištění; registr důvod ani státní příslušnost neuvádí, z dat to ověřit nejde. Ochrana malých buněk jako v t1d-ndr-trends-by-sex.",
    sourceIds: ["uzis-nr-18-01"],
    primaryKey: ["year", "sex"],
    foreignKeys: [
      {
        fields: ["year"],
        reference: { resource: "t1d-ndr-onset-adoption", fields: ["year"] },
      },
    ],
    fields: [
      { name: "year", type: "integer", descriptionCs: "Rok prvního výskytu v NDR (2013–2025)" },
      {
        name: "sex",
        type: "string",
        descriptionCs: "Pohlaví (all = celkem, male = chlapci, female = dívky)",
      },
      {
        name: "suppression_flag",
        type: "string",
        descriptionCs:
          "Příznak ochrany malých buněk (< 5): none = bez potlačení, partial = skrytá aspoň jedna metrika, primary = skrytý celý řádek; příznak záměrně nerozlišuje primární a sekundární ochranu",
      },
      {
        name: "new_patients",
        type: "integer",
        nullable: true,
        descriptionCs:
          "Nově zachycené děti 0–19 let čistě na inzulinu v roce Y0, po 3letém očistném okně 2010–2012 (jmenovatel podílů Y0)",
      },
      {
        name: "with_sensor_y0",
        type: "integer",
        nullable: true,
        descriptionCs: "Nově zachycené děti s jakýmkoliv senzorem (rtCGM/FGM) už v roce záchytu Y0",
      },
      {
        name: "with_cgm_y0",
        type: "integer",
        nullable: true,
        descriptionCs: "Nově zachycené děti s rtCGM už v roce záchytu Y0",
      },
      {
        name: "with_fgm_y0",
        type: "integer",
        nullable: true,
        descriptionCs: "Nově zachycené děti s FGM už v roce záchytu Y0",
      },
      {
        name: "with_pump_y0",
        type: "integer",
        nullable: true,
        descriptionCs: "Nově zachycené děti s inzulinovou pumpou už v roce záchytu Y0",
      },
      {
        name: "with_pump_and_cgm_y0",
        type: "integer",
        nullable: true,
        descriptionCs: "Nově zachycené děti s pumpou + rtCGM (proxy AID) už v roce záchytu Y0",
      },
      {
        name: "pct_sensor_y0",
        type: "number",
        nullable: true,
        unit: "%",
        descriptionCs: "Podíl se senzorem v roce Y0 (%, jmenovatel new_patients)",
      },
      {
        name: "pct_cgm_y0",
        type: "number",
        nullable: true,
        unit: "%",
        descriptionCs: "Podíl s rtCGM v roce Y0 (%, jmenovatel new_patients)",
      },
      {
        name: "pct_pump_y0",
        type: "number",
        nullable: true,
        unit: "%",
        descriptionCs: "Podíl s pumpou v roce Y0 (%, jmenovatel new_patients)",
      },
      {
        name: "pct_pump_and_cgm_y0",
        type: "number",
        nullable: true,
        unit: "%",
        descriptionCs: "Podíl s pumpou + rtCGM (proxy AID) v roce Y0 (%, jmenovatel new_patients)",
      },
      {
        name: "observed_y1",
        type: "integer",
        nullable: true,
        missingSemantics: "sdc_under_5_or_not_yet_observable",
        descriptionCs: "Počet dětí z daného ročníku sledovaných v NDR v následujícím roce Y+1",
      },
      {
        name: "pct_sensor_y1",
        type: "number",
        nullable: true,
        unit: "%",
        missingSemantics: "sdc_under_5_or_not_yet_observable",
        descriptionCs: "Podíl se senzorem v roce Y+1 (%, jmenovatel observed_y1)",
      },
      {
        name: "pct_pump_y1",
        type: "number",
        nullable: true,
        unit: "%",
        missingSemantics: "sdc_under_5_or_not_yet_observable",
        descriptionCs: "Podíl s pumpou v roce Y+1 (%, jmenovatel observed_y1)",
      },
      {
        name: "pct_pump_and_cgm_y1",
        type: "number",
        nullable: true,
        unit: "%",
        missingSemantics: "sdc_under_5_or_not_yet_observable",
        descriptionCs: "Podíl s pumpou + rtCGM (proxy AID) v roce Y+1 (%, jmenovatel observed_y1)",
      },
    ],
  },
  {
    name: "t1d-hospitalizations-e10",
    excelSheetName: "2.1 Hosp E10 31 let",
    titleCs: "ÚZIS NRHOSP NR-05-01: Vývoj hospitalizací pro hlavní dg. E10 (1994–2024, 31 ročníků)",
    titleEn:
      "UZIS NRHOSP NR-05-01: Hospitalization Cases for Primary ICD-10 E10 (1994–2024, 31 Years)",
    descriptionCs:
      "Počty hospitalizačních případů v ČR s hlavní diagnózou E10 od roku 1994, rozdělené podle pohlaví (s ochranou < 5), na neodkladná (akutní) vs. plánovaná přijetí, mládež 0–19 let, operace a úmrtí.",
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
    excelSheetName: "2.3 Hosp kraje",
    titleCs: "ÚZIS NRHOSP NR-05-01: Hospitalizace E10 podle krajů ČR (2010–2024)",
    titleEn: "UZIS NRHOSP NR-05-01: E10 Hospitalizations by Czech Region (2010–2024)",
    descriptionCs:
      "Roční počty hospitalizačních případů s hlavní diagnózou E10 v jednotlivých krajích ČR od roku 2010.",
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
    excelSheetName: "2.4 Hosp vek",
    titleCs: "ÚZIS NRHOSP NR-05-01: Hospitalizace E10 podle 5letých věkových pásem (2015–2024)",
    titleEn: "UZIS NRHOSP NR-05-01: E10 Hospitalizations by 5-Year Age Band (2015–2024)",
    descriptionCs:
      "Hospitalizační případy s hlavní diagnózou E10 rozdělené do 5letých věkových pásem včetně přímého srovnání 15–19 vs. 20–24 let a ostatních typů přijetí/překladů.",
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
    excelSheetName: "2.2 Hosp DKA 4znaky",
    titleCs:
      "ÚZIS NRHZS NR-04-40: Akutní hospitalizace podle 4znakové diagnózy E10.0–E10.9 (2010–2025)",
    titleEn:
      "UZIS NRHZS NR-04-40: Acute Hospitalizations by 4-Character ICD-10 Subcode E10.0–E10.9 (2010–2025)",
    descriptionCs:
      "16letý vývoj akutních hospitalizačních případů s hlavní 4znakovou diagnózou E10.0–E10.9 z NRHZS (metodika CZ-DRG): diabetická ketoacidóza (E10.1 DKA), kóma (E10.0), ledvinné/oční/neurologické/cévní komplikace (E10.2–E10.5) i nekomplikovaná přijetí (E10.9), rozdělené podle 4 věkových pásem, pohlaví a operací.",
    methodologyNoteCs:
      "Jde o počty akutních hospitalizačních případů (nikoliv unikátních osob; neobsahuje následnou/dlouhodobou péči ani samoplátce). Bez vazby na id_pacient neoddělí DKA při prvním záchytu (manifestaci) od opakované DKA u již známého T1D. Všechny malé buňky (1–4), doplňky, sourozenecké pohlaví i sekundární buňky napříč věkovými pásmy a podkódy jsou chráněny pod < 5 SDC.",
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
        descriptionCs: "Neprůhledný příznak ochrany malých buněk (< 5): none, partial, primary",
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
  {
    name: "t1d-hospitalizations-intensive-care",
    excelSheetName: "2.10 Hosp JIP ARO",
    titleCs: "ÚZIS NRIP NR-23-01: Hospitalizace E10 s intenzivní péčí na JIP a ARO (2010–2025)",
    titleEn:
      "UZIS NRIP NR-23-01: E10 Hospitalizations with Intensive Care in ICU and ARO Units (2010–2025)",
    descriptionCs:
      "Kolik hospitalizací s hlavní diagnózou E10 vyžadovalo pobyt na JIP nebo ARO, kolik dnů tam pacienti strávili (z toho JIP, ARO a dětská pracoviště) a průměrný počet dnů na hospitalizaci podle 4 věkových pásem.",
    methodologyNoteCs:
      "Zdroj je Národní registr intenzivní péče (NRIP) ÚZIS, sestava NR-23-01, licence CC BY 4.0. Počítá jen hospitalizace s alespoň 1 dnem na JIP nebo ARO, ne všechny hospitalizace E10 (ty jsou v t1d-hospitalizations-length-of-stay). Jde o hospitalizační případy, ne unikátní osoby. Dny na JIP a ARO zveřejňuji jen za celou republiku; dětská pracoviště (dětská a novorozenecká JIP, dětské ARO) jsou jedno číslo. OCHRANA SOUKROMÍ (< 5 SDC): pravidlo < 5 platí pro případy i dny, protože součet dnů 1–4 prozradí malý počet případů. V roce 2010 je 1 případ s neznámým věkem, proto jsou toho roku skrytá všechna věková pásma.",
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
        descriptionCs: "Neprůhledný příznak ochrany malých buněk (< 5): none, partial, primary",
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
    excelSheetName: "2.11 Hosp delka pobytu",
    titleCs:
      "ÚZIS NRHZS NR-04-09: Akutní hospitalizace E10, ošetřovací dny a délka pobytu podle typu zařízení (2010–2025)",
    titleEn:
      "UZIS NRHZS NR-04-09: Acute E10 Hospitalizations, Bed Days and Length of Stay by Hospital Type (2010–2025)",
    descriptionCs:
      "Akutní hospitalizace s hlavní diagnózou E10, ošetřovací dny na standardním lůžku a na JIP a průměrná délka pobytu, pro všechna zařízení, fakultní nemocnice a ostatní nemocnice, podle 4 věkových pásem.",
    methodologyNoteCs:
      "Zdroj je Národní registr hrazených zdravotních služeb (NRHZS) ÚZIS, sestava NR-04-09, licence CC BY 4.0. Typy zařízení 2 a 3 (nemocnice a ostatní) slučuji do jednoho, aby žádná skupina nebyla malá. Jde o hospitalizační případy, ne unikátní osoby. Počty se liší od t1d-hospitalizations-e10 (NR-05-01), protože registry mají jiné pokrytí; dny na JIP se přesně shodují s NR-23-01. OCHRANA SOUKROMÍ (< 5 SDC): pravidlo < 5 platí pro případy i dny; když je skrytá jedna buňka z trojice všechna = fakultní + ostatní, skrývám i druhou. V roce 2010 je 1 případ s neznámým věkem ve fakultní nemocnici, proto jsou toho roku skrytá věková pásma u všech a fakultních zařízení.",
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
        descriptionCs: "Neprůhledný příznak ochrany malých buněk (< 5): none, partial, primary",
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
    name: "t1d-pregnancy-hospitalizations-o24",
    excelSheetName: "2.8 Hosp tehotenstvi O24",
    titleCs:
      "ÚZIS NRHZS NR-04-40: Akutní hospitalizace v těhotenství podle 4znakové diagnózy O24.0–O24.9 (2010–2025)",
    titleEn:
      "UZIS NRHZS NR-04-40: Acute Pregnancy Diabetes Hospitalizations by 4-Character Subcode O24.0–O24.9 (2010–2025)",
    descriptionCs:
      "16letý vývoj akutních hospitalizačních případů v těhotenství, za porodu a v šestinedělí s hlavní 4znakovou diagnózou O24.0–O24.9 z NRHZS: pregestační diabetes 1. typu (O24.0), pregestační diabetes 2. typu (O24.1), gestační diabetes vzniklý v těhotenství (O24.4) a ostatní podkódy, rozdělené podle věku matky (do 29 let vs. 30+ let) a operačních výkonů.",
    methodologyNoteCs:
      "Otevřený registr rodiček NR-12-16 uvádí pouze binární příznak diabetu bez rozlišení typu; 4znaková sada NR-04-40 odděluje O24.0 od O24.4 na úrovni hospitalizačních případů s hlavní diagnózou O24 (při samotném porodu bývá jako hlavní diagnóza často vykázána porodnická diagnóza O80–O84). Všechny malé buňky (1–4), doplňky, sekundární a holubníkové (pigeonhole) součty i roční podíly v letech se skrytým podkódem jsou chráněny pod < 5 SDC.",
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
        descriptionCs: "Neprůhledný příznak ochrany malých buněk (< 5): none, partial, primary",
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
  {
    name: "t1d-procedures-e10",
    excelSheetName: "2.5 Vykony E10",
    titleCs: "ÚZIS NR-04-77: Zdravotní výkony u hlavní diagnózy E10 (2021–2025)",
    titleEn:
      "UZIS NR-04-77: Reimbursed Healthcare Procedures for Primary Diagnosis E10 (2021–2025)",
    descriptionCs:
      "Klíčové diabetologické výkony odbornosti 103 (19 kódů) a sesterské výkony odbornosti 911 (3 kódy) dle vyhl. č. 134/1998 Sb., 7 VZP-specifických kódů HbA1c a AI screeningu retinopatie (13111–13114, 13117–13119, pouze VZP ČR), 20 výkonů s nejvíce pacienty v daném roce a 4 vždy ponechané rutinní screeningové kódy (81675, 81449, 09543, 01445) u hlavní diagnózy E10.",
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
    excelSheetName: "2.6 Typy E10-P70",
    titleCs:
      "ÚZIS NRHZS + NRHOSP: Srovnání všech typů diabetu v MKN-10 (E10–E14, O24, P70; 2021–2025)",
    titleEn:
      "UZIS NRHZS + NRHOSP: Cross-Register Comparison of All ICD-10 Diabetes Types (E10–E14, O24, P70; 2021–2025)",
    descriptionCs:
      "Roční přehled všech 7 diabetických kategorií MKN-10 (E10 T1D, E11 T2D, E12 podvýživový, E13 jiný určený včetně typu 3c/CFRD/PTDM/části MODY, E14 neurčený, O24 těhotenský a P70 novorozenecký) v ambulantních výkonech (NR-04-77) a hospitalizacích (NR-05-01).",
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
  {
    name: "t1d-regional-rates-esp2013",
    excelSheetName: "1.10 Krajske miry ESP",
    titleCs:
      "ÚZIS + ČSÚ OBY02D: Krajské míry na 100 000 obyvatel a věková standardizace ESP 2013 (2010–2025)",
    titleEn:
      "UZIS + CSU OBY02D: Regional Rates per 100,000 Inhabitants & Direct ESP 2013 Age Standardization (2010–2025)",
    descriptionCs:
      "Přepočty krajských kohort NDR (mládež 0–19 let, 0–39 let a všichni čistě na inzulinu), hospitalizací E10 (NR-05-01) a pracovišť diabetologie (NR-01-06) na 100 000 obyvatel podle středního stavu obyvatelstva ČSÚ OBY02D k 1. 7., včetně přímé věkové standardizace dle European Standard Population 2013 (18 pětiletých pásem) a 95% intervalů spolehlivosti (Byar / Fay-Feuer).",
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
    excelSheetName: "1.11 Okresni miry",
    titleCs:
      "ÚZIS + ČSÚ OBY02D: Okresní míry mládeže 0–19 let a pracovišť na 100 000 obyvatel (77 okresů)",
    titleEn:
      "UZIS + CSU OBY02D: District Rates per 100,000 Inhabitants for Youth 0–19 & Diabetology Sites (77 Districts)",
    descriptionCs:
      "Přepočet okresní čistě inzulinové kohorty NDR (0–19 let i všechny věky) a registrovaných diabetologických pracovišť (NRPZS) na 100 000 obyvatel pro všech 77 okresů ČR (LAU-1, nejnovější ročník) s 95% Byarovými intervaly spolehlivosti a < 5 SDC ochranou.",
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
  {
    name: "t1d-procedures-by-specialty",
    excelSheetName: "2.7 Vykony odbornosti",
    titleCs: "ÚZIS NR-04-78: Výkony u hlavní diagnózy E10 podle lékařských odborností (2021–2025)",
    titleEn:
      "UZIS NR-04-78: Outpatient & Hospital Procedures for Primary ICD-10 E10 by Medical Specialty (2021–2025)",
    descriptionCs:
      "Roční přehled vykázaných výkonů s hlavní diagnózou E10 rozdělený podle 14 ověřených odborností (103 diabetologie, 104 endokrinologie, 301 ambulantní pediatrie, 3F1 lůžková pediatrie, 705 oftalmologie, 801 biochemie aj.).",
    methodologyNoteCs:
      "METODIKA ÚZIS (NR-04-78): Sloupec max_unique_patients_single_code udává maximum unikátních pacientů u jednoho výkonu dané odbornosti (počty pacientů napříč kódy nikdy nesčítejte). Oproti deduplikované sadě NR-04-79 (t1d-patients-by-specialty) zachytí NR-04-79 více osob u klinických ambulantních oborů s více kódy vyšetření (2025: diabetologie 103 53 353 vs. 51 671, interna 101 10 539 vs. 4 575, praktici 001 6 997 vs. 5 679, PLDD 002 563 vs. 189, chirurgie 501 1 900 vs. 1 795, neurologie 209 1 572 vs. 1 425), zatímco u laboratorní a vyžádané péče (801 biochemie 52 687 vs. 18 986, 818 hematologie 12 730 vs. 174) i části konziliárních či lůžkových odborností (705 oční 19 538 vs. 15 484, 301/3F1 pediatrie, 104 endokrinologie, 108 nefrologie, 925 domácí péče) vykazuje nejčetnější kód v NR-04-78 vyšší počet než přímé hlavičky s hlavní E10 v NR-04-79. Odbornost 302 v číselníku MZČR je dětská neurologie, nikoliv dětská diabetologie (dětská diabetologie vykazuje převážně pod 103, 104, 301 a 3F1).",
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
    excelSheetName: "2.9 Pacienti odbornosti",
    titleCs:
      "ÚZIS NR-04-79: Unikátní pacienti s hlavní diagnózou E10 podle lékařských odborností (2010–2025)",
    titleEn:
      "UZIS NR-04-79: Deduplicated Unique Patients with Primary ICD-10 E10 by Medical Specialty (2010–2025)",
    descriptionCs:
      "16letý přehled přesného počtu unikátních pacientů, kterým byla v daném kalendářním roce vykázána hlavní diagnóza E10 v dané smluvní odbornosti (ÚZIS NRHZS NR-04-79: živá sada 2021–2025 + neměnné archivy 2020 a 2010–2019), napříč 30 ověřenými odbornostmi v 6 funkčních skupinách (diabetologie, primární péče, screening komplikací, psychologie/nutrice/gynekologie/klinická farmacie, urgentní a lůžková péče, diagnostika a ošetřovatelská péče).",
    methodologyNoteCs:
      "METODIKA ÚZIS (NR-04-79): Sada NR-04-79 je na straně ÚZIS ČR deduplikována na jednoho pojištěnce v kombinaci (rok, vykazující odbornost, 3znaková hlavní diagnóza E10). Oproti výkonové sadě NR-04-78 (t1d-procedures-by-specialty) zachytí NR-04-79 více unikátních osob u klinických ambulantních oborů s více kódy vyšetření (2025: diabetologie 103 53 353 vs. 51 671, interna 101 10 539 vs. 4 575, praktici 001 6 997 vs. 5 679, PLDD 002 563 vs. 189, chirurgie 501 1 900 vs. 1 795, neurologie 209 1 572 vs. 1 425), kdežto u laboratorních oborů a vyžádané či části konziliární péče (801 biochemie 18 986 vs. 52 687, 818 hematologie 174 vs. 12 730, 705 oční 15 484 vs. 19 538, 301/3F1 pediatrie, 104 endokrinologie, 108 nefrologie) má NR-04-79 nižší počty, protože zahrnuje jen doklady vyúčtované přímo danou odborností s hlavní diagnózou E10. Názvy odborností vycházejí z vyhlášky č. 134/1998 Sb. a číselníku VZP ODBORN; zkrácená upřesnění v závorce (specialty_name_cs), anglické názvy (specialty_name_en) a 6 skupin péče (specialty_group) přiřazuje repozitář. Chybějící kombinace (rok, odbornost) v tabulce znamená buď 0 vykázaných pacientů pod hlavní diagnózou E10 v daném roce, nebo neaktivní/neexistující kód odbornosti v číselníku ODBORN v daném roce (např. 719 od 2021, 006 od 2018, 911 jen 2010–2014). Počty pacientů se nikdy nesmějí sčítat napříč odbornostmi. U dospělých odrážejí počty pod E10 také historický překryv kódování u části inzulinem léčeného diabetu 2. typu (pokles v odb. 103 z 86 033 v roce 2010 na 53 353 v roce 2025 odpovídá zpřesňování kódování E10 vs. E11). Nízký počet pod hlavní dg. E10 u klinické psychologie (901: 26 osob v roce 2025) a samostatných nutričních terapeutů (916: 91 osob v roce 2025) odráží jak úzkou síť těchto pracovišť, tak vykazování psychologické péče pod diagnózami F43/F54 a nutriční péče pod odborností 103. Všechny buňky s 1 až 4 pacienty jsou skryty na null pod < 5 SDC.",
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
          "Český název smluvní odbornosti podle vyhl. č. 134/1998 Sb. / číselníku VZP ODBORN se zkráceným zobrazovacím upřesněním repozitáře v závorce (např. ambulantní/lůžková péče, oční)",
      },
      {
        name: "specialty_name_en",
        type: "string",
        descriptionCs:
          "Anglický zobrazovací název odbornosti přiřazený repozitářem podle českého číselníku VZP ODBORN",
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
          "Přesný deduplikovaný počet unikátních pacientů s hlavní diagnózou E10 v dané odbornosti a roce (nesčítejte napříč odbornostmi; null při 1–4 osobách)",
      },
    ],
  },
  {
    name: "t1d-device-commuting-by-district",
    excelSheetName: "5.4 Dojizdeni okresy",
    titleCs:
      "ÚZIS NR-04-46: Dojíždění pacientů mimo okres bydliště pro předepsání CGM a inzulinových pump (77 okresů, 2021–2025)",
    titleEn:
      "UZIS NR-04-46: Cross-District Patient Commuting for CGM Sensor & Insulin Pump Prescriptions (77 Districts, 2021–2025)",
    descriptionCs:
      "Podíl vykázaných balení CGM/FGM senzorů a inzulinových pump předepsaných v jiném okrese nebo jiném kraji, než kde pacient bydlí, pro všech 77 okresů ČR (LAU-1), včetně nejčastějšího cílového okresu předepsání, podílu výdeje mimo okres a celostátního podílu za rok a kategorii. Počty balení 1 až 4 a podíly, ze kterých by šly dopočítat, jsou skryté.",
    methodologyNoteCs:
      "METODIKA ÚZIS (NR-04-46): Všechny podíly jsou počítány ze sčitatelného objemu vykázaných balení (mnozstvi) bez duplicitního sčítání unikátních pacientů napříč kódy VZP. Zahrnuje všechny pojištěnce s vykázanými CGM/FGM senzory (vč. části T2D) a inzulinovými pumpami napříč všemi 7 pojišťovnami. Balení bez známého okresu předepsání ani balení s neurčeným bydlištěm pacienta (obojí kód CZ0999) nejsou v žádném sloupci; balení bez okresu předepsání je v datech 2021–2025 méně než 0,1 %. OCHRANA MALÝCH BUNĚK: počet balení je horní mez počtu lidí, proto se skrývá každý počet 1 až 4, podíl, který po vynásobení celkem dá počet 1 až 4, a doplňkově i další řádky, aby se skryté počty nedaly dopočítat z celostátního podílu.",
    sourceIds: [
      "uzis-nr-04-46",
      "vzp-pzt-poukaz",
      "vzp-pzt-2025",
      "vzp-pzt-2024",
      "vzp-pzt-2023",
      "vzp-pzt-2021",
    ],
    primaryKey: ["year", "district_code", "category"],
    foreignKeys: [
      {
        fields: ["district_code"],
        reference: { resource: "t1d-clinics-by-district", fields: ["district_code"] },
      },
    ],
    fields: [
      {
        name: "year",
        type: "integer",
        unit: "calendar_year",
        descriptionCs: "Kalendářní rok vykázání poukazu",
      },
      { name: "region_code", type: "string", descriptionCs: "NUTS-3 kód kraje bydliště pacienta" },
      { name: "region_name", type: "string", descriptionCs: "Název kraje bydliště pacienta" },
      {
        name: "district_code",
        type: "string",
        descriptionCs: "LAU-1 kód okresu bydliště pacienta (77 okresů)",
      },
      { name: "district_name", type: "string", descriptionCs: "Název okresu bydliště pacienta" },
      {
        name: "category",
        type: "string",
        descriptionCs: "Kategorie pomůcky: cgm_sensor nebo insulin_pump",
      },
      {
        name: "total_packages",
        type: "integer",
        nullable: true,
        unit: "packages",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Celkový objem vydaných balení (mnozstvi) pro obyvatele okresu; prázdné = skryto (< 5)",
      },
      {
        name: "same_district_prescribed_packages",
        type: "integer",
        nullable: true,
        unit: "packages",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Balení předepsaná pracovištěm ve stejném okrese bydliště; prázdné = skryto (< 5)",
      },
      {
        name: "out_of_district_prescribed_packages",
        type: "integer",
        nullable: true,
        unit: "packages",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Balení předepsaná pracovištěm v jiném okrese ČR; prázdné = skryto (< 5)",
      },
      {
        name: "out_of_district_prescribing_pct",
        type: "number",
        nullable: true,
        unit: "%",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Podíl balení předepsaných mimo okres bydliště (% dojíždění za předpisem); prázdné = skryto spolu s počty",
      },
      {
        name: "out_of_region_prescribing_pct",
        type: "number",
        nullable: true,
        unit: "%",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Podíl balení předepsaných mimo kraj bydliště (% mezikrajského dojíždění); prázdné = skryto, protože by dal počet 1 až 4",
      },
      {
        name: "out_of_district_dispensing_pct",
        type: "number",
        nullable: true,
        unit: "%",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Podíl balení vydaných lékárnou/výdejnou mimo okres bydliště (%); prázdné = skryto, protože by dal počet 1 až 4",
      },
      {
        name: "top_dest_district_code",
        type: "string",
        nullable: true,
        missingSemantics: "sdc_under_5_or_not_applicable",
        descriptionCs:
          "LAU-1 kód nejčastějšího cílového okresu předepsání mimo bydliště; prázdné = nikdo mimo okres nebo skryto (< 5)",
      },
      {
        name: "top_dest_district_name",
        type: "string",
        nullable: true,
        missingSemantics: "sdc_under_5_or_not_applicable",
        descriptionCs:
          "Název nejčastějšího cílového okresu předepsání mimo bydliště; prázdné = nikdo mimo okres nebo skryto (< 5)",
      },
      {
        name: "top_dest_share_pct",
        type: "number",
        nullable: true,
        unit: "%",
        missingSemantics: "sdc_under_5_or_not_applicable",
        descriptionCs:
          "Podíl balení předepsaných v hlavním cílovém okrese (% ze všech balení); prázdné = nikdo mimo okres nebo skryto (< 5)",
      },
      {
        name: "national_out_of_district_prescribing_pct",
        type: "number",
        unit: "%",
        descriptionCs:
          "Celostátní podíl balení předepsaných mimo okres bydliště za rok a kategorii, spočtený ze všech okresů před skrytím; stejný na všech řádcích roku a kategorie",
      },
      {
        name: "suppression_flag",
        type: "string",
        descriptionCs:
          "Příznak ochrany malých buněk (<5): none, partial (skryta část počtů nebo podílů), primary (skryt celý řádek kromě celostátního podílu); veřejný příznak záměrně nerozlišuje primární a doplňkové skrytí",
      },
    ],
  },
  {
    name: "t1d-device-prescribing-by-region",
    excelSheetName: "5.5 Preskripce kraje",
    titleCs:
      "ÚZIS NR-04-68: Preskripce inzulinových pump a CGM u diagnózy E10 podle kraje předepisujícího (od 2025)",
    titleEn:
      "UZIS NR-04-68: Insulin Pump and CGM Prescribing for ICD-10 E10 by Region of the Prescriber (2025 onwards)",
    descriptionCs:
      "Pojištěnec-měsíce, množství a úhrada inzulinových pump, setů a zásobníků, CGM/FGM senzorů a vysílačů u diagnózy E10 podle kraje předepisujícího poskytovatele a věkové skupiny 0-19 / 20+.",
    methodologyNoteCs:
      "Kraj předepisujícího se určuje z NRPZS (NR-01-06) přes IČO poskytovatele: poskytovatel se všemi pracovišti v jednom kraji dostane tento kraj; u poskytovatele s pracovišti ve více krajích rozhoduje kraj jeho pracovišť registrovaných pro odbornost předpisu, a pokud ani ty neleží v jednom kraji, řádek dostane region_code multi. IČO, které v NRPZS není, dostane unknown. Kraj je kraj předepisujícího, ne kraj bydliště pacienta. Pojištěnci (pocet_UOP) se v ÚZIS NR-04-68 počítají za jeden měsíc, jednoho předepisujícího a jeden kód; součet přes měsíce je proto v pojištěnec-měsících a nelze ho převést na počet lidí za rok. Filtr E10: diagnóza dokladu nebo diagnóza položky začíná E10. Rok s provisional = true ještě není úplný; porovnávejte mean_monthly_persons, ne součty. OCHRANA SOUKROMÍ: řádek se zveřejní, jen když má v nejsilnějším měsíci alespoň 5 pojištěnců a stojí nejméně na 3 předepisujících poskytovatelích (různá IČO); jinak se skryjí všechny míry. Doplňková ochrana skrývá další řádky tak, aby skrytou hodnotu nešlo dopočítat z celostátního součtu, který obě tabulky preskripce sdílejí. Žádný soubor neobsahuje IČP, IČZ, IČO ani název pracoviště.",
    sourceIds: [
      "uzis-nr-04-68",
      "uzis-nr-01-06",
      "vzp-pzt-poukaz",
      "vzp-pzt-2025",
      "vzp-pzt-2024",
      "vzp-pzt-2023",
      "vzp-pzt-2021",
    ],
    primaryKey: ["year", "region_code", "device_category", "age_group"],
    fields: [
      {
        name: "year",
        type: "integer",
        unit: "calendar_year",
        descriptionCs: "Kalendářní rok vykázání prostředku",
      },
      {
        name: "provisional",
        type: "boolean",
        descriptionCs: "true = rok ještě není v datech celý (ÚZIS doplňuje čtvrtletně)",
      },
      {
        name: "months_covered",
        type: "integer",
        unit: "months",
        descriptionCs: "Počet měsíců roku, které soubor NR-04-68 obsahuje",
      },
      {
        name: "region_code",
        type: "string",
        descriptionCs:
          "NUTS-3 kód kraje předepisujícího poskytovatele, nebo multi (více krajů) či unknown (není v NRPZS)",
      },
      { name: "region_name", type: "string", descriptionCs: "Název kraje předepisujícího" },
      {
        name: "device_category",
        type: "string",
        descriptionCs:
          "Kategorie pomůcky (codelist device_category): insulin_pump, pump_consumables, cgm_sensor, cgm_transmitter_receiver",
      },
      {
        name: "age_group",
        type: "string",
        descriptionCs: "Věková skupina pojištěnce: 0-19 nebo 20+ (codelist prescribing_age_group)",
      },
      {
        name: "suppression_flag",
        type: "string",
        descriptionCs:
          "Příznak ochrany soukromí: none, nebo primary (celý řádek skryt primární či doplňkovou ochranou; příznak je záměrně nerozlišuje)",
      },
      {
        name: "prescribing_sites",
        type: "integer",
        nullable: true,
        unit: "sites",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Počet různých předepisujících zdravotnických zařízení (IČZ) v buňce",
      },
      {
        name: "person_months",
        type: "integer",
        nullable: true,
        unit: "person_months",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Pojištěnec-měsíce: součet pojištěnců s prostředkem za každý měsíc; jeden člověk se započítá v každém měsíci výdeje, a když v měsíci dostane víc kódů nebo předpis od víc poskytovatelů, i víckrát; nejde o počet lidí za rok",
      },
      {
        name: "mean_monthly_persons",
        type: "number",
        nullable: true,
        unit: "persons_per_month",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Průměr pojištěnců za měsíc: person_months / months_covered; horní odhad počtu lidí, protože člověk s více kódy v měsíci se počítá víckrát",
      },
      {
        name: "quantity",
        type: "integer",
        nullable: true,
        unit: "packages",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Vykázané množství (v baleních, součet, zaokrouhleno na celé balení)",
      },
      {
        name: "reimbursement_czk",
        type: "integer",
        nullable: true,
        missingSemantics: "sdc_under_5",
        descriptionCs: "Úhrada zdravotních pojišťoven v Kč (uhrada_ZP, sčitatelné)",
      },
    ],
  },
  {
    name: "t1d-device-prescribing-by-site-type",
    excelSheetName: "5.6 Preskripce typ pracoviste",
    titleCs:
      "ÚZIS NR-04-68: Preskripce inzulinových pump a CGM u diagnózy E10 podle typu předepisujícího pracoviště (od 2025)",
    titleEn:
      "UZIS NR-04-68: Insulin Pump and CGM Prescribing for ICD-10 E10 by Type of Prescribing Site (2025 onwards)",
    descriptionCs:
      "Celostátní pojištěnec-měsíce, množství a úhrada pump a CGM u diagnózy E10 podle typu pracoviště: poskytovatelé center ČDS, ostatní diabetologie, ostatní dětské lékařství a ostatní odbornosti.",
    methodologyNoteCs:
      "cds_centre znamená pracoviště poskytovatele, který provozuje některé z 26 diabetologických center ČDS (seznam diab.cz ověřený 2026-12-09, 21 poskytovatelů dle IČO v NRPZS); jedno IČO může mít i další ambulance, takže nejde jen o samotné centrum. Ostatní řádky se dělí podle odbornosti předpisu: 103 diabetologie, 301 dětské lékařství, jinak other. Pojištěnci (pocet_UOP) se v ÚZIS NR-04-68 počítají za jeden měsíc, jednoho předepisujícího a jeden kód; součet přes měsíce je proto v pojištěnec-měsících a nelze ho převést na počet lidí za rok. Filtr E10: diagnóza dokladu nebo diagnóza položky začíná E10. Rok s provisional = true ještě není úplný; porovnávejte mean_monthly_persons, ne součty. OCHRANA SOUKROMÍ: řádek se zveřejní, jen když má v nejsilnějším měsíci alespoň 5 pojištěnců a stojí nejméně na 3 předepisujících poskytovatelích (různá IČO); jinak se skryjí všechny míry. Doplňková ochrana skrývá další řádky tak, aby skrytou hodnotu nešlo dopočítat z celostátního součtu, který obě tabulky preskripce sdílejí. Žádný soubor neobsahuje IČP, IČZ, IČO ani název pracoviště.",
    sourceIds: [
      "uzis-nr-04-68",
      "uzis-nr-01-06",
      "vzp-pzt-poukaz",
      "vzp-pzt-2025",
      "vzp-pzt-2024",
      "vzp-pzt-2023",
      "vzp-pzt-2021",
    ],
    primaryKey: ["year", "site_type", "device_category", "age_group"],
    fields: [
      {
        name: "year",
        type: "integer",
        unit: "calendar_year",
        descriptionCs: "Kalendářní rok vykázání prostředku",
      },
      {
        name: "provisional",
        type: "boolean",
        descriptionCs: "true = rok ještě není v datech celý (ÚZIS doplňuje čtvrtletně)",
      },
      {
        name: "months_covered",
        type: "integer",
        unit: "months",
        descriptionCs: "Počet měsíců roku, které soubor NR-04-68 obsahuje",
      },
      {
        name: "site_type",
        type: "string",
        descriptionCs:
          "Typ pracoviště (codelist prescribing_site_type): cds_centre, diabetology, paediatrics, other",
      },
      {
        name: "device_category",
        type: "string",
        descriptionCs:
          "Kategorie pomůcky (codelist device_category): insulin_pump, pump_consumables, cgm_sensor, cgm_transmitter_receiver",
      },
      {
        name: "age_group",
        type: "string",
        descriptionCs: "Věková skupina pojištěnce: 0-19 nebo 20+ (codelist prescribing_age_group)",
      },
      {
        name: "suppression_flag",
        type: "string",
        descriptionCs:
          "Příznak ochrany soukromí: none, nebo primary (celý řádek skryt primární či doplňkovou ochranou; příznak je záměrně nerozlišuje)",
      },
      {
        name: "prescribing_sites",
        type: "integer",
        nullable: true,
        unit: "sites",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Počet různých předepisujících zdravotnických zařízení (IČZ) v buňce",
      },
      {
        name: "person_months",
        type: "integer",
        nullable: true,
        unit: "person_months",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Pojištěnec-měsíce: součet pojištěnců s prostředkem za každý měsíc; jeden člověk se započítá v každém měsíci výdeje, a když v měsíci dostane víc kódů nebo předpis od víc poskytovatelů, i víckrát; nejde o počet lidí za rok",
      },
      {
        name: "mean_monthly_persons",
        type: "number",
        nullable: true,
        unit: "persons_per_month",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Průměr pojištěnců za měsíc: person_months / months_covered; horní odhad počtu lidí, protože člověk s více kódy v měsíci se počítá víckrát",
      },
      {
        name: "quantity",
        type: "integer",
        nullable: true,
        unit: "packages",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Vykázané množství (v baleních, součet, zaokrouhleno na celé balení)",
      },
      {
        name: "reimbursement_czk",
        type: "integer",
        nullable: true,
        missingSemantics: "sdc_under_5",
        descriptionCs: "Úhrada zdravotních pojišťoven v Kč (uhrada_ZP, sčitatelné)",
      },
    ],
  },
  {
    name: "t1d-cds-networks-by-region",
    excelSheetName: "5.7 Site CDS kraje",
    titleCs:
      "ČDS ČLS JEP + ÚZIS NRPZS NR-01-06: Garantované specializované sítě v diabetologii podle krajů ČR",
    titleEn:
      "Czech Diabetes Society (CDS) + UZIS NRPZS NR-01-06: Guaranteed Specialized Diabetes Care Networks by Region",
    descriptionCs:
      "Krajské pokrytí všech pěti odborně garantovaných sítí České diabetologické společnosti ČLS JEP ve všech 14 krajích ČR spárovaných s veřejným registrem NRPZS (NR-01-06): akreditovaná Diabetologická centra (20 dospělých + 6 dětských VSPC), podiatrické ambulance (45), edukační pracoviště (46), psychologické pevné body (29, z toho 7 i pro děti) a rozšířené diabetologické ambulance s nutričním terapeutem (11, společný projekt ČDS a VZP ČR).",
    methodologyNoteCs:
      "Referenční seznamy ČDS na diab.cz (ověřeno 2026-12-09, hlídáno přes pnpm verify:sources) jsou ručně spárovány na místo poskytování v NRPZS (NR-01-06) bez automatického scrapingu v datovém buildu a bez jakýchkoliv jmen či e-mailů fyzických osob. Dvě doslovně duplicitní karty na diab.cz (Nemocnice Jihlava v edukačních pracovištích a Masarykova nemocnice Ústí nad Labem v psychologických pevných bodech) jsou započteny jednou; u dospělých center se počítá všech 20 karet ze seznamu ČDS. Ve 4 případech u psychologie a 1 u edukace jde o poradnu mimo zdravotnický registr NRPZS nebo dřívější soukromou praxi bez aktivního záznamu v NRPZS; do krajského počtu pracovišť sítě se počítají podle adresy na diab.cz, zatímco sloupec institutional_network_sites udává počet unikátních institucionálních míst poskytování (site_id právnických osob bez titulů fyzických osob) v NRPZS.",
    sourceIds: ["uzis-nr-01-06"],
    primaryKey: ["region_code"],
    foreignKeys: [
      {
        fields: ["region_code"],
        reference: { resource: "t1d-clinics-by-region", fields: ["region_code"] },
      },
    ],
    fields: [
      {
        name: "region_code",
        type: "string",
        descriptionCs: "NUTS-3 kód kraje ČR (CZ010 až CZ080)",
      },
      { name: "region_name", type: "string", descriptionCs: "Název kraje ČR" },
      {
        name: "adult_centres",
        type: "integer",
        unit: "sites",
        descriptionCs: "Dospělá Diabetologická centra ČDS v kraji (celkem 21 v ČR)",
      },
      {
        name: "paediatric_centres",
        type: "integer",
        unit: "sites",
        descriptionCs:
          "Dětská centra vysoce specializované péče v diabetologii ČDS v kraji (celkem 6 v ČR)",
      },
      {
        name: "total_centres",
        type: "integer",
        unit: "sites",
        descriptionCs: "Celkem Diabetologických center ČDS v kraji (dospělá + dětská, 27 v ČR)",
      },
      {
        name: "podiatry_sites",
        type: "integer",
        unit: "sites",
        descriptionCs: "Registrované podiatrické ambulance ČDS v kraji (celkem 45 v ČR)",
      },
      {
        name: "education_sites",
        type: "integer",
        unit: "sites",
        descriptionCs:
          "Unikátní edukační pracoviště ČDS v kraji po sloučení duplicitní karty (celkem 46 v ČR)",
      },
      {
        name: "psychology_sites",
        type: "integer",
        unit: "sites",
        descriptionCs:
          "Unikátní psychologické pevné body ČDS v kraji po sloučení duplicitní karty (celkem 29 v ČR)",
      },
      {
        name: "psychology_paediatric_sites",
        type: "integer",
        unit: "sites",
        descriptionCs:
          "Psychologické pevné body ČDS v kraji výslovně určené i pro děti a dospívající (celkem 7 v ČR)",
      },
      {
        name: "nutrition_sites",
        type: "integer",
        unit: "sites",
        descriptionCs:
          "Rozšířené diabetologické ambulance s nutričním terapeutem (projekt ČDS a VZP ČR, celkem 11 v ČR)",
      },
      {
        name: "institutional_network_sites",
        type: "integer",
        unit: "sites",
        descriptionCs:
          "Unikátní institucionální místa poskytování v NRPZS (právnické osoby bez osobních titulů) zapojená alespoň do jedné z 5 sítí ČDS",
      },
    ],
  },
  {
    name: "sukl-insulin-dispensing-by-region",
    excelSheetName: "6.1 SUKL inzulin kraje",
    titleCs: "SÚKL eRecept: Vydaná balení inzulinů podle kraje a měsíce (od 2018)",
    titleEn: "SUKL eRecept: Insulin Packages Dispensed by Region and Month (2018 onwards)",
    descriptionCs:
      "Měsíční počty balení inzulinů (ATC A10A) vydaných v lékárnách v 14 krajích a celkem v Česku, podle typu inzulinu a obalu (pero, patrona, lahvička). Platí pro všechny lidi s inzulinem, nejen pro diabetes 1. typu. Jen elektronické recepty (eRecept). Poslední rok je neúplný, dokud SÚKL nezveřejní všech 12 měsíců; jeho součet proto nesrovnávejte s celými roky.",
    methodologyNoteCs:
      "Míra je počet vydaných balení (součet MNOZSTVI), ne počet lidí. Inzulin používají lidé se všemi typy diabetu, proto tabulka popisuje všechny uživatele inzulinu. Množství může být zlomek balení; sčítá se přesně a zaokrouhluje se až při zveřejnění. Kraj určuje okres výdeje (ČSÚ kód okresu); řádky bez okresu jsou jen v celostátním součtu. Přípravek se zařazuje podle ATC z číselníku DLP; kódy, které v aktuálním DLP chybí, se zařadí podle shodného názvu, jen když se ATC všech shodných názvů shoduje. OCHRANA MALÝCH BUNĚK: skryje se každý součet 1 až 4 balení a doplňkově další buňky, aby se skryté hodnoty nedaly dopočítat z celostátního řádku. Publikují se jen kombinace, které mají v měsíci celostátně nenulový součet.",
    sourceIds: ["sukl-erecept-vydej", "sukl-dlp"],
    primaryKey: ["year", "month", "insulin_group", "container", "region_code"],
    fields: [
      {
        name: "year",
        type: "integer",
        unit: "calendar_year",
        descriptionCs: "Kalendářní rok výdeje",
      },
      {
        name: "month",
        type: "integer",
        unit: "month (1-12)",
        descriptionCs: "Měsíc výdeje (1 až 12)",
      },
      {
        name: "insulin_group",
        type: "string",
        descriptionCs:
          "Skupina inzulinu podle ATC: fast_acting, intermediate, premixed, long_acting, basal_glp1_combo, other",
      },
      {
        name: "container",
        type: "string",
        descriptionCs: "Obal: pen, cartridge, vial, other",
      },
      {
        name: "region_code",
        type: "string",
        descriptionCs:
          "NUTS-3 kód kraje výdeje (okres zdravotnického zařízení, kde byl přípravek vydán, většinou lékárny) nebo CZ pro celé Česko",
      },
      {
        name: "region_name",
        type: "string",
        descriptionCs: "Název kraje, nebo Česko pro celostátní řádek",
      },
      {
        name: "packages",
        type: "integer",
        nullable: true,
        unit: "packages",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Vydaná balení (součet MNOZSTVI z eRecept, zaokrouhleno na celá balení; počet balení, ne počet lidí); prázdné = skryto (součet 1 až 4 a doplňková ochrana)",
      },
      {
        name: "suppression_flag",
        type: "string",
        descriptionCs:
          "Neprůhledný příznak ochrany soukromí: none nebo primary (skryto pod < 5 balení včetně doplňkového potlačení, primární a doplňkové buňky se veřejně nerozlišují)",
      },
    ],
  },
  {
    name: "sukl-glucagon-dispensing-by-region",
    excelSheetName: "6.2 SUKL glukagon kraje",
    titleCs: "SÚKL eRecept: Vydaná balení glukagonu podle kraje a roku (od 2018)",
    titleEn: "SUKL eRecept: Glucagon Packages Dispensed by Region and Year (2018 onwards)",
    descriptionCs:
      "Roční počty balení glukagonu (ATC H04AA) vydaných v lékárnách v 14 krajích a celkem v Česku, podle formy (injekce, nosní). Rok, který ještě neskončil, je neúplný; months_covered říká, kolik měsíců obsahuje. Jen elektronické recepty (eRecept).",
    methodologyNoteCs:
      "Míra je počet vydaných balení (součet MNOZSTVI), ne počet lidí ani počet případů těžké hypoglykemie. Glukagon se předepisuje i mimo diabetes. Kraj určuje okres výdeje; řádky bez okresu jsou jen v celostátním součtu. Forma nasal znamená cestu podání NAS v číselníku DLP, vše ostatní je injection. Rok s months_covered pod 12 je neúplný, takže ho neporovnávejte s celým rokem. OCHRANA MALÝCH BUNĚK: skryje se každý součet 1 až 4 balení a doplňkově další buňky, aby se skryté hodnoty nedaly dopočítat z celostátního řádku.",
    sourceIds: ["sukl-erecept-vydej", "sukl-dlp"],
    primaryKey: ["year", "form", "region_code"],
    fields: [
      {
        name: "year",
        type: "integer",
        unit: "calendar_year",
        descriptionCs: "Kalendářní rok výdeje",
      },
      { name: "form", type: "string", descriptionCs: "Forma glukagonu: injection nebo nasal" },
      {
        name: "months_covered",
        type: "integer",
        unit: "months",
        descriptionCs: "Počet měsíců roku, které soubor eRecept obsahuje (pod 12 = neúplný rok)",
      },
      {
        name: "region_code",
        type: "string",
        descriptionCs:
          "NUTS-3 kód kraje výdeje (okres zdravotnického zařízení, kde byl přípravek vydán, většinou lékárny) nebo CZ pro celé Česko",
      },
      {
        name: "region_name",
        type: "string",
        descriptionCs: "Název kraje, nebo Česko pro celostátní řádek",
      },
      {
        name: "packages",
        type: "integer",
        nullable: true,
        unit: "packages",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Vydaná balení (součet MNOZSTVI z eRecept, zaokrouhleno na celá balení; počet balení, ne počet lidí); prázdné = skryto (součet 1 až 4 a doplňková ochrana)",
      },
      {
        name: "suppression_flag",
        type: "string",
        descriptionCs:
          "Neprůhledný příznak ochrany soukromí: none nebo primary (skryto pod < 5 balení včetně doplňkového potlačení, primární a doplňkové buňky se veřejně nerozlišují)",
      },
    ],
  },
];
