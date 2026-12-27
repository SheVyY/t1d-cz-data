// Prepared questions for the MCP page and the Czech and English names of tools and parameters.
// tests/web/mcp-playground.test.ts runs every question against the server code, so a renamed
// column or tool fails there and not in front of a reader.

/** Column: [path in the row, Czech heading, English heading, value kind]. */
export const QUESTIONS = [
  {
    id: "trend",
    tool: "t1d_get_trends",
    args: { from_year: 2016 },
    cs: "Kolik dětí má senzor a kolik pumpu?",
    en: "How many children have a sensor or a pump?",
    csScope:
      "Lidé 0–19 let léčení jen inzulinem, celé Česko. Podíl těch, kdo v daném roce dostali aspoň jeden hrazený senzor nebo pumpu.",
    enScope:
      "People aged 0–19 treated with insulin only, all of Czechia. Share of those who received at least one reimbursed sensor or pump in the year.",
    columns: [
      ["year", "Rok", "Year", "code"],
      ["patients", "Lidé v kohortě", "People in cohort", "number"],
      ["pct_any_sensor", "Senzor", "Sensor", "percent"],
      ["pct_pump", "Pumpa", "Pump", "percent"],
    ],
  },
  {
    id: "dka",
    tool: "t1d_query_dataset",
    args: {
      dataset: "t1d-hospitalizations-e10-subcodes",
      filters: { icd10_code: "E10.1" },
      sort_by: "year",
      sort_dir: "desc",
      limit: 10,
    },
    cs: "Kolik hospitalizací je kvůli ketoacidóze?",
    en: "How many hospital stays are for ketoacidosis?",
    csScope:
      "Případy s hlavní diagnózou E10.1, celé Česko. Počítají se pobyty v nemocnici, ne lidé. První záchyt a opakovaná ketoacidóza se v datech nedají odlišit.",
    enScope:
      "Cases with primary diagnosis E10.1, all of Czechia. These are hospital stays, not people. The data cannot separate ketoacidosis at diagnosis from later episodes.",
    columns: [
      ["year", "Rok", "Year", "code"],
      ["total_cases", "Případy celkem", "All cases", "number"],
      ["youth_0_19_cases", "0–19 let", "Aged 0–19", "number"],
      ["share_of_year_pct", "Podíl z E10", "Share of E10", "percent"],
    ],
  },
  {
    id: "district",
    tool: "t1d_get_district_care",
    args: { district: "Kolín" },
    cs: "Jaká je péče o děti v okrese Kolín?",
    en: "What does care for children look like in the Kolín district?",
    csScope:
      "Lidé 0–19 let léčení jen inzulinem s bydlištěm v okrese. U malých okresů mění jedno až dvě děti podíl o několik bodů, okresy proto neřaďte podle kvality.",
    enScope:
      "People aged 0–19 treated with insulin only who live in the district. In small districts one or two children move the share by several points, so do not rank districts by quality.",
    columns: [
      ["district_name", "Okres", "District", "text"],
      ["year", "Rok", "Year", "code"],
      ["patients", "Lidé v kohortě", "People in cohort", "number"],
      ["pct_any_sensor", "Senzor", "Sensor", "percent"],
      ["pct_pump", "Pumpa", "Pump", "percent"],
      ["pct_pump_ci_low", "95% interval od", "95% interval from", "percent"],
      ["pct_pump_ci_high", "do", "to", "percent"],
      ["clinics.total_sites", "Ambulance", "Clinics", "number"],
    ],
  },
  {
    id: "clinics",
    tool: "t1d_find_clinics",
    args: { municipality: "Benešov" },
    cs: "Kde je diabetologie v Benešově?",
    en: "Where is a diabetology clinic in Benešov?",
    csScope:
      "Jen instituce z registru poskytovatelů. Soukromé ordinace vedené na jméno lékaře server nevypisuje, najdete je na nrpzs.uzis.cz.",
    enScope:
      "Institutions from the provider register only. Private practices under a doctor's name are not listed; find them at nrpzs.uzis.cz.",
    columns: [
      ["name", "Pracoviště", "Site", "text"],
      ["street", "Adresa", "Address", "text"],
      ["municipality", "Obec", "Town", "text"],
      ["phone", "Telefon", "Phone", "code"],
    ],
  },
  {
    id: "sensors",
    tool: "t1d_search_vzp_devices",
    args: { category: "cgm_sensor", limit: 15 },
    cs: "Kolik se doplácí na senzory glukózy?",
    en: "What is the copay for glucose sensors?",
    csScope:
      "Číselník VZP, skupina 05, ceny za balení. Nulový doplatek za balení neznamená nulu za rok, pro senzory platí společný roční limit úhrady.",
    enScope:
      "VZP codebook, group 05, prices per pack. A zero copay per pack does not mean zero per year, because sensors share one annual reimbursement limit.",
    columns: [
      ["name", "Název", "Name", "text"],
      ["vzp_code", "Kód VZP", "VZP code", "code"],
      ["reimbursement_czk", "Úhrada", "Reimbursed", "czk"],
      ["max_copay_czk", "Doplatek nejvýš", "Copay up to", "czk"],
      ["annual_uhs_limit_czk", "Roční limit úhrady", "Annual limit", "czk"],
    ],
  },
  {
    id: "changes",
    tool: "t1d_get_vzp_changelog",
    args: { limit: 10 },
    cs: "Co se naposledy změnilo v úhradách pomůcek?",
    en: "What changed last in device reimbursement?",
    csScope: "Rozdíly mezi dvěma po sobě jdoucími vydáními číselníku VZP.",
    enScope: "Differences between two consecutive editions of the VZP codebook.",
    columns: [
      ["effective_date", "Platí od", "Effective from", "code"],
      ["change_type", "Změna", "Change", "change"],
      ["name", "Pomůcka", "Device", "text"],
      ["reimbursement_czk", "Úhrada", "Reimbursed", "czk"],
      ["max_copay_czk", "Doplatek nejvýš", "Copay up to", "czk"],
    ],
  },
  {
    id: "glucagon",
    tool: "t1d_get_sukl_dispensing",
    args: { kind: "glucagon" },
    cs: "Kolik se v lékárnách vydá glukagonu?",
    en: "How much glucagon do pharmacies dispense?",
    csScope:
      "Balení vydaná na eRecept, celé Česko. Poslední rok může být neúplný, proto je u něj počet měsíců.",
    enScope:
      "Packs dispensed on ePrescription, all of Czechia. The latest year can be incomplete, so the number of months is shown.",
    columns: [
      ["year", "Rok", "Year", "code"],
      ["form", "Forma", "Form", "form"],
      ["packages", "Balení", "Packs", "number"],
      ["months_covered", "Měsíců v datech", "Months covered", "number"],
    ],
  },
  {
    id: "methodology",
    tool: "t1d_get_methodology",
    args: { topic: "sensors_and_pumps_in_the_register" },
    cs: "Kdy se počítá, že má někdo senzor nebo pumpu?",
    en: "When does someone count as having a sensor or a pump?",
    csScope:
      "Metodika k číslům i s odkazem na celou kapitolu. Server mluví s asistentem anglicky, vám asistent odpoví česky.",
    enScope: "The method behind the figures, with a link to the full chapter in Czech.",
  },
  {
    id: "gap",
    tool: "t1d_list_datasets",
    args: { query: "HbA1c" },
    cs: "Jaký je v Česku průměrný HbA1c?",
    en: "What is the average HbA1c in Czechia?",
    csScope:
      "Otázka, na kterou veřejné registry neodpovídají. Server to asistentovi řekne, aby si číslo nevymyslel.",
    enScope:
      "A question the public registers cannot answer. The server says so, so the assistant does not make up a number.",
    columns: [
      ["name", "Nejbližší tabulka", "Closest table", "code"],
      ["row_count", "Řádků", "Rows", "number"],
      ["time_range", "Období", "Period", "code"],
    ],
  },
];

