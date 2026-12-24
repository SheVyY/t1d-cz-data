// Domain-specific clinical, epidemiological, and biostatistical guardrails emitted alongside MCP
// tool outputs so LLMs and specialists never misinterpret register artifacts, provisional years,
// overlapping patient counts, or suppressed < 5 cells. Zero Node dependencies (Edge-safe).
import { matchesWordOrStem } from "./mcp-geo.ts";

/** String columns carrying discrete codes/enums that MUST match strictly by equality (never substring). */
const EXACT_STRING_COLUMNS: ReadonlySet<string> = new Set([
  "age_band",
  "age_group",
  "approval_flag",
  "atc",
  "category",
  "change_type",
  "changed_field",
  "cohort",
  "cohort_id",
  "container",
  "device_category",
  "document_type",
  "facility_kind",
  "form",
  "icd10",
  "insulin_group",
  "pack_type",
  "period",
  "product_class",
  "reimbursement_group",
  "sex",
  "site_type",
  "specialty_group",
  "suppression_flag",
  "unit",
  "window",
]);

/** Six upstream pre-aggregated UZIS NR-04-82/80 pass-through tables that retain upstream 1-4 cells. */
export const EXEMPT_UPSTREAM_TABLES: ReadonlySet<string> = new Set([
  "t1d-devices-e10",
  "t1d-devices-by-age",
  "t1d-devices-quarterly",
  "t1d-insulins-e10",
  "t1d-insulins-by-age",
  "t1d-insulins-products-by-age",
]);

/** Three SDC-protected tables that contain suppressed nulls without a dedicated suppression_flag column. */
const IMPLICIT_SDC_TABLES: ReadonlySet<string> = new Set([
  "t1d-ndr-trends",
  "t1d-ndr-transition",
  "t1d-hospitalizations-e10",
]);

/** Tables reporting binomial proportions with 95% Wilson score confidence intervals. */
const WILSON_CI_TABLES: ReadonlySet<string> = new Set([
  "t1d-ndr-by-region",
  "t1d-ndr-by-region-sex",
  "t1d-ndr-by-district",
  "t1d-ndr-transition-cohort",
]);

/** Returns true when a column stores a discrete code/enum that must never use substring matching. */
export function isExactMatchColumn(columnName: string): boolean {
  return (
    EXACT_STRING_COLUMNS.has(columnName) ||
    columnName.endsWith("_code") ||
    columnName.endsWith("_id")
  );
}

/**
 * Builds concise, specialist-grade clinical & biostatistical caveats tailored to a dataset
 * and the actual returned rows (provisional flags, SDC < 5 nulls, register-specific artifacts).
 */
