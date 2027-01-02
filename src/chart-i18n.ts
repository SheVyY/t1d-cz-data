// Deterministic English (US) translation layer for all Vega-Lite chart specs (`visualizations/*.vl.json`).
// Keeps `visualizations/*.vl.json` as the single source of truth for data bindings, colors, and layout,
// while generating 100% English specs (`visualizations/en/*.vl.json`) and SVGs (`visualizations/svg/en/*.svg`)
// with zero Czech artifacts across README.en.md and docs/en/.

import { EXTRA_CHART_HEADERS_EN, EXTRA_PHRASE_EN } from "./chart-i18n-extra.ts";

export const CZ_REGION_NAMES_EN: Record<string, string> = {
  "Hlavní město Praha": "Prague",
  "Středočeský kraj": "Central Bohemia",
  "Jihočeský kraj": "South Bohemia",
  "Plzeňský kraj": "Plzeň",
  "Karlovarský kraj": "Karlovy Vary",
  "Ústecký kraj": "Ústí nad Labem",
  "Liberecký kraj": "Liberec",
  "Královéhradecký kraj": "Hradec Králové",
  "Pardubický kraj": "Pardubice",
  "Kraj Vysočina": "Vysočina",
  "Jihomoravský kraj": "South Moravia",
  "Olomoucký kraj": "Olomouc",
  "Zlínský kraj": "Zlín",
  "Moravskoslezský kraj": "Moravian-Silesian",
  "Česká republika": "Czechia overall",
  Česko: "Czechia",
};

interface ChartHeaderEn {
  text: string;
  subtitle: string[];
  description: string;
}

