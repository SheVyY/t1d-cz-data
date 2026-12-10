// Shared pure parameter validation, byte-budgeted pagination, and allowlisted JSON loading helpers.
import type { StrictAllAgeSnapshot } from "./llms-txt.ts";
import { norm, resolveSingleRegion } from "./mcp-geo.ts";
import { MCP_ALLOWED_FILES } from "./mcp-tool-defs.ts";
import { DATA_PORTAL_URL } from "./portal-constants.ts";
import { DATASET_SCHEMAS } from "./schemas.ts";

export { norm };

export type McpDataLoader = (filename: string) => Promise<unknown>;

export type McpToolResult = {
  content: Array<{ type: "text"; text: string }>;
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
};

export type McpResourceReadResult = {
  contents: Array<{ uri: string; mimeType: string; text: string }>;
};

export const MCP_LICENSE = "CC BY 4.0";
export const MCP_MAX_STRING_ARG = 200;
/** Soft structuredContent cap (~22 KB) so no single tool call blows up an LLM context window. */
export const MCP_MAX_PAGE_BYTES = 22_000;
export const SCHEMA_BY_NAME = new Map(DATASET_SCHEMAS.map((s) => [s.name, s]));

export function portalUrl(relPath: string): string {
  return `${DATA_PORTAL_URL}/${relPath.replace(/^\/+/, "")}`;
}

/** Truncates echoed user input in error messages to prevent response amplification. */
export function clip(value: string, max = 64): string {
  return value.length <= max ? value : `${value.slice(0, max)}...`;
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
    throw new Error(
      `Unknown parameter(s) for ${toolName}: ${unknown.map((k) => clip(k, 40)).join(", ")}. Allowed parameters: ${allowed.join(", ")}.`
    );
  }
}

export function optString(args: Record<string, unknown>, key: string): string | undefined {
  const val = args[key];
  if (val === undefined || val === null) return undefined;
  if (typeof val !== "string") throw new Error(`Parameter "${key}" must be a string.`);
  if (val.length > MCP_MAX_STRING_ARG) {
    throw new Error(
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
  if (typeof raw !== "string") throw new Error(`Parameter "vzp_code" must be a 7-digit string.`);
  const trimmed = raw.trim();
  if (!/^\d{7}$/.test(trimmed)) {
    throw new Error(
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
    throw new Error(`Parameter "${key}" must be an integer between ${min} and ${max}.`);
  }
  return val;
}

export function optBool(args: Record<string, unknown>, key: string, fallback: boolean): boolean {
  const val = args[key];
  if (val === undefined || val === null) return fallback;
  if (typeof val !== "boolean") throw new Error(`Parameter "${key}" must be a boolean.`);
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
    throw new Error(`Invalid "${key}": "${clip(raw, 40)}". Allowed values: ${allowed.join(", ")}.`);
  }
  return raw as T;
}

export function errorResult(message: string): McpToolResult {
  return { content: [{ type: "text", text: message }], isError: true };
}

export function okResult(summary: string, structured: Record<string, unknown>): McpToolResult {
  return {
    content: [{ type: "text", text: `${summary}\n${JSON.stringify(structured)}` }],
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
export async function loadAllowedJson<T>(loader: McpDataLoader, filename: string): Promise<T> {
  if (!MCP_ALLOWED_FILES.has(filename)) {
    throw new Error(`Disallowed data file requested: "${clip(filename, 60)}".`);
  }
  return (await loader(filename)) as T;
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
  loader: McpDataLoader
): Promise<StrictAllAgeSnapshot | null> {
  const doc = await loadAllowedJson<{
    rows: Array<StrictAllAgeSnapshot & { age_band: string; sex: string }>;
  }>(loader, "t1d-ndr-strict-insulin-only.json");
  const latest = doc.rows
    .filter((r) => r.age_band === "all" && r.sex === "all")
    .sort((a, b) => b.year - a.year)[0];
  if (!latest) return null;
  return {
    year: latest.year,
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
