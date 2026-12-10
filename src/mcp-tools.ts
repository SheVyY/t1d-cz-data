// Catalog, NDR epidemiological trends, joined district care, generic multi-table query,
// and top-level MCP tool/resource dispatcher. Zero Node-only imports (Edge-safe).
import { formatTimeRangeEn, renderLlmsTxt, type LlmsSummaryInput } from "./llms-txt.ts";
import {
  buildClinicalCaveats,
  findKnownDataGaps,
  renderDataGapsMarkdown,
} from "./mcp-clinical-caveats.ts";
import { filterByDistrict, isNationwideQuery, matchesWordOrStem, norm } from "./mcp-geo.ts";
import {
  assertAllowedKeys,
  clip,
  errorResult,
  extractDataGeneratedAt,
  loadAllowedJson,
  loadStrictLatest,
  MCP_LICENSE,
  okResult,
  optBool,
  optEnum,
  optInt,
  optString,
  paginate,
  portalUrl,
  resolveRegionOrError,
  SCHEMA_BY_NAME,
  schemaNote,
  type McpDataLoader,
  type McpResourceReadResult,
  type McpToolResult,
} from "./mcp-helpers.ts";
import { toolQueryDataset } from "./mcp-query-tool.ts";
import { toolFindClinics } from "./mcp-market-clinics.ts";
import {
  toolGetSuklDispensing,
  toolGetVzpChangelog,
  toolSearchVzpDevices,
} from "./mcp-market-tools.ts";
import {
  DISTRICT_COHORTS,
  MCP_SERVER_INSTRUCTIONS,
  SEX_VALUES,
  TREND_COHORTS,
} from "./mcp-tool-defs.ts";

export type { McpDataLoader, McpResourceReadResult, McpToolResult };

/** Maps common Czech/English inflected stems to canonical search tokens in dataset metadata. */
const CATALOG_SYNONYMS: Readonly<Record<string, readonly string[]>> = {
  okresy: ["okres", "district"],
  okresu: ["okres", "district"],
  kraje: ["kraj", "region"],
  kraju: ["kraj", "region"],
  deti: ["det", "pediatric", "paediatric", "youth"],
  children: ["youth", "pediatric", "paediatric", "det"],
  pediatric: ["pediatric", "paediatric", "youth"],
  paediatric: ["pediatric", "paediatric", "youth"],
  pumpa: ["pump"],
  pumpy: ["pump"],
  senzor: ["sensor", "cgm", "senzor"],
  senzory: ["sensor", "cgm", "senzor"],
  pojistovny: ["insurer", "pojistovn"],
  pojistovna: ["insurer", "pojistovn"],
  spending: ["insurer", "czk", "uhrad"],
  cost: ["insurer", "czk", "uhrad", "copay"],
  doplatek: ["copay", "doplat", "vzp"],
  doplatky: ["copay", "doplat", "vzp"],
  doctor: ["clinic", "practi", "specialty", "pracovist"],
  doctors: ["clinic", "practi", "specialty", "pracovist"],
  lekar: ["clinic", "specialty", "pracovist", "odbornost"],
  inzulin: ["insulin", "inzulin"],
};