const CHART_HEADERS_EN: Record<string, ChartHeaderEn> = {
  "01-ndr-tech-adoption-15y.vl.json": {
    text: "Youth aged 0–19 with a reimbursed sensor: 11.6% in 2015, 98.6% in 2025",
    subtitle: [
      "ÚZIS ČR, NDR (NR-18-01, 2010–2025) · Insulin-only youth cohort (n = 3,289 to 5,193)",
      "At least 1 reimbursed voucher per calendar year (not 365-day wear) · CC BY 4.0",
      "Not shown: treatment results (HbA1c, time in range), daily wear or sensors people buy themselves.",
    ],
    description:
      "Share of insulin-only youth aged 0–19 (ATC A10A without A10B, n = 3,289 in 2010 to 5,193 in 2025) in the Czech National Diabetes Register with a reimbursed CGM/FGM sensor (11.6% in 2015 to 98.6% in 2025) or insulin pump (55.7% in 2025).",
  },
  "03-cgm-migration-youth.vl.json": {
    text: "CGM sensor generation shift in adolescents aged 10–19 (2024–2026)",
    subtitle: [
      "ÚZIS NR-04-82 + VZP 2024–2026 · All insured (top 8 VZP codes) · CC BY 4.0",
      "2026 is partial (Q1–Q2 only, 6 mo.) · Never sum unique patients across codes",
      "Not shown: sensor quality or market share. One person can appear under several codes in a year.",
    ],
    description:
      "Unique insured patients aged 10–19 in Czechia (all diagnoses and voucher types, top 8 CGM sensor VZP codes) in 2024, 2025 (12 months), and provisional 2026 (Q1–Q2, 6 months), separating Guardian 4 for MiniMed 780G (5014171) from standalone Guardian 4 (5014173).",
  },
  "04-hospitalizations-e10-30y.vl.json": {
    text: "Primary ICD-10 E10 inpatient hospitalizations in Czechia (1994–2024)",
    subtitle: [
      "ÚZIS ČR, NRHOSP (NR-05-01, 31 years) · Discharged episodes (not unique people) · CC BY 4.0",
      "Emergency and ages 0–19 are overlapping subsets of all E10 · Breaks: 2010 and 2020–2021",
      "Not shown: the number of people or whether severe cases fell: diagnosis coding changed too.",
    ],
    description:
      "31-year trend of discharged inpatient episodes with primary ICD-10 diagnosis E10 in Czechia (1994–2024): all E10 episodes plus overlapping subsets for emergency admissions and youth aged 0–19. Structural breaks: post-2010 recoding of seniors 60+ to E11, and 2020–2021 COVID-19 + CZ-DRG transition.",
  },
  "05-clinics-by-region.vl.json": {
    text: "Registered diabetology care sites by Czech region (Jan 2027, n = 832)",
    subtitle: [
      "ÚZIS ČR, NRPZS (NR-01-06) · 804 adult-only, 20 mixed, 8 pediatric-only · CC BY 4.0",
      "0 pediatric = none under that specialty (some under general pediatrics) · No FTE data",
      "Not shown: the number of doctors, capacity, waiting times or who takes new patients.",
    ],
    description:
      "Registered diabetology care sites across all 14 Czech regions (Jan 2027, n = 832 after excluding GPs, long-term care, labs, and trial sites, except 17 checked on their own websites: 804 adult-only, 20 serving both, and 8 pediatric-only), with direct right-hand labels for total pediatric-specialty sites per region.",
  },
  "06-transition-14-25.vl.json": {
    text: "Reimbursed sensors and pumps in the move to adult care (ages 14–25, women and men)",
    subtitle: [
      "ÚZIS ČR, NDR (NR-18-01, n = 24,672 patient-years, 2020–2024; 2025 men 20–29: 87.8%)",
      "Women 20–25 incl. GDM · Bottom: next yr without reimbursed sensor (age 16 SDC < 5) · CC BY 4.0",
      "Not shown: why someone has no reimbursed sensor, or whether they stopped wearing it or pay for it themselves.",
    ],
    description:
      "Two-panel view of pediatric-to-adult transition at ages 14–25 (insulin-only, n = 24,672 patient-years in 2020–2024): top panel shows cross-sectional sensor and pump shares by sex; bottom panel shows the share of sensor users remaining in NDR who have a next year without a reimbursed sensor (self-pay not captured, cause unknown; age 16 suppressed under < 5 SDC).",
  },
  "07-ndr-age-sex-aid-2025.vl.json": {
    text: "Reimbursed technologies and AID proxy (pump + rtCGM) by age and sex (2025)",
    subtitle: [
      "ÚZIS ČR, NDR (NR-18-01, 2025, insulin-only A10A without A10B, n = 68,109) · CC BY 4.0",
      "rtCGM + FGM > 100% (switchers) · Libre 2 Plus under FGM · Women 20–39 incl. GDM, 40+ more T2D",
      "Not shown: type 1 alone: from age 40 more people have type 2. The register cannot see if pump and sensor are linked.",
    ],
    description:
      "Two-panel comparison of diabetes technology uptake across 6 age bands and sex in 2025 (ÚZIS NDR NR-18-01, insulin-only cohort): top panel shows rtCGM, FGM, and pump + rtCGM (AID proxy); bottom panel compares pump + rtCGM between women and men across all age bands.",
  },
  "08-ndr-onset-speed-13y.vl.json": {
    text: "Reimbursed sensor and pump in the year of the first record (ages 0–19, 2013–2025)",
    subtitle: [
      "ÚZIS ČR, NDR (NR-18-01, first insulin-only record ages 0–19, 2010–2012 washout) · CC BY 4.0",
      "Solid: onset year Y0 (all new) · Dashed: next year Y+1 (followed patients; 2025 has no Y+1 yet)",
      "Not shown: how soon after diagnosis a child got a sensor: the register knows only the year.",
    ],
    description:
      "Speed of CGM/FGM sensor and insulin pump initiation in newly recorded insulin-only youth aged 0–19 (ÚZIS NDR NR-18-01, 2013–2025): onset-year (Y0) sensor uptake rose from 0.0% in 2013 to 95.0% in 2025 (98.5% by Y+1 for 2024), and onset-year pump initiation rose from 1.2% to 25.9% (41.6% by Y+1).",
  },
  "09-insulin-pumps-by-age.vl.json": {
    text: "Reimbursed insulin pump models: ages 10–19 vs. 40–49 (2024–2026)",
    subtitle: [
      "ÚZIS NR-04-82 + VZP 2024–2026 · All insured · CC BY 4.0",
      "Tubed pumps: 1×/48 mo. (new & 4-yr renewals only) · 2026 Q1–Q2 only",
      "*Medtrum A8 Nano: billed annually under 1 code via UHR1/2 (do not compare 1:1)",
      "Not shown: how many people wear a pump or which is better: only whose pump was reimbursed that year.",
    ],
    description:
      "Unique insured patients in Czechia for the top 5 actively reimbursed insulin pump models in 2024, 2025, and provisional 2026 (Q1–Q2), shown separately for ages 10–19 and 40–49. Never sum across codes or compare 48-month tubed pumps 1:1 with annually billed Medtrum A8 Nano.",
  },
  "10-onset-age-distribution.vl.json": {
    text: "Age at first insulin-only NDR record (2015–2024)",
    subtitle: [
      "ÚZIS NDR (NR-18-01, 5-yr washout 2010–2014, persistent Y0+Y+1, excl. transient GDM) · CC BY 4.0",
      "Avg people/yr · Under 40: 60% youth 0–19, 40% adults 20–39 · 40+: T2D/LADA",
      "Not shown: age at diagnosis: a record can come later, and from age 40 other types are more common.",
    ],
    description:
      "Average annual count of newly recorded insulin-only patients in Czechia (2015–2024 after a 5-year washout 2010–2014) remaining insulin-only in Y+1 (filtering ~80% of new female Y0 records in ages 20–39, chiefly transient GDM), across 5-year age bands 0–4 to 55–59 by sex.",
  },
  "11-insulins-and-glucagon-by-age.vl.json": {
    text: "Insulin analogs and reimbursed glucagon by age (ages 0–39, 2025)",
    subtitle: [
      "ÚZIS NR-04-80 (2025, publicly reimbursed fills only, all diagnoses) · 1 SÚKL name per bar · CC BY 4.0",
      "Never sum across products · Other forms of the same brand (pen vs. vial) are listed separately",
      "Not shown: doses or how many people use insulin in total: each bar is one product name.",
    ],
    description:
      "Two-panel view of reimbursed insulin analogs and rescue glucagon across ages 0–9, 10–19, 20–29, and 30–39 in 2025 (ÚZIS NR-04-80, rok_nazev_vek). Each bar represents one selected registered SÚKL product name (chosen as the most prescribed forms; for Lantus, Fiasp, Lyumjev, and NovoRapid, other packs or pens appear under separate SÚKL names and are not summed here; Tresiba and Toujeo combine 2 strengths/packs under one SÚKL name). Bottom panel compares reimbursed injectable GlucaGen HypoKit (1 mg, 1+1 ml) vs. nasal Baqsimi (3 mg, 1 dose; insurers pay CZK 486.61, the patient the rest).",
  },
  "12-dka-and-complications-16y.vl.json": {
    text: "Acute hospitalizations by 4-character ICD-10 E10 subcode (2010–2025)",
    subtitle: [
      "ÚZIS ČR, NRHZS (NR-04-40, Kyseľová A., Menšíková K. et al.) · Acute episodes · CC BY 4.0",
      "Coma (E10.0) and multiple complications (E10.7) fell, partly due to recoding; DKA (E10.1) is at about 970 episodes a year",
      "Not shown: the number of people or whose diabetes was new. Falls may also reflect coding changes.",
    ],
    description:
      "16-year trend of acute inpatient episodes with primary 4-character ICD-10 E10 diagnosis in Czechia (2010–2025, NRHZS NR-04-40): diabetic ketoacidosis E10.1 (971 in 2025, incl. 395 in ages 0–19), uncomplicated E10.9 (1,229), multiple complications E10.7 (2,757 to 280), and coma E10.0 (867 to 118).",
  },
  "13-insurers-device-spend-5y.vl.json": {
    text: "Devices for all diabetes types cost insurers 2.68B CZK: up 48% since 2021, 11% after inflation",
    subtitle: [
      "ÚZIS ČR, NRHZS (NR-04-30, Vysoudil M. et al.) + VZP PZT + CZSO CPI (2025 = 100) · CC BY 4.0",
      "Nominal +48% (sensors +84%); real growth in constant 2025 CZK was +11% (2.42B → 2.68B)",
      "Not shown: spending on type 1: the data do not separate types. Copays are not included.",
    ],
    description:
      "Five-year trend of annual CZK reimbursements across all 7 Czech public health insurers for Group 05 diabetes devices from NR-04-30 (2021–2025): nominal total grew from 1.81B to 2.68B CZK (+48%), while constant-2025 CZK adjusted by CZSO CPI (2025 = 100) grew +11% (2.42B to 2.68B CZK).",
  },
  "14-cz-map-youth-prevalence.vl.json": {
    text: "People treated with insulin only per 100,000 inhabitants: youth 0–19 and all ages by region (2025)",
    subtitle: [
      "ÚZIS ČR, NDR (NR-18-01) + CZSO OBY02D (mid-year Jul 1, 2025) · CC BY 4.0",
      "Shared deviation from CZ average · Youth 0–19: 204–251 · ESP 2013 (incl. older insulin-treated T2D): 441–755 / 100k",
      "Not shown: type 1 alone: the all-ages map includes older people with type 2. The data do not say why regions differ.",
    ],
    description:
      "Two-panel equal-area choropleth map of all 14 Czech NUTS-3 regions in 2025 (CZSO OBY02D + ÚZIS NDR NR-18-01) on a shared symmetric deviation scale (-35% to +35% from national mean): top map shows that insulin-only youth aged 0–19 prevalence is broadly similar across Czech regions (204–251 per 100k, -10% to +11%); bottom map shows a west-to-east gradient in ESP 2013 all-age insulin-only prevalence (441–755 per 100k, -28% to +24%), appearing mainly in older adults (likely mostly insulin-treated T2D).",
  },
  "15-device-commuting-by-district.vl.json": {
    text: "Reimbursed sensors and pumps prescribed outside the home district (top 15, 2025)",
    subtitle: [
      "ÚZIS ČR, NRHZS (NR-04-46) + VZP PZT · Packages prescribed outside district (%) · CC BY 4.0",
      "Dashed: national share (all 77 districts) · suppressed shares (< 5) are not drawn",
      "Not shown: why people travel or whether care is missing in their district.",
    ],
    description:
      "Top 15 Czech LAU-1 districts by share of reimbursed CGM/FGM sensor packages prescribed outside the patient's district of residence in 2025 (ÚZIS NR-04-46), paired with the out-of-district share for insulin pumps and national shares from all 77 districts. Suppressed shares (package counts of 1 to 4) are not drawn.",
  },
  "16-device-prescribers-by-site-type.vl.json": {
    text: "Who prescribes reimbursed sensors and pumps (2025)",
    subtitle: [
      "ÚZIS ČR, NRHZS (NR-04-68), processed by t1d-cz-data · 12 months of 2025 · CC BY 4.0",
      "Share of person-months (one insured person with a prescription in a month counts once)",
      "ČDS center = site of a provider running a ČDS center (prescriber's site, not residence)",
      // A rule, not a description of today's data: which cells are suppressed changes with
      // every refresh, and the transforms drop a bar with one visible segment on their own.
      "Suppressed cells (fewer than 5 people or 3 providers) are not shown; shares are of the",
      "sites shown, and a bar with a single visible site type is left out",
      "Not shown: quality of care or how many patients each site has.",
    ],
    description:
      "Horizontal 100% stacked bars of the share of person-months with a reimbursed CGM sensor or insulin pump in 2025 by type of prescribing site (provider running a ČDS center, other diabetology, pediatrics, other), for children 0-19 and adults 20+ (ÚZIS NR-04-68). Suppressed cells are not shown and not imputed.",
  },
  ...EXTRA_CHART_HEADERS_EN,
};

