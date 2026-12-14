// Dataset schemas: NDR trends, regions and onset adoption split by sex.
// Part of DATASET_SCHEMAS in schemas.ts; file order there is the published table order.
import type { DatasetSpec } from "./schema-types.ts";

export const NDR_BY_SEX_SCHEMAS: readonly DatasetSpec[] = [
  {
    name: "t1d-ndr-trends-by-sex",
    excelSheetName: "1.13 NDR trendy, pohlaví",
    titleCs: "ÚZIS NDR NR-18-01: Vývoj využívání CGM/FGM a pump podle pohlaví (2010–2025)",
    titleEn: "UZIS NDR NR-18-01: CGM/FGM & Insulin Pump Adoption Trends by Sex (2010–2025)",
    descriptionCs:
      "Tabulka t1d-ndr-trends rozdělená na ženy a muže, se stejnými kohortami a sloupci. Řádky sex = all se přesně shodují s t1d-ndr-trends a u každého zveřejněného počtu platí ženy + muži = all.",
    descriptionEn:
      "Sex-stratified companion to t1d-ndr-trends from UZIS CR NR-18-01 (2010 to 2025) splitting all 5 cohorts into all, male, and female strata with exact sex = all parity. Adult female insulin-only cohorts include part of insulin-treated gestational diabetes, so male/female differences do not reflect type 1 diabetes alone; paired sex suppression applies under < 5 SDC.",
    methodologyNoteCs:
      "Pohlaví je pohlaví uvedené v záznamu daného roku; záznam bez pohlaví v datech není. Kohorty jsou odhad z historie léčby, ne diagnóza: insulin_only_0_39 a insulin_only_all zahrnují u žen i část těhotenského diabetu léčeného inzulinem a insulin_only_all u lidí nad 60 let i jiné typy diabetu na inzulinu. Rozdíl žen a mužů v těchto kohortách proto není jen rozdíl ve výskytu diabetu 1. typu. Hodnoty 1–4, jejich doplňky do celku, rozdíly 1–4 mezi vnořenými kohortami a buňky, které by šly dopočítat z jiných tabulek NDR (kraje, okresy, věková pásma, přísná kohorta), jsou skryté (< 5 SDC). Když je skrytá buňka jednoho pohlaví, je skrytá i buňka druhého, aby ji nešlo dopočítat z řádku all.",
    sourceIds: ["uzis-nr-18-01"],
    primaryKey: ["year", "cohort", "sex"],
    foreignKeys: [
      {
        fields: ["year", "cohort"],
        reference: { resource: "t1d-ndr-trends", fields: ["year", "cohort"] },
      },
    ],
    fields: [
      { name: "year", type: "integer", descriptionCs: "Hodnocený rok (2010–2025)" },
      {
        name: "cohort",
        type: "string",
        descriptionCs:
          "Kohorta (youth_0_19_insulin_only, youth_0_19, insulin_only_0_39, insulin_only_all, all_dm)",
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
          "Příznak ochrany malých buněk (< 5): none = bez potlačení, partial = skrytá aspoň jedna metrika, primary = skrytý celý řádek; příznak záměrně nerozlišuje primární a sekundární ochranu",
      },
      {
        name: "patients",
        type: "integer",
        nullable: true,
        descriptionCs: "Unikátní pacienti v daném roce, kohortě a pohlaví (jmenovatel podílů)",
      },
      {
        name: "with_insulin",
        type: "integer",
        nullable: true,
        descriptionCs: "Pacienti s vykázaným inzulinem (ATC A10A)",
      },
      {
        name: "with_pump",
        type: "integer",
        nullable: true,
        descriptionCs: "Pacienti s inzulinovou pumpou / sety (DM_prostredky_IP)",
      },
      {
        name: "with_cgm",
        type: "integer",
        nullable: true,
        descriptionCs: "Pacienti s CGM (DM_prostredky_CGM)",
      },
      {
        name: "with_fgm",
        type: "integer",
        nullable: true,
        descriptionCs: "Pacienti s FGM (DM_prostredky_FGM)",
      },
      {
        name: "with_any_sensor",
        type: "integer",
        nullable: true,
        descriptionCs: "Pacienti s jakýmkoliv senzorem CGM nebo FGM",
      },
      {
        name: "deaths_in_year",
        type: "integer",
        nullable: true,
        descriptionCs:
          "Úmrtí v daném roce bez ohledu na příčinu. Počítá jen pacienty se záznamem v registru v roce úmrtí, proto je o něco nižší než celková úmrtnost ÚZIS NR-18-02, která zahrnuje i zemřelé léčené jen v předchozím roce.",
      },
      {
        name: "pct_pump",
        type: "number",
        nullable: true,
        unit: "%",
        descriptionCs: "Podíl pacientů s inzulinovou pumpou (%, jmenovatel patients)",
      },
      {
        name: "pct_any_sensor",
        type: "number",
        nullable: true,
        unit: "%",
        descriptionCs: "Podíl pacientů se senzorem CGM/FGM (%, jmenovatel patients)",
      },
    ],
  },
  {
    name: "t1d-ndr-by-region-sex",
    excelSheetName: "1.14 NDR kraje, pohlaví",
    titleCs: "ÚZIS NDR NR-18-01: Krajské využívání CGM/FGM a pump podle pohlaví (2010–2025)",
    titleEn: "UZIS NDR NR-18-01: Regional CGM/FGM & Insulin Pump Adoption by Sex (2010–2025)",
    descriptionCs:
      "Tabulka t1d-ndr-by-region rozdělená na ženy a muže: 14 krajů bydliště a CZ099, 4 kohorty. Řádky sex = all se přesně shodují s t1d-ndr-by-region.",
    descriptionEn:
      "Sex-stratified regional CGM/FGM sensor and insulin pump adoption across all 14 Czech NUTS-3 regions (plus CZ099) and 4 cohorts from UZIS CR NR-18-01 (2010 to 2025), with 95% Wilson confidence intervals and exact sex = all parity against t1d-ndr-by-region under paired < 5 SDC.",
    methodologyNoteCs:
      "Kraj je kraj bydliště pacienta (CZ010–CZ080; CZ099 = neuvedeno), pohlaví je pohlaví uvedené v záznamu daného roku. Po rozdělení na pohlaví bývají počty v menších krajích a kohortách malé, proto je zde skrytých buněk víc než v t1d-ndr-by-region a součet krajů jednoho pohlaví často nejde sečíst. Ochrana malých buněk a výhrady ke kohortám jako v t1d-ndr-trends-by-sex. Intervaly spolehlivosti se počítají jen ze zveřejněných počtů.",
    sourceIds: ["uzis-nr-18-01"],
    primaryKey: ["year", "region_code", "cohort", "sex"],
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
      { name: "year", type: "integer", descriptionCs: "Hodnocený rok (2010–2025)" },
      { name: "region_code", type: "string", descriptionCs: "NUTS-3 kód kraje bydliště" },
      { name: "region_name", type: "string", descriptionCs: "Název kraje" },
      {
        name: "cohort",
        type: "string",
        descriptionCs:
          "Kohorta (youth_0_19_insulin_only, youth_0_19, insulin_only_0_39, insulin_only_all)",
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
          "Příznak ochrany malých buněk (< 5): none = bez potlačení, partial = skrytá aspoň jedna metrika, primary = skrytý celý řádek; příznak záměrně nerozlišuje primární a sekundární ochranu",
      },
      {
        name: "patients",
        type: "integer",
        nullable: true,
        descriptionCs: "Počet pacientů v kraji, kohortě a pohlaví (jmenovatel podílů)",
      },
      { name: "with_pump", type: "integer", nullable: true, descriptionCs: "Pacienti s pumpou" },
      { name: "with_cgm", type: "integer", nullable: true, descriptionCs: "Pacienti s CGM" },
      { name: "with_fgm", type: "integer", nullable: true, descriptionCs: "Pacienti s FGM" },
      {
        name: "with_any_sensor",
        type: "integer",
        nullable: true,
        descriptionCs: "Pacienti s CGM nebo FGM",
      },
      {
        name: "pct_pump",
        type: "number",
        nullable: true,
        unit: "%",
        descriptionCs: "Podíl pacientů s pumpou (%, jmenovatel patients)",
      },
      {
        name: "pct_any_sensor",
        type: "number",
        nullable: true,
        unit: "%",
        descriptionCs: "Podíl pacientů se senzorem (%, jmenovatel patients)",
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
    name: "t1d-ndr-onset-adoption-by-sex",
    excelSheetName: "1.15 První rok záchytu, pohlaví",
    titleCs:
      "ÚZIS NDR NR-18-01: Nasazení senzoru a pumpy v roce prvního záznamu u dívek a chlapců 0–19 let (2013–2025)",
    titleEn:
      "UZIS NDR NR-18-01: Sensor & Pump Adoption in Year of First NDR Record by Sex (Youth 0–19, 2013–2025)",
    descriptionCs:
      "Tabulka t1d-ndr-onset-adoption rozdělená na dívky a chlapce: nově zachycené děti a dospívající 0–19 let čistě na inzulinu a podíl se senzorem, rtCGM, pumpou a pumpou + rtCGM (orientační odhad AID) v roce prvního záznamu (Y0) a v následujícím roce (Y+1). Řádky sex = all se přesně shodují s t1d-ndr-onset-adoption.",
    descriptionEn:
      "Sex-stratified companion to t1d-ndr-onset-adoption from UZIS CR NR-18-01 (2013 to 2025) comparing newly recorded insulin-only girls and boys aged 0 to 19 years for Y0 and Y+1 sensor, rtCGM, pump, and AID-proxy adoption with paired < 5 SDC (Y+1 columns empty for 2025 as not yet observable).",
    methodologyNoteCs:
      "Pohlaví je pohlaví uvedené v záznamu roku Y0. Ročník nově zachycených dětí má jen několik set osob, takže po rozdělení na pohlaví bývají malé hlavně počty s pumpou nebo pumpou + rtCGM v roce Y0; takové buňky jsou skryté u obou pohlaví. Pro poslední rok (2025) jsou sloupce Y+1 prázdné i v řádku all, protože navazující rok 2026 ještě není uzavřen; nejde o potlačení. Rok 2022 (n = 754) pravděpodobně zahrnuje i děti, které v tom roce nově vstoupily do českého veřejného zdravotního pojištění; registr důvod ani státní příslušnost neuvádí, z dat to ověřit nejde. Ochrana malých buněk jako v t1d-ndr-trends-by-sex.",
    sourceIds: ["uzis-nr-18-01"],
    primaryKey: ["year", "sex"],
    foreignKeys: [
      {
        fields: ["year"],
        reference: { resource: "t1d-ndr-onset-adoption", fields: ["year"] },
      },
    ],
    fields: [
      { name: "year", type: "integer", descriptionCs: "Rok prvního výskytu v NDR (2013–2025)" },
      {
        name: "sex",
        type: "string",
        descriptionCs: "Pohlaví (all = celkem, male = chlapci, female = dívky)",
      },
      {
        name: "suppression_flag",
        type: "string",
        descriptionCs:
          "Příznak ochrany malých buněk (< 5): none = bez potlačení, partial = skrytá aspoň jedna metrika, primary = skrytý celý řádek; příznak záměrně nerozlišuje primární a sekundární ochranu",
      },
      {
        name: "new_patients",
        type: "integer",
        nullable: true,
        descriptionCs:
          "Nově zachycené děti 0–19 let čistě na inzulinu v roce Y0, po 3letém vstupním filtračním období 2010–2012 (jmenovatel podílů Y0)",
      },
      {
        name: "with_sensor_y0",
        type: "integer",
        nullable: true,
        descriptionCs: "Nově zachycené děti s jakýmkoliv senzorem (rtCGM/FGM) už v roce záchytu Y0",
      },
      {
        name: "with_cgm_y0",
        type: "integer",
        nullable: true,
        descriptionCs: "Nově zachycené děti s rtCGM už v roce záchytu Y0",
      },
      {
        name: "with_fgm_y0",
        type: "integer",
        nullable: true,
        descriptionCs: "Nově zachycené děti s FGM už v roce záchytu Y0",
      },
      {
        name: "with_pump_y0",
        type: "integer",
        nullable: true,
        descriptionCs: "Nově zachycené děti s inzulinovou pumpou už v roce záchytu Y0",
      },
      {
        name: "with_pump_and_cgm_y0",
        type: "integer",
        nullable: true,
        descriptionCs:
          "Nově zachycené děti s pumpou + rtCGM (orientační odhad AID) už v roce záchytu Y0",
      },
      {
        name: "pct_sensor_y0",
        type: "number",
        nullable: true,
        unit: "%",
        descriptionCs: "Podíl se senzorem v roce Y0 (%, jmenovatel new_patients)",
      },
      {
        name: "pct_cgm_y0",
        type: "number",
        nullable: true,
        unit: "%",
        descriptionCs: "Podíl s rtCGM v roce Y0 (%, jmenovatel new_patients)",
      },
      {
        name: "pct_pump_y0",
        type: "number",
        nullable: true,
        unit: "%",
        descriptionCs: "Podíl s pumpou v roce Y0 (%, jmenovatel new_patients)",
      },
      {
        name: "pct_pump_and_cgm_y0",
        type: "number",
        nullable: true,
        unit: "%",
        descriptionCs:
          "Podíl s pumpou + rtCGM (orientační odhad AID) v roce Y0 (%, jmenovatel new_patients)",
      },
      {
        name: "observed_y1",
        type: "integer",
        nullable: true,
        missingSemantics: "sdc_under_5_or_not_yet_observable",
        descriptionCs: "Počet dětí z daného ročníku sledovaných v NDR v následujícím roce Y+1",
      },
      {
        name: "pct_sensor_y1",
        type: "number",
        nullable: true,
        unit: "%",
        missingSemantics: "sdc_under_5_or_not_yet_observable",
        descriptionCs: "Podíl se senzorem v roce Y+1 (%, jmenovatel observed_y1)",
      },
      {
        name: "pct_pump_y1",
        type: "number",
        nullable: true,
        unit: "%",
        missingSemantics: "sdc_under_5_or_not_yet_observable",
        descriptionCs: "Podíl s pumpou v roce Y+1 (%, jmenovatel observed_y1)",
      },
      {
        name: "pct_pump_and_cgm_y1",
        type: "number",
        nullable: true,
        unit: "%",
        missingSemantics: "sdc_under_5_or_not_yet_observable",
        descriptionCs:
          "Podíl s pumpou + rtCGM (orientační odhad AID) v roce Y+1 (%, jmenovatel observed_y1)",
      },
    ],
  },
];
