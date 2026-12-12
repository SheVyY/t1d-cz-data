// Deterministic Schema.org DataCatalog JSON-LD builder and HTML head synchronizer for
// docs/metodika.html (CS) and docs/en/methodology.html (EN), invoked by scripts/sync-docs.ts.
import { DATA_PORTAL_URL } from "./portal-constants.ts";
import { DATASET_SCHEMAS, LICENSE_CC_BY_4, type DatasetSpec } from "./schemas.ts";
import { datasetLicenseUri } from "./standards-dcat-parts.ts";

const DATA_BASE = `${DATA_PORTAL_URL}/data`;
const PUBLISHER_URL = "https://github.com/SheVyY";
const JSON_LD_BLOCK_RE = /<script type="application\/ld\+json">[\s\S]*?<\/script>/;

export function buildDataCatalogJsonLd(
  lang: "cs" | "en",
  generatedAt: string,
  schemas: readonly DatasetSpec[] = DATASET_SCHEMAS
): Record<string, unknown> {
  const isEn = lang === "en";
  const pageUrl = isEn
    ? `${DATA_PORTAL_URL}/docs/en/methodology.html`
    : `${DATA_PORTAL_URL}/docs/metodika.html`;

  return {
    "@context": "https://schema.org/",
    "@type": "DataCatalog",
    "@id": `${pageUrl}#catalog`,
    name: isEn
      ? "t1d-cz-data: Czech Type 1 Diabetes Open Data Catalog"
      : "t1d-cz-data: Katalog otevřených dat o diabetu 1. typu v Česku",
    description: isEn
      ? `Catalog of ${schemas.length} processed open datasets on type 1 diabetes (ICD-10 E10) in Czechia from official UZIS CR, CZSO, VZP CR, and SUKL registers, exposed via DCAT-AP-CZ, HealthDCAT-AP, and Frictionless Data Package.`
      : `Katalog ${schemas.length} zpracovaných otevřených tabulek o diabetu 1. typu (MKN-10 E10) v České republice z oficiálních registrů ÚZIS ČR, ČSÚ, VZP ČR a SÚKL, se strojovými katalogy DCAT-AP-CZ, HealthDCAT-AP a Frictionless Data Package.`,
    url: pageUrl,
    inLanguage: isEn ? ["en", "cs"] : ["cs", "en"],
    license: LICENSE_CC_BY_4,
    isAccessibleForFree: true,
    dateModified: generatedAt.slice(0, 10),
    spatialCoverage: {
      "@type": "Place",
      name: "Czech Republic",
    },
    publisher: {
      "@type": "Person",
      name: "Sebastian Hozák",
      url: PUBLISHER_URL,
    },
    encoding: [
      {
        "@type": "MediaObject",
        name: "NKOD DCAT-AP-CZ 2026-09-23",
        encodingFormat: "application/ld+json",
        contentUrl: `${DATA_BASE}/catalog.dcat.jsonld`,
      },
      {
        "@type": "MediaObject",
        name: "EU HealthDCAT-AP (EHDS)",
        encodingFormat: "application/ld+json",
        contentUrl: `${DATA_BASE}/catalog.healthdcat-ap.jsonld`,
      },
      {
        "@type": "MediaObject",
        name: "Frictionless Data Package v2",
        encodingFormat: "application/json",
        contentUrl: `${DATA_BASE}/datapackage.json`,
      },
    ],
    dataset: schemas.map((spec) => ({
      "@type": "Dataset",
      "@id": `${DATA_BASE}/dcat/${spec.name}.jsonld`,
      identifier: spec.name,
      name: isEn ? spec.titleEn : spec.titleCs,
      url: `${pageUrl}?tabulka=${spec.name}`,
      license: datasetLicenseUri(spec.sourceIds),
      distribution: [
        {
          "@type": "DataDownload",
          encodingFormat: "text/csv",
          contentUrl: `${DATA_BASE}/processed/${spec.name}.csv`,
        },
        {
          "@type": "DataDownload",
          encodingFormat: "application/vnd.apache.parquet",
          contentUrl: `${DATA_BASE}/parquet/${spec.name}.parquet`,
        },
        {
          "@type": "DataDownload",
          encodingFormat: "application/json",
          contentUrl: `${DATA_BASE}/processed/${spec.name}.json`,
        },
      ],
    })),
  };
}

/**
 * Replaces an existing JSON-LD script block in `<head>` or inserts a new one before the stylesheet
 * link so `pnpm sync:docs` keeps `docs/metodika.html` and `docs/en/methodology.html` synchronized.
 */
export function syncDataCatalogJsonLd(
  html: string,
  lang: "cs" | "en",
  generatedAt: string,
  schemas: readonly DatasetSpec[] = DATASET_SCHEMAS
): string {
  const payload = JSON.stringify(buildDataCatalogJsonLd(lang, generatedAt, schemas), null, 2);
  const block = `<script type="application/ld+json">\n${payload}\n</script>`;
  if (JSON_LD_BLOCK_RE.test(html)) {
    return html.replace(JSON_LD_BLOCK_RE, () => block);
  }
  const stylesheetIdx = html.indexOf('<link rel="stylesheet"');
  if (stylesheetIdx !== -1) {
    return `${html.slice(0, stylesheetIdx)}${block}\n    ${html.slice(stylesheetIdx)}`;
  }
  const headCloseIdx = html.indexOf("</head>");
  if (headCloseIdx === -1) return html;
  return `${html.slice(0, headCloseIdx)}    ${block}\n  ${html.slice(headCloseIdx)}`;
}
