// VZP reimbursement, SUKL pharmacy dispensing, and NRPZS clinic MCP tool handlers.
import { dataGapById, gapNotices } from "./mcp-data-gaps.ts";
import { FIRST_ERECEPT_YEAR_NOTE } from "./mcp-clinical-caveats.ts";
import { deviceRuleCaveats } from "./mcp-device-rules.ts";
import { compareDispensing } from "./mcp-dispensing-compare.ts";
import { searchDevices, type DeviceRow } from "./mcp-device-search.ts";
import { isRegionCityAlias } from "./mcp-geo.ts";
import {
  assertAllowedKeys,
  clip,
  countBy,
  errorResult,
  loadAllowedJson,
  loadTable,
  okResult,
  optBool,
  optEnum,
  optInt,
  optString,
  optVzpCode,
  paginate,
  resolveRegionOrError,
  sanitizeSuppressionFlag,
  schemaNote,
  withoutEmpty,
  type McpDataLoader,
  type McpToolResult,
} from "./mcp-helpers.ts";
import { answerProof } from "./mcp-provenance.ts";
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

  const doc = await loadAllowedJson<{ rows: DeviceRow[] }>(loader, "vzp-diabetes-devices.json");
  const { matched, medicine, notes } = searchDevices(doc.rows, {
    vzpCode,
    category,
    query: rawQuery,
    activeOnly,
    activeOnlyExplicit,
  });

  if (matched.length === 0 && vzpCode) {
    return errorResult(
      `No VZP Group 05 device found with vzp_code="${vzpCode}". Check the 7-digit code or search by brand/name with query.`
    );
  }

  if (medicine) {
    const gap = dataGapById("pharmacy_drug_copays");
    return okResult(
      `"${clip(medicine)}" is a medicine, so it is not in this device codebook. Co-pays of medicines are not published here. Do NOT estimate or invent them.`,
      {
        dataset: "vzp-diabetes-devices",
        ...(await answerProof(loader, {
          tables: ["vzp-diabetes-devices"],
          page: "docs/pomucky.html",
          docs: [doc],
        })),
        available_in_public_registers: false,
        do_not_fabricate: true,
        caveats: [
          "This tool holds devices only (pumps, sensors, meters, strips, pens, needles, sets). For dispensed packages of insulin and glucagon use t1d_get_sukl_dispensing.",
          ...notes,
        ],
        known_data_gaps: gap ? gapNotices([gap]) : [],
        ...paginate([], 0, limit, "", 1000).meta,
        devices: [],
      }
    );
  }

  const page = paginate(
    matched,
    offset,
    limit,
    "Pass offset=next_offset or narrow by category, query, or vzp_code.",
    1000
  );
  const devices = page.slice.map((r) =>
    withoutEmpty({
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
      prescription_limit_tier2: r["prescription_limit_tier2"],
      approval_flag: r["approval_flag"],
      // The bare letter Z was read past, although it decides whether a person gets the device.
      approval: r["approval_flag"] === "Z" ? "needs approval by the insurer's doctor" : null,
      effective_date: r["effective_date"],
    })
  );

  const hasNonDiabetes = page.slice.some((d) => d.category === "non_diabetes_infusion");
  return okResult(`Returned ${devices.length} of ${matched.length} VZP Group 05 devices.`, {
    dataset: "vzp-diabetes-devices",
    ...(await answerProof(loader, {
      tables: ["vzp-diabetes-devices"],
      page: "docs/pomucky.html",
      docs: [doc],
    })),
    caveats: [
      ...(notes.length > 0 ? [`HOW THE QUERY WAS READ: ${notes.join(" ")}`] : []),
      ...(hasNonDiabetes ? [schemaNote("vzp-diabetes-devices")] : []),
      "HOW MANY PEOPLE: this price list has no counts. For people billed for a code, by year and age, use t1d_query_dataset with dataset=t1d-devices-by-age and the filter vzp_code.",
      ...deviceRuleCaveats(page.slice),
      periodInYears(page.slice.map((r) => r["period_months"])),
      ...(page.slice.some((d) => d.category === "cgm_sensor")
        ? [
            "PRICE PER PIECE, NOT PER DAY: sensors are worn for different numbers of days. The codebook has no column for it and only some names mention it, so never compare sensors by the price of one piece.",
          ]
        : []),
      "SAY WITH THE PRICE: max_copay_czk is the most a person can pay, the real copay may be lower. The device must be prescribed by a doctor with the listed specialty and the insurer pays only under its conditions.",
      "REIMBURSEMENT RULES: annual_uhs_limit_czk (incl. 12% VAT, Act No. 288/2025 Sb.) is a SHARED annual cap across sensors, transmitters, and receivers; max_copay_czk=0 per pack does not guarantee 0 CZK/year if annual usage exceeds the cap. approval_flag='Z' requires reviewing physician (RL); for adult rtCGM first prescription, RL approval is tracked via cgm_signal_code (e.g. 0142942) rather than on sensor rows. A field left out of a row is empty in the VZP list.",
      "Extract of the public VZP PZT Group 05 catalog. The insurer confirms the current reimbursement.",
      ...(matched.length === 0
        ? [
            `0 matching ${activeOnly ? "active items" : "items (active or inactive)"} in Czech VZP Group 05. No text match is not proof that a product is not reimbursed: products outside VZP Group 05 (e.g. Omnipod) return total_matched=0, or the item may appear under a different codebook name; try the manufacturer or the category alone${activeOnly ? ", or active_only=false" : ""}.`,
          ]
        : []),
    ].filter(Boolean),
    ...page.meta,
    devices,
  });
}

