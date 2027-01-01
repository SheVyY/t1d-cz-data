// Declarative MCP tool definitions, read-only annotations and static resources following
// Anthropic tool-design best practices.
import { METHODOLOGY_TOPICS } from "./mcp-methodology-topics.ts";
import { BASE_OUTPUT_PROPS, pagedOutput } from "./mcp-output-shapes.ts";
import { MCP_YEAR_SPLIT_TABLES } from "./mcp-year-split.ts";
import { DATASET_SCHEMAS } from "./schemas.ts";

export type McpToolAnnotations = {
  title: string;
  readOnlyHint: true;
  destructiveHint: false;
  idempotentHint: true;
  openWorldHint: false;
};

export type McpToolDefinition = {
  name: string;
  title: string;
  description: string;
  inputSchema: { type: "object" } & Record<string, unknown>;
  outputSchema: { type: "object" } & Record<string, unknown>;
  annotations: McpToolAnnotations;
};

export type McpResourceDefinition = {
  uri: string;
  name: string;
  title: string;
  description: string;
  mimeType: string;
};

export const TREND_COHORTS = [
  "youth_0_19_insulin_only",
  "insulin_only_0_39",
  "insulin_only_all",
  "youth_0_19",
  "all_dm",
] as const;
export const DISTRICT_COHORTS = ["youth_0_19_insulin_only", "insulin_only_all"] as const;
export const SEX_VALUES = ["all", "female", "male"] as const;
export const VZP_CATEGORIES = [
  "cgm_sensor",
  "cgm_transmitter_receiver",
  "cgm_signal_code",
  "insulin_pump",
  "pump_consumables",
  "glucometer",
  "test_strips",
  "pens_needles_lancets",
  "non_diabetes_infusion",
] as const;
export const CHANGELOG_CHANGE_TYPES = ["added", "removed", "changed"] as const;
export const SUKL_KINDS = ["insulin", "glucagon"] as const;
export const SUKL_GLUCAGON_FORMS = ["injection", "nasal"] as const;
export const SUKL_INSULIN_GROUPS = [
  "basal_glp1_combo",
  "fast_acting",
  "intermediate",
  "long_acting",
  "premixed",
] as const;
export const SUKL_CONTAINERS = ["pen", "cartridge", "vial"] as const;
export const ALL_DATASET_NAMES: readonly string[] = DATASET_SCHEMAS.map((s) => s.name);
const DATASET_COUNT = DATASET_SCHEMAS.length;

/** Strict filename allowlist derived from DATASET_SCHEMAS (all published tables + summary-metrics). */
export const MCP_ALLOWED_FILES: ReadonlySet<string> = new Set([
  "summary-metrics.json",
  "provenance.json",
  ...ALL_DATASET_NAMES.map((name) => `${name}.json`),
]);

function readOnlyAnnotations(title: string): McpToolAnnotations {
  return {
    title,
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  };
}

function pageParams(
  maxLimit: number,
  defaultLimit: number,
  maxOffset: number
): Record<string, unknown> {
  return {
    limit: {
      type: "integer",
      minimum: 1,
      maximum: maxLimit,
      description: `Maximum rows returned (default: ${defaultLimit}; wide responses auto-truncate around 22 KB with next_offset).`,
    },
    offset: {
      type: "integer",
      minimum: 0,
      maximum: maxOffset,
      description: "Pagination offset (default: 0). Use next_offset from a truncated response.",
    },
  };
}

