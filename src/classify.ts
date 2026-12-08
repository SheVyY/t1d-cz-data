// Deterministic domain classifiers for ICD-10 E10 (type 1 diabetes), VZP Group 05 medical devices
// (anchored to official 4-level VZP UHS reimbursement codes), and ATC A10A / H04AA01 groups.

export type DeviceCategory =
  | "cgm_sensor"
  | "cgm_transmitter_receiver"
  | "cgm_signal_code"
  | "insulin_pump"
  | "pump_consumables"
  | "test_strips"
  | "glucometer"
  | "pens_needles_lancets"
  | "non_diabetes_infusion"
  | "non_group05_e10"
  | "other_diabetes";

export const DEVICE_CATEGORY_LABELS_CS: Record<DeviceCategory, string> = {
  cgm_sensor: "CGM / FGM senzory glukózy",
  cgm_transmitter_receiver: "Vysílače a přijímače CGM",
  cgm_signal_code: "Signální kódy schválení CGM / FGM",
  insulin_pump: "Inzulinové pumpy (včetně náplasťových)",
  pump_consumables: "Infuzní sety, kanyly a zásobníky k inzulinovým pumpám",
  test_strips: "Diagnostické proužky (glukóza / ketony)",
  glucometer: "Glukometry",
  pens_needles_lancets: "Inzulinová pera, jehly, stříkačky a lancety",
  non_diabetes_infusion: "Neinzulinové infuzní pumpy a sety (CADD / imunoglobuliny)",
  non_group05_e10: "Prostředky mimo sk. 05 vykázané s E10 (např. ortopedická obuv)",
  other_diabetes: "Ostatní diabetologické pomůcky (sk. 05)",
};

export type InsulinGroup =
  | "fast_bolus"
  | "intermediate"
  | "premix"
  | "long_basal"
  | "basal_glp1_combo"
  | "inhaled"
  | "glucagon"
  | "other_insulin";

export const INSULIN_GROUP_LABELS_CS: Record<InsulinGroup, string> = {
  fast_bolus: "Rychle působící inzuliny (A10AB)",
  intermediate: "Střednědobě působící inzuliny (A10AC)",
  premix: "Kombinované / premixované inzuliny (A10AD)",
  long_basal: "Dlouhodobě působící / bazální inzuliny (A10AE)",
  basal_glp1_combo: "Fixní kombinace bazální inzulin + GLP-1 RA (A10AE5*, primárně T2D)",
  inhaled: "Inhalační inzuliny (A10AF)",
  glucagon: "Glukagon (H04AA01)",
  other_insulin: "Ostatní inzuliny (A10A)",
};

export type InsulinProductClass =
  | "glucagon_nasal"
  | "glucagon_injectable"
  | "ultrarapid_bolus"
  | "standard_rapid_bolus"
  | "second_gen_basal"
  | "first_gen_basal"
  | "human_or_premix"
  | "basal_glp1_combo";

export const INSULIN_PRODUCT_CLASS_LABELS_CS: Record<InsulinProductClass, string> = {
  glucagon_nasal: "Nosní záchranný glukagon (Baqsimi, H04AA01)",
  glucagon_injectable: "Injekční záchranný glukagon (GlucaGen HypoKit aj., H04AA01)",
  ultrarapid_bolus: "Ultra-rychlá prandiální analoga 2. generace (Fiasp, Lyumjev)",
  standard_rapid_bolus: "Standardní rychlá prandiální analoga (NovoRapid, Humalog, Apidra aj.)",
  second_gen_basal: "Bazální analoga 2. generace (Toujeo U300, Tresiba, Awiqli)",
  first_gen_basal: "Bazální analoga 1. generace (Lantus, Abasaglar, Levemir, Semglee)",
  human_or_premix: "Humánní a premixované inzuliny (A10AB01, A10AC, A10AD)",
  basal_glp1_combo: "Fixní kombinace bazální inzulin + GLP-1 RA (Xultophy, Suliqua, primárně T2D)",
};

