// Dataset schemas: Device commuting between districts and device prescribing by region and site type.
// Part of DATASET_SCHEMAS in schemas.ts; file order there is the published table order.
import type { DatasetSpec } from "./schema-types.ts";

export const DEVICE_PRESCRIBING_SCHEMAS: readonly DatasetSpec[] = [
  {
    name: "t1d-device-commuting-by-district",
    excelSheetName: "5.4 Dojíždění, okresy",
    titleCs:
      "ÚZIS NR-04-46: Dojíždění pacientů mimo okres bydliště pro předepsání CGM a inzulinových pump (77 okresů, 2021–2025)",
    titleEn:
      "UZIS NR-04-46: Cross-District Patient Commuting for CGM Sensor & Insulin Pump Prescriptions (77 Districts, 2021–2025)",
    descriptionCs:
      "Podíl vykázaných balení CGM/FGM senzorů a inzulinových pump předepsaných v jiném okrese nebo jiném kraji, než kde pacient bydlí, pro všech 77 okresů ČR (LAU-1), včetně nejčastějšího cílového okresu předepsání, podílu výdeje mimo okres a celostátního podílu za rok a kategorii. Počty balení 1 až 4 a podíly, ze kterých by šly dopočítat, jsou skryté.",
    descriptionEn:
      "Cross-district and inter-regional patient commuting shares for CGM/FGM sensor and insulin pump prescriptions across all 77 Czech LAU-1 districts from UZIS CR NR-04-46 (2021 to 2025), computed from additive dispensed package volumes across all 7 insurers together with top destination districts and out-of-district dispensing shares under < 5 packages primary and complementary SDC.",
    methodologyNoteCs:
      "METODIKA ÚZIS (NR-04-46): Všechny podíly jsou počítány ze sčitatelného objemu vykázaných balení (mnozstvi) bez duplicitního sčítání unikátních pacientů napříč kódy VZP. Zahrnuje všechny pojištěnce s vykázanými CGM/FGM senzory (vč. části T2D) a inzulinovými pumpami napříč všemi 7 pojišťovnami. Balení bez známého okresu předepsání ani balení s neurčeným bydlištěm pacienta (obojí kód CZ0999) nejsou v žádném sloupci; balení bez okresu předepsání je v datech 2021–2025 méně než 0,1 %. OCHRANA MALÝCH BUNĚK: počet balení je horní mez počtu lidí, proto se skrývá každý počet 1 až 4, podíl, který po vynásobení celkem dá počet 1 až 4, a doplňkově i další řádky, aby se skryté počty nedaly dopočítat z celostátního podílu.",
    sourceIds: [
      "uzis-nr-04-46",
      "vzp-pzt-poukaz",
      "vzp-pzt-2026",
      "vzp-pzt-2025",
      "vzp-pzt-2024",
      "vzp-pzt-2023",
      "vzp-pzt-2021",
    ],
    primaryKey: ["year", "district_code", "category"],
    foreignKeys: [
      {
        fields: ["district_code"],
        reference: { resource: "t1d-clinics-by-district", fields: ["district_code"] },
      },
    ],
    fields: [
      {
        name: "year",
        type: "integer",
        unit: "calendar_year",
        descriptionCs: "Kalendářní rok vykázání poukazu",
      },
      { name: "region_code", type: "string", descriptionCs: "NUTS-3 kód kraje bydliště pacienta" },
      { name: "region_name", type: "string", descriptionCs: "Název kraje bydliště pacienta" },
      {
        name: "district_code",
        type: "string",
        descriptionCs: "LAU-1 kód okresu bydliště pacienta (77 okresů)",
      },
      { name: "district_name", type: "string", descriptionCs: "Název okresu bydliště pacienta" },
      {
        name: "category",
        type: "string",
        descriptionCs: "Kategorie pomůcky: cgm_sensor nebo insulin_pump",
      },
      {
        name: "total_packages",
        type: "integer",
        nullable: true,
        unit: "packages",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Celkový objem vydaných balení (mnozstvi) pro obyvatele okresu; prázdné = skryto (< 5)",
      },
      {
        name: "same_district_prescribed_packages",
        type: "integer",
        nullable: true,
        unit: "packages",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Balení předepsaná pracovištěm ve stejném okrese bydliště; prázdné = skryto (< 5)",
      },
      {
        name: "out_of_district_prescribed_packages",
        type: "integer",
        nullable: true,
        unit: "packages",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Balení předepsaná pracovištěm v jiném okrese ČR; prázdné = skryto (< 5)",
      },
      {
        name: "out_of_district_prescribing_pct",
        type: "number",
        nullable: true,
        unit: "%",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Podíl balení předepsaných mimo okres bydliště (% dojíždění za předpisem); prázdné = skryto spolu s počty",
      },
      {
        name: "out_of_region_prescribing_pct",
        type: "number",
        nullable: true,
        unit: "%",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Podíl balení předepsaných mimo kraj bydliště (% mezikrajského dojíždění); prázdné = skryto, protože by dal počet 1 až 4",
      },
      {
        name: "out_of_district_dispensing_pct",
        type: "number",
        nullable: true,
        unit: "%",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Podíl balení vydaných lékárnou/výdejnou mimo okres bydliště (%); prázdné = skryto, protože by dal počet 1 až 4",
      },
      {
        name: "top_dest_district_code",
        type: "string",
        nullable: true,
        missingSemantics: "sdc_under_5_or_not_applicable",
        descriptionCs:
          "LAU-1 kód nejčastějšího cílového okresu předepsání mimo bydliště; prázdné = nikdo mimo okres nebo skryto (< 5)",
      },
      {
        name: "top_dest_district_name",
        type: "string",
        nullable: true,
        missingSemantics: "sdc_under_5_or_not_applicable",
        descriptionCs:
          "Název nejčastějšího cílového okresu předepsání mimo bydliště; prázdné = nikdo mimo okres nebo skryto (< 5)",
      },
      {
        name: "top_dest_share_pct",
        type: "number",
        nullable: true,
        unit: "%",
        missingSemantics: "sdc_under_5_or_not_applicable",
        descriptionCs:
          "Podíl balení předepsaných v hlavním cílovém okrese (% ze všech balení); prázdné = nikdo mimo okres nebo skryto (< 5)",
      },
      {
        name: "national_out_of_district_prescribing_pct",
        type: "number",
        unit: "%",
        descriptionCs:
          "Celostátní podíl balení předepsaných mimo okres bydliště za rok a kategorii, spočtený ze všech okresů před skrytím; stejný na všech řádcích roku a kategorie",
      },
      {
        name: "suppression_flag",
        type: "string",
        descriptionCs:
          "Příznak ochrany malých buněk (<5): none, partial (skryta část počtů nebo podílů), primary (skryt celý řádek kromě celostátního podílu); veřejný příznak záměrně nerozlišuje primární a doplňkové skrytí",
      },
    ],
  },
  {
    name: "t1d-device-prescribing-by-region",
    excelSheetName: "5.5 Preskripce podle krajů",
    titleCs:
      "ÚZIS NR-04-68: Preskripce inzulinových pump a CGM u diagnózy E10 podle kraje předepisujícího (od 2025)",
    titleEn:
      "UZIS NR-04-68: Insulin Pump and CGM Prescribing for ICD-10 E10 by Region of the Prescriber (2025 onwards)",
    descriptionCs:
      "Osoboměsíce, množství a úhrada inzulinových pump, setů a zásobníků, CGM/FGM senzorů a vysílačů u diagnózy E10 podle kraje předepisujícího poskytovatele a věkové skupiny 0-19 / 20+.",
    descriptionEn:
      "Insured person-months, package volumes, and CZK reimbursements for insulin pumps, pump consumables, CGM/FGM sensors, and transmitters billed under ICD-10 E10 by Czech NUTS-3 region of the prescribing provider (mapped via NRPZS ICO) and age group (0-19 vs. 20+) from UZIS CR NR-04-68 (2025 onwards). Region reflects prescriber location rather than patient residence; compare mean_monthly_persons for provisional partial years and note < 5 peak-month patients / < 3 prescribing providers ICO SDC.",
    methodologyNoteCs:
      "Kraj předepisujícího se určuje z NRPZS (NR-01-06) přes IČO poskytovatele: poskytovatel se všemi pracovišti v jednom kraji dostane tento kraj; u poskytovatele s pracovišti ve více krajích rozhoduje kraj jeho pracovišť registrovaných pro odbornost předpisu, a pokud ani ty neleží v jednom kraji, řádek dostane region_code multi. Poskytovatel, který už v aktuálním registru není, zůstává v kraji z nejnovějšího archivu registru, kde je uveden. IČO, které není v žádném z nich, dostane unknown. Kraj je kraj předepisujícího, ne kraj bydliště pacienta. Pojištěnci (pocet_UOP) se v ÚZIS NR-04-68 počítají za jeden měsíc, jednoho předepisujícího a jeden kód; součet přes měsíce je proto v osoboměsících a nelze ho převést na počet lidí za rok. Filtr E10: diagnóza dokladu nebo diagnóza položky začíná E10. Rok s provisional = true ještě není úplný; porovnávejte mean_monthly_persons, ne součty. OCHRANA SOUKROMÍ: řádek se zveřejní, jen když má v nejsilnějším měsíci alespoň 5 pojištěnců a stojí nejméně na 3 předepisujících poskytovatelích (různá IČO); jinak se skryjí všechny míry. Doplňková ochrana skrývá další řádky tak, aby skrytou hodnotu nešlo dopočítat z celostátního součtu, který obě tabulky preskripce sdílejí. Žádný soubor neobsahuje IČP, IČZ, IČO ani název pracoviště.",
    sourceIds: [
      "uzis-nr-04-68",
      "uzis-nr-01-06",
      "uzis-nr-01-06-2026",
      "uzis-nr-01-06-2025",
      "vzp-pzt-poukaz",
      "vzp-pzt-2026",
      "vzp-pzt-2025",
      "vzp-pzt-2024",
      "vzp-pzt-2023",
      "vzp-pzt-2021",
    ],
    primaryKey: ["year", "region_code", "device_category", "age_group"],
    fields: [
      {
        name: "year",
        type: "integer",
        unit: "calendar_year",
        descriptionCs: "Kalendářní rok vykázání prostředku",
      },
      {
        name: "provisional",
        type: "boolean",
        descriptionCs: "true = rok ještě není v datech celý (ÚZIS doplňuje čtvrtletně)",
      },
      {
        name: "months_covered",
        type: "integer",
        unit: "months",
        descriptionCs: "Počet měsíců roku, které soubor NR-04-68 obsahuje",
      },
      {
        name: "region_code",
        type: "string",
        descriptionCs:
          "NUTS-3 kód kraje předepisujícího poskytovatele, nebo multi (více krajů) či unknown (není v NRPZS)",
      },
      { name: "region_name", type: "string", descriptionCs: "Název kraje předepisujícího" },
      {
        name: "device_category",
        type: "string",
        descriptionCs:
          "Kategorie pomůcky (codelist device_category): insulin_pump, pump_consumables, cgm_sensor, cgm_transmitter_receiver",
      },
      {
        name: "age_group",
        type: "string",
        descriptionCs: "Věková skupina pojištěnce: 0-19 nebo 20+ (codelist prescribing_age_group)",
      },
      {
        name: "suppression_flag",
        type: "string",
        descriptionCs:
          "Příznak ochrany soukromí: none, nebo primary (celý řádek skryt primární či doplňkovou ochranou; příznak je záměrně nerozlišuje)",
      },
      {
        name: "prescribing_sites",
        type: "integer",
        nullable: true,
        unit: "sites",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Počet různých předepisujících zdravotnických zařízení (IČZ) v buňce",
      },
      {
        name: "person_months",
        type: "integer",
        nullable: true,
        unit: "person_months",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Osoboměsíce: součet pojištěnců s prostředkem za každý měsíc; jeden člověk se započítá v každém měsíci výdeje, a když v měsíci dostane víc kódů nebo předpis od víc poskytovatelů, i víckrát; nejde o počet lidí za rok",
      },
      {
        name: "mean_monthly_persons",
        type: "number",
        nullable: true,
        unit: "persons_per_month",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Průměr pojištěnců za měsíc: person_months / months_covered; horní odhad počtu lidí, protože člověk s více kódy v měsíci se počítá víckrát",
      },
      {
        name: "quantity",
        type: "integer",
        nullable: true,
        unit: "packages",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Vykázané množství (v baleních, součet, zaokrouhleno na celé balení)",
      },
      {
        name: "reimbursement_czk",
        type: "integer",
        nullable: true,
        missingSemantics: "sdc_under_5",
        descriptionCs: "Úhrada zdravotních pojišťoven v Kč (uhrada_ZP, sčitatelné)",
      },
    ],
  },
  {
    name: "t1d-device-prescribing-by-site-type",
    excelSheetName: "5.6 Preskripce podle pracovišť",
    titleCs:
      "ÚZIS NR-04-68: Preskripce inzulinových pump a CGM u diagnózy E10 podle typu předepisujícího pracoviště (od 2025)",
    titleEn:
      "UZIS NR-04-68: Insulin Pump and CGM Prescribing for ICD-10 E10 by Type of Prescribing Site (2025 onwards)",
    descriptionCs:
      "Celostátní osoboměsíce, množství a úhrada pump a CGM u diagnózy E10 podle typu pracoviště: poskytovatelé center ČDS, ostatní diabetologie, ostatní dětské lékařství a ostatní odbornosti.",
    descriptionEn:
      "Nationwide insured person-months, package volumes, and CZK reimbursements for insulin pumps and CGM devices billed under ICD-10 E10 stratified by prescribing care-site category (accredited CDS Diabetes Center providers, other diabetology 103, other pediatrics 301, and other specialties) and age group (0-19 vs. 20+) from UZIS CR NR-04-68 (2025 onwards), protected under < 5 peak-month patients and < 3 prescribing providers ICO SDC.",
    methodologyNoteCs:
      "cds_centre znamená pracoviště poskytovatele, který provozuje některé z 26 diabetologických center ČDS (seznam diab.cz ověřený 2026-12-09, 21 poskytovatelů dle IČO v NRPZS); jedno IČO může mít i další ambulance, takže nejde jen o samotné centrum. Ostatní řádky se dělí podle odbornosti předpisu: 103 diabetologie, 301 dětské lékařství, jinak other. Pojištěnci (pocet_UOP) se v ÚZIS NR-04-68 počítají za jeden měsíc, jednoho předepisujícího a jeden kód; součet přes měsíce je proto v osoboměsících a nelze ho převést na počet lidí za rok. Filtr E10: diagnóza dokladu nebo diagnóza položky začíná E10. Rok s provisional = true ještě není úplný; porovnávejte mean_monthly_persons, ne součty. OCHRANA SOUKROMÍ: řádek se zveřejní, jen když má v nejsilnějším měsíci alespoň 5 pojištěnců a stojí nejméně na 3 předepisujících poskytovatelích (různá IČO); jinak se skryjí všechny míry. Doplňková ochrana skrývá další řádky tak, aby skrytou hodnotu nešlo dopočítat z celostátního součtu, který obě tabulky preskripce sdílejí. Žádný soubor neobsahuje IČP, IČZ, IČO ani název pracoviště.",
    sourceIds: [
      "uzis-nr-04-68",
      "uzis-nr-01-06",
      "vzp-pzt-poukaz",
      "vzp-pzt-2026",
      "vzp-pzt-2025",
      "vzp-pzt-2024",
      "vzp-pzt-2023",
      "vzp-pzt-2021",
    ],
    primaryKey: ["year", "site_type", "device_category", "age_group"],
    fields: [
      {
        name: "year",
        type: "integer",
        unit: "calendar_year",
        descriptionCs: "Kalendářní rok vykázání prostředku",
      },
      {
        name: "provisional",
        type: "boolean",
        descriptionCs: "true = rok ještě není v datech celý (ÚZIS doplňuje čtvrtletně)",
      },
      {
        name: "months_covered",
        type: "integer",
        unit: "months",
        descriptionCs: "Počet měsíců roku, které soubor NR-04-68 obsahuje",
      },
      {
        name: "site_type",
        type: "string",
        descriptionCs:
          "Typ pracoviště (codelist prescribing_site_type): cds_centre, diabetology, paediatrics, other",
      },
      {
        name: "device_category",
        type: "string",
        descriptionCs:
          "Kategorie pomůcky (codelist device_category): insulin_pump, pump_consumables, cgm_sensor, cgm_transmitter_receiver",
      },
      {
        name: "age_group",
        type: "string",
        descriptionCs: "Věková skupina pojištěnce: 0-19 nebo 20+ (codelist prescribing_age_group)",
      },
      {
        name: "suppression_flag",
        type: "string",
        descriptionCs:
          "Příznak ochrany soukromí: none, nebo primary (celý řádek skryt primární či doplňkovou ochranou; příznak je záměrně nerozlišuje)",
      },
      {
        name: "prescribing_sites",
        type: "integer",
        nullable: true,
        unit: "sites",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Počet různých předepisujících zdravotnických zařízení (IČZ) v buňce",
      },
      {
        name: "person_months",
        type: "integer",
        nullable: true,
        unit: "person_months",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Osoboměsíce: součet pojištěnců s prostředkem za každý měsíc; jeden člověk se započítá v každém měsíci výdeje, a když v měsíci dostane víc kódů nebo předpis od víc poskytovatelů, i víckrát; nejde o počet lidí za rok",
      },
      {
        name: "mean_monthly_persons",
        type: "number",
        nullable: true,
        unit: "persons_per_month",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Průměr pojištěnců za měsíc: person_months / months_covered; horní odhad počtu lidí, protože člověk s více kódy v měsíci se počítá víckrát",
      },
      {
        name: "quantity",
        type: "integer",
        nullable: true,
        unit: "packages",
        missingSemantics: "sdc_under_5",
        descriptionCs: "Vykázané množství (v baleních, součet, zaokrouhleno na celé balení)",
      },
      {
        name: "reimbursement_czk",
        type: "integer",
        nullable: true,
        missingSemantics: "sdc_under_5",
        descriptionCs: "Úhrada zdravotních pojišťoven v Kč (uhrada_ZP, sčitatelné)",
      },
    ],
  },
];
