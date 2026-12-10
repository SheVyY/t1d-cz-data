// Declarative MCP tool definitions, output schemas, read-only annotations, server instructions,
// and static resources following Anthropic tool-design best practices and MCP 2025-06-18.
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
  inputSchema: Record<string, unknown>;
  outputSchema: Record<string, unknown>;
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
  ...ALL_DATASET_NAMES.map((name) => `${name}.json`),
]);

/** Server-level instructions delivered during MCP initialize so every LLM follows data rules. */
export const MCP_SERVER_INSTRUCTIONS = [
  "Read-only access to t1d-cz-data (https://data.sjednickou.cz): Czech open health registers on type 1 diabetes (UZIS CR, VZP CR, SUKL, CZSO; CC BY 4.0).",
  "0. STRICT ZERO-FABRICATION RULE: Report ONLY numbers explicitly returned by these tools. If a metric, year, subgroup, or cell is missing, suppressed (null), or listed in t1d://data-gaps, state plainly that Czech public registers do not publish it. NEVER estimate, extrapolate, forecast, or fill gaps from memory.",
  "1. Always state the exact cohort/denominator and reference year. Query the strict all-age T1D therapy-history estimate via t1d_get_trends or t1d://llms.txt; it differs sharply from broad administrative E10 billing, which includes older adults with insulin-treated T2D.",
  "2. PRIVACY SUPPRESSION (SDC < 5) & NULLS: A null count in an SDC-protected table means suppressed for privacy (primary 1-4 OR complementary/secondary, e.g. when total - count is 1-4 in high-adoption districts). NEVER claim a null means '< 5 patients' or '0'; also distinguish structural nulls (point-billed total_czk, unclosed 2025 NRHOSP, right-censored Y+1). Note: 6 pre-aggregated UZIS NR-04-82/80 pass-through tables retain upstream 1-4 counts.",
  "3. Never sum unique patients across rows in NRHZS device, insulin, or procedure tables.",
  "4. Always cite the source_url returned by each tool and credit the primary official Czech register + t1d-cz-data (CC BY 4.0).",
  "5. When a tool returns isError=true, follow its suggestion instead of treating it as a zero count.",
  "6. STRICTLY NO MEDICAL OR DOSING ADVICE: Provide statistical register facts and public VZP reimbursement catalog terms only; never give insulin dosing, glycemic targets, diagnosis, or emergency instructions.",
  "7. NO PRODUCT OR CLINIC RANKING: Never recommend a specific pump, sensor, insulin, insurer, district, or clinic as best.",
].join("\n");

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

const BASE_OUTPUT_PROPS = {
  dataset: { type: "string" },
  license: { type: "string" },
  source_url: { type: "string" },
  data_generated_at: { type: ["string", "null"] },
  caveats: { type: "array", items: { type: "string" } },
} as const;

function pagedOutput(
  itemsKey: string,
  extraRequired: readonly string[] = [],
  extraProps: Record<string, unknown> = {}
): Record<string, unknown> {
  return {
    type: "object",
    required: [
      "dataset",
      "license",
      "source_url",
      "data_generated_at",
      "caveats",
      ...extraRequired,
      "total_matched",
      "offset",
      "returned",
      "truncated",
      itemsKey,
    ],
    properties: {
      ...BASE_OUTPUT_PROPS,
      ...extraProps,
      total_matched: { type: "integer" },
      offset: { type: "integer" },
      returned: { type: "integer" },
      truncated: { type: "boolean" },
      next_offset: { type: "integer" },
      next_hint: { type: "string" },
      [itemsKey]: { type: "array", items: { type: "object" } },
    },
  };
}

export const MCP_TOOLS: readonly McpToolDefinition[] = [
  {
    name: "t1d_list_datasets",
    title: "List published Czech T1D open datasets",
    description: `Discover all ${DATASET_COUNT} published tables in t1d-cz-data with row counts, time ranges, SDC mode, and Parquet URLs, and detect documented Czech public-register data gaps (HbA1c/TIR, waiting times, AID algorithms, prevention funds, drug co-pays, international data). Use first when unsure which table covers a question.`,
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
      "Return annual Czech National Diabetes Register (UZIS NR-18-01) trends for CGM/FGM sensors and insulin pumps, optionally split by sex, plus the strict therapy-history all-age T1D estimate (~35k vs. broad administrative E10). Do not call insulin-only register cohorts laboratory-confirmed T1D.",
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
      "Return a joined per-district bundle combining NDR sensor/pump adoption with 95% Wilson CIs, registered diabetology clinic counts, and out-of-district device prescribing shares. Accepts Czech or English names (e.g. 'Prague', 'Karlovy Vary', 'South Moravia', 'Brno-venkov', 'CZ0643'). Preserve null SDC cells and never rank districts.",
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
      "Query the official VZP Group 05 reimbursement catalog (pumps, sensors, transmitters, signal codes, strips, meters, pens) sorted with primary devices ahead of consumables and newer generations first. Includes pack_size, unit_reimbursement_czk, and reimbursement_tier2_czk. Informational only; products outside VZP Group 05 (e.g. Omnipod) return total_matched=0.",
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
    }),
    annotations: readOnlyAnnotations("Get monthly VZP Group 05 reimbursement changes"),
  },
  {
    name: "t1d_get_sukl_dispensing",
    title: "Get regional SUKL eRecept insulin & glucagon dispensing",
    description:
      "Query pharmacy dispensing packages reported by SUKL eRecept by Czech NUTS-3 region or nationwide ('CZ'/'Czechia') for insulins (monthly, numerically sorted 1..12) or rescue glucagon (yearly, injection vs. nasal). For brand-level patient counts (Fiasp, Baqsimi, GlucaGen), use t1d_query_dataset on 't1d-insulins-products-by-age'.",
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
            "When true, return only sites with standalone paediatric diabetology specialty (28 nationally, 27 institutional listed here; see CENDA caveat).",
        },
        ...pageParams(50, 20, 1000),
      },
    },
    outputSchema: pagedOutput("clinics", ["portal_url", "excluded_natural_person_sites_national"], {
      portal_url: { type: "string" },
      excluded_natural_person_sites_national: { type: "integer" },
      excluded_natural_person_sites_local: { type: ["integer", "null"] },
    }),
    annotations: readOnlyAnnotations("Find institutional Czech diabetology clinics"),
  },
  {
    name: "t1d_query_dataset",
    title: `Query any of the ${DATASET_COUNT} published Czech T1D datasets`,
    description: `Schema-validated query tool covering all ${DATASET_COUNT} tables in t1d-cz-data (7-insurer spending t1d-devices-by-insurer, DKA hospitalizations t1d-hospitalizations-e10-subcodes, 14-25 transition cohorts, onset age, pediatric age bands, Baqsimi/Fiasp products, CDS networks, specialties). For medical device catalog lookups, prefer t1d_search_vzp_devices; for insulin products, pass year=2025 for the latest full year.`,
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
    description: "Cohort boundaries, SDC < 5 disclosure rules, and citation format.",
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
