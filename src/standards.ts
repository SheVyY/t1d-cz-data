// Metadata builders for open-data publication standards:
// - W3C CSV on the Web (`data/processed/*.csv-metadata.json`)
// - Frictionless Data Package v2 (`data/datapackage.json`)
// - Czech NKOD / DIA OFN DCAT-AP-CZ 2026-09-23 (`data/catalog.dcat.jsonld` + `data/dcat/*.jsonld`)
// - Companion EU HealthDCAT-AP (EHDS) (`data/catalog.healthdcat-ap.jsonld`, via `standards-healthdcat.ts`)
import { CDS_NETWORK_PAGES } from "./cds-networks-data.ts";
import {
  DATA_CONTACT_EMAIL,
  DATA_CONTACT_MAILTO,
  DATA_PORTAL_URL,
  DATA_VERSION,
} from "./portal-constants.ts";
import { resolveFieldDescriptionEn } from "./schema-en-columns.ts";
import {
  DATASET_SCHEMAS,
  LICENSE_CC_BY_4,
  REPO_URL,
  type DatasetSpec,
  type FieldSpec,
  type FieldType,
} from "./schemas.ts";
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
  publisherSummary,
  SUKL_TERMS_URL,
  VOLNY_PRISTUP_URI,
} from "./standards-dcat-parts.ts";
import { buildHealthDcatApCatalog } from "./standards-healthdcat.ts";

export {
  buildHealthDcatApCatalog,
  DATA_CONTACT_EMAIL,
  DATA_CONTACT_MAILTO,
  DATA_LICENSE_SCOPE_URL,
  DATA_PORTAL_URL,
  DATA_VERSION,
  DATASET_SCHEMAS,
  datasetLicenseUri,
  LICENSE_CC_BY_4,
  publisherSummary,
  REPO_URL,
  type DatasetSpec,
  type FieldSpec,
};

export type SourceAttribution = {
  id: string;
  name: string;
  publisher: string;
  license: string;
  finalUrl: string;
};

export type PackageSourceRef = {
  title: string;
  path: string;
};

const DATA_BASE = `${DATA_PORTAL_URL}/data`;
const PUBLISHER_IRI = `${DATA_BASE}/publisher.jsonld#agent`;
export const DCAT_CATALOG_CONTEXT =
  "https://ofn.gov.cz/dcat-ap-cz-rozhraní-katalogů-dat/2026-09-23/katalog/kontext.jsonld";
export const DCAT_DATASET_CONTEXT =
  "https://ofn.gov.cz/dcat-ap-cz-otevřená-data/2026-09-23/datová-sada/kontext.jsonld";
export const OPEN_DATA_LEGISLATION_ELI = "https://www.e-sbirka.cz/eli/cz/sb/1999/106/2025-08-19";

function csvwDatatype(t: FieldType): string {
  if (t === "integer") return "integer";
  if (t === "number") return "number";
  if (t === "boolean") return "boolean";
  if (t === "date") return "date";
  return "string";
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
    "dc:title": [
      { "@value": spec.titleCs, "@language": "cs" },
      { "@value": spec.titleEn, "@language": "en" },
    ],
    "dc:description": [
      { "@value": spec.descriptionCs + " " + spec.methodologyNoteCs, "@language": "cs" },
      { "@value": spec.descriptionEn, "@language": "en" },
    ],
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
        "dc:description": [
          { "@value": f.descriptionCs, "@language": "cs" },
          { "@value": resolveFieldDescriptionEn(spec.name, f), "@language": "en" },
        ],
      })),
    },
  };
}

/** Resolves direct and yearly-suffixed (`<id>-YYYY`) provenance records for a dataset. */
export function resolveProvenanceSources(
  sourceIds: readonly string[],
  provSources: Record<
    string,
    { name: string; publisher: string; license: string; finalUrl: string }
  >
): SourceAttribution[] {
  const out: SourceAttribution[] = [];
  for (const id of sourceIds) {
    const direct = provSources[id];
    if (direct) {
      out.push({ id, ...direct });
      continue;
    }
    const yearlyRe = new RegExp(`^${id}-\\d{4}$`);
    for (const key of Object.keys(provSources)
      .filter((k) => yearlyRe.test(k))
      .sort()) {
      out.push({ id: key, ...provSources[key]! });
    }
  }
  return out;
}

/** Maps `sources.json` entries to Frictionless v2 top-level `sources` without template URLs. */
export function mapCatalogSources(
  catalogSources: ReadonlyArray<{
    name: string;
    publisher: string;
    license: string;
    url: string;
    landingPageUrl?: string;
  }>
): PackageSourceRef[] {
  return catalogSources.map((src) => ({
    title: `${src.name} (${src.publisher}, ${src.license})`,
    path: src.url.includes("{") ? (src.landingPageUrl ?? src.url) : src.url,
  }));
}

function deduplicateSources(items: ReadonlyArray<PackageSourceRef>): PackageSourceRef[] {
  const seen = new Set<string>();
  const out: PackageSourceRef[] = [];
  for (const item of items) {
    if (seen.has(item.path)) continue;
    seen.add(item.path);
    out.push(item);
  }
  return out;
}