export const TOOL_TEXTS = {
  t1d_list_datasets: ["Seznam tabulek a chybějících dat", "Tables and missing data"],
  t1d_get_trends: ["Vývoj senzorů a pump v Česku", "Sensor and pump trends in Czechia"],
  t1d_get_district_care: ["Péče v okrese nebo kraji", "Care in a district or region"],
  t1d_search_vzp_devices: ["Pomůcky, úhrady a doplatky", "Devices, reimbursement and copays"],
  t1d_get_vzp_changelog: ["Změny v úhradách pomůcek", "Changes in device reimbursement"],
  t1d_get_sukl_dispensing: ["Výdej inzulinu a glukagonu", "Insulin and glucagon dispensing"],
  t1d_find_clinics: ["Diabetologická pracoviště", "Diabetology clinics"],
  t1d_query_dataset: ["Kterákoli tabulka s filtry", "Any table with filters"],
  t1d_get_methodology: ["Metodika a původ čísel", "Methodology and origin of figures"],
};

export const PARAM_TEXTS = {
  active_only: ["Jen hrazené položky", "Reimbursed items only"],
  category: ["Druh pomůcky", "Device category"],
  change_type: ["Druh změny", "Type of change"],
  cohort: ["Skupina lidí", "Cohort"],
  container: ["Balení inzulinu", "Insulin container"],
  dataset: ["Tabulka", "Table"],
  district: ["Okres", "District"],
  edition: ["Vydání číselníku", "Codebook edition"],
  filters: ["Filtry (JSON)", "Filters (JSON)"],
  form: ["Forma glukagonu", "Glucagon form"],
  from_year: ["Od roku", "From year"],
  include_details: ["Podrobný popis", "Detailed description"],
  include_strict_all_age: ["Odhad pro všechny věky", "All-age estimate"],
  insulin_group: ["Skupina inzulinu", "Insulin group"],
  kind: ["Lék", "Medicine"],
  limit: ["Nejvýš řádků", "Row limit"],
  month: ["Měsíc", "Month"],
  municipality: ["Obec", "Town"],
  offset: ["Přeskočit řádků", "Skip rows"],
  paediatric_only: ["Jen dětská diabetologie", "Pediatric only"],
  query: ["Hledaný výraz", "Search text"],
  region: ["Kraj", "Region"],
  section: ["Oddíl katalogu", "Catalog section"],
  sex: ["Pohlaví", "Sex"],
  sort_by: ["Řadit podle sloupce", "Sort by column"],
  sort_dir: ["Směr řazení", "Sort direction"],
  to_year: ["Do roku", "To year"],
  topic: ["Téma metodiky", "Methodology topic"],
  vzp_code: ["Kód VZP", "VZP code"],
  year: ["Rok", "Year"],
};

export const VALUE_TEXTS = {
  change: {
    added: ["Přidáno", "Added"],
    changed: ["Změněno", "Changed"],
    removed: ["Vyřazeno", "Removed"],
  },
  form: { injection: ["Injekce", "Injection"], nasal: ["Nosní sprej", "Nasal spray"] },
};
