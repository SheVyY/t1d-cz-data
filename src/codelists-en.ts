// US English codelist labels matching every categorical code emitted into data/processed/codelists.csv.
import { CZ_DISTRICTS } from "./districts.ts";
import { AGE_GROUP_LABELS } from "./uzis-stream.ts";

const CODELIST_LABELS_EN: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  device_category: {
    cgm_sensor: "CGM / FGM glucose sensors",
    cgm_transmitter_receiver: "CGM transmitters and receivers",
    cgm_signal_code: "CGM / FGM prior-authorization signal codes",
    insulin_pump: "Insulin pumps (including patch pumps)",
    pump_consumables: "Infusion sets, cannulas, and reservoirs for insulin pumps",
    test_strips: "Diagnostic test strips (blood glucose / ketones)",
    glucometer: "Blood glucose meters",
    pens_needles_lancets: "Insulin pens, needles, syringes, and lancets",
    non_diabetes_infusion: "Non-diabetes infusion pumps and sets (CADD / immunoglobulins)",
    non_group05_e10: "Non-Group-05 devices billed with E10 (for example orthopedic footwear)",
    other_diabetes: "Other diabetes medical devices (Group 05)",
  },
  insulin_group: {
    fast_bolus: "Fast-acting bolus insulins (A10AB)",
    intermediate: "Intermediate-acting insulins (A10AC)",
    premix: "Premixed / combined insulins (A10AD)",
    long_basal: "Long-acting / basal insulins (A10AE)",
    basal_glp1_combo: "Fixed-ratio basal insulin + GLP-1 RA combinations (A10AE5*, primarily T2D)",
    inhaled: "Inhaled insulins (A10AF)",
    glucagon: "Glucagon (H04AA01)",
    other_insulin: "Other insulins (A10A)",
  },
  insulin_product_class: {
    glucagon_nasal: "Rescue nasal glucagon (Baqsimi, H04AA01)",
    glucagon_injectable: "Rescue injectable glucagon (GlucaGen HypoKit and others, H04AA01)",
    ultrarapid_bolus: "Second-generation ultra-rapid prandial insulin analogs (Fiasp, Lyumjev)",
    standard_rapid_bolus:
      "Standard rapid-acting prandial insulin analogs (NovoRapid, Humalog, Apidra, and others)",
    second_gen_basal: "Second-generation basal insulin analogs (Toujeo U300, Tresiba, Awiqli)",
    first_gen_basal: "First-generation basal insulin analogs (Lantus, Abasaglar, Levemir, Semglee)",
    human_or_premix: "Human and premixed insulins (A10AB01, A10AC, A10AD)",
    basal_glp1_combo:
      "Fixed-ratio basal insulin + GLP-1 RA combinations (Xultophy, Suliqua, primarily T2D)",
  },
  insulin_atc7: {
    A10AB01: "insulin human (fast-acting)",
    A10AB04: "insulin lispro",
    A10AB05: "insulin aspart",
    A10AB06: "insulin glulisine",
    A10AC01: "insulin human (intermediate-acting NPH)",
    A10AD01: "insulin human (premixed / combined)",
    A10AD04: "insulin lispro (premixed / combined)",
    A10AD05: "insulin aspart (premixed / combined)",
    A10AD06: "insulin degludec + insulin aspart",
    A10AE04: "insulin glargine",
    A10AE05: "insulin detemir",
    A10AE06: "insulin degludec",
    A10AE07: "insulin icodec",
    A10AE54: "insulin glargine + lixisenatide (T2D fixed combination)",
    A10AE56: "insulin degludec + liraglutide (T2D fixed combination)",
    A10AF01: "insulin human (inhaled)",
    H04AA01: "glucagon",
  },
  ndr_cohort: {
    youth_0_19_insulin_only:
      "Children and adolescents aged 0-19 on insulin monotherapy (A10A without A10B)",
    youth_0_19: "All insured patients aged 0-19 in NDR (including non-insulin therapy)",
    insulin_only_0_39: "Insulin-only cohort aged 0-39 (A10A without A10B)",
    insulin_only_all: "All-age insulin-only cohort (A10A without A10B)",
    all_dm: "All patients with diabetes mellitus in Czechia (NDR)",
  },
  region_nuts3: {
    CZ010: "Prague",
    CZ020: "Central Bohemia",
    CZ031: "South Bohemia",
    CZ032: "Plzeň",
    CZ041: "Karlovy Vary",
    CZ042: "Ústí nad Labem",
    CZ051: "Liberec",
    CZ052: "Hradec Králové",
    CZ053: "Pardubice",
    CZ063: "Vysočina",
    CZ064: "South Moravia",
    CZ071: "Olomouc",
    CZ072: "Zlín",
    CZ080: "Moravian-Silesian",
    CZ099: "Unknown / outside Czechia",
  },
  key_diabetology_procedure: {
    "13021": "Full diabetologist examination",
    "13022": "Targeted diabetologist examination",
    "13023": "Follow-up diabetologist examination",
    "13024": "Diabetic foot syndrome risk assessment",
    "13025": "Islet of Langerhans transplantation",
    "13026": "Computer-assisted evaluation of blood glucose meter profiles",
    "13051": "Targeted diabetes self-management education",
    "13053": "Structured team-based group diabetes education",
    "13055": "Physician treatment of diabetic foot syndrome",
    "13065": "Transcutaneous oxygen pressure measurement (TcPO2, single limb)",
    "13067": "Wound treatment and dressing with amniotic membrane application",
    "13073": "Fabrication of specialized contact casts and offloading splints for diabetic foot",
    "13075": "Professional continuous glucose monitoring using a glucose sensor",
    "13077": "Repeated continuous glucose monitoring using a glucose sensor",
    "13078": "Implantation of a subcutaneous glucose sensor",
    "13079": "Explantation of a subcutaneous glucose sensor",
    "13081": "Insulin pump settings optimization",
    "13082": "Assessment of a patient at risk of impaired awareness of hypoglycemia",
    "13083": "Setup of a bolus calculator for flexible insulin dosing",
    "13111": "(VZP) Signal procedure for HbA1c below 53 mmol/mol",
    "13112": "(VZP) Signal procedure for HbA1c from 53 to 56 mmol/mol",
    "13113": "(VZP) Signal procedure for HbA1c from 56 to 60 mmol/mol",
    "13114": "(VZP) Signal procedure for HbA1c at or above 60 mmol/mol",
    "13117": "(VZP) Diabetic retinopathy screening using AI retinal image analysis: positive",
    "13118": "(VZP) Diabetic retinopathy screening using AI retinal image analysis: negative",
    "13119": "(VZP) Diabetic retinopathy screening using AI retinal image analysis: ungradable",
    "06130":
      "Podiatric nurse care of hyperkeratosis and pre-ulcerative lesions in diabetes (specialty 911)",
    "06131": "Specialized nursing care of diabetic foot ulceration (specialty 911)",
    "06145": "Re-education of a patient with diabetes mellitus and family members (specialty 911)",
  },
  prescribing_site_type: {
    cds_centre: "Care site of a provider operating an accredited CDS Diabetes Center",
    diabetology: "Diabetology (specialty 103) outside CDS Diabetes Center providers",
    paediatrics: "Pediatrics (specialty 301) outside CDS Diabetes Center providers",
    other: "Other medical specialties outside CDS Diabetes Center providers",
  },
  e10_specialty_group: {
    core_diabetes: "Diabetology, endocrinology, internal medicine, and outpatient pediatrics",
    primary_care: "Primary care (general practitioners and pediatric primary care)",
    screening_complications:
      "Screening and treatment of organ complications (ophthalmology, vascular, nephrology, neurology)",
    multidisciplinary:
      "Psychology, nutrition therapy, gynecology, clinical pharmacy, and physiotherapy",
    inpatient_acute: "Emergency departments and acute hospital inpatient wards",
    diagnostics_nursing: "Laboratory and imaging diagnostics and nursing care",
  },
  prescriber_region_extra: {
    multi: "Provider operating registered care sites across multiple Czech regions",
    unknown: "Provider not found in UZIS NRPZS",
  },
  prescribing_age_group: {
    "0-19": "Ages 0 to 19 years (NZIS 66000009 and 66010019)",
    "20+": "Ages 20 years and older (remaining NZIS age groups)",
  },
  suppression_flag: {
    none: "No < 5 suppression (all cells >= 5 or 0; for an unclosed follow-up year such as 2025 Y+1, empty cells denote not_yet_observable)",
    partial:
      "Partial suppression (at least one metric hidden under primary, complementary, or secondary < 5 SDC; public flag intentionally does not distinguish them)",
    primary:
      "Full-row suppression (total count of patients, episodes, or packages hidden under < 5 SDC including complementary suppression against back-calculation)",
  },
  vzp_change_type: {
    added: "Newly added item in the current VZP CR PZT catalog edition",
    removed: "Removed item no longer listed in the current VZP CR PZT catalog edition",
    changed:
      "Updated price, reimbursement, name, limit, or classification of an existing VZP CR PZT item",
  },
  vzp_prescription_limit: {
    DIA: "Diabetology (specialty 103; multiple specialties in one column are sorted alphabetically and comma-separated, for example DIA, INT, PRL)",
    INT: "Internal medicine (specialty 101)",
    PRL: "General practice (specialty 001)",
    J4: "Pediatric endocrinology and diabetology / pediatrician with specialized qualification",
    ALG: "Allergology and clinical immunology (for Group 05 non-insulin infusion sets)",
    HEM: "Hematology and transfusion medicine (for Group 05 non-insulin infusion sets)",
    ONK: "Clinical oncology (for Group 05 non-insulin infusion sets)",
    KAR: "Cardiology (for CADD infusion pumps indicated for pulmonary hypertension)",
  },
  vzp_approval_flag: {
    Z: "Requires insurer medical-reviewer prior authorization (LIM1 = Z)",
  },
  vzp_pack_type: {
    ks: "Single piece (VZP TBAL)",
    bal: "Multi-unit package (VZP TBAL; unit count in pack_size / MJD)",
    set: "Set / infusion set (VZP TBAL)",
    sys: "Complete system / kit (VZP TBAL)",
  },
  vzp_unit: {
    ks: "Piece (VZP measurement unit MJ)",
    set: "Set (VZP measurement unit MJ)",
  },
  document_type: {
    "10": "Document 10: prescription for a medicinal product (eRecept; diagnosis often blank; reflects item-level prescription diagnosis, not necessarily main clinical diagnosis)",
    "12": "Document 12: voucher for eyeglasses and optical aids",
    "13": "Document 13: voucher for medical and orthopedic devices (ePoukaz; Group 05 has 99.999% diagnosis completion; reflects voucher diagnosis, not necessarily main clinical diagnosis)",
    "14": "Document 14: voucher for phoniatric / hearing devices",
    "99": "Document 99: other billing document type in UZIS NRHZS",
    "03": "Document 03: separately billed medicinal product (ZULP) or medical material (ZUM)",
  },
  transition_sex: {
    all: "All insured patients (men and women)",
    male: "Men (free of gestational diabetes mellitus bias)",
    female: "Women",
  },
  sex_stratum: {
    all: "All insured patients (t1d-ndr-transition, t1d-ndr-age-sex-tech)",
    male: "Men (pohlavi = 1)",
    female: "Women (pohlavi = 2)",
  },
  age_band_ndr: {
    "0-19": "Children and adolescents aged 0-19 (NDR age-sex-tech)",
    "20-29": "Young adults aged 20-29 (NDR age-sex-tech)",
    "30-39": "Adults aged 30-39 (NDR age-sex-tech)",
    "40-49": "Adults aged 40-49 (NDR age-sex-tech)",
    "50-59": "Adults aged 50-59 (NDR age-sex-tech)",
    "60+": "Older adults aged 60+ (NDR age-sex-tech)",
  },
  age_band_ndr_strict: {
    all: "All ages (t1d-ndr-strict-insulin-only)",
    "0-19": "Children and adolescents aged 0-19 (t1d-ndr-strict-insulin-only)",
    "20-39": "Adults aged 20-39 (t1d-ndr-strict-insulin-only)",
    "40-59": "Adults aged 40-59 (t1d-ndr-strict-insulin-only)",
    "60+": "Older adults aged 60+ (t1d-ndr-strict-insulin-only)",
  },
  age_band_ndr_persistence: {
    all: "All ages (t1d-ndr-device-persistence)",
    "0-19": "Children and adolescents aged 0-19 (t1d-ndr-device-persistence)",
    "20-39": "Adults aged 20-39 (t1d-ndr-device-persistence)",
    "40+": "Adults aged 40+ (t1d-ndr-device-persistence)",
  },
  age_band_hosp_commuting: {
    all: "All ages (t1d-hospitalizations-commuting-by-region)",
    "0-19": "Children and adolescents aged 0-19 (t1d-hospitalizations-commuting-by-region)",
    "20+": "Adults aged 20+ (t1d-hospitalizations-commuting-by-region)",
  },
  persistence_device: {
    pump: "Insulin pump or its supplies (DM_prostredky_IP)",
    sensor: "CGM or FGM sensor (DM_prostredky_CGM, DM_prostredky_FGM)",
  },
  age_band_deaths: {
    all: "All ages (t1d-deaths-underlying-cause)",
    "0-39": "Children and young adults aged 0-39 (t1d-deaths-underlying-cause)",
    "40-59": "Adults aged 40-59 (t1d-deaths-underlying-cause)",
    "60+": "Older adults aged 60+ (t1d-deaths-underlying-cause)",
  },
  age_band_ndr_smr: {
    all: "All ages (t1d-ndr-mortality-smr)",
    "0-39": "Children and young adults aged 0-39 (t1d-ndr-mortality-smr)",
    "40-59": "Adults aged 40-59 (t1d-ndr-mortality-smr)",
    "60+": "Older adults aged 60+ (t1d-ndr-mortality-smr)",
  },
  hospital_type: {
    all: "All acute inpatient hospital facilities",
    faculty: "University (teaching) hospitals",
    other: "Other hospitals and inpatient facilities",
  },
  icd10_diabetes_type: {
    E10: "Type 1 diabetes mellitus (T1D; autoimmune, including part of LADA)",
    E11: "Type 2 diabetes mellitus (T2D; including part of LADA/MODY)",
    E12: "Malnutrition-related diabetes mellitus",
    E13: "Other specified diabetes mellitus (type 3c / pancreatogenic, CFRD, PTDM, part of MODY)",
    E14: "Unspecified diabetes mellitus",
    O24: "Diabetes mellitus in pregnancy (gestational and pre-existing diabetes)",
    P70: "Transitory disorders of carbohydrate metabolism specific to fetus and newborn",
  },
  clinic_facility_kind: {
    hospital: "Hospital (university, regional, or specialized)",
    polyclinic: "Polyclinic / outpatient care provider / health center",
    practice: "Standalone specialist outpatient practice (legal entity)",
  },
  closed_transition_cohort: {
    cohort_2018_age14:
      "Closed cohort of 14-year-olds on insulin monotherapy in 2018 (followed 2018-2025, ages 14-21)",
    cohort_2018_age16:
      "Closed cohort of 16-year-olds on insulin monotherapy in 2018 (followed 2018-2025, ages 16-23)",
  },
};

