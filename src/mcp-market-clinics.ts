// NRPZS clinic-finder MCP tool, split from mcp-market-tools.ts to keep modules small.
import { filterByDistrict, isNationwideQuery, norm, normPlace } from "./mcp-geo.ts";
import {
  assertAllowedKeys,
  clip,
  errorResult,
  extractDataGeneratedAt,
  loadAllowedJson,
  MCP_LICENSE,
  okResult,
  optBool,
  optInt,
  optString,
  paginate,
  portalUrl,
  resolveRegionOrError,
  schemaNote,
  type McpDataLoader,
  type McpToolResult,
} from "./mcp-helpers.ts";

export async function toolFindClinics(
  args: Record<string, unknown>,
  loader: McpDataLoader
): Promise<McpToolResult> {
  assertAllowedKeys("t1d_find_clinics", args, [
    "region",
    "district",
    "municipality",
    "paediatric_only",
    "limit",
    "offset",
  ]);
  const region = optString(args, "region");
  const district = optString(args, "district");
  const municipality = optString(args, "municipality");
  const paediatricOnly = optBool(args, "paediatric_only", false);
  const limit = optInt(args, "limit", 1, 50) ?? 20;
  const offset = optInt(args, "offset", 0, 1000) ?? 0;

  const [doc, districtDoc] = await Promise.all([
    loadAllowedJson<{
      excludedNaturalPersonSites: number;
      rows: Array<
        Record<string, unknown> & {
          region_code: string;
          district_code: string;
          municipality: string;
          paediatric: boolean;
        }
      >;
    }>(loader, "t1d-clinics-sites.json"),
    loadAllowedJson<{
      rows: Array<{
        region_code: string;
        region_name: string;
        district_code: string;
        district_name: string;
        total_sites: number;
      }>;
    }>(loader, "t1d-clinics-by-district.json"),
  ]);

  const regionNameByCode = new Map(districtDoc.rows.map((r) => [r.region_code, r.region_name]));
  const districtNameByCode = new Map(
    districtDoc.rows.map((r) => [r.district_code, r.district_name])
  );

  let resolvedRegionCode: string | null = null;
  if (region && !isNationwideQuery(region)) {
    const regRes = resolveRegionOrError(
      regionNameByCode,
      region,
      "Czech region",
      'Use a NUTS-3 code (e.g. "CZ010", "CZ064") or Czech/English region name (e.g. "Prague", "South Moravia", "Pardubice", "Karlovy Vary").'
    );
    if (!regRes.ok) return regRes.error;
    resolvedRegionCode = regRes.code;
  }

  let allowedDistrictCodes: Set<string> | null = null;
  if (district) {
    const matchedDists = filterByDistrict(
      districtDoc.rows,
      district,
      (r) => r.district_code,
      (r) => r.district_name
    );
    if (matchedDists.length === 0) {
      return errorResult(
        `Unknown Czech district "${clip(district)}". Use a LAU-1 code (e.g. "CZ0643") or Czech/English district name (e.g. "Prague", "Karlovy Vary", "Brno-venkov").`
      );
    }
    const scopedDists = resolvedRegionCode
      ? matchedDists.filter((d) => d.region_code === resolvedRegionCode)
      : matchedDists;
    if (scopedDists.length === 0) {
      return errorResult(
        `Contradictory filter: district "${clip(district)}" does not belong to region "${clip(region ?? "")}". Omit one filter or pass the matching region.`
      );
    }
    allowedDistrictCodes = new Set(scopedDists.map((d) => d.district_code));
  }

  const mNorm = municipality ? normPlace(municipality) : null;
  const matched = doc.rows.filter((r) => {
    if (resolvedRegionCode && r.region_code !== resolvedRegionCode) return false;
    if (allowedDistrictCodes && !allowedDistrictCodes.has(r.district_code)) return false;
    if (mNorm && !norm(r.municipality).includes(mNorm)) return false;
    if (paediatricOnly && !r.paediatric) return false;
    return true;
  });

  // Compute local excluded private-practice count when scoped to a region or district so
  // users never misread the national 221 count as belonging to one town/district.
  let localExcluded: number | null = null;
  if (!municipality && (resolvedRegionCode || allowedDistrictCodes)) {
    const inArea = (r: { region_code: string; district_code: string }): boolean =>
      (!resolvedRegionCode || r.region_code === resolvedRegionCode) &&
      (!allowedDistrictCodes || allowedDistrictCodes.has(r.district_code));
    const totalAllScoped = districtDoc.rows
      .filter(inArea)
      .reduce((acc, d) => acc + d.total_sites, 0);
    const totalInstScoped = doc.rows.filter(inArea).length;
    localExcluded = Math.max(0, totalAllScoped - totalInstScoped);
  }

  const page = paginate(
    matched,
    offset,
    limit,
    "Pass offset=next_offset or filter by district/municipality to inspect remaining sites.",
    1000
  );
  const clinics = page.slice.map((r) => ({
    ...r,
    region_name: regionNameByCode.get(r.region_code) ?? null,
    district_name: districtNameByCode.get(r.district_code) ?? null,
  }));

  return okResult(
    `Returned ${clinics.length} of ${matched.length} institutional diabetology care sites.`,
    {
      dataset: "t1d-clinics-sites",
      license: MCP_LICENSE,
      source_url: portalUrl("data/processed/t1d-clinics-sites.json"),
      portal_url: portalUrl("docs/okresy.html"),
      data_generated_at: extractDataGeneratedAt(doc, districtDoc),
      caveats: [
        `${doc.excludedNaturalPersonSites} private practices nationwide run under a doctor name are intentionally excluded for GDPR privacy${localExcluded !== null ? ` (${localExcluded} in this filtered area)` : ""}; find them in the official state register nrpzs.uzis.cz.`,
        "paediatric=true reflects only standalone NRPZS specialty registration (28 sites nationally, 27 institutional listed here); regional children's centres in the CENDA network (https://www.detskydiabetes.cz) are often registered under general paediatrics or adult diabetology in NRPZS.",
        ...(paediatricOnly
          ? [
              "Note on excluded_natural_person_sites_local: this aggregate reflects all excluded natural-person diabetology practices in the filtered area across all specialties (not paediatric-only; nationally only 1 of 28 standalone paediatric diabetology sites is a natural-person practice).",
            ]
          : []),
        ...(matched.length === 0 && paediatricOnly
          ? [
              "0 standalone paediatric-specialty NRPZS sites matched here. Re-run without paediatric_only=true to see regional hospitals in this area, and check the CENDA pediatric network directory (https://www.detskydiabetes.cz).",
            ]
          : []),
        ...(matched.length === 0 && municipality && !paediatricOnly
          ? [
              `No institutional clinics matched municipality="${clip(municipality)}". Try filtering by district or region instead, or check nrpzs.uzis.cz for private practices.`,
            ]
          : []),
        schemaNote("t1d-clinics-sites"),
        "Statistical open data only: never rank clinics as best/worst and never provide medical diagnosis, insulin dosing advice, or personal clinic recommendations.",
      ].filter(Boolean),
      excluded_natural_person_sites_national: doc.excludedNaturalPersonSites,
      excluded_natural_person_sites_local: localExcluded,
      ...page.meta,
      clinics,
    }
  );
}