/** Assistants turned 72 months into 4 years, so the conversion comes ready. */
function periodInYears(values: readonly unknown[]): string {
  const months = [...new Set(values)]
    .filter((m): m is number => typeof m === "number" && m > 12 && m % 12 === 0)
    .sort((a, b) => a - b);
  return months.length === 0
    ? ""
    : `PERIOD IN YEARS (period_months): ${months.map((m) => `${m} months = ${m / 12} years`).join(", ")}.`;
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

  // Changes of the oldest edition are unknown, so silence about it would read as "nothing changed".
  const uncompared = (doc.editions ?? [])
    .filter((e) => e["compared"] === false)
    .map((e) => `${String(e["version"])} (${String(e["effective_date"])})`);

  const ofAnyType = doc.rows.filter((r) => {
    if (edition !== undefined && r.current_version !== edition) return false;
    if (category && r.category !== category) return false;
    if (vzpCode && r.vzp_code !== vzpCode) return false;
    return true;
  });
  const matched = changeType ? ofAnyType.filter((r) => r.change_type === changeType) : ofAnyType;
  const countsByType = countBy(ofAnyType, (r) => r.change_type);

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
      ...(await answerProof(loader, {
        tables: ["vzp-reimbursement-changelog"],
        page: "docs/pomucky.html#vzp-historie",
        docs: [doc],
      })),
      caveats: [
        matched.length === 0
          ? "COMPARED, NOTHING FITS: the editions listed as compared=true were checked and no change fits these filters. For them this is a real answer, not missing data."
          : "",
        changeType && ofAnyType.length > matched.length
          ? `OTHER CHANGES TOO: only '${changeType}' rows are listed, but counts_by_change_type shows more changes. Never say that these are the only ones.`
          : "",
        schemaNote("vzp-reimbursement-changelog"),
        "Check editions[] for the exact VZP codebook release dates compared; a change happened with the edition in current_version. The effective_date of a removed or changed row is the older date of the item itself, so do not give it as the date of the change.",
        edition === undefined && uncompared.length > 0
          ? `NOT COMPARED: Edition ${uncompared.join(", ")} is only the starting point. Changes it brought against older editions are not listed here, so never say that nothing changed then.`
          : "",
      ].filter(Boolean),
      editions: doc.editions ?? [],
      counts_by_change_type: countsByType,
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
    "group_by",
    "limit",
    "offset",
  ]);
  const kind = optEnum(args, "kind", SUKL_KINDS);
  if (!kind) {
    return errorResult("Required parameter 'kind' is missing. Pass 'insulin' or 'glucagon'.");
  }
  const askedRegion = optString(args, "region");
  const region = askedRegion ?? "CZ";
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

  const dataset =
    kind === "insulin" ? "sukl-insulin-dispensing-by-region" : "sukl-glucagon-dispensing-by-region";
  const by = optEnum(args, "group_by", ["year", "region"] as const);
  if (by) {
    return compareDispensing(loader, {
      kind,
      dataset,
      by,
      region: askedRegion,
      year,
      only: { insulin_group: insulinGroup, container, month, form },
      limit,
      offset,
    });
  }
  const doc = await loadTable<{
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
  }>(loader, dataset, year, { defaultToLatestCompleteYear: true });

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
  // Without a total the reader adds up one page of rows and takes it for the whole year.
  const known = matched.filter((r) => typeof r["packages"] === "number");
  const groups = Map.groupBy(matched, (r) => r.insulin_group ?? r.form);
  const totals =
    targetYear === undefined
      ? {}
      : {
          matched_packages_total: sumOfKnown(matched),
          matched_rows_suppressed: matched.length - known.length,
          ...(matched.length > groups.size
            ? {
                packages_by_group: [...groups].map(([group, groupRows]) => ({
                  group,
                  packages: sumOfKnown(groupRows),
                  rows_suppressed: groupRows.filter((r) => r["packages"] === null).length,
                })),
              }
            : {}),
        };

  return okResult(
    `Returned ${rows.length} of ${matched.length} SUKL ${kind} dispensing rows for ${resolvedRegion} (${resolvedRegionName}).`,
    {
      dataset,
      ...(await answerProof(loader, {
        tables: [dataset],
        page: `data/processed/${dataset}.csv`,
        docs: [doc],
        rows,
      })),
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
        ...(rows.some((r) => r.year === 2018) ? [FIRST_ERECEPT_YEAR_NOTE] : []),
        "Counts represent pharmacy-dispensed packages (not unique patients, all diabetes types including T2D) attributed to the region of the dispensing health facility (mostly a pharmacy). For brand-level patient counts (Fiasp, Baqsimi, GlucaGen), query 't1d-insulins-products-by-age' via t1d_query_dataset.",
        ...(targetYear !== undefined
          ? [
              "Totals (matched_packages_total, packages_by_group) add up all matched rows, not only this page; cells hidden for privacy (matched_rows_suppressed) are not in them. A null total means that every matched cell is hidden, not that nothing was dispensed.",
            ]
          : []),
        "HIDDEN FOR PRIVACY: null packages are not published and their size is unknown; never substitute 0 or infer them by subtracting regions from CZ.",
        schemaNote(dataset),
      ].filter(Boolean),
      kind,
      region: resolvedRegion,
      resolved_region_name: resolvedRegionName,
      ...(targetYear !== undefined ? { year: targetYear } : {}),
      ...(typeof monthsCovered === "number" ? { months_covered: monthsCovered } : {}),
      provisional,
      ...(doc.monthsByYear ? { months_by_year: doc.monthsByYear } : {}),
      ...totals,
      ...page.meta,
      rows,
    }
  );
}

/** Null when every cell is hidden: a zero would claim that nothing was dispensed. */
function sumOfKnown(rows: ReadonlyArray<Record<string, unknown>>): number | null {
  const known = rows.map((r) => r["packages"]).filter((p) => typeof p === "number");
  if (known.length === 0 && rows.length > 0) return null;
  return known.reduce((sum, p) => sum + p, 0);
}
