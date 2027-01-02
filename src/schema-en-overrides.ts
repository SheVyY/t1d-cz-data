// Context-specific per-dataset US English column descriptions where a column meaning,
// unit, denominator, or SDC rule differs from the shared defaults in schema-en-columns.ts.

export const DATASET_COLUMN_EN: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  "vzp-diabetes-devices": {
    manufacturer: "VZP CR manufacturer code (VYR).",
    reimbursement_czk:
      "Tier-1 health insurer reimbursement per package in CZK incl. 12% VAT (VZP UHR1).",
  },
  "vzp-reimbursement-changelog": {
    annual_uhs_limit_czk: "Combined annual statutory reimbursement cap (UHS) in CZK incl. 12% VAT.",
    category:
      "Standardized watched type 1 diabetes medical device category (codelist device_category).",
    effective_date:
      "Item effective date from VZP catalog column DAT (ISO YYYY-MM-DD; for removed items this is the prior listing date, not the removal date). Edition effective dates are stored in JSON metadata editions[].effective_date.",
    max_copay_czk:
      "Maximum statutory copayment per package in CZK incl. 12% VAT (new value for added/changed; previous value for removed).",
    prescription_limit:
      "Medical specialty authorized to prescribe (for example DIA, INT, PRL, J4).",
    reimbursement_czk:
      "VZP CR reimbursement per package in CZK incl. 12% VAT (new value for added/changed; previous value for removed).",
  },
  "t1d-devices-e10": {
    manufacturer:
      "Readable manufacturer or brand name (mapped from VZP VYR or distributor OHL, matching vzp-diabetes-devices.manufacturer_name; raw 3-character VYR code kept for 4 unmapped non-Group-05 codes 980, A93, FOT, 984 and unmapped other_diabetes items; null when missing or 999).",
    provisional:
      "True when the calendar year is a provisional partial year without all 4 quarters closed.",
    year: "Calendar year of reimbursement claim.",
  },
  "t1d-devices-quarterly": {
    category:
      "Modern diabetes technology category: cgm_sensor, cgm_transmitter_receiver, insulin_pump, or pump_consumables.",
    year: "Calendar year of reimbursement claim.",
  },
  "t1d-devices-by-age": {
    provisional:
      "True when the calendar year is a provisional partial year without all 4 quarters closed.",
    unique_patients_year:
      "Unique patients in the calendar year for the VZP device code and 10-year age group (never sum across codes).",
    year: "Calendar year of reimbursement claim.",
  },
  "t1d-devices-by-insurer": {
    packages:
      "Total reimbursed packages across the calendar year (additive across categories and insurers).",
    provisional:
      "True when the calendar year is a provisional partial year without all 12 months closed.",
    reimbursement_czk:
      "Total health insurer reimbursement in CZK for the calendar year incl. VAT of the year (uhrada_ZP; additive across categories and insurers).",
    year: "Calendar year of reimbursement claim.",
  },
  "t1d-devices-monthly": {
    packages:
      "Reported monthly package volume (2 decimal places in UZIS NR-04-30; rounded to whole packages in UZIS NR-04-68; empty when suppressed under < 5 / < 3 ICO SDC).",
    person_months:
      "Sum of reported insured person-months in the month for e10_nr0468 (always null for all_diagnoses_nr0430).",
    reimbursement_czk:
      "Total health insurer reimbursement for the month in CZK incl. VAT of the year (uhrada_ZP; empty when suppressed under < 5 / < 3 ICO SDC).",
    suppression_flag:
      "Privacy disclosure flag: none (published) or primary (suppressed under < 5 patients or < 3 prescribing providers ICO SDC).",
    year: "Calendar year of reimbursement claim.",
  },
  "t1d-insulins-e10": {
    document_type:
      "UZIS NRHZS billing document type code (for example 10 = prescription, 03 = separately billed drug ZULP).",
    unique_patients_atc_year:
      "Unique patients in the calendar year for the WHO ATC group and document type (never sum across rows or ATC groups).",
    unique_patients_name_year:
      "Unique patients in the calendar year for the medicinal product name, document type, and diagnosis (never sum across rows).",
  },
  "t1d-insulins-by-insurer": {
    insulin_group: "Insulin or glucagon group by ATC code (labels in the insulin_group codelist).",
    packages:
      "Packages dispensed or administered in the year (additive across groups and insurers).",
    provisional: "True when the year does not have all 12 months yet.",
    reimbursement_czk:
      "Total reimbursement by the insurer in CZK for the year at current prices (uhrada_ZP; additive across groups and insurers).",
    year: "Calendar year in which the medicine was dispensed or administered.",
  },
  "t1d-insulins-by-age": {
    unique_patients_atc_year:
      "Unique patients in the calendar year for the WHO ATC group and 10-year age group (never sum across ATC groups).",
  },
  "t1d-insulins-products-by-age": {
    unique_patients_name_year:
      "Unique patients in the calendar year for the medicinal product name and 10-year age group (rok_nazev_vek; never sum across products or rows).",
  },
  "t1d-clinics-by-district": {
    adult_diabetology_sites:
      "Registered care sites offering adult endocrinology and diabetology in the district (NRPZS site count).",
    paediatric_diabetology_sites:
      "Registered care sites with standalone pediatric endocrinology and diabetology in the district (NRPZS site count).",
    total_sites:
      "Total unique registered care sites offering adult or pediatric diabetology in the district (NRPZS site count).",
  },
  "t1d-clinics-by-municipality": {
    municipality:
      "Municipality of the care site (ZZ_obec); in Prague the city district. Names repeat, so join by district_code and municipality.",
    total_sites: "Total registered care sites offering diabetology in the municipality.",
    adult_diabetology_sites:
      "Registered care sites offering adult endocrinology and diabetology in the municipality.",
    paediatric_diabetology_sites:
      "Registered care sites with standalone pediatric endocrinology and diabetology in the municipality.",
    listed_sites: "Of these, care sites with their own row in t1d-clinics-sites.",
    unlisted_sites:
      "Of these, practices registered under a physician's own name, given only as a count.",
  },
  "t1d-clinics-sites": {
    name: "Registered care site name from UZIS NRPZS (ZZ_nazev).",
  },
  "t1d-ndr-trends": {
    cohort:
      "NDR register cohort: youth_0_19_insulin_only, youth_0_19, insulin_only_0_39, insulin_only_all, or all_dm.",
    year: "Reference calendar year (2010 to 2025).",
  },
  "t1d-ndr-by-region": {
    cohort:
      "NDR register cohort: youth_0_19_insulin_only, youth_0_19, insulin_only_0_39, or insulin_only_all.",
    region_code:
      "Czech NUTS-3 region code of patient residence (CZ010 to CZ080; CZ099 = unknown or outside Czechia).",
    year: "Reference calendar year (2010 to 2025).",
  },
  "t1d-ndr-transition": {
    pct_any_sensor:
      "Share of insulin-only patient-years with any reimbursed CGM or FGM sensor (%).",
    pct_pump: "Share of insulin-only patient-years with a reimbursed insulin pump (%).",
    sex: "Sex stratum: all, male (men without gestational diabetes bias), or female.",
    window:
      "Pooled multi-year observation window with a complete follow-up year (for example 2020-2024).",
    with_any_sensor: "Insulin-only patient-years with a reimbursed CGM or FGM sensor.",
    with_pump: "Insulin-only patient-years with a reimbursed insulin pump.",
  },
  "t1d-ndr-transition-cohort": {
    age: "Cohort member age in the observed calendar year.",
    pct_any_sensor:
      "Share of the baseline cohort with a reimbursed CGM or FGM sensor (%, intention-to-treat denominator baseline_patients).",
    pct_pump:
      "Share of the baseline cohort with a reimbursed insulin pump (%, intention-to-treat denominator baseline_patients).",
    with_any_sensor:
      "Baseline cohort members with a reimbursed CGM or FGM sensor in the calendar year (empty when suppressed under < 5 SDC).",
    with_pump:
      "Baseline cohort members with a reimbursed insulin pump in the calendar year (empty when suppressed under < 5 SDC).",
    year: "Observed calendar year (2018 to 2025).",
  },
  "t1d-ndr-by-district": {
    cohort: "NDR insulin-only cohort: youth_0_19_insulin_only or insulin_only_all.",
    district_code:
      "Czech LAU-1 district code of patient residence (CZ0100 to CZ0806, 77 districts).",
    patients:
      "Unique insulin-only patients residing in the district (empty when suppressed under primary or full-row secondary < 5 SDC).",
    year: "Reference calendar year (latest closed NDR year).",
  },
  "t1d-ndr-age-sex-tech": {
    age_band: "Age band on December 31: 0-19, 20-29, 30-39, 40-49, 50-59, or 60+.",
    patients:
      "Unique insulin-only NDR patients in the age band and sex stratum (empty when suppressed under < 5 SDC).",
    year: "Calendar year (2018 to 2025).",
  },
  "t1d-ndr-pediatric-age-bands": {
    age_band: "Pediatric 5-year age band on December 31: 0-4, 5-9, 10-14, or 15-19.",
    patients:
      "Unique children and adolescents aged 0 to 19 years on insulin monotherapy (empty when suppressed under < 5 SDC).",
    sex: "Sex stratum: all, male (boys), or female (girls).",
    year: "Calendar year (2015 to 2025).",
  },
  "t1d-ndr-onset-by-age": {
    age_band: "5-year age band at first NDR record (0-4 through 55-59).",
    window: "Pooled multi-year first-record window (for example 2015-2024).",
  },
  "t1d-ndr-onset-adoption": {
    with_pump_y0:
      "Newly recorded children and adolescents aged 0 to 19 years with a reimbursed insulin pump in entry year Y0 (empty when suppressed under < 5 SDC).",
    with_sensor_y0:
      "Newly recorded children and adolescents aged 0 to 19 years with any reimbursed CGM or FGM sensor in entry year Y0 (empty when suppressed under < 5 SDC).",
    year: "Calendar year of first NDR record (2013 to 2025).",
  },
  "t1d-ndr-onset-rates-by-age-sex": {
    age_band:
      "5-year age band (0-4 through 55-59; age on December 31 in NDR, July 1 in CZSO OBY02D).",
    suppression_flag:
      "Opaque small-cell statistical disclosure control (< 5 SDC) flag: none, partial (persistent_y0_y1 and derived rate suppressed), or primary (both counts and rates suppressed).",
    year: "Calendar year of first NDR record and CZSO OBY02D mid-year denominator (2015 to 2024).",
  },
  "t1d-ndr-adjunct-therapy": {
    age_band: "Patient age band on December 31: all, 0-19, 20-39, 40-59, or 60+.",
    suppression_flag:
      "Small-cell statistical disclosure control (< 5 SDC) flag: none, partial, primary, or secondary.",
    year: "Observed calendar year (2015 to 2025).",
  },
  "t1d-deaths-underlying-cause": {
    age_band: "Age at death: all, 0-39, 40-59, or 60+.",
    sex: "Sex: all, male, or female (age bands only for all).",
  },
  "t1d-ndr-mortality-smr": {
    age_band: "Patient age band on December 31: all, 0-39, 40-59, or 60+.",
    patients:
      "Patients in the strict insulin-only cohort with known age and sex matched to CZSO OBY04BCR life tables (empty when suppressed under < 5 SDC).",
    prior_history_years:
      "Number of prior calendar years of medication history in UZIS NR-18-01 before year Y (>= 5 from 2015 onwards).",
    year: "Observed calendar year (2015 to 2025).",
  },
  "t1d-ndr-device-persistence": {
    age_band: "Age band on December 31 of the first reimbursed year: all, 0-19, 20-39, or 40+.",
    device: "Device: pump (insulin pump or its supplies) or sensor (CGM or FGM).",
    suppression_flag:
      "Small-cell statistical disclosure control (< 5 SDC) flag: none or partial (count and share without the device suppressed).",
  },
  "t1d-ndr-strict-insulin-only": {
    age_band: "Age band on December 31: all, 0-19, 20-39, 40-59, or 60+.",
    patients:
      "Strict insulin-only cohort count: insulin only in year Y, zero non-insulin antidiabetics in any register year, and insulin started within 1 year of first NDR record (empty when suppressed under < 5 SDC).",
    prior_history_years:
      "Number of NDR register years preceding the reference year (2010 = 0; shorter history inflates early years by including patients whose prior non-insulin therapy predated 2010).",
    suppression_flag:
      "Small-cell statistical disclosure control (< 5 SDC) flag: none, partial (comparison count or share suppressed), or primary (strict cohort count suppressed).",
    year: "Calendar year (2010 to 2025).",
  },
  "t1d-ndr-trends-by-sex": {
    cohort:
      "NDR register cohort: youth_0_19_insulin_only, youth_0_19, insulin_only_0_39, insulin_only_all, or all_dm.",
    year: "Reference calendar year (2010 to 2025).",
  },
  "t1d-ndr-by-region-sex": {
    cohort:
      "NDR register cohort: youth_0_19_insulin_only, youth_0_19, insulin_only_0_39, or insulin_only_all.",
    region_code:
      "Czech NUTS-3 region code of patient residence (CZ010 to CZ080; CZ099 = unknown or outside Czechia).",
    year: "Reference calendar year (2010 to 2025).",
  },
  "t1d-ndr-onset-adoption-by-sex": {
    sex: "Sex stratum: all, male (boys), or female (girls).",
    with_pump_y0:
      "Newly recorded children and adolescents aged 0 to 19 years with a reimbursed insulin pump in entry year Y0 (empty when suppressed under < 5 SDC).",
    with_sensor_y0:
      "Newly recorded children and adolescents aged 0 to 19 years with any reimbursed CGM or FGM sensor in entry year Y0 (empty when suppressed under < 5 SDC).",
    year: "Calendar year of first NDR record (2013 to 2025).",
  },
  "t1d-hospitalizations-e10": {
    year: "Calendar year of hospital discharge (1994 to 2024).",
  },
  "t1d-hospitalizations-by-region": {
    region_code:
      "Czech NUTS-3 region code of patient residence (CZ010 to CZ080; CZ099 = unknown or outside Czechia).",
    year: "Calendar year of hospital discharge (2010 to 2024).",
  },
  "t1d-hospitalizations-by-age": {
    age_band: "5-year age band at discharge (0-4, 5-9, ..., 75-79, 80+).",
    year: "Calendar year of hospital discharge (2015 to 2024).",
  },
  "t1d-hospitalizations-e10-subcodes": {
    female_cases:
      "Acute hospitalization episodes among women (pohlavi = 2; empty when suppressed under < 5 SDC).",
    icd10_code: "4-character primary ICD-10 diagnosis subcode (E10.0 to E10.9).",
    male_cases:
      "Acute hospitalization episodes among men (pohlavi = 1; empty when suppressed under < 5 SDC).",
    total_cases:
      "Total acute hospitalization episodes for the 4-character E10 subcode (not unique patients; empty when suppressed under < 5 SDC).",
    with_surgery_cases:
      "Acute hospitalization episodes involving a surgical procedure (operace = 1; empty when suppressed under < 5 SDC; note 2020 to 2021 coding break when diabetic foot syndrome U69.74 became eligible as a primary diagnosis).",
    year: "Calendar year of hospital discharge (2010 to 2025).",
    youth_0_19_cases:
      "Acute hospitalization episodes for patients aged 0 to 19 years (empty when suppressed under < 5 SDC).",
  },
  "t1d-hospitalizations-intensive-care": {
    adult_40_59_cases:
      "Hospitalization episodes with ICU or ARO intensive care for patients aged 40 to 59 years (empty when suppressed under < 5 SDC).",
    senior_60_plus_cases:
      "Hospitalization episodes with ICU or ARO intensive care for patients aged 60 years and older (empty when suppressed under < 5 SDC).",
    year: "Calendar year of hospital discharge (2010 to 2025).",
    young_adult_20_39_cases:
      "Hospitalization episodes with ICU or ARO intensive care for patients aged 20 to 39 years (empty when suppressed under < 5 SDC).",
    youth_0_19_cases:
      "Hospitalization episodes with ICU or ARO intensive care for patients aged 0 to 19 years (empty when suppressed under < 5 SDC).",
  },
  "t1d-hospitalizations-commuting-by-region": {
    age_band: "Age band: all, 0-19, or 20+.",
    region_code: "Czech NUTS-3 code of the patient's region of residence (CZ = whole country).",
    region_name: "Patient's region of residence.",
    total_cases:
      "Acute hospitalization episodes with primary diagnosis E10 of patients living in the region (not unique patients).",
  },
  "t1d-hospitalizations-length-of-stay": {
    icu_days:
      "Combined ICU and ARO intensive-care bed days, matching UZIS NR-23-01 (empty when suppressed under < 5 SDC).",
    year: "Calendar year of hospital discharge (2010 to 2025).",
    youth_0_19_cases:
      "Acute hospitalization episodes for patients aged 0 to 19 years (empty when suppressed under < 5 SDC).",
  },
  "t1d-pregnancy-hospitalizations-o24": {
    icd10_code: "4-character primary ICD-10 diagnosis subcode (O24.0 to O24.4, O24.9).",
    share_of_year_pct:
      "Share of the 4-character O24 subcode among all acute O24 hospitalization episodes in the year (%; retained for schema v1.x stability and populated only in years with no < 5 SDC suppression across subcodes, currently null across 2010 to 2025).",
    total_cases:
      "Total acute hospitalization episodes for the 4-character O24 subcode (not unique patients; empty when suppressed under < 5 SDC).",
    with_surgery_cases:
      "Acute hospitalization episodes involving a surgical procedure such as cesarean section (operace > 0; empty when suppressed under < 5 SDC).",
    year: "Calendar year of hospital discharge (2010 to 2025).",
  },
  "t1d-procedures-e10": {
    quantity: "Total billed procedure volume (empty when suppressed under < 5 patients SDC).",
    suppression_flag:
      "Small-cell statistical disclosure control (< 5 patients SDC) flag: none or primary (all row counts hidden so quantity, contacts, and points cannot reveal 1 to 4 patients).",
    year: "Calendar year of billed healthcare procedure (2021 to 2025).",
  },
  "t1d-diabetes-types-overview": {
    icd10_code: "3-character ICD-10 diabetes category code (E10, E11, E12, E13, E14, O24, or P70).",
    year: "Calendar year (2021 to 2025).",
  },
  "t1d-regional-rates-esp2013": {
    pop_0_19: "Mid-year regional population aged 0 to 19 years on July 1 from CZSO OBY02D.",
    pop_total: "Mid-year total regional population on July 1 from CZSO OBY02D.",
    year: "Calendar year (2010 to 2025).",
  },
  "t1d-district-rates": {
    clinics_per_100k: "Registered diabetology care sites (NRPZS) per 100,000 district inhabitants.",
    insulin_only_all_crude_per_100k:
      "Crude prevalence of the all-age insulin-only cohort per 100,000 district inhabitants.",
    insulin_only_all_patients:
      "All-age insulin-only NDR patients residing in the district (empty when suppressed under < 5 SDC).",
    pop_0_19: "Mid-year district population aged 0 to 19 years on July 1 from CZSO OBY02D.",
    pop_total: "Mid-year total district population on July 1 from CZSO OBY02D.",
    year: "Calendar year (latest closed NDR and CZSO year).",
  },
  "t1d-procedures-by-specialty": {
    year: "Calendar year of billed healthcare procedure (2021 to 2025).",
  },
  "t1d-patients-by-specialty": {
    suppression_flag:
      "Small-cell statistical disclosure control (< 5 SDC) flag: none (published) or primary (1 to 4 patients suppressed).",
    unique_patients:
      "Exact deduplicated count of unique patients billed under primary ICD-10 diagnosis E10 in the specialty and year (never sum across specialties; empty when 1 to 4 patients are suppressed under < 5 SDC).",
    year: "Calendar year of primary ICD-10 E10 claim (2010 to 2025).",
  },
  "t1d-device-commuting-by-district": {
    category: "Medical device category: cgm_sensor or insulin_pump.",
    district_code: "Czech LAU-1 district code of patient residence (77 districts).",
    district_name: "Official Czech LAU-1 district name of patient residence.",
    region_code: "Czech NUTS-3 region code of patient residence.",
    region_name: "Official Czech NUTS-3 region name of patient residence.",
    suppression_flag:
      "Opaque small-cell statistical disclosure control (< 5 packages SDC) flag: none, partial (part of counts or shares hidden), or primary (entire row hidden except national share).",
    year: "Calendar year of reimbursed medical device voucher (2021 to 2025).",
  },
  "t1d-device-prescribing-by-region": {
    age_group: "Insured patient age group: 0-19 or 20+ (codelist prescribing_age_group).",
    months_covered: "Number of calendar months covered by UZIS NR-04-68 in the reference year.",
    provisional:
      "True when the calendar year is a provisional partial year (UZIS updates quarterly).",
    quantity:
      "Reported device volume in packages (additive sum, rounded to whole packages; empty when suppressed).",
    region_code:
      "Czech NUTS-3 region code of the prescribing provider, or multi (provider spans multiple regions) or unknown (provider not found in NRPZS).",
    region_name:
      "Czech NUTS-3 region name of the prescribing provider (or multi-region/unknown label).",
    reimbursement_czk:
      "Health insurer reimbursement in CZK incl. VAT of the year (uhrada_ZP; additive; empty when suppressed).",
    suppression_flag:
      "Opaque privacy disclosure flag: none or primary (row hidden under < 5 peak-month patients, < 3 prescribing providers ICO, or complementary suppression).",
    year: "Calendar year of medical device claim (2025 onwards).",
  },
  "t1d-device-prescribing-by-site-type": {
    age_group: "Insured patient age group: 0-19 or 20+ (codelist prescribing_age_group).",
    months_covered: "Number of calendar months covered by UZIS NR-04-68 in the reference year.",
    provisional:
      "True when the calendar year is a provisional partial year (UZIS updates quarterly).",
    quantity:
      "Reported device volume in packages (additive sum, rounded to whole packages; empty when suppressed).",
    reimbursement_czk:
      "Health insurer reimbursement in CZK incl. VAT of the year (uhrada_ZP; additive; empty when suppressed).",
    suppression_flag:
      "Opaque privacy disclosure flag: none or primary (row hidden under < 5 peak-month patients, < 3 prescribing providers ICO, or complementary suppression).",
    year: "Calendar year of medical device claim (2025 onwards).",
  },
  "sukl-insulin-dispensing-by-region": {
    insulin_group:
      "WHO ATC insulin group: fast_acting, intermediate, premixed, long_acting, basal_glp1_combo, or other.",
    month: "Calendar month of community pharmacy dispensing (1 to 12).",
    packages:
      "Dispensed insulin packages summed from SUKL eRecept MNOZSTVI and rounded to whole packages (package count, not unique patients; empty when suppressed under < 5 packages SDC).",
    pop_total:
      "Mid-year population of the region or Czechia on July 1 of the dispensing year from CZSO OBY02D, for packages per inhabitant (empty = CZSO has not published the year yet).",
    region_code:
      "Czech NUTS-3 region code of the dispensing pharmacy or facility, or CZ for the nationwide Czechia total.",
    region_name: "Czech NUTS-3 region name of dispensing, or Czechia for the nationwide row.",
    suppression_flag:
      "Opaque privacy disclosure flag: none or primary (suppressed under < 5 packages primary or complementary SDC).",
    year: "Calendar year of community pharmacy dispensing (2018 onwards).",
  },
  "sukl-glucagon-dispensing-by-region": {
    months_covered:
      "Number of calendar months included in the SUKL eRecept file for the year (fewer than 12 indicates a provisional partial year).",
    packages:
      "Dispensed rescue glucagon packages summed from SUKL eRecept MNOZSTVI and rounded to whole packages (package count, not unique patients or hypoglycemia events; empty when suppressed under < 5 packages SDC).",
    pop_total:
      "Mid-year population of the region or Czechia on July 1 of the dispensing year from CZSO OBY02D, for packages per inhabitant (empty = CZSO has not published the year yet).",
    region_code:
      "Czech NUTS-3 region code of the dispensing pharmacy or facility, or CZ for the nationwide Czechia total.",
    region_name: "Czech NUTS-3 region name of dispensing, or Czechia for the nationwide row.",
    suppression_flag:
      "Opaque privacy disclosure flag: none or primary (suppressed under < 5 packages primary or complementary SDC).",
    year: "Calendar year of community pharmacy dispensing (2018 onwards).",
  },
};