async function toolListDatasets(
  args: Record<string, unknown>,
  loader: McpDataLoader
): Promise<McpToolResult> {
  assertAllowedKeys("t1d_list_datasets", args, ["query", "section", "include_details"]);
  const query = optString(args, "query");
  const section = optEnum(args, "section", ["1", "2", "3", "4", "5", "6"] as const);
  const includeDetailsArg =
    args["include_details"] === undefined ? undefined : optBool(args, "include_details", false);
  const metrics = await loadAllowedJson<LlmsSummaryInput>(loader, "summary-metrics.json");
  const qNorm = query ? norm(query) : null;
  const qTokens = qNorm ? qNorm.split(/\s+/).filter(Boolean) : [];

  const matched = metrics.datasets.filter((ds) => {
    if (section && ds.section !== section) return false;
    if (qTokens.length === 0) return true;
    const spec = SCHEMA_BY_NAME.get(ds.name);
    const haystack = norm(
      `${ds.name} ${ds.titleCs} ${ds.titleEn} ${spec?.descriptionCs ?? ""} ${spec?.methodologyNoteCs ?? ""}`
    );
    return qTokens.every((tok) => {
      const alts = CATALOG_SYNONYMS[tok] ?? [tok];
      return alts.some((alt) => matchesWordOrStem(haystack, alt));
    });
  });

  const knownGaps = qNorm ? findKnownDataGaps(qNorm) : [];
  if (matched.length === 0 && knownGaps.length > 0) {
    return okResult(
      `Not available in Czech public registers for query="${clip(query ?? "")}". Do NOT estimate or invent figures from memory.`,
      {
        dataset: "GAPS.md",
        license: MCP_LICENSE,
        source_url: portalUrl("docs/metodika.html#chybejici"),
        data_generated_at: extractDataGeneratedAt(metrics),
        available_in_public_registers: false,
        do_not_fabricate: true,
        caveats: [
          "ZERO-FABRICATION: This metric is not published in Czech public open registers (t1d-cz-data). State explicitly that the data is unavailable; never guess from memory.",
        ],
        known_data_gaps: knownGaps.map((g) => ({
          id: g.id,
          topic: g.topic,
          what_is_missing: g.what_is_missing,
          what_is_available_instead: g.what_is_available_instead,
        })),
        total_matched: 0,
        datasets: [],
      }
    );
  }

  if (matched.length === 0) {
    return errorResult(
      `No datasets matched query="${clip(query ?? "")}" section="${section ?? ""}". Omit filters to list all ${metrics.datasets.length} datasets or read t1d://data-gaps; never invent missing statistics.`
    );
  }

  const includeDetails = includeDetailsArg ?? matched.length <= 8;
  const datasets = matched.map((ds) => {
    const spec = SCHEMA_BY_NAME.get(ds.name);
    return {
      name: ds.name,
      section: ds.section,
      title_en: ds.titleEn,
      row_count: ds.rowCount,
      time_range: formatTimeRangeEn(ds.timeRange),
      sdc_mode: ds.sdcModeCs,
      ...(includeDetails
        ? {
            title_cs: ds.titleCs,
            columns: spec ? spec.fields.map((f) => f.name) : [],
            methodology_note_cs: schemaNote(ds.name),
            json_url: portalUrl(`data/processed/${ds.name}.json`),
            csv_url: portalUrl(`data/processed/${ds.name}.csv`),
            parquet_url: portalUrl(`data/parquet/${ds.name}.parquet`),
          }
        : {}),
    };
  });

  return okResult(
    `Matched ${datasets.length} of ${metrics.datasets.length} published Czech T1D datasets.`,
    {
      dataset: "summary-metrics",
      license: MCP_LICENSE,
      source_url: portalUrl("data/CATALOG.md"),
      // One pattern instead of a URL per entry keeps the full listing under the 16 KB guard.
      parquet_url_pattern: portalUrl("data/parquet/{name}.parquet"),
      data_generated_at: extractDataGeneratedAt(metrics),
      caveats: [
        "Pass include_details=true or query a specific table via t1d_query_dataset to read full methodological caveats before citing counts.",
        "Never sum unique patients across rows in UZIS NRHZS tables (NR-04-82, NR-04-80, NR-04-77).",
      ],
      ...(knownGaps.length > 0
        ? {
            known_data_gaps: knownGaps.map((g) => ({
              id: g.id,
              topic: g.topic,
              what_is_missing: g.what_is_missing,
              what_is_available_instead: g.what_is_available_instead,
            })),
          }
        : {}),
      total_matched: datasets.length,
      datasets,
    }
  );
}

