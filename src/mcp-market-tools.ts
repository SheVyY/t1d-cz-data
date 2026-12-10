// VZP reimbursement, SUKL pharmacy dispensing, and NRPZS clinic MCP tool handlers.
import {
  filterByDistrict,
  isNationwideQuery,
  isRegionCityAlias,
  norm,
  normPlace,
  normalizeVzpQuery,
  tokenMatchText,
  VZP_CATEGORY_PRIORITY,
  VZP_CATEGORY_SYNONYMS,
} from "./mcp-geo.ts";
import {
  assertAllowedKeys,
  clip,
  errorResult,
  extractDataGeneratedAt,
  loadAllowedJson,
  MCP_LICENSE,
  okResult,
  optBool,
  optEnum,
  optInt,
  optString,
  optVzpCode,
  paginate,
  portalUrl,
  resolveRegionOrError,
  sanitizeSuppressionFlag,
  schemaNote,
  type McpDataLoader,
  type McpToolResult,
} from "./mcp-helpers.ts";
import {
  CHANGELOG_CHANGE_TYPES,
  SUKL_CONTAINERS,
  SUKL_GLUCAGON_FORMS,
  SUKL_INSULIN_GROUPS,
  SUKL_KINDS,
  VZP_CATEGORIES,
} from "./mcp-tool-defs.ts";

