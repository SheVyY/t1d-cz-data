// Shared text-formatting utilities used across XML feeds, accessible SVGs, and Markdown reports.

/**
 * Deterministic UTF-16 code-unit string comparator independent of host OS/ICU locale.
 * Use for codes, identifiers, and enum keys so published CSV/JSON/Parquet order never drifts across machines.
 */
export function compareCodeUnits(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Escapes XML text and attribute values, including apostrophes. */
export function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

/**
 * Renders an aligned Markdown table whose padded column widths match Prettier's formatting
 * so generated files (`DATA_CHANGELOG.md`, `data/CATALOG.md`) pass `prettier --check` as-is.
 */
export function formatMarkdownTable(
  headers: readonly string[],
  align: ReadonlyArray<"left" | "right">,
  rows: readonly (readonly string[])[]
): string[] {
  const widths = headers.map((h, i) =>
    Math.max(3, h.length, ...rows.map((r) => (r[i] ?? "").length))
  );
  const pad = (val: string, w: number, dir: "left" | "right") =>
    dir === "right" ? val.padStart(w, " ") : val.padEnd(w, " ");
  const headerLine = `| ${headers.map((h, i) => pad(h, widths[i]!, align[i]!)).join(" | ")} |`;
  const sepLine = `| ${widths
    .map((w, i) => (align[i] === "right" ? `${"-".repeat(w - 1)}:` : "-".repeat(w)))
    .join(" | ")} |`;
  const bodyLines = rows.map(
    (r) => `| ${headers.map((_, i) => pad(r[i] ?? "", widths[i]!, align[i]!)).join(" | ")} |`
  );
  return [headerLine, sepLine, ...bodyLines];
}

/** Czech price label with up to two decimals, or "-" when the price is unknown. */
export function formatCzk(value: number | null): string {
  return value === null ? "-" : `${value.toLocaleString("cs-CZ", { maximumFractionDigits: 2 })} Kč`;
}
