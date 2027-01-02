// EU DCAT-AP 3.0 + HealthDCAT-AP companion catalog builder aligned with EHDS Regulation (EU) 2025/327
// (`data/catalog.healthdcat-ap.jsonld`), split out of src/standards.ts to stay compact and modular.
import { DATA_CONTACT_MAILTO, DATA_PORTAL_URL, DATA_VERSION } from "./portal-constants.ts";
import type { DatasetSpec } from "./schemas.ts";
import {
  datasetLicenseUri,
  dcatEnglishDescription,
  dcatFrequency,
  dcatTemporal,
  publisherSummary,
} from "./standards-dcat-parts.ts";

const DATA_BASE = `${DATA_PORTAL_URL}/data`;
const PUBLISHER_IRI = `${DATA_BASE}/publisher.jsonld#agent`;
const HEALTH_CATEGORY_BASE =
  "https://hdeu-dcat.data.health.europa.eu/resource/authority/healthcategories";
const CODING_SYSTEM_NAL_BASE =
  "https://hdeu-dcat.data.health.europa.eu/resource/authority/coding-system";

export type HealthCategoryCode = "PHDR" | "HRAD" | "RMMD" | "MRMR" | "NRPE";

export type HealthDcatEntry = {
  spec: DatasetSpec;
  csvBytes: number;
  csvSha256: string;
  parquetBytes: number;
  parquetSha256?: string;
  jsonBytes?: number;
  jsonSha256?: string;
  rowCount?: number;
  sourceUrls: string[];
  temporalStart?: string;
  temporalEnd?: string;
  minAge?: number;
  maxAge?: number;
};

// Six pre-aggregated UZIS NR-04-82 / NR-04-80 pass-through tables retain upstream 1-4 cell counts.
const UPSTREAM_PASS_THROUGH_TABLES = new Set([
  "t1d-devices-e10",
  "t1d-devices-quarterly",
  "t1d-devices-by-age",
  "t1d-insulins-e10",
  "t1d-insulins-by-age",
  "t1d-insulins-products-by-age",
]);

const NON_PATIENT_CATALOG_TABLES = new Set([
  "vzp-diabetes-devices",
  "vzp-reimbursement-changelog",
  "t1d-clinics-by-region",
  "t1d-clinics-by-district",
  "t1d-clinics-by-municipality",
  "t1d-cds-networks-by-region",
]);

// Counts of everyone with diabetes: the source view has no E10 filter, so it is not type 1 only.
const ALL_DIABETES_TABLES = new Set([
  "t1d-devices-monthly", // one of its two series is E10 only
  "t1d-devices-by-age",
  "t1d-devices-quarterly",
  "t1d-devices-by-insurer",
  "t1d-device-commuting-by-district",
  "t1d-insulins-by-age",
  "t1d-insulins-products-by-age",
  "t1d-insulins-by-insurer",
  "sukl-insulin-dispensing-by-region",
  "sukl-glucagon-dispensing-by-region",
]);

const NDR_WITHOUT_VZP_DEVICE_FLAGS = new Set([
  "t1d-ndr-strict-insulin-only",
  "t1d-ndr-mortality-smr",
  "t1d-ndr-adjunct-therapy",
  "t1d-ndr-onset-rates-by-age-sex",
]);

