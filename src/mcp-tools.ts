// Catalog, NDR epidemiological trends, joined district care, generic multi-table query,
// and top-level MCP tool/resource dispatcher. Zero Node-only imports (Edge-safe).
import { renderLlmsTxt, type LlmsSummaryInput } from "./llms-txt.ts";
import { toolGetMethodology } from "./mcp-methodology.ts";
import { answerProof } from "./mcp-provenance.ts";
import { toolListDatasets } from "./mcp-catalog.ts";
import { buildClinicalCaveats } from "./mcp-clinical-caveats.ts";
import { renderDataGapsMarkdown } from "./mcp-data-gaps.ts";
import { filterByDistrict, isNationwideQuery, pragueDistrictHint } from "./mcp-geo.ts";
import { closestPlaces } from "./mcp-municipality.ts";
import {
  assertAllowedKeys,
  clip,
  errorResult,
  loadAllowedJson,
  loadStrictLatest,
  McpInputError,
  okResult,
  optBool,
  optEnum,
  optInt,
  optString,
  paginate,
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
import { MCP_SERVER_INSTRUCTIONS } from "./mcp-instructions.ts";
import { DISTRICT_COHORTS, SEX_VALUES, TREND_COHORTS } from "./mcp-tool-defs.ts";
import { STRICT_ESTIMATE_RANGE } from "./t1d-estimate.ts";

export type { McpDataLoader, McpResourceReadResult, McpToolResult };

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
  const strictLatest = includeStrict ? await loadStrictLatest(loader, sex) : null;
  const spec = SCHEMA_BY_NAME.get(dataset);
  const cols = spec ? spec.fields.map((f) => f.name) : [];
  const caveats = buildClinicalCaveats(dataset, schemaNote(dataset), rows, cols);
  if (sex === "all") {
    caveats.push("WOMEN OR MEN ALONE: call this tool again with sex=female or sex=male.");
  }
  if (!cohort.startsWith("youth_")) {
    caveats.unshift(
      "NOT ADULTS ONLY: this group includes the children 0-19. For adults alone use t1d_query_dataset with dataset=t1d-ndr-age-sex-tech, which has shares by age band."
    );
    // "Fewer people with type 1 at diabetologists" was answered from this table, which cannot explain it.
    caveats.unshift(
      "PEOPLE SEEN BY DIABETOLOGISTS are not in this table. For them, and for why the number coded E10 fell since 2010, use t1d_query_dataset with dataset=t1d-patients-by-specialty."
    );
  }
  if (toYear !== undefined && latestPublishedYear !== undefined && toYear > latestPublishedYear) {
    caveats.unshift(
      `UNPUBLISHED YEARS REQUESTED: Requested to_year=${toYear} exceeds the latest published year (${latestPublishedYear}) in ${dataset}; years after ${latestPublishedYear} are not yet published. Do NOT extrapolate, forecast, or invent figures for unpublished years.`
    );
  }
  return okResult(`Returned ${rows.length} annual NDR rows for cohort=${cohort}, sex=${sex}.`, {
    dataset,
    ...(await answerProof(loader, {
      tables: strictLatest ? [dataset, "t1d-ndr-strict-insulin-only"] : [dataset],
      page: sex === "all" ? "docs/index.html#sekce-trendy" : "docs/index.html#zeny-muzi",
      docs: [doc],
      cohorts: [cohort],
    })),
    caveats,
    cohort,
    sex,
    available_years: cohortYears,
    strict_all_age_latest: strictLatest
      ? {
          ...strictLatest,
          definition:
            "register proxy, not a confirmed diagnosis: insulin and no other glucose-lowering medicine in any year since 2010",
          // The published range is for everyone, so it must not stand next to one sex.
          ...(sex === "all"
            ? {
                orientational_low: STRICT_ESTIMATE_RANGE.low,
                orientational_high: STRICT_ESTIMATE_RANGE.high,
              }
            : {}),
        }
      : null,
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
    const close = closestPlaces(
      district ?? "",
      inRegion.map((r) => r.district_name)
    );
    const hint = close.length > 0 ? ` Closest districts: ${close.join(", ")}.` : "";
    return errorResult(
      `No Czech district matched district="${clip(district ?? "")}"${region ? ` within region="${clip(region)}"` : ""}.${hint} Use a Czech or English district name (e.g. "Prague", "Karlovy Vary", "Brno-venkov") or LAU-1 code (e.g. "CZ0643").${pragueDistrictHint(district ?? "")}`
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
            both_diabetology_sites: clinic["both_diabetology_sites"],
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
      ...(await answerProof(loader, {
        tables: [
          "t1d-ndr-by-district",
          "t1d-clinics-by-district",
          "t1d-device-commuting-by-district",
        ],
        page: "docs/okresy.html",
        docs: [ndrDoc, clinicsDoc, commutingDoc],
        cohorts: [cohort],
      })),
      caveats: [
        "INTERVAL NAMES: cgm_share_ci_low and cgm_share_ci_high are the 95% interval of pct_any_sensor.",
        "HIDDEN FOR PRIVACY: an empty count here is not published. Large counts are hidden as well as small ones, so it says nothing about the size. Tell the user only that the number is not published to protect privacy; never call it zero, small or under some limit.",
        "MIXED DENOMINATORS WARNING: device_commuting (UZIS NR-04-46) counts dispensed device PACKAGES across ALL ages and diagnoses including T2D (not only the selected NDR cohort or unique patients). Sum of 77 districts in NDR excludes CZ099 unknown-residence patients.",
        "CLINIC COUNTS: total_sites = adult + paediatric - both_diabetology_sites, because one site can have both specialties. Private practices are included, so t1d_find_clinics (institutions only) lists fewer.",
        "NRPZS VS CENDA: paediatric_diabetology_sites=0 reflects standalone NRPZS specialty registration only (28 sites nationally); regional hospitals in the CENDA pediatric network often file under general paediatrics or adult diabetology.",
        ...(cohort === "insulin_only_all"
          ? [
              "ADULT T2D CONTAMINATION: cohort='insulin_only_all' includes older adults (40+/60+) with insulin-treated T2D.",
            ]
          : []),
        "INSULIN-ONLY REGISTER PROXY: NDR cohorts identify patients on insulin-only therapy in insurance claims, not laboratory-confirmed (autoantibody/C-peptide) type 1 diabetes; do not describe them as laboratory-confirmed T1D.",
        "Do not rank districts as better or worse: small denominators have wide 95% Wilson score CIs and regional hub cities serve surrounding districts (ecological fallacy).",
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
      case "t1d_get_methodology":
        return await toolGetMethodology(args, loader);
      case "t1d_query_dataset":
        return await toolQueryDataset(args, loader);
      default:
        return errorResult(
          `Unknown tool "${clip(name, 48)}". Call tools/list to inspect available t1d-cz-data tools.`
        );
    }
  } catch (err) {
    if (err instanceof McpInputError) return errorResult(err.message);
    // Anything else is our failure: the reader must not see internals or take it for "no data".
    return errorResult(
      "The data could not be loaded right now. Try again in a minute. Do NOT read this as zero or as missing data, and do NOT estimate the figures."
    );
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
