// NRPZS clinic-finder MCP tool, split from mcp-market-tools.ts to keep modules small.
import { filterByDistrict, isNationwideQuery, pragueDistrictHint } from "./mcp-geo.ts";
import {
  assertAllowedKeys,
  clip,
  countBy,
  errorResult,
  loadAllowedJson,
  okResult,
  optBool,
  optInt,
  optString,
  paginate,
  portalUrl,
  resolveRegionOrError,
  schemaNote,
  withoutEmpty,
  type McpDataLoader,
  type McpToolResult,
} from "./mcp-helpers.ts";
import { answerProof } from "./mcp-provenance.ts";
import { closestPlaces, matchMunicipalities } from "./mcp-municipality.ts";
import { nearestSites } from "./mcp-nearest-sites.ts";

interface NetworkRow {
  region_code: string;
  region_name: string;
  adult_centres: number;
  paediatric_centres: number;
}

/** Asked for "centres", assistants gave the number of all practices, so the real number is here. */
function centresNote(rows: readonly NetworkRow[]): string {
  const rule =
    "ASKED FOR CENTRES? These sites are ordinary practices and hospitals. Centres accredited by the Czech Diabetes Society are far fewer and not marked here";
  const more = "Table: t1d-cds-networks-by-region.";
  if (rows.length === 0 || rows.length > 3) return `${rule}. ${more}`;
  const counts = rows.map(
    (r) => `${r.region_name} has ${r.adult_centres} adult and ${r.paediatric_centres} paediatric`
  );
  return `${rule}: ${counts.join("; ")}. ${more}`;
}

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

  const [doc, districtDoc, networks] = await Promise.all([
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
        paediatric_diabetology_sites: number;
      }>;
    }>(loader, "t1d-clinics-by-district.json"),
    loadAllowedJson<{ rows: NetworkRow[] }>(loader, "t1d-cds-networks-by-region.json"),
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
      const close = closestPlaces(
        district,
        districtDoc.rows.map((d) => d.district_name)
      );
      const hint = close.length > 0 ? ` Closest districts: ${close.join(", ")}.` : "";
      return errorResult(
        `Unknown Czech district "${clip(district)}".${hint} Use a LAU-1 code (e.g. "CZ0643") or Czech/English district name (e.g. "Prague", "Karlovy Vary", "Brno-venkov").${pragueDistrictHint(district)}`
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

  const towns = municipality
    ? matchMunicipalities(new Set(doc.rows.map((r) => r.municipality)), municipality)
    : null;
  // Zero here would read as "no care in this town", so an unknown name is an error with a way out.
  if (municipality && towns?.names.size === 0) {
    const close =
      towns.suggestions.length > 0 ? ` Closest names here: ${towns.suggestions.join(", ")}.` : "";
    return errorResult(
      `No institutional site in this register has municipality="${clip(municipality)}": either there is none, or the name is written differently.${close} Try district or region instead. Private practices under a doctor name are not listed here, find them at nrpzs.uzis.cz.`
    );
  }
  const inArea = doc.rows.filter((r) => {
    if (resolvedRegionCode && r.region_code !== resolvedRegionCode) return false;
    if (allowedDistrictCodes && !allowedDistrictCodes.has(r.district_code)) return false;
    if (towns && !towns.names.has(r.municipality)) return false;
    return true;
  });
  const matched = paediatricOnly ? inArea.filter((r) => r.paediatric) : inArea;
  // Most districts have no such site, and a family then needs to know where the next one is.
  const nearest =
    paediatricOnly && matched.length === 0
      ? nearestSites(
          inArea,
          doc.rows.filter((r) => r.paediatric)
        )
      : [];

  // A local count keeps anyone from reading the national number as one town or district.
  const countExcluded = (
    inArea: (r: { region_code: string; district_code: string }) => boolean
  ): number => {
    const all = districtDoc.rows
      .filter(inArea)
      .reduce(
        (sum, d) => sum + (paediatricOnly ? d.paediatric_diabetology_sites : d.total_sites),
        0
      );
    const listed = doc.rows.filter((r) => inArea(r) && (!paediatricOnly || r.paediatric)).length;
    return Math.max(0, all - listed);
  };
  const localExcluded =
    !municipality && (resolvedRegionCode || allowedDistrictCodes)
      ? countExcluded(
          (r) =>
            (!resolvedRegionCode || r.region_code === resolvedRegionCode) &&
            (!allowedDistrictCodes || allowedDistrictCodes.has(r.district_code))
        )
      : null;
  // Private practices are published per district only, so a town gets the number of its district.
  const townDistricts = new Set(towns ? matched.map((r) => r.district_code) : []);
  const townNote =
    townDistricts.size > 0 && townDistricts.size <= 3
      ? `${countExcluded((r) => townDistricts.has(r.district_code))} more private practices are registered in the whole district (${[...townDistricts].map((code) => districtNameByCode.get(code) ?? code).join(", ")}); their towns are not published here.`
      : "";

  const page = paginate(
    matched,
    offset,
    limit,
    "Pass offset=next_offset or filter by district/municipality to inspect remaining sites.",
    1000
  );
  const clinics = page.slice.map(({ site_id: _id, lat: _lat, lon: _lon, ...r }) =>
    withoutEmpty({
      ...r,
      registered_for: [r.adult && "diabetology", r.paediatric && "paediatric diabetology"]
        .filter(Boolean)
        .join(", "),
      region_name: regionNameByCode.get(r.region_code) ?? null,
      district_name: districtNameByCode.get(r.district_code) ?? null,
    })
  );

  return okResult(
    `Returned ${clinics.length} of ${matched.length} institutional care sites. Every one is registered with diabetology; a missing phone or web is not in the register.`,
    {
      dataset: "t1d-clinics-sites",
      ...(await answerProof(loader, {
        tables: ["t1d-clinics-sites"],
        page: "data/processed/t1d-clinics-sites.csv",
        docs: [doc, districtDoc],
      })),
      portal_url: portalUrl("docs/okresy.html"),
      // Assistants counted the types by themselves and got them wrong.
      sites_by_type: countBy(matched, (r) => String(r["facility_type"])),
      caveats: [
        `${doc.excludedNaturalPersonSites} private practices nationwide run under a doctor name are intentionally excluded for GDPR privacy${localExcluded !== null ? ` (${localExcluded} in this filtered area)` : ""}; find them in the official state register nrpzs.uzis.cz.`,
        townNote,
        "CALL BEFORE GOING: the register does not say whether a site takes new patients, so tell the user to check by phone.",
        centresNote(
          networks.rows.filter((r) => inArea.some((site) => site.region_code === r.region_code))
        ),
        "PLACES, NOT DOCTORS: no registered place in an area does not mean no care there; children are often treated under general paediatrics.",
        "INSTITUTIONS ONLY: this list is shorter than clinics.total_sites in t1d_get_district_care, which also counts private practices.",
        "paediatric=true reflects only standalone NRPZS specialty registration (28 sites nationally, 27 institutional listed here); regional children's centres in the CENDA network (https://www.detskydiabetes.cz) are often registered under general paediatrics or adult diabetology in NRPZS.",
        ...(paediatricOnly
          ? [
              "With paediatric_only=true, excluded_natural_person_sites_local counts paediatric practices only (nationally 1 of 28 standalone paediatric sites is a private practice), while excluded_natural_person_sites_national covers all of them.",
            ]
          : []),
        ...(matched.length === 0 && paediatricOnly
          ? [
              `0 standalone paediatric-specialty NRPZS sites matched here.${nearest.length > 0 ? " nearest_paediatric_sites lists the closest ones elsewhere, by straight line from the middle of this area, not by road and not as a recommendation." : ""} Re-run without paediatric_only=true to see regional hospitals in this area, and check the CENDA pediatric network directory (https://www.detskydiabetes.cz).`,
            ]
          : []),
        ...(matched.length === 0 && municipality && !paediatricOnly
          ? [
              `The town exists in this list, but none of its sites fit the other filters. Drop region or district, or check nrpzs.uzis.cz for private practices.`,
            ]
          : []),
        schemaNote("t1d-clinics-sites"),
      ].filter(Boolean),
      excluded_natural_person_sites_national: doc.excludedNaturalPersonSites,
      excluded_natural_person_sites_local: localExcluded,
      ...(nearest.length > 0
        ? {
            nearest_paediatric_sites: nearest.map(({ site, km }) =>
              withoutEmpty({
                name: site["name"],
                municipality: site.municipality,
                district_name: districtNameByCode.get(site.district_code) ?? null,
                region_name: regionNameByCode.get(site.region_code) ?? null,
                straight_line_km: km,
                phone: site["phone"],
                web: site["web"],
              })
            ),
          }
        : {}),
      ...page.meta,
      clinics,
    }
  );
}
