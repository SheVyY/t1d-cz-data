// Flag parsing and run planning for `pnpm audit:web`. No flags means the full matrix; a preset
// or flags only ever remove cases, and an unknown value or an empty selection fails loudly.
import {
  AUDIT_BROWSERS,
  AUDIT_MATRIX,
  AUDIT_TARGETS,
  type AuditBrowserName,
} from "./audit-web-matrix.ts";
import type { PageTarget, ViewportCase } from "./audit-web-checks.ts";

export type AuditScheme = "light" | "dark";
export const AUDIT_SCHEMES: readonly AuditScheme[] = ["light", "dark"];

export type SiteChecks = "run" | "skip" | "only";
const SITE_CHECKS: readonly SiteChecks[] = ["run", "skip", "only"];

export interface AuditOptions {
  pages: Set<string>;
  browsers: Set<AuditBrowserName>;
  /** Allowed widths per browser; WebKit is narrower than Chromium in the fast preset. */
  widths: Record<AuditBrowserName, Set<number>>;
  schemes: Set<AuditScheme>;
  /** Dark mode runs only at these widths. */
  darkWidths: Set<number>;
  /**
   * Site-wide checks (deep links, anchors) run in Chromium and are page and width independent:
   * "run" with the cases, "only" without them (a second parallel CI job), "skip" for filtered runs.
   */
  siteChecks: SiteChecks;
}

export interface PlannedCase {
  target: PageTarget;
  vp: ViewportCase;
}

const ALL_WIDTHS = [
  ...new Set(
    AUDIT_BROWSERS.flatMap((b) =>
      [...AUDIT_MATRIX[b].light, ...AUDIT_MATRIX[b].dark.map((d) => d.vp)].map((v) => v.width)
    )
  ),
].sort((a, b) => a - b);

const widthsOf = (b: AuditBrowserName) =>
  new Set([...AUDIT_MATRIX[b].light, ...AUDIT_MATRIX[b].dark.map((d) => d.vp)].map((v) => v.width));

/** Named subsets. "pr" is the fast pull request set; "full" is the whole matrix. */
export const AUDIT_PRESETS = {
  full: {},
  // WebKit widths are intersected with the ones WebKit audits, so 1024 only applies if WebKit gains it.
  pr: { webkitWidths: [375, 820, 1024], darkWidths: [375] },
} as const satisfies Record<string, { webkitWidths?: number[]; darkWidths?: number[] }>;

export function defaultOptions(): AuditOptions {
  return {
    pages: new Set(AUDIT_TARGETS.map((t) => t.label)),
    browsers: new Set(AUDIT_BROWSERS),
    widths: { chromium: widthsOf("chromium"), webkit: widthsOf("webkit") },
    schemes: new Set(AUDIT_SCHEMES),
    darkWidths: new Set(ALL_WIDTHS),
    siteChecks: "run",
  };
}

function list(flag: string, raw: string | undefined): string[] {
  const items = (raw ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (items.length === 0) throw new Error(`${flag} needs a comma separated list of values.`);
  return items;
}

function pick<T extends string>(flag: string, raw: string | undefined, allowed: readonly T[]): T[] {
  return list(flag, raw).map((v) => {
    if (!(allowed as readonly string[]).includes(v)) {
      throw new Error(`Unknown value for ${flag}: "${v}". Allowed: ${allowed.join(", ")}.`);
    }
    return v as T;
  });
}

/** Parses `--flag value` and `--flag=value` pairs; anything else is an error. */
function rawFlags(argv: string[]): Map<string, string> {
  const out = new Map<string, string>();
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    const m = /^--([a-z-]+)(?:=(.*))?$/.exec(arg);
    if (!m) throw new Error(`Unknown argument: "${arg}".`);
    const name = m[1]!;
    if (!["pages", "browsers", "widths", "schemes", "preset", "site-checks"].includes(name)) {
      throw new Error(
        `Unknown flag: --${name}. Allowed: --pages, --browsers, --widths, --schemes, --preset, --site-checks.`
      );
    }
    const value = m[2] ?? argv[++i];
    if (value === undefined || value.startsWith("--")) throw new Error(`--${name} needs a value.`);
    out.set(name, value);
  }
  return out;
}

export function parseAuditOptions(argv: string[]): AuditOptions {
  const flags = rawFlags(argv);
  const opts = defaultOptions();

  const presetName = flags.get("preset");
  if (presetName !== undefined) {
    const [name] = pick(
      "--preset",
      presetName,
      Object.keys(AUDIT_PRESETS) as (keyof typeof AUDIT_PRESETS)[]
    );
    const preset = AUDIT_PRESETS[name!] as { webkitWidths?: number[]; darkWidths?: number[] };
    if (preset.webkitWidths) {
      opts.widths.webkit = new Set(
        [...opts.widths.webkit].filter((w) => preset.webkitWidths!.includes(w))
      );
    }
    if (preset.darkWidths) opts.darkWidths = new Set(preset.darkWidths);
  }

  if (flags.has("pages")) {
    opts.pages = new Set(
      pick(
        "--pages",
        flags.get("pages"),
        AUDIT_TARGETS.map((t) => t.label)
      )
    );
    opts.siteChecks = "skip";
  }
  if (flags.has("browsers"))
    opts.browsers = new Set(pick("--browsers", flags.get("browsers"), AUDIT_BROWSERS));
  if (flags.has("widths")) {
    const picked = new Set(
      pick("--widths", flags.get("widths"), ALL_WIDTHS.map(String)).map(Number)
    );
    // An explicit width wins over the preset's narrower WebKit and dark sets.
    opts.widths = { chromium: picked, webkit: picked };
    opts.darkWidths = picked;
    opts.siteChecks = "skip";
  }
  if (flags.has("schemes"))
    opts.schemes = new Set(pick("--schemes", flags.get("schemes"), AUDIT_SCHEMES));

  if (flags.has("site-checks")) {
    opts.siteChecks = pick("--site-checks", flags.get("site-checks"), SITE_CHECKS)[0]!;
  }
  if (opts.siteChecks === "only" && !opts.browsers.has("chromium")) {
    throw new Error("--site-checks only needs chromium in --browsers.");
  }

  if (
    !siteChecksRun(opts) &&
    planAudit("chromium", opts).length + planAudit("webkit", opts).length === 0
  ) {
    throw new Error("The selected pages, browsers, widths and schemes match no audit case.");
  }
  return opts;
}

/** Cases for one browser in run order: light viewports, then dark ones. Empty if not selected. */
export function planAudit(browser: AuditBrowserName, opts: AuditOptions): PlannedCase[] {
  if (!opts.browsers.has(browser) || opts.siteChecks === "only") return [];
  const targets = AUDIT_TARGETS.filter((t) => opts.pages.has(t.label));
  const plan: PlannedCase[] = [];
  if (opts.schemes.has("light")) {
    for (const target of targets) {
      for (const vp of AUDIT_MATRIX[browser].light) {
        if (opts.widths[browser].has(vp.width)) plan.push({ target, vp });
      }
    }
  }
  if (opts.schemes.has("dark")) {
    for (const { vp, pages } of AUDIT_MATRIX[browser].dark) {
      if (!opts.widths[browser].has(vp.width) || !opts.darkWidths.has(vp.width)) continue;
      for (const target of targets) {
        if (pages === "all" || target.kind === "charts") plan.push({ target, vp });
      }
    }
  }
  return plan;
}

/** True when the Chromium site-wide checks belong to this run. */
export function siteChecksRun(opts: AuditOptions): boolean {
  return opts.siteChecks !== "skip" && opts.browsers.has("chromium");
}