export async function toolSearchVzpDevices(
  args: Record<string, unknown>,
  loader: McpDataLoader
): Promise<McpToolResult> {
  assertAllowedKeys("t1d_search_vzp_devices", args, [
    "vzp_code",
    "category",
    "query",
    "active_only",
    "limit",
    "offset",
  ]);
  const vzpCode = optVzpCode(args);
  const category = optEnum(args, "category", VZP_CATEGORIES);
  const rawQuery = optString(args, "query");
  const activeOnlyExplicit = args["active_only"] !== undefined && args["active_only"] !== null;
  const activeOnly = optBool(args, "active_only", true);
  const limit = optInt(args, "limit", 1, 50) ?? 20;
  const offset = optInt(args, "offset", 0, 1000) ?? 0;

  const doc = await loadAllowedJson<{
    rows: Array<
      Record<string, unknown> & {
        vzp_code: string;
        category: string;
        reimbursement_czk: number | null;
      }
    >;
  }>(loader, "vzp-diabetes-devices.json");

  const qNorm = rawQuery ? normalizeVzpQuery(rawQuery) : null;
  const mappedCategory = !category && qNorm ? VZP_CATEGORY_SYNONYMS[qNorm] : undefined;
  const effectiveCategory = category ?? mappedCategory;
  // Signal codes (0142942 etc.) always carry reimbursement_czk = 0 by statutory design;
  // do not hide them under default active_only=true unless the caller explicitly passed active_only.
  const isExactSevenDigitQuery = Boolean(qNorm && /^\d{7}$/.test(qNorm));
  const enforcePositiveReimb =
    activeOnly &&
    !vzpCode &&
    !((effectiveCategory === "cgm_signal_code" || isExactSevenDigitQuery) && !activeOnlyExplicit);

  const isCodeQuery = Boolean(qNorm && (/^\d{4,7}$/.test(qNorm) || /^05\./.test(qNorm)));
  const useTextSearch = Boolean(qNorm && !mappedCategory);
  const qTokens = useTextSearch && qNorm ? qNorm.split(/\s+/).filter(Boolean) : [];
  const qCompact = useTextSearch && qNorm ? qNorm.replace(/[^a-z0-9+]/g, "") : "";
  const isYpsoQuery = qCompact === "ypsopump";

  const scored: Array<{ row: (typeof doc.rows)[number]; score: number }> = [];
  for (const r of doc.rows) {
    if (vzpCode && r.vzp_code !== vzpCode) continue;
    if (effectiveCategory && r.category !== effectiveCategory) continue;
    // Exclude non-diabetes infusion pumps (CADD/immunoglobulins) from general queries unless requested.
    if (
      !effectiveCategory &&
      !vzpCode &&
      !isExactSevenDigitQuery &&
      r.category === "non_diabetes_infusion"
    ) {
      continue;
    }
    if (
      enforcePositiveReimb &&
      !(typeof r.reimbursement_czk === "number" && r.reimbursement_czk > 0)
    ) {
      continue;
    }
    let nameHit = false;
    if (useTextSearch && qNorm) {
      if (isCodeQuery) {
        if (
          r.vzp_code !== qNorm &&
          !norm(String(r["reimbursement_group"] ?? "")).startsWith(qNorm)
        ) {
          continue;
        }
        nameHit = true;
      } else {
        // Keep vzp_code and reimbursement_group OUT of free-text haystack so digits in "Libre 2" or
        // "Guardian 4" never falsely match code "5008431" or group "05.02.05.01".
        const nameNorm = norm(String(r["name"] ?? ""));
        const hay = norm(
          `${String(r["name"] ?? "")} ${String(r["supplement"] ?? "")} ${String(r["manufacturer_name"] ?? "")} ${String(r["distributor"] ?? "")}`
        );
        const hayCompact = hay.replace(/[^a-z0-9+]/g, "");
        const tokenMatch = qTokens.every((tok) => tokenMatchText(hay, tok));
        const compactMatch = qCompact.length >= 4 && hayCompact.includes(qCompact);
        // Include Ypsomed's mylife Loop-CamAPS FX pump (5015109) when patients search "YpsoPump".
        const ypsoAliasMatch =
          isYpsoQuery &&
          r.category === "insulin_pump" &&
          norm(String(r["manufacturer_name"] ?? "")).includes("ypsomed");
        if (!tokenMatch && !compactMatch && !ypsoAliasMatch) continue;
        nameHit =
          qTokens.every((tok) => tokenMatchText(nameNorm, tok)) ||
          (qCompact.length >= 4 && nameNorm.replace(/[^a-z0-9+]/g, "").includes(qCompact));
      }
    }
    const catPriority = VZP_CATEGORY_PRIORITY[r.category] ?? 99;
    // Prefer matching category > name match over supplement-only match > newer VZP code first (G7 before G6).
    const score = (effectiveCategory === r.category ? 0 : catPriority * 10) + (nameHit ? 0 : 3);
    scored.push({ row: r, score });
  }

  scored.sort((a, b) => {
    if (a.score !== b.score) return a.score - b.score;
    return b.row.vzp_code.localeCompare(a.row.vzp_code);
  });
  const matched = scored.map((s) => s.row);

  if (matched.length === 0 && vzpCode) {
    return errorResult(
      `No VZP Group 05 device found with vzp_code="${vzpCode}". Check the 7-digit code or search by brand/name with query.`
    );
  }

  const page = paginate(
    matched,
    offset,
    limit,
    "Pass offset=next_offset or narrow by category, query, or vzp_code.",
    1000
  );
  const devices = page.slice.map((r) => ({
    vzp_code: r.vzp_code,
    category: r.category,
    reimbursement_group: r["reimbursement_group"],
    name: r["name"],
    supplement: r["supplement"],
    manufacturer_name: r["manufacturer_name"],
    pack_size: r["pack_size"],
    unit: r["unit"],
    reimbursement_czk: r.reimbursement_czk,
    max_copay_czk: r["max_copay_czk"],
    unit_reimbursement_czk: r["unit_reimbursement_czk"],
    unit_max_copay_czk: r["unit_max_copay_czk"],
    max_price_czk: r["max_price_czk"],
    reimbursement_tier2_czk: r["reimbursement_tier2_czk"],
    annual_uhs_limit_czk: r["annual_uhs_limit_czk"],
    period_months: r["period_months"],
    quantity_limit: r["quantity_limit"],
    prescription_limit: r["prescription_limit"],
    approval_flag: r["approval_flag"],
    effective_date: r["effective_date"],
  }));

  const hasNonDiabetes = devices.some((d) => d.category === "non_diabetes_infusion");
  return okResult(`Returned ${devices.length} of ${matched.length} VZP Group 05 devices.`, {
    dataset: "vzp-diabetes-devices",
    license: MCP_LICENSE,
    source_url: portalUrl("docs/pomucky.html"),
    data_generated_at: extractDataGeneratedAt(doc),
    caveats: [
      ...(hasNonDiabetes ? [schemaNote("vzp-diabetes-devices")] : []),
      "REIMBURSEMENT RULES: annual_uhs_limit_czk (incl. 12% VAT, Act No. 288/2025 Sb.) is a SHARED annual cap across sensors, transmitters, and receivers; max_copay_czk=0 per pack does not guarantee 0 CZK/year if annual usage exceeds the cap. approval_flag='Z' requires reviewing physician (RL); for adult rtCGM first prescription, RL approval is tracked via cgm_signal_code (e.g. 0142942) rather than on sensor rows. prescription_limit='DIA' means diabetologist.",
      "Informational catalog extracted from public VZP PZT Group 05; never medical or dosing advice. Confirm current reimbursement with your insurer or diabetologist.",
      ...(matched.length === 0
        ? [
            enforcePositiveReimb
              ? "0 matching active items in Czech VZP Group 05: products outside VZP Group 05 (e.g. Omnipod) return total_matched=0, or the item may appear under a different codebook name; try active_only=false or a broader keyword."
              : "0 matching items (active or inactive) in Czech VZP Group 05: products outside VZP Group 05 (e.g. Omnipod) return total_matched=0, or the item may appear under a different codebook name.",
          ]
        : []),
    ].filter(Boolean),
    ...page.meta,
    devices,
  });
}