/** Classifies an ATC A10A / H04AA01 product into clinical product classes for age-stratified analysis (#87). */
export function classifyInsulinProductClass(
  atc: string,
  medicineName: string
): InsulinProductClass {
  const code = atc.trim().toUpperCase();
  const name = normalizeText(medicineName);
  if (code.startsWith("H04AA01")) {
    return name.includes("baqsimi") ? "glucagon_nasal" : "glucagon_injectable";
  }
  if (code.startsWith("A10AE5")) return "basal_glp1_combo";
  if (name.includes("fiasp") || name.includes("lyumjev")) return "ultrarapid_bolus";
  if (code === "A10AB04" || code === "A10AB05" || code === "A10AB06") return "standard_rapid_bolus";
  if (
    name.includes("toujeo") ||
    name.includes("tresiba") ||
    name.includes("awiqli") ||
    code === "A10AE06" ||
    code === "A10AE07"
  ) {
    return "second_gen_basal";
  }
  if (code.startsWith("A10AE")) return "first_gen_basal";
  return "human_or_premix";
}

// Official WHO ATC / SUKL Czech active substance names for insulins (A10A) and glucagon (H04AA01).
export const ATC_SUBSTANCE_LABELS_CS: Record<string, string> = {
  A10AB01: "inzulin humánní (rychle působící)",
  A10AB04: "inzulin lispro",
  A10AB05: "inzulin aspart",
  A10AB06: "inzulin glulisin",
  A10AC01: "inzulin humánní (střednědobý NPH)",
  A10AD01: "inzulin humánní (kombinovaný / premix)",
  A10AD04: "inzulin lispro (kombinovaný / premix)",
  A10AD05: "inzulin aspart (kombinovaný / premix)",
  A10AD06: "inzulin degludek + aspart",
  A10AE04: "inzulin glargin",
  A10AE05: "inzulin detemir",
  A10AE06: "inzulin degludek",
  A10AE07: "inzulin ikodek",
  A10AE54: "inzulin glargin + lixisenatid (T2D kombinace)",
  A10AE56: "inzulin degludek + liraglutid (T2D kombinace)",
  A10AF01: "inzulin humánní (inhalační)",
  H04AA01: "glukagon",
};

export function insulinSubstanceName(atc: string | null | undefined): string {
  const clean = (atc ?? "").trim().toUpperCase();
  return ATC_SUBSTANCE_LABELS_CS[clean] ?? INSULIN_GROUP_LABELS_CS[classifyInsulinAtc(clean)];
}

// Human-readable brand/manufacturer labels for opaque 3-character VZP VYR codes
// in Group 05 (falls back to Czech distributor OHL or raw code when unlisted).
export const VZP_MANUFACTURER_LABELS: Record<string, string> = {
  ADC: "Abbott",
  FAC: "Abbott",
  OWM: "Abbott",
  DXM: "Dexcom",
  MNM: "Medtronic",
  A14: "Medtrum",
  A10: "Infinovo (Glunovo)",
  A51: "POCTech",
  B34: "Sibionics",
  B36: "Sinocare",
  B43: "Syai Health",
  B91: "Syai Health",
  B62: "i-SENS (CareSens)",
  B72: "Hippo (LEIBI MEDICAL)",
  B54: "ICU Medical (CADD)",
  C04: "Instara",
  YPM: "Ypsomed",
  C13: "Ypsomed",
  DIS: "Roche (Accu-Chek)",
  TDA: "Tandem Diabetes Care",
  SOO: "SOOIL (DANA)",
  SDI: "SD Biosensor",
  NOO: "Novo Nordisk",
  ACE: "Ascensia (Contour)",
  FCS: "ForaCare",
  TDC: "TaiDoc",
  BD: "Becton Dickinson",
  B76: "embecta",
  BBM: "B. Braun",
  LIL: "Eli Lilly",
  "S-A": "Sanofi",
  HMR: "Sanofi",
  "905": "LifeScan",
  "934": "LifeScan",
  "987": "VivaChek",
  "991": "Erba Lachema",
  A07: "Bioland",
  B28: "Sejoy",
  BNM: "Bionime (Rightest)",
  HTL: "HTL-STREFA",
  IF: "Infopia (GlucoLab)",
  UNM: "ConvaTec / Unomedical",
  MTR: "MedTrust (Wellion)",
  ALM: "GlucoPharma",
  ARK: "Arkray",
  BAX: "Baxter / Shire",
};