/** Maps each dataset to official EHDS Art. 51 Health Categories NAL concept URIs. */
export function healthCategoriesForDataset(spec: DatasetSpec): string[] {
  const n = spec.name;
  let codes: HealthCategoryCode[];
  if (n.startsWith("vzp-")) {
    codes = ["RMMD"];
  } else if (n.startsWith("t1d-clinics-") || n === "t1d-cds-networks-by-region") {
    codes = ["NRPE"];
  } else if (
    n === "t1d-devices-by-insurer" ||
    n === "t1d-insulins-by-insurer" ||
    n === "t1d-devices-monthly" ||
    n === "t1d-device-commuting-by-district" ||
    n.startsWith("t1d-device-prescribing-")
  ) {
    codes = ["HRAD", "NRPE"];
  } else if (n.startsWith("sukl-")) {
    codes = ["HRAD", "RMMD"];
  } else if (n === "t1d-ndr-mortality-smr" || n === "t1d-deaths-underlying-cause") {
    codes = ["PHDR", "MRMR"];
  } else if (n === "t1d-diabetes-types-overview") {
    codes = ["PHDR", "HRAD"];
  } else if (n === "t1d-regional-rates-esp2013" || n === "t1d-district-rates") {
    codes = ["PHDR", "NRPE"];
  } else if (
    n.startsWith("t1d-devices-") ||
    n.startsWith("t1d-insulins-") ||
    n.startsWith("t1d-procedures-") ||
    n === "t1d-patients-by-specialty" ||
    n === "t1d-hospitalizations-e10-subcodes" ||
    n === "t1d-hospitalizations-length-of-stay" ||
    n === "t1d-hospitalizations-commuting-by-region" ||
    n === "t1d-pregnancy-hospitalizations-o24"
  ) {
    codes = ["HRAD"];
  } else {
    codes = ["PHDR"];
  }
  return codes.map((c) => `${HEALTH_CATEGORY_BASE}/${c}`);
}

export function healthThemeForDataset(name: string): string {
  if (name === "t1d-pregnancy-hospitalizations-o24") {
    return "Diabetes Mellitus in Pregnancy (ICD-10 O24)";
  }
  if (name === "t1d-diabetes-types-overview") {
    return "Diabetes Mellitus (ICD-10 E10-E14, O24, P70)";
  }
  if (ALL_DIABETES_TABLES.has(name)) return "Diabetes Mellitus (all types)";
  return "Type 1 Diabetes Mellitus (ICD-10 E10)";
}

/** Returns explicit cohort age bounds (xsd:nonNegativeInteger) where truthfully defined. */
export function typicalAgeBoundsForDataset(
  name: string,
  observed?: { minAge?: number; maxAge?: number }
): { min: number; max?: number } | null {
  if (
    NON_PATIENT_CATALOG_TABLES.has(name) ||
    name === "t1d-clinics-sites" ||
    name === "t1d-pregnancy-hospitalizations-o24"
  ) {
    return null;
  }
  if (
    name === "t1d-ndr-pediatric-age-bands" ||
    name === "t1d-ndr-onset-adoption" ||
    name === "t1d-ndr-onset-adoption-by-sex"
  ) {
    return { min: 0, max: 19 };
  }
  if (name === "t1d-ndr-transition") {
    return { min: observed?.minAge ?? 14, max: observed?.maxAge ?? 25 };
  }
  if (name === "t1d-ndr-transition-cohort") {
    return { min: observed?.minAge ?? 14, max: observed?.maxAge ?? 23 };
  }
  if (name === "t1d-ndr-onset-by-age" || name === "t1d-ndr-onset-rates-by-age-sex") {
    return { min: 0, max: 59 };
  }
  return { min: 0 };
}