export const MCP_TOOLS: readonly McpToolDefinition[] = [
  {
    name: "t1d_list_datasets",
    title: "List published Czech T1D open datasets",
    description: `Discover all ${DATASET_COUNT} published tables in t1d-cz-data with row counts, time ranges, SDC mode, and Parquet URLs, and detect documented Czech public-register data gaps (HbA1c/TIR, waiting times, AID algorithms, prevention funds, drug co-pays, international data). The starting point when it is not clear which table covers a question. It also finds single procedures, medical specialties and complications (matching_rows). Search one topic at a time in Czech or English; it finds tables, not figures.`,
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        query: {
          type: "string",
          description:
            "Optional keyword filter in Czech or English (e.g. 'pump', 'DKA', 'insurer', 'okresy', 'HbA1c', 'sukl').",
        },
        section: {
          type: "string",
          enum: ["1", "2", "3", "4", "5", "6"],
          description:
            "Optional catalog section (1 NDR, 2 Hospitalizations, 3 Devices/VZP, 4 Insulins, 5 Clinics, 6 SUKL).",
        },
        include_details: {
          type: "boolean",
          description:
            "Include column names, full Czech methodological notes, and CSV/JSON/Parquet URLs (defaults to true when <= 8 datasets match).",
        },
      },
    },
    outputSchema: {
      type: "object",
      required: [
        "dataset",
        "license",
        "source_url",
        "data_generated_at",
        "official_sources",
        "cite_as",
        "purpose",
        "server_status",
        "caveats",
        "total_matched",
        "datasets",
      ],
      properties: {
        ...BASE_OUTPUT_PROPS,
        available_in_public_registers: { type: "boolean" },
        do_not_fabricate: { type: "boolean" },
        known_data_gaps: { type: "array", items: { type: "object" } },
        parquet_url_pattern: { type: "string" },
        matching_rows: { type: "array", items: { type: "object" } },
        total_matched: { type: "integer" },
        datasets: { type: "array", items: { type: "object" } },
      },
    },
    annotations: readOnlyAnnotations("List published Czech T1D open datasets"),
  },
  {
    name: "t1d_get_trends",
    title: "Get Czech national T1D sensor & pump trends (NDR)",
    description:
      "Return annual Czech National Diabetes Register (UZIS NR-18-01) trends for CGM/FGM sensors and insulin pumps, optionally split by sex, plus the strict all-age T1D estimate from therapy history. Cohorts cover children and youth, everyone on insulin only, and all people with diabetes (all_dm). Insulin-only cohorts are a register proxy, not laboratory-confirmed T1D. National figures only. Other questions have their own table in t1d_query_dataset: deaths of people with type 1 diabetes (t1d-ndr-mortality-smr), new cases per year (t1d-ndr-onset-rates-by-age-sex), children by 5-year age (t1d-ndr-pediatric-age-bands), regions (t1d-ndr-by-region).",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        cohort: {
          type: "string",
          enum: [...TREND_COHORTS],
          description: "Register cohort (default: 'youth_0_19_insulin_only').",
        },
        sex: {
          type: "string",
          enum: [...SEX_VALUES],
          description: "Sex filter: 'all' (default), 'female', or 'male'.",
        },
        from_year: {
          type: "integer",
          minimum: 2010,
          maximum: 2035,
          description: "Optional inclusive start year (e.g. 2018).",
        },
        to_year: {
          type: "integer",
          minimum: 2010,
          maximum: 2035,
          description: "Optional inclusive end year (e.g. 2025).",
        },
        include_strict_all_age: {
          type: "boolean",
          description:
            "When true (default), includes the latest strict all-age therapy-history T1D estimate.",
        },
      },
    },
    outputSchema: {
      type: "object",
      required: [
        "dataset",
        "license",
        "source_url",
        "data_generated_at",
        "official_sources",
        "cite_as",
        "purpose",
        "server_status",
        "caveats",
        "cohort",
        "sex",
        "available_years",
        "rows",
      ],
      properties: {
        ...BASE_OUTPUT_PROPS,
        cohort: { type: "string" },
        sex: { type: "string" },
        available_years: { type: "array", items: { type: "integer" } },
        strict_all_age_latest: { type: ["object", "null"] },
        rows: { type: "array", items: { type: "object" } },
      },
    },
    annotations: readOnlyAnnotations("Get Czech national T1D sensor & pump trends"),
  },
  {
    name: "t1d_get_district_care",
    title: "Get joined Czech district T1D care profile (77 LAU-1 districts)",
    description:
      "Return a joined per-district bundle combining NDR sensor/pump adoption with 95% Wilson CIs, registered diabetology clinic counts, and out-of-district device prescribing shares. Accepts Czech or English names (e.g. 'Prague', 'Karlovy Vary', 'South Moravia', 'Brno-venkov', 'CZ0643'). A null count is hidden for privacy. Districts are not ranked.",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        district: {
          type: "string",
          description:
            "District name (Czech or English, e.g. 'Prague', 'Karlovy Vary', 'Brno-venkov') or LAU-1 code (e.g. 'CZ0643').",
        },
        region: {
          type: "string",
          description:
            "Optional region name (e.g. 'South Moravia', 'Pardubice', 'CZ064') or 'CZ' for nationwide paging.",
        },
        cohort: {
          type: "string",
          enum: [...DISTRICT_COHORTS],
          description: "NDR district cohort (default: 'youth_0_19_insulin_only').",
        },
        ...pageParams(25, 15, 76),
      },
    },
    outputSchema: pagedOutput("districts", ["cohort"], { cohort: { type: "string" } }),
    annotations: readOnlyAnnotations("Get joined Czech district T1D care profile"),
  },
  {
    name: "t1d_search_vzp_devices",
    title: "Search VZP Group 05 Czech diabetes devices & reimbursement",
    description:
      "Query the official VZP Group 05 reimbursement catalog (pumps, sensors, transmitters, signal codes, strips, meters, pens) sorted with primary devices ahead of consumables and newer generations first. Includes pack_size, unit_reimbursement_czk, and reimbursement_tier2_czk. Informational only; products outside VZP Group 05 (e.g. Omnipod) return total_matched=0. Infusion pumps and sets not used for diabetes stay hidden unless category='non_diabetes_infusion'.",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        vzp_code: { type: "string", description: "Exact 7-digit VZP code (e.g. '5020261')." },
        category: {
          type: "string",
          enum: [...VZP_CATEGORIES],
          description: "Optional device category filter.",
        },
        query: {
          type: "string",
          description:
            "Optional search across product name, supplement, manufacturer, or Czech/English category (e.g. 'Dexcom G7', 'YpsoPump', 'Libre 2 Plus', 'pumpa', 'test strips').",
        },
        active_only: {
          type: "boolean",
          description:
            "When true (default), return only items with positive reimbursement_czk > 0 (automatically bypassed for cgm_signal_code and exact vzp_code lookups).",
        },
        ...pageParams(50, 20, 1000),
      },
    },
    outputSchema: pagedOutput("devices"),
    annotations: readOnlyAnnotations("Search VZP Group 05 Czech diabetes devices"),
  },
  {
    name: "t1d_get_vzp_changelog",
    title: "Get monthly VZP Group 05 reimbursement changes",
    description:
      "Return monthly additions, removals, and reimbursement/co-pay updates across compared VZP Group 05 codebook editions, including compared edition dates.",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        edition: {
          type: "integer",
          minimum: 1000,
          maximum: 9999,
          description: "Optional VZP edition number (e.g. 1152).",
        },
        category: {
          type: "string",
          enum: [...VZP_CATEGORIES],
          description: "Optional watched category filter.",
        },
        change_type: {
          type: "string",
          enum: [...CHANGELOG_CHANGE_TYPES],
          description: "Optional change type: 'added', 'removed', or 'changed'.",
        },
        vzp_code: { type: "string", description: "Optional exact 7-digit VZP code filter." },
        ...pageParams(50, 25, 1000),
      },
    },
    outputSchema: pagedOutput("changes", ["editions"], {
      editions: { type: "array", items: { type: "object" } },
      counts_by_change_type: { type: "object" },
    }),
    annotations: readOnlyAnnotations("Get monthly VZP Group 05 reimbursement changes"),
  },
  {
    name: "t1d_get_sukl_dispensing",
    title: "Get regional SUKL eRecept insulin & glucagon dispensing",
    description:
      "Query pharmacy dispensing packages reported by SUKL eRecept by Czech NUTS-3 region or nationwide ('CZ'/'Czechia') for insulins (monthly, numerically sorted 1..12) or rescue glucagon (yearly, injection vs. nasal). To compare regions or follow the trend over years, pass group_by once instead of calling per region or year. For brand-level patient counts (Fiasp, Baqsimi, GlucaGen), use t1d_query_dataset on 't1d-insulins-products-by-age'.",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["kind"],
      properties: {
        kind: {
          type: "string",
          enum: [...SUKL_KINDS],
          description:
            "'insulin' (monthly by group & container) or 'glucagon' (annual injection vs. nasal).",
        },
        region: {
          type: "string",
          description:
            "NUTS-3 code ('CZ', 'CZ010', 'CZ064') or region name in Czech/English ('Prague', 'South Moravia', 'Pardubice', 'Czechia'; default: 'CZ').",
        },
        year: {
          type: "integer",
          minimum: 2018,
          maximum: 2035,
          description:
            "Optional year filter (defaults to latest full 12-month year for insulin; incomplete years carry provisional=true).",
        },
        insulin_group: {
          type: "string",
          enum: [...SUKL_INSULIN_GROUPS],
          description: "Optional insulin group filter when kind='insulin'.",
        },
        container: {
          type: "string",
          enum: [...SUKL_CONTAINERS],
          description:
            "Optional container filter when kind='insulin' ('pen', 'cartridge', 'vial').",
        },
        month: {
          type: "integer",
          minimum: 1,
          maximum: 12,
          description: "Optional month filter (1-12) when kind='insulin'.",
        },
        form: {
          type: "string",
          enum: [...SUKL_GLUCAGON_FORMS],
          description:
            "Optional glucagon form filter when kind='glucagon' ('injection' or 'nasal').",
        },
        group_by: {
          type: "string",
          enum: ["year", "region"],
          description:
            "One row of totals per year ('year': the trend in one region or nationwide) or per region ('region': all 14 regions in one year), with packages per 1,000 residents.",
        },
        ...pageParams(150, 40, 5000),
      },
    },
    outputSchema: pagedOutput("rows", ["kind", "region", "resolved_region_name", "provisional"], {
      kind: { type: "string" },
      region: { type: "string" },
      resolved_region_name: { type: "string" },
      year: { type: "integer" },
      months_covered: { type: "integer" },
      provisional: { type: "boolean" },
      months_by_year: { type: "object" },
      matched_packages_total: { type: ["integer", "null"] },
      packages_by_group: { type: "array", items: { type: "object" } },
      group_by: { type: "string" },
      nationwide: { type: "object" },
      insulin_group: { type: "string" },
      container: { type: "string" },
      month: { type: "integer" },
      form: { type: "string" },
      matched_rows_suppressed: { type: "integer" },
    }),
    annotations: readOnlyAnnotations("Get regional SUKL eRecept dispensing"),
  },
  {
    name: "t1d_find_clinics",
    title: "Find institutional Czech diabetology clinics (NRPZS)",
    description:
      "Search institutional Czech diabetology care sites from UZIS NRPZS NR-01-06. Accepts Czech or English region/district/city names (e.g. 'Prague', 'Prague 4', 'Karlovy Vary', 'Pilsen', 'South Moravia'). Natural-person private doctor practices are intentionally excluded for GDPR privacy and reported as aggregate counts.",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        region: {
          type: "string",
          description:
            "Optional NUTS-3 code or region name in Czech/English (e.g. 'CZ010', 'Prague', 'South Moravia', 'Pardubice').",
        },
        district: {
          type: "string",
          description:
            "Optional LAU-1 code or district name (e.g. 'CZ0643', 'Karlovy Vary', 'Brno-venkov', 'Prague').",
        },
        municipality: {
          type: "string",
          description:
            "Optional city/municipality search (e.g. 'Brno', 'Prague 4', 'Karlovy Vary', 'Pilsen').",
        },
        paediatric_only: {
          type: "boolean",
          description:
            "When true, return only sites with standalone paediatric diabetology specialty (28 nationally, 27 institutional listed here; see CENDA caveat). When the area has none, the closest ones are in nearest_paediatric_sites.",
        },
        ...pageParams(50, 20, 1000),
      },
    },
    outputSchema: pagedOutput("clinics", ["portal_url", "excluded_natural_person_sites_national"], {
      portal_url: { type: "string" },
      sites_by_type: { type: "object" },
      excluded_natural_person_sites_national: { type: "integer" },
      excluded_natural_person_sites_local: { type: ["integer", "null"] },
      nearest_paediatric_sites: { type: "array", items: { type: "object" } },
    }),
    annotations: readOnlyAnnotations("Find institutional Czech diabetology clinics"),
  },
  {
    name: "t1d_get_methodology",
    title: "Explain the methodology and original sources",
    description:
      "Explain how the figures were made, for readers who need to check or defend them. Pass dataset for one table (what a row means, every column, methodology note, original official files with download date and SHA-256, official methodology PDF), pass topic for one rule, or nothing for all topics with links to the full chapters. Returns explanations and links, no statistics.",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        dataset: {
          type: "string",
          enum: [...ALL_DATASET_NAMES],
          description: "Exact table name from t1d_list_datasets (e.g. 't1d-ndr-trends').",
        },
        topic: {
          type: "string",
          enum: METHODOLOGY_TOPICS.map((topic) => topic.id),
          description: "One methodology topic (e.g. 'who_counts_as_type_1').",
        },
      },
    },
    outputSchema: {
      type: "object",
      required: [
        "dataset",
        "license",
        "source_url",
        "data_generated_at",
        "official_sources",
        "cite_as",
        "purpose",
        "server_status",
        "caveats",
        "topics",
        "links",
      ],
      properties: {
        ...BASE_OUTPUT_PROPS,
        topics: { type: "array", items: { type: "object" } },
        table: { type: "object" },
        source_files: { type: "array", items: { type: "object" } },
        how_to_check: { type: "string" },
        links: { type: "object" },
      },
    },
    annotations: readOnlyAnnotations("Explain the methodology and original sources"),
  },
  {
    name: "t1d_query_dataset",
    title: `Query any of the ${DATASET_COUNT} published Czech T1D datasets`,
    description: `Schema-validated query tool covering all ${DATASET_COUNT} tables in t1d-cz-data (7-insurer spending t1d-devices-by-insurer, DKA hospitalizations t1d-hospitalizations-e10-subcodes, 14-25 transition cohorts, onset age, pediatric age bands, Baqsimi/Fiasp products, CDS networks, specialties). The device catalog has its own tool, t1d_search_vzp_devices. Many tables start with the oldest year, so filter by year or sort by it for the current figure. These tables are large and need a year filter: ${[...MCP_YEAR_SPLIT_TABLES].join(", ")}.`,
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["dataset"],
      properties: {
        dataset: {
          type: "string",
          enum: [...ALL_DATASET_NAMES],
          description:
            "Exact dataset name from t1d_list_datasets (e.g. 't1d-devices-by-insurer', 't1d-hospitalizations-e10-subcodes', 't1d-ndr-transition').",
        },
        filters: {
          type: "object",
          description:
            "Optional { column: value } map validated against src/schemas.ts (code/enum/numeric/boolean columns match strictly; name columns prefer exact match before word/substring match and report excluded partial matches in caveats).",
        },
        sort_by: {
          type: "string",
          description:
            "Optional column name to sort by (null cells always sort last in both asc and desc).",
        },
        sort_dir: {
          type: "string",
          enum: ["asc", "desc"],
          description: "Sort direction when sort_by is given (default: 'desc').",
        },
        ...pageParams(100, 20, 25000),
      },
    },
    outputSchema: pagedOutput("rows", ["title_en", "columns"], {
      title_en: { type: "string" },
      columns: { type: "array", items: { type: "string" } },
      available_years: { type: "array", items: { type: "integer" } },
    }),
    annotations: readOnlyAnnotations(
      `Query any of the ${DATASET_COUNT} published Czech T1D datasets`
    ),
  },
];