export function buildClinicalCaveats(
  dataset: string,
  methodologyNoteCs: string,
  rows: ReadonlyArray<Record<string, unknown>>,
  columns: readonly string[],
  docMeta?: Record<string, unknown>
): string[] {
  const caveats: string[] = [];
  const docMetaMap = (key: string): Record<string, unknown> | null =>
    docMeta && typeof docMeta[key] === "object" && docMeta[key] !== null
      ? (docMeta[key] as Record<string, unknown>)
      : null;
  const maxQuarterByYear = docMetaMap("maxQuarterByYear");
  const monthsByYear = docMetaMap("monthsByYear");
  const maxMonthByYear = docMetaMap("maxMonthByYear");

  const provisionalMonths = new Map<number, number>();
  let hasProvisional = false;
  for (const r of rows) {
    if (
      r["provisional"] === true ||
      (typeof r["max_quarter"] === "number" && r["max_quarter"] < 4)
    ) {
      hasProvisional = true;
    }
    const y = typeof r["year"] === "number" ? r["year"] : undefined;
    const rowMonths =
      typeof r["months_covered"] === "number"
        ? r["months_covered"]
        : typeof r["max_month"] === "number"
          ? r["max_month"]
          : undefined;
    const metaMonthsRaw =
      y !== undefined ? (monthsByYear?.[String(y)] ?? maxMonthByYear?.[String(y)]) : undefined;
    const effectiveMonths =
      rowMonths ?? (typeof metaMonthsRaw === "number" ? metaMonthsRaw : undefined);
    if (typeof effectiveMonths === "number" && effectiveMonths < 12) {
      hasProvisional = true;
      if (y !== undefined) provisionalMonths.set(y, effectiveMonths);
    }
    if (maxQuarterByYear && y !== undefined) {
      const mq = maxQuarterByYear[String(y)];
      if (typeof mq === "number" && mq < 4) hasProvisional = true;
    }
  }
  if (hasProvisional) {
    const monthDetail =
      provisionalMonths.size > 0
        ? [...provisionalMonths.entries()]
            .sort((a, b) => a[0] - b[0])
            .map(([y, m]) => `year ${y} covers months 1..${m} only`)
            .join("; ")
        : "max_quarter < 4 or max_month/months_covered < 12";
    caveats.push(
      `PROVISIONAL DATA PRESENT: One or more returned rows cover an incomplete year (${monthDetail}); never compare provisional counts directly against full 12-month years.`
    );
  }

  const hasFlaggedSdc = rows.some(
    (r) => typeof r["suppression_flag"] === "string" && r["suppression_flag"] !== "none"
  );
  const hasImplicitSdcNull =
    IMPLICIT_SDC_TABLES.has(dataset) && rows.some((r) => Object.values(r).some((v) => v === null));
  if (hasFlaggedSdc || hasImplicitSdcNull) {
    caveats.push(
      "SUPPRESSED CELLS PRESENT (SDC < 5): A null count does NOT mean the count itself is < 5; suppression also hides complementary cells (when total - count is 1-4, e.g. nearly all patients have a sensor) and secondary cross-table cells. Never claim a null means < 5 patients or 0; report only that it is suppressed for privacy."
    );
  }

  if (EXEMPT_UPSTREAM_TABLES.has(dataset)) {
    caveats.push(
      "UPSTREAM PASS-THROUGH (NO < 5 SDC): One of 6 nationwide pre-aggregated UZIS NR-04-82/80 tables that republish upstream UZIS counts including 1-4; null values in metadata columns reflect missing codebook entries, not SDC suppression."
    );
  }

  if (columns.some((c) => c.includes("unique_patients"))) {
    caveats.push(
      "DO NOT SUM ACROSS ROWS: unique_patients counts overlap across products, procedures, and specialties within the same calendar year."
    );
  }

  if (dataset === "t1d-devices-by-insurer") {
    caveats.push(
      "ALL DIABETES TYPES (INCLUDES T2D): NR-04-30 Group 05 spending covers all diagnoses including T2D test strips, meters, and part of CGM; never divide total CZK by T1D patient count."
    );
  } else if (dataset.startsWith("t1d-devices-")) {
    caveats.push(
      "48-MONTH VS 12-MONTH PUMP DISTORTION: In NR-04-82, tubed pumps renew every 48 months whereas patch pumps re-bill annually via UHR2 (~4x flow distortion); never compare single-year patient counts directly across pump architectures."
    );
  }

  if (dataset === "t1d-insulins-by-insurer") {
    caveats.push(
      "ALL DIABETES TYPES, NO DIAGNOSIS: NR-04-28 has no ICD-10 code, so packages and CZK cover type 1, type 2 and other diabetes together, and T1D cannot be separated. Never divide them by the number of T1D patients. Insurers differ in size and age of insured people, so differences between insurers say nothing about access to insulin. Packages differ in insulin content, and amounts are at current prices."
    );
  } else if (dataset.startsWith("t1d-insulins-")) {
    caveats.push(
      "ALL DIABETES TYPES & eRecept DIAGNOSIS BIAS: UZIS NR-04-80 doklad 10 omits ICD-10 diagnosis on ~84.5% of insulin records; all-insured views (*_by-age, *_products-by-age) include both T1D and T2D users, while explicit E10 rows are a lower bound."
    );
  }

  if (dataset.startsWith("sukl-")) {
    caveats.push(
      "SUKL eRecept DISPENSING SCOPE: SUKL eRecept counts pharmacy-dispensed packages (not unique patients; covers all diabetes types including T2D) attributed to the region of the dispensing health facility (mostly a pharmacy), and small-cell (< 5) plus complementary suppression is applied by t1d-cz-data."
    );
  }

  if (dataset === "t1d-deaths-underlying-cause") {
    caveats.push(
      "UNDERLYING CAUSE OF DEATH ONLY, NOT A TREND: each death has one underlying cause, and most people with type 1 diabetes die of another cause (for example heart disease), so deaths_e10 is NOT the number of people with T1D who died. The fall in E10 and the rise in E11-E14 between periods largely reflect changed coding of causes of death (ICD-10 updates and automated coding; the Czech Statistical Office warns that some diagnoses are not comparable before and after 2011). Do NOT present it as falling T1D mortality. E10 at ages 60+ includes some insulin-treated type 2 diabetes; ages 0-39 are the cleanest T1D signal. For all-cause mortality use t1d-ndr-mortality-smr. The table does not say how many deaths were caused by hypoglycemia or DKA."
    );
  }

  if (dataset === "t1d-ndr-mortality-smr") {
    caveats.push(
      "ALL-CAUSE SMR WITH TWO OPPOSING BIASES: observed_deaths counts NR-18-01 deaths with a death-year register record (rok_umrti === rok, 4.3-7.0% below official NR-18-02 mortality), which pulls SMR down. Strict-cohort membership is defined over the whole 2010-2025 window, so patients who die can no longer be excluded for a later non-insulin drug while survivors can, which pushes SMR up, most in early years. Do NOT read the yearly series as a mortality trend. Unlike primary-cause E10 death certificates (NR-06-34), SMR includes cardiovascular and all other causes of death. Ages 60+ in the strict cohort still include some legacy insulin-treated T2D; ages 0-39 and 40-59 provide the cleanest T1D mortality signal."
    );
  }

  if (
    dataset === "t1d-hospitalizations-intensive-care" ||
    dataset === "t1d-hospitalizations-length-of-stay"
  ) {
    caveats.push(
      "ICU AND LENGTH OF STAY SCOPE: intensive-care (NRIP NR-23-01) counts only E10 episodes with at least 1 day in ICU (JIP) or ARO, not all E10 admissions; length-of-stay (NRHZS NR-04-09) counts all acute E10 episodes and differs from t1d-hospitalizations-e10 (NR-05-01) by register coverage. ICU days match exactly between the two tables. Day counts follow the < 5 rule, and 2010 age bands are hidden because a small number (< 5) of cases have unknown age. Both count episodes, not patients."
    );
  }

  if (dataset === "t1d-hospitalizations-commuting-by-region") {
    caveats.push(
      "EPISODES, NOT PEOPLE, AND NOT A QUALITY MEASURE: counts acute E10 hospitalization episodes (NRHZS NR-04-38) by region of residence and region of the hospital in 5-year periods; one person can have several. A hospital in another region is often the nearest one (above all in Central Bohemia around Prague), so never rank regions or hospitals by this share. The adult share also moves with a coding change that removed many E10 episodes over age 60. Episodes with no stated residence are left out."
    );
  }

  if (dataset === "t1d-ndr-adjunct-therapy") {
    caveats.push(
      "ADJUNCT THERAPY & T1D/T2D BOUNDARY: Tracks insulin-treated patients who initially started on pure insulin monotherapy (within 1 year of first NR-18-01 record, zero non-insulin drugs in/before first insulin year). Drug classes overlap (a patient can take metformin + SGLT2i in the same year) and include pre-2017 WHO ATC codes (A10BX04/07/10/09/11/12) and fixed combinations (A10BD*, A10AE5*). Because NR-18-01 lacks a clinical T1D/T2D split, ages 40-59 and 60+ also include insulin-initiated T2D; ages 0-19 and 20-39 provide the cleanest T1D adjunct-therapy signal."
    );
  }

  if (dataset === "t1d-ndr-device-persistence") {
    caveats.push(
      "A YEAR WITHOUT REIMBURSEMENT IS NOT PROOF OF STOPPING: without_device counts people whose insurer paid for no pump (or no CGM/FGM sensor) in that calendar year; some return in a later year and the register gives no reason. Only people with a register record in all three following years are counted, so deaths and departures are left out. Do not read the two pump periods as the effect of one cause. Ages 40+ also include some type 2 diabetes."
    );
  }

  if (dataset === "t1d-devices-monthly") {
    caveats.push(
      "TWO DISTINCT MONTHLY SCOPES (DO NOT SUM TOGETHER): source_scope='all_diagnoses_nr0430' covers all 7 insurers and all diagnoses across Group 05 (2021-2025; person_months is null), while source_scope='e10_nr0468' covers explicit E10 pumps and CGM only (2025-2026; person_months counts monthly insured-person sums, not annual unique people)."
    );
  }

  if (dataset.startsWith("t1d-device-prescribing-")) {
    caveats.push(
      "PERSON-MONTHS (NOT UNIQUE PATIENTS): NR-04-68 counts insured-person-months summed across months, providers, and VZP codes; use mean_monthly_persons for incomplete years. Region reflects prescribing provider (multi-region providers sit in 'multi') and cds_centre is matched at provider ICO level (2025-2026 only). In 20+ by site type, complementary SDC prevents deriving national CDS share."
    );
  }

  if (dataset === "t1d-pregnancy-hospitalizations-o24") {
    caveats.push(
      "PREGNANCY O24 SCOPE: Over 85% of O24 admissions are gestational diabetes (O24.4), NOT pre-existing insulin-dependent diabetes (O24.0, which covers T1D plus part of insulin-treated T2D); always filter by exact icd10_code. Rows count acute hospital episodes with primary O24 (not total births/pregnancies, usually billed under O80-O84); with_surgery_cases is a general surgery flag without procedure codes (in obstetrics typically operative delivery such as C-section, not verifiable from open data); share_of_year_pct is null across all years because rare O24 subcodes are SDC-suppressed."
    );
  }

  if (dataset.startsWith("t1d-hospitalizations-")) {
    caveats.push(
      "CODING SHIFT & EPISODE SCOPE: Rows count hospital episodes (by discharge year, not unique patients) across 3 admission types (urgent, planned, other/transfers; so 100% minus urgent is NOT planned). The decline after 2010 is concentrated in seniors 60+ and likely reflects E10->E11 recoding, not a 72% drop in T1D morbidity; the 2020-2021 break coincides with COVID-19 and the CZ-DRG transition, and open data do not show its cause; ages 40+ still include legacy T2D. In by-region, CZ099 hosp_per_1000_ndr is a cross-register artifact."
    );
  }

  if (dataset === "t1d-ndr-onset-adoption" || dataset === "t1d-ndr-onset-adoption-by-sex") {
    caveats.push(
      "ONSET METHODOLOGY & 2022 SPIKE: Uses a 3-year washout (2010-2012); late-year diagnoses (Oct-Dec) often start pump therapy in Y+1 (2025 Y+1 is right-censored null; pct_*_y1 uses observed_y1 denominator). Year 2022 (n = 754) likely includes children newly entering Czech public health insurance that year, but NDR records neither reason nor nationality so this cannot be verified from register data; never present 2022 as a pure jump in new diagnoses."
    );
  }

  if (dataset === "t1d-ndr-onset-by-age" || dataset === "t1d-ndr-onset-rates-by-age-sex") {
    caveats.push(
      "WASHOUT, DENOMINATOR & GDM SCOPE: Uses a 5-year washout (2010-2014) over 2015-2024; rates per 100,000 in t1d-ndr-onset-rates-by-age-sex divide annual counts by CZSO OBY02D July 1 mid-year Czech population for the exact year, 5-year age band, and sex (proxy incidence by therapy, not a lab-confirmed T1D registry). In women aged 20-39, new_patients_y0 is heavily inflated by transient gestational diabetes; use persistent_y0_y1 for chronic insulin-only onset."
    );
  }

  if (dataset === "t1d-ndr-transition") {
    caveats.push(
      "REPEATED MEASURES & PER-PROTOCOL SCOPE: Rows pool patient-years (2020-2024, same person appears up to 5 times; do not run naive independence tests). sensor_dropped_next_year_pct is a next year without a reimbursed sensor among patients remaining in NDR (per-protocol, not ITT; self-pay sensors are outside the data and causality is not shown); cross-sectional age gradients mix birth-cohort effects and newly diagnosed young adults."
    );
  }

  if (dataset === "t1d-ndr-transition-cohort") {
    caveats.push(
      "ITT DENOMINATOR: Transition cohort percentages use the fixed entry baseline cohort (intention-to-treat), not only patients remaining in NDR. Year-to-year jumps (e.g. 2018->2019) reflect the 2019 reimbursement expansion as well as ageing. Never infer deaths from care_gap."
    );
  }

  if (dataset === "t1d-ndr-age-sex-tech" || dataset === "t1d-ndr-pediatric-age-bands") {
    caveats.push(
      "AGE/TECH BOUNDARIES: Annual prevalence snapshots cannot be summed across years; pct_cgm + pct_fgm can exceed 100% when patients switch sensors within a year. Ages 40+ and especially 60+ contain heavy insulin-treated T2D contamination."
    );
  }

  if (columns.includes("with_pump_and_cgm") || columns.includes("with_pump_and_cgm_y0")) {
    caveats.push(
      "AID PROXY BIDIRECTIONAL BIAS: with_pump_and_cgm captures same-year pump + rtCGM vouchers only; it overcounts unconnected pairs and excludes any pump pairings with FGM-classified sensors (group 05.02.04.02, e.g., community open-source loops like AAPS; Act No. 288/2025 Sb. defines 05.02.04.02 without commercial pump integration, whereas approved commercial closed-loop systems in Czechia use 05.02.05.01 sensors such as FreeStyle Libre 3 Plus or Dexcom)."
    );
  }

  if (dataset === "t1d-procedures-e10") {
    caveats.push(
      "VZP PLUS SELECTION BIAS & BILLING SCOPE: HbA1c bands (13111-13114) and AI retinopathy codes (13117-13119) come from the voluntary VZP PLUS bonus program (selection-biased subset, not representative even of all VZP). Point-billed outpatient procedures have total_czk=null by design; code 09543 covers adults 18+ only."
    );
  }

  if (dataset === "t1d-procedures-by-specialty") {
    caveats.push(
      "SPECIALTY PROCEDURES SCOPE: max_unique_patients_single_code is only a lower bound on total specialty patients; specialty code 302 is pediatric neurology (not pediatric diabetology)."
    );
  }

  if (dataset === "t1d-patients-by-specialty") {
    caveats.push(
      "SPECIALTY CODING NOTES: Historical decline in adult diabetology (103) reflects E10->E11 recoding; psychology visits are often billed under F43/F54 and nutrition under specialty 103 rather than primary E10."
    );
  }

  if (dataset === "t1d-diabetes-types-overview") {
    caveats.push(
      "DO NOT SUM COLUMNS: Outpatient procedure counts (13022 omits some pediatric 31022 clinics and includes some legacy T2D under E10) cannot be summed across rows or mixed with hospitalizations; 2025 hospitalization columns are null because NRHOSP 2025 is not yet closed (structural null, not SDC)."
    );
  }

  if (dataset === "t1d-ndr-strict-insulin-only") {
    caveats.push(
      "LOOKBACK ARTIFACT: The decline from 63,222 (2010, prior_history_years=0) to 34,294 (2025, prior_history_years=15) is a therapy-history lookback artifact, NOT falling T1D prevalence. Use only the latest year as the strict cross-sectional T1D estimate (orientational span ~32k-42k covering cited estimates 33.2k-38.6k with reserve for adults outside the strict definition, not a statistical CI; excludes ~17.2% of pump users with prior oral antidiabetics/GLP-1)."
    );
  }

  if (dataset.startsWith("t1d-ndr-trends")) {
    caveats.push(
      "NDR TRENDS SCOPE: Annual period prevalence (>= 1 reimbursed voucher/year != continuous 365-day wear); 2019 marks a major CGM/FGM reimbursement expansion; with_cgm + with_fgm can exceed with_any_sensor; deaths_in_year is all-cause mortality only. youth_0_19 includes non-insulin coding artifacts (prefer youth_0_19_insulin_only); insulin_only_all includes 60+ T2D (Simpson paradox risk). Strict 2025 all-age T1D estimate is 34,294 vs. administrative E10 50.7k-66.4k."
    );
  }

  if (dataset === "t1d-regional-rates-esp2013" || dataset === "t1d-district-rates") {
    caveats.push(
      "POPULATION RATES & CI METHOD: Uses 95% Byar Poisson CIs for crude rates and 95% Fay-Feuer gamma CIs for ESP 2013 age-standardized rates (ASR). t1d-district-rates provides crude all-age rates only (confounded by district age structure and 60+ T2D). In 2025, hosp_e10_per_100k=null because NRHOSP 2025 is not yet closed; paediatric_clinics_per_100k_youth=0 reflects NRPZS specialty registration (CENDA centres often file under general paediatrics)."
    );
  } else if (WILSON_CI_TABLES.has(dataset)) {
    caveats.push(
      "NO RANKING & WILSON CI: Never rank districts or regions as best/worst. Small denominators carry wide 95% Wilson score CIs and families commute to regional centres."
    );
  } else if (dataset === "t1d-clinics-by-region" || dataset === "t1d-clinics-by-district") {
    caveats.push(
      "NRPZS VS CENDA: paediatric_diabetology_sites=0 reflects only standalone NRPZS specialty registration (28 sites nationally); regional hospitals in the CENDA pediatric network often file under general paediatrics or adult diabetology."
    );
  }

  if (methodologyNoteCs) caveats.push(methodologyNoteCs);
  caveats.push(
    "Statistical open data only: never provide medical diagnosis, insulin dosing advice, or product/clinic recommendations."
  );

  return caveats;
}