// Exact string replacements for titles, axis titles, legend items, tooltips, and annotations.
const EXACT_PHRASE_EN: Record<string, string> = {
  ...EXTRA_PHRASE_EN,
  // Chart 01
  "2019: rozšíření úhrad\nsenzorů CGM/FGM": "2019: expanded CGM/FGM\nsensor reimbursement",
  "Rozšíření úhrad CGM (2019)": "Expanded CGM reimbursement (2019)",
  "Kalendářní rok": "Calendar year",
  "Podíl mládeže 0–19 let (%)": "Share of youth aged 0–19 (%)",
  "Senzory CGM/FGM (%)": "CGM/FGM sensors (%)",
  "Inzulinové pumpy (%)": "Insulin pumps (%)",
  Rok: "Year",
  Ukazatel: "Metric",
  "Podíl (%)": "Share (%)",
  "Mládež 0–19 čistě na inzulinu (n)": "Insulin-only youth 0–19 (n)",

  // Chart 02
  "Podíl mládeže 0–19 let s inzulinovou pumpou (%)": "Youth aged 0–19 with an insulin pump (%)",
  "≥ průměr ČR": "≥ National average",
  "< průměr ČR": "< National average",
  "≥ průměr ČR (55,7 %)": "≥ National avg (55.7%)",
  "< průměr ČR (55,7 %)": "< National avg (55.7%)",
  "Kraj bydliště": "Region of residence",
  "Podíl s pumpou (%)": "Pump share (%)",
  "95% Wilson CI dolní (%)": "95% Wilson CI low (%)",
  "95% Wilson CI horní (%)": "95% Wilson CI high (%)",
  "Průměr ČR: ": "CZ avg: ",
  // Name of the national-average row in the per-chart CSV (charts 02 and 15)
  "Průměr ČR": "National average",
  "Průměr ČR: 55,7 %": "National avg: 55.7%",

  // Chart 03
  "Libre 2 (vyřazeno)": "Libre 2 (retired)",
  "Guardian 4 (k pumpě 780G)": "Guardian 4 (for 780G pump)",
  "Guardian 4 (samostatný)": "Guardian 4 (standalone)",
  "2026 (předb. Q1–Q2)": "2026 (prov. Q1–Q2)",
  "Unikátní pojištěnci 10–19 let (každý kód zvlášť)":
    "Unique insured ages 10–19 (each code separately)",
  Senzor: "Sensor",
  "Kód VZP": "VZP code",
  Období: "Period",
  "Unikátní pacienti": "Unique patients",

  // Chart 04
  "2010: kódování 60+": "2010: 60+ E10→E11 recoding",
  "2020–21: COVID + CZ-DRG": "2020–21: COVID-19 + CZ-DRG",
  "Všechny E10 (celkem)": "All E10 episodes (total)",
  "Neodkladné / akutní (podmnožina)": "Emergency admissions (subset)",
  "Mládež 0–19 let (podmnožina)": "Youth aged 0–19 (subset)",
  "Rok propuštění": "Discharge year",
  "Počet ukončených hospitalizací": "Discharged inpatient episodes",
  Série: "Series",
  "Počet případů": "Episodes",
  "Podíl akutních v dané sérii (%)": "Emergency share in series (%)",

  // Chart 05
  "Jen dětská": "Pediatric only",
  "Smíšená (oba obory)": "Mixed (adult & pediatric)",
  "Jen dospělá": "Adult only",
  "Počet registrovaných míst poskytování (vpravo: počet s dětskou diabetologií)":
    "Registered care sites (right label: sites with pediatric specialty)",
  Kraj: "Region",
  "Typ pracoviště": "Site specialty",
  "Počet pracovišť": "Sites",
  "S dětskou diabetologií celkem": "Total with pediatric diabetology",
  "Celkem v kraji": "Region total",

  // Chart 06
  "Věk 18 (přechod)": "Age 18 (transition)",
  "Podíl s technologií (%)": "Technology uptake (%)",
  "Senzor CGM/FGM (ženy)": "CGM/FGM sensor (women)",
  "Senzor CGM/FGM (muži)": "CGM/FGM sensor (men)",
  "Inzulinová pumpa (ženy)": "Insulin pump (women)",
  "Inzulinová pumpa (muži)": "Insulin pump (men)",
  Ženy: "Women",
  Muži: "Men",
  "Věk (roky)": "Age (years)",
  Osoboroky: "Patient-years",
  "Věk k 31. 12. (roky)": "Age on Dec 31 (years)",
  "Rok bez hrazeného senzoru (%)": "Next yr without reimbursed sensor (%)",
  Pohlaví: "Sex",
  "Meziročně bez hrazeného senzoru (%)": "Next year without reimbursed sensor (%)",

  // Chart 07
  "rtCGM (v reálném čase)": "rtCGM (real-time)",
  "FGM / isCGM": "FGM / isCGM",
  "Pumpa + rtCGM (odhad AID)": "Pump + rtCGM (AID proxy)",
  "Podíl pacientů (%)": "Share of patients (%)",
  "Věkové pásmo (roky)": "Age band (years)",
  Technologie: "Technology",
  "rtCGM mezi uživateli pumpy (%)": "rtCGM among pump users (%)",
  "Pacienti (n)": "Patients (n)",
  "Ženy (Pumpa + rtCGM)": "Women (Pump + rtCGM)",
  "Muži (Pumpa + rtCGM)": "Men (Pump + rtCGM)",
  "Pumpa + rtCGM (%)": "Pump + rtCGM (%)",
  Skupina: "Group",
  "Pumpa celkem (%)": "Total pump (%)",
  "rtCGM celkem (%)": "Total rtCGM (%)",

  // Chart 08
  "Úhrady CGM/FGM (2019)": "CGM/FGM reimbursement (2019)",
  "důvod neuveden)": "reason not recorded)",
  "Rok prvního záznamu v NDR (Y0)": "Year of first NDR record (Y0)",
  "Podíl osob 0–19 let s prvním záznamem (%)": "Share of newly recorded youth 0–19 (%)",
  "Senzor v roce 1. záznamu (Y0)": "Sensor in onset year (Y0)",
  "Senzor v dalším roce (Y+1)": "Sensor by next year (Y+1)",
  "Pumpa v roce 1. záznamu (Y0)": "Pump in onset year (Y0)",
  "Pumpa v dalším roce (Y+1)": "Pump by next year (Y+1)",
  "Rok 1. záznamu": "Onset year",
  "Osoby 0–19 let s 1. záznamem (Y0)": "Newly recorded youth 0–19 (Y0)",
  "Sledováno v Y+1": "Followed in Y+1",
  Pumpa: "Pump",

  // Chart 09
  "Dospívající 10–19 let": "Adolescents ages 10–19",
  "Dospělí 40–49 let": "Adults ages 40–49",
  "Medtrum A8 Nano (roční*)": "Medtrum A8 Nano (yr*)",
  "Model pumpy": "Pump model",
  Věk: "Age band",
  "Unikátní pojištěnci za rok (každý kód zvlášť, nikdy nesčítat)":
    "Unique insured per year (each code separately; never sum)",

  // Chart 10
  "Ženy (i další rok)": "Women (persistent Y0+Y+1)",
  "Muži (i další rok)": "Men (persistent Y0+Y+1)",
  "Věk při prvním záznamu v NDR (roky)": "Age at first NDR record (years)",
  "První záznamy za rok (průměr 2015–2024)": "First NDR records per year (2015–2024 avg)",
  "Věk při prvním záznamu": "Age at first record",
  "Průměr/rok (i další rok)": "Average/yr (persistent Y0+Y+1)",
  "Celkem za 10 let (2015–2024)": "10-year total (2015–2024)",
  "Všichni v Y0 (vč. přechodného GDM)": "All in Y0 (incl. transient GDM)",
  "Od 40 let přibývá T2D / LADA": "40+: rising T2D / LADA share",

  // Chart 11
  "Hlavní moderní bazální a bolusové inzuliny (2025)":
    "Selected modern basal & bolus insulin products (2025)",
  "Unikátní pojištěnci (každý přípravek zvlášť)": "Unique insured (each SÚKL product separately)",
  "Lyumjev 1×10 ml lahv.": "Lyumjev 1×10 ml vial",
  "Věk:": "Age:",
  Přípravek: "Product (pack)",
  "Účinná látka": "Active substance",
  "Unikátní pacienti (2025)": "Unique patients (2025)",
  "Hrazený záchranný glukagon: injekční vs. nosní (2025)":
    "Reimbursed rescue glucagon: injectable vs. nasal (2025)",
  "GlucaGen 1 mg (1+1 ml)": "GlucaGen 1 mg (1+1 ml)",
  "Baqsimi 3 mg (1×, ZP)": "Baqsimi 3 mg (1×, cov.)",
  "Unikátní pojištěnci s hrazeným výdejem (2025)": "Unique insured with reimbursed fill (2025)",
  "Unikátní pacienti (hrazeno ZP)": "Unique patients (reimbursed)",

  // Chart 12
  "Akutní hospitalizační případy": "Acute inpatient episodes",
  "E10.1 Ketoacidóza (DKA)": "E10.1 Ketoacidosis (DKA)",
  "E10.9 Bez komplikací": "E10.9 Without complications",
  "E10.7 Mnohočetné komplikace": "E10.7 Multiple complications",
  "E10.0 Kóma": "E10.0 Coma",
  Diagnóza: "Diagnosis",
  "Případy celkem": "Total episodes",
  "Podíl ze všech E10 (%)": "Share of all E10 (%)",
  "Děti 0–19 let": "Youth 0–19",
  "Mladí dospělí 20–39 let": "Young adults 20–39",

  // Chart 13
  "CGM/FGM senzory": "CGM/FGM sensors",
  "Sety a zásobníky": "Infusion sets & reservoirs",
  "Inzulinové pumpy": "Insulin pumps",
  "Testovací proužky": "Blood glucose strips",
  "Ostatní (jehly, vysílače aj.)": "Other (needles, transmitters)",
  "Kalendářní rok vykázání": "Calendar billing year",
  "Roční úhrada všech 7 pojišťoven (mil. Kč)":
    "Annual reimbursement by all 7 insurers (million CZK)",
  "Kategorie pomůcek": "Device category",
  "Roční úhrada (mil. Kč)": "Annual reimbursement (million CZK)",
  "Roční úhrada (mld. Kč)": "Annual reimbursement (B CZK)",
  "Stálé ceny 2025 (mld. Kč)": "Constant 2025 prices (B CZK)",
  "ČSÚ CPI (2025 = 100)": "CZSO CPI (2025 = 100)",
  "Celkem za rok (mld. Kč)": "Total for year (B CZK)",
  "Reálná změna do posledního roku (%)": "Real change to latest year (%)",

  // Chart 14
  "Odchylka od průměru ČR (%)": "Deviation from CZ avg (%)",
  "Mládež 0–19 let (odhad DM1): počet na 100 000 obyvatel 0–19 let":
    "Youth ages 0–19 (T1D proxy): rate per 100,000 inhabitants ages 0–19",
  "Všichni na inzulinu (vč. starších s DM2): míra ESP 2013 na 100 000 obyvatel":
    "All insulin-only (incl. older insulin-treated T2D): ESP 2013 rate per 100,000",
  "Na 100 tis. (0–19)": "Per 100k (0–19)",
  "ESP 2013 / 100 tis.": "ESP 2013 / 100k",
  "Mládež 0–19 / 100 tis.": "Youth 0–19 / 100k",
  "95% Byar CI dolní": "95% Byar CI low",
  "95% Byar CI horní": "95% Byar CI high",
  "Pacienti 0–19 (n)": "Patients 0–19 (n)",
  "Obyvatelé 0–19 (ČSÚ)": "Population 0–19 (CZSO)",
  "ESP 2013 ASR / 100 tis.": "ESP 2013 ASR / 100k",
  "95% Fay-Feuer CI dolní": "95% Fay-Feuer CI low",
  "95% Fay-Feuer CI horní": "95% Fay-Feuer CI high",
  "Hrubá míra / 100 tis.": "Crude rate / 100k",
  "Pracoviště / 100 tis.": "Care sites / 100k",

  // Chart 15
  "CGM/FGM senzory (%)": "CGM/FGM sensors (%)",
  "Průměr ČR CGM: ": "CZ avg CGM: ",
  "Pumpy: ": "Pumps: ",
  "Hrazená\\npumpa: ": "Reimbursed\\npump: ",
  "skryto (< 5)": "suppressed (< 5)",
  // Tooltip and table text for an empty cell, by reason (charts 08, 12, 18)
  "skryto (ochrana soukromí)": "suppressed (privacy)",
  "zatím není k dispozici": "not available yet",
  "Podíl balení předepsaných mimo okres bydliště (%)":
    "Share of packages prescribed outside home district (%)",
  "Okres bydliště": "District of residence",
  "CGM/FGM mimo okres (%)": "CGM/FGM outside district (%)",
  "Inzulinové pumpy mimo okres (%)": "Insulin pumps outside district (%)",

  // Chart 16
  "Senzory, děti 0–19": "CGM sensors, children 0–19",
  "Senzory, dospělí 20+": "CGM sensors, adults 20+",
  "Pumpy, děti 0–19": "Insulin pumps, children 0–19",
  "Poskytovatel s centrem ČDS": "Provider running a ČDS center",
  "Ostatní diabetologie": "Other diabetology",
  Pediatrie: "Pediatrics",
  Ostatní: "Other",
  "Podíl osoboměsíců podle typu pracoviště (2025)":
    "Share of person-months by type of prescribing site (2025)",
  "Předepisující pracoviště": "Prescribing site",
  Podíl: "Share",
  Osoboměsíce: "Person-months",
};

