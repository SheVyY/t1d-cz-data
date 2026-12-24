// Licensing and DCAT-AP-CZ helper builders split out of standards.ts to keep it under the SLOC cap.
// They are pure functions of a dataset name or its source IDs, so they have no other dependencies.
import { LICENSE_CC_BY_4, REPO_URL, type DatasetSpec } from "./schemas.ts";

export const VOLNY_PRISTUP_URI = "https://data.gov.cz/podmínky-užití/volný-přístup/";
export const SUKL_TERMS_URL = "https://opendata.sukl.gov.cz/podminky-uziti-otevrenych-dat";
export const DATA_LICENSE_SCOPE_URL = `${REPO_URL}/blob/main/data/LICENSE.md`;

export type CcByUzisMeta = { label: string; authorsCs: string; authorsEn: string };

export const CC_BY_UZIS_META: Record<string, CcByUzisMeta> = {
  "uzis-nr-18-01": {
    label: "NR-18-01",
    authorsCs: "Benešová K. a kol.",
    authorsEn: "Benešová K. et al.",
  },
  "uzis-nr-05-01": {
    label: "NR-05-01",
    authorsCs: "Davidová H. a kol.",
    authorsEn: "Davidová H. et al.",
  },
  "uzis-nr-04-40": {
    label: "NR-04-40",
    authorsCs: "Kyseľová A., Menšíková K. a kol.",
    authorsEn: "Kyseľová A., Menšíková K. et al.",
  },
  "uzis-nr-04-30": {
    label: "NR-04-30",
    authorsCs: "Vysoudil M. a kol.",
    authorsEn: "Vysoudil M. et al.",
  },
  "uzis-nr-23-01": {
    label: "NR-23-01",
    authorsCs: "Kyseľová A., Opatřilová K. a kol.",
    authorsEn: "Kyseľová A., Opatřilová K. et al.",
  },
  "uzis-nr-04-09": {
    label: "NR-04-09",
    authorsCs: "Kyseľová A., Opatřilová K. a kol.",
    authorsEn: "Kyseľová A., Opatřilová K. et al.",
  },
};

const CC_BY_UZIS_ORDER = [
  "uzis-nr-18-01",
  "uzis-nr-05-01",
  "uzis-nr-04-40",
  "uzis-nr-04-30",
  "uzis-nr-23-01",
  "uzis-nr-04-09",
] as const;

/** Returns every CC BY 4.0 UZIS source referenced by a dataset so multi-register tables credit all authors. */
export function findAllCcByUzisSources(sourceIds: readonly string[]): CcByUzisMeta[] {
  const matched: CcByUzisMeta[] = [];
  for (const id of CC_BY_UZIS_ORDER) {
    if (sourceIds.includes(id)) matched.push(CC_BY_UZIS_META[id]!);
  }
  return matched;
}

/** Returns combined CC BY 4.0 UZIS attribution metadata when one or more CC BY UZIS sources are present. */
export function findCcByUzisSource(sourceIds: readonly string[]): CcByUzisMeta | null {
  const all = findAllCcByUzisSources(sourceIds);
  if (all.length === 0) return null;
  if (all.length === 1) return all[0]!;
  return {
    label: all.map((m) => m.label).join(" + "),
    authorsCs: all.map((m) => `${m.authorsCs} (${m.label})`).join("; "),
    authorsEn: all.map((m) => `${m.authorsEn} (${m.label})`).join("; "),
  };
}

/** Returns the dataset's primary machine-readable license URI aligned with NKOD DCAT-AP-CZ (#127, #157, #178). */
export function datasetLicenseUri(sourceIds: readonly string[]): string {
  if (findAllCcByUzisSources(sourceIds).length > 0) return LICENSE_CC_BY_4;
  if (sourceIds.some((id) => id.startsWith("sukl-"))) return SUKL_TERMS_URL;
  return VOLNY_PRISTUP_URI;
}

