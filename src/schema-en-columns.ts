// Canonical US English column descriptions for all 48 published datasets (ADA/EASD/ISPAD terminology).
// Per-dataset contextual overrides live in schema-en-overrides.ts to keep both modules compact.
import { DATASET_COLUMN_EN } from "./schema-en-overrides.ts";
import type { FieldSpec } from "./schema-types.ts";

export const COMMON_COLUMN_EN: Readonly<Record<string, string>> = {
  active_in_current_vzp:
    "Whether the 7-digit VZP code is active in the current VZP CR medical device catalog.",
  acute_cases:
    "Acute hospitalization episodes with primary ICD-10 diagnosis E10 (not unique patients; empty when suppressed under < 5 SDC).",
  adult: "Exact specialty match for adult endocrinology and diabetology in UZIS NRPZS.",
  adult_40_59_cases:
    "Acute hospitalization episodes for patients aged 40 to 59 years (empty when suppressed under < 5 SDC).",
  adult_40_59_mean_intensive_days:
    "Mean ICU and ARO intensive-care days per hospitalization episode for patients aged 40 to 59 years (empty when suppressed under < 5 SDC).",
  adult_40_59_mean_stay_days:
    "Mean hospital length of stay in days for patients aged 40 to 59 years (empty when suppressed under < 5 SDC).",
  adult_centres:
    "Accredited adult Diabetes Centers of the Czech Diabetes Society (CDS) in the region (20 nationwide).",
  adult_diabetology_sites:
    "Registered care sites offering adult endocrinology and diabetology in NRPZS (site count, not FTE capacity).",
  after_value:
    "New field value after the VZP catalog change (populated for change_type = changed).",
  age: "Exact patient age on December 31 (14 to 25 years).",
  age_30_plus_cases:
    "Acute hospitalization episodes among women aged 30 years and older (empty when suppressed under < 5 SDC).",
  age_band: "Age band on December 31 (see codelists.csv for table-specific bands).",
  age_from: "Lower bound of the 5-year age band in years, used for numeric sorting.",
  age_group: "Human-readable 10-year NZIS age group label (for example 0-9, 10-19).",
  age_group_code: "8-digit NZIS 10-year age group code (for example 66000009 = 0 to 9 years).",
  all_dm_patients:
    "All patients recorded in the Czech National Diabetes Register (NDR) in the calendar year, age band, and sex stratum (share denominator; empty when suppressed under < 5 SDC).",
  annual_avg_persistent:
    "Mean annual count of persistent insulin-only new entries across the multi-year observation window (empty when suppressed under < 5 SDC).",
  annual_uhs_limit_czk:
    "Combined annual statutory reimbursement cap (UHS) in CZK incl. 12% VAT (Act No. 288/2025 Sb.: 05.02.04.02 = 36,433.84 CZK; 05.02.05.01 = 53,144 CZK for standard T1D, pediatric, and pregnancy indications, 38,959.84 CZK for lines 11 to 14; null for signal codes).",
  approval_flag: "Mandatory insurer medical-reviewer prior authorization flag (LIM1 = Z).",
  asr_esp2013_ci_high:
    "Upper bound of the 95% Fay-Feuer gamma confidence interval for the ESP 2013 age-standardized rate per 100,000 inhabitants.",
  asr_esp2013_ci_low:
    "Lower bound of the 95% Fay-Feuer gamma confidence interval for the ESP 2013 age-standardized rate per 100,000 inhabitants.",
  atc: "WHO ATC medication code (A10A* insulins or H04AA01 glucagon).",
  baseline_insulin_only_patients:
    "Unique insulin-treated patients in year Y who entered NDR on insulin monotherapy with no prior or same-year non-insulin antidiabetics (empty when suppressed under < 5 SDC).",
  baseline_patients:
    "Fixed count of unique insured patients enrolled in the closed cohort in entry_year (intention-to-treat denominator; empty when suppressed under < 5 SDC).",
  before_value:
    "Previous field value before the VZP catalog change (populated for change_type = changed).",
  both_diabetology_sites:
    "Registered care sites offering both adult and pediatric endocrinology and diabetology (for example university and regional hospitals).",
  care_gap_next_year:
    "Patients with no NDR record in the following calendar year (empty when suppressed under < 5 SDC).",
  care_gap_pct:
    "Year-over-year share of eligible patients without an NDR record in the following year (%; empty when suppressed under < 5 SDC).",
  category:
    "Standardized Group 05 diabetes medical device category from codelist device_category (cgm_sensor, insulin_pump, etc.).",
  category_label_cs: "Czech display label of the medical device category.",
  cgm_share_ci_high:
    "Upper bound of the 95% Wilson confidence interval for the combined CGM/FGM sensor share pct_any_sensor (%).",
  cgm_share_ci_low:
    "Lower bound of the 95% Wilson confidence interval for the combined CGM/FGM sensor share pct_any_sensor (%).",
  change_type: "VZP catalog change type from codelist vzp_change_type: added, removed, or changed.",
  changed_field:
    "Changed field name in the VZP catalog (record for added or removed entries; tracked field name for changed entries).",
  clinics_per_1000_ndr:
    "Crude count of registered diabetology care sites per 1,000 insulin-only NDR patients (insulin_only_all, latest closed year; not FTE capacity or CZSO population rate).",
  clinics_per_100k:
    "Registered diabetology care sites (NRPZS) per 100,000 regional inhabitants (latest closed NDR year).",
  cohort: "NDR register cohort from codelist ndr_cohort.",
  cohort_id:
    "Closed longitudinal transition cohort identifier (cohort_2018_age14 or cohort_2018_age16).",
  contacts:
    "Total reported patient healthcare contacts for the procedure (empty when suppressed under < 5 SDC).",
  container: "Dispensed insulin container type from SUKL DLP: pen, cartridge, vial, or other.",
  csu_pop_midyear:
    "Denominator: mid-year Czech population on July 1 of the reference year by 5-year age band and sex from CZSO OBY02D (IndicatorType 9379).",
  current_version: "New VZP CR PZT catalog edition number (for example 1151).",
  death_years: "Five consecutive calendar years of death (for example 2021-2025).",
  deaths_e10: "Deaths with underlying cause E10 (type 1 diabetes).",
  deaths_e10_e14: "Deaths with underlying cause E10 to E14 (any diabetes).",
  deaths_e11_e14:
    "Deaths with underlying cause E11 to E14 (type 2, other and unspecified diabetes).",
  deaths_in_year:
    "All-cause deaths in the calendar year among patients recorded in NDR during that year (lower than total UZIS NR-18-02 mortality, which also counts patients treated only in the prior year; empty when suppressed under < 5 SDC).",
  device_category:
    "Medical device category from codelist device_category: insulin_pump, pump_consumables, cgm_sensor, or cgm_transmitter_receiver.",
  discharge_years: "Five consecutive calendar years of hospital discharge (for example 2021-2025).",
  distinct_procedure_codes:
    "Count of distinct Czech SZV healthcare procedure codes billed under primary diagnosis E10 in the specialty.",
  distributor: "Czech notifier or distributor identifier (OHL) from the VZP CR catalog.",
  district_code: "Czech LAU-1 district code (CZ0100 to CZ0806, 77 districts).",
  district_name: "Official Czech LAU-1 district name (CZSO CIS0101).",
  document_type:
    "UZIS NRHZS billing document type code (for example 13 = medical device voucher, 10 = prescription, 03 = separately billed drug or material ZULP/ZUM).",
  education_sites:
    "Unique CDS-guaranteed diabetes education sites in the region after deduplicating identical listings (46 nationwide).",
  effective_date:
    "Effective date of the current listing or price update in the VZP CR catalog (DAT, ISO-8601 YYYY-MM-DD; stored as ISO string in Parquet).",
  eligible_next_year:
    "Living patients eligible for follow-up in the following calendar year (empty when 1 to 4 deaths are suppressed under < 5 SDC).",
  entry_age: "Exact patient age at cohort enrollment in entry_year (14 or 16 years).",
  entry_year: "Baseline calendar year of cohort enrollment (2018).",
  expected_deaths:
    "Expected all-cause deaths under general Czech population mortality for the same age, sex, and year (sum of qx from CZSO OBY04BCR life tables; empty when suppressed under < 5 SDC).",
  facility_kind: "Simplified facility category for map display: hospital, polyclinic, or practice.",
  facility_type: "Official healthcare facility type from UZIS NRPZS (ZZ_druh_nazev).",
  female_cases:
    "Hospitalization episodes among women (pohlavi = 2; empty when suppressed under < 5 SDC).",
  followed_patients:
    "People first reimbursed in the given years who have a register record in all three following years (empty when suppressed under < 5 SDC).",
  form: "Dispensed rescue glucagon formulation from SUKL DLP: injection or nasal.",
  group_code: "Main VZP CR medical device group code (05 = diabetes devices).",
  has_registered_paediatric_specialty:
    "Whether the district has at least one registered care site with standalone pediatric endocrinology and diabetology in NRPZS.",
  hba1c_lab_patients_81449:
    "Unique patients with laboratory HbA1c procedure 81449 billed under the primary ICD-10 diagnosis (NR-04-77; empty when suppressed under < 5 SDC).",
  hosp_e10_per_100k:
    "Crude ICD-10 E10 hospitalization episodes (NR-05-01) per 100,000 regional inhabitants.",
  hosp_per_1000_ndr:
    "Crude ICD-10 E10 hospitalization episodes per 1,000 insulin-only NDR patients in the same year and region (insulin_only_all; null when numerator or denominator is suppressed).",
  hospital_type:
    "Acute inpatient hospital category from codelist hospital_type: all, faculty (university hospitals), or other (other hospitals and facilities).",
  hospital_type_label_cs: "Czech display label of the acute inpatient hospital type.",
  hospitalizations_total:
    "Completed hospitalization episodes with the given primary ICD-10 diagnosis (NR-05-01; null for unclosed years or when suppressed under < 5 SDC).",
  hospitalizations_urgent:
    "Emergency (unscheduled) hospitalization admissions (druh_prijeti = 1; empty when suppressed under < 5 SDC).",
  hospitalizations_urgent_pct:
    "Share of emergency (unscheduled) admissions among hospitalization episodes for the given diabetes type (%).",
  icd10:
    "ICD-10 diagnosis code reported on the billing document or line item (E10, E100 to E109, or 5-character subcodes such as E1074).",
  icd10_code: "Primary ICD-10 diagnosis code.",
  icu_days: "Intensive care unit (ICU) bed days (empty when suppressed under < 5 SDC).",
  in_hospital_deaths:
    "In-hospital deaths during hospitalization episodes with primary ICD-10 diagnosis E10.",
  institutional_network_sites:
    "Unique institutional care sites in NRPZS (legal entities without personal academic titles) participating in at least one of the 5 CDS specialized networks.",
  insulin_group:
    "Classified insulin or glucagon group from codelist insulin_group (fast_bolus, long_basal, glucagon, etc.).",
  insulin_only_0_39_patients:
    "Insulin-only NDR patients aged 0 to 39 years (empty when suppressed under < 5 SDC).",
  insulin_only_0_39_per_100k:
    "Crude prevalence of the insulin-only cohort aged 0 to 39 years per 100,000 inhabitants aged 0 to 39 years.",
  insulin_only_all_asr_esp2013:
    "Directly age-standardized prevalence rate using the European Standard Population 2013 (18 five-year age bands) per 100,000 inhabitants.",
  insulin_only_all_crude_per_100k:
    "Crude prevalence of the all-age insulin-only cohort per 100,000 inhabitants.",
  insulin_only_all_patients:
    "All-age insulin-only NDR patients (empty when suppressed under < 5 SDC).",
  insulin_only_patients:
    "Broader single-year comparison cohort of patients treated with insulin only in the given year regardless of other years (matches insulin_only_all in t1d-ndr-trends for all/all).",
  insurer_code:
    "Three-digit code of the Czech statutory health insurer (111, 201, 205, 207, 209, 211, 213).",
  insurer_name:
    "Short name of the Czech statutory health insurer (VZP CR, VoZP, CPZP, OZP, ZPS, ZPMV CR, RBP).",
  insurer_share_of_group_czk_pct:
    "Share of the insurer in the national annual reimbursement of the insulin group (%).",
  insurer_share_of_category_czk_pct:
    "Insurer share of national annual reimbursement in the given medical device category (%).",
  intensive_cases:
    "Hospitalization episodes with primary ICD-10 diagnosis E10 involving at least one day in an ICU or ARO unit (not unique patients; empty when suppressed under < 5 SDC).",
  intensive_days:
    "Total intensive-care bed days across ICU and ARO units (OD_ARO_JIP; empty when suppressed under < 5 SDC).",
  is_key_diabetology:
    "Whether the procedure code belongs to the 29 key diabetology procedures (19 specialty 103 codes, 3 nursing specialty 911 codes, and 7 VZP-specific codes 13111-13114, 13117-13119); false for routine top-20 or always-retained screening codes (81675, 81449, 09543, 01445).",
  lat: "WGS-84 latitude from UZIS NRPZS (ZZ_GPS; null for university hospitals lacking GPS coordinates in the source register).",
  lon: "WGS-84 longitude from UZIS NRPZS (ZZ_GPS; null for university hospitals lacking GPS coordinates in the source register).",
  male_cases:
    "Hospitalization episodes among men (pohlavi = 1; empty when suppressed under < 5 SDC).",
  manufacturer:
    "Readable manufacturer or brand name (mapped from VZP VYR or distributor OHL, matching vzp-diabetes-devices.manufacturer_name).",
  manufacturer_name:
    "Readable manufacturer or brand name (mapped from VZP VYR code or distributor OHL; replaced by VYR code for natural persons).",
  max_copay_czk:
    "Maximum statutory copayment per package in CZK incl. 12% VAT for reimbursed items (upper bound MFC minus UHR1 when reimbursement_czk > 0).",
  max_month: "Highest closed calendar month included in the reference year (1 to 12).",
  max_price_czk: "Maximum statutory price per package in CZK incl. 12% VAT (VZP MFC).",
  max_quarter: "Highest closed calendar quarter included in the reference year (1 to 4).",
  max_unique_patients_single_code:
    "Maximum unique patients billed under any single procedure code in the specialty (lower bound on unique patients; never sum across codes).",
  mean_intensive_days:
    "Mean ICU and ARO intensive-care days per hospitalization episode (empty when suppressed under < 5 SDC).",
  mean_length_of_stay_days:
    "Mean hospital length of stay in days (total_bed_days divided by acute_cases; empty when suppressed under < 5 SDC).",
  mean_monthly_persons:
    "Mean insured persons per month (person_months divided by months_covered; upper bound on unique individuals because a patient receiving multiple codes or prescribers in a month is counted multiple times).",
  medicine_name:
    "Medicinal product name from SUKL / UZIS CR (for example BAQSIMI, GLUCAGEN HYPOKIT, FIASP FLEXTOUCH).",
  month: "Calendar month (1 to 12).",
  months_covered:
    "Number of calendar months covered by the source file in the reference year (fewer than 12 indicates a provisional partial year).",
  municipality: "Municipality of the registered care site from UZIS NRPZS (ZZ_obec).",
  name: "Commercial product name of the medical device in the VZP CR catalog.",
  national_out_of_district_prescribing_pct:
    "National share of packages prescribed outside the patient's district of residence for the year and category, computed across all districts before suppression (identical on all rows of the year and category).",
  new_patients:
    "Newly recorded children and adolescents aged 0 to 19 years on insulin monotherapy in year Y0 after the 3-year washout window 2010 to 2012 (Y0 share denominator; empty when suppressed under < 5 SDC).",
  new_patients_y0:
    "Newly recorded insulin-only patients in year Y0 after the 5-year washout window 2010 to 2014 per NZIP 1768 (includes transient gestational diabetes among women aged 20 to 39; empty when suppressed under < 5 SDC).",
  nutrition_sites:
    "Extended diabetology clinics with a registered dietitian (joint CDS and VZP CR program; 11 nationwide).",
  observed_deaths:
    "Observed all-cause deaths in the calendar year from NDR (rok_umrti equals year; 4.3% to 7.0% below total UZIS NR-18-02 mortality; empty when suppressed under < 5 SDC).",
  observed_in_ndr:
    "Cohort members observed in NDR during the given calendar year (empty when 1 to 4 exits or deaths are suppressed under < 5 SDC).",
  observed_next_year:
    "Patients also observed in NDR in the following calendar year (empty when suppressed under < 5 SDC).",
  observed_y1:
    "Children and adolescents from the entry-year cohort observed in NDR in the following year Y+1 (conditional Y+1 share denominator; empty when suppressed or not yet observable).",
  other_admission_cases:
    "Other hospitalization admission types including transfers (druh_prijeti = 3; empty when suppressed under < 5 SDC).",
  other_region_cases: "Acute hospitalization episodes in a hospital in another region.",
  out_of_district_dispensing_pct:
    "Share of packages dispensed by a pharmacy or dispensary outside the patient's district of residence (%; empty when suppressed under < 5 SDC).",
  out_of_district_prescribed_packages:
    "Packages prescribed by a care site in a different Czech district than the patient's residence (empty when suppressed under < 5 SDC).",
  out_of_district_prescribing_pct:
    "Share of packages prescribed outside the patient's district of residence (% commuting for prescription; empty when suppressed under < 5 SDC).",
  out_of_region_prescribing_pct:
    "Share of packages prescribed outside the patient's region of residence (% inter-regional commuting; empty when suppressed under < 5 SDC).",
  outpatient_complex_patients_13021:
    "Unique patients receiving a full diabetologist examination (SZV procedure 13021, NR-04-77; empty when suppressed under < 5 SDC).",
  outpatient_diab_patients_13022:
    "Unique patients receiving a targeted diabetologist examination (SZV procedure 13022, NR-04-77; empty when suppressed under < 5 SDC).",
  own_region_cases:
    "Acute hospitalization episodes in a hospital in the patient's region of residence.",
  pack_size:
    "Number of measurement units per package in the VZP CR catalog (MJD, for example 5 sensors, 10 infusion sets, 50 test strips).",
  pack_type: "VZP CR package type code (TBAL: bal, ks, set, sys).",
  packages:
    "Total reimbursed or dispensed packages (additive across categories and regions; empty when suppressed under < 5 SDC).",
  paediatric: "Exact specialty match for pediatric endocrinology and diabetology in UZIS NRPZS.",
  paediatric_centres:
    "Accredited pediatric centers of highly specialized diabetes care (CDS VSPC) in the region (6 nationwide).",
  paediatric_clinics_per_100k_youth:
    "Registered care sites with standalone pediatric endocrinology and diabetology per 100,000 inhabitants aged 0 to 19 years (latest closed NDR year).",
  paediatric_diabetology_sites:
    "Registered care sites with standalone pediatric endocrinology and diabetology in NRPZS (site count, not FTE capacity).",
  patient_years:
    "Insulin-only patient-years pooled across the observation window at the given age.",
  patients:
    "Unique patients in the given year and cohort (share denominator; empty when suppressed under < 5 SDC).",
  pct_any_adjunct:
    "Share of the baseline insulin-only cohort receiving any add-on non-insulin antidiabetic drug (%).",
  pct_any_sensor:
    "Share of patients with any reimbursed CGM or FGM glucose sensor (%, denominator patients; empty when suppressed under < 5 SDC).",
  pct_cgm:
    "Share of patients with a reimbursed real-time CGM (rtCGM) sensor (%; empty when suppressed under < 5 SDC).",
  pct_cgm_among_pump:
    "Share of insulin pump users who concurrently received a reimbursed rtCGM sensor in the same year (%).",
  pct_cgm_y0:
    "Share with a reimbursed rtCGM sensor in the year of first NDR record Y0 (%, denominator new_patients).",
  pct_fgm:
    "Share of patients with a reimbursed FGM / isCGM sensor (%; empty when suppressed under < 5 SDC).",
  pct_glp1:
    "Share of the baseline insulin-only cohort receiving an add-on GLP-1 RA or dual GIP/GLP-1 agonist (%).",
  pct_metformin: "Share of the baseline insulin-only cohort receiving add-on metformin (%).",
  pct_e10: "Share of E10 among deaths with underlying cause E10 to E14 (%).",
  pct_other_region:
    "Share of acute hospitalization episodes in another region (%, denominator total_cases).",
  pct_pump:
    "Share of patients with a reimbursed insulin pump or pump consumables (%, denominator patients; empty when suppressed under < 5 SDC).",
  pct_pump_and_cgm:
    "Share of patients concurrently using an insulin pump and rtCGM in the same year (automated insulin delivery / AID proxy, %).",
  pct_pump_and_cgm_y0:
    "Share with both an insulin pump and rtCGM (AID proxy) in year Y0 (%, denominator new_patients).",
  pct_pump_and_cgm_y1:
    "Share with both an insulin pump and rtCGM (AID proxy) in the following year Y+1 (%, conditional denominator observed_y1).",
  pct_pump_ci_high:
    "Upper bound of the 95% Wilson confidence interval for the insulin pump share pct_pump (%).",
  pct_pump_ci_low:
    "Lower bound of the 95% Wilson confidence interval for the insulin pump share pct_pump (%).",
  pct_pump_y0:
    "Share with a reimbursed insulin pump in the year of first NDR record Y0 (%, denominator new_patients).",
  pct_pump_y1:
    "Share with a reimbursed insulin pump in the following year Y+1 (%, conditional denominator observed_y1).",
  pct_retained: "Share of the baseline cohort observed in NDR in the given calendar year (%).",
  pct_sensor_y0:
    "Share with any reimbursed CGM or FGM sensor in the year of first NDR record Y0 (%, denominator new_patients).",
  pct_sensor_y1:
    "Share with any reimbursed CGM or FGM sensor in the following year Y+1 (%, conditional denominator observed_y1).",
  pct_sglt2: "Share of the baseline insulin-only cohort receiving an add-on SGLT2 inhibitor (%).",
  pct_surgery:
    "Share of hospitalization episodes involving a surgical procedure (%; null when suppressed or when total_cases is zero).",
  pct_top_other_region:
    "Share of the most common other region among all episodes of the region's residents (%; empty in the national row).",
  pct_without_device:
    "Share of followed people with no reimbursement of the same device in that year (%, denominator followed_patients; empty when suppressed under < 5 SDC).",
  pct_without_device_ci_high:
    "Upper bound of the 95% Wilson interval of the share without the device (%).",
  pct_without_device_ci_low:
    "Lower bound of the 95% Wilson interval of the share without the device (%).",
  pediatric_unit_days:
    "Intensive-care bed days spent in pediatric ICU, neonatal ICU, and pediatric ARO units combined (empty when suppressed under < 5 SDC).",
  period: "Calendar quarter formatted as YYYY-Q# (for example 2026-Q2).",
  period_months:
    "Statutory replacement cycle (UDO) in months for device renewal or quantity cap (for example 48 months for insulin pumps, 12 months for test strips and needles).",
  persistent_y0_y1:
    "Patients remaining on insulin monotherapy in both year Y0 and year Y+1 (filters out transient gestational diabetes; empty when suppressed under < 5 SDC).",
  person_months:
    "Insured person-months summed across calendar months; one person is counted in each dispensing month and multiple times if receiving multiple codes or prescribers in the same month (not unique annual patients).",
  phone:
    "Provider landline telephone number from NRPZS (institutional provider contact, not necessarily a specific outpatient desk; mobile numbers stripped).",
  planned_cases:
    "Planned (scheduled) hospitalization admissions with primary ICD-10 diagnosis E10 (druh_prijeti = 2; empty when suppressed under < 5 SDC).",
  podiatry_sites: "Registered CDS podiatry clinics in the region (45 nationwide).",
  pop_0_19: "Mid-year population aged 0 to 19 years on July 1 from CZSO OBY02D.",
  pop_0_39: "Mid-year regional population aged 0 to 39 years on July 1 from CZSO OBY02D.",
  pop_total: "Mid-year total population on July 1 from CZSO OBY02D.",
  postcode: "Postal code of the registered care site from UZIS NRPZS (ZZ_PSC).",
  prescribing_sites:
    "Count of distinct prescribing healthcare facilities (ICZ) contributing to the cell (empty when suppressed under < 5 / < 3 ICO SDC).",
  prescription_limit:
    "Tier-1 prescribing specialty restriction (VZP OME1): single code or comma-separated sorted specialty codes from codelists.csv (for example DIA, INT, PRL).",
  prescription_limit_tier2:
    "Tier-2 prescribing specialty restriction (VZP OME2): single code or comma-separated sorted specialty codes from codelists.csv.",
  previous_code: "Previous 7-digit VZP code when an item was renumbered (VZP PKOD).",
  previous_version: "Previous VZP CR PZT catalog edition number (for example 1150).",
  prior_history_years: "Number of prior calendar years of NDR medication history before year Y.",
  procedure_code:
    "5-digit healthcare procedure code from the Czech SZV List of Healthcare Procedures (Ministry of Health / VZP CR).",
  procedure_label: "Short procedure label from the VZP CR procedure codebook.",
  product_class:
    "Clinical product class from codelist insulin_product_class (glucagon_nasal, glucagon_injectable, ultrarapid_bolus, standard_rapid_bolus, second_gen_basal, first_gen_basal, human_or_premix, basal_glp1_combo).",
  provisional:
    "True when the calendar year is a provisional partial year without all quarters or months closed.",
  psychology_paediatric_sites:
    "CDS psychology support sites in the region explicitly serving children and adolescents (7 nationwide).",
  psychology_sites:
    "Unique CDS psychology support sites in the region after deduplicating identical listings (29 nationwide).",
  pump_care_patients_13081:
    "Unique patients with billed insulin pump optimization (SZV procedure 13081, NR-04-77; empty when suppressed under < 5 SDC).",
  quantity: "Reported additive quantity (empty when suppressed).",
  quantity_limit:
    "Statutory quantity cap per replacement cycle in the VZP CR catalog (UDOKS, for example 1 pump, 500 needles, 2,500 test strips).",
  quarter: "Calendar quarter (1 to 4).",
  rate_persistent_ci_high:
    "Upper bound of the 95% Byar Poisson confidence interval for the persistent (Y0 + Y+1) proxy onset rate per 100,000 inhabitants.",
  rate_persistent_ci_low:
    "Lower bound of the 95% Byar Poisson confidence interval for the persistent (Y0 + Y+1) proxy onset rate per 100,000 inhabitants.",
  rate_persistent_per_100k:
    "Proxy incidence rate of persistent insulin-only new entries (Y0 + Y+1) per 100,000 Czech inhabitants of the same year, age band, and sex (denominator csu_pop_midyear from CZSO OBY02D on July 1).",
  rate_y0_ci_high:
    "Upper bound of the 95% Byar Poisson confidence interval for the Y0 proxy onset rate per 100,000 inhabitants.",
  rate_y0_ci_low:
    "Lower bound of the 95% Byar Poisson confidence interval for the Y0 proxy onset rate per 100,000 inhabitants.",
  rate_y0_per_100k:
    "Proxy incidence rate of newly recorded insulin-only cases in year Y0 per 100,000 Czech inhabitants of the same year, age band, and sex (denominator csu_pop_midyear from CZSO OBY02D on July 1).",
  region_code: "Czech NUTS-3 region code (CZ010 to CZ080; CZ099 = unknown or outside Czechia).",
  region_name: "Official Czech NUTS-3 region name.",
  reimbursement_czk: "Health insurer reimbursement in CZK incl. VAT.",
  reimbursement_group: "4-level VZP CR statutory reimbursement group code (UHS).",
  reimbursement_tier2_czk:
    "Tier-2 health insurer reimbursement per package in CZK incl. 12% VAT (VZP UHR2: years 2 to 4 for patch pumps or higher tier for test strips).",
  resuscitation_days:
    "Intensive-care bed days spent in anesthesiology and resuscitation units (ARO; empty when suppressed under < 5 SDC).",
  same_district_prescribed_packages:
    "Packages prescribed by a care site located in the patient's own district of residence (empty when suppressed under < 5 SDC).",
  senior_60_plus_cases:
    "Acute hospitalization episodes for patients aged 60 years and older (empty when suppressed under < 5 SDC).",
  senior_60_plus_mean_intensive_days:
    "Mean ICU and ARO intensive-care days per hospitalization episode for patients aged 60 years and older (empty when suppressed under < 5 SDC).",
  senior_60_plus_mean_stay_days:
    "Mean hospital length of stay in days for patients aged 60 years and older (empty when suppressed under < 5 SDC).",
  sensor_dropped_next_year_pct:
    "Share of sensor users retained in NDR who had no reimbursed sensor in the following calendar year (excludes self-pay; data do not show clinical reason; %; empty when suppressed under < 5 SDC).",
  sex: "Sex stratum: all, male, or female.",
  share_of_0_39_persistent_pct:
    "Share of the 5-year age band among all persistent insulin-only new entries aged 0 to 39 years (%; null for ages 40+).",
  share_of_all_dm_pct:
    "Share of the strict insulin-only cohort among all patients recorded in NDR in the same year, age band, and sex stratum (%, patients divided by all_dm_patients).",
  share_of_year_pct:
    "Share of the 4-character ICD-10 subcode among all acute E10 hospitalization episodes in the calendar year (%).",
  site_id: "Stable healthcare care-site identifier in UZIS NRPZS (ZZ_misto_poskytovani_ID).",
  site_type:
    "Prescribing care-site category from codelist prescribing_site_type: cds_centre, diabetology, paediatrics, or other.",
  smr: "Age- and sex-standardized mortality ratio (SMR = observed_deaths / expected_deaths; 1.00 equals general Czech population mortality; empty when suppressed under < 5 SDC).",
  smr_ci_high: "Upper bound of the 95% Byar Poisson confidence interval for SMR.",
  smr_ci_low: "Lower bound of the 95% Byar Poisson confidence interval for SMR.",
  source_scope:
    "Series scope and source register: all_diagnoses_nr0430 (all Group 05 diagnoses from UZIS NR-04-30, 2021 to 2025) or e10_nr0468 (explicit E10 pumps and CGM from UZIS NR-04-68, 2025 to 2026).",
  specialty_code:
    "3-character contracted medical specialty code under Czech Decree No. 134/1998 Sb. and VZP ODBORN (for example 103, 301, 705).",
  specialty_group:
    "Repository-assigned care specialty group from codelist e10_specialty_group (not part of VZP ODBORN): core_diabetes, primary_care, screening_complications, multidisciplinary, inpatient_acute, or diagnostics_nursing.",
  specialty_name_cs:
    "Czech name of the contracted medical specialty (Decree No. 134/1998 Sb. / VZP ODBORN).",
  specialty_name_en: "English display name of the contracted medical specialty.",
  standard_days:
    "Inpatient bed days spent on standard (non-ICU) hospital wards (empty when suppressed under < 5 SDC).",
  start_years: "Calendar years of the first reimbursed device (for example 2019-2022).",
  street:
    "Street name and building number of the registered care site from UZIS NRPZS (ZZ_ulice + ZZ_cislo_domovni_orientacni).",
  subcode_label_cs: "Czech description of the 4-character ICD-10 diagnosis subcode.",
  subcode_label_en: "English description of the 4-character ICD-10 diagnosis subcode.",
  substance_name:
    "Active pharmaceutical substance name from WHO ATC / SUKL (for example insulin aspart, glucagon).",
  supplement:
    "Product specification or name supplement from the VZP CR catalog (for example wear duration, dimensions, units per pack).",
  suppression_flag:
    "Opaque small-cell statistical disclosure control (< 5 SDC) flag: none, partial, or primary (intentionally does not distinguish primary vs. complementary/secondary suppression).",
  top_dest_district_code:
    "LAU-1 code of the top destination district for out-of-district prescriptions (empty when none or suppressed under < 5 SDC).",
  top_dest_district_name:
    "Name of the top destination district for out-of-district prescriptions (empty when none or suppressed under < 5 SDC).",
  top_dest_share_pct:
    "Share of all district packages prescribed in the top out-of-district destination district (%; empty when none or suppressed under < 5 SDC).",
  top_other_region_cases: "Episodes in the most common other region (empty in the national row).",
  top_other_region_code:
    "NUTS-3 code of the other region with the most episodes (empty in the national row).",
  top_other_region_name:
    "Name of the other region with the most episodes (empty in the national row).",
  top_procedure_code:
    "Czech SZV procedure code with the highest count of unique patients in the specialty.",
  total_bed_days:
    "Total inpatient bed days combining standard wards and ICU/ARO units (empty when suppressed under < 5 SDC).",
  total_cases:
    "Total hospitalization episodes with primary ICD-10 diagnosis E10 (not unique patients; empty when suppressed under < 5 SDC).",
  total_centres:
    "Total accredited CDS Diabetes Centers in the region (adult plus pediatric; 26 nationwide).",
  total_contacts:
    "Sum of billed contacts summed across procedures in the specialty (not unique individuals).",
  total_czk:
    "Total direct reimbursement in CZK without VAT (health services are VAT-exempt; null for point-valued procedures where source field KC is empty).",
  total_packages:
    "Total dispensed packages (mnozstvi) for residents of the district (empty when suppressed under < 5 SDC).",
  total_points:
    "Total billed Czech SZV procedure points (additive; empty when suppressed under < 5 SDC).",
  total_quantity: "Total volume of billed healthcare procedures in the specialty (additive).",
  total_sites:
    "Total unique registered care sites offering adult or pediatric diabetology in NRPZS (site count, not FTE capacity).",
  type_label_cs: "Czech clinical description of the 3-character ICD-10 diabetes category.",
  under_30_cases:
    "Acute hospitalization episodes among women aged 29 years and younger (empty when suppressed under < 5 SDC).",
  unique_patients:
    "Unique patients for the billed procedure in the calendar year (never sum across procedures; empty when 1 to 4 patients are suppressed under < 5 SDC).",
  unique_patients_atc_year:
    "Unique patients in the calendar year for the WHO ATC group (never sum across rows or ATC groups).",
  unique_patients_name_year:
    "Unique patients in the calendar year for the specific medicinal product name (never sum across products or rows).",
  unique_patients_quarter:
    "Unique patients in the calendar quarter for the VZP device code and 10-year age group (never sum across quarters or codes).",
  unique_patients_year:
    "Unique patients in the calendar year for the VZP device code (never sum across codes or rows).",
  unit: "Measurement unit inside a package in the VZP CR catalog (MJ: ks, set, bal).",
  unit_max_copay_czk:
    "Maximum statutory copayment per single measurement unit (max_copay_czk / MJD) in CZK incl. 12% VAT.",
  unit_reimbursement_czk:
    "VZP CR reimbursement per single measurement unit (UHR1 / MJD) in CZK incl. 12% VAT.",
  urgent_cases:
    "Emergency (unscheduled) hospitalization admissions with primary ICD-10 diagnosis E10 (druh_prijeti = 1; empty when suppressed under < 5 SDC).",
  urgent_share_pct:
    "Share of emergency (unscheduled) admissions among all E10 hospitalization episodes (%; empty when suppressed under < 5 SDC).",
  vzp_code: "7-digit VZP CR medical device catalog code.",
  vzp_name:
    "Commercial product name of the medical device from the VZP CR catalog (including historical 2024 to 2025 translations for retired codes).",
  web: "Provider website URL from UZIS NRPZS (unverified as recorded in the register; personal physician domains stripped).",
  window: "Pooled multi-year observation window (for example 2020-2024 or 2015-2024).",
  with_any_adjunct:
    "Patients from the baseline insulin-only cohort receiving at least one add-on non-insulin antidiabetic (A10B* or A10AE5*) in year Y (empty when suppressed under < 5 SDC).",
  with_any_sensor:
    "Patients with any reimbursed CGM or FGM glucose sensor in the calendar year (empty when suppressed under < 5 SDC).",
  with_cgm:
    "Patients with a reimbursed real-time CGM (rtCGM) sensor (DM_prostredky_CGM; empty when suppressed under < 5 SDC).",
  with_cgm_y0:
    "Newly recorded children and adolescents aged 0 to 19 years with reimbursed rtCGM in their entry year Y0 (empty when suppressed under < 5 SDC).",
  with_fgm:
    "Patients with a reimbursed flash glucose monitoring (FGM / isCGM) sensor (DM_prostredky_FGM; empty when suppressed under < 5 SDC).",
  with_fgm_y0:
    "Newly recorded children and adolescents aged 0 to 19 years with reimbursed FGM in their entry year Y0 (empty when suppressed under < 5 SDC).",
  with_glp1:
    "Patients receiving an add-on GLP-1 RA or dual GIP/GLP-1 agonist (A10BJ*, A10AE5*, pre-2017 A10BX04/07/10, A10BX16; empty when suppressed under < 5 SDC).",
  with_insulin: "Patients with reimbursed insulin therapy (WHO ATC A10A).",
  with_metformin:
    "Patients receiving add-on metformin (A10BA* or metformin fixed-dose combinations A10BD*; empty when suppressed under < 5 SDC).",
  with_other_non_insulin:
    "Patients receiving another add-on non-insulin antidiabetic (such as sulfonylureas A10BB*, DPP-4i A10BH*, or pioglitazone A10BG*; empty when suppressed under < 5 SDC).",
  with_pump:
    "Patients with a reimbursed insulin pump or pump consumables (DM_prostredky_IP; empty when suppressed under < 5 SDC).",
  with_pump_and_cgm:
    "Patients concurrently using an insulin pump and rtCGM in the same calendar year (automated insulin delivery / AID proxy; empty when suppressed under < 5 SDC).",
  with_pump_and_cgm_y0:
    "Newly recorded children and adolescents aged 0 to 19 years using both an insulin pump and rtCGM (AID proxy) in their entry year Y0 (empty when suppressed under < 5 SDC).",
  with_pump_y0:
    "Newly recorded patients with a reimbursed insulin pump in their entry year Y0 (empty when suppressed under < 5 SDC).",
  with_sensor_y0:
    "Newly recorded patients with any reimbursed CGM or FGM sensor in their entry year Y0 (empty when suppressed under < 5 SDC).",
  with_sglt2:
    "Patients receiving an add-on SGLT2 inhibitor (A10BK*, A10BD15/16/20/23, or pre-2017 A10BX09/11/12; empty when suppressed under < 5 SDC).",
  with_surgery_cases:
    "Hospitalization episodes involving a surgical procedure (operace > 0; note 2020 to 2021 coding break when diabetic foot syndrome U69.74 became eligible as a primary diagnosis under Czech DRG Coding Rules v03 rule 4.22.2.4).",
  without_device:
    "Followed people with no reimbursement of the same device in that calendar year (empty when suppressed under < 5 SDC).",
  year: "Calendar year.",
  year_month: "Calendar month formatted as YYYY-MM.",
  years_since_start: "Calendar years since the year of the first reimbursed device (1, 2 or 3).",
  young_adult_20_39_cases:
    "Acute hospitalization episodes for patients aged 20 to 39 years (empty when suppressed under < 5 SDC).",
  young_adult_20_39_mean_intensive_days:
    "Mean ICU and ARO intensive-care days per hospitalization episode for patients aged 20 to 39 years (empty when suppressed under < 5 SDC).",
  young_adult_20_39_mean_stay_days:
    "Mean hospital length of stay in days for patients aged 20 to 39 years (empty when suppressed under < 5 SDC).",
  youth_0_19_cases:
    "Hospitalization episodes with primary ICD-10 diagnosis E10 for patients aged 0 to 19 years (empty when suppressed under < 5 SDC).",
  youth_0_19_mean_intensive_days:
    "Mean ICU and ARO intensive-care days per hospitalization episode for patients aged 0 to 19 years (empty when suppressed under < 5 SDC).",
  youth_0_19_mean_stay_days:
    "Mean hospital length of stay in days for patients aged 0 to 19 years (empty when suppressed under < 5 SDC).",
  youth_0_19_patients:
    "Children and adolescents aged 0 to 19 years on insulin monotherapy in NDR (empty when suppressed under < 5 SDC).",
  youth_0_19_per_100k:
    "Prevalence of the insulin-only cohort aged 0 to 19 years per 100,000 inhabitants aged 0 to 19 years (excludes patients with unknown residence CZ099/CZ0999 from the numerator).",
  youth_0_19_per_100k_ci_high:
    "Upper bound of the 95% Byar Poisson confidence interval per 100,000 inhabitants aged 0 to 19 years.",
  youth_0_19_per_100k_ci_low:
    "Lower bound of the 95% Byar Poisson confidence interval per 100,000 inhabitants aged 0 to 19 years.",
  youth_0_19_urgent_cases:
    "Emergency (unscheduled) hospitalization admissions with primary ICD-10 diagnosis E10 for patients aged 0 to 19 years.",
};

/** Resolves the canonical US English description for a dataset column; throws if unmapped. */
export function resolveFieldDescriptionEn(
  dataset: string,
  field: Pick<FieldSpec, "name" | "descriptionEn">
): string {
  if (field.descriptionEn && field.descriptionEn.trim().length > 0) return field.descriptionEn;
  const resolved = DATASET_COLUMN_EN[dataset]?.[field.name] ?? COMMON_COLUMN_EN[field.name];
  if (!resolved) {
    throw new Error("Missing English column description for " + dataset + "." + field.name);
  }
  return resolved;
}
