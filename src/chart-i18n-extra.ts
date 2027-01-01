// US English header & phrase dictionary extensions for Charts 17–21 (#247, #249).
// Separated into its own module so `src/chart-i18n.ts` stays comfortably under the 580 SLOC limit.

export interface ExtraChartHeaderEn {
  text: string;
  subtitle: string[];
  description: string;
}

export const EXTRA_CHART_HEADERS_EN: Record<string, ExtraChartHeaderEn> = {
  "02-ndr-regional-equity-2025.vl.json": {
    text: "Youth aged 0–19 with a reimbursed insulin pump, by region of residence (2025)",
    subtitle: [
      "ÚZIS ČR, NDR (NR-18-01) · Insulin-only youth (Czechia n = 5,193) · Bars: 95% Wilson CI",
      "Karlovy Vary and unknown residence: hidden to protect small groups · Region = patient residence · CC BY 4.0",
      "Not shown: why regions differ or how good the care is. It is not a ranking.",
    ],
    description:
      "Share of insulin-only youth aged 0–19 using an insulin pump across 13 published Czech regions in 2025 (from 40.0% in South Bohemia to 69.8% in Ústí nad Labem; national weighted average 55.7%, n = 5,193; Karlovy Vary n = 132 and unknown residence n = 10: hidden to protect small groups).",
  },
  "17-preventive-care-and-education-e10.vl.json": {
    text: "Preventive screening and education in primary E10 (2021–2025)",
    subtitle: [
      "ÚZIS ČR, NRHZS (NR-04-77) · Unique patients per code (never sum) · CC BY 4.0",
      "Top: visits, education & UACR · Bottom: foot, hypoglycemia & (VZP) AI retina",
      "Not shown: how many people missed a check: some care is billed under another code or diagnosis.",
    ],
    description:
      "Five-year trend of unique patients with primary ICD-10 diagnosis E10 across key preventive and educational procedures in Czechia (2021–2025, ÚZIS NR-04-77): top panel shows targeted visit 13022 (50,666 in 2025), individual education 13051 (43,733), and albuminuria testing (UACR) 81675 (27,490 to 32,408); bottom panel shows diabetic foot screening 13024 (5,535 to 7,527), hypoglycemia risk exam 13082 (808 to 6,820), VZP AI retinopathy screening 13118 (1,117 in 2023 to 4,148 in 2025), and diabetic foot ulcer treatment 13055 (down from 1,107 to 732).",
  },
  "18-ndr-pediatric-5y-bands.vl.json": {
    text: "Reimbursed pumps and sensors in children by 5-year age band (2015–2025)",
    subtitle: [
      "ÚZIS ČR, NDR (NR-18-01) · Insulin-only youth 0–19 (2025: n = 5,193) · CC BY 4.0",
      "In 2025, 73.7% of ages 0–4 had a reimbursed pump vs. 50.5% of adolescents aged 15–19",
      "Not shown: the same children over time or treatment results (HbA1c, time in range).",
    ],
    description:
      "Eleven-year trend of insulin pump and real-time CGM (rtCGM) adoption across 5-year pediatric age bands (0–4, 5–9, 10–14, and 15–19, insulin-only, ÚZIS NDR NR-18-01): pump uptake in preschoolers aged 0–4 rose from 15.4% in 2015 to 73.7% in 2025, overtaking adolescents aged 15–19 (50.5%). For rtCGM, 2018–2019 cells in younger bands are partially suppressed under < 5 SDC.",
  },
  "19-ndr-transition-closed-cohort.vl.json": {
    text: "Reimbursed sensors and pumps in the same young people from age 14 to 21 (2018–2025)",
    subtitle: [
      "ÚZIS ČR, NDR (NR-18-01, fixed ITT cohort n = 325: 151 women, 174 men) · CC BY 4.0",
      "Followed by patient ID without adult-onset dilution · Both panels: 95% Wilson CI",
      "Not shown: reasons: a year without reimbursement does not mean the person gave up the device.",
    ],
    description:
      "Eight-year longitudinal follow-up of a closed cohort of 325 insulin-only individuals aged 14 in 2018 through age 21 in 2025 in the Czech National Diabetes Register (NR-18-01, fixed intention-to-treat denominator baseline_patients): CGM/FGM sensor share rose from 42.8% to 93.2% at age 20 (at age 21: women 94.7% vs. men 85.6%), and insulin pump share grew steadily past age 18 (women 29.8% to 53.0%, men 23.0% to 42.5%); both panels include 95% Wilson confidence bands.",
  },
  "20-procedures-by-specialty-e10.vl.json": {
    text: "Clinical specialties caring for primary diagnosis E10 (2025)",
    subtitle: [
      "ÚZIS ČR, NRHZS (NR-04-78) · Max patients on 1 code per field · CC BY 4.0",
      "Excl. lab codes 801/818 · Never sum rows (patients visit multiple fields)",
      "Not shown: all patients of a specialty, only those with its most common procedure. E10 includes some people with type 2.",
    ],
    description:
      "Multidisciplinary distribution of care billed with primary ICD-10 diagnosis E10 across 12 clinical and nursing specialties in Czechia in 2025 (ÚZIS NR-04-78, lower bound of unique patients max_unique_patients_single_code, excluding pure laboratory specialties 801 and 818): diabetology 51,671, ophthalmology 19,538, adult general practice 5,679, internal medicine 4,575, and home nursing care 2,243.",
  },
  "21-pregnancy-hospitalizations-o24.vl.json": {
    text: "Pregnancy hospitalizations: pre-existing insulin-treated DM (O24.0) vs. GDM (O24.4)",
    subtitle: [
      "ÚZIS ČR, NRHZS (NR-04-40, 2010–2025) · Primary O24 episodes · CC BY 4.0",
      "O24.4 drop (1,017 → 223): possibly outpatient GDM shift · Surg. 2011/24: SDC < 5",
      "Not shown: how many pregnant women have diabetes: outpatient care is missing and one woman can count more than once.",
    ],
    description:
      "Sixteen-year trend of acute inpatient episodes in pregnancy, childbirth, and the puerperium with primary 4-character O24 diagnosis in Czechia (2010–2025, ÚZIS NR-04-40): top panel shows pre-existing insulin-treated diabetes O24.0 (down from a peak of 57 episodes in 2016 to 19 in 2025, including 8 with surgery); bottom panel shows gestational diabetes O24.4 (down from 1,017 in 2010 to 223 in 2025; possibly linked to care moving to outpatient clinics, which the register does not measure).",
  },
  "22-cds-specialized-networks-by-region.vl.json": {
    text: "Sites in the care networks guaranteed by the ČDS, by region",
    subtitle: [
      "Czech Diabetes Society (diab.cz) + ÚZIS NRPZS (NR-01-06), verified Dec 9, 2026 · CC BY 4.0",
      "Sites per region (0 = warm gray cell: no guaranteed ČDS workplace in that region)",
      "Not shown: that care is missing in a region: psychologists and dietitians also work outside these networks.",
    ],
    description:
      "Matrix of all six guaranteed care networks of the Czech Diabetes Society (ČDS ČLS JEP) across the 14 regions of Czechia matched to NRPZS (NR-01-06): adult Diabetes Centers (21), pediatric VSPC centers (6, 0 in 8 regions), podiatry clinics (45), educational workplaces (46), psychological anchor points (29, 0 in South Bohemia, Karlovy Vary, and Pardubice), and expanded clinics with a nutrition therapist (11, 0 in 8 of 14 regions).",
  },
  "23-e10-patients-by-specialty.vl.json": {
    text: "16 years of multidisciplinary E10 care by specialty (2010–2025)",
    subtitle: [
      "ÚZIS ČR, NRHZS (NR-04-79) · Deduplicated patients per specialty & year (never sum) · CC BY 4.0",
      "Top: complications & pediatrics · Bottom: emergency, pharmacy, nutrition, OB/GYN & psychology",
      "Not shown: type 1 alone: some people with type 2 are also billed under E10.",
    ],
    description:
      "Sixteen-year trend of deduplicated unique patients billed with primary ICD-10 diagnosis E10 by contracted medical specialty in Czechia (2010–2025, ÚZIS NRHZS NR-04-79; excluding top fields 103 diabetology 53,353 and 705 ophthalmology 15,484 in 2025): top panel shows surgery 501 (4,961 to 1,900, possibly reflecting a shift away from older E10 coding in ages 60+), neurology 209 (4,480 to 1,572), stable outpatient pediatrics 301 (1,229 to 1,234), angiology 102 (614 to 611), and nephrology 108 (1,192 to 418); bottom panel shows emergency departments 719 (374 in 2025), clinical pharmacy 006 (88 in 2020 to 220), dietitians 916 (6 in 2011 to 91), gynecology 603 (33 to 84), and clinical psychology 901 (26 patients under primary E10).",
  },
  "24-ndr-women-men-by-age-2025.vl.json": {
    text: "Women and men with type 1 diabetes by age (estimate, 2025)",
    subtitle: [
      "ÚZIS ČR, NDR (NR-18-01, 2025, strict insulin-only cohort, n = 34,294) · CC BY 4.0",
      "Men 19,363 (56%), women 14,931 (44%) · estimate from therapy history, not a diagnosis",
      "Women 20–39 incl. some gestational diabetes · misses people on another drug with insulin",
      "Not shown: confirmed type 1 diagnoses, only an estimate from reimbursed medicines.",
    ],
    description:
      "Bar chart of women and men in the strict insulin-only cohort (type 1 diabetes estimate from therapy history, ÚZIS NDR NR-18-01) in 4 age bands in 2025: 34,294 people in total, 19,363 men (56%) and 14,931 women (44%). Men outnumber women at 0–19 (2,787 vs. 2,313), 20–39 (5,203 vs. 3,827) and most at 40–59 (6,021 vs. 3,758); at 60+ the counts are close (5,352 vs. 5,033). The band of women aged 20–39 also includes some gestational diabetes treated with insulin.",
  },
  "25-t1d-prevalence-definitions-2025.vl.json": {
    text: "66k or 34k? Why Czech T1D counts differ nearly twofold",
    subtitle: [
      "ÚZIS ČR, NRHZS (NR-04-77) + NDR (NR-18-01), latest year 2025 · CC BY 4.0",
      "Per ÚZIS OIS-14-41, 53.7% of E10 diabetology patients also carry an E11 (T2D) code",
      "Not shown: the exact number of people with type 1: open data do not contain it.",
    ],
    description:
      "Comparison of four major definitions of type 1 diabetes and primary E10 patient counts in Czech public registers in the same reference year 2025 (ÚZIS NDR NR-18-01 and NRHZS NR-04-77): broad 1-year insulin-only cohort 68,109 (incl. 60+ T2D), adult 18+ E10 visit signal 09543 at 66,418, targeted E10 diabetologist visit 13022 at 50,666, and strict NDR therapy-history T1D estimate since 2010 at 34,294 (with nested youth 0–19 subset of 5,100; orientational estimate span 32k–42k covers cited point estimates 33.2k–38.6k with reserve for adults outside the strict definition, not a statistical interval).",
  },
  "26-hospitalizations-by-region.vl.json": {
    text: "E10 hospitalizations per 1,000 insulin-only patients by region (2024)",
    subtitle: [
      "ÚZIS ČR, NRHOSP (NR-05-01) and NDR (NR-18-01) · Crude ratio, not age-standardized · CC BY 4.0",
      "Counts episodes, not people · Region = residence · Coding and patient age also shape the gaps",
      "Not shown: the risk of one person or quality of care. It is not a ranking of regions.",
    ],
    description:
      "Hospital episodes with principal diagnosis E10 per 1,000 insulin-only patients in the National Diabetes Register, by region of residence in 2024: from 32.0 in Zlín to 64.8 in Prague, Czechia overall 51.8 (3,673 episodes, including those with no region recorded). Crude ratio across two registers without age standardization; one person can have more than one admission.",
  },
  "27-hospitalizations-intensive-care.vl.json": {
    text: "E10 hospitalizations with ICU or ARO care by age (2011–2025)",
    subtitle: [
      "ÚZIS ČR, NRIP (NR-23-01) · Principal diagnosis E10 · Episodes, not people · CC BY 4.0",
      "Top: number of episodes · Bottom: mean days in ICU and ARO · No age bands for 2010",
      "Not shown: the number of people or the reason for the stay. One person can count more than once.",
    ],
    description:
      "Acute hospital episodes with principal diagnosis E10 and at least one day in an intensive care unit (JIP) or anesthesiology and resuscitation unit (ARO) in Czechia by age (2011–2025, ÚZIS NRIP NR-23-01). In total they fell from 1,995 episodes in 2011 to 1,216 in 2025, and the mean stay in ICU and ARO from 3.7 to 2.8 days. Top: number of episodes, with ages 0–19 between 556 and 724 a year (2025: 643, 53% of all) and ages 60+ from 635 in 2011 to 80 in 2025. Bottom: mean days in ICU and ARO per episode in each band.",
  },
  "28-hospitalizations-length-of-stay.vl.json": {
    text: "Mean length of E10 hospital stays by age (2011–2025)",
    subtitle: [
      "ÚZIS ČR, NRHZS (NR-04-09) · Principal diagnosis E10 · Episodes, not people · CC BY 4.0",
      "Mean days of acute hospital stay per episode · No age bands for 2010",
      "Not shown: the reason for a stay or how severe it was. A shorter stay is not better or worse care.",
    ],
    description:
      "Mean length of acute hospital stays with principal diagnosis E10 in Czechia by age (2011–2025, ÚZIS NRHZS NR-04-09), computed as bed days per episode. In total it fell from 9.9 days in 2011 to 4.7 days in 2025, and the number of episodes from 11,062 to 3,494. Ages 0–19 from 5.9 to 4.3 days, ages 20–39 from 6.0 to 4.3 days, ages 40–59 from 9.6 to 5.1 days and ages 60+ from 11.9 to 6.0 days.",
  },
  "29-mortality-smr-by-age-2025.vl.json": {
    text: "Mortality ratio (SMR) in type 1 diabetes by age (estimate, 2025)",
    subtitle: [
      "ÚZIS ČR, NDR (NR-18-01) + ČSÚ (OBY04BCR), strict cohort, n = 34,294 · CC BY 4.0",
      "Deaths from all causes · 1 = same as people of the same age in all of Czechia",
      "Line = 95% confidence interval · ages 60+ include some people with another type",
      "Not shown: the risk of any one person or the cause of death. The group is only an estimate of type 1.",
    ],
    description:
      "All-cause standardized mortality ratio (SMR) of the strict insulin-only cohort (type 1 diabetes estimate from therapy history, ÚZIS NDR NR-18-01) against the Czech Statistical Office life tables in 2025, with 95% confidence intervals. A value of 1 means the same mortality as people of the same age and sex in all of Czechia. Overall 1.60 (1.48–1.72), that is 706 deaths against 442 expected. Women and men by age: 0–39 years 3.67 (1.34–7.99) and 2.35 (1.25–4.01), 40–59 years 4.92 (3.43–6.85) and 2.83 (2.19–3.58), 60+ years 1.42 (1.25–1.60) and 1.47 (1.31–1.64).",
  },
  "30-hospitalizations-by-age.vl.json": {
    text: "E10 hospitalizations by age and admission type (2024)",
    subtitle: [
      "ÚZIS ČR, NRHOSP (NR-05-01) · Principal diagnosis E10 · Episodes, not people · CC BY 4.0",
      "Number after each bar = share of emergency admissions · Counts, not risk by age",
      "Not shown: risk by age: age groups differ in size and one person can count more than once.",
    ],
    description:
      "Hospital episodes with principal diagnosis E10 in Czechia by age and admission type in 2024 (ÚZIS NRHOSP NR-05-01). In total 3,673 episodes, of which 1,725 emergency (47.0%), 1,325 planned and 623 other including transfers. The most episodes, 585, are at ages 10–14. The share of emergency admissions ranges from 35.6% at ages 10–14 to 65.7% at ages 20–24. Episode counts are neither numbers of people nor risk by age.",
  },
  "31-insulin-spend-5y.vl.json": {
    text: "Spending of 7 insurers on insulin, all diabetes types (2021–2025)",
    subtitle: [
      "ÚZIS ČR, NRHZS (NR-04-28) · Current prices, not adjusted for inflation · CC BY 4.0",
      "No diagnosis in the source: types 1 and 2 cannot be separated · Glucagon not included",
      "Not shown: spending on type 1 or how much people pay themselves.",
    ],
    description:
      "Annual spending of all 7 Czech health insurers on insulins (ATC A10A) by insulin group (2021–2025, ÚZIS NRHZS NR-04-28), in current prices and for all types of diabetes together. In total CZK 2.95 billion in 2021 and CZK 2.94 billion in 2025. Long-acting insulins fell from 1.24 to 1.09 billion, rapid-acting rose from 0.86 to 0.91 billion, combinations with GLP-1 from 0.57 to 0.67 billion, premixed and intermediate fell from 0.27 to 0.26 billion.",
  },
  "32-hospitalizations-outside-region.vl.json": {
    text: "E10 hospitalizations outside the home region: children and adults (2021–2025)",
    subtitle: [
      "ÚZIS ČR, NRHZS (NR-04-38) · Principal diagnosis E10 · Episodes, not people · CC BY 4.0",
      "Regions in a fixed order · The nearest hospital may be in another region",
      "Not shown: why a person was in hospital elsewhere or quality of care in the region.",
    ],
    description:
      "Share of acute hospital episodes with principal diagnosis E10 in a region other than the patient's home region, by home region and age (2021–2025, ÚZIS NRHZS NR-04-38). Czechia overall 23.0% at ages 0–19 (1,841 of 8,014 episodes) and 16.9% at ages 20+ (1,634 of 9,688). In Central Bohemia 75.9% and 40.8%, most of them in Prague. Regions are in a fixed order and the share does not measure quality of care.",
  },
  "33-device-persistence-by-age.vl.json": {
    text: "Share of people without a reimbursed pump or sensor 1 to 3 years after the first",
    subtitle: [
      "ÚZIS ČR, NDR (NR-18-01), strict insulin-only cohort, start 2019–2022 · CC BY 4.0",
      "Line = 95% confidence interval · A year without reimbursement is not proof of stopping",
      "Not shown: how many people gave up a pump or sensor: they may still wear it or pay for it themselves.",
    ],
    description:
      "Share of people in the strict insulin-only cohort with no reimbursement of the same device in the 1st, 2nd and 3rd calendar year after the first one, by age (start 2019–2022, ÚZIS NDR NR-18-01), with 95% confidence intervals. In year 3 for pumps 2.6% at ages 0–19, 6.6% at ages 20–39 and 9.9% at ages 40+, for sensors 2.6%, 5.9% and 4.4%. A year without reimbursement is not proof of stopping.",
  },
  "34-insulin-dispensing-by-region.vl.json": {
    text: "Insulin packages dispensed per 1,000 inhabitants by region of dispensing (2025)",
    subtitle: [
      "SÚKL eRecept (ATC A10A) and CZSO (OBY02D) · Packages, not people · All types of diabetes · CC BY 4.0",
      "Region = where it was dispensed, not residence · Not adjusted for age",
      "Not shown: use by people with type 1 or doses: people with type 2 use insulin too and pack sizes differ.",
    ],
    description:
      "Insulin packages (ATC A10A) dispensed on electronic prescriptions in 2025 per 1,000 inhabitants, by region of dispensing: from 170.6 in Central Bohemia to 264.4 in the Moravian-Silesian region, Czechia overall 228.7 (2,490,835 packages). This covers all types of diabetes and counts packages, not people. The region is where the package was dispensed, not where the person lives, and values are not adjusted for age. Regional totals leave out small counts hidden for privacy.",
  },
  "35-glucagon-dispensing-by-region.vl.json": {
    text: "Glucagon packages dispensed per 100,000 inhabitants by region of dispensing (2025)",
    subtitle: [
      "SÚKL eRecept (ATC H04AA), injection and nasal spray, and CZSO (OBY02D) · Packages, not people · CC BY 4.0",
      "Region = where it was dispensed, not residence · * without nasal spray, count hidden for privacy",
      "Not shown: how many people have glucagon at home or how many used it.",
    ],
    description:
      "Glucagon packages (ATC H04AA, injection and nasal spray) dispensed on electronic prescriptions in 2025 per 100,000 inhabitants, by region of dispensing: from 20.9 in Karlovy Vary to 125.1 in Prague, Czechia overall 59.0 (6,429 packages). These are packages, not people and not severe hypoglycemia episodes. The region is where the package was dispensed, not where the person lives. In Plzeň and Vysočina the number of nasal sprays is hidden for privacy.",
  },
};

