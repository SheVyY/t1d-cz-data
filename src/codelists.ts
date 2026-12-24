// Codebook (OWID-style flat schema reference) and DIA codelists builders for t1d-cz-data.
import {
  ATC_SUBSTANCE_LABELS_CS,
  DEVICE_CATEGORY_LABELS_CS,
  INSULIN_GROUP_LABELS_CS,
  INSULIN_PRODUCT_CLASS_LABELS_CS,
} from "./classify.ts";
import { CZ_DISTRICTS } from "./districts.ts";
import { CZ_REGIONS } from "./regions.ts";
import { codelistLabelEn } from "./codelists-en.ts";
import { resolveFieldDescriptionEn } from "./schema-en-columns.ts";
import type { DatasetSpec, FieldSpec } from "./standards.ts";
import { PRESCRIBER_REGION_EXTRA_LABELS_CS } from "./prescriber-region.ts";
import { SITE_TYPE_LABELS_CS } from "./uzis-device-prescribing.ts";
import { HOSPITAL_TYPES } from "./uzis-hospital-stay.ts";
import { NDR_COHORT_LABELS_CS } from "./uzis-ndr.ts";
import { KEY_DIABETOLOGY_PROCEDURES } from "./uzis-procedures.ts";
import { SPECIALTY_GROUP_LABELS_CS } from "./uzis-specialty-patients.ts";
import { AGE_GROUP_LABELS } from "./uzis-stream.ts";

export const CZK_UNIT_CURRENT_VAT = "CZK (incl. 12% VAT)";
export const CZK_UNIT_VAT_NOT_STATED = "CZK (VAT not stated by the source)";
export const CZK_UNIT_YEAR_VAT = "CZK (incl. VAT of the year: 15% until 2023, 12% from 2024)";
export const CZK_UNIT_VAT_EXEMPT = "CZK (no VAT: health services are VAT-exempt)";

/**
 * CZK amounts differ in what they include: the current VZP catalogue carries today's 12% VAT,
 * multi-year device reimbursements carry the VAT of their year, and procedure payments carry
 * none because health services are exempt from VAT.
 */
export function czkUnit(dataset: string): string {
  if (dataset.startsWith("t1d-procedures-")) return CZK_UNIT_VAT_EXEMPT;
  if (dataset === "vzp-diabetes-devices") return CZK_UNIT_CURRENT_VAT;
  // Medicines had another VAT rate than devices until 2023, and NR-04-28 does not mention VAT.
  if (dataset === "t1d-insulins-by-insurer") return CZK_UNIT_VAT_NOT_STATED;
  return CZK_UNIT_YEAR_VAT;
}

/** Infers the canonical measurement unit for a numeric codebook column when not overridden in schema. */
export function inferUnit(dataset: string, f: FieldSpec): string {
  if (f.unit) return f.unit;
  const col = f.name;
  if (col.endsWith("_czk")) return czkUnit(dataset);
  if (col.startsWith("pct_") || col.endsWith("_pct")) return "%";
  if (col === "period_months") return "months";
  if (col === "age" || col === "age_from") return "years";
  if (col === "year") return "calendar_year";
  if (col === "quarter" || col === "max_quarter") return "quarter (1-4)";
  if (col === "total_points") return "SZV_points";
  if (col === "patient_years") return "patient-years";
  if (col.endsWith("_sites")) return "sites";
  if (
    col.endsWith("_cases") ||
    col === "in_hospital_deaths" ||
    col === "hospitalizations_total" ||
    col === "hospitalizations_urgent"
  ) {
    return "hospitalization_cases";
  }
  if (
    col === "patients" ||
    col === "new_patients" ||
    col === "observed_y1" ||
    col.startsWith("with_") ||
    col === "deaths_in_year" ||
    col.startsWith("unique_patients") ||
    col.endsWith("_next_year") ||
    /_patients_\d+$/.test(col)
  ) {
    return dataset === "t1d-ndr-transition" ? "patient-years" : "unique_patients";
  }
  if (col === "contacts") return "contacts";
  if (col === "quantity" || col === "pack_size" || col === "quantity_limit") return "units";
  return "";
}

