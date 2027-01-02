// Dataset schemas: Insulin prescriptions and the diabetology clinic network.
// Part of DATASET_SCHEMAS in schemas.ts; file order there is the published table order.
import type { DatasetSpec } from "./schema-types.ts";

export const INSULIN_CLINIC_SCHEMAS: readonly DatasetSpec[] = [
  {
    name: "t1d-insulins-e10",
    excelSheetName: "4.3 Inzuliny s dg. E10",
    titleCs: "ÚZIS NR-04-80: Inzuliny (A10A) a glukagon (H04AA01) s diagnózou E10 (2024–2026)",
    titleEn: "UZIS NR-04-80: Insulins (A10A) & Glucagon (H04AA01) with Explicit E10 (2024–2026)",
    descriptionCs:
      "Unikátní pojištěnci s explicitní diagnózou E10 podle názvu léčivého přípravku, ATC skupiny a typu dokladu.",
    descriptionEn:
      "Annual counts of unique insured patients with explicit ICD-10 E10 diagnosis by medicinal product name, WHO ATC group (A10A* insulins and H04AA01 glucagon), and billing document type from UZIS CR NR-04-80. Diagnoses are frequently blank on prescriptions (document 10); never sum unique patients across products or ATC groups.",
    methodologyNoteCs:
      "METODIKA ÚZIS: Na receptech (doklad 10) často chybí diagnóza. Nikdy nesčítejte unikátní pacienty napříč přípravky ani ATC skupinami.",
    sourceIds: ["uzis-nr-04-80", "uzis-nr-04-80-2024"],
    primaryKey: ["year", "atc", "medicine_name", "document_type", "icd10"],
    fields: [
      { name: "year", type: "integer", descriptionCs: "Kalendářní rok" },
      { name: "max_quarter", type: "integer", descriptionCs: "Nejvyšší uzavřené čtvrtletí (1–4)" },
      { name: "provisional", type: "boolean", descriptionCs: "Předběžný neúplný rok" },
      { name: "atc", type: "string", descriptionCs: "ATC kód léčiva (A10A* nebo H04AA01)" },
      {
        name: "substance_name",
        type: "string",
        descriptionCs: "Účinná látka dle WHO ATC / SÚKL (např. inzulin aspart, glukagon)",
      },
      {
        name: "insulin_group",
        type: "string",
        descriptionCs: "Klasifikovaná skupina (fast_bolus, long_basal, glucagon, ...)",
      },
      {
        name: "medicine_name",
        type: "string",
        descriptionCs: "Název léčivého přípravku dle SÚKL/ÚZIS",
      },
      {
        name: "document_type",
        type: "string",
        descriptionCs: "Typ dokladu vyúčtování ÚZIS/NRHZS (např. 10 = recept, 03 = ZULP)",
      },
      {
        name: "icd10",
        type: "string",
        descriptionCs:
          "Kód vykázané diagnózy MKN-10 na dokladu/řádku (E10, E100–E109, příp. 5znakové podkódy)",
      },
      {
        name: "unique_patients_name_year",
        type: "integer",
        descriptionCs:
          "Unikátní pacienti pro daný název přípravku v roce, kombinaci dokladu a diagnózy (nesčítat napříč řádky!)",
      },
      {
        name: "unique_patients_atc_year",
        type: "integer",
        descriptionCs: "Unikátní pacienti pro ATC skupinu a doklad (nesčítat!)",
      },
    ],
  },
  {
    name: "t1d-insulins-by-age",
    excelSheetName: "4.2 Inzuliny podle věku",
    titleCs: "ÚZIS NR-04-80: Inzuliny (A10A) a glukagon podle ATC a věkových skupin (2024–2026)",
    titleEn: "UZIS NR-04-80: Insulins (A10A) & Glucagon by ATC and Age Group (2024–2026)",
    descriptionCs:
      "Celostátní počty unikátních pojištěnců podle ATC skupiny inzulinu / glukagonu a věkové skupiny bez omezení na vyplnění diagnózy.",
    descriptionEn:
      "Nationwide annual unique patient counts by WHO ATC insulin or glucagon group (A10A*, H04AA01) and 10-year NZIS age group from UZIS CR NR-04-80 regardless of diagnosis completion. Because one patient commonly combines basal (A10AE) and bolus (A10AB) insulin, never sum unique patients across ATC groups.",
    methodologyNoteCs:
      "METODIKA ÚZIS: Jeden pacient často kombinuje bazální (A10AE) a bolusový (A10AB) inzulin, proto hodnoty nesčítejte napříč ATC skupinami.",
    sourceIds: ["uzis-nr-04-80", "uzis-nr-04-80-2024"],
    primaryKey: ["year", "atc", "age_group_code"],
    fields: [
      { name: "year", type: "integer", descriptionCs: "Kalendářní rok" },
      { name: "max_quarter", type: "integer", descriptionCs: "Nejvyšší uzavřené čtvrtletí (1–4)" },
      { name: "provisional", type: "boolean", descriptionCs: "Předběžný neúplný rok" },
      { name: "atc", type: "string", descriptionCs: "ATC kód" },
      {
        name: "substance_name",
        type: "string",
        descriptionCs: "Účinná látka dle WHO ATC / SÚKL (např. inzulin aspart, glukagon)",
      },
      { name: "insulin_group", type: "string", descriptionCs: "Skupina inzulinu / glukagonu" },
      { name: "age_group_code", type: "integer", descriptionCs: "8místný kód věkové skupiny NZIS" },
      { name: "age_group", type: "string", descriptionCs: "Čitelný štítek věkové skupiny" },
      {
        name: "unique_patients_atc_year",
        type: "integer",
        descriptionCs: "Unikátní pacienti v roce pro ATC a věk (nesčítat!)",
      },
    ],
  },
  {
    name: "t1d-insulins-products-by-age",
    excelSheetName: "4.1 Glukagon a inzuliny",
    titleCs:
      "ÚZIS NR-04-80: Záchranný glukagon (nosní vs. injekční) a inzuliny podle přípravku a věku (2024–2026)",
    titleEn:
      "UZIS NR-04-80: Rescue Glucagon (Nasal vs. Injectable) & Insulins by Brand and Age Group (2024–2026)",
    descriptionCs:
      "Celopopulační roční počty unikátních pojištěnců podle přesného názvu přípravku a 10leté věkové skupiny (sloupec rok_nazev_vek, bez zkreslení 84,5 % chybějících diagnóz na eReceptech): rozlišuje nosní glukagon (Baqsimi) vs. injekční (GlucaGen), ultrarychlá prandiální analoga (Fiasp, Lyumjev) a bazální inzuliny 2. generace (Toujeo, Tresiba).",
    descriptionEn:
      "Population-wide annual unique patient counts by exact medicinal product brand and 10-year NZIS age group from UZIS CR NR-04-80 (rok_nazev_vek, avoiding the 84.5% missing-diagnosis bias on eRecept claims). Separates rescue nasal glucagon (Baqsimi) vs. injectable glucagon (GlucaGen), ultra-rapid prandial insulin analogs (Fiasp, Lyumjev), and second-generation basal analogs (Toujeo, Tresiba); never sum across brands and treat years with max_quarter < 4 as provisional partial years.",
    methodologyNoteCs:
      "METODIKA ÚZIS: Jeden pacient může během roku přejít mezi přípravky nebo kombinovat bazální a bolusový inzulin; hodnoty unique_patients_name_year NIKDY nesčítejte napříč přípravky ani řádky. Roky s max_quarter < 4 (2026 Q1–Q2) jsou předběžné a zejména u glukagonu (preskripce po 1–2 letech) nelze půlrok přímo srovnávat s celým rokem.",
    sourceIds: ["uzis-nr-04-80", "uzis-nr-04-80-2024"],
    primaryKey: ["year", "atc", "medicine_name", "age_group_code"],
    fields: [
      { name: "year", type: "integer", descriptionCs: "Kalendářní rok" },
      { name: "max_quarter", type: "integer", descriptionCs: "Nejvyšší uzavřené čtvrtletí (1–4)" },
      { name: "provisional", type: "boolean", descriptionCs: "Předběžný neúplný rok" },
      { name: "atc", type: "string", descriptionCs: "ATC kód (A10A* nebo H04AA01)" },
      {
        name: "substance_name",
        type: "string",
        descriptionCs: "Účinná látka dle WHO ATC / SÚKL",
      },
      {
        name: "product_class",
        type: "string",
        descriptionCs:
          "Klinická třída přípravku (glucagon_nasal, glucagon_injectable, ultrarapid_bolus, standard_rapid_bolus, second_gen_basal, first_gen_basal, human_or_premix, basal_glp1_combo)",
      },
      {
        name: "medicine_name",
        type: "string",
        descriptionCs:
          "Název léčivého přípravku dle SÚKL / ÚZIS (např. BAQSIMI, GLUCAGEN HYPOKIT, FIASP FLEXTOUCH)",
      },
      { name: "age_group_code", type: "integer", descriptionCs: "8místný kód věkové skupiny NZIS" },
      { name: "age_group", type: "string", descriptionCs: "Čitelný štítek 10leté věkové skupiny" },
      {
        name: "unique_patients_name_year",
        type: "integer",
        descriptionCs:
          "Unikátní pacienti v roce pro daný název přípravku a věk (rok_nazev_vek; nesčítat!)",
      },
    ],
  },
  {
    name: "t1d-clinics-by-region",
    excelSheetName: "5.1 Pracoviště podle krajů",
    titleCs: "ÚZIS NRPZS NR-01-06: Diabetologická pracoviště v krajích ČR",
    titleEn: "UZIS NRPZS NR-01-06: Adult & Pediatric Diabetology Sites by Czech Region",
    descriptionCs:
      "Počty unikátních míst poskytování zdravotních služeb s přesným oborem endokrinologie a diabetologie nebo dětská endokrinologie a diabetologie po 14 krajích ČR (bez lékáren, samostatných laboratoří, lázní, psychiatrických nemocnic, LDN a samostatných fyzioterapií).",
    descriptionEn:
      "Counts of unique registered care sites offering adult or pediatric endocrinology and diabetology across all 14 Czech NUTS-3 regions from UZIS CR NRPZS (NR-01-06), excluding pharmacies, standalone labs, spas, long-term care, and physiotherapy. Counts registered care sites rather than full-time equivalent (FTE) capacity or insurer contracts; adult + pediatric minus both equals total_sites.",
    methodologyNoteCs:
      "Registr NRPZS eviduje registrovaná místa poskytování, nikoliv úvazky (FTE), smlouvy s pojišťovnami ani akreditovaná Diabetologická centra. Platí adult_diabetology_sites + paediatric_diabetology_sites - both_diabetology_sites = total_sites.",
    // Derived column `clinics_per_1000_ndr` joins UZIS NR-18-01 (CC BY 4.0) onto NR-01-06.
    sourceIds: ["uzis-nr-01-06", "uzis-nr-18-01"],
    primaryKey: ["region_code"],
    fields: [
      { name: "region_code", type: "string", descriptionCs: "NUTS-3 kód kraje (CZ010–CZ080)" },
      { name: "region_name", type: "string", descriptionCs: "Název kraje" },
      {
        name: "total_sites",
        type: "integer",
        descriptionCs: "Celkem unikátních míst poskytování s oborem diabetologie (počet pracovišť)",
      },
      {
        name: "adult_diabetology_sites",
        type: "integer",
        descriptionCs: "Místa poskytování s oborem endokrinologie a diabetologie (počet pracovišť)",
      },
      {
        name: "paediatric_diabetology_sites",
        type: "integer",
        descriptionCs:
          "Místa poskytování s oborem dětská endokrinologie a diabetologie (počet pracovišť)",
      },
      {
        name: "both_diabetology_sites",
        type: "integer",
        descriptionCs:
          "Smíšená místa poskytování s oběma obory současně (např. fakultní a krajské nemocnice)",
      },
      {
        name: "clinics_per_1000_ndr",
        type: "number",
        nullable: true,
        unit: "sites_per_1000_patients",
        missingSemantics: "upstream_missing",
        descriptionCs:
          "Hrubý přepočet registrovaných diabetologických pracovišť na 1 000 pacientů čistě na inzulinu v NDR (insulin_only_all, poslední uzavřený rok; nejde o úvazky FTE ani populační míru ČSÚ)",
      },
    ],
  },
  {
    name: "t1d-clinics-by-district",
    excelSheetName: "5.2 Pracoviště podle okresů",
    titleCs: "ÚZIS NRPZS NR-01-06: Diabetologická pracoviště po 77 okresech ČR (LAU-1)",
    titleEn: "UZIS NRPZS NR-01-06: Diabetology Sites Across All 77 Czech Districts (LAU-1)",
    descriptionCs:
      "Všech 77 oficiálních českých okresů (LAU-1) s počty registrovaných míst poskytování dospělé a dětské diabetologie z NRPZS (NR-01-06), připojitelné 1:1 přes district_code na t1d-ndr-by-district.",
    descriptionEn:
      "Counts of unique registered adult and pediatric diabetology care sites across all 77 official Czech LAU-1 districts from UZIS CR NRPZS (NR-01-06), joinable 1:1 to t1d-ndr-by-district via district_code. A zero in paediatric_diabetology_sites does not imply absence of pediatric care because some centers are registered under general pediatrics plus diabetology and families commute to regional centers.",
    methodologyNoteCs:
      "Hodnota 0 u paediatric_diabetology_sites (has_registered_paediatric_specialty = false) neznamená absenci dětské péče: část reálných dětských center je v NRPZS zapsána pod obecným dětským lékařstvím + diabetologií a rodiny dojíždějí do krajských/fakultních center.",
    sourceIds: ["uzis-nr-01-06"],
    primaryKey: ["district_code"],
    foreignKeys: [
      {
        fields: ["region_code"],
        reference: { resource: "t1d-clinics-by-region", fields: ["region_code"] },
      },
    ],
    fields: [
      { name: "region_code", type: "string", descriptionCs: "NUTS-3 kód kraje (CZ010–CZ080)" },
      { name: "region_name", type: "string", descriptionCs: "Název kraje" },
      { name: "district_code", type: "string", descriptionCs: "LAU-1 kód okresu (CZ0100–CZ0806)" },
      { name: "district_name", type: "string", descriptionCs: "Oficiální název okresu ČR" },
      {
        name: "total_sites",
        type: "integer",
        descriptionCs: "Celkem unikátních registrovaných míst s oborem diabetologie v okrese",
      },
      {
        name: "adult_diabetology_sites",
        type: "integer",
        descriptionCs: "Místa s oborem endokrinologie a diabetologie v okrese",
      },
      {
        name: "paediatric_diabetology_sites",
        type: "integer",
        descriptionCs: "Místa s přesným oborem dětská endokrinologie a diabetologie v okrese",
      },
      {
        name: "both_diabetology_sites",
        type: "integer",
        descriptionCs: "Smíšená místa s oběma obory současně",
      },
      {
        name: "has_registered_paediatric_specialty",
        type: "boolean",
        descriptionCs: "Zda má okres alespoň 1 zápis přesného oboru dětské diabetologie v NRPZS",
      },
    ],
  },
  {
    name: "t1d-clinics-by-municipality",
    excelSheetName: "5.8 Pracoviště podle obcí",
    titleCs: "ÚZIS NRPZS NR-01-06: Diabetologická pracoviště podle obcí",
    titleEn: "UZIS NRPZS NR-01-06: Diabetology Care Sites by Municipality",
    descriptionCs:
      "Počty registrovaných diabetologických pracovišť v každé obci, kde je aspoň jedno. Zahrnuje i ordinace vedené pod jménem lékaře, které v t1d-clinics-sites nejsou: tady jsou jen v počtu, bez jména a adresy.",
    descriptionEn:
      "Counts of registered diabetology care sites in every municipality that has at least one. Includes practices registered under a physician's own name, which t1d-clinics-sites leaves out: here they appear only as a count, without name or address.",
    methodologyNoteCs:
      "Stejný výběr pracovišť jako t1d-clinics-by-district. Obec je místo poskytování péče (ZZ_obec), v Praze městský obvod nebo část. Názvy obcí se opakují, klíčem je proto okres a název. Konkrétní ordinaci najdete ve veřejném registru na nrpzs.uzis.cz.",
    sourceIds: ["uzis-nr-01-06"],
    primaryKey: ["district_code", "municipality"],
    foreignKeys: [
      {
        fields: ["region_code"],
        reference: { resource: "t1d-clinics-by-region", fields: ["region_code"] },
      },
      {
        fields: ["district_code"],
        reference: { resource: "t1d-clinics-by-district", fields: ["district_code"] },
      },
    ],
    fields: [
      { name: "region_code", type: "string", descriptionCs: "NUTS-3 kód kraje (CZ010–CZ080)" },
      { name: "district_code", type: "string", descriptionCs: "LAU-1 kód okresu (CZ0100–CZ0806)" },
      { name: "municipality", type: "string", descriptionCs: "Obec místa poskytování (ZZ_obec)" },
      {
        name: "total_sites",
        type: "integer",
        descriptionCs: "Celkem registrovaných míst s oborem diabetologie v obci",
      },
      {
        name: "adult_diabetology_sites",
        type: "integer",
        descriptionCs: "Místa s oborem endokrinologie a diabetologie v obci",
      },
      {
        name: "paediatric_diabetology_sites",
        type: "integer",
        descriptionCs: "Místa s přesným oborem dětská endokrinologie a diabetologie v obci",
      },
      {
        name: "listed_sites",
        type: "integer",
        descriptionCs: "Z toho místa, která mají vlastní řádek v t1d-clinics-sites",
      },
      {
        name: "unlisted_sites",
        type: "integer",
        descriptionCs: "Z toho ordinace vedené pod jménem lékaře, uvedené jen v počtu",
      },
    ],
  },
  {
    name: "t1d-clinics-sites",
    excelSheetName: "5.3 Seznam pracovišť",
    titleCs:
      "ÚZIS NRPZS NR-01-06: Seznam diabetologických pracovišť právnických osob a nemocnic v ČR",
    titleEn:
      "UZIS NRPZS NR-01-06: Diabetology Care Sites Operated by Legal Entities & Hospitals in Czechia",
    descriptionCs:
      "Jednotlivá místa poskytování dospělé a dětské diabetologie (ZZ_misto_poskytovani_ID) provozovaná právnickými osobami a nemocnicemi v ČR, určená pro mapové odběratele. Soukromé ordinace fyzických osob a pojmenovaná s.r.o. s akademickým titulem lékaře zůstávají pouze v součtech za kraj, okres a obec; v DCAT-AP-CZ vedeno pod obsahuje-osobní-údaje/ dle čl. 6 odst. 1 písm. f) GDPR.",
    descriptionEn:
      "Institutional directory of individual adult and pediatric diabetology care sites (ZZ_misto_poskytovani_ID) operated by legal entities and hospitals in Czechia from UZIS CR NRPZS (NR-01-06). Natural-person private practices, personal physician academic titles, mobile numbers, and personal physician domains are excluded and remain only in regional, district and municipality counts; published under GDPR Art. 6(1)(f) (see LEGAL.en.md).",
    methodologyNoteCs:
      "Filtrováno shodně s t1d-clinics-by-region a t1d-clinics-by-district (stejný výběr druhů zařízení, bez pracovišť, která nejsou ambulancí), zúženo na poskytovatel_osoba_typ = právnická osoba bez akademických titulů lékařů (MUDr., doc., prof. aj.). Mobilní telefonní čísla a osobní mudr domény jsou odstraněny, adresy bez protokolu doplněny o https:// (ponechané pevné linky a weby nejsou jinak ověřovány); 3 velkým nemocnicím bez GPS v NRPZS je poloha doplněna podle adresy v RÚIAN. Navíc obsahuje pracoviště, která filtr druhu a názvu vyřadí, ale diabetologii uvádí jejich vlastní web (src/clinics-reviewed.ts).",
    sourceIds: ["uzis-nr-01-06"],
    primaryKey: ["site_id"],
    foreignKeys: [
      {
        fields: ["region_code"],
        reference: { resource: "t1d-clinics-by-region", fields: ["region_code"] },
      },
      {
        fields: ["district_code"],
        reference: { resource: "t1d-clinics-by-district", fields: ["district_code"] },
      },
    ],
    fields: [
      {
        name: "site_id",
        type: "string",
        descriptionCs: "Stabilní identifikátor místa poskytování v NRPZS (ZZ_misto_poskytovani_ID)",
      },
      { name: "name", type: "string", descriptionCs: "Název místa poskytování (ZZ_nazev)" },
      {
        name: "facility_type",
        type: "string",
        descriptionCs: "Oficiální druh zdravotnického zařízení dle NRPZS (ZZ_druh_nazev)",
      },
      {
        name: "facility_kind",
        type: "string",
        descriptionCs:
          "Zjednodušená kategorie pro mapové zobrazení (hospital, polyclinic, practice)",
      },
      {
        name: "adult",
        type: "boolean",
        descriptionCs: "Přesná shoda oboru endokrinologie a diabetologie pro dospělé",
      },
      {
        name: "paediatric",
        type: "boolean",
        descriptionCs: "Přesná shoda oboru dětská endokrinologie a diabetologie",
      },
      { name: "region_code", type: "string", descriptionCs: "NUTS-3 kód kraje (CZ010–CZ080)" },
      { name: "district_code", type: "string", descriptionCs: "LAU-1 kód okresu (CZ0100–CZ0806)" },
      { name: "municipality", type: "string", descriptionCs: "Obec místa poskytování (ZZ_obec)" },
      {
        name: "street",
        type: "string",
        nullable: true,
        missingSemantics: "upstream_missing",
        descriptionCs: "Ulice a číslo domovní/orientační (ZZ_ulice + ZZ_cislo_domovni_orientacni)",
      },
      {
        name: "postcode",
        type: "string",
        nullable: true,
        missingSemantics: "upstream_missing",
        descriptionCs: "PSČ místa poskytování (ZZ_PSC)",
      },
      {
        name: "lat",
        type: "number",
        nullable: true,
        unit: "degrees_north",
        missingSemantics: "upstream_missing",
        descriptionCs:
          "Zeměpisná šířka WGS-84 z ZZ_GPS; kde registr polohu nemá, podle adresy v RÚIAN",
      },
      {
        name: "lon",
        type: "number",
        nullable: true,
        unit: "degrees_east",
        missingSemantics: "upstream_missing",
        descriptionCs:
          "Zeměpisná délka WGS-84 z ZZ_GPS; kde registr polohu nemá, podle adresy v RÚIAN",
      },
      {
        name: "phone",
        type: "string",
        nullable: true,
        missingSemantics: "upstream_missing",
        descriptionCs:
          "Telefon poskytovatele z NRPZS (údaj poskytovatele, nikoliv konkrétní ambulance)",
      },
      {
        name: "web",
        type: "string",
        nullable: true,
        missingSemantics: "upstream_missing",
        descriptionCs: "Webová adresa poskytovatele z NRPZS (neověřovaná, převzatá z registru)",
      },
    ],
  },
];
