// Schema-validated generic query tool covering all published tables in t1d-cz-data.
// Zero Node-only imports (Edge-safe).
import { buildClinicalCaveats, isExactMatchColumn } from "./mcp-clinical-caveats.ts";
import { matchesWordOrStem, norm, normPlace, normRegion } from "./mcp-geo.ts";
import {
  assertAllowedKeys,
  clip,
  errorResult,
  loadAllowedJson,
  MCP_LICENSE,
  okResult,
  optEnum,
  optInt,
  optString,
  paginate,
  portalUrl,
  sanitizeSuppressionFlag,
  SCHEMA_BY_NAME,
  type McpDataLoader,
  type McpToolResult,
} from "./mcp-helpers.ts";
import { ALL_DATASET_NAMES } from "./mcp-tool-defs.ts";

export async function toolQueryDataset(
  args: Record<string, unknown>,
  loader: McpDataLoader
): Promise<McpToolResult> {
  assertAllowedKeys("t1d_query_dataset", args, [
    "dataset",
    "filters",
    "sort_by",
    "sort_dir",
    "limit",
    "offset",
  ]);
  const dataset = optEnum(args, "dataset", ALL_DATASET_NAMES);
  if (!dataset) {
    return errorResult(
      `Required parameter 'dataset' is missing. Call t1d_list_datasets to see all ${ALL_DATASET_NAMES.length} dataset names.`
    );
  }
  const spec = SCHEMA_BY_NAME.get(dataset);
  if (!spec) {
    return errorResult(
      `Unknown dataset "${clip(dataset)}". Call t1d_list_datasets for valid dataset names.`
    );
  }
  const validCols = spec.fields.map((f) => f.name);
  const fieldByName = new Map(spec.fields.map((f) => [f.name, f]));

  const rawFilters = args["filters"];
  const filters: Record<string, string | number | boolean> = {};
  if (rawFilters !== undefined && rawFilters !== null) {
    if (typeof rawFilters !== "object" || Array.isArray(rawFilters)) {
      return errorResult("Parameter 'filters' must be an object of { column: value } pairs.");
    }
    for (const [col, val] of Object.entries(rawFilters as Record<string, unknown>)) {
      const field = fieldByName.get(col);
      if (!field) {
        return errorResult(
          `Unknown filter column "${clip(col, 40)}" for ${dataset}. Available columns: ${validCols.join(", ")}.`
        );
      }
      if (typeof val !== "string" && typeof val !== "number" && typeof val !== "boolean") {
        return errorResult(`Filter value for "${col}" must be a string, number, or boolean.`);
      }
      if (typeof val === "string" && val.length > 200) {
        return errorResult(`Filter value for "${col}" exceeds maximum length of 200 characters.`);
      }
      if (field.type === "integer") {
        if (typeof val === "number") {
          if (!Number.isInteger(val)) {
            return errorResult(
              `Filter "${col}" expects an integer value, got ${JSON.stringify(val)}.`
            );
          }
          filters[col] = val;
        } else if (typeof val === "string" && /^-?\d+$/.test(val.trim())) {
          filters[col] = Number.parseInt(val.trim(), 10);
        } else {
          return errorResult(
            `Filter "${col}" expects an integer value, got ${JSON.stringify(val)}.`
          );
        }
      } else if (field.type === "number") {
        if (typeof val === "number" && Number.isFinite(val)) {
          filters[col] = val;
        } else if (typeof val === "string" && /^-?\d+(\.\d+)?$/.test(val.trim())) {
          filters[col] = Number(val.trim());
        } else {
          return errorResult(`Filter "${col}" expects a number value, got ${JSON.stringify(val)}.`);
        }
      } else if (field.type === "boolean") {
        const lower = typeof val === "string" ? val.trim().toLowerCase() : "";
        if (typeof val === "boolean") {
          filters[col] = val;
        } else if (lower === "true" || lower === "false") {
          filters[col] = lower === "true";
        } else {
          return errorResult(
            `Filter "${col}" expects a boolean (true/false), got ${JSON.stringify(val)}.`
          );
        }
      } else {
        const trimmed = String(val).trim();
        if (trimmed.length === 0) {
          return errorResult(`Filter "${col}" cannot be an empty string. Omit it instead.`);
        }
        filters[col] = trimmed;
      }
    }
  }

  const sortBy = optString(args, "sort_by");
  if (sortBy && !fieldByName.has(sortBy)) {
    return errorResult(
      `Unknown sort_by column "${clip(sortBy, 40)}" for ${dataset}. Available columns: ${validCols.join(", ")}.`
    );
  }
  const sortDir = optEnum(args, "sort_dir", ["asc", "desc"] as const, "desc")!;
  const limit = optInt(args, "limit", 1, 100) ?? 20;
  const offset = optInt(args, "offset", 0, 25_000) ?? 0;

  const doc = await loadAllowedJson<
    Record<string, unknown> & { rows: Array<Record<string, unknown>> }
  >(loader, `${dataset}.json`);

  const normCache = new Map<string, string>();
  const fastNorm = (value: string): string => {
    let cached = normCache.get(value);
    if (cached === undefined) {
      cached = norm(value);
      if (normCache.size < 2048) normCache.set(value, cached);
    }
    return cached;
  };

  const isDistrictNameCol = (col: string): boolean =>
    col === "district_name" || col === "top_dest_district_name";

  const normalizeForCol = (col: string, value: string): string => {
    if (col === "region_code" || col === "region_name") return normRegion(value);
    if (col === "district_code" || isDistrictNameCol(col) || col === "municipality") {
      return normPlace(value);
    }
    return fastNorm(value);
  };

  // Precompute normalized filter entries once outside the row scan.
  const filterEntries = Object.entries(filters).map(([col, expected]) => ({
    col,
    expected,
    exact: isExactMatchColumn(col),
    expNorm: typeof expected === "string" ? normalizeForCol(col, expected) : "",
  }));

  // Validate exact-match enum/code filters so typos return actionable valid values.
  for (const { col, expected, exact, expNorm } of filterEntries) {
    if (typeof expected !== "string" || !exact) continue;
    const hasMatch = doc.rows.some(
      (row) => row[col] !== null && row[col] !== undefined && fastNorm(String(row[col])) === expNorm
    );
    if (!hasMatch) {
      const distinctAll = [
        ...new Set(
          doc.rows
            .map((row) => row[col])
            .filter((v) => v !== null && v !== undefined)
            .map((v) => String(v))
        ),
      ];
      const shown = distinctAll.slice(0, 15).join(", ");
      const suffix = distinctAll.length > 15 ? ` ... (${distinctAll.length} total)` : "";
      return errorResult(
        `No rows in ${dataset} have exact ${col}="${clip(expected)}". Available values for ${col}: ${shown}${suffix}.`
      );
    }
  }

  // Check year existence BEFORE general filtering so a missing year returns an anti-extrapolation error,
  // while an existing year combined with another filter that yields 0 rows never falsely blames the year.
  const yearSet = new Set<number>();
  if (fieldByName.has("year")) {
    for (const row of doc.rows) {
      const y = row["year"];
      if (typeof y === "number") yearSet.add(y);
    }
  }
  const allYears = [...yearSet].sort((a, b) => a - b);
  if (
    "year" in filters &&
    typeof filters["year"] === "number" &&
    allYears.length > 0 &&
    !yearSet.has(filters["year"])
  ) {
    return errorResult(
      `Year ${filters["year"]} is not published in ${dataset} (available years: ${allYears[0]}-${allYears[allYears.length - 1]}). Do NOT extrapolate, forecast, or invent figures for unpublished years.`
    );
  }

  const normRowCol = (col: string, value: string): string =>
    col === "region_name" ? normRegion(value) : fastNorm(value);

  // For free-text string columns (such as insurer_name="OZP" vs "VoZP", or district_name="Prague"),
  // prefer exact match when one exists in the table, otherwise word-boundary/substring match.
  const exactPreferredCols = new Set<string>();
  for (const { col, expected, exact, expNorm } of filterEntries) {
    if (typeof expected !== "string" || exact) continue;
    if (
      doc.rows.some((row) => {
        const a = row[col];
        if (a === null || a === undefined) return false;
        const an = normRowCol(col, String(a));
        return an === expNorm || (isDistrictNameCol(col) && an === `hlavni mesto ${expNorm}`);
      })
    ) {
      exactPreferredCols.add(col);
    }
  }

  const matched = doc.rows.filter((row) => {
    for (const { col, expected, exact, expNorm } of filterEntries) {
      const actual = row[col];
      if (actual === null || actual === undefined) return false;
      if (typeof expected === "string") {
        const actNorm = normRowCol(col, String(actual));
        if (exact) {
          if (actNorm !== expNorm) return false;
        } else if (exactPreferredCols.has(col)) {
          if (!(
            actNorm === expNorm ||
            (isDistrictNameCol(col) && actNorm === `hlavni mesto ${expNorm}`)
          )) {
            return false;
          }
        } else if (col === "medicine_name") {
          const compactAct = actNorm.replace(/\s+/g, "");
          const compactExp = expNorm.replace(/\s+/g, "");
          if (!actNorm.includes(expNorm) && !compactAct.includes(compactExp)) return false;
        } else if (!matchesWordOrStem(actNorm, expNorm)) {
          return false;
        }
      } else if (actual !== expected) {
        return false;
      }
    }
    return true;
  });

  if (sortBy) {
    const mult = sortDir === "asc" ? 1 : -1;
    matched.sort((a, b) => {
      const va = a[sortBy];
      const vb = b[sortBy];
      const aNull = va === null || va === undefined;
      const bNull = vb === null || vb === undefined;
      if (aNull && bNull) return 0;
      if (aNull) return 1; // NULLS LAST regardless of asc/desc
      if (bNull) return -1;
      if (typeof va === "number" && typeof vb === "number") return (va - vb) * mult;
      return String(va).localeCompare(String(vb), "cs") * mult;
    });
  }

  const page = paginate(
    matched,
    offset,
    limit,
    "Pass offset=next_offset or narrow with filters to inspect more rows.",
    25_000
  );
  const safeRows = page.slice.map((r) => sanitizeSuppressionFlag(r));

  return okResult(`Returned ${safeRows.length} of ${matched.length} rows from ${dataset}.`, {
    dataset,
    title_en: spec.titleEn,
    license: MCP_LICENSE,
    source_url: portalUrl(`data/processed/${dataset}.json`),
    columns: validCols,
    ...(allYears.length > 0
      ? { available_years: [allYears[0], allYears[allYears.length - 1]] }
      : {}),
    caveats: buildClinicalCaveats(dataset, spec.methodologyNoteCs, safeRows, validCols, doc),
    ...page.meta,
    rows: safeRows,
  });
}
