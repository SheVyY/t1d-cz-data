// Shared pure parameter validation, byte-budgeted pagination, and allowlisted JSON loading helpers.
import type { StrictAllAgeSnapshot } from "./llms-txt.ts";
import { resolveSingleRegion } from "./mcp-geo.ts";
import { MCP_ALLOWED_FILES } from "./mcp-tool-defs.ts";
import { answerText } from "./mcp-text.ts";
import {
  isYearPartPath,
  latestCompleteYear,
  MCP_YEAR_SPLIT_TABLES,
  yearPartPath,
  type YearSplitHeader,
} from "./mcp-year-split.ts";
import { DATA_PORTAL_URL } from "./portal-constants.ts";
import { DATASET_SCHEMAS } from "./schemas.ts";

export type McpDataLoader = ((filename: string) => Promise<unknown>) & {
  /** Set by the Worker: read the largest tables one year at a time (Free plan CPU limit). */
  readsYearParts?: boolean;
};

export type McpToolResult = {
  content: Array<{ type: "text"; text: string }>;
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
};

export type McpResourceReadResult = {
  contents: Array<{ uri: string; mimeType: string; text: string }>;
};

/** A mistake in the call, with a message meant for the caller. Any other error stays internal. */
export class McpInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "McpInputError";
  }
}

export const MCP_LICENSE = "CC BY 4.0";
export const MCP_MAX_STRING_ARG = 200;
/** Soft structuredContent cap (~22 KB) so no single tool call blows up an LLM context window. */
export const MCP_MAX_PAGE_BYTES = 22_000;
export const SCHEMA_BY_NAME = new Map(DATASET_SCHEMAS.map((s) => [s.name, s]));

export function portalUrl(relPath: string): string {
  return `${DATA_PORTAL_URL}/${relPath.replace(/^\/+/, "")}`;
}