export const EXTRA_PHRASE_EN: Record<string, string> = {
  // Charts 34 and 35
  "Kraj výdeje": "Region of dispensing",
  "Vydaná balení": "Packages dispensed",
  "Vydaná balení na 1 000 obyvatel": "Packages dispensed per 1,000 inhabitants",
  "Vydaná balení na 100 000 obyvatel": "Packages dispensed per 100,000 inhabitants",
  "Balení na 1 000 obyvatel": "Packages per 1,000 inhabitants",
  "Balení na 100 000 obyvatel": "Packages per 100,000 inhabitants",
  "Z toho injekce": "Of which injection",
  "Z toho nosní sprej": "Of which nasal spray",
  "Obyvatel k 1. 7.": "Population on July 1",

  // Chart 29
  "0–39 let": "Ages 0–39",
  "Poměr úmrtnosti (1 = stejně jako v celé ČR)": "Mortality ratio (1 = same as all of Czechia)",
  "Poměr úmrtnosti (SMR)": "Mortality ratio (SMR)",
  "95% interval od": "95% interval from",
  "95% interval do": "95% interval to",
  "Počet úmrtí": "Deaths",
  "Očekávaná úmrtí": "Expected deaths",

  // Chart 17
  "13022 Cílená kontrola": "13022 Targeted visit",
  "13051 Cílená edukace": "13051 Individual education",
  "81675 Albuminurie (UACR)": "81675 Albuminuria (UACR)",
  "13024 Screening nohy": "13024 Foot screening",
  "13082 Riziko hypoglykemie": "13082 Hypoglycemia risk",
  "13118 (VZP) AI sítnice neg.": "13118 (VZP) AI retina neg.",
  "13055 Ošetření defektu nohy": "13055 Foot ulcer treatment",
  "Unikátní pacienti (základní péče)": "Unique patients (core care)",
  "Unikátní pacienti (spec. screening)": "Unique patients (targeted screening)",
  Výkon: "Procedure",
  "Unikátní pacienti": "Unique patients",
  Kontakty: "Contacts",

  // Chart 18
  "0–4 let (předškolní)": "0–4 yrs (preschool)",
  "5–9 let": "5–9 yrs",
  "10–14 let": "10–14 yrs",
  "15–19 let": "15–19 yrs",
  "Věkové pásmo": "Age band",
  "Podíl s rtCGM (%)": "rtCGM share (%)",
  "Podíl s inzulinovou pumpou (%)": "Share with insulin pump (%)",
  "Podíl s průběžným rtCGM (%)": "Share with real-time CGM (%)",
  "Libovolný senzor (%)": "Any CGM/FGM sensor (%)",
  "Děti v pásmu (n)": "Youth in band (n)",
  "2018–19: 0–4 a 5–9 skryto (SDC < 5)": "2018–19: 0–4 & 5–9 suppressed (SDC < 5)",

  // Chart 19
  "Ženy (n = 151)": "Women (n = 151)",
  "Muži (n = 174)": "Men (n = 174)",
  "Věk 18 (2022)": "Age 18 (2022)",
  "Podíl kohorty se senzorem (%)": "Cohort sensor share (%)",
  "Podíl kohorty s pumpou (%)": "Cohort pump share (%)",
  "Věk téže uzavřené kohorty (roky 2018 až 2025)": "Age of closed cohort (2018 to 2025)",
  "Věk téže uzavřené kohorty (od roku 2018)": "Age of closed cohort (from 2018)",
  "Věk kohorty": "Cohort age",
  Skupina: "Group",
  "Senzor (%)": "Sensor (%)",
  "95% CI dolní (%)": "95% CI low (%)",
  "95% CI horní (%)": "95% CI high (%)",
  "Inzulinová pumpa (%)": "Insulin pump (%)",
  "Výchozí kohorta (n)": "Baseline cohort (n)",

  // Chart 20
  "Diabetologie a endokr.": "Diabetology & endocr.",
  "Dětská péče": "Pediatric care",
  "Oční, interní a ostatní": "Eye, internal & allied",
  "Unikátní pacienti u nejčastějšího výkonu oboru (dolní mez)":
    "Unique patients on top procedure code in field (lower bound)",
  Odbornost: "Specialty",
  "Kód odbornosti": "Specialty code",
  "Max. pacientů u 1 výkonu": "Max patients (single code)",
  "Kontakty celkem": "Total contacts",
  "Různých kódů výkonů": "Distinct procedure codes",

  // Chart 21
  "O24.0 Pregestační DM celkem": "O24.0 Pre-existing DM total",
  "O24.0 Z toho s operací": "O24.0 With surgery",
  "O24.4 Gestační DM celkem": "O24.4 Gestational DM total",
  "O24.4 Z toho s operací": "O24.4 With surgery",
  "Případy O24.0 (pregest. DM)": "O24.0 episodes (pre-existing)",
  "Případy O24.4 (GDM)": "O24.4 episodes (GDM)",
  "Počet případů": "Episodes",
  "Věk matky do 29 let": "Maternal age ≤ 29",
  "Věk matky 30+ let": "Maternal age 30+",

  // Chart 22
  "Centra dospělá": "Adult centers",
  "Centra dětská": "Ped. centers",
  Podiatrie: "Podiatry",
  Edukace: "Education",
  Psychologie: "Psychology",
  "Nutriční terapie": "Nutrition therapy",
  "0 (žádné v síti)": "0 (none in the network)",
  "1–2 pracoviště": "1–2 sites",
  "3 a více pracovišť": "3+ sites",
  "Garantovaná síť ČDS ČLS JEP": "Guaranteed ČDS care network",
  "Síť ČDS": "ČDS network",
  "Pracovišť v kraji": "Sites in region",
  "Institucionální místa v kraji celkem": "Distinct institutional NRPZS sites in region",

  // Chart 23
  "Unikátní pacienti (komplikace a děti)": "Unique patients (complications & ped.)",
  "Unikátní pacienti (týmová a akutní)": "Unique patients (team & emergency)",
  "501 Chirurgie": "501 Surgery",
  "209 Neurologie": "209 Neurology",
  "301 Dětské lékařství (amb.)": "301 Pediatrics (outp.)",
  "108 Nefrologie": "108 Nephrology",
  "102 Angiologie": "102 Angiology",
  "719 Urgentní příjem": "719 Emergency dept.",
  "006 Klinická farmacie": "006 Clinical pharmacy",
  "916 Nutriční terapeut": "916 Dietitian",
  "603 Gynekologie": "603 Gynecology",
  "901 Klinická psychologie": "901 Clinical psychology",
  "Kalendářní rok": "Calendar year",
  Rok: "Year",

  // Chart 24
  "Počet osob": "People",
  "Podíl ve věkovém pásmu (%)": "Share within age band (%)",

  // Chart 01 / 13 direct labels
  "Hrazený\\nsenzor: ": "Reimbursed\\nsensor: ",
  " mld.": "B",

  // Chart 25
  "NDR: 1 rok jen inzulin (vč. T2D)": "NDR: 1-yr insulin-only (incl. T2D)",
  "NRHZS 09543: E10 dospělí 18+": "NRHZS 09543: E10 adults 18+",
  "NRHZS 13022: E10 diabetolog": "NRHZS 13022: E10 diabetologist",
  "NDR: přísný odhad DM1 (od 2010)": "NDR: strict T1D (since 2010)",
  "NDR: děti 0–19 let (přísná)": "NDR: youth 0–19 (strict)",
  "Široké / vč. T2D": "Broad / incl. T2D",
  "Přísný odhad DM1 (~35 tis.)": "Strict T1D estimate (~35k)",
  "Děti 0–19 let": "Youth 0–19",
  "Počet osob (2025)": "People (2025)",
  "Počet osob (referenční rok 2025)": "People (reference year 2025)",
  "Orientační pásmo odhadů: 32–42 tis.": "Orientational estimate span: 32k–42k",
  "Orientační pásmo odhadů": "Orientational estimate span",
  "Dolní mez": "Lower bound",
  "Horní mez": "Upper bound",
  "Podskupina v pruhu": "Nested subset in bar",
  Definice: "Definition",

  // Chart 26
  "Hospitalizace E10 na 1 000 pacientů čistě na inzulinu":
    "E10 admissions per 1,000 insulin-only patients",
  "Na 1 000 pacientů": "Per 1,000 patients",
  "Na 1 000 pacientů o rok dříve": "Per 1,000 patients, prior year",
  "Případů celkem": "Episodes total",
  "Z toho neodkladných": "Of which emergency",
  "Z toho plánovaných": "Of which planned",
  "Z toho ve věku 0–19 let": "Of which aged 0–19",
  "Celá ČR: ": "Czechia: ",
  "Celá ČR": "Czechia overall",

  // Chart 27
  "0–19 let": "Ages 0–19",
  "20–39 let": "Ages 20–39",
  "40–59 let": "Ages 40–59",
  "60+ let": "Ages 60+",
  "Hospitalizace s JIP nebo ARO": "Episodes with ICU or ARO",
  "Průměrně dní na JIP a ARO": "Mean days in ICU and ARO",
  "Průměrně dní": "Mean days",

  // Chart 28
  "Průměrně dní na hospitalizaci": "Mean days per episode",
  "Počet hospitalizací": "Number of episodes",

  // Chart 30
  Neodkladná: "Emergency",
  Plánovaná: "Planned",
  "Ostatní vč. překladů": "Other incl. transfers",
  "Z toho ostatních vč. překladů": "Of which other incl. transfers",
  "Podíl neodkladných (%)": "Emergency share (%)",

  // Chart 31
  "Dlouhodobé (bazální)": "Long-acting (basal)",
  "Rychlé (k jídlu)": "Rapid-acting (mealtime)",
  "Kombinace s GLP-1 (2. typ)": "GLP-1 combinations (type 2)",
  "Premixované a střednědobé": "Premixed and intermediate",
  "Skupina inzulinu": "Insulin group",
  "Počet balení": "Packages",

  // Chart 32
  "20 a více let": "Ages 20+",
  "Hospitalizace v jiném kraji (%)": "Episodes in another region (%)",
  "Kraj bydliště": "Region of residence",
  "Případů v jiném kraji": "Episodes in another region",

  // Chart 33
  "40+ let": "Ages 40+",
  "1. rok": "Year 1",
  "2. rok": "Year 2",
  "3. rok": "Year 3",
  "Inzulinová pumpa": "Insulin pump",
  "Senzor (CGM nebo FGM)": "Sensor (CGM or FGM)",
  "Bez úhrady v daném roce (%)": "Not reimbursed that year (%)",
  "Bez úhrady (%)": "Not reimbursed (%)",
  "Kalendářní rok po první úhradě": "Calendar year after the first reimbursement",
  "Lidí bez úhrady": "People not reimbursed",
  "Sledovaných lidí": "People followed",
};
