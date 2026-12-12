// Dataset schemas: NDR cohort trends, regions and the pediatric-to-adult transition.
// Part of DATASET_SCHEMAS in schemas.ts; file order there is the published table order.
import type { DatasetSpec } from "./schema-types.ts";

export const NDR_PREVALENCE_SCHEMAS: readonly DatasetSpec[] = [
  {
    name: "t1d-ndr-trends",
    excelSheetName: "1.1 NDR trendy",
    titleCs: "ÚZIS NDR NR-18-01: Vývoj využívání CGM/FGM a pump v ČR (2010–2025, 16 ročníků)",
    titleEn:
      "UZIS NDR NR-18-01: CGM/FGM & Insulin Pump Adoption Trends (2010–2025, 16 Annual Snapshots)",
    descriptionCs:
      "Dlouhodobý vývoj z Národního diabetologického registru (16 mil. paciento-roků, 2010–2025) rozdělený na kohorty: youth_0_19_insulin_only (primární dětská), youth_0_19, insulin_only_0_39, insulin_only_all a all_dm.",
    descriptionEn:
      "Long-term annual prevalence and reimbursed CGM/FGM sensor and insulin pump adoption trends from the Czech National Diabetes Register (UZIS CR NR-18-01, 2010 to 2025, 16 million patient-years) across 5 cohorts, led by the primary pediatric insulin-only cohort (youth_0_19_insulin_only, WHO ATC A10A without A10B). NR-18-01 does not separate ICD-10 E10 and E11; small-cell statistical disclosure control (< 5 SDC) suppresses counts 1 to 4 and nested differences 1 to 4.",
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
    descriptionEn:
      "Annual regional prevalence and reimbursed CGM/FGM sensor and insulin pump shares with 95% Wilson confidence intervals across all 14 Czech NUTS-3 regions (plus CZ099 unknown residence) from UZIS CR NR-18-01 (2010 to 2025) for youth aged 0 to 19 and insulin-only proxy cohorts under < 5 SDC.",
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
    excelSheetName: "1.4 Přechod 14-25 let",
    titleCs:
      "ÚZIS NDR NR-18-01: Přechod z dětské do dospělé péče (14–25 let, průřez + 1roční návaznost)",
    titleEn:
      "UZIS NDR NR-18-01: Pediatric-to-Adult Transition (Ages 14–25, Cross-Sectional & 1-Year Follow-Up)",
    descriptionCs:
      "Sledování unikátních pojištěnců čistě na inzulinu (A10A bez A10B) ve věku 14–25 let napříč roky rozdělené podle pohlaví (all / male / female): podíl senzorů a pump, skutečný výpadek z NDR a ztráta senzoru v následujícím roce.",
    descriptionEn:
      "Cross-sectional and 1-year follow-up pediatric-to-adult transition analysis for insulin-only patients aged 14 to 25 years from UZIS CR NR-18-01 stratified by sex (all, male, female). Tracks reimbursed sensor and pump shares in patient-years, year-over-year care gaps in NDR (checked against the full register, excluding deaths), and next-year loss of reimbursed sensors under < 5 SDC.",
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
];
