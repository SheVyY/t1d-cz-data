// Dataset schemas: VZP device catalogue and its reimbursement changelog.
// Part of DATASET_SCHEMAS in schemas.ts; file order there is the published table order.
import type { DatasetSpec } from "./schema-types.ts";

export const VZP_CATALOGUE_SCHEMAS: readonly DatasetSpec[] = [
  {
    name: "vzp-diabetes-devices",
    excelSheetName: "3.1 VZP katalog skupiny 05",
    titleCs: "VZP ČR: Hrazené diabetologické pomůcky (skupina 05)",
    titleEn: "VZP CR: Reimbursed Diabetes Medical Devices (Group 05)",
    descriptionCs:
      "Aktuální Úhradový katalog VZP ČR (PZT na poukaz, skupina 05) s deterministickou klasifikací dle 4úrovňových úhradových skupin UHS.",
    descriptionEn:
      "Current VZP CR (General Health Insurance Company) Group 05 medical device reimbursement catalog on voucher, deterministically classified by 4-level statutory reimbursement groups (UHS). Includes pack size, tier-1 and tier-2 reimbursement, maximum statutory copayment (MFC minus UHR1, incl. 12% VAT), insurer medical-reviewer prior authorization (LIM1 = Z), statutory replacement cycle (UDO), and combined annual statutory reimbursement caps (UHS under Act No. 288/2025 Sb.). Non-diabetes infusion items (UHS 05.03.04.* and 05.03.05.08-12) are flagged as non_diabetes_infusion.",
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
    excelSheetName: "3.2 VZP historie změn",
    titleCs: "VZP ČR: Kumulativní historie měsíčních změn úhrad (skupina 05)",
    titleEn: "VZP CR: Cumulative Monthly Reimbursement Changelog (Group 05)",
    descriptionCs:
      "Průběžně doplňovaná historie (bez mazání starších záznamů) nově zařazených, vyřazených a upravených diabetologických pomůcek skupiny 05 (CGM senzory, vysílače, inzulinové pumpy, sety, proužky, pera, jehly, lancety i glukometry) v Úhradovém katalogu VZP ČR, včetně preskripčního omezení, souhlasu revizního lékaře a velikosti balení.",
    descriptionEn:
      "Idempotent append-only history of monthly additions, removals, and field-level updates to watched Group 05 diabetes medical devices (CGM sensors, transmitters, insulin pumps, consumables, test strips, meters, pens, needles, and lancets) in the VZP CR PZT catalog, including prescribing limits, insurer medical-reviewer prior authorization (LIM1 = Z), pack sizes, and combined annual statutory reimbursement caps (UHS).",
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
];
