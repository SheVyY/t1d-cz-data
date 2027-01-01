// Schema-validated generic query tool covering all published tables in t1d-cz-data.
// Zero Node-only imports (Edge-safe).
import { buildClinicalCaveats, isExactMatchColumn } from "./mcp-clinical-caveats.ts";
import { czechOrder } from "./mcp-fuzzy.ts";
import { matchesWordOrStem, norm, normPlace, normRegion } from "./mcp-geo.ts";
import {
  assertAllowedKeys,
  clip,
  errorResult,
  loadTable,
  okResult,
  optEnum,
  optInt,
  optString,
  paginate,
  sanitizeSuppressionFlag,
  SCHEMA_BY_NAME,
  type McpDataLoader,
  type McpToolResult,
} from "./mcp-helpers.ts";
import { answerProof } from "./mcp-provenance.ts";
import { closestPlaces, matchMunicipalities } from "./mcp-municipality.ts";
import { buildRowNotes } from "./mcp-row-notes.ts";
import { ALL_DATASET_NAMES } from "./mcp-tool-defs.ts";

/** Columns that hold a range of years such as "2021-2025" instead of one year. */
const PERIOD_COLUMNS: ReadonlySet<string> = new Set([
  "death_years",
  "discharge_years",
  "start_years",
  "window",
]);

function periodWithYear(periods: readonly string[], value: string): string | undefined {
  if (!/^\d{4}$/.test(value)) return undefined;
  const year = Number(value);
  return periods.find((period) => {
    const range = /^(\d{4})\D(\d{4})$/.exec(period);
    return range !== null && Number(range[1]) <= year && year <= Number(range[2]);
  });
}