/** Detects Czech/international academic titles denoting a natural-person supplier in VZP OHL. */
export const ACADEMIC_TITLE_RE =
  /\b(MUDr|MDDr|MVDr|RNDr|PhDr|JUDr|PharmDr|Ing|Mgr|Bc|Ph\.?D|CSc|DrSc|prof|doc)\b\.?/i;

const CORPORATE_FORM_RE =
  /\b(s\.?\s*r\.?\s*o\.?|a\.?\s*s\.?|spol\.|gmbh|ag|inc\.?|ltd\.?|llc|corp\.?|v\.?\s*o\.?\s*s\.?|k\.?\s*s\.?|z\.?\s*s\.?|b\.?\s*v\.?|n\.?\s*v\.?|s\.?\s*a\.?|s\.?\s*p\.?\s*a\.?|co\.|s\.?\s*r\.?\s*l\.?|k\.?\s*g\.?|o\.?\s*p\.?\s*s\.?|sp\.?\s*z\s*o\.?\s*o\.?|ab|oy|aps|nv|plc|sarl|sas|bv|medical|pharma|health|biotech|diagnostics|care|medica|ortoped|optik|protetik|distrib|system|group|czech|bohemia)\b/i;

const KNOWN_NON_CORPORATE_BRANDS = new Set([
  "Novo Nordisk",
  "Eli Lilly",
  "B. Braun",
  "Becton Dickinson",
  "Owen Mumford",
  "SD Biosensor",
  "Syai Health",
  "Erba Lachema",
  "Medtronic",
  "Abbott",
  "Dexcom",
  "Roche",
  "Sanofi",
  "Ypsomed",
  "Ascensia",
  "Medtrum",
  "Sinocare",
  "Sibionics",
  "ForaCare",
  "TaiDoc",
  "LifeScan",
  "ConvaTec",
  "Baxter",
  "Arkray",
  "Bioland",
  "Bionime",
  "Infopia",
  "GlucoPharma",
  "VivaChek",
  "Infinovo",
  "POCTech",
  "Instara",
  "i-SENS",
]);

const UNTITLED_PERSON_NAME_RE =
  /^[A-ZÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ][a-záčďéěíňóřšťúůýž]+(?:\s+[A-ZÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ][a-záčďéěíňóřšťúůýž]+){1,2}$/;

/** Returns true when a VZP distributor string identifies an individual natural person (titled or untitled OSVČ) rather than a legal entity (#127). */
export function isNaturalPersonSupplier(name: string): boolean {
  const s = name.trim();
  if (!s || CORPORATE_FORM_RE.test(s) || KNOWN_NON_CORPORATE_BRANDS.has(s)) return false;
  return ACADEMIC_TITLE_RE.test(s);
}

/**
 * Stricter OSVČ supplier check for VZP `OHL`/`manufacturer` columns only:
 * flags 2-to-3-word capitalized personal names lacking any corporate legal form or known brand match.
 */
export function isUntitledNaturalPersonSupplier(name: string): boolean {
  const s = name.trim();
  if (!s || CORPORATE_FORM_RE.test(s) || KNOWN_NON_CORPORATE_BRANDS.has(s)) return false;
  return ACADEMIC_TITLE_RE.test(s) || UNTITLED_PERSON_NAME_RE.test(s);
}

export function vzpManufacturerName(vyrCode: string, distributor = ""): string {
  const code = vyrCode.trim().toUpperCase();
  if (code && VZP_MANUFACTURER_LABELS[code]) return VZP_MANUFACTURER_LABELS[code]!;
  const dist = distributor.trim();
  if (dist && dist !== "999" && !isUntitledNaturalPersonSupplier(dist)) return dist;
  return code === "999" ? "" : code;
}

