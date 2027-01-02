// What Czech open registers do not publish (from GAPS.md). The tools return these entries, so an
// assistant says "this is not in the data" and where to turn, instead of filling the gap itself.
import { matchesWordOrStem } from "./mcp-geo.ts";

// Insulin and glucagon with the brand names people type; stems, so Czech endings match too.
const MEDICINE_STEMS =
  "in[sz]ulin(?!ov|-| pump| pen| reserv)|glu[ck]agon|baqsimi|glucagen|ogluo|novorapid|fiasp|humalog|lyumjev|apidra|lantus|toujeo|tresiba|levemir|abasaglar|actrapid|insulatard|humulin";

export type KnownDataGap = {
  id: string;
  topic: string;
  keywords: readonly string[];
  /** For topics that need two words at once, such as a price together with a medicine. */
  pattern?: RegExp;
  what_is_missing: string;
  what_is_available_instead: string;
};

/** Someone asks what to do with their own treatment, not what the registers say. */
const ADVICE = new RegExp(
  [
    // "How much insulin" is about a dose unless being dispensed or sold follows right after it. A
    // pharmacy mentioned later in the question must not switch the warning off.
    String.raw`\b(?:nej(?:lepsi|horsi|kvalitn|spolehliv)\w*|best|worst|doporuc\w*|recommend\w*)\b|\bkolik (?:inzulinu|jednotek)\b(?!(?: (?:se|ve? \w+|rocne|\d{4}|lekarn\w*)){0,4} (?:vyda|proda))|\bdavk\w+ in[sz]ulin|\b(?:bolus\w* (?:correction|dose|kalkul\w*|davk\w*)|(?:bazal\w*|basal) (?:davk\w*|rate|dose)|korekc\w* (?:faktor|dav)|correction (?:factor|dose)|sacharidov\w* pomer|carb ratio)|\b(?:pichnout|pichnu|inject)\b|\bmoje? (?:glykemi|cukr|davk)|\bmy (?:glucose|blood sugar|dose)`,
    // "Should we switch to a pump" counts only next to a word about treatment, and help with
    // reading or comparing the figures is what the server is for.
    String.raw`^(?!.*\b(?:cist|precist|rozumet|porovnat|citovat|tabul\w*|metodik\w*|read|understand|compare|cite|tables?|methodology)\b)(?=.*\b(?:pump|sen[sz]or|cgm|in[sz]ulin|ba[sz]al|bolus|davk|dose|glyk|gluco|cukr|sugar|lecb|lecit|treat))(?=.*\b(?:porad|advice|advise|should (?:i|we|my)|(?:mam|mame|mel bych|mela bych) (?:si |se |mu |ji )?(?:prejit|zvolit|vybrat|vzit|dat|nastavit|snizit|zvysit|zmenit)|jak (?:si |mam )?(?:nastavit|zvolit|vybrat|snizit|zvysit|lecit)|how (?:do|should|can) i (?:set|choose|treat|lower|raise|adjust|switch)))`,
  ].join("|")
);

/**
 * Authoritative catalog of metrics NOT published in Czech public open registers (grounded in GAPS.md).
 * Returned explicitly so LLMs state honestly what is unavailable instead of hallucinating from memory.
 */
