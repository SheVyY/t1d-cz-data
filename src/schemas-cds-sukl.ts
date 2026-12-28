// Dataset schemas: ČDS centre networks and SÚKL insulin and glucagon dispensing.
// Part of DATASET_SCHEMAS in schemas.ts; file order there is the published table order.
import type { DatasetSpec } from "./schema-types.ts";

export const CDS_SUKL_SCHEMAS: readonly DatasetSpec[] = [
  {
    name: "t1d-cds-networks-by-region",
    excelSheetName: "5.7 Sítě ČDS podle krajů",
    titleCs:
      "ČDS ČLS JEP + ÚZIS NRPZS NR-01-06: Garantované specializované sítě v diabetologii podle krajů ČR",
    titleEn:
      "Czech Diabetes Society (CDS) + UZIS NRPZS NR-01-06: Guaranteed Specialized Diabetes Care Networks by Region",
    descriptionCs:
      "Krajské pokrytí všech pěti odborně garantovaných sítí České diabetologické společnosti ČLS JEP ve všech 14 krajích ČR spárovaných s veřejným registrem NRPZS (NR-01-06): akreditovaná Diabetologická centra (20 dospělých + 6 dětských VSPC), podiatrické ambulance (45), edukační pracoviště (46), psychologové v síti ČDS (tzv. „pevné body“, 29, z toho 7 i pro děti) a diabetologické ambulance s nutričním terapeutem (11, společný projekt ČDS a VZP ČR).",
    descriptionEn:
      "Regional counts across all 14 Czech NUTS-3 regions of the five specialized care networks guaranteed by the Czech Diabetes Society (CDS) matched to UZIS CR NRPZS (NR-01-06): accredited Diabetes Centers (20 adult and 6 tertiary pediatric VSPC), podiatry clinics (45), education sites (46), psychology support sites (29, including 7 pediatric), and extended dietitian clinics (11, joint CDS and VZP CR program).",
    methodologyNoteCs:
      "Referenční seznamy ČDS na diab.cz (ověřeno 2026-12-09, hlídáno přes pnpm verify:sources) jsou ručně spárovány na místo poskytování v NRPZS (NR-01-06) bez automatického stahování stránek při sestavování dat a bez jakýchkoliv jmen či e-mailů fyzických osob. Dvě doslovně duplicitní karty na diab.cz (Nemocnice Jihlava v edukačních pracovištích a Masarykova nemocnice Ústí nad Labem v síti psychologů ČDS) jsou započteny jednou; u dospělých center se počítá všech 20 karet ze seznamu ČDS. Ve 4 případech u psychologie a 1 u edukace jde o poradnu mimo zdravotnický registr NRPZS nebo dřívější soukromou praxi bez aktivního záznamu v NRPZS; do krajského počtu pracovišť sítě se počítají podle adresy na diab.cz, zatímco sloupec institutional_network_sites udává počet unikátních institucionálních míst poskytování (site_id právnických osob bez titulů fyzických osob) v NRPZS.",
    sourceIds: ["uzis-nr-01-06"],
    primaryKey: ["region_code"],
    foreignKeys: [
      {
        fields: ["region_code"],
        reference: { resource: "t1d-clinics-by-region", fields: ["region_code"] },
      },
    ],
    fields: [
      {
        name: "region_code",
        type: "string",
        descriptionCs: "NUTS-3 kód kraje ČR (CZ010 až CZ080)",
      },
      { name: "region_name", type: "string", descriptionCs: "Název kraje ČR" },
      {
        name: "adult_centres",
        type: "integer",
        unit: "sites",
        descriptionCs: "Dospělá Diabetologická centra ČDS v kraji (celkem 21 v ČR)",
      },
      {
        name: "paediatric_centres",
        type: "integer",
        unit: "sites",
        descriptionCs:
          "Dětská centra vysoce specializované péče v diabetologii ČDS v kraji (celkem 6 v ČR)",
      },
      {
        name: "total_centres",
        type: "integer",
        unit: "sites",
        descriptionCs: "Celkem Diabetologických center ČDS v kraji (dospělá + dětská, 27 v ČR)",
      },
      {
        name: "podiatry_sites",
        type: "integer",
        unit: "sites",
        descriptionCs: "Registrované podiatrické ambulance ČDS v kraji (celkem 45 v ČR)",
      },
      {
        name: "education_sites",
        type: "integer",
        unit: "sites",
        descriptionCs:
          "Unikátní edukační pracoviště ČDS v kraji po sloučení duplicitní karty (celkem 46 v ČR)",
      },
      {
        name: "psychology_sites",
        type: "integer",
        unit: "sites",
        descriptionCs:
          "Unikátní pracoviště psychologů v síti ČDS (tzv. „pevné body“) v kraji po sloučení duplicitní karty (celkem 29 v ČR)",
      },
      {
        name: "psychology_paediatric_sites",
        type: "integer",
        unit: "sites",
        descriptionCs:
          "Pracoviště psychologů v síti ČDS (tzv. „pevné body“) v kraji výslovně určená i pro děti a dospívající (celkem 7 v ČR)",
      },
      {
        name: "nutrition_sites",
        type: "integer",
        unit: "sites",
        descriptionCs:
          "Diabetologické ambulance s nutričním terapeutem (projekt ČDS a VZP ČR, celkem 11 v ČR)",
      },
      {
        name: "institutional_network_sites",
        type: "integer",
        unit: "sites",
        descriptionCs:
          "Unikátní institucionální místa poskytování v NRPZS (právnické osoby bez osobních titulů) zapojená alespoň do jedné z 5 sítí ČDS",
      },
    ],
  },
  {
    name: "sukl-insulin-dispensing-by-region",
    excelSheetName: "6.1 SÚKL inzulin, kraje",
    titleCs: "SÚKL eRecept: Vydaná balení inzulinů podle kraje a měsíce (od 2018)",
    titleEn: "SUKL eRecept: Insulin Packages Dispensed by Region and Month (2018 onwards)",
    descriptionCs:
      "Měsíční počty balení inzulinů (ATC A10A) vydaných v lékárnách ve 14 krajích a celkem v Česku, podle typu inzulinu a obalu (pero, zásobník, lahvička). Platí pro všechny lidi s inzulinem, nejen pro diabetes 1. typu. Jen elektronické recepty (eRecept). Poslední rok je neúplný, dokud SÚKL nezveřejní všech 12 měsíců; jeho součet proto nesrovnávejte s celými roky.",
    descriptionEn:
      "Monthly community pharmacy eRecept dispensing volumes (packages, not unique patients) of insulins (WHO ATC A10A) across all 14 Czech NUTS-3 regions and Czechia nationwide by WHO ATC insulin group and container type (pen, cartridge, vial, other) from SUKL (State Institute for Drug Control) eRecept and DLP (2018 onwards). Covers all insulin users across diabetes types; partial current years cannot be summed directly against full 12-month years; protected under < 5 packages SDC.",
    methodologyNoteCs:
      "Míra je počet vydaných balení (součet MNOZSTVI), ne počet lidí. Inzulin používají lidé se všemi typy diabetu, proto tabulka popisuje všechny uživatele inzulinu. Množství může být zlomek balení; sčítá se přesně a zaokrouhluje se až při zveřejnění. Kraj určuje okres výdeje (ČSÚ kód okresu); řádky bez okresu jsou jen v celostátním součtu. Přípravek se zařazuje podle ATC z číselníku DLP; kódy, které v aktuálním DLP chybí, se zařadí podle shodného názvu, jen když se ATC všech shodných názvů shoduje. OCHRANA MALÝCH BUNĚK: skryje se každý součet 1 až 4 balení a doplňkově další buňky, aby se skryté hodnoty nedaly dopočítat z celostátního řádku. Publikují se jen kombinace, které mají v měsíci celostátně nenulový součet.",
    sourceIds: ["sukl-erecept-vydej", "sukl-dlp", "csu-oby02d"],
    primaryKey: ["year", "month", "insulin_group", "container", "region_code"],
    fields: [
      {
        name: "year",
        type: "integer",
        unit: "calendar_year",
        descriptionCs: "Kalendářní rok výdeje",
      },
      {
        name: "month",
        type: "integer",
        unit: "month (1-12)",
        descriptionCs: "Měsíc výdeje (1 až 12)",
      },
      {
        name: "insulin_group",
        type: "string",
        descriptionCs:
          "Skupina inzulinu podle ATC: fast_acting, intermediate, premixed, long_acting, basal_glp1_combo, other",
      },
      {
        name: "container",
        type: "string",
        descriptionCs: "Obal: pen, cartridge, vial, other",
      },
      {
        name: "region_code",
        type: "string",
        descriptionCs:
          "NUTS-3 kód kraje výdeje (okres zdravotnického zařízení, kde byl přípravek vydán, většinou lékárny) nebo CZ pro celé Česko",
      },
      {
        name: "region_name",
        type: "string",
        descriptionCs: "Název kraje, nebo Česko pro celostátní řádek",
      },
      {
        name: "packages",
        type: "integer",
        nullable: true,
        unit: "packages",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Vydaná balení (součet MNOZSTVI z eRecept, zaokrouhleno na celá balení; počet balení, ne počet lidí); prázdné = skryto (součet 1 až 4 a doplňková ochrana)",
      },
      {
        name: "suppression_flag",
        type: "string",
        descriptionCs:
          "Jednotný příznak ochrany soukromí: none nebo primary (skryto pod < 5 balení včetně doplňkového potlačení, primární a doplňkové buňky se veřejně nerozlišují)",
      },
      {
        name: "pop_total",
        type: "integer",
        nullable: true,
        unit: "inhabitants",
        missingSemantics: "upstream_missing",
        descriptionCs:
          "Střední stav obyvatel kraje nebo Česka k 1. 7. roku výdeje (ČSÚ OBY02D), pro přepočet balení na obyvatele; prázdné = ČSÚ údaj za tento rok ještě nevydal",
      },
    ],
  },
  {
    name: "sukl-glucagon-dispensing-by-region",
    excelSheetName: "6.2 SÚKL glukagon, kraje",
    titleCs: "SÚKL eRecept: Vydaná balení glukagonu podle kraje a roku (od 2018)",
    titleEn: "SUKL eRecept: Glucagon Packages Dispensed by Region and Year (2018 onwards)",
    descriptionCs:
      "Roční počty balení glukagonu (ATC H04AA) vydaných v lékárnách ve 14 krajích a celkem v Česku, podle formy (injekce, nosní). Rok, který ještě neskončil, je neúplný; months_covered říká, kolik měsíců obsahuje. Jen elektronické recepty (eRecept).",
    descriptionEn:
      "Annual community pharmacy eRecept dispensing volumes (packages, not unique patients or severe hypoglycemia episodes) of rescue glucagon (WHO ATC H04AA) across all 14 Czech NUTS-3 regions and Czechia nationwide split by formulation (injection vs. nasal) from SUKL eRecept and DLP (2018 onwards). Includes months_covered to flag provisional partial years and applies < 5 packages primary and complementary SDC.",
    methodologyNoteCs:
      "Míra je počet vydaných balení (součet MNOZSTVI), ne počet lidí ani počet případů těžké hypoglykemie. Glukagon se předepisuje i mimo diabetes. Kraj určuje okres výdeje; řádky bez okresu jsou jen v celostátním součtu. Forma nasal znamená cestu podání NAS v číselníku DLP, vše ostatní je injection. Rok s months_covered pod 12 je neúplný, takže ho neporovnávejte s celým rokem. OCHRANA MALÝCH BUNĚK: skryje se každý součet 1 až 4 balení a doplňkově další buňky, aby se skryté hodnoty nedaly dopočítat z celostátního řádku.",
    sourceIds: ["sukl-erecept-vydej", "sukl-dlp", "csu-oby02d"],
    primaryKey: ["year", "form", "region_code"],
    fields: [
      {
        name: "year",
        type: "integer",
        unit: "calendar_year",
        descriptionCs: "Kalendářní rok výdeje",
      },
      { name: "form", type: "string", descriptionCs: "Forma glukagonu: injection nebo nasal" },
      {
        name: "months_covered",
        type: "integer",
        unit: "months",
        descriptionCs: "Počet měsíců roku, které soubor eRecept obsahuje (pod 12 = neúplný rok)",
      },
      {
        name: "region_code",
        type: "string",
        descriptionCs:
          "NUTS-3 kód kraje výdeje (okres zdravotnického zařízení, kde byl přípravek vydán, většinou lékárny) nebo CZ pro celé Česko",
      },
      {
        name: "region_name",
        type: "string",
        descriptionCs: "Název kraje, nebo Česko pro celostátní řádek",
      },
      {
        name: "packages",
        type: "integer",
        nullable: true,
        unit: "packages",
        missingSemantics: "sdc_under_5",
        descriptionCs:
          "Vydaná balení (součet MNOZSTVI z eRecept, zaokrouhleno na celá balení; počet balení, ne počet lidí); prázdné = skryto (součet 1 až 4 a doplňková ochrana)",
      },
      {
        name: "suppression_flag",
        type: "string",
        descriptionCs:
          "Jednotný příznak ochrany soukromí: none nebo primary (skryto pod < 5 balení včetně doplňkového potlačení, primární a doplňkové buňky se veřejně nerozlišují)",
      },
      {
        name: "pop_total",
        type: "integer",
        nullable: true,
        unit: "inhabitants",
        missingSemantics: "upstream_missing",
        descriptionCs:
          "Střední stav obyvatel kraje nebo Česka k 1. 7. roku výdeje (ČSÚ OBY02D), pro přepočet balení na obyvatele; prázdné = ČSÚ údaj za tento rok ještě nevydal",
      },
    ],
  },
];