export function dcatFrequency(name: string, sourceIds: string[]): string {
  if (name === "t1d-diabetes-types-overview" || name === "t1d-devices-monthly") {
    return "http://publications.europa.eu/resource/authority/frequency/QUARTERLY";
  }
  if (
    name === "t1d-procedures-by-specialty" ||
    name === "t1d-patients-by-specialty" ||
    name === "t1d-device-commuting-by-district" ||
    name === "t1d-deaths-underlying-cause" ||
    sourceIds.some(
      (id) =>
        id === "uzis-nr-18-01" ||
        id === "uzis-nr-05-01" ||
        id === "uzis-nr-04-40" ||
        id === "uzis-nr-04-30" ||
        id === "uzis-nr-23-01" ||
        id === "uzis-nr-04-09" ||
        id === "uzis-nr-04-28" ||
        id === "uzis-nr-04-38" ||
        id === "uzis-nr-04-78" ||
        id === "uzis-nr-04-79" ||
        id === "uzis-nr-04-46"
    )
  ) {
    return "http://publications.europa.eu/resource/authority/frequency/ANNUAL";
  }
  if (
    name === "vzp-diabetes-devices" ||
    name === "vzp-reimbursement-changelog" ||
    name.startsWith("sukl-") ||
    sourceIds.includes("uzis-nr-01-06") ||
    sourceIds.some((id) => id.startsWith("sukl-"))
  ) {
    return "http://publications.europa.eu/resource/authority/frequency/MONTHLY";
  }
  return "http://publications.europa.eu/resource/authority/frequency/QUARTERLY";
}

export function dcatTemporal(
  name: string,
  generatedAt: string,
  temporalStartOverride?: string,
  temporalEndOverride?: string
): { začátek: string; konec: string } {
  const today = generatedAt.slice(0, 10);
  if (temporalStartOverride && temporalEndOverride) {
    return { začátek: temporalStartOverride, konec: temporalEndOverride };
  }
  if (name === "t1d-hospitalizations-e10") {
    return {
      začátek: temporalStartOverride ?? "1994-01-01",
      konec: temporalEndOverride ?? "2024-12-31",
    };
  }
  if (name === "t1d-hospitalizations-by-region") {
    return {
      začátek: temporalStartOverride ?? "2010-01-01",
      konec: temporalEndOverride ?? "2024-12-31",
    };
  }
  if (name === "t1d-hospitalizations-by-age") {
    return {
      začátek: temporalStartOverride ?? "2015-01-01",
      konec: temporalEndOverride ?? "2024-12-31",
    };
  }
  if (
    name === "t1d-hospitalizations-e10-subcodes" ||
    name === "t1d-hospitalizations-intensive-care" ||
    name === "t1d-hospitalizations-length-of-stay" ||
    name === "t1d-pregnancy-hospitalizations-o24"
  ) {
    return {
      začátek: temporalStartOverride ?? "2010-01-01",
      konec: temporalEndOverride ?? "2025-12-31",
    };
  }
  if (name === "t1d-hospitalizations-commuting-by-region") {
    return {
      začátek: temporalStartOverride ?? "2011-01-01",
      konec: temporalEndOverride ?? "2025-12-31",
    };
  }
  if (name === "t1d-ndr-transition") {
    return {
      začátek: temporalStartOverride ?? "2020-01-01",
      konec: temporalEndOverride ?? "2025-12-31",
    };
  }
  if (name === "t1d-ndr-transition-cohort" || name === "t1d-ndr-age-sex-tech") {
    return {
      začátek: temporalStartOverride ?? "2018-01-01",
      konec: temporalEndOverride ?? "2025-12-31",
    };
  }
  if (
    name === "t1d-ndr-pediatric-age-bands" ||
    name === "t1d-ndr-adjunct-therapy" ||
    name === "t1d-ndr-mortality-smr"
  ) {
    return {
      začátek: temporalStartOverride ?? "2015-01-01",
      konec: temporalEndOverride ?? "2025-12-31",
    };
  }
  if (name === "t1d-deaths-underlying-cause") {
    return {
      začátek: temporalStartOverride ?? "2001-01-01",
      konec: temporalEndOverride ?? "2025-12-31",
    };
  }
  if (name === "t1d-ndr-device-persistence") {
    return {
      začátek: temporalStartOverride ?? "2013-01-01",
      konec: temporalEndOverride ?? "2025-12-31",
    };
  }
  if (name === "t1d-ndr-onset-by-age" || name === "t1d-ndr-onset-rates-by-age-sex") {
    return {
      začátek: temporalStartOverride ?? "2015-01-01",
      konec: temporalEndOverride ?? "2024-12-31",
    };
  }
  if (name === "t1d-ndr-onset-adoption" || name === "t1d-ndr-onset-adoption-by-sex") {
    return {
      začátek: temporalStartOverride ?? "2013-01-01",
      konec: temporalEndOverride ?? "2025-12-31",
    };
  }
  if (name === "t1d-ndr-by-district") {
    return {
      začátek: temporalStartOverride ?? "2025-01-01",
      konec: temporalEndOverride ?? "2025-12-31",
    };
  }
  if (name.startsWith("t1d-ndr-")) {
    return {
      začátek: temporalStartOverride ?? "2010-01-01",
      konec: temporalEndOverride ?? "2025-12-31",
    };
  }
  if (name === "t1d-procedures-e10" || name === "t1d-diabetes-types-overview") {
    return {
      začátek: temporalStartOverride ?? "2021-01-01",
      konec: temporalEndOverride ?? "2025-12-31",
    };
  }
  if (name === "t1d-devices-monthly" || name === "t1d-insulins-by-insurer") {
    return { začátek: temporalStartOverride ?? "2021-01-01", konec: temporalEndOverride ?? today };
  }
  if (name.startsWith("t1d-devices-") || name.startsWith("t1d-insulins-")) {
    return { začátek: temporalStartOverride ?? "2024-01-01", konec: temporalEndOverride ?? today };
  }
  if (name.startsWith("sukl-")) {
    return { začátek: temporalStartOverride ?? "2018-01-01", konec: temporalEndOverride ?? today };
  }
  return { začátek: temporalStartOverride ?? today, konec: temporalEndOverride ?? today };
}