export function populationCoverageForDataset(
  spec: DatasetSpec
): Array<{ "@language": "en" | "cs"; "@value": string }> {
  const n = spec.name;
  if (n.startsWith("vzp-")) {
    return [
      {
        "@language": "en",
        "@value":
          "National Czech statutory health insurance medical-device reimbursement catalog (Group 05, ~10.9M insured residents).",
      },
      {
        "@language": "cs",
        "@value":
          "Celostátní úhradový katalog zdravotnických prostředků skupiny 05 v ČR (~10,9 mil. pojištěnců ve veřejném zdravotním pojištění).",
      },
    ];
  }
  if (n.startsWith("t1d-clinics-") || n === "t1d-cds-networks-by-region") {
    return [
      {
        "@language": "en",
        "@value":
          "Registered adult and pediatric diabetology care sites across Czechia (14 NUTS-3 regions, 77 LAU-1 districts).",
      },
      {
        "@language": "cs",
        "@value":
          "Registrovaná pracoviště diabetologie a dětské diabetologie v České republice (14 krajů NUTS-3, 77 okresů LAU-1).",
      },
    ];
  }
  if (
    n === "t1d-ndr-pediatric-age-bands" ||
    n === "t1d-ndr-onset-adoption" ||
    n === "t1d-ndr-onset-adoption-by-sex"
  ) {
    return [
      {
        "@language": "en",
        "@value":
          "Children and adolescents aged 0-19 years in the Czech National Diabetes Register (NR-18-01), insulin-only cohort.",
      },
      {
        "@language": "cs",
        "@value":
          "Děti a dospívající ve věku 0-19 let v Národním diabetologickém registru ČR (NR-18-01), kohorta léčená pouze inzulinem.",
      },
    ];
  }
  if (n === "t1d-ndr-transition-cohort") {
    return [
      {
        "@language": "en",
        "@value":
          "Closed longitudinal cohorts followed by patient ID from ages 14 and 16 in the Czech National Diabetes Register (NR-18-01).",
      },
      {
        "@language": "cs",
        "@value":
          "Uzavřené longitudinální kohorty sledované podle ID pacienta od 14 a 16 let v Národním diabetologickém registru ČR (NR-18-01).",
      },
    ];
  }
  if (n === "t1d-ndr-transition") {
    return [
      {
        "@language": "en",
        "@value":
          "Adolescents and young adults in pediatric-to-adult diabetes transition (ages 14-25) in the Czech National Diabetes Register (NR-18-01).",
      },
      {
        "@language": "cs",
        "@value":
          "Dospívající a mladí dospělí při přechodu z dětské do dospělé péče (14-25 let) v Národním diabetologickém registru ČR (NR-18-01).",
      },
    ];
  }
  if (n === "t1d-ndr-onset-by-age" || n === "t1d-ndr-onset-rates-by-age-sex") {
    return [
      {
        "@language": "en",
        "@value":
          "Residents aged 0-59 years with first insulin-only record in the Czech National Diabetes Register (NR-18-01).",
      },
      {
        "@language": "cs",
        "@value":
          "Obyvatelé ČR ve věku 0-59 let s prvním záznamem čistě inzulinové léčby v Národním diabetologickém registru (NR-18-01).",
      },
    ];
  }
  if (n === "t1d-pregnancy-hospitalizations-o24") {
    return [
      {
        "@language": "en",
        "@value":
          "Acute inpatient hospitalization episodes for diabetes in pregnancy (ICD-10 O24.0-O24.9) across Czechia.",
      },
      {
        "@language": "cs",
        "@value":
          "Akutní hospitalizační případy pro diabetes v těhotenství (MKN-10 O24.0-O24.9) v České republice.",
      },
    ];
  }
  if (n.startsWith("sukl-")) {
    return [
      {
        "@language": "en",
        "@value":
          "Nationwide Czech community pharmacy eRecept dispensing across all 14 NUTS-3 regions (~10.9M residents).",
      },
      {
        "@language": "cs",
        "@value":
          "Celostátní lékárenský výdej na eRecept napříč všemi 14 kraji ČR (~10,9 mil. obyvatel).",
      },
    ];
  }
  return [
    {
      "@language": "en",
      "@value":
        "All-age residents of the Czech Republic (~10.9M inhabitants covered by universal statutory health insurance).",
    },
    {
      "@language": "cs",
      "@value":
        "Obyvatelé České republiky všech věkových skupin (~10,9 mil. pojištěnců ve veřejném zdravotním pojištění).",
    },
  ];
}

