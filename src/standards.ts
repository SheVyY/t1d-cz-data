// Metadata builders for open-data publication standards:
// - W3C CSV on the Web (`data/processed/*.csv-metadata.json`)
// - Frictionless Data Package v2 (`data/datapackage.json`)
// - Czech NKOD / DIA OFN DCAT-AP-CZ 2024-05-28 (`data/catalog.dcat.jsonld` + `data/dcat/*.jsonld`)
import { CDS_NETWORK_PAGES } from "./cds-networks-data.ts";
import {
  DATASET_SCHEMAS,
  LICENSE_CC_BY_4,
  REPO_URL,
  type DatasetSpec,
  type FieldSpec,
  type FieldType,
} from "./schemas.ts";

export {
  DATASET_SCHEMAS,
  LICENSE_CC_BY_4,
  REPO_URL,
  type DatasetSpec,
  type FieldSpec,
  type FieldType,
};

import {
  CC_BY_UZIS_META,
  DATA_LICENSE_SCOPE_URL,
  datasetLicenseUri,
  dcatEnglishDescription,
  dcatFrequency,
  dcatKeywords,
  dcatTemporal,
  dcatTermsOfUse,
  findAllCcByUzisSources,
  SUKL_TERMS_URL,
  VOLNY_PRISTUP_URI,
} from "./standards-dcat-parts.ts";

// Re-exported so callers keep importing the license helpers from `standards.ts`.
export { DATA_LICENSE_SCOPE_URL, datasetLicenseUri };

export type SourceAttribution = {
  id: string;
  name: string;
  publisher: string;
  license: string;
  finalUrl: string;
};

import {
  DATA_CONTACT_EMAIL,
  DATA_CONTACT_MAILTO,
  DATA_PORTAL_URL,
  DATA_VERSION,
} from "./portal-constants.ts";
export { DATA_CONTACT_EMAIL, DATA_CONTACT_MAILTO, DATA_PORTAL_URL, DATA_VERSION };
const DATA_BASE = `${DATA_PORTAL_URL}/data`;
const PUBLISHER_IRI = `${DATA_BASE}/publisher.jsonld#agent`;
const DCAT_CONTEXT =
  "https://ofn.gov.cz/dcat-ap-cz-rozhraní-katalogů-otevřených-dat/2024-05-28/kontexty/rozhraní-katalogů-otevřených-dat.jsonld";