async function toolGetTrends(
  args: Record<string, unknown>,
  loader: McpDataLoader
): Promise<McpToolResult> {
  assertAllowedKeys("t1d_get_trends", args, [
    "cohort",
    "sex",
    "from_year",
    "to_year",
    "include_strict_all_age",
  ]);
  const cohort = optEnum(args, "cohort", TREND_COHORTS, "youth_0_19_insulin_only")!;
  const sex = optEnum(args, "sex", SEX_VALUES, "all")!;
  const fromYear = optInt(args, "from_year", 2010, 2035);
  const toYear = optInt(args, "to_year", 2010, 2035);
  if (fromYear !== undefined && toYear !== undefined && fromYear > toYear) {
    return errorResult(
      `Invalid year range: from_year (${fromYear}) is greater than to_year (${toYear}).`
    );
  }
  const includeStrict = optBool(args, "include_strict_all_age", true);

  const file = sex === "all" ? "t1d-ndr-trends.json" : "t1d-ndr-trends-by-sex.json";
  const dataset = sex === "all" ? "t1d-ndr-trends" : "t1d-ndr-trends-by-sex";
  const doc = await loadAllowedJson<{
    rows: Array<Record<string, unknown> & { year: number; cohort: string; sex?: string }>;
  }>(loader, file);

  const cohortYears = [
    ...new Set(doc.rows.filter((r) => r.cohort === cohort).map((r) => r.year)),
  ].sort((a, b) => a - b);
  const rows = doc.rows.filter((r) => {
    if (r.cohort !== cohort) return false;
    if (sex !== "all" && r.sex !== sex) return false;
    if (fromYear !== undefined && r.year < fromYear) return false;
    if (toYear !== undefined && r.year > toYear) return false;
    return true;
  });

  if (rows.length === 0) {
    const minY = cohortYears[0];
    const maxY = cohortYears[cohortYears.length - 1];
    return errorResult(
      `No NDR rows for cohort="${cohort}", sex="${sex}" in the requested year range. Published years in this snapshot: ${minY}-${maxY}. Do NOT extrapolate, forecast, or invent figures for unpublished years.`
    );
  }

  const latestPublishedYear = cohortYears[cohortYears.length - 1];
  const strictLatest = includeStrict ? await loadStrictLatest(loader) : null;
  const spec = SCHEMA_BY_NAME.get(dataset);
  const cols = spec ? spec.fields.map((f) => f.name) : [];
  const caveats = buildClinicalCaveats(dataset, schemaNote(dataset), rows, cols);
  if (toYear !== undefined && latestPublishedYear !== undefined && toYear > latestPublishedYear) {
    caveats.unshift(
      `UNPUBLISHED YEARS REQUESTED: Requested to_year=${toYear} exceeds the latest published year (${latestPublishedYear}) in ${dataset}; years after ${latestPublishedYear} are not yet published. Do NOT extrapolate, forecast, or invent figures for unpublished years.`
    );
  }
  return okResult(`Returned ${rows.length} annual NDR rows for cohort=${cohort}, sex=${sex}.`, {
    dataset,
    license: MCP_LICENSE,
    source_url: portalUrl(
      sex === "all" ? "docs/index.html#sekce-trendy" : "docs/index.html#zeny-muzi"
    ),
    data_generated_at: extractDataGeneratedAt(doc),
    caveats,
    cohort,
    sex,
    available_years: [cohortYears[0], cohortYears[cohortYears.length - 1]],
    strict_all_age_latest: strictLatest,
    rows,
  });
}