export function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

export function isValidIcd10(code: string | null | undefined): boolean {
  if (!code) return false;
  return /^[A-Z]\d{2}/.test(code.trim().toUpperCase());
}

// Matches ICD-10 type 1 diabetes codes: E10, E10.0..E10.9, E100..E109. Never matches E11..E14.
export function isE10Diagnosis(code: string | null | undefined): boolean {
  if (!code) return false;
  const clean = code.trim().toUpperCase();
  return /^E10($|\.|[0-9])/.test(clean);
}

export function isT1dMedicineAtc(atc: string | null | undefined): boolean {
  if (!atc) return false;
  const clean = atc.trim().toUpperCase();
  return clean.startsWith("A10A") || clean.startsWith("H04AA01");
}

export function classifyInsulinAtc(atc: string | null | undefined): InsulinGroup {
  const clean = (atc ?? "").trim().toUpperCase();
  if (clean.startsWith("H04AA01")) return "glucagon";
  if (clean.startsWith("A10AB")) return "fast_bolus";
  if (clean.startsWith("A10AC")) return "intermediate";
  if (clean.startsWith("A10AD")) return "premix";
  if (clean.startsWith("A10AE5")) return "basal_glp1_combo";
  if (clean.startsWith("A10AE")) return "long_basal";
  if (clean.startsWith("A10AF")) return "inhaled";
  return "other_insulin";
}

export function normalizeVzpCode(raw: string | number | null | undefined): string {
  const digits = String(raw ?? "").replace(/\D/g, "");
  if (!digits) return "";
  return digits.padStart(7, "0");
}

const TRANSMITTER_RE =
  /\b(vysilac|transmitter|prijimac|receiver|cteck|reader|guardian\s*link|minilink)/;
const SENSOR_WORD_RE = /\b(senzor|sensor)/;

// Non-diabetes Group 05 UHS subgroups under Act No. 288/2025 Sb.:
// 05.03.05.08-09 (CADD/IgG cassettes & extension sets) and 05.03.05.10-12 (PAH needles/syringes).
const NON_DIABETES_INFUSION_UHS = new Set([
  "05.03.05.08",
  "05.03.05.09",
  "05.03.05.10",
  "05.03.05.11",
  "05.03.05.12",
]);