// Expression-level replacements for Vega `calculate`, `labelExpr`, and `test` strings.
const CALC_REPLACEMENTS: Array<[string, string]> = [
  ["datum.value + ' %'", "datum.value + '%'"],
  [
    "datum.value > 0 ? '+' + datum.value + ' %' : datum.value === 0 ? '0 %' : datum.value + ' %'",
    "datum.value > 0 ? '+' + datum.value + '%' : datum.value === 0 ? '0%' : datum.value + '%'",
  ],
  [
    "replace(format(datum.total_czk / 1000000000, '.2f'), '.', ',') + (datum.year == datum.last_year ? ' mld. Kč' : ' mld.')",
    "format(datum.total_czk / 1000000000, '.2f') + (datum.year == datum.last_year ? 'B CZK' : 'B')",
  ],
  ["replace(format(datum.value, '.1f'), '.', ',') + ' mld.'", "format(datum.value, '.1f') + 'B'"],
  [
    "replace(format(datum.total_czk / 1000000000, '.2f'), '.', ',')",
    "format(datum.total_czk / 1000000000, '.2f')",
  ],
  ["replace(format(datum.podil, '.1f'), '.', ',') + ' %'", "format(datum.podil, '.1f') + '%'"],
  [
    "replace(format(datum.pct_any_sensor, '.1f'), '.', ',') + ' %'",
    "format(datum.pct_any_sensor, '.1f') + '%'",
  ],
  [
    "replace(format(datum.pct_pump, '.1f'), '.', ',') + ' %'",
    "format(datum.pct_pump, '.1f') + '%'",
  ],
  [
    "'Stálé ceny 2025 (CPI ČSÚ): ' + replace(format(datum.real_2025_bln, '.2f'), '.', ',') + ' mld. (' + (datum.real_change_pct >= 0 ? '+' : '−') + abs(datum.real_change_pct) + ' %)'",
    "'Constant 2025 CZK (CZSO CPI): ' + format(datum.real_2025_bln, '.2f') + 'B (' + (datum.real_change_pct >= 0 ? '+' : '−') + abs(datum.real_change_pct) + '%)'",
  ],
  ["replace(format(datum.cz_rate, '.1f'), '.', ',')", "format(datum.cz_rate, '.1f')"],
  ["replace(format(datum.rate, '.1f'), '.', ',')", "format(datum.rate, '.1f')"],
  ["'Praha '", "'Prague '"],
  // Map English NUTS-3 abbreviations on Chart 14 to match `REGION_ABBR_EN` in docs/region-explorer-logic.mjs.
  [
    "datum.region_code === 'CZ010' ? 'PH' : datum.region_code === 'CZ020' ? 'SČ' : datum.region_code === 'CZ031' ? 'JČ' : datum.region_code === 'CZ032' ? 'PL' : datum.region_code === 'CZ041' ? 'KV' : datum.region_code === 'CZ042' ? 'ÚL' : datum.region_code === 'CZ051' ? 'LB' : datum.region_code === 'CZ052' ? 'HK' : datum.region_code === 'CZ053' ? 'PA' : datum.region_code === 'CZ063' ? 'VY' : datum.region_code === 'CZ064' ? 'JM' : datum.region_code === 'CZ071' ? 'OL' : datum.region_code === 'CZ072' ? 'ZL' : 'MS'",
    "datum.region_code === 'CZ010' ? 'Prague' : datum.region_code === 'CZ020' ? 'CB' : datum.region_code === 'CZ031' ? 'SB' : datum.region_code === 'CZ032' ? 'PL' : datum.region_code === 'CZ041' ? 'KV' : datum.region_code === 'CZ042' ? 'UL' : datum.region_code === 'CZ051' ? 'LB' : datum.region_code === 'CZ052' ? 'HK' : datum.region_code === 'CZ053' ? 'PA' : datum.region_code === 'CZ063' ? 'VY' : datum.region_code === 'CZ064' ? 'SM' : datum.region_code === 'CZ071' ? 'OL' : datum.region_code === 'CZ072' ? 'ZL' : 'MS'",
  ],
  ["' (z toho '", "' (incl. '"],
  ["' dětí 0–19)'", "' youth 0–19)'"],
  // Each chart-15 label needs its own field: Vega-Lite merges aggregates that share an output name.
  ["replace(format(datum.avg_cgm, '.1f'), '.', ',') + ' %'", "format(datum.avg_cgm, '.1f') + '%'"],
  [
    "replace(format(datum.avg_pump, '.1f'), '.', ',') + ' %'",
    "format(datum.avg_pump, '.1f') + '%'",
  ],
  [
    "replace(format(datum.total_czk / 1000000000, '.2f'), '.', ',') + ' mld. Kč'",
    "format(datum.total_czk / 1000000000, '.2f') + 'B CZK'",
  ],
  [
    "replace(format(datum.czk_sum / 1000000000, '.2f'), '.', ',')",
    "format(datum.czk_sum / 1000000000, '.2f')",
  ],
  ["' (předb. Q1–Q'", "' (prov. Q1–Q'"],
  ["'dětská: '", "'pediatric: '"],
  ["'Senzor CGM/FGM'", "'CGM/FGM sensor'"],
  ["'Inzulinová pumpa'", "'Insulin pump'"],
  ["'ženy'", "'women'"],
  ["'muži'", "'men'"],
  ["'Ženy'", "'Women'"],
  ["'Muži'", "'Men'"],
  ["'Senzor'", "'Sensor'"],
  ["'Pumpa'", "'Pump'"],
  ["format(datum.share * 100, '.0f') + ' %'", "format(datum.share * 100, '.0f') + '%'"],
  [
    "(datum.device_category == 'cgm_sensor' ? 'Senzory' : 'Pumpy')",
    "(datum.device_category == 'cgm_sensor' ? 'CGM sensors' : 'Insulin pumps')",
  ],
  ["', děti 0–19'", "', children 0–19'"],
  ["', dospělí 20+'", "', adults 20+'"],
];

