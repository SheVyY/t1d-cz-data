// Explains how a figure was made, for readers who have to defend it: rules, columns, original files.
import sourcesCatalog from "../sources.json" with { type: "json" };
import {
  assertAllowedKeys,
  errorResult,
  okResult,
  optEnum,
  portalUrl,
  SCHEMA_BY_NAME,
  type McpDataLoader,
  type McpToolResult,
} from "./mcp-helpers.ts";
import { METHODOLOGY_TOPICS, type MethodologyTopic } from "./mcp-methodology-topics.ts";
import { answerProof, loadSourceFiles, type SourceFile } from "./mcp-provenance.ts";
import { resolveFieldDescriptionEn } from "./schema-en-columns.ts";
import { REPO_URL } from "./schema-types.ts";

const TOPIC_IDS = METHODOLOGY_TOPICS.map((topic) => topic.id);
const METHODOLOGY_PAGE = "docs/en/methodology.html";

/** GitHub builds the address of a heading this way. */
export function headingAnchor(heading: string): string {
  const slug = heading
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .replaceAll(" ", "-");
  return encodeURIComponent(slug);
}

function describeTopic(topic: MethodologyTopic) {
  return {
    topic: topic.id,
    title: topic.title,
    explanation: topic.text,
    full_chapter_url: `${REPO_URL}/blob/main/METHODOLOGY.md#${headingAnchor(topic.chapter)}`,
  };
}

/** Adds the official description of the source, which is only in our list of sources. */
function describeFile(file: SourceFile) {
  const listed = sourcesCatalog.sources.find(
    ({ id }) => id === file.sourceId || id === file.sourceId.replace(/-20\d\d$/, "")
  ) as { landingPageUrl?: string; methodologyPdf?: string } | undefined;
  return {
    name: file.name,
    url: file.url,
    ...(listed?.landingPageUrl ? { official_page: listed.landingPageUrl } : {}),
    ...(listed?.methodologyPdf ? { official_methodology_pdf: listed.methodologyPdf } : {}),
    license: file.license,
    published: file.lastModified ?? null,
    downloaded: file.fetchedAt.slice(0, 10),
    sha256: file.sha256,
  };
}

export async function toolGetMethodology(
  args: Record<string, unknown>,
  loader: McpDataLoader
): Promise<McpToolResult> {
  assertAllowedKeys("t1d_get_methodology", args, ["dataset", "topic"]);
  const dataset = optEnum(args, "dataset", [...SCHEMA_BY_NAME.keys()]);
  const topicId = optEnum(args, "topic", TOPIC_IDS);
  if (dataset && topicId) {
    return errorResult("Pass either dataset or topic, not both.");
  }

  const links = {
    methodology_page: portalUrl(METHODOLOGY_PAGE),
    methodology_page_cs: portalUrl("docs/metodika.html"),
    full_methodology_cs: `${REPO_URL}/blob/main/METHODOLOGY.md`,
    source_code: REPO_URL,
    report_an_error: `${REPO_URL}/issues`,
  };

  if (!dataset) {
    const topics = METHODOLOGY_TOPICS.filter((topic) => !topicId || topic.id === topicId);
    return okResult(
      topicId
        ? `Methodology of t1d-cz-data: ${topics[0]?.title}.`
        : `Methodology of t1d-cz-data in ${topics.length} topics. For one table pass dataset.`,
      {
        dataset: "METHODOLOGY.md",
        ...(await answerProof(loader, { tables: [], page: METHODOLOGY_PAGE, docs: [] })),
        caveats: [
          "This is a summary. The full chapters are in Czech; the linked chapter takes precedence.",
          "Retell it in plain words for a person outside statistics. Leave out file names, column names and register codes unless they ask for them.",
        ],
        topics: topics.map(describeTopic),
        links,
      }
    );
  }

  const spec = SCHEMA_BY_NAME.get(dataset)!;
  const files = await loadSourceFiles(loader, [dataset]);
  return okResult(`Methodology of table ${dataset}: ${spec.titleEn}.`, {
    dataset,
    ...(await answerProof(loader, { tables: [dataset], page: METHODOLOGY_PAGE, docs: [] })),
    caveats: [
      "methodology_note_cs is the note published with the table, in Czech. Translate it faithfully and keep every number.",
    ],
    topics: METHODOLOGY_TOPICS.filter((topic) => topic.tables.test(dataset)).map(describeTopic),
    table: {
      title_en: spec.titleEn,
      title_cs: spec.titleCs,
      description_en: spec.descriptionEn,
      methodology_note_cs: spec.methodologyNoteCs,
      one_row_is_identified_by: spec.primaryKey,
      columns: spec.fields.map((field) => ({
        name: field.name,
        meaning: resolveFieldDescriptionEn(dataset, field),
        ...(field.unit ? { unit: field.unit } : {}),
      })),
      csv_url: portalUrl(`data/processed/${dataset}.csv`),
      json_url: portalUrl(`data/processed/${dataset}.json`),
    },
    source_files: files.map(describeFile),
    how_to_check:
      "Open csv_url to see the published rows. To check the original, download a file from source_files; if its SHA-256 differs, the office has published a newer version since our download.",
    links,
  });
}
