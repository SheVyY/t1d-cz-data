// Writes the text half of an answer. Some apps show the assistant only this text and others only the
// structured data, so both hold the same figures, notes and sources. A table reads better than JSON
// and takes about half the space.
type Row = Record<string, unknown>;

/** Written in their own part of the text, or already visible in it. */
const PLACED_KEYS: ReadonlySet<string> = new Set(
  "dataset license source_url data_generated_at official_sources more_official_sources sources_note all_sources_url cite_as cite_as_cs who_is_counted purpose server_status caveats columns next_hint next_offset truncated offset returned".split(
    " "
  )
);

const isRecord = (value: unknown): value is Row =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const isTable = (value: unknown): value is Row[] =>
  Array.isArray(value) && value.length > 0 && value.every(isRecord);

function cell(value: unknown): string {
  if (value === undefined) return "";
  const text = typeof value === "object" && value !== null ? JSON.stringify(value) : String(value);
  return text.replace(/[\p{C}\p{Zl}\p{Zp}\s]+/gu, " ").replaceAll("|", "\\|");
}

/** Nested parts of a row become columns such as "clinics.total_sites". */
function flatten(row: Row, prefix = ""): Row {
  const flat: Row = {};
  for (const [key, value] of Object.entries(row)) {
    if (isRecord(value)) Object.assign(flat, flatten(value, `${prefix}${key}.`));
    else
      flat[prefix + key] = isTable(value) ? value : Array.isArray(value) ? value.join(", ") : value;
  }
  return flat;
}

const list = (row: Row): string[] => Object.entries(row).map(([k, v]) => `- ${k}: ${cell(v)}`);

/** What is the same in every row stands once above the table, so the table shows what differs. */
function table(rows: readonly Row[]): string[] {
  const flat = rows.map((row) => flatten(row));
  if (flat.length === 1) return list(flat[0]!);
  const columns = [...new Set(flat.flatMap((row) => Object.keys(row)))];
  const same = columns.filter((c) => flat.every((row) => cell(row[c]) === cell(flat[0]![c])));
  const shown = columns.filter((c) => !same.includes(c));
  const line = (cells: readonly string[]): string => `| ${cells.join(" | ")} |`;
  return [
    ...(same.length > 0
      ? [`In every row: ${same.map((c) => `${c}=${cell(flat[0]![c])}`).join("; ")}`, ""]
      : []),
    ...(shown.length > 0
      ? [
          line(shown),
          line(shown.map(() => "---")),
          ...flat.map((row) => line(shown.map((c) => cell(row[c])))),
        ]
      : []),
  ];
}

function sources(structured: Row): string[] {
  const files = isTable(structured["official_sources"]) ? structured["official_sources"] : [];
  const line = (label: string, key: string): string[] =>
    typeof structured[key] === "string" ? [`- ${label}: ${structured[key]}`] : [];
  return [
    ...line("Who is counted", "who_is_counted"),
    ...line("Cite as", "cite_as"),
    ...line("Cite as, in a Czech answer", "cite_as_cs"),
    ...line("Data page", "source_url"),
    ...files.map(
      (file) =>
        `- Official file: ${cell(file["name"])}, ${cell(file["url"])} (${cell(file["downloaded"])})`
    ),
    ...line("Note", "sources_note"),
    ...line("Purpose", "purpose"),
    ...line("Status", "server_status"),
  ];
}

export function answerText(summary: string, structured: Row): string {
  const facts: string[] = [];
  const parts: string[] = [];
  for (const [key, value] of Object.entries(structured)) {
    if (PLACED_KEYS.has(key) || value === undefined) continue;
    if (isTable(value)) parts.push("", `## ${key}`, "", ...table(value));
    else if (isRecord(value)) {
      const fields = Object.entries(flatten(value)).map(([k, v]) => `${k}=${cell(v)}`);
      facts.push(`- ${key}: ${fields.join("; ")}`);
    } else facts.push(`- ${key}: ${cell(Array.isArray(value) ? value.join(", ") : value)}`);
  }
  const caveats = structured["caveats"];
  const notes = Array.isArray(caveats) ? caveats.map((note) => `- ${cell(note)}`) : [];
  const more = structured["next_hint"];
  return [
    summary,
    ...(facts.length > 0 ? ["", ...facts] : []),
    ...parts,
    ...(typeof more === "string"
      ? ["", `More rows start at offset=${cell(structured["next_offset"])}. ${more}`]
      : []),
    ...(notes.length > 0 ? ["", "## How to read it", "", ...notes] : []),
    "",
    "## Sources",
    "",
    ...sources(structured),
  ].join("\n");
}