export const MCP_RESOURCES: readonly McpResourceDefinition[] = [
  {
    uri: "t1d://data-gaps",
    name: "data-gaps",
    title: "Known gaps in Czech public T1D open data (do not fabricate)",
    description:
      "Explicit list of metrics NOT published in Czech public registers (HbA1c/TIR, waiting times, AID algorithms, prevention funds, drug co-pays, international data, cause-of-death).",
    mimeType: "text/markdown",
  },
  {
    uri: "t1d://llms.txt",
    name: "llms-txt",
    title: "t1d-cz-data AI summary & full table index",
    description: `Verified headline Czech T1D figures, interpretation rules, and all ${DATASET_COUNT} dataset URLs.`,
    mimeType: "text/markdown",
  },
  {
    uri: "t1d://methodology-rules",
    name: "methodology-rules",
    title: "Non-negotiable Czech T1D data interpretation & SDC rules",
    description: "Cohort boundaries, rules for hidden numbers, and citation format.",
    mimeType: "text/plain",
  },
  {
    uri: "t1d://catalog",
    name: "catalog",
    title: `Complete ${DATASET_COUNT}-dataset catalog (JSON)`,
    description:
      "Machine-readable inventory from summary-metrics.json paired with src/schemas.ts metadata.",
    mimeType: "application/json",
  },
];
