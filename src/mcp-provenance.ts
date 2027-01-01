// Gives every answer its proof: the official files behind the table, when we downloaded them and a
// ready citation. The list comes from provenance.json, because the header of a table names only the
// main file, and a reader who checks a rate also needs the population data it was divided by.
import {
  extractDataGeneratedAt,
  loadAllowedJson,
  MCP_LICENSE,
  portalUrl,
  SCHEMA_BY_NAME,
  type McpDataLoader,
} from "./mcp-helpers.ts";
import { whoIsCounted } from "./mcp-who-counted.ts";
import { DATA_VERSION } from "./portal-constants.ts";

export const PROVENANCE_FILE = "provenance.json";

export const SERVER_STATUS =
  "beta: this server is tested and improved continuously. Its figures come from the published tables, but the answer is written by the AI model you use, and models differ, so complete accuracy cannot be guaranteed. Before you publish or decide anything, check the figures against official_sources.";

/** Stands in every answer, so the limit holds even in an app that ignores the server instructions. */
export const SERVER_PURPOSE =
  "Data lookup only. The figures are register statistics and public reimbursement terms, with help on how to read them. They are not advice on treatment, insulin, doses, pumps or sensors, which belongs to a diabetologist, and they do not rank products, clinics or districts.";

/**
 * An answer names the files it stands on. The most is the trend of dispensed medicines: one file a
 * year, the list of medicines and the population. A lower limit left out the newest years.
 */
const MAX_SOURCES = 16;

export type SourceFile = {
  sourceId: string;
  name: string;
  license: string;
  url: string;
  sha256: string;
  lastModified?: string | null;
  fetchedAt: string;
};

type ProvenanceDocument = { sources: Record<string, SourceFile> };

export async function loadSourceFiles(
  loader: McpDataLoader,
  tables: readonly string[],
  years: readonly number[] = []
): Promise<SourceFile[]> {
  if (tables.length === 0) return [];
  const { sources } = await loadAllowedJson<ProvenanceDocument>(loader, PROVENANCE_FILE);
  const ids = new Set(tables.flatMap((table) => SCHEMA_BY_NAME.get(table)?.sourceIds ?? []));
  return [...ids].flatMap((id) => {
    const single = sources[id];
    if (single) return [single];
    // SUKL publishes one file per year: name the years in the answer, otherwise the newest one.
    const yearly = Object.values(sources).filter(
      (s) => /^-20\d\d$/.test(s.sourceId.slice(id.length)) && s.sourceId.startsWith(id)
    );
    const used = yearly.filter((s) => years.includes(Number(s.sourceId.slice(-4))));
    return used.length > 0 ? used : yearly.slice(-1);
  });
}

/** "ÚZIS NDR NR-18-01: Národní diabetologický registr (...)" is cited as "ÚZIS NDR NR-18-01". */
function shortName(source: SourceFile): string {
  return (source.name.split(":")[0] ?? source.name).replace(/\s*\([^)]*\)/g, "").trim();
}

type ProofInput = {
  /** Tables the figures come from; empty when the answer holds no figures. */
  tables: readonly string[];
  /** Page or file of the portal where a person sees the same data. */
  page: string;
  docs: readonly unknown[];
  rows?: readonly Record<string, unknown>[];
  /** Groups of people in the answer, when they are not in `rows`. */
  cohorts?: readonly string[];
};

export async function answerProof(loader: McpDataLoader, input: ProofInput) {
  const counted =
    input.tables.length > 0
      ? whoIsCounted(input.tables[0]!, input.cohorts ?? input.rows?.map((row) => row["cohort"]))
      : null;
  const years = [...new Set((input.rows ?? []).map((row) => row["year"]))].filter(
    (year) => typeof year === "number"
  );
  // Figures without the list of files still have source_url, so a failed download does not hide them.
  const files = await loadSourceFiles(loader, input.tables, years).catch(() => null);
  const sourceUrl = portalUrl(input.page);
  const generatedAt = extractDataGeneratedAt(...input.docs);
  const names = [...new Set((files ?? []).map(shortName))];
  const cite = (processedBy: string, dataOf: string): string =>
    `${names.length > 0 ? `${names.join(", ")}. ${processedBy} ` : ""}t1d-cz-data (${DATA_VERSION}${generatedAt ? `, ${dataOf} ${generatedAt.slice(0, 10)}` : ""}), ${MCP_LICENSE}. ${sourceUrl}`;
  return {
    license: MCP_LICENSE,
    source_url: sourceUrl,
    data_generated_at: generatedAt,
    official_sources: (files ?? []).slice(0, MAX_SOURCES).map((file) => ({
      name: file.name,
      url: file.url,
      downloaded: file.fetchedAt.slice(0, 10),
    })),
    ...(files && files.length > MAX_SOURCES
      ? { more_official_sources: files.length - MAX_SOURCES }
      : {}),
    ...(files
      ? {}
      : { sources_note: "The list of official files could not be read now. See all_sources_url." }),
    all_sources_url: portalUrl(`data/processed/${PROVENANCE_FILE}`),
    cite_as: cite("Processed by", "data of"),
    cite_as_cs: cite("Zpracoval projekt", "data z"),
    ...(counted ? { who_is_counted: counted } : {}),
    purpose: SERVER_PURPOSE,
    server_status: SERVER_STATUS,
  };
}