const DISTRICT_NAME_EN_OVERRIDES: Readonly<Record<string, string>> = {
  CZ0100: "Prague",
  CZ0209: "Prague-East",
  CZ020A: "Prague-West",
  CZ0323: "Plzeň-City",
  CZ0324: "Plzeň-South",
  CZ0325: "Plzeň-North",
  CZ0642: "Brno-City",
  CZ0643: "Brno-Country",
  CZ0806: "Ostrava-City",
  CZ0999: "Unknown / outside Czechia",
};

/** Resolves the US English label for a codelist entry; throws if unmapped. */
export function codelistLabelEn(codelist: string, code: string): string {
  if (codelist === "district_lau1") {
    const label = DISTRICT_NAME_EN_OVERRIDES[code] ?? CZ_DISTRICTS[code];
    if (label) return label;
  }
  if (codelist === "nzis_age_group") {
    const raw = AGE_GROUP_LABELS[Number(code)];
    if (raw) return raw === "neuvedeno" ? "unknown" : raw;
  }
  if (codelist === "age_band_hosp") {
    return "5-year NRHOSP hospitalization age band (" + code + " years)";
  }
  const label = CODELIST_LABELS_EN[codelist]?.[code];
  if (!label) {
    throw new Error("Missing English codelist label for " + codelist + "." + code);
  }
  return label;
}