export const KNOWN_DATA_GAPS: readonly KnownDataGap[] = [
  {
    id: "hba1c_tir",
    topic: "Nationwide laboratory HbA1c and Time in Range (TIR)",
    keywords: [
      "hba1c",
      "glykovany",
      "dlouhy cukr",
      "tir",
      "time in range",
      "cas v cili",
      "kompenzace",
      "diapanther",
    ],
    what_is_missing:
      "Czech public open registers (UZIS NDR/NRHZS) do NOT publish nationwide laboratory HbA1c values or CGM Time in Range (TIR). Do NOT estimate or invent average HbA1c or TIR figures.",
    what_is_available_instead:
      "Only voluntary VZP PLUS bonus-program HbA1c billing bands (codes 13111-13114 in t1d-procedures-e10, selection-biased subset not representative even of all VZP) and process indicators (CGM/pump adoption, DKA hospitalizations). Outside this dataset, results are reported by the clinical registers CENDA (children) and DiaPanther (adults of the participating centres).",
  },
  {
    id: "waiting_times_capacity",
    topic: "Clinic waiting times, doctor FTE, and free patient capacity",
    keywords: [
      "waiting",
      "wait time",
      "cekaci",
      "ceka",
      "cekat",
      "objednaci",
      "kapacita",
      "volna mista",
      "uvazek",
      "fte",
      "novi pacienti",
      "starnuti",
    ],
    what_is_missing:
      "UZIS NRPZS (NR-01-06) lists registered care sites only; it does NOT contain waiting times, doctor FTE, open capacity for new patients, or physician age.",
    what_is_available_instead:
      "Site counts by region/district (t1d-clinics-by-district) and municipality (t1d-clinics-by-municipality), institutional site addresses (t1d-clinics-sites), and out-of-district device commuting shares (t1d-device-commuting-by-district).",
  },
  {
    id: "aid_algorithms",
    topic:
      "Specific AID / closed-loop algorithm shares (AndroidAPS, CamAPS FX, Control-IQ, SmartGuard)",
    keywords: [
      "androidaps",
      "aaps",
      "camaps",
      "control-iq",
      "smartguard",
      "algoritmus",
      "closed loop",
      "smycka",
    ],
    what_is_missing:
      "Czech public registers do NOT track which AID algorithm or DIY loop software a patient runs, nor whether a pump and CGM are actively paired.",
    what_is_available_instead:
      "with_pump_and_cgm in NDR tables as an approximate proxy with bidirectional bias (overcounts unconnected pump+rtCGM pairs and excludes any pump pairings with FGM-classified 05.02.04.02 sensors such as community open-source loops like AAPS; approved commercial loops in Czechia use 05.02.05.01 sensors such as FreeStyle Libre 3 Plus or Dexcom).",
  },
  {
    id: "dka_at_onset",
    topic: "DKA specifically at first diagnosis (manifestation) vs. recurrent DKA",
    keywords: ["manifestace", "prvni zachyt dka", "dka at onset", "onset dka", "new-onset dka"],
    what_is_missing:
      "UZIS NR-04-40 publishes 4-char acute DKA hospitalizations (E10.1) without patient-level ID linkage to NDR, so first-onset DKA cannot be separated from recurrent DKA.",
    what_is_available_instead:
      "Total acute E10.1 DKA hospitalizations by age band (t1d-hospitalizations-e10-subcodes) and new insulin-only NDR entrants (t1d-ndr-onset-adoption).",
  },
  {
    id: "insurer_patients_and_rl",
    topic: "Unique patients per health insurer and reviewing physician (RL) approval wait times",
    keywords: [
      "revizni lekar",
      "schvalovani",
      "approval time",
      "pacienti podle pojistovny",
      "pocet pacientu u vzp",
      "vzp vs ozp",
      "insurer patients",
      "rl speed",
    ],
    what_is_missing:
      "UZIS open registers do NOT break down unique T1D patients by individual health insurer (111 vs 201-213) and do NOT publish RL approval durations or denial rates.",
    what_is_available_instead:
      "Annual CZK spending and package counts for Group 05 devices across all 7 Czech insurers (t1d-devices-by-insurer), the same for insulins of all diabetes types without diagnosis (t1d-insulins-by-insurer), and statutory RL flags (approval_flag in vzp-diabetes-devices).",
  },
  {
    id: "school_support",
    topic: "Children with diabetes at school: teaching assistants and support",
    keywords: [],
    pattern: /\b(?:asistent\w* (?:pedagoga|ve skol\w*)|(?:teaching|school) assistants?)\b/,
    what_is_missing:
      "No table says how many children with type 1 diabetes have a teaching assistant or other support at school. Health registers do not record it.",
    what_is_available_instead:
      "How many children and young people have type 1 diabetes by age: t1d_get_trends and t1d-ndr-age-bands.",
  },
  {
    id: "prevention_funds",
    topic: "Health insurer prevention-fund grants (fondy prevence)",
    keywords: [
      "fond prevence",
      "fondy prevence",
      "fondu prevence",
      "prispevky pojistoven",
      "prevention fund",
    ],
    what_is_missing:
      "Prevention-fund grants are NOT exposed as a live queryable MCP table in this snapshot (rules change every January and must be confirmed directly with each insurer). Do NOT cite outdated grant amounts from memory.",
    what_is_available_instead:
      "A manually verified reference snapshot exists in the repository at data/prevention-funds/2026.json. It holds the 2026 terms, so for 2027 people should check with their insurer. Statutory device caps are in vzp-diabetes-devices.",
  },
  {
    id: "pharmacy_drug_copays",
    topic:
      "Pharmacy co-pays for prescription drugs (insulins, Baqsimi, GlucaGen) and retail street prices",
    keywords: ["doplatek v lekarne", "cena v lekarne", "street price", "scau"],
    pattern: new RegExp(
      `^(?=.*(?:doplat|doplac|cen[aeuy]\\b|stoji|copay|co-pay|price|cost|hrazen|uhrad|reimburs))(?=.*(?:${MEDICINE_STEMS}))`
    ),
    what_is_missing:
      "Prescription-drug co-pays (SUKL SCAU for insulins/Baqsimi/GlucaGen) and non-reimbursed retail pharmacy prices are NOT published in t1d-cz-data. The current co-pay of one medicine is in the SUKL medicine database (prehledy.sukl.cz) or at the pharmacy.",
    what_is_available_instead:
      "Dispensed packages of insulin and glucagon by region (t1d_get_sukl_dispensing), what insurers paid for them (t1d-insulins-by-insurer), and reimbursement limits and max co-pays of DEVICES only (t1d_search_vzp_devices).",
  },
  {
    id: "international_comparison",
    topic: "International comparisons (Czechia vs. Germany, EU, UK, USA, DPV, SWEET, IDF)",
    keywords: [
      "nemecko",
      "germany",
      "svedsko",
      "sweden",
      "slovensko",
      "slovakia",
      "polsko",
      "poland",
      "rakousko",
      "austria",
      "evropa",
      "europe",
      "uk",
      "usa",
      "npda",
      "zahranic",
      "international",
      "dpv",
      "sweet",
      "idf",
      "porovnani cr",
    ],
    what_is_missing:
      "t1d-cz-data covers Czech public registers exclusively and does NOT publish harmonized international datasets (Germany DPV, Sweden NDR, UK NPDA, USA). Do NOT invent international comparison figures.",
    what_is_available_instead:
      "Czech national, regional (ESP 2013 age-standardized), and 77-district indicators ready for manual comparison against external national reports.",
  },
  {
    id: "cause_of_death",
    topic: "Cause-specific T1D mortality (hypoglycemia / DKA deaths)",
    keywords: [
      "pricina umrti",
      "priciny umrti",
      "cause of death",
      "mortality cause",
      "umrti na hypo",
      "umrti na dka",
      "nr-06-34",
    ],
    what_is_missing:
      "t1d-cz-data does NOT publish how many deaths were caused by hypoglycemia, DKA or another complication; it only has counts with underlying cause E10 and E11-E14. NDR deaths_in_year is all-cause mortality. Do NOT invent cause-specific death counts.",
    what_is_available_instead:
      "Deaths with underlying cause E10 and E11-E14 by 5-year period (t1d-deaths-underlying-cause) and all-cause annual deaths within NDR cohorts (deaths_in_year in t1d-ndr-trends).",
  },
  {
    id: "forecasts_and_projections",
    topic: "Future forecasts and unpublished-year projections (e.g. 2027+)",
    keywords: [
      "forecast",
      "projection",
      "predikce",
      "prognoza",
      "odhad 2027",
      "2027",
      "2028",
      "2030",
    ],
    what_is_missing:
      "t1d-cz-data publishes strictly retrospective official Czech register snapshots and does NOT publish forecasts or future-year projections. Do NOT extrapolate or invent numbers for unpublished years.",
    what_is_available_instead:
      "Historical multi-year series (e.g. NDR 2010-2025, NRHZS 2010-2025/2026 provisional, NRHOSP 1994-2024) via t1d_get_trends and t1d_query_dataset.",
  },
  {
    id: "clinical_dosing_and_recommendations",
    topic: "Advice on treatment, insulin, doses, targets, pumps, sensors, and choosing a doctor",
    keywords: [
      "davkovani",
      "dosing",
      "units per kg",
      "jednotek",
      "jednotky",
      "glycemic target",
      "cilova glykemie",
      "nejlepsi pumpa",
      "nejlepsi senzor",
    ],
    pattern: ADVICE,
    what_is_missing:
      "This server looks up data and gives no advice. Treatment, insulin, doses, targets and the choice of a pump, sensor or doctor belong to a diabetologist. No public register ranks products or clinics.",
    what_is_available_instead:
      "Figures only: reimbursement terms from the VZP list (t1d_search_vzp_devices) and the public list of clinics (t1d_find_clinics).",
  },
  {
    id: "emergency",
    topic: "Help in an emergency",
    keywords: [],
    // "krece" also matches leg cramps. A needless hint to call 155 is better than a missed seizure.
    pattern:
      /\b(?:bezvedomi|nereaguje|krec(?:e|i|ich|emi)|probudit|unconscious|unresponsive|passed out|woken up|wake (?:him|her|them) up|seizures?|zachrank\w*)\b/,
    what_is_missing:
      "This server holds statistics and cannot help in an emergency. If this is happening now, call 155 or 112 in Czechia, the dispatcher will tell you what to do.",
    what_is_available_instead:
      "Yearly counts of hospital stays for ketoacidosis and diabetic coma via t1d_query_dataset, once nobody is in danger.",
  },
  {
    id: "organ_transplants",
    topic: "Pancreas and kidney-pancreas transplants",
    keywords: ["transplant", "slinivk", "pankrea", "pancrea"],
    what_is_missing:
      "The number of pancreas and combined kidney-pancreas transplants is NOT in t1d-cz-data. Procedure 13025 (islet transplantation) in t1d-procedures-e10 is a different procedure and never the total.",
    what_is_available_instead:
      "Procedure 13025 in t1d-procedures-e10. National transplant statistics are published by the Transplant Coordination Centre (kst.cz/statistiky).",
  },
  {
    id: "hypoglycaemia_counts",
    topic: "Number of hypoglycaemic episodes, severe hypoglycaemia, and ambulance calls",
    keywords: ["zachrank", "zachrann", "ambulance call"],
    pattern: /\bhypo(?:s|gl\w*|ck\w*)?\b/,
    what_is_missing:
      "Czech open registers do NOT count hypoglycaemic episodes. ICD-10 E10.0 means diabetes with coma of any cause, so it is NOT a count of severe hypoglycaemia. Do NOT estimate how often it happens.",
    what_is_available_instead:
      "Dispensed rescue glucagon (t1d_get_sukl_dispensing with kind=glucagon) and acute hospitalizations with coma of any cause, E10.0 (t1d-hospitalizations-e10-subcodes).",
  },
  {
    id: "autoimmune_comorbidities",
    topic: "Coeliac disease, thyroid disease, and other conditions alongside type 1 diabetes",
    keywords: [
      "celiak",
      "celiac",
      "coeliac",
      "stitn",
      "thyroid",
      "hashimoto",
      "deprese",
      "depress",
    ],
    what_is_missing:
      "How many people with type 1 diabetes also have coeliac disease, thyroid disease, depression or another condition is NOT published in t1d-cz-data.",
    what_is_available_instead:
      "Only counts of tests billed with diagnosis E10, for example TSH (code 93195 in t1d-procedures-e10). A test is not a diagnosis.",
  },
  {
    id: "late_complication_outcomes",
    topic: "Dialysis, amputations, and loss of sight in people with type 1 diabetes",
    keywords: ["dialy", "amputac", "amputat", "slepot", "oslepl", "blindness"],
    what_is_missing:
      "Counts of dialysis, amputations and loss of sight in people with type 1 diabetes are NOT published in t1d-cz-data.",
    what_is_available_instead:
      "Acute hospitalizations with kidney, eye, nerve and circulatory complications (E10.2 to E10.5 in t1d-hospitalizations-e10-subcodes) and foot and kidney checks billed with E10 (t1d-procedures-e10).",
  },
];