export async function toolGetVzpChangelog(
  args: Record<string, unknown>,
  loader: McpDataLoader
): Promise<McpToolResult> {
  assertAllowedKeys("t1d_get_vzp_changelog", args, [
    "edition",
    "category",
    "change_type",
    "vzp_code",
    "limit",
    "offset",
  ]);
  const edition = optInt(args, "edition", 1000, 9999);
  const category = optEnum(args, "category", VZP_CATEGORIES);
  const changeType = optEnum(args, "change_type", CHANGELOG_CHANGE_TYPES);
  const vzpCode = optVzpCode(args);
  const limit = optInt(args, "limit", 1, 50) ?? 25;
  const offset = optInt(args, "offset", 0, 1000) ?? 0;

  const doc = await loadAllowedJson<{
    editions?: Array<Record<string, unknown>>;
    rows: Array<
      Record<string, unknown> & {
        current_version: number;
        category: string;
        change_type: string;
        vzp_code: string;
      }
    >;
  }>(loader, "vzp-reimbursement-changelog.json");

  const comparedEditions = new Set<number>([
    ...doc.rows.map((r) => r.current_version),
    ...(doc.editions ?? [])
      .filter((e) => e["compared"] === true && typeof e["version"] === "number")
      .map((e) => e["version"] as number),
  ]);
  if (edition !== undefined && !comparedEditions.has(edition)) {
    const availEditions = [...comparedEditions].sort((a, b) => a - b);
    return errorResult(
      `VZP edition ${edition} is not a compared edition in this snapshot. Available compared editions: ${availEditions.join(", ")}.`
    );
  }

  const matched = doc.rows.filter((r) => {
    if (edition !== undefined && r.current_version !== edition) return false;
    if (category && r.category !== category) return false;
    if (changeType && r.change_type !== changeType) return false;
    if (vzpCode && r.vzp_code !== vzpCode) return false;
    return true;
  });

  const page = paginate(
    matched,
    offset,
    limit,
    "Pass offset=next_offset or narrow by edition/category.",
    1000
  );
  return okResult(
    `Returned ${page.slice.length} of ${matched.length} VZP reimbursement changelog entries.`,
    {
      dataset: "vzp-reimbursement-changelog",
      license: MCP_LICENSE,
      source_url: portalUrl("docs/pomucky.html#vzp-historie"),
      data_generated_at: extractDataGeneratedAt(doc),
      caveats: [
        schemaNote("vzp-reimbursement-changelog"),
        "Check editions[] for the exact VZP codebook release dates compared; effective_date on removed/changed rows reflects the item's original VZP catalog effective date rather than the changelog edition date.",
      ].filter(Boolean),
      editions: doc.editions ?? [],
      ...page.meta,
      changes: page.slice,
    }
  );
}

