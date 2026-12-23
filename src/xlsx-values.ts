// Short Czech cell values for English code columns in the Excel workbooks. CSV and Parquet keep the
// codes; codelists.csv keeps the long methodology wording. Vocabulary keys match codelists.csv names
// so the glossary can show code, Excel value and full meaning side by side.
import { FIELD_LABELS_CS } from "./xlsx-labels.ts";
import type { DatasetSpec } from "./schema-types.ts";

/** Short display value per code, grouped by vocabulary (a codelists.csv name where one exists). */
export const EXCEL_VALUE_LABELS_CS: Record<string, Record<string, string>> = {
  device_category: {
    cgm_sensor: "Senzory CGM/FGM",
    cgm_transmitter_receiver: "Vysílače a přijímače CGM",
    cgm_signal_code: "Signální kódy CGM/FGM",
    insulin_pump: "Inzulinové pumpy",
    pump_consumables: "Spotřební materiál k pumpám",
    test_strips: "Testovací proužky",
    glucometer: "Glukometry",
    pens_needles_lancets: "Pera, jehly a lancety",
    non_diabetes_infusion: "Jiné infuzní pumpy",
    non_group05_e10: "Mimo skupinu 05",
    other_diabetes: "Ostatní diabetické pomůcky",
  },
  insulin_group: {
    fast_bolus: "Rychle působící",
    intermediate: "Středně dlouho působící",
    premix: "Premixované",
    long_basal: "Dlouhodobě působící",
    basal_glp1_combo: "Bazální + GLP-1",
    inhaled: "Inhalační",
    glucagon: "Glukagon",
    other_insulin: "Ostatní inzuliny",
  },
  // SÚKL dispensing groups the same insulins under its own codes.
  sukl_insulin_group: {
    fast_acting: "Rychle působící",
    intermediate: "Středně dlouho působící",
    premixed: "Premixované",
    long_acting: "Dlouhodobě působící",
    basal_glp1_combo: "Bazální + GLP-1",
  },
  insulin_product_class: {
    glucagon_nasal: "Glukagon do nosu",
    glucagon_injectable: "Glukagon injekční",
    ultrarapid_bolus: "Ultrarychlý bolusový",
    standard_rapid_bolus: "Rychlý bolusový",
    second_gen_basal: "Bazální 2. generace",
    first_gen_basal: "Bazální 1. generace",
    human_or_premix: "Humánní a premixované",
    basal_glp1_combo: "Bazální + GLP-1",
  },
  ndr_cohort: {
    all_dm: "Všichni s diabetem",
    insulin_only_0_39: "Jen inzulin, 0–39 let",
    insulin_only_all: "Jen inzulin, všechny věky",
    youth_0_19: "Děti 0–19, všechny",
    youth_0_19_insulin_only: "Děti 0–19, jen inzulin",
  },
  closed_transition_cohort: {
    cohort_2018_age14: "14letí v roce 2018",
    cohort_2018_age16: "16letí v roce 2018",
  },
  sex_stratum: { all: "Všichni", male: "Muži", female: "Ženy" },
  age_band: { all: "Všechny věky" },
  suppression_flag: { none: "Ne", partial: "Částečně", primary: "Celý řádek" },
  vzp_change_type: { added: "Přidáno", removed: "Vyřazeno", changed: "Změněno" },
  vzp_approval_flag: { Z: "Ano" },
  clinic_facility_kind: {
    hospital: "Nemocnice",
    polyclinic: "Poliklinika",
    practice: "Samostatná ordinace",
  },
  e10_specialty_group: {
    core_diabetes: "Diabetologie a interna",
    primary_care: "Praktičtí lékaři",
    screening_complications: "Komplikace a screening",
    multidisciplinary: "Další obory",
    inpatient_acute: "Nemocnice a urgentní příjem",
    diagnostics_nursing: "Laboratoře a ošetřovatelství",
  },
  prescribing_site_type: {
    cds_centre: "Centrum ČDS",
    diabetology: "Diabetologie",
    paediatrics: "Dětské lékařství",
    other: "Ostatní",
  },
  persistence_device: { pump: "Pumpa", sensor: "Senzor" },
  devices_monthly_scope: {
    all_diagnoses_nr0430: "Všechny diagnózy",
    e10_nr0468: "Jen diagnóza E10",
  },
  insulin_container: { pen: "Pero", cartridge: "Zásobník", vial: "Lahvička" },
  glucagon_form: { injection: "Injekce", nasal: "Do nosu" },
  // A changelog row names the VZP field that changed; "record" means the whole item.
  vzp_changed_field: { record: "Celá položka" },
};

/** Which vocabulary a field uses on every sheet, unless a dataset override applies. */
const FIELD_VOCABULARY: Record<string, string> = {
  category: "device_category",
  device_category: "device_category",
  device: "persistence_device",
  insulin_group: "insulin_group",
  product_class: "insulin_product_class",
  cohort: "ndr_cohort",
  cohort_id: "closed_transition_cohort",
  sex: "sex_stratum",
  age_band: "age_band",
  suppression_flag: "suppression_flag",
  change_type: "vzp_change_type",
  approval_flag: "vzp_approval_flag",
  facility_kind: "clinic_facility_kind",
  specialty_group: "e10_specialty_group",
  site_type: "prescribing_site_type",
  source_scope: "devices_monthly_scope",
  container: "insulin_container",
  form: "glucagon_form",
  changed_field: "vzp_changed_field",
};

const DATASET_FIELD_VOCABULARY: Record<string, Record<string, string>> = {
  "sukl-insulin-dispensing-by-region": { insulin_group: "sukl_insulin_group" },
};

/** Age ranges such as 0-19 or 60+ are already readable and stay as they are. */
const KEEP_AS_IS = /^\d+(?:[-–]\d+|\+)$/;

/**
 * Vocabulary for a field on a sheet, or undefined when the cell shows the stored value. A field with
 * a `<field>_label_cs` neighbour keeps its code, because the Czech wording is already one column over.
 */
export function excelValueVocabulary(spec: DatasetSpec, fieldName: string): string | undefined {
  if (spec.fields.some((f) => f.name === `${fieldName}_label_cs`)) return undefined;
  return DATASET_FIELD_VOCABULARY[spec.name]?.[fieldName] ?? FIELD_VOCABULARY[fieldName];
}

/**
 * Czech display value for one string cell. An unknown code falls back to the code itself, so a new
 * value never hides data; the guard test fails until it gets a label.
 */
export function excelDisplayValueCs(vocabulary: string | undefined, value: string): string {
  if (!vocabulary || value === "") return value;
  const label = EXCEL_VALUE_LABELS_CS[vocabulary]?.[value];
  if (label) return label;
  if (vocabulary === "vzp_changed_field" && FIELD_LABELS_CS[value]) return FIELD_LABELS_CS[value]!;
  return value;
}

/** True when the value is shown as is on purpose (an age range), not because a label is missing. */
export function isExcelValueKeptAsIs(vocabulary: string, value: string): boolean {
  return KEEP_AS_IS.test(value) || (vocabulary === "vzp_changed_field" && !!FIELD_LABELS_CS[value]);
}