/** Infers explicit missing-value semantics (`none`, `sdc_under_5`, `not_applicable`, `upstream_missing`). */
export function inferMissingSemantics(dataset: string, f: FieldSpec): string {
  if (!f.nullable) return "none";
  if (f.missingSemantics) return f.missingSemantics;
  if (
    dataset.startsWith("t1d-ndr-") ||
    dataset === "t1d-hospitalizations-by-region" ||
    dataset === "t1d-hospitalizations-by-age"
  ) {
    return "sdc_under_5";
  }
  if (dataset === "t1d-procedures-e10" && f.name === "total_czk") return "not_applicable";
  if (dataset === "vzp-diabetes-devices") return "not_applicable";
  return "upstream_missing";
}

/** Generates flat OWID-style `codebook.csv` rows across all published dataset specifications. */
export function buildCodebookRows(specs: readonly DatasetSpec[]) {
  return specs.flatMap((spec) =>
    spec.fields.map((f) => {
      const fkTarget = (spec.foreignKeys ?? [])
        .filter((fk) => fk.fields.includes(f.name))
        .map((fk) => `${fk.reference.resource}(${fk.reference.fields.join(",")})`)
        .join(";");
      return {
        dataset: spec.name,
        column: f.name,
        type: f.type,
        unit: inferUnit(spec.name, f),
        nullable: Boolean(f.nullable),
        missing_value_semantics: inferMissingSemantics(spec.name, f),
        primary_key: spec.primaryKey.includes(f.name),
        foreign_key: fkTarget,
        description_cs: f.descriptionCs,
        description_en: resolveFieldDescriptionEn(spec.name, f),
        source_ids: spec.sourceIds.join(";"),
      };
    })
  );
}