function buildRegionTranslateExpr(): string {
  const entries = Object.entries(CZ_REGION_NAMES_EN);
  return entries.reduceRight(
    (fallback, [cs, en]) => `datum.region_name === '${cs}' ? '${en}' : ${fallback}`,
    "datum.region_name"
  );
}

function buildSubstanceTranslateExpr(): string {
  return (
    "datum.substance_name === 'inzulin degludek' ? 'insulin degludec' : " +
    "datum.substance_name === 'inzulin glargin' ? 'insulin glargine' : " +
    "datum.substance_name === 'inzulin aspart' ? 'insulin aspart' : " +
    "datum.substance_name === 'inzulin lispro' ? 'insulin lispro' : " +
    "datum.substance_name === 'glukagon' ? 'glucagon' : datum.substance_name"
  );
}

function translateCalcExpr(expr: string): string {
  let out = expr;
  for (const [from, to] of CALC_REPLACEMENTS) {
    out = out.replaceAll(from, to);
  }
  // Replace quoted exact phrases longest-first so compound labels translate before short tokens.
  const sortedPhrases = Object.entries(EXACT_PHRASE_EN).sort((a, b) => b[0].length - a[0].length);
  for (const [cs, en] of sortedPhrases) {
    out = out.replaceAll(`'${cs}'`, `'${en}'`);
  }
  return out;
}