async function toolGetDistrictCare(
  args: Record<string, unknown>,
  loader: McpDataLoader
): Promise<McpToolResult> {
  assertAllowedKeys("t1d_get_district_care", args, [
    "district",
    "region",
    "cohort",
    "limit",
    "offset",
  ]);
  const district = optString(args, "district");
  const region = optString(args, "region");
  const cohort = optEnum(args, "cohort", DISTRICT_COHORTS, "youth_0_19_insulin_only")!;
  const limit = optInt(args, "limit", 1, 25) ?? 15;
  const offset = optInt(args, "offset", 0, 76) ?? 0;

  const [ndrDoc, clinicsDoc, commutingDoc] = await Promise.all([
    loadAllowedJson<{
      rows: Array<
        Record<string, unknown> & {
          district_code: string;
          district_name: string;
          region_code: string;
          region_name: string;
          cohort: string;
        }
      >;
    }>(loader, "t1d-ndr-by-district.json"),
    loadAllowedJson<{ rows: Array<Record<string, unknown> & { district_code: string }> }>(
      loader,
      "t1d-clinics-by-district.json"
    ),
    loadAllowedJson<{
      rows: Array<
        Record<string, unknown> & { district_code: string; year: number; category: string }
      >;
    }>(loader, "t1d-device-commuting-by-district.json"),
  ]);

  const clinicsByDistrict = new Map(clinicsDoc.rows.map((r) => [r.district_code, r]));
  const latestCommuteYear = Math.max(...commutingDoc.rows.map((r) => r.year));
  const commuteByDistrict = new Map<string, Record<string, unknown>>();
  for (const r of commutingDoc.rows) {
    if (r.year !== latestCommuteYear) continue;
    const entry = commuteByDistrict.get(r.district_code) ?? {};
    entry[r.category] = {
      total_packages: r["total_packages"],
      out_of_district_prescribing_pct: r["out_of_district_prescribing_pct"],
      top_dest_district_name: r["top_dest_district_name"],
      suppression_flag: r["suppression_flag"],
    };
    commuteByDistrict.set(r.district_code, entry);
  }

  const inCohort = ndrDoc.rows.filter((r) => r.cohort === cohort);
  const regionNameByCode = new Map<string, string>();
  for (const r of inCohort) {
    if (!regionNameByCode.has(r.region_code)) regionNameByCode.set(r.region_code, r.region_name);
  }
  let resolvedRegionCode: string | null = null;
  if (region && !isNationwideQuery(region)) {
    const regRes = resolveRegionOrError(
      regionNameByCode,
      region,
      "Czech region",
      'Use a NUTS-3 code (e.g. "CZ064") or region name (e.g. "South Moravia", "Pardubice", "Prague", or "CZ").'
    );
    if (!regRes.ok) return regRes.error;
    resolvedRegionCode = regRes.code;
  }
  const inRegion = resolvedRegionCode
    ? inCohort.filter((r) => r.region_code === resolvedRegionCode)
    : inCohort;

  const matched = district
    ? filterByDistrict(
        inRegion,
        district,
        (r) => r.district_code,
        (r) => r.district_name
      )
    : inRegion;

  if (matched.length === 0) {
    return errorResult(
      `No Czech district matched district="${clip(district ?? "")}"${region ? ` within region="${clip(region)}"` : ""}. Use a Czech or English district name (e.g. "Prague", "Karlovy Vary", "Brno-venkov") or LAU-1 code (e.g. "CZ0643").`
    );
  }

  const page = paginate(
    matched,
    offset,
    limit,
    "Pass offset=next_offset or narrow by district/region to inspect more districts.",
    76
  );
  const slice = page.slice.map((r) => {
    const clinic = clinicsByDistrict.get(r.district_code);
    return {
      district_code: r.district_code,
      district_name: r.district_name,
      region_code: r.region_code,
      region_name: r.region_name,
      year: r["year"],
      suppression_flag: r["suppression_flag"],
      patients: r["patients"],
      with_any_sensor: r["with_any_sensor"],
      pct_any_sensor: r["pct_any_sensor"],
      cgm_share_ci_low: r["cgm_share_ci_low"],
      cgm_share_ci_high: r["cgm_share_ci_high"],
      with_pump: r["with_pump"],
      pct_pump: r["pct_pump"],
      pct_pump_ci_low: r["pct_pump_ci_low"],
      pct_pump_ci_high: r["pct_pump_ci_high"],
      clinics: clinic
        ? {
            total_sites: clinic["total_sites"],
            adult_diabetology_sites: clinic["adult_diabetology_sites"],
            paediatric_diabetology_sites: clinic["paediatric_diabetology_sites"],
          }
        : null,
      commuting_latest_year: latestCommuteYear,
      device_commuting: commuteByDistrict.get(r.district_code) ?? null,
    };
  });

  return okResult(
    `Returned ${slice.length} of ${matched.length} matched Czech districts (cohort=${cohort}, offset=${offset}).`,
    {
      dataset: "t1d-ndr-by-district + t1d-clinics-by-district + t1d-device-commuting-by-district",
      license: MCP_LICENSE,
      source_url: portalUrl("docs/okresy.html"),
      data_generated_at: extractDataGeneratedAt(ndrDoc, clinicsDoc, commutingDoc),
      caveats: [
        "IMPORTANT ON NULL (SDC < 5): A null count does NOT mean fewer than 5 patients have the device; complementary suppression also hides high-adoption cells when total - count is 1-4 (e.g. nearly all children have a sensor). Never claim a null means < 5 or 0; state only that it is suppressed for privacy.",
        "MIXED DENOMINATORS WARNING: device_commuting (UZIS NR-04-46) counts dispensed device PACKAGES across ALL ages and diagnoses including T2D (not only the selected NDR cohort or unique patients). Sum of 77 districts in NDR excludes CZ099 unknown-residence patients.",
        "NRPZS VS CENDA: paediatric_diabetology_sites=0 reflects standalone NRPZS specialty registration only (28 sites nationally); regional hospitals in the CENDA pediatric network often file under general paediatrics or adult diabetology.",
        ...(cohort === "insulin_only_all"
          ? [
              "ADULT T2D CONTAMINATION: cohort='insulin_only_all' includes older adults (40+/60+) with insulin-treated T2D.",
            ]
          : []),
        "INSULIN-ONLY REGISTER PROXY: NDR cohorts identify patients on insulin-only therapy in insurance claims, not laboratory-confirmed (autoantibody/C-peptide) type 1 diabetes; do not describe them as laboratory-confirmed T1D.",
        "Do not rank districts as better or worse: small denominators have wide 95% Wilson score CIs and regional hub cities serve surrounding districts (ecological fallacy).",
        schemaNote("t1d-ndr-by-district"),
        "Statistical open data only: never rank districts or clinics as best/worst and never provide medical diagnosis, insulin dosing advice, or product/clinic recommendations.",
      ].filter(Boolean),
      cohort,
      ...page.meta,
      districts: slice,
    }
  );
}