// Invisible, control and text-direction characters can hide an instruction inside a repeated value,
// and Markdown signs could turn it into a link or an image in the assistant's window.
const UNSAFE_ECHO = /[\p{C}\p{Zl}\p{Zp}[\]<>`]+/gu;

/** Repeats the caller's text in a message: short, visible characters only, no Markdown or quotes. */
export function clip(value: string, max = 64): string {
  const plain = value
    .slice(0, max * 4)
    .replace(UNSAFE_ECHO, " ")
    .replaceAll('"', "'")
    .replace(/\s+/g, " ")
    .trim();
  return plain.length <= max ? plain : `${plain.slice(0, max)}...`;
}

/** Rejects unexpected tool parameters instead of silently ignoring LLM typos (e.g. year vs from_year). */
export function assertAllowedKeys(
  toolName: string,
  args: Record<string, unknown>,
  allowed: readonly string[]
): void {
  const allowedSet = new Set(allowed);
  const unknown = Object.keys(args).filter((k) => !allowedSet.has(k));
  if (unknown.length > 0) {
    const shown = unknown.slice(0, 5).map((k) => clip(k, 40));
    const more = unknown.length > shown.length ? ` and ${unknown.length - shown.length} more` : "";
    throw new McpInputError(
      `Unknown parameter(s) for ${toolName}: ${shown.join(", ")}${more}. Allowed parameters: ${allowed.join(", ")}.`
    );
  }
}

export function optString(args: Record<string, unknown>, key: string): string | undefined {
  const val = args[key];
  if (val === undefined || val === null) return undefined;
  if (typeof val !== "string") throw new McpInputError(`Parameter "${key}" must be a string.`);
  if (val.length > MCP_MAX_STRING_ARG) {
    throw new McpInputError(
      `Parameter "${key}" exceeds maximum length of ${MCP_MAX_STRING_ARG} characters.`
    );
  }
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/** Validates an optional 7-digit Czech VZP code strictly (including rejecting whitespace-only strings). */
export function optVzpCode(args: Record<string, unknown>): string | undefined {
  if (
    !Object.prototype.hasOwnProperty.call(args, "vzp_code") ||
    args["vzp_code"] === undefined ||
    args["vzp_code"] === null
  ) {
    return undefined;
  }
  const raw = args["vzp_code"];
  if (typeof raw !== "string")
    throw new McpInputError(`Parameter "vzp_code" must be a 7-digit string.`);
  const trimmed = raw.trim();
  if (!/^\d{7}$/.test(trimmed)) {
    throw new McpInputError(
      `Invalid vzp_code "${clip(trimmed, 24)}". Czech VZP codes are 7 digits (e.g. "5020261").`
    );
  }
  return trimmed;
}

export function optInt(
  args: Record<string, unknown>,
  key: string,
  min: number,
  max: number
): number | undefined {
  const val = args[key];
  if (val === undefined || val === null) return undefined;
  if (typeof val !== "number" || !Number.isInteger(val) || val < min || val > max) {
    throw new McpInputError(`Parameter "${key}" must be an integer between ${min} and ${max}.`);
  }
  return val;
}

export function optBool(args: Record<string, unknown>, key: string, fallback: boolean): boolean {
  const val = args[key];
  if (val === undefined || val === null) return fallback;
  if (typeof val !== "boolean") throw new McpInputError(`Parameter "${key}" must be a boolean.`);
  return val;
}

export function optEnum<T extends string>(
  args: Record<string, unknown>,
  key: string,
  allowed: readonly T[],
  fallback?: T
): T | undefined {
  const raw = optString(args, key);
  if (raw === undefined) return fallback;
  if (!(allowed as readonly string[]).includes(raw)) {
    throw new McpInputError(
      `Invalid "${key}": "${clip(raw, 40)}". Allowed values: ${allowed.join(", ")}.`
    );
  }
  return raw as T;
}

export function errorResult(message: string): McpToolResult {
  return { content: [{ type: "text", text: message }], isError: true };
}

export function okResult(summary: string, structured: Record<string, unknown>): McpToolResult {
  return {
    content: [{ type: "text", text: answerText(summary, structured) }],
    structuredContent: structured,
  };
}

/** Extracts the first non-empty ISO generation timestamp from loaded dataset JSONs, or null if absent. */
export function extractDataGeneratedAt(...docs: readonly unknown[]): string | null {
  for (const doc of docs) {
    if (doc !== null && typeof doc === "object" && "generatedAt" in doc) {
      const val = (doc as { generatedAt?: unknown }).generatedAt;
      if (typeof val === "string" && val.trim().length > 0) return val.trim();
    }
  }
  return null;
}

/** Resolves a single NUTS-3 region or returns an actionable unknown/ambiguous MCP error result. */
export function resolveRegionOrError(
  regions: ReadonlyMap<string, string>,
  rawRegion: string,
  label: string,
  examples: string
): { ok: true; code: string; name: string } | { ok: false; error: McpToolResult } {
  const res = resolveSingleRegion(regions, rawRegion);
  if (res.status === "none") {
    return { ok: false, error: errorResult(`Unknown ${label} "${clip(rawRegion)}". ${examples}`) };
  }
  if (res.status === "ambiguous") {
    const list = res.matches.map((m) => `${m.code} (${m.name})`).join(", ");
    return {
      ok: false,
      error: errorResult(
        `Ambiguous ${label} "${clip(rawRegion)}" matched ${res.matches.length} regions: ${list}. Specify an exact NUTS-3 code (e.g. "CZ064") or full region name.`
      ),
    };
  }
  return { ok: true, code: res.code, name: res.name };
}

/** Enforces the strict processed-JSON allowlist before invoking any storage/HTTP loader. */
export function isAllowedDataFile(filename: string): boolean {
  return MCP_ALLOWED_FILES.has(filename) || isYearPartPath(filename);
}

export async function loadAllowedJson<T>(loader: McpDataLoader, filename: string): Promise<T> {
  if (!isAllowedDataFile(filename)) {
    throw new Error(`Disallowed data file requested: "${clip(filename, 60)}".`);
  }
  return (await loader(filename)) as T;
}

/**
 * Loads a table, or only one year of it when the loader reads the largest tables in parts.
 * Without a year it takes the latest complete one if the caller allows it, else it asks for a year.
 */
export async function loadTable<T>(
  loader: McpDataLoader,
  dataset: string,
  year: number | undefined,
  options: { defaultToLatestCompleteYear?: boolean } = {}
): Promise<T> {
  if (!loader.readsYearParts || !MCP_YEAR_SPLIT_TABLES.has(dataset)) {
    return loadAllowedJson<T>(loader, `${dataset}.json`);
  }
  const header = await loadAllowedJson<YearSplitHeader>(loader, yearPartPath(dataset, "index"));
  const years = header.availableYears;
  const wanted = year ?? (options.defaultToLatestCompleteYear ? latestCompleteYear(header) : year);
  if (wanted === undefined) {
    throw new McpInputError(
      `${dataset} is large, so this server reads it one year at a time. Add a year filter and call once per year (available years: ${years.join(", ")}).`
    );
  }
  if (!years.includes(wanted)) {
    throw new McpInputError(
      `Year ${wanted} is not published in ${dataset} (available years: ${years[0]}-${years.at(-1)}). Do NOT extrapolate, forecast, or invent figures for unpublished years.`
    );
  }
  return loadAllowedJson<T>(loader, yearPartPath(dataset, wanted));
}

/** Leaves out empty fields of a catalog row. Never for statistics, where null means hidden. */
export function withoutEmpty(row: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(row).filter(([, v]) => v !== null && v !== ""));
}

/** Counts ready to quote: an assistant that counts rows by itself often gets it wrong. */
export function countBy<T>(rows: readonly T[], key: (row: T) => string): Record<string, number> {
  return Object.fromEntries([...Map.groupBy(rows, key)].map(([name, list]) => [name, list.length]));
}

export function schemaNote(datasetName: string): string {
  return SCHEMA_BY_NAME.get(datasetName)?.methodologyNoteCs ?? "";
}

/** Keeps public suppression_flag opaque (maps legacy "secondary" in SUKL rows to "primary"). */
export function sanitizeSuppressionFlag<T extends Record<string, unknown>>(row: T): T {
  if (row["suppression_flag"] === "secondary") {
    return { ...row, suppression_flag: "primary" };
  }
  return row;
}

export async function loadStrictLatest(
  loader: McpDataLoader,
  sex: "all" | "female" | "male" = "all"
): Promise<StrictAllAgeSnapshot | null> {
  const doc = await loadAllowedJson<{
    rows: Array<StrictAllAgeSnapshot & { age_band: string; sex: string }>;
  }>(loader, "t1d-ndr-strict-insulin-only.json");
  const latest = doc.rows
    .filter((r) => r.age_band === "all" && r.sex === sex)
    .sort((a, b) => b.year - a.year)[0];
  if (!latest) return null;
  return {
    year: latest.year,
    sex: latest.sex,
    patients: latest.patients,
    all_dm_patients: latest.all_dm_patients,
    share_of_all_dm_pct: latest.share_of_all_dm_pct,
    insulin_only_patients: latest.insulin_only_patients,
  };
}

/**
 * Slices a matched array with consistent offset/limit pagination, an optional byte budget cap
 * to prevent context-window bloat on wide tables, and maxOffset awareness so next_offset is
 * always valid if emitted.
 */
export function paginate<T>(
  items: readonly T[],
  offset: number,
  limit: number,
  nextHint: string,
  maxOffset = 25_000,
  maxBytes = MCP_MAX_PAGE_BYTES
): {
  slice: T[];
  meta: {
    total_matched: number;
    offset: number;
    returned: number;
    truncated: boolean;
    next_offset?: number;
    next_hint?: string;
  };
} {
  const candidates = items.slice(offset, offset + limit);
  const slice: T[] = [];
  let bytes = 0;
  for (const item of candidates) {
    const itemBytes = JSON.stringify(item).length + 1;
    if (slice.length > 0 && bytes + itemBytes > maxBytes) break;
    slice.push(item);
    bytes += itemBytes;
  }
  const nextOff = offset + slice.length;
  const truncated = nextOff < items.length;
  const canPageNext = truncated && nextOff <= maxOffset;
  return {
    slice,
    meta: {
      total_matched: items.length,
      offset,
      returned: slice.length,
      truncated,
      ...(canPageNext ? { next_offset: nextOff } : {}),
      ...(truncated
        ? {
            next_hint: canPageNext
              ? `${nextHint} Note: sums computed over a truncated page are incomplete.`
              : `Reached maximum offset (${maxOffset}). Narrow the query with filters (e.g. year, region, or category) to inspect remaining rows.`,
          }
        : {}),
    },
  };
}