function walkAndTranslate(node: unknown): unknown {
  if (typeof node === "string") {
    return EXACT_PHRASE_EN[node] ?? node;
  }
  if (Array.isArray(node)) {
    return node.map((item) => walkAndTranslate(item));
  }
  if (node && typeof node === "object") {
    const obj = node as Record<string, unknown>;
    const copy: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      if ((k === "calculate" || k === "labelExpr" || k === "test") && typeof v === "string") {
        copy[k] = translateCalcExpr(v);
      } else if (
        k === "url" &&
        typeof v === "string" &&
        (v.startsWith("../data/") || v.startsWith("geo/"))
      ) {
        copy[k] = `../${v}`;
      } else {
        copy[k] = walkAndTranslate(v);
      }
    }
    return copy;
  }
  return node;
}

/** Charts that print Czech region names, which the English specs translate on load. */
const REGION_NAME_CHARTS: ReadonlySet<string> = new Set([
  "02-ndr-regional-equity-2025.vl.json",
  "05-clinics-by-region.vl.json",
  "14-cz-map-youth-prevalence.vl.json",
  "22-cds-specialized-networks-by-region.vl.json",
  "26-hospitalizations-by-region.vl.json",
  "32-hospitalizations-outside-region.vl.json",
  "34-insulin-dispensing-by-region.vl.json",
  "35-glucagon-dispensing-by-region.vl.json",
]);