/** Generates explicit Czech DIA codelists (`codelists.csv`) covering every categorical column. */
export function buildCodelistRows(): {
  codelist: string;
  code: string;
  label_cs: string;
  label_en: string;
}[] {
  const base: { codelist: string; code: string; label_cs: string }[] = [
    ...Object.entries(DEVICE_CATEGORY_LABELS_CS).map(([code, label_cs]) => ({
      codelist: "device_category",
      code,
      label_cs,
    })),
    ...Object.entries(INSULIN_GROUP_LABELS_CS).map(([code, label_cs]) => ({
      codelist: "insulin_group",
      code,
      label_cs,
    })),
    ...Object.entries(INSULIN_PRODUCT_CLASS_LABELS_CS).map(([code, label_cs]) => ({
      codelist: "insulin_product_class",
      code,
      label_cs,
    })),
    ...Object.entries(ATC_SUBSTANCE_LABELS_CS).map(([code, label_cs]) => ({
      codelist: "insulin_atc7",
      code,
      label_cs,
    })),
    ...Object.entries(NDR_COHORT_LABELS_CS).map(([code, label_cs]) => ({
      codelist: "ndr_cohort",
      code,
      label_cs,
    })),
    ...Object.entries(CZ_REGIONS).map(([code, label_cs]) => ({
      codelist: "region_nuts3",
      code,
      label_cs,
    })),
    ...Object.entries(CZ_DISTRICTS).map(([code, label_cs]) => ({
      codelist: "district_lau1",
      code,
      label_cs,
    })),
    ...Object.entries(AGE_GROUP_LABELS).map(([code, label_cs]) => ({
      codelist: "nzis_age_group",
      code,
      label_cs,
    })),
    ...Object.entries(KEY_DIABETOLOGY_PROCEDURES).map(([code, label_cs]) => ({
      codelist: "key_diabetology_procedure",
      code,
      label_cs,
    })),
    ...Object.entries(SITE_TYPE_LABELS_CS).map(([code, label_cs]) => ({
      codelist: "prescribing_site_type",
      code,
      label_cs,
    })),
    ...Object.entries(SPECIALTY_GROUP_LABELS_CS).map(([code, label_cs]) => ({
      codelist: "e10_specialty_group",
      code,
      label_cs,
    })),
    ...Object.entries(PRESCRIBER_REGION_EXTRA_LABELS_CS).map(([code, label_cs]) => ({
      codelist: "prescriber_region_extra",
      code,
      label_cs,
    })),
    {
      codelist: "prescribing_age_group",
      code: "0-19",
      label_cs: "0–19 let (NZIS 66000009 a 66010019)",
    },
    {
      codelist: "prescribing_age_group",
      code: "20+",
      label_cs: "20 let a více (ostatní pásma NZIS)",
    },
    {
      codelist: "suppression_flag",
      code: "none",
      label_cs:
        "Bez potlačení < 5 (všechny buňky >= 5 nebo 0; u ještě neuzavřeného navazujícího roku jako 2025 Y+1 značí prázdná buňka neuzavřený rok)",
    },
    {
      codelist: "suppression_flag",
      code: "partial",
      label_cs:
        "Částečné potlačení (alespoň jedna dílčí metrika je skryta pod primární, doplňkovou nebo sekundární ochranou < 5; veřejný příznak je záměrně nerozlišuje)",
    },
    {
      codelist: "suppression_flag",
      code: "primary",
      label_cs:
        "Skrytí celého řádku (celkový počet pacientů, případů nebo balení je skryt pod ochranou < 5 včetně sekundární ochrany proti dopočtu)",
    },
    {
      codelist: "vzp_change_type",
      code: "added",
      label_cs: "Nově zařazená položka v aktuální verzi číselníku VZP PZT",
    },
    {
      codelist: "vzp_change_type",
      code: "removed",
      label_cs: "Položka vyřazená z aktuální verze číselníku VZP PZT",
    },
    {
      codelist: "vzp_change_type",
      code: "changed",
      label_cs: "Úprava ceny, úhrady, názvu, limitu nebo klasifikace existující položky VZP PZT",
    },
    {
      codelist: "vzp_prescription_limit",
      code: "DIA",
      label_cs:
        "Diabetologie (odbornost 103; více odborností v jednom sloupci je seřazeno abecedně a odděleno čárkou, např. DIA, INT, PRL)",
    },
    {
      codelist: "vzp_prescription_limit",
      code: "INT",
      label_cs: "Vnitřní lékařství – interna (odbornost 101)",
    },
    {
      codelist: "vzp_prescription_limit",
      code: "PRL",
      label_cs: "Všeobecné praktické lékařství (odbornost 001)",
    },
    {
      codelist: "vzp_prescription_limit",
      code: "J4",
      label_cs: "Dětská endokrinologie a diabetologie / dětský lékař se zvláštní odborností",
    },
    {
      codelist: "vzp_prescription_limit",
      code: "ALG",
      label_cs: "Alergologie a klinická imunologie (u neinzulinových infuzních setů sk. 05)",
    },
    {
      codelist: "vzp_prescription_limit",
      code: "HEM",
      label_cs: "Hematologie a transfuzní lékařství (u neinzulinových infuzních setů sk. 05)",
    },
    {
      codelist: "vzp_prescription_limit",
      code: "ONK",
      label_cs: "Klinická onkologie (u neinzulinových infuzních setů sk. 05)",
    },
    {
      codelist: "vzp_prescription_limit",
      code: "KAR",
      label_cs: "Kardiologie (u infuzních pump CADD pro plicní hypertenzi)",
    },
    {
      codelist: "vzp_approval_flag",
      code: "Z",
      label_cs: "Vyžaduje schválení revizním lékařem zdravotní pojišťovny (RL)",
    },
    { codelist: "vzp_pack_type", code: "ks", label_cs: "Jednotlivý kus (TBAL)" },
    {
      codelist: "vzp_pack_type",
      code: "bal",
      label_cs: "Vícekusové balení (TBAL, počet kusů v pack_size / MJD)",
    },
    { codelist: "vzp_pack_type", code: "set", label_cs: "Sada / infuzní set (TBAL)" },
    { codelist: "vzp_pack_type", code: "sys", label_cs: "Kompletní systém / souprava (TBAL)" },
    { codelist: "vzp_unit", code: "ks", label_cs: "Kus (měrná jednotka MJ)" },
    { codelist: "vzp_unit", code: "set", label_cs: "Sada / set (měrná jednotka MJ)" },
    {
      codelist: "document_type",
      code: "03",
      label_cs: "Doklad 03 – zvlášť účtovaný léčivý přípravek (ZULP) nebo materiál (ZUM)",
    },
    {
      codelist: "document_type",
      code: "10",
      label_cs:
        "Doklad 10 – recept na léčivý přípravek (eRecept; diagnóza často nevyplněna; jde o položkovou diagnózu na receptu, nikoli nutně hlavní klinickou diagnózu)",
    },
    {
      codelist: "document_type",
      code: "12",
      label_cs: "Doklad 12 – poukaz na brýle a optické pomůcky",
    },
    {
      codelist: "document_type",
      code: "13",
      label_cs:
        "Doklad 13 – poukaz na léčebnou a ortopedickou pomůcku (ePoukaz ZP; sk. 05 má 99,999 % diagnóz; jde o položkovou diagnózu na poukazu, nikoli nutně hlavní klinickou diagnózu)",
    },
    {
      codelist: "document_type",
      code: "14",
      label_cs: "Doklad 14 – poukaz na foniatrickou pomůcku",
    },
    {
      codelist: "document_type",
      code: "99",
      label_cs: "Doklad 99 – ostatní / jiný typ dokladu v NRHZS",
    },
    { codelist: "transition_sex", code: "all", label_cs: "Všichni pojištěnci (muži i ženy)" },
    {
      codelist: "transition_sex",
      code: "male",
      label_cs: "Muži (bez zkreslení těhotenským diabetem GDM)",
    },
    { codelist: "transition_sex", code: "female", label_cs: "Ženy" },
    {
      codelist: "sex_stratum",
      code: "all",
      label_cs: "Všichni pojištěnci (t1d-ndr-transition, t1d-ndr-age-sex-tech)",
    },
    { codelist: "sex_stratum", code: "male", label_cs: "Muži (pohlavi = 1)" },
    { codelist: "sex_stratum", code: "female", label_cs: "Ženy (pohlavi = 2)" },
    ...[
      ["0-19", "Děti a dospívající 0–19 let (NDR podle věku a pohlaví)"],
      ["20-29", "Mladí dospělí 20–29 let (NDR podle věku a pohlaví)"],
      ["30-39", "Dospělí 30–39 let (NDR podle věku a pohlaví)"],
      ["40-49", "Dospělí 40–49 let (NDR podle věku a pohlaví)"],
      ["50-59", "Dospělí 50–59 let (NDR podle věku a pohlaví)"],
      ["60+", "Dospělí a senioři 60+ let (NDR podle věku a pohlaví)"],
    ].map(([code, label_cs]) => ({ codelist: "age_band_ndr", code: code!, label_cs: label_cs! })),
    ...[
      ["all", "Všechny věky (t1d-ndr-strict-insulin-only)"],
      ["0-19", "Děti a dospívající 0–19 let (t1d-ndr-strict-insulin-only)"],
      ["20-39", "Dospělí 20–39 let (t1d-ndr-strict-insulin-only)"],
      ["40-59", "Dospělí 40–59 let (t1d-ndr-strict-insulin-only)"],
      ["60+", "Dospělí a senioři 60+ let (t1d-ndr-strict-insulin-only)"],
    ].map(([code, label_cs]) => ({
      codelist: "age_band_ndr_strict",
      code: code!,
      label_cs: label_cs!,
    })),
    ...[
      ["all", "Všechny věky (t1d-ndr-device-persistence)"],
      ["0-19", "Děti a dospívající 0–19 let (t1d-ndr-device-persistence)"],
      ["20-39", "Dospělí 20–39 let (t1d-ndr-device-persistence)"],
      ["40+", "Dospělí a senioři 40+ let (t1d-ndr-device-persistence)"],
    ].map(([code, label_cs]) => ({
      codelist: "age_band_ndr_persistence",
      code: code!,
      label_cs: label_cs!,
    })),
    ...[
      ["all", "Všechny věky (t1d-hospitalizations-commuting-by-region)"],
      ["0-19", "Děti a dospívající 0–19 let (t1d-hospitalizations-commuting-by-region)"],
      ["20+", "Dospělí 20 a více let (t1d-hospitalizations-commuting-by-region)"],
    ].map(([code, label_cs]) => ({
      codelist: "age_band_hosp_commuting",
      code: code!,
      label_cs: label_cs!,
    })),
    {
      codelist: "persistence_device",
      code: "pump",
      label_cs: "Inzulinová pumpa nebo příslušenství (DM_prostredky_IP)",
    },
    {
      codelist: "persistence_device",
      code: "sensor",
      label_cs: "Senzor CGM nebo FGM (DM_prostredky_CGM, DM_prostredky_FGM)",
    },
    ...[
      ["all", "Všechny věky (t1d-deaths-underlying-cause)"],
      ["0-39", "Děti a mladí dospělí 0–39 let (t1d-deaths-underlying-cause)"],
      ["40-59", "Dospělí 40–59 let (t1d-deaths-underlying-cause)"],
      ["60+", "Dospělí a senioři 60+ let (t1d-deaths-underlying-cause)"],
    ].map(([code, label_cs]) => ({
      codelist: "age_band_deaths",
      code: code!,
      label_cs: label_cs!,
    })),
    ...[
      ["all", "Všechny věky (t1d-ndr-mortality-smr)"],
      ["0-39", "Děti a mladí dospělí 0–39 let (t1d-ndr-mortality-smr)"],
      ["40-59", "Dospělí 40–59 let (t1d-ndr-mortality-smr)"],
      ["60+", "Dospělí a senioři 60+ let (t1d-ndr-mortality-smr)"],
    ].map(([code, label_cs]) => ({
      codelist: "age_band_ndr_smr",
      code: code!,
      label_cs: label_cs!,
    })),
    ...HOSPITAL_TYPES.map((t) => ({
      codelist: "hospital_type",
      code: t.code,
      label_cs: t.labelCs,
    })),
    ...[
      "0-4",
      "5-9",
      "10-14",
      "15-19",
      "20-24",
      "25-29",
      "30-34",
      "35-39",
      "40-44",
      "45-49",
      "50-54",
      "55-59",
      "60-64",
      "65-69",
      "70-74",
      "75-79",
      "80+",
    ].map((code) => ({
      codelist: "age_band_hosp",
      code,
      label_cs: `5leté věkové pásmo hospitalizací NRHOSP (${code} let)`,
    })),
    ...[
      ["E10", "Diabetes mellitus 1. typu (T1D; autoimunitní, vč. části LADA)"],
      ["E11", "Diabetes mellitus 2. typu (T2D; vč. části LADA/MODY)"],
      ["E12", "Diabetes mellitus spojený s podvýživou"],
      ["E13", "Jiný určený diabetes mellitus (typ 3c / pankreatogenní, CFRD, PTDM, část MODY)"],
      ["E14", "Neurčený diabetes mellitus"],
      ["O24", "Diabetes mellitus v těhotenství (GDM a pregestační diabetes)"],
      ["P70", "Přechodné poruchy metabolismu sacharidů specifické pro plod a novorozence"],
    ].map(([code, label_cs]) => ({
      codelist: "icd10_diabetes_type",
      code: code!,
      label_cs: label_cs!,
    })),
    {
      codelist: "clinic_facility_kind",
      code: "hospital",
      label_cs: "Nemocnice (fakultní, krajská, specializovaná)",
    },
    {
      codelist: "clinic_facility_kind",
      code: "polyclinic",
      label_cs: "Poliklinika / poskytovatel ambulantních služeb / zdravotnické středisko",
    },
    {
      codelist: "clinic_facility_kind",
      code: "practice",
      label_cs: "Samostatná ordinace lékaře specialisty (právnická osoba)",
    },
    {
      codelist: "closed_transition_cohort",
      code: "cohort_2018_age14",
      label_cs:
        "Uzavřená kohorta 14letých čistě na inzulinu v roce 2018 (sledována 2018–2025, věk 14–21 let)",
    },
    {
      codelist: "closed_transition_cohort",
      code: "cohort_2018_age16",
      label_cs:
        "Uzavřená kohorta 16letých čistě na inzulinu v roce 2018 (sledována 2018–2025, věk 16–23 let)",
    },
  ];
  return base.map((row) => ({ ...row, label_en: codelistLabelEn(row.codelist, row.code) }));
}