// Per-dataset Czech DCAT-AP-CZ 2026-09-23 terms of use respecting Act No. 121/2000 Sb.,
// Act No. 106/1999 Sb. (§ 14c), GDPR, and DIA guidance:
// - NR-05-01 (NZIP CC BY 4.0): numeric statistics are not copyrightable works under sec. 2(6) AZ;
//   CC BY 4.0 applies to the authorial database/compilation (`databáze_jako_autorské_dílo`) with
//   full author attribution (`autor_databáze`).
// - `t1d-clinics-sites`: institutional care-site directory from NRPZS; declares `obsahuje-osobní-údaje/`
//   under GDPR Art. 6(1)(f) & CJEU Schecke because some Czech legal-entity names include a founder's surname.
export function dcatTermsOfUse(name: string, sourceIds: string[]): Record<string, unknown> {
  const osobniUdaje =
    name === "t1d-clinics-sites"
      ? "https://data.gov.cz/podmínky-užití/obsahuje-osobní-údaje/"
      : "https://data.gov.cz/podmínky-užití/neobsahuje-osobní-údaje/";

  const ccByList = findAllCcByUzisSources(sourceIds);
  if (ccByList.length > 0) {
    const isMixedTypes = name === "t1d-diabetes-types-overview";
    const isMixedClinics = name === "t1d-clinics-by-region";
    const authorsCs = ccByList
      .map((m) => `${m.authorsCs} (ÚZIS ČR, ${m.label}, ISSN 2695-0340)`)
      .join(" + ");
    const authorsEn = ccByList
      .map((m) => `${m.authorsEn} (UZIS CR, ${m.label}, ISSN 2695-0340)`)
      .join(" + ");
    return {
      typ: "Specifikace podmínek užití",
      autorské_dílo: "https://data.gov.cz/podmínky-užití/neobsahuje-autorská-díla/",
      databáze_jako_autorské_dílo: LICENSE_CC_BY_4,
      autor_databáze: {
        cs: isMixedTypes
          ? `${authorsCs} + ÚZIS ČR (NR-04-77 volný přístup); kompilace Sebastian Hozák (t1d-cz-data)`
          : isMixedClinics
            ? `${authorsCs} + ÚZIS ČR (NR-01-06 volný přístup); kompilace Sebastian Hozák (t1d-cz-data)`
            : `${authorsCs}; zpracování Sebastian Hozák (t1d-cz-data)`,
        en: isMixedTypes
          ? `${authorsEn} + UZIS CR (NR-04-77 open access); compilation Sebastian Hozák (t1d-cz-data)`
          : isMixedClinics
            ? `${authorsEn} + UZIS CR (NR-01-06 open access); compilation Sebastian Hozák (t1d-cz-data)`
            : `${authorsEn}; processing Sebastian Hozák (t1d-cz-data)`,
      },
      databáze_chráněná_zvláštními_právy:
        "https://data.gov.cz/podmínky-užití/není-chráněna-zvláštním-právem-pořizovatele-databáze/",
      osobní_údaje: osobniUdaje,
    };
  }
  return {
    typ: "Specifikace podmínek užití",
    autorské_dílo: "https://data.gov.cz/podmínky-užití/neobsahuje-autorská-díla/",
    databáze_jako_autorské_dílo:
      "https://data.gov.cz/podmínky-užití/není-autorskoprávně-chráněnou-databází/",
    databáze_chráněná_zvláštními_právy:
      "https://data.gov.cz/podmínky-užití/není-chráněna-zvláštním-právem-pořizovatele-databáze/",
    osobní_údaje: osobniUdaje,
  };
}

