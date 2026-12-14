// Dataset schemas: NDR transition cohort, districts and age, sex and technology profiles.
// Part of DATASET_SCHEMAS in schemas.ts; file order there is the published table order.
import type { DatasetSpec } from "./schema-types.ts";

export const NDR_COHORT_AGE_SCHEMAS: readonly DatasetSpec[] = [
  {
    name: "t1d-ndr-transition-cohort",
    excelSheetName: "1.5 Přechod, kohorta",
    titleCs:
      "ÚZIS NDR NR-18-01: Uzavřená longitudinální kohorta přechodu do dospělosti (2018–2025)",
    titleEn:
      "UZIS NDR NR-18-01: Closed Longitudinal Transition Cohorts Followed by Patient ID (2018–2025)",
    descriptionCs:
      "Sledování fixních uzavřených kohort týchž pojištěnců čistě na inzulinu podle anonymního id_pacient napříč 8 roky (cohort_2018_age14: věk 14 až 21 let; cohort_2018_age16: věk 16 až 23 let), stratifikované podle pohlaví (all, male, female).",
    descriptionEn:
      "Closed longitudinal pediatric-to-adult transition cohorts tracked by anonymous patient ID across 8 calendar years (2018 to 2025) from UZIS CR NR-18-01 (cohort_2018_age14 ages 14 to 21; cohort_2018_age16 ages 16 to 23), stratified by sex. Separates individual trajectories from birth-cohort effects using fixed intention-to-treat denominators (baseline_patients) and < 5 SDC.",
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
    excelSheetName: "1.3 NDR 77 okresů",
    titleCs: "ÚZIS NDR NR-18-01: Okresní přehled využívání CGM a pump (77 okresů LAU-1)",
    titleEn: "UZIS NDR NR-18-01: District-Level (LAU-1) CGM & Pump Adoption with <5 Suppression",
    descriptionCs:
      "Podíly senzorů a inzulinových pump v 77 okresech ČR (LAU-1 kódy CZ0100–CZ0806) za poslední uzavřený rok NDR se statistickou ochranou malých buněk (< 5).",
    descriptionEn:
      "District-level reimbursed CGM/FGM sensor and insulin pump adoption with 95% Wilson confidence intervals across all 77 Czech LAU-1 districts for the latest closed NDR year from UZIS CR NR-18-01 (youth_0_19_insulin_only and insulin_only_all). Excludes unknown residence CZ0999 and applies primary, complementary, and secondary small-cell statistical disclosure control (< 5 SDC).",
    methodologyNoteCs:
      "Pacienti s neznámým nebo neuvedeným okresem bydliště (CZ0999) nejsou zahrnuti v řádcích 77 okresů, takže součet okresních počtů se nemusí rovnat celostátní kohortě NDR (t1d-ndr-trends). OCHRANA SOUKROMÍ (SDC): Buňky s 1–4 osobami i doplňkové a sekundární buňky jsou nahrazeny prázdnou hodnotou (null) a označeny jednotným příznakem suppression_flag (none / partial / primary).",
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
    excelSheetName: "1.6 Věk, pohlaví, AID",
    titleCs:
      "ÚZIS NDR NR-18-01: Technologie (rtCGM, FGM, pumpa + rtCGM jako odhad AID) podle věkových pásem a pohlaví (2018–2025)",
    titleEn:
      "UZIS NDR NR-18-01: Technology Adoption (rtCGM, FGM, Pump + rtCGM AID Proxy) by Age Band & Sex (2018–2025)",
    descriptionCs:
      "Členění čistě inzulinové kohorty (ATC A10A bez A10B a GLP-1 RA) do 6 věkových pásem (0–19 až 60+) a 3 skupin podle pohlaví (all, male, female). Měří přechod z FGM na rtCGM a souběh pumpy s rtCGM (orientační odhad hybridní uzavřené smyčky / AID).",
    descriptionEn:
      "Insulin-only NDR cohort (WHO ATC A10A without A10B or GLP-1 RA) stratified into 6 age bands (0-19 through 60+) and 3 sex strata (all, male, female) from UZIS CR NR-18-01 (2018 to 2025). Tracks the migration from FGM to rtCGM and concurrent pump plus rtCGM use (automated insulin delivery / AID proxy) under < 5 SDC; use sex = male for ages 20 to 39 comparisons free of gestational diabetes bias.",
    methodologyNoteCs:
      "U mladých žen (20–39 let) může kohorta zahrnovat podíl těhotenského diabetu (GDM) na inzulinu; pro srovnání bez vlivu těhotenského diabetu použijte skupinu sex = male. Všechny malé buňky (1–4), doplňky, duální překryvy i druhé pohlaví ve dvojici jsou chráněny potlačením (< 5 SDC).",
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
        descriptionCs:
          "Pacienti současně s pumpou i rtCGM v daném roce (orientační odhad AID / HCL)",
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
        descriptionCs: "Podíl pacientů se souběhem pumpy a rtCGM (orientační odhad AID, %)",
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
    excelSheetName: "1.7 Děti, 5letá pásma",
    titleCs:
      "ÚZIS NDR NR-18-01: Děti 0–19 let v 5letých pásmech (0–4, 5–9, 10–14 a 15–19 let) podle pohlaví (2015–2025)",
    titleEn:
      "UZIS NDR NR-18-01: Pediatric 5-Year Age Bands (0–4, 5–9, 10–14, 15–19) by Sex (2015–2025)",
    descriptionCs:
      "Členění primární dětské čistě inzulinové kohorty (youth_0_19_insulin_only) na 4 pětiletá pásma (0–4 předškoláci, 5–9 1. stupeň, 10–14 2. stupeň, 15–19 SŠ) podle pohlaví (all, male, female) v letech 2015–2025.",
    descriptionEn:
      "Breakdown of the primary pediatric insulin-only NDR cohort (youth_0_19_insulin_only) into four 5-year age bands (0-4 preschool, 5-9 primary, 10-14 lower secondary, 15-19 upper secondary) by sex from UZIS CR NR-18-01 (2015 to 2025), tracking sensors, rtCGM, FGM, insulin pumps, and pump + rtCGM (AID proxy) under < 5 SDC.",
    methodologyNoteCs:
      "Veškeré malé buňky (1–4), doplňky, duální překryvy, druhé pohlaví ve dvojici i křížové součty napříč 4 věkovými pásmy proti celku 0–19 let jsou potlačeny (< 5 SDC) s jednotným příznakem suppression_flag.",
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
        descriptionCs: "Jednotný příznak ochrany malých buněk (< 5): none, partial, primary",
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
        descriptionCs: "Děti s pumpou a rtCGM (orientační odhad AID)",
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
        descriptionCs: "Podíl s pumpou + rtCGM (orientační odhad AID, %)",
      },
    ],
  },
];