function csvwDatatype(t: FieldType): string {
  if (t === "integer") return "integer";
  if (t === "number") return "number";
  if (t === "boolean") return "boolean";
  if (t === "date") return "date";
  return "string";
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

function csvwRightsStatement(spec: DatasetSpec): string {
  if (spec.name === "t1d-diabetes-types-overview") {
    return `Smíšená tabulka: hospitalizační sloupce ÚZIS NR-05-01 (Davidová H. a kol., ISSN 2695-0340) a přidaná kompilace pod CC BY 4.0; ambulantní sloupce ÚZIS NR-04-77 ve volném přístupu (${DATA_LICENSE_SCOPE_URL}).`;
  }
  if (spec.name === "t1d-clinics-by-region") {
    return `Smíšená tabulka: počty pracovišť ÚZIS NRPZS NR-01-06 ve volném přístupu; odvozený přepočet clinics_per_1000_ndr vychází z ÚZIS NR-18-01 (Benešová K. a kol., ISSN 2695-0340, CC BY 4.0) a kompilace pod CC BY 4.0 (${DATA_LICENSE_SCOPE_URL}).`;
  }
  const ccByList = findAllCcByUzisSources(spec.sourceIds);
  if (ccByList.length > 0) {
    const cited = ccByList.map((m) => `${m.label} (${m.authorsCs}, ISSN 2695-0340)`).join(" a ");
    return `Primární data ÚZIS ${cited} (v NKOD pod CC BY 4.0) i přidaná kompilace a schémata pod CC BY 4.0 (${DATA_LICENSE_SCOPE_URL}).`;
  }
  if (spec.sourceIds.some((id) => id.startsWith("sukl-"))) {
    return `Otevřená data SÚKL (podmínky užití: ${SUKL_TERMS_URL}, bez osobních údajů pacientů ani lékařů); přidaná klasifikace, schémata a dokumentace pod CC BY 4.0 (${DATA_LICENSE_SCOPE_URL}).`;
  }
  if (spec.name === "t1d-clinics-sites") {
    return `Veřejně přístupný registr poskytovatelů ÚZIS NRPZS NR-01-06 (§§ 74–75 zák. 372/2011 Sb., volný přístup); institucionální adresář bez titulů lékařů a mobilních čísel (čl. 6 odst. 1 písm. f) GDPR); žádosti o opravu nebo odstranění záznamu: ${DATA_CONTACT_EMAIL} nebo GitHub Security Advisories (viz LEGAL.md); přidaná klasifikace a schémata pod CC BY 4.0 (${DATA_LICENSE_SCOPE_URL}).`;
  }
  if (spec.sourceIds.some((id) => id.startsWith("vzp-"))) {
    return `Primární statistické/úhradové údaje bez autorskoprávního zamykání (volný přístup; VZP ČR jako povinný subjekt dle § 2 odst. 1 a § 14c zák. 106/1999 Sb., úhradové údaje ze zákonného Seznamu ZP SÚKL dle § 39t zák. 48/1997 Sb. a zák. 288/2025 Sb.); přidaná klasifikace, schémata a dokumentace pod CC BY 4.0 (${DATA_LICENSE_SCOPE_URL}).`;
  }
  return `Primární statistické/úhradové údaje bez autorskoprávního zamykání (volný přístup); přidaná klasifikace, schémata a dokumentace pod CC BY 4.0 (${DATA_LICENSE_SCOPE_URL}).`;
}

export function buildCsvwMetadata(
  spec: DatasetSpec,
  meta: { generatedAt: string; sourceUrls: string[] }
): Record<string, unknown> {
  const pub = publisherSummary(spec.sourceIds);
  const licenseUri = datasetLicenseUri(spec.sourceIds);
  const csvwSourceUrls =
    spec.name === "t1d-cds-networks-by-region"
      ? [...new Set([...meta.sourceUrls, ...CDS_NETWORK_PAGES.map((p) => p.url)])]
      : meta.sourceUrls;
  // Per W3C CSVW §5.5, standalone single-table sidecar descriptors MUST NOT declare cross-file
  // foreignKeys pointing outside a Table Group; relational foreignKeys live in datapackage.json.
  return {
    "@context": ["http://www.w3.org/ns/csvw", { "@language": "cs" }],
    url: `${spec.name}.csv`,
    dialect: {
      encoding: "utf-8",
      delimiter: ",",
      header: true,
      quoteChar: '"',
    },
    "dc:title": spec.titleCs,
    "dc:description": `${spec.descriptionCs} ${spec.methodologyNoteCs}`,
    "dc:source": csvwSourceUrls.map((id) => ({ "@id": id })),
    "dc:publisher": {
      "schema:name": `t1d-cz-data (z veřejných dat ${pub.cs})`,
      "schema:url": { "@id": REPO_URL },
    },
    "dc:license": { "@id": licenseUri },
    "dc:rights": csvwRightsStatement(spec),
    "dc:modified": {
      "@value": meta.generatedAt,
      "@type": "xsd:dateTime",
    },
    tableSchema: {
      primaryKey: spec.primaryKey,
      columns: spec.fields.map((f) => ({
        name: f.name,
        titles: f.name,
        datatype: csvwDatatype(f.type),
        required: !f.nullable,
        "dc:description": f.descriptionCs,
      })),
    },
  };
}

export function buildFrictionlessPackage(
  entries: {
    spec: DatasetSpec;
    csvBytes: number;
    csvSha256: string;
    rowCount: number;
    sourceUrls: string[];
    sources?: SourceAttribution[];
  }[],
  generatedAt: string
): Record<string, unknown> {
  return {
    $schema: "https://datapackage.org/profiles/2.0/datapackage.json",
    name: "t1d-cz-data",
    title: "Otevřená data o diabetu 1. typu v Česku (ÚZIS ČR, ČSÚ, VZP ČR a SÚKL)",
    description: `Reprodukovatelný datový balíček o diabetu 1. typu (MKN-10 E10) v České republice z oficiálních otevřených registrů ÚZIS ČR (NDR, NRHZS, NRHOSP, NRPZS), ČSÚ (OBY02D), VZP ČR (skupina 05) a SÚKL (eRecept, DLP). Bez osobních údajů pacientů (${entries.length - 1} ze ${entries.length} tabulek bez osobních údajů; t1d-clinics-sites viz LEGAL.md).`,
    version: DATA_VERSION,
    created: generatedAt,
    snapshot_date: generatedAt.slice(0, 10),
    homepage: DATA_PORTAL_URL,
    contributors: [
      {
        title: "Sebastian Hozák",
        roles: ["author", "maintainer"],
        path: REPO_URL,
        email: DATA_CONTACT_EMAIL,
      },
    ],
    licenses: [
      {
        name: "CC-BY-4.0",
        title:
          "Creative Commons Attribution 4.0 International (documentation, charts, added classifications & NR-18-01 / NR-05-01 / NR-04-40 / NR-04-30 derived tables; see data/LICENSE.md)",
        path: LICENSE_CC_BY_4,
      },
      {
        name: "cz-volny-pristup",
        title:
          "Czech Open Data Free Access (volný přístup: primary UZIS NR-04-82/80/77/78/79/68/46, NR-01-06 statistics, CZSO OBY02D, and official SUKL/VZP tariff facts under § 2 odst. 1 and § 14c zák. 106/1999 Sb.)",
        path: VOLNY_PRISTUP_URI,
      },
      {
        name: "sukl-open-data",
        title:
          "SUKL Open Data Terms of Use (eRecept dispensed packages and DLP drug catalog; credit SUKL as source)",
        path: SUKL_TERMS_URL,
      },
    ],
    keywords: [
      "diabetes 1. typu",
      "type 1 diabetes",
      "E10",
      "ÚZIS",
      "ČSÚ",
      "SÚKL",
      "eRecept",
      "NRHZS",
      "NDR",
      "NRHOSP",
      "NRPZS",
      "VZP",
      "CGM",
      "inzulinová pumpa",
      "Česká republika",
    ],
    resources: entries.map((e) => {
      const ccByList = findAllCcByUzisSources(e.spec.sourceIds);
      const hasSukl = e.spec.sourceIds.some((id) => id.startsWith("sukl-"));
      const hasVzp = e.spec.sourceIds.some((id) => id.startsWith("vzp-"));
      const resourceLicenses =
        ccByList.length > 0
          ? [
              {
                name: "CC-BY-4.0",
                title: `CC BY 4.0 (includes UZIS ${ccByList.map((m) => `${m.label} by ${m.authorsEn}`).join(" and ")}, ISSN 2695-0340; see data/LICENSE.md)`,
                path: LICENSE_CC_BY_4,
              },
            ]
          : hasSukl
            ? [
                {
                  name: "sukl-open-data",
                  title:
                    "SUKL Open Data Terms of Use (credit SUKL as source; added schema/classification under CC BY 4.0 in data/LICENSE.md)",
                  path: SUKL_TERMS_URL,
                },
              ]
            : [
                {
                  name: "cz-volny-pristup",
                  title: hasVzp
                    ? "Volný přístup (primary UZIS/CZSO/VZP facts free of copyright stacking, VZP under § 2 odst. 1 and § 14c zák. 106/1999 Sb.; added schema/classification under CC BY 4.0 in data/LICENSE.md)"
                    : "Volný přístup (primary UZIS/CZSO/VZP facts free of copyright stacking; added schema/classification under CC BY 4.0 in data/LICENSE.md)",
                  path: VOLNY_PRISTUP_URI,
                },
              ];
      const baseSources =
        e.sources && e.sources.length > 0
          ? e.sources.map((s) => {
              const ccBy = CC_BY_UZIS_META[s.id];
              return {
                title: ccBy
                  ? `${s.name} (${ccBy.authorsCs}, ${s.publisher}, ISSN 2695-0340, ${s.license})`
                  : `${s.name} (${s.publisher}, ${s.license})`,
                path: s.finalUrl,
              };
            })
          : e.sourceUrls.map((pathUrl) => ({ title: pathUrl, path: pathUrl }));
      const extraCdsSources =
        e.spec.name === "t1d-cds-networks-by-region"
          ? CDS_NETWORK_PAGES.filter((p) => !baseSources.some((s) => s.path === p.url)).map(
              (p) => ({
                title: `ČDS ČLS JEP: ${p.labelCs} (ověřeno ${p.verifiedAt})`,
                path: p.url,
              })
            )
          : [];
      return {
        name: e.spec.name,
        type: "table",
        path: `processed/${e.spec.name}.csv`,
        title: e.spec.titleCs,
        description: `${e.spec.descriptionCs} ${e.spec.methodologyNoteCs}`,
        format: "csv",
        mediatype: "text/csv",
        encoding: "utf-8",
        bytes: e.csvBytes,
        rowCount: e.rowCount,
        hash: `sha256:${e.csvSha256}`,
        licenses: resourceLicenses,
        sources: [...baseSources, ...extraCdsSources],
        schema: {
          missingValues: [""],
          primaryKey: e.spec.primaryKey,
          ...(e.spec.foreignKeys && e.spec.foreignKeys.length > 0
            ? { foreignKeys: e.spec.foreignKeys }
            : {}),
          fields: e.spec.fields.map((f) => ({
            name: f.name,
            type: f.type,
            description: f.descriptionCs,
            constraints: f.nullable ? undefined : { required: true },
          })),
        },
      };
    }),
  };
}

export function buildDcatApCzDataset(
  e: {
    spec: DatasetSpec;
    csvBytes: number;
    csvSha256: string;
    parquetBytes: number;
    sourceUrls: string[];
    temporalStart?: string;
    temporalEnd?: string;
  },
  generatedAt: string
): Record<string, unknown> {
  const pub = publisherSummary(e.spec.sourceIds);
  const termsOfUse = dcatTermsOfUse(e.spec.name, e.spec.sourceIds);
  const temporal = dcatTemporal(e.spec.name, generatedAt, e.temporalStart, e.temporalEnd);
  const datasetIri = `${DATA_BASE}/dcat/${e.spec.name}.jsonld`;
  return {
    "@context": DCAT_CONTEXT,
    iri: datasetIri,
    typ: "Datová sada",
    název: { cs: e.spec.titleCs, en: e.spec.titleEn },
    popis: {
      cs: `${e.spec.descriptionCs} ${e.spec.methodologyNoteCs}`,
      en: dcatEnglishDescription(e.spec, pub.en),
    },
    poskytovatel: PUBLISHER_IRI,
    kontaktní_bod: {
      typ: "Organizace",
      jméno: { cs: "Sebastian Hozák (t1d-cz-data)", en: "Sebastian Hozák (t1d-cz-data)" },
      "e-mail": DATA_CONTACT_MAILTO,
    },
    prvek_rúian: ["https://linked.cuzk.cz/resource/ruian/stat/1"],
    časové_pokrytí: {
      typ: "Časový interval",
      začátek: temporal.začátek,
      konec: temporal.konec,
    },
    téma: ["http://publications.europa.eu/resource/authority/data-theme/HEAL"],
    koncept_euroVoc: ["http://eurovoc.europa.eu/5720", "http://eurovoc.europa.eu/5894"],
    klíčové_slovo: dcatKeywords(e.spec.name, e.spec.sourceIds),
    periodicita_aktualizace: dcatFrequency(e.spec.name, e.spec.sourceIds),
    dokumentace: `${REPO_URL}/blob/main/METHODOLOGY.md`,
    distribuce: [
      {
        iri: `${datasetIri}#dist-csv`,
        typ: "Distribuce",
        název: { cs: `${e.spec.titleCs} (CSV UTF-8)`, en: `${e.spec.titleEn} (CSV UTF-8)` },
        přístupové_url: `${DATA_BASE}/processed/${e.spec.name}.csv`,
        soubor_ke_stažení: `${DATA_BASE}/processed/${e.spec.name}.csv`,
        formát: "http://publications.europa.eu/resource/authority/file-type/CSV",
        typ_média: "http://www.iana.org/assignments/media-types/text/csv",
        schéma: `${DATA_BASE}/processed/${e.spec.name}.csv-metadata.json`,
        podmínky_užití: termsOfUse,
      },
      {
        iri: `${datasetIri}#dist-parquet`,
        typ: "Distribuce",
        název: {
          cs: `${e.spec.titleCs} (Apache Parquet)`,
          en: `${e.spec.titleEn} (Apache Parquet)`,
        },
        přístupové_url: `${DATA_BASE}/parquet/${e.spec.name}.parquet`,
        soubor_ke_stažení: `${DATA_BASE}/parquet/${e.spec.name}.parquet`,
        formát: "http://publications.europa.eu/resource/authority/file-type/PARQUET",
        typ_média: "http://www.iana.org/assignments/media-types/application/vnd.apache.parquet",
        podmínky_užití: termsOfUse,
      },
      {
        iri: `${datasetIri}#dist-json`,
        typ: "Distribuce",
        název: { cs: `${e.spec.titleCs} (JSON)`, en: `${e.spec.titleEn} (JSON)` },
        přístupové_url: `${DATA_BASE}/processed/${e.spec.name}.json`,
        soubor_ke_stažení: `${DATA_BASE}/processed/${e.spec.name}.json`,
        formát: "http://publications.europa.eu/resource/authority/file-type/JSON",
        typ_média: "http://www.iana.org/assignments/media-types/application/json",
        podmínky_užití: termsOfUse,
      },
    ],
  };
}

/**
 * Dereferenceable FOAF Agent descriptor published at `data/publisher.jsonld` so NKOD / EU
 * harvesters resolve `poskytovatel` / `dct:publisher` to valid JSON-LD instead of HTML.
 */
export function buildPublisherAgent(): Record<string, unknown> {
  return {
    "@context": {
      foaf: "http://xmlns.com/foaf/0.1/",
      dct: "http://purl.org/dc/terms/",
    },
    "@id": PUBLISHER_IRI,
    "@type": ["foaf:Agent", "foaf:Person"],
    "foaf:name": "Sebastian Hozák (t1d-cz-data)",
    "foaf:homepage": { "@id": DATA_PORTAL_URL },
    "foaf:mbox": { "@id": DATA_CONTACT_MAILTO },
    "dct:type": {
      "@id": "http://purl.org/adms/publishertype/PrivateIndividual(s)",
    },
  };
}

/**
 * EU DCAT-AP 3.0 + HealthDCAT-AP companion catalog aligned with EHDS Regulation (EU) 2025/327
 * (`data/catalog.healthdcat-ap.jsonld`), carrying byte sizes, SHA-256 checksums, coding systems,
 * population coverage, and upstream provenance links.
 */
export function buildHealthDcatApCatalog(
  entries: {
    spec: DatasetSpec;
    csvBytes: number;
    csvSha256: string;
    parquetBytes: number;
    rowCount?: number;
    sourceUrls: string[];
  }[],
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
          "Reproducible population-wide open health datasets on type 1 diabetes (ICD-10 E10) in Czechia (~10.9M inhabitants under universal statutory health insurance), compiled from ÚZIS ČR, CZSO, VZP ČR, and SÚKL registers under < 5 statistical disclosure control.",
      },
      {
        "@language": "cs",
        "@value":
          "Reprodukovatelné celopopulační otevřené zdravotnické datové sady o diabetu 1. typu (MKN-10 E10) v České republice (~10,9 mil. obyvatel ve veřejném zdravotním pojištění), sestavené z registrů ÚZIS ČR, ČSÚ, VZP ČR a SÚKL s ochranou malých buněk < 5 SDC.",
      },
    ],
    "dct:publisher": { "@id": PUBLISHER_IRI },
    "foaf:homepage": { "@id": DATA_PORTAL_URL },
    "dct:modified": modifiedDate,
    "dct:spatial": { "@id": "http://publications.europa.eu/resource/authority/country/CZE" },
    "dcatap:applicableLegislation": [
      { "@id": "http://data.europa.eu/eli/reg/2025/327/oj" },
      { "@id": "http://data.europa.eu/eli/reg/2016/679/oj" },
    ],
    "dcat:dataset": entries.map((e) => ({
      "@id": `${DATA_BASE}/dcat/${e.spec.name}.jsonld`,
      "@type": "dcat:Dataset",
      "dct:identifier": e.spec.name,
      "dct:title": [
        { "@language": "en", "@value": e.spec.titleEn },
        { "@language": "cs", "@value": e.spec.titleCs },
      ],
      "dct:modified": modifiedDate,
      "dcat:version": DATA_VERSION,
      "dcat:landingPage": {
        "@id": `${DATA_PORTAL_URL}/docs/en/methodology.html?tabulka=${e.spec.name}`,
      },
      "dct:license": { "@id": datasetLicenseUri(e.spec.sourceIds) },
      "dcat:theme": [{ "@id": "http://publications.europa.eu/resource/authority/data-theme/HEAL" }],
      "healthdcatap:healthTheme": "Type 1 Diabetes Mellitus (ICD-10 E10)",
      "healthdcatap:populationCoverage":
        "Czech Republic (~10.9M residents covered by universal statutory health insurance)",
      "healthdcatap:codingSystem": [
        "ICD-10",
        "WHO ATC",
        "Eurostat NUTS-3",
        "Eurostat LAU-1",
        "Czech VZP PZT Group 05",
      ],
      ...(typeof e.rowCount === "number" ? { "healthdcatap:numberOfRecords": e.rowCount } : {}),
      "dpv:hasPersonalData":
        e.spec.name === "t1d-clinics-sites"
          ? "Institutional legal-entity directory (Art. 6(1)(f) GDPR, natural-person practices excluded)"
          : "None (aggregated or catalog open data with < 5 SDC)",
      "prov:wasDerivedFrom": e.sourceUrls.map((u) => ({ "@id": u })),
      "dcat:distribution": [
        {
          "@type": "dcat:Distribution",
          "dcat:accessURL": { "@id": `${DATA_BASE}/processed/${e.spec.name}.csv` },
          "dcat:downloadURL": { "@id": `${DATA_BASE}/processed/${e.spec.name}.csv` },
          "dcat:mediaType": "text/csv",
          "dcat:byteSize": e.csvBytes,
          "spdx:checksum": {
            "@type": "spdx:Checksum",
            "spdx:algorithm": "spdx:checksumAlgorithm_sha256",
            "spdx:checksumValue": e.csvSha256,
          },
        },
        {
          "@type": "dcat:Distribution",
          "dcat:accessURL": { "@id": `${DATA_BASE}/parquet/${e.spec.name}.parquet` },
          "dcat:downloadURL": { "@id": `${DATA_BASE}/parquet/${e.spec.name}.parquet` },
          "dcat:mediaType": "application/vnd.apache.parquet",
          "dcat:byteSize": e.parquetBytes,
        },
      ],
    })),
  };
}