/** "region" is the most common wrong name of a column, and it can mean only one thing in a table. */
function plainColumn(
  asked: string,
  columns: readonly string[],
  value?: unknown
): string | undefined {
  if (columns.includes(asked)) return asked;
  if (asked !== "region" && asked !== "district") return undefined;
  const byCode = typeof value === "string" && /^CZ[0-9A-Z]{0,4}$/i.test(value.trim());
  return [`${asked}_${byCode ? "code" : "name"}`].find((column) => columns.includes(column));
}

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
  const readAs: string[] = [];
  if (rawFilters !== undefined && rawFilters !== null) {
    if (typeof rawFilters !== "object" || Array.isArray(rawFilters)) {
      return errorResult("Parameter 'filters' must be an object of { column: value } pairs.");
    }
    for (const [asked, val] of Object.entries(rawFilters as Record<string, unknown>)) {
      const col = plainColumn(asked, validCols, val) ?? asked;
      if (col !== asked) {
        if (Object.hasOwn(rawFilters, col)) {
          return errorResult(
            `Filters "${asked}" and "${col}" mean the same column. Pass only one.`
          );
        }
        readAs.push(`Filter "${asked}" was read as ${col}.`);
      }
      const field = fieldByName.get(col);
      if (!field) {
        const periodCol = col === "year" ? validCols.find((c) => PERIOD_COLUMNS.has(c)) : undefined;
        const hint = periodCol
          ? ` This table groups several years together, so filter by "${periodCol}" instead.`
          : "";
        const close = periodCol ? [] : closestColumns(col, validCols);
        const guess = close.length > 0 ? ` Did you mean ${close.join(" or ")}?` : "";
        return errorResult(
          `Unknown filter column "${clip(col, 40)}" for ${dataset}.${hint}${guess} Available columns: ${validCols.join(", ")}.`
        );
      }
      if (typeof val !== "string" && typeof val !== "number" && typeof val !== "boolean") {
        const hint =
          col === "year"
            ? " Call the tool once per year, or use t1d_get_trends with from_year and to_year."
            : " Call the tool once per value.";
        return errorResult(
          `Filter value for "${col}" must be one string, number, or boolean.${hint}`
        );
      }
      if (typeof val === "string" && val.length > 200) {
        return errorResult(`Filter value for "${col}" exceeds maximum length of 200 characters.`);
      }
      if (field.type === "integer") {
        if (typeof val === "number") {
          if (!Number.isInteger(val)) {
            return errorResult(
              `Filter "${col}" expects an integer value, got "${clip(String(val), 40)}".`
            );
          }
          filters[col] = val;
        } else if (typeof val === "string" && /^-?\d+$/.test(val.trim())) {
          filters[col] = Number.parseInt(val.trim(), 10);
        } else {
          return errorResult(
            `Filter "${col}" expects an integer value, got "${clip(String(val), 40)}".`
          );
        }
      } else if (field.type === "number") {
        if (typeof val === "number" && Number.isFinite(val)) {
          filters[col] = val;
        } else if (typeof val === "string" && /^-?\d+(\.\d+)?$/.test(val.trim())) {
          filters[col] = Number(val.trim());
        } else {
          return errorResult(
            `Filter "${col}" expects a number value, got "${clip(String(val), 40)}".`
          );
        }
      } else if (field.type === "boolean") {
        const lower = typeof val === "string" ? val.trim().toLowerCase() : "";
        if (typeof val === "boolean") {
          filters[col] = val;
        } else if (lower === "true" || lower === "false") {
          filters[col] = lower === "true";
        } else {
          return errorResult(
            `Filter "${col}" expects a boolean (true/false), got "${clip(String(val), 40)}".`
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

  const askedSort = optString(args, "sort_by");
  // Periods such as "2021-2025" sort by time like years do.
  const sortBy =
    askedSort === "year" && !fieldByName.has("year")
      ? (validCols.find((c) => PERIOD_COLUMNS.has(c)) ?? askedSort)
      : askedSort && (plainColumn(askedSort, validCols) ?? askedSort);
  if (sortBy && sortBy !== askedSort) readAs.push(`sort_by "${askedSort}" was read as ${sortBy}.`);
  if (sortBy && !fieldByName.has(sortBy)) {
    return errorResult(
      `Unknown sort_by column "${clip(sortBy, 40)}" for ${dataset}. Available columns: ${validCols.join(", ")}.`
    );
  }
  const sortDir = optEnum(args, "sort_dir", ["asc", "desc"] as const, "desc")!;
  const limit = optInt(args, "limit", 1, 100) ?? 20;
  const offset = optInt(args, "offset", 0, 25_000) ?? 0;

  const yearFilter = filters["year"];
  const doc = await loadTable<
    Record<string, unknown> & { rows: Array<Record<string, unknown>>; availableYears?: number[] }
  >(loader, dataset, typeof yearFilter === "number" ? yearFilter : undefined);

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
    if (col === "district_code" || isDistrictNameCol(col)) return normPlace(value);
    return fastNorm(value);
  };

  // Precompute normalized filter entries once outside the row scan.
  const filterEntries = Object.entries(filters).map(([col, expected]) => ({
    col,
    expected,
    exact: isExactMatchColumn(col),
    expNorm: typeof expected === "string" ? normalizeForCol(col, expected) : "",
    seenExact: new Map<string, boolean>(),
    seenPartial: new Map<string, boolean>(),
  }));

  // A table read by year holds one year only, so the hint below must not speak for the whole table.
  const loadedYear = doc.availableYears ? doc.rows[0]?.["year"] : undefined;
  const readYear = typeof loadedYear === "number" ? ` for year ${loadedYear}` : "";

  // Same town matching as t1d_find_clinics, so both tools answer the same for "Praha 1".
  const town = filters["municipality"];
  let towns: ReadonlySet<string> | undefined;
  if (typeof town === "string") {
    const match = matchMunicipalities(
      new Set(doc.rows.map((row) => String(row["municipality"] ?? ""))),
      town
    );
    if (match.names.size === 0) {
      const close =
        match.suggestions.length > 0 ? ` Closest names: ${match.suggestions.join(", ")}.` : "";
      return errorResult(
        `No rows in ${dataset} have municipality="${clip(town)}".${close} Try district_name or region_name instead.`
      );
    }
    towns = match.names;
  }

  // Validate exact-match enum/code filters so typos return actionable valid values.
  for (const { col, expected, exact, expNorm } of filterEntries) {
    if (typeof expected !== "string" || !exact) continue;
    const distinctAll = distinctValues(doc.rows, col);
    if (!distinctAll.some((value) => fastNorm(value) === expNorm)) {
      const period = PERIOD_COLUMNS.has(col) ? periodWithYear(distinctAll, expected) : undefined;
      if (period) {
        return errorResult(
          `${dataset} has no separate figures for ${clip(expected)}, only for whole periods. Use ${col}="${period}", which contains that year (all periods: ${distinctAll.join(", ")}), and say that the figure covers the whole period.`
        );
      }
      const shown = distinctAll.slice(0, 15).join(", ");
      const suffix = distinctAll.length > 15 ? ` ... (${distinctAll.length} total)` : "";
      return errorResult(
        `No rows in ${dataset}${readYear} have exact ${col}="${clip(expected)}". Available values for ${col}${readYear}: ${shown}${suffix}.`
      );
    }
  }

  // Check year existence BEFORE general filtering so a missing year returns an anti-extrapolation error,
  // while an existing year combined with another filter that yields 0 rows never falsely blames the year.
  // A table read by year lists all its years itself, because its rows hold only one.
  const yearSet = new Set<number>(doc.availableYears);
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

  const isExactMatch = (col: string, actNorm: string, expNorm: string): boolean =>
    actNorm === expNorm || (isDistrictNameCol(col) && actNorm === `hlavni mesto ${expNorm}`);

  const isPartialMatch = (col: string, actNorm: string, expNorm: string): boolean => {
    if (col === "medicine_name") {
      const compactAct = actNorm.replace(/\s+/g, "");
      const compactExp = expNorm.replace(/\s+/g, "");
      return actNorm.includes(expNorm) || compactAct.includes(compactExp);
    }
    return matchesWordOrStem(actNorm, expNorm);
  };

  // For free-text string columns (such as insurer_name="OZP" vs "VoZP", or district_name="Prague"),
  // prefer exact match when one exists in the table, otherwise word-boundary/substring match.
  const exactPreferredCols = new Set<string>();
  for (const { col, expected, exact, expNorm } of filterEntries) {
    if (typeof expected !== "string" || exact || col === "municipality") continue;
    if (
      distinctValues(doc.rows, col).some((value) =>
        isExactMatch(col, normRowCol(col, value), expNorm)
      )
    ) {
      exactPreferredCols.add(col);
    }
  }

  const matchesEntry = (
    row: Record<string, unknown>,
    entry: (typeof filterEntries)[number],
    exactOnly: boolean
  ): boolean => {
    const actual = row[entry.col];
    if (actual === null || actual === undefined) return false;
    if (typeof entry.expected !== "string") return actual === entry.expected;
    if (entry.col === "municipality" && towns) return towns.has(String(actual));
    // Names repeat in hundreds of rows, so each one is compared once: the free hosting plan
    // allows 10 ms of CPU per request.
    const raw = String(actual);
    const seen = exactOnly ? entry.seenExact : entry.seenPartial;
    let fits = seen.get(raw);
    if (fits === undefined) {
      const actNorm = normRowCol(entry.col, raw);
      fits =
        entry.exact || exactOnly
          ? isExactMatch(entry.col, actNorm, entry.expNorm)
          : isPartialMatch(entry.col, actNorm, entry.expNorm);
      seen.set(raw, fits);
    }
    return fits;
  };

  const matched = doc.rows.filter((row) =>
    filterEntries.every((entry) => matchesEntry(row, entry, exactPreferredCols.has(entry.col)))
  );

  const emptyCaveats: string[] = [];
  if (matched.length === 0) {
    const typo = filterEntries.find(
      (entry) =>
        typeof entry.expected === "string" &&
        !entry.exact &&
        !doc.rows.some((row) => matchesEntry(row, entry, false))
    );
    if (typo)
      return unknownValueError(dataset, typo.col, String(typo.expected), doc.rows, readYear);
    emptyCaveats.push(
      "NO ROWS FOR THIS COMBINATION: Each filter value exists, but never together. Zero rows does not mean zero patients; say that the table has no such row."
    );
  }

  // When exact-match narrowing excluded additional partial matches under the same remaining filters,
  // disclose them explicitly in caveats so callers never miss related variants (e.g. FIASP vs FIASP FLEXTOUCH).
  const exactNarrowingCaveats: string[] = [];
  for (const entry of filterEntries) {
    if (!exactPreferredCols.has(entry.col)) continue;
    const otherEntries = filterEntries.filter((o) => o.col !== entry.col);
    const excluded = new Set<string>();
    for (const row of doc.rows) {
      if (!matchesEntry(row, entry, false) || matchesEntry(row, entry, true)) continue;
      if (otherEntries.every((o) => matchesEntry(row, o, exactPreferredCols.has(o.col)))) {
        excluded.add(String(row[entry.col]));
      }
    }
    if (excluded.size > 0) {
      const sorted = [...excluded].sort((a, b) => czechOrder(a, b));
      const preview = sorted.slice(0, 5).join(", ");
      const more = sorted.length > 5 ? `, and ${sorted.length - 5} more` : "";
      exactNarrowingCaveats.push(
        `EXACT-MATCH NARROWING: Filter ${entry.col}="${clip(String(entry.expected))}" matched exact value(s) only; ${sorted.length} additional partial match(es) exist and were excluded (${preview}${more}). Query those exact names if needed.`
      );
    }
  }

  if (sortBy) {
    const mult = sortDir === "asc" ? 1 : -1;
    // Czech order is slow to compare, so each distinct value gets its place once.
    const place = new Map(
      matched.some((row) => typeof row[sortBy] === "string")
        ? distinctValues(matched, sortBy)
            .sort((a, b) => czechOrder(a, b))
            .map((value, i) => [value, i])
        : []
    );
    matched.sort((a, b) => {
      const va = a[sortBy];
      const vb = b[sortBy];
      const aNull = va === null || va === undefined;
      const bNull = vb === null || vb === undefined;
      if (aNull && bNull) return 0;
      if (aNull) return 1; // NULLS LAST regardless of asc/desc
      if (bNull) return -1;
      if (typeof va === "number" && typeof vb === "number") return (va - vb) * mult;
      return ((place.get(String(va)) ?? 0) - (place.get(String(vb)) ?? 0)) * mult;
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
    ...(await answerProof(loader, {
      tables: [dataset],
      page: `data/processed/${dataset}.csv`,
      docs: [doc],
      rows: safeRows,
    })),
    columns: validCols,
    ...(allYears.length > 0 ? { available_years: allYears } : {}),
    caveats: [
      ...readAs,
      ...buildRowNotes({ matched, shown: safeRows, truncated: page.meta.truncated, filters }),
      ...buildClinicalCaveats(dataset, spec.methodologyNoteCs, safeRows, validCols, doc),
      ...exactNarrowingCaveats,
      ...emptyCaveats,
    ],
    ...page.meta,
    rows: safeRows,
  });
}

/** Columns that share a word with the one asked for, such as diagnosis_code and icd10_code. */
function closestColumns(asked: string, columns: readonly string[]): string[] {
  if (/diag|icd|mkn/i.test(asked)) return columns.filter((c) => c.startsWith("icd10"));
  const words = norm(asked)
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2 && w !== "code");
  return columns.filter((c) => c.split("_").some((part) => words.includes(part))).slice(0, 3);
}

function distinctValues(rows: ReadonlyArray<Record<string, unknown>>, col: string): string[] {
  const values = new Set<unknown>();
  for (const row of rows) values.add(row[col]);
  return [...values].filter((v) => v !== null && v !== undefined).map((v) => String(v));
}

/** A mistyped name must not read as "nothing there", so it fails and offers the closest values. */
function unknownValueError(
  dataset: string,
  col: string,
  value: string,
  rows: ReadonlyArray<Record<string, unknown>>,
  readYear: string
): McpToolResult {
  const known = new Set(
    rows.map((row) => row[col]).filter((v): v is string => typeof v === "string" && v !== "")
  );
  const close = closestPlaces(value, known);
  const hint = close.length > 0 ? ` Closest values: ${close.map((v) => clip(v)).join(", ")}.` : "";
  const clinics =
    dataset === "t1d-clinics-sites" && col === "name"
      ? " Private practices under a doctor's name are left out of this list on purpose; the public register is at https://nrpzs.uzis.cz."
      : "";
  return errorResult(
    `No rows in ${dataset}${readYear} have ${col} matching "${clip(value)}".${hint}${clinics} This is not a zero count.${readYear ? " Other years were not searched." : ""}`
  );
}