// Official VZP Group 05 classifier: prefers exact 4-level UHS reimbursement codes first,
// then falls back to text rules when classifying unmapped UZIS device descriptions.
export function classifyDiabetesDevice(text: string, uhs = "", supplement = ""): DeviceCategory {
  const nameNorm = normalizeText(text);
  const suppNorm = normalizeText(supplement);
  const s = suppNorm ? `${nameNorm} ${suppNorm}` : nameNorm;
  const u = uhs.trim();

  // 1. Official VZP UHS reimbursement sub-groups (zero brand-name collisions).
  if (u.startsWith("05.03.04") || NON_DIABETES_INFUSION_UHS.has(u)) {
    return "non_diabetes_infusion";
  }
  if (u.startsWith("05.01.01") || u.startsWith("05.01.02")) return "pens_needles_lancets";
  if (u.startsWith("05.02.01")) return "glucometer";
  if (u.startsWith("05.02.02") || u.startsWith("05.02.03")) return "test_strips";
  if (u.startsWith("05.02.04") || u.startsWith("05.02.05")) {
    if (/\b(signalni\s*kod|lim\s+cgm)/.test(s)) return "cgm_signal_code";
    // Decide primarily from the item's own name so sensors whose supplement mentions
    // "pro přijímač ..." or "pro vysílač ..." (e.g. FreeStyle Libre 2, S9 CGM, A8 Nano)
    // are never misclassified as transmitters/receivers.
    if (TRANSMITTER_RE.test(nameNorm)) return "cgm_transmitter_receiver";
    if (SENSOR_WORD_RE.test(nameNorm)) return "cgm_sensor";
    if (suppNorm) {
      if (/^(senzor|sensor)/.test(suppNorm)) return "cgm_sensor";
      const suppWithoutCompat = suppNorm.replace(/\bpro\s+(vysilac|prijimac|cteck)\w*/g, "");
      if (TRANSMITTER_RE.test(suppWithoutCompat)) return "cgm_transmitter_receiver";
    }
    return "cgm_sensor";
  }
  if (u.startsWith("05.03.01") || u.startsWith("05.03.02") || u === "05.03.05.02") {
    return "pens_needles_lancets";
  }
  if (u.startsWith("05.03.03")) {
    // Historical patch-pump reservoir kits (e.g. 5012329 Medtrum A7+ reservoir) carried 05.03.03.04
    // in 2024-2025 VZP catalogues; keep consumables out of insulin_pump counts.
    if (/\b(zasobnik|reservoir|kanyl|infuzni\s*set)/.test(nameNorm)) {
      return "pump_consumables";
    }
    return "insulin_pump";
  }
  if (u === "05.03.05.04" || u === "05.03.05.05" || u === "05.03.05.06" || u === "05.03.05.07") {
    return "pump_consumables";
  }

  // 2. Fallback text classification (ordered carefully: needles/strips before brand names;
  // omit trailing `\b` on inflected Czech stems so plural/declined names match cleanly, #140).
  if (/\b(imunoglobulin|cadd\s*solis|kazetov.*cadd)/.test(s)) {
    return "non_diabetes_infusion";
  }
  if (/\b(signalni\s*kod|lim\s+cgm)/.test(s)) return "cgm_signal_code";
  if (
    /\b(jehl|needle|lancet|odberov|strikack|pero\b|pera\b|pen\b|novofine|medfine)/.test(s) ||
    (/\baplikator/.test(s) && !/\b(senzor|sensor|cgm\b|fgm\b)/.test(s))
  ) {
    return "pens_needles_lancets";
  }
  if (/\b(prouzk|prouzek|strip|keton|testovaci\s*prouz)/.test(s)) {
    return "test_strips";
  }
  if (
    /\b(infuzni\s*set|kanyl|zasobnik|reservoir|cartridge|hadick|quick-?set|mio\b|autosoft|trustee|varisoft|orbit|inset|medtrum\s*patch|(?:omnipod|patch|injekcni)\s*pod\b)/.test(
      s
    )
  ) {
    return "pump_consumables";
  }
  // Check insulin pumps BEFORE CGM keywords so pumps whose supplement mentions CGM
  // connectivity (e.g. MiniMed 640G code 0142754 without UHS) are never misclassified as sensors,
  // while excluding sensor/transmitter products under shared brand names (Medtrum/MiniMed).
  if (
    /\b(pump|minimed|t:?slim|ypsopump|dana\s*i|accu-?chek\s*(insight|solo|spirit)|medtrum|omnipod|equil)/.test(
      nameNorm
    ) &&
    !SENSOR_WORD_RE.test(nameNorm) &&
    !TRANSMITTER_RE.test(nameNorm)
  ) {
    return "insulin_pump";
  }
  if (TRANSMITTER_RE.test(nameNorm)) {
    return "cgm_transmitter_receiver";
  }
  if (
    /\b(senzor|sensor|dexcom|freestyle\s*libre|libre\s*[23]|guardian\s*(sensor|4)|simplera|enlite|sibionics|aidex|caremed|eversense|glunovo|sinocare|cgm\b|fgm\b)/.test(
      s
    )
  ) {
    return "cgm_sensor";
  }
  if (
    /\b(pump|minimed|t:?slim|ypsopump|dana\s*i|accu-?chek\s*(insight|solo|spirit)|medtrum|omnipod|equil)/.test(
      s
    )
  ) {
    return "insulin_pump";
  }
  if (/\b(glukometr|glucometer)/.test(s)) return "glucometer";

  return "other_diabetes";
}