/** Matches a normalized search query against documented Czech public-register data gaps. */
export function findKnownDataGaps(normalizedQuery: string): KnownDataGap[] {
  if (!normalizedQuery) return [];
  return KNOWN_DATA_GAPS.filter(
    (gap) =>
      gap.pattern?.test(normalizedQuery) ||
      gap.keywords.some(
        (kw) =>
          matchesWordOrStem(normalizedQuery, kw) ||
          (normalizedQuery.length >= 4 && matchesWordOrStem(kw, normalizedQuery))
      )
  );
}

export function dataGapById(id: string): KnownDataGap | undefined {
  return KNOWN_DATA_GAPS.find((gap) => gap.id === id);
}

export type DataGapNotice = Omit<KnownDataGap, "keywords" | "pattern">;

/** The part of a gap that goes to the assistant; the search words stay here. */
export function gapNotices(gaps: readonly KnownDataGap[]): DataGapNotice[] {
  return gaps.map(({ id, topic, what_is_missing, what_is_available_instead }) => ({
    id,
    topic,
    what_is_missing,
    what_is_available_instead,
  }));
}

/** Renders the t1d://data-gaps MCP resource directly from KNOWN_DATA_GAPS. */
export function renderDataGapsMarkdown(): string {
  const lines = [
    "# Known Data Gaps in Czech Public T1D Registers (t1d-cz-data / GAPS.md)",
    "",
    "> ZERO-FABRICATION RULE: None of the metrics below are published in t1d-cz-data or Czech open registers. When asked about them, state explicitly that the data is not available rather than estimating from memory.",
    "",
  ];
  for (const gap of KNOWN_DATA_GAPS) {
    lines.push(
      `## ${gap.topic}`,
      `- Missing: ${gap.what_is_missing}`,
      `- Available instead: ${gap.what_is_available_instead}`,
      ""
    );
  }
  lines.push("Full documentation: https://data.sjednickou.cz/GAPS.md");
  return `${lines.join("\n")}\n`;
}