function rewriteRegionFieldToEn(node: unknown): unknown {
  if (Array.isArray(node)) return node.map((item) => rewriteRegionFieldToEn(item));
  if (node && typeof node === "object") {
    const obj = node as Record<string, unknown>;
    const copy: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (k === "field" && v === "region_name") copy[k] = "region_name_en";
      else if (k === "groupby" && Array.isArray(v))
        copy[k] = v.map((name) => (name === "region_name" ? "region_name_en" : name));
      else if (k === "calculate" && typeof v === "string")
        copy[k] = v.replace(/\bdatum\.region_name\b/g, "datum.region_name_en");
      else copy[k] = rewriteRegionFieldToEn(v);
    }
    return copy;
  }
  return node;
}

function rewriteSubstanceFieldToEn(node: unknown): unknown {
  if (Array.isArray(node)) return node.map((item) => rewriteSubstanceFieldToEn(item));
  if (node && typeof node === "object") {
    const obj = node as Record<string, unknown>;
    const copy: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      copy[k] =
        k === "field" && v === "substance_name"
          ? "substance_name_en"
          : rewriteSubstanceFieldToEn(v);
    }
    return copy;
  }
  return node;
}

/**
 * Translates a Czech Vega-Lite spec (`visualizations/*.vl.json`) into a standalone US English
 * Vega-Lite spec (`visualizations/en/*.vl.json`) with English titles, axes, legends, tooltips,
 * region names, substance names, and US number/currency formatting.
 */