export function buildFrictionlessPackage(
  entries: {
    spec: DatasetSpec;
    csvBytes: number;
    csvSha256: string;
    parquetBytes?: number;
    parquetSha256?: string;
    jsonBytes?: number;
    jsonSha256?: string;
    rowCount: number;
    sourceUrls: string[];
    sources?: SourceAttribution[];
  }[],
  generatedAt: string,
  packageSources?: ReadonlyArray<PackageSourceRef>
): Record<string, unknown> {
  const collectedResourceSources: PackageSourceRef[] = [];
  const resources = entries.map((e) => {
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
    const baseSources: PackageSourceRef[] =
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
    const extraCdsSources: PackageSourceRef[] =
      e.spec.name === "t1d-cds-networks-by-region"
        ? CDS_NETWORK_PAGES.filter((p) => !baseSources.some((s) => s.path === p.url)).map((p) => ({
            title: `ČDS ČLS JEP: ${p.labelCs} (ověřeno ${p.verifiedAt})`,
            path: p.url,
          }))
        : [];
    const resourceSources = [...baseSources, ...extraCdsSources];
    collectedResourceSources.push(...resourceSources);

    // Keep one canonical CSV tabular resource per dataset (so Frictionless v2 table validation
    // and FK checks stay strict without requiring pyarrow), while exposing verified Parquet & JSON
    // companion distributions with canonical HTTPS URLs, byte sizes, and SHA-256 digests.
    const distributions = [
      {
        format: "parquet",
        mediatype: "application/vnd.apache.parquet",
        path: `parquet/${e.spec.name}.parquet`,
        url: `${DATA_BASE}/parquet/${e.spec.name}.parquet`,
        ...(typeof e.parquetBytes === "number" ? { bytes: e.parquetBytes } : {}),
        ...(e.parquetSha256 ? { hash: `sha256:${e.parquetSha256}` } : {}),
      },
      {
        format: "json",
        mediatype: "application/json",
        path: `processed/${e.spec.name}.json`,
        url: `${DATA_BASE}/processed/${e.spec.name}.json`,
        ...(typeof e.jsonBytes === "number" ? { bytes: e.jsonBytes } : {}),
        ...(e.jsonSha256 ? { hash: `sha256:${e.jsonSha256}` } : {}),
      },
    ];

    return {
      name: e.spec.name,
      type: "table",
      path: `processed/${e.spec.name}.csv`,
      title: e.spec.titleCs,
      title_en: e.spec.titleEn,
      description: e.spec.descriptionCs + " " + e.spec.methodologyNoteCs,
      description_en: e.spec.descriptionEn,
      format: "csv",
      mediatype: "text/csv",
      encoding: "utf-8",
      bytes: e.csvBytes,
      rowCount: e.rowCount,
      hash: `sha256:${e.csvSha256}`,
      licenses: resourceLicenses,
      sources: resourceSources,
      distributions,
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
          description_en: resolveFieldDescriptionEn(e.spec.name, f),
          constraints: f.nullable ? undefined : { required: true },
        })),
      },
    };
  });

  const topLevelSources =
    packageSources && packageSources.length > 0
      ? deduplicateSources(packageSources)
      : deduplicateSources(collectedResourceSources);

  return {
    $schema: "https://datapackage.org/profiles/2.0/datapackage.json",
    name: "t1d-cz-data",
    title: "Otevřená data o diabetu 1. typu v Česku (ÚZIS ČR, ČSÚ, VZP ČR a SÚKL)",
    title_en: "Open Data on Type 1 Diabetes in Czechia (UZIS CR, CZSO, VZP CR, and SUKL)",
    description: `Reprodukovatelný datový balíček o diabetu 1. typu (MKN-10 E10) v České republice z oficiálních otevřených registrů ÚZIS ČR (NDR, NRHZS, NRHOSP, NRPZS), ČSÚ (OBY02D), VZP ČR (skupina 05) a SÚKL (eRecept, DLP). Bez osobních údajů pacientů (${entries.length - 1} ze ${entries.length} tabulek bez osobních údajů; t1d-clinics-sites viz LEGAL.md).`,
    description_en:
      "Reproducible open data package on type 1 diabetes (ICD-10 E10) in the Czech Republic compiled from official UZIS CR (NDR, NRHZS, NRHOSP, NRPZS), CZSO (OBY02D), VZP CR (Group 05), and SUKL (eRecept, DLP) registers. No patient personal data (" +
      String(entries.length - 1) +
      " of the " +
      String(entries.length) +
      " tables contain no personal data; for t1d-clinics-sites see LEGAL.en.md).",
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
    sources: topLevelSources,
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
    resources,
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
    "@context": DCAT_DATASET_CONTEXT,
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
    vstupní_stránka: `${DATA_PORTAL_URL}/docs/metodika.html?tabulka=${e.spec.name}`,
    právní_předpis: [OPEN_DATA_LEGISLATION_ELI],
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
        právní_předpis: [OPEN_DATA_LEGISLATION_ELI],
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
        právní_předpis: [OPEN_DATA_LEGISLATION_ELI],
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
        právní_předpis: [OPEN_DATA_LEGISLATION_ELI],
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

// DIA OFN DCAT-AP-CZ 2026-09-23 (`katalog/schéma.json`) compliant LKOD root catalog:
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
  const catalogIri = `${DATA_BASE}/catalog.dcat.jsonld`;
  return {
    "@context": DCAT_CATALOG_CONTEXT,
    iri: catalogIri,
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
    přístupový_bod: catalogIri,
    datová_sada: entries.map((e) => `${DATA_BASE}/dcat/${e.spec.name}.jsonld`),
  };
}