/** Dispatches a validated MCP tools/call invocation to the corresponding read-only query handler. */
export async function executeMcpTool(
  name: string,
  rawArgs: unknown,
  loader: McpDataLoader
): Promise<McpToolResult> {
  if (
    rawArgs !== undefined &&
    (rawArgs === null || typeof rawArgs !== "object" || Array.isArray(rawArgs))
  ) {
    return errorResult("Tool 'arguments' must be a JSON object.");
  }
  const args = (rawArgs ?? {}) as Record<string, unknown>;
  try {
    switch (name) {
      case "t1d_list_datasets":
        return await toolListDatasets(args, loader);
      case "t1d_get_trends":
        return await toolGetTrends(args, loader);
      case "t1d_get_district_care":
        return await toolGetDistrictCare(args, loader);
      case "t1d_search_vzp_devices":
        return await toolSearchVzpDevices(args, loader);
      case "t1d_get_vzp_changelog":
        return await toolGetVzpChangelog(args, loader);
      case "t1d_get_sukl_dispensing":
        return await toolGetSuklDispensing(args, loader);
      case "t1d_find_clinics":
        return await toolFindClinics(args, loader);
      case "t1d_query_dataset":
        return await toolQueryDataset(args, loader);
      default:
        return errorResult(
          `Unknown tool "${clip(name, 48)}". Call tools/list to inspect available t1d-cz-data tools.`
        );
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errorResult(msg);
  }
}

/** Distinguishes unknown MCP resource URIs (-32602 Invalid params) from upstream I/O errors (-32603). */
export class McpUnknownResourceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "McpUnknownResourceError";
  }
}

/** Serves read-only MCP resources (t1d://data-gaps, t1d://llms.txt, t1d://methodology-rules, t1d://catalog). */
export async function readMcpResource(
  uri: string,
  loader: McpDataLoader
): Promise<McpResourceReadResult> {
  if (uri === "t1d://data-gaps") {
    return {
      contents: [{ uri, mimeType: "text/markdown", text: renderDataGapsMarkdown() }],
    };
  }
  if (uri === "t1d://methodology-rules") {
    return {
      contents: [{ uri, mimeType: "text/plain", text: MCP_SERVER_INSTRUCTIONS }],
    };
  }
  if (uri === "t1d://llms.txt") {
    const [metrics, strictLatest] = await Promise.all([
      loadAllowedJson<LlmsSummaryInput>(loader, "summary-metrics.json"),
      loadStrictLatest(loader),
    ]);
    return {
      contents: [{ uri, mimeType: "text/markdown", text: renderLlmsTxt(metrics, strictLatest) }],
    };
  }
  if (uri === "t1d://catalog") {
    const metrics = await loadAllowedJson<LlmsSummaryInput>(loader, "summary-metrics.json");
    return {
      contents: [{ uri, mimeType: "application/json", text: JSON.stringify(metrics) }],
    };
  }
  throw new McpUnknownResourceError(
    `Unknown resource URI: "${clip(uri, 64)}". Call resources/list for available URIs.`
  );
}