export function translateVegaLiteSpecToEn(
  fileName: string,
  csSpec: Record<string, unknown>
): Record<string, unknown> {
  const header = CHART_HEADERS_EN[fileName];
  if (!header) {
    throw new Error(
      `Missing English chart header translation for ${fileName} in src/chart-i18n.ts`
    );
  }

  let enSpec = walkAndTranslate(structuredClone(csSpec)) as Record<string, unknown>;
  enSpec.title = {
    ...((enSpec.title as Record<string, unknown>) ?? {}),
    text: header.text,
    subtitle: header.subtitle,
  };
  enSpec.description = header.description;

  if (REGION_NAME_CHARTS.has(fileName)) {
    enSpec = rewriteRegionFieldToEn(enSpec) as Record<string, unknown>;
    const regionTransform = { calculate: buildRegionTranslateExpr(), as: "region_name_en" };
    const existing = Array.isArray(enSpec.transform) ? enSpec.transform : [];
    enSpec.transform = [regionTransform, ...existing];
  }

  // Map Czech WHO insulin active substance names to English on Chart 11 tooltips.
  if (fileName === "11-insulins-and-glucagon-by-age.vl.json") {
    enSpec = rewriteSubstanceFieldToEn(enSpec) as Record<string, unknown>;
    const subTransform = { calculate: buildSubstanceTranslateExpr(), as: "substance_name_en" };
    const existing = Array.isArray(enSpec.transform) ? enSpec.transform : [];
    enSpec.transform = [...existing, subTransform];
  }

  // Use native English specialty names column on Chart 20 (`specialty_name_cs` -> `specialty_name_en`).
  if (fileName === "20-procedures-by-specialty-e10.vl.json") {
    enSpec = JSON.parse(
      JSON.stringify(enSpec).replaceAll('"specialty_name_cs"', '"specialty_name_en"')
    ) as Record<string, unknown>;
  }

  return enSpec;
}