/** Computes truthful per-dataset coding systems, EU NAL URIs, and dct:conformsTo standards. */
export function codingStandardsForDataset(spec: DatasetSpec): {
  codingSystem: string[];
  hasCodingSystem: Array<{ "@id": string }>;
  conformsTo: Array<{ "@id": string; "dct:title": string }>;
} {
  const n = spec.name;
  const fieldNames = new Set(spec.fields.map((f) => f.name));
  const hasIcd10 =
    n.includes("-e10") ||
    n === "t1d-diabetes-types-overview" ||
    n.startsWith("t1d-hospitalizations-") ||
    n === "t1d-pregnancy-hospitalizations-o24" ||
    n === "t1d-procedures-by-specialty" ||
    n === "t1d-patients-by-specialty" ||
    n.startsWith("t1d-device-prescribing-") ||
    n === "t1d-regional-rates-esp2013" ||
    n === "t1d-deaths-underlying-cause" ||
    fieldNames.has("icd10") ||
    fieldNames.has("icd10_code");
  const hasAtc =
    n.startsWith("t1d-insulins-") ||
    n.startsWith("sukl-") ||
    spec.sourceIds.includes("uzis-nr-18-01");
  const hasSzv =
    n === "t1d-procedures-e10" ||
    n === "t1d-procedures-by-specialty" ||
    n === "t1d-diabetes-types-overview";
  const hasNuts = fieldNames.has("region_code");
  const hasLau1 = fieldNames.has("district_code");
  const hasVzpGroup05 =
    spec.sourceIds.some((id) => id.startsWith("vzp-")) ||
    (n.startsWith("t1d-ndr-") && !NDR_WITHOUT_VZP_DEVICE_FLAGS.has(n));

  const codingSystem: string[] = [];
  const hasCodingSystem: Array<{ "@id": string }> = [];
  const conformsTo: Array<{ "@id": string; "dct:title": string }> = [];

  if (hasIcd10) {
    codingSystem.push("ICD-10");
    hasCodingSystem.push({ "@id": `${CODING_SYSTEM_NAL_BASE}/ICD-10` });
    conformsTo.push({
      "@id": "https://icd.who.int/browse10/2019/en",
      "dct:title": "WHO ICD-10 (MKN-10)",
    });
  }
  if (hasAtc) {
    codingSystem.push("WHO ATC");
    hasCodingSystem.push({ "@id": `${CODING_SYSTEM_NAL_BASE}/ATC` });
    conformsTo.push({
      "@id": "https://atcddd.fhi.no/atc_ddd_index/",
      "dct:title": "WHO ATC Classification",
    });
  }
  if (hasSzv) {
    codingSystem.push("Czech SZV Procedure Codes");
    hasCodingSystem.push({ "@id": `${CODING_SYSTEM_NAL_BASE}/PROC-CODES-NAT` });
    conformsTo.push({
      "@id": `${CODING_SYSTEM_NAL_BASE}/PROC-CODES-NAT`,
      "dct:title": "Czech National Healthcare Procedure Codes (SZV)",
    });
  }
  if (hasNuts) {
    codingSystem.push("Eurostat NUTS 2021 (NUTS-3)");
    conformsTo.push({
      "@id": "http://data.europa.eu/nuts",
      "dct:title": "Eurostat NUTS 2021 (NUTS-3)",
    });
  }
  if (hasLau1) {
    codingSystem.push("Eurostat LAU-1");
    conformsTo.push({
      "@id": "https://ec.europa.eu/eurostat/web/nuts/local-administrative-units",
      "dct:title": "Eurostat LAU-1",
    });
  }
  if (hasVzpGroup05) {
    codingSystem.push("Czech VZP PZT Group 05");
    conformsTo.push({
      "@id": "https://www.vzp.cz/poskytovatele/ciselniky/zdravotnicke-prostredky",
      "dct:title": "Czech VZP PZT Group 05",
    });
  }
  return { codingSystem, hasCodingSystem, conformsTo };
}

/** Returns exact W3C DPV personal/non-personal data declaration per dataset. */
export function personalDataDeclarationForDataset(name: string): {
  "@id": "dpv:PersonalData" | "dpv:NonPersonalData";
  "dct:description": string;
} {
  if (name === "t1d-clinics-sites") {
    return {
      "@id": "dpv:PersonalData",
      "dct:description":
        "Institutional legal-entity directory under Art. 6(1)(f) GDPR (natural-person private practices, physician titles, and mobile numbers excluded; some legal-entity names include a founder surname; see LEGAL.md).",
    };
  }
  if (UPSTREAM_PASS_THROUGH_TABLES.has(name)) {
    return {
      "@id": "dpv:NonPersonalData",
      "dct:description":
        "Pre-aggregated public register statistics published by UZIS CR with no directly identifiable personal data (retains upstream 1-4 cell granularity; see LEGAL.md).",
    };
  }
  if (NON_PATIENT_CATALOG_TABLES.has(name)) {
    return {
      "@id": "dpv:NonPersonalData",
      "dct:description":
        "Non-personal public reimbursement catalog or regional/district care-site count aggregates.",
    };
  }
  return {
    "@id": "dpv:NonPersonalData",
    "dct:description":
      "Anonymous aggregate health statistics with < 5 primary, complementary, and secondary statistical disclosure control (no directly identifiable personal data; see LEGAL.md).",
  };
}