// DIA OFN DCAT-AP-CZ 2024-05-28 (`katalog.json`) compliant LKOD root catalog:
// `datová_sada` holds dereferenceable `https://` IRIs pointing to per-dataset files in `data/dcat/*.jsonld`.
export function buildDcatApCzCatalog(
  entries: {
    spec: DatasetSpec;
    csvBytes: number;
    csvSha256: string;
    parquetBytes: number;
    sourceUrls: string[];
  }[],
  generatedAt: string
): Record<string, unknown> {
  // Counted, not typed: a hard-coded number went stale (said 26, published 33 aggregated tables).
  const aggregated = entries.filter((e) => e.spec.name !== "t1d-clinics-sites").length;
  return {
    "@context": DCAT_CONTEXT,
    iri: `${DATA_BASE}/catalog.dcat.jsonld`,
    typ: "Katalog",
    název: {
      cs: "t1d-cz-data: Otevřená data o diabetu 1. typu v Česku",
      en: "t1d-cz-data: Czech Type 1 Diabetes Open Data",
    },
    popis: {
      cs: `Reprodukovatelné otevřené datové sady o diabetu 1. typu (MKN-10 E10) v České republice ze zdrojů ÚZIS ČR, ČSÚ, VZP ČR a SÚKL bez přímých osobních údajů pacientů (${aggregated} agregovaných/katalogových sad + adresář pracovišť právnických osob t1d-clinics-sites; aktualizace ${generatedAt.slice(0, 10)}).`,
      en: `Reproducible open datasets on type 1 diabetes (ICD-10 E10) in Czechia derived from official ÚZIS ČR, CZSO, VZP ČR, and SÚKL public registers with no directly identifiable patient personal data (${aggregated} aggregated/catalog tables + legal-entity care-site directory t1d-clinics-sites; updated ${generatedAt.slice(0, 10)}).`,
    },
    poskytovatel: PUBLISHER_IRI,
    kontaktní_bod: {
      typ: "Organizace",
      jméno: { cs: "Sebastian Hozák (t1d-cz-data)", en: "Sebastian Hozák (t1d-cz-data)" },
      "e-mail": DATA_CONTACT_MAILTO,
    },
    domovská_stránka: DATA_PORTAL_URL,
    datová_sada: entries.map((e) => `${DATA_BASE}/dcat/${e.spec.name}.jsonld`),
  };
}