export type KnownDataGap = {
  id: string;
  topic: string;
  keywords: readonly string[];
  what_is_missing: string;
  what_is_available_instead: string;
};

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
      "Only voluntary VZP PLUS bonus-program HbA1c billing bands (codes 13111-13114 in t1d-procedures-e10, selection-biased subset not representative even of all VZP) and process indicators (CGM/pump adoption, DKA hospitalizations).",
  },
  {
    id: "waiting_times_capacity",
    topic: "Clinic waiting times, doctor FTE, and free patient capacity",
    keywords: [
      "waiting",
      "wait time",
      "cekaci",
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
      "Site counts by region/district (t1d-clinics-by-district), institutional site addresses (t1d-clinics-sites), and out-of-district device commuting shares (t1d-device-commuting-by-district).",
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
      "A manually verified reference snapshot exists in the repository at data/prevention-funds/2026.json; statutory device caps are in vzp-diabetes-devices.",
  },
  {
    id: "pharmacy_drug_copays",
    topic:
      "Pharmacy co-pays for prescription drugs (insulins, Baqsimi, GlucaGen) and retail street prices",
    keywords: [
      "doplatek v lekarne",
      "cena v lekarne",
      "street price",
      "scau",
      "doplatek za inzulin",
      "doplatek baqsimi",
    ],
    what_is_missing:
      "Prescription-drug co-pays (SUKL SCAU for insulins/Baqsimi/GlucaGen) and non-reimbursed retail pharmacy prices are NOT published in t1d-cz-data.",
    what_is_available_instead:
      "Statutory medical-device reimbursement ceilings and max co-pays (pumps, CGM/FGM sensors, strips, meters, pens) in vzp-diabetes-devices (t1d_search_vzp_devices).",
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
    topic: "Individual insulin dosing, glycemic targets, and best product/clinic recommendations",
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
      "best pump",
      "best sensor",
    ],
    what_is_missing:
      "Individual insulin dosing, clinical targets, and 'best' pump/sensor/clinic rankings are NOT medical data in public registers and this server strictly forbids medical advice or brand rankings.",
    what_is_available_instead:
      "Neutral VZP reimbursement terms (t1d_search_vzp_devices) and official institutional clinic directories (t1d_find_clinics).",
  },
];

/** Matches a normalized search query against documented Czech public-register data gaps. */
export function findKnownDataGaps(normalizedQuery: string): KnownDataGap[] {
  if (!normalizedQuery) return [];
  return KNOWN_DATA_GAPS.filter((gap) =>
    gap.keywords.some(
      (kw) =>
        matchesWordOrStem(normalizedQuery, kw) ||
        (normalizedQuery.length >= 4 && matchesWordOrStem(kw, normalizedQuery))
    )
  );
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