export function dcatKeywords(name: string, sourceIds: string[]): { cs: string[]; en: string[] } {
  const cs = new Set<string>(["diabetes 1. typu", "otevřená data"]);
  const en = new Set<string>(["type 1 diabetes", "Czechia", "open health data"]);
  const hasUzis = sourceIds.some((id) => id.startsWith("uzis-"));
  const hasCsu = sourceIds.some((id) => id.startsWith("csu-"));
  const hasVzp = sourceIds.some((id) => id.startsWith("vzp-"));
  const hasSukl = sourceIds.some((id) => id.startsWith("sukl-"));
  if (hasUzis) {
    cs.add("ÚZIS");
    en.add("UZIS");
  }
  if (hasCsu) {
    cs.add("ČSÚ");
    en.add("CZSO");
  }
  if (hasVzp) {
    cs.add("VZP");
    en.add("VZP");
  }
  if (hasSukl) {
    cs.add("SÚKL");
    cs.add("eRecept");
    en.add("SUKL");
    en.add("eRecept");
  }
  if (
    name.includes("-e10") ||
    name === "t1d-diabetes-types-overview" ||
    name === "t1d-deaths-underlying-cause" ||
    name.startsWith("t1d-hospitalizations-")
  ) {
    cs.add("MKN-10 E10");
    en.add("ICD-10 E10");
  }
  if (name === "t1d-deaths-underlying-cause") {
    cs.add("příčiny smrti");
    en.add("causes of death");
  }
  if (name.startsWith("t1d-ndr-")) {
    cs.add("NDR");
    cs.add("CGM");
    en.add("CGM");
    en.add("insulin pump");
  }
  if (name.startsWith("t1d-clinics-")) {
    cs.add("NRPZS");
    cs.add("diabetologie");
    en.add("diabetology clinics");
  }
  if (name === "vzp-diabetes-devices") {
    cs.add("zdravotnické prostředky");
    cs.add("úhrady");
    en.add("medical device reimbursement");
  }
  return { cs: [...cs], en: [...en] };
}

export function dcatEnglishDescription(spec: DatasetSpec, pubEn: string): string {
  return spec.descriptionEn + " (Open data derived from " + pubEn + ".)";
}

function joinNatural(items: string[], conj: string): string {
  if (items.length <= 1) return items[0] ?? "";
  if (items.length === 2) return `${items[0]} ${conj} ${items[1]}`;
  return `${items.slice(0, -1).join(", ")} ${conj} ${items[items.length - 1]}`;
}

export function publisherSummary(sourceIds: readonly string[]): { cs: string; en: string } {
  const pairs: Array<[string, string, string]> = [
    ["uzis-", "ÚZIS ČR", "UZIS CR"],
    ["csu-", "ČSÚ", "CZSO"],
    ["vzp-", "VZP ČR", "VZP CR"],
    ["sukl-", "SÚKL", "SUKL"],
  ];
  const matched = pairs.filter(([prefix]) => sourceIds.some((id) => id.startsWith(prefix)));
  return {
    cs:
      joinNatural(
        matched.map(([, cs]) => cs),
        "a"
      ) || "ÚZIS ČR",
    en:
      joinNatural(
        matched.map(([, , en]) => en),
        "and"
      ) || "UZIS CR",
  };
}