function buildDistribution(opts: {
  url: string;
  mediaType: string;
  byteSize?: number;
  sha256?: string;
}): Record<string, unknown> {
  return {
    "@type": "dcat:Distribution",
    "dcat:accessURL": { "@id": opts.url },
    "dcat:downloadURL": { "@id": opts.url },
    "dcat:mediaType": opts.mediaType,
    ...(typeof opts.byteSize === "number" ? { "dcat:byteSize": opts.byteSize } : {}),
    ...(opts.sha256
      ? {
          "spdx:checksum": {
            "@type": "spdx:Checksum",
            "spdx:algorithm": "spdx:checksumAlgorithm_sha256",
            "spdx:checksumValue": opts.sha256,
          },
        }
      : {}),
  };
}

/**
 * EU DCAT-AP 3.0 + HealthDCAT-AP companion catalog aligned with EHDS Regulation (EU) 2025/327
 * (`data/catalog.healthdcat-ap.jsonld`), carrying EHDS health categories, record counts, typical
 * age bounds, bilingual population coverage, coding standards, DPV declarations, and checksums.
 */
export function buildHealthDcatApCatalog(
  entries: HealthDcatEntry[],
  generatedAt: string
): Record<string, unknown> {
  const modifiedDate = generatedAt.slice(0, 10);
  return {
    "@context": {
      dcat: "http://www.w3.org/ns/dcat#",
      dcatap: "http://data.europa.eu/r5r/",
      dct: "http://purl.org/dc/terms/",
      foaf: "http://xmlns.com/foaf/0.1/",
      prov: "http://www.w3.org/ns/prov#",
      spdx: "http://spdx.org/rdf/terms#",
      vcard: "http://www.w3.org/2006/vcard/ns#",
      dpv: "https://w3id.org/dpv#",
      healthdcatap: "http://healthdata.europa.eu/ns/healthdcatap#",
    },
    "@id": `${DATA_BASE}/catalog.healthdcat-ap.jsonld`,
    "@type": "dcat:Catalog",
    "dct:title": [
      {
        "@language": "en",
        "@value": "t1d-cz-data: Czech Type 1 Diabetes Open Data (HealthDCAT-AP)",
      },
      {
        "@language": "cs",
        "@value": "t1d-cz-data: Otevřená data o diabetu 1. typu v Česku (HealthDCAT-AP)",
      },
    ],
    "dct:description": [
      {
        "@language": "en",
        "@value":
          "Reproducible population-wide open health datasets on type 1 diabetes (ICD-10 E10) in Czechia (~10.9M inhabitants under universal statutory health insurance), compiled from UZIS CR, CZSO, VZP CR, and SUKL registers under < 5 statistical disclosure control.",
      },
      {
        "@language": "cs",
        "@value":
          "Reprodukovatelné celopopulační otevřené zdravotnické datové sady o diabetu 1. typu (MKN-10 E10) v České republice (~10,9 mil. obyvatel ve veřejném zdravotním pojištění), sestavené z registrů ÚZIS ČR, ČSÚ, VZP ČR a SÚKL s ochranou malých buněk < 5 SDC.",
      },
    ],
    "dct:publisher": { "@id": PUBLISHER_IRI },
    "dcat:contactPoint": {
      "@type": "vcard:Organization",
      "vcard:fn": "t1d-cz-data (Sebastian Hozák)",
      "vcard:hasEmail": { "@id": DATA_CONTACT_MAILTO },
    },
    "foaf:homepage": { "@id": DATA_PORTAL_URL },
    "dct:modified": modifiedDate,
    "dct:spatial": { "@id": "http://publications.europa.eu/resource/authority/country/CZE" },
    "dcatap:applicableLegislation": [
      { "@id": "http://data.europa.eu/eli/reg/2025/327/oj" },
      { "@id": "http://data.europa.eu/eli/reg/2016/679/oj" },
    ],
    "dcat:dataset": entries.map((e) => {
      const pubEn = publisherSummary(e.spec.sourceIds).en;
      const temporal = dcatTemporal(e.spec.name, generatedAt, e.temporalStart, e.temporalEnd);
      const ageBounds = typicalAgeBoundsForDataset(e.spec.name, {
        minAge: e.minAge,
        maxAge: e.maxAge,
      });
      const coding = codingStandardsForDataset(e.spec);
      const distributions = [
        buildDistribution({
          url: `${DATA_BASE}/processed/${e.spec.name}.csv`,
          mediaType: "text/csv",
          byteSize: e.csvBytes,
          sha256: e.csvSha256,
        }),
        buildDistribution({
          url: `${DATA_BASE}/parquet/${e.spec.name}.parquet`,
          mediaType: "application/vnd.apache.parquet",
          byteSize: e.parquetBytes,
          sha256: e.parquetSha256,
        }),
        buildDistribution({
          url: `${DATA_BASE}/processed/${e.spec.name}.json`,
          mediaType: "application/json",
          byteSize: e.jsonBytes,
          sha256: e.jsonSha256,
        }),
      ];

      return {
        "@id": `${DATA_BASE}/dcat/${e.spec.name}.jsonld`,
        "@type": "dcat:Dataset",
        "dct:identifier": e.spec.name,
        "dct:title": [
          { "@language": "en", "@value": e.spec.titleEn },
          { "@language": "cs", "@value": e.spec.titleCs },
        ],
        "dct:description": [
          { "@language": "en", "@value": dcatEnglishDescription(e.spec, pubEn) },
          { "@language": "cs", "@value": `${e.spec.descriptionCs} ${e.spec.methodologyNoteCs}` },
        ],
        "dct:modified": modifiedDate,
        "dct:spatial": { "@id": "http://publications.europa.eu/resource/authority/country/CZE" },
        "dct:accrualPeriodicity": { "@id": dcatFrequency(e.spec.name, e.spec.sourceIds) },
        "dct:temporal": {
          "@type": "dct:PeriodOfTime",
          "dcat:startDate": temporal.začátek,
          "dcat:endDate": temporal.konec,
        },
        "dct:accessRights": {
          "@id": "http://publications.europa.eu/resource/authority/access-right/PUBLIC",
        },
        "dcat:version": DATA_VERSION,
        "dcat:landingPage": {
          "@id": `${DATA_PORTAL_URL}/docs/en/methodology.html?tabulka=${e.spec.name}`,
        },
        "dct:license": { "@id": datasetLicenseUri(e.spec.sourceIds) },
        "dcat:contactPoint": {
          "@type": "vcard:Organization",
          "vcard:fn": "t1d-cz-data (Sebastian Hozák)",
          "vcard:hasEmail": { "@id": DATA_CONTACT_MAILTO },
        },
        "dcat:theme": [
          { "@id": "http://publications.europa.eu/resource/authority/data-theme/HEAL" },
        ],
        "healthdcatap:healthCategory": healthCategoriesForDataset(e.spec).map((id) => ({
          "@id": id,
        })),
        "healthdcatap:healthTheme": healthThemeForDataset(e.spec.name),
        "healthdcatap:populationCoverage": populationCoverageForDataset(e.spec),
        "healthdcatap:codingSystem": coding.codingSystem,
        ...(coding.hasCodingSystem.length > 0
          ? { "healthdcatap:hasCodingSystem": coding.hasCodingSystem }
          : {}),
        "dct:conformsTo": coding.conformsTo,
        ...(typeof e.rowCount === "number" ? { "healthdcatap:numberOfRecords": e.rowCount } : {}),
        ...(ageBounds ? { "healthdcatap:minTypicalAge": ageBounds.min } : {}),
        ...(ageBounds && typeof ageBounds.max === "number"
          ? { "healthdcatap:maxTypicalAge": ageBounds.max }
          : {}),
        "dpv:hasPersonalData": personalDataDeclarationForDataset(e.spec.name),
        "prov:wasDerivedFrom": e.sourceUrls.map((u) => ({ "@id": u })),
        "dcat:distribution": distributions,
      };
    }),
  };
}
