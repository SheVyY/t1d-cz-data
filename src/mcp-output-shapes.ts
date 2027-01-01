// Output schema parts shared by the tools, so every answer declares its sources the same way.
export const BASE_OUTPUT_PROPS = {
  dataset: { type: "string" },
  license: { type: "string" },
  source_url: { type: "string" },
  data_generated_at: { type: ["string", "null"] },
  official_sources: {
    type: "array",
    items: {
      type: "object",
      required: ["name", "url", "downloaded"],
      properties: {
        name: { type: "string" },
        url: { type: "string" },
        downloaded: { type: "string" },
      },
    },
  },
  more_official_sources: { type: "integer" },
  sources_note: { type: "string" },
  all_sources_url: { type: "string" },
  cite_as: { type: "string" },
  cite_as_cs: { type: "string" },
  who_is_counted: { type: "string" },
  purpose: { type: "string" },
  server_status: { type: "string" },
  caveats: { type: "array", items: { type: "string" } },
} as const;

export function pagedOutput(
  itemsKey: string,
  extraRequired: readonly string[] = [],
  extraProps: Record<string, unknown> = {}
): { type: "object" } & Record<string, unknown> {
  return {
    type: "object",
    required: [
      "dataset",
      "license",
      "source_url",
      "data_generated_at",
      "official_sources",
      "cite_as",
      "purpose",
      "server_status",
      "caveats",
      ...extraRequired,
      "total_matched",
      "offset",
      "returned",
      "truncated",
      itemsKey,
    ],
    properties: {
      ...BASE_OUTPUT_PROPS,
      ...extraProps,
      total_matched: { type: "integer" },
      offset: { type: "integer" },
      returned: { type: "integer" },
      truncated: { type: "boolean" },
      next_offset: { type: "integer" },
      next_hint: { type: "string" },
      [itemsKey]: { type: "array", items: { type: "object" } },
    },
  };
}