export async function toolGetSuklDispensing(
  args: Record<string, unknown>,
  loader: McpDataLoader
): Promise<McpToolResult> {
  assertAllowedKeys("t1d_get_sukl_dispensing", args, [
    "kind",
    "region",
    "year",
    "insulin_group",
    "container",
    "month",
    "form",
    "limit",
    "offset",
  ]);
  const kind = optEnum(args, "kind", SUKL_KINDS);
  if (!kind) {
    return errorResult("Required parameter 'kind' is missing. Pass 'insulin' or 'glucagon'.");
  }
  const region = optString(args, "region") ?? "CZ";
  const year = optInt(args, "year", 2018, 2035);
  const insulinGroup = optEnum(args, "insulin_group", SUKL_INSULIN_GROUPS);
  const container = optEnum(args, "container", SUKL_CONTAINERS);
  const month = optInt(args, "month", 1, 12);
  const form = optEnum(args, "form", SUKL_GLUCAGON_FORMS);
  if (kind === "glucagon" && (insulinGroup || container || month !== undefined)) {
    return errorResult(
      "Parameters insulin_group, container, and month apply only when kind='insulin' (glucagon is reported annually by form: 'injection' or 'nasal')."
    );
  }
  if (kind === "insulin" && form) {
    return errorResult(
      "Parameter 'form' applies only when kind='glucagon'. For insulin, use 'insulin_group' or 'container'."
    );
  }
  const limit = optInt(args, "limit", 1, 150) ?? 40;
  const offset = optInt(args, "offset", 0, 5000) ?? 0;

  const file =
    kind === "insulin"
      ? "sukl-insulin-dispensing-by-region.json"
      : "sukl-glucagon-dispensing-by-region.json";
  const dataset = file.replace(/\.json$/, "");
  const doc = await loadAllowedJson<{
    monthsByYear?: Record<string, number>;
    rows: Array<
      Record<string, unknown> & {
        year: number;
        month?: number;
        insulin_group?: string;
        container?: string;
        form?: string;
        months_covered?: number;
        region_code: string;
        region_name: string;
      }
    >;
  }>(loader, file);

  const regionsByCode = new Map<string, string>();
  for (const r of doc.rows) {
    if (!regionsByCode.has(r.region_code)) regionsByCode.set(r.region_code, r.region_name);
  }
  const regionRes = resolveRegionOrError(
    regionsByCode,
    region,
    "SUKL region",
    'Use "CZ" ("Czechia") for nationwide totals or a Czech NUTS-3 code/name like "CZ010" ("Prague"), "CZ064" ("South Moravia"), or "Pardubice".'
  );
  if (!regionRes.ok) return regionRes.error;
  const regionMatched = doc.rows.filter((r) => r.region_code === regionRes.code);
  const yearsAvail = [...new Set(regionMatched.map((r) => r.year))].sort((a, b) => a - b);
  if (year !== undefined && !yearsAvail.includes(year)) {
    return errorResult(
      `Year ${year} is not published in SUKL ${kind} dispensing for ${regionRes.code} (available years: ${yearsAvail[0]}-${yearsAvail[yearsAvail.length - 1]}). Do NOT extrapolate or invent figures for unpublished years.`
    );
  }

  let targetYear = year;
  if (targetYear === undefined && kind === "insulin") {
    targetYear =
      [...yearsAvail].reverse().find((y) => (doc.monthsByYear?.[String(y)] ?? 0) === 12) ??
      yearsAvail[yearsAvail.length - 1];
  }
  const monthsCovered =
    targetYear !== undefined && doc.monthsByYear ? doc.monthsByYear[String(targetYear)] : undefined;
  if (
    kind === "insulin" &&
    month !== undefined &&
    targetYear !== undefined &&
    typeof monthsCovered === "number" &&
    month > monthsCovered
  ) {
    return errorResult(
      `Month ${month} of ${targetYear} is not published in SUKL ${kind} dispensing (year ${targetYear} covers months 1..${monthsCovered} only). Do NOT extrapolate or invent figures for unpublished months.`
    );
  }

  const matched = regionMatched
    .filter((r) => {
      if (targetYear !== undefined && r.year !== targetYear) return false;
      if (insulinGroup && r.insulin_group !== insulinGroup) return false;
      if (container && r.container !== container) return false;
      if (month !== undefined && r.month !== month) return false;
      if (form && r.form !== form) return false;
      return true;
    })
    // Always sort chronologically (numeric year & month 1..12, never lexicographic 1, 10, 11, 12, 2).
    .sort((a, b) => {
      if (a.year !== b.year) return a.year - b.year;
      if (typeof a.month === "number" && typeof b.month === "number" && a.month !== b.month) {
        return a.month - b.month;
      }
      return String(a.insulin_group ?? a.form ?? "").localeCompare(
        String(b.insulin_group ?? b.form ?? "")
      );
    });

  const page = paginate(
    matched,
    offset,
    limit,
    "Pass offset=next_offset or filter by insulin_group, container, month, or form.",
    5000
  );
  // Keep public suppression_flag opaque (never expose "secondary" vs "primary").
  const rows = page.slice.map((r) => sanitizeSuppressionFlag(r));
  const resolvedRegion = regionRes.code;
  const resolvedRegionName = regionRes.name;
  const mappedFromCityAlias = isRegionCityAlias(region);
  const hasProvisionalRows = rows.some((r) => {
    const m = r.months_covered ?? doc.monthsByYear?.[String(r.year)];
    return typeof m === "number" && m < 12;
  });
  const provisional =
    (typeof monthsCovered === "number" && monthsCovered < 12) || hasProvisionalRows;

  return okResult(
    `Returned ${rows.length} of ${matched.length} SUKL ${kind} dispensing rows for ${resolvedRegion} (${resolvedRegionName}).`,
    {
      dataset,
      license: MCP_LICENSE,
      source_url: portalUrl(`data/processed/${file}`),
      data_generated_at: extractDataGeneratedAt(doc),
      caveats: [
        ...(mappedFromCityAlias
          ? [
              `CITY ALIAS MAPPED TO NUTS-3 REGION: "${clip(region)}" was resolved to ${resolvedRegion} (${resolvedRegionName}) because SUKL eRecept publishes dispensing at regional (NUTS-3) level rather than city/municipality level.`,
            ]
          : []),
        ...(provisional
          ? [
              `PROVISIONAL DATA PRESENT: ${targetYear !== undefined && typeof monthsCovered === "number" ? `Year ${targetYear} covers months 1..${monthsCovered} of 12` : "Returned rows include an incomplete year (months_covered < 12)"}; never compare provisional totals directly against full 12-month years without restricting both years to the same months.`,
            ]
          : []),
        "Counts represent pharmacy-dispensed packages (not unique patients, all diabetes types including T2D) attributed to the region of the dispensing health facility (mostly a pharmacy). For brand-level patient counts (Fiasp, Baqsimi, GlucaGen), query 't1d-insulins-products-by-age' via t1d_query_dataset.",
        "SUPPRESSED CELLS (SDC < 5): Null packages are suppressed for small-cell privacy; never substitute 0 or infer them by subtracting regions from CZ.",
        schemaNote(dataset),
      ].filter(Boolean),
      kind,
      region: resolvedRegion,
      resolved_region_name: resolvedRegionName,
      ...(targetYear !== undefined ? { year: targetYear } : {}),
      ...(typeof monthsCovered === "number" ? { months_covered: monthsCovered } : {}),
      provisional,
      ...(doc.monthsByYear ? { months_by_year: doc.monthsByYear } : {}),
      ...page.meta,
      rows,
    }
  );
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
