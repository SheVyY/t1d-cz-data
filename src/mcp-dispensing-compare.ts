// Compares dispensed packages between years or regions in one answer. Without it an assistant called
// the server up to 16 times to find out where the most insulin was dispensed.
import {
  DISPENSING_TOTALS_TABLE,
  dispensingTotals,
  type DispensingRow,
  type DispensingTotal,
} from "./mcp-dispensing-totals.ts";
import {
  errorResult,
  loadAllowedJson,
  loadTable,
  okResult,
  paginate,
  resolveRegionOrError,
  schemaNote,
  type McpDataLoader,
  type McpToolResult,
} from "./mcp-helpers.ts";
import { answerProof } from "./mcp-provenance.ts";
import { yearPartPath } from "./mcp-year-split.ts";

type Header = { generatedAt?: string; monthsByYear?: Record<string, number> };

type CompareInput = {
  kind: "insulin" | "glucagon";
  dataset: string;
  by: "year" | "region";
  region: string | undefined;
  year: number | undefined;
  /** Exact values of row columns, such as { insulin_group: "rapid_acting", month: 3 }. */
  only: Readonly<Record<string, string | number | undefined>>;
  limit: number;
  offset: number;
};

type Compared = {
  year: number;
  region_code: string;
  region_name: string;
  packages: number | null;
  packages_per_1000_residents: number | null;
  rows_suppressed: number;
  months_covered?: number;
  packages_by_group?: Record<string, number | null>;
};

async function readTotals(
  loader: McpDataLoader,
  { dataset, by, year, only }: CompareInput
): Promise<{ header: Header; totals: DispensingTotal[] }> {
  if (by === "year" && loader.readsYearParts && dataset === DISPENSING_TOTALS_TABLE) {
    const doc = await loadAllowedJson<Header & { totals: DispensingTotal[] }>(
      loader,
      yearPartPath(dataset, "totals")
    );
    const group = only["insulin_group"];
    return { header: doc, totals: doc.totals.filter((t) => !group || t.group === group) };
  }
  const doc = await loadTable<Header & { rows: DispensingRow[] }>(loader, dataset, year, {
    defaultToLatestCompleteYear: true,
  });
  const wanted = Object.entries(only).filter(([, value]) => value !== undefined);
  const rows = doc.rows.filter((row) => wanted.every(([column, value]) => row[column] === value));
  return { header: doc, totals: dispensingTotals(rows) };
}

function joinGroups(parts: readonly DispensingTotal[], months: number | undefined): Compared {
  const { year, region_code, region_name, residents } = parts[0]!;
  const known = parts.flatMap((part) => (part.packages === null ? [] : [part.packages]));
  const packages = known.length > 0 ? known.reduce((sum, n) => sum + n, 0) : null;
  return {
    year,
    region_code,
    region_name,
    packages,
    packages_per_1000_residents:
      packages === null || !residents ? null : Math.round((packages / residents) * 10_000) / 10,
    rows_suppressed: parts.reduce((sum, part) => sum + part.rows_suppressed, 0),
    ...(months === undefined ? {} : { months_covered: months }),
    ...(parts.length > 1
      ? { packages_by_group: Object.fromEntries(parts.map((p) => [p.group, p.packages])) }
      : {}),
  };
}

export async function compareDispensing(
  loader: McpDataLoader,
  input: CompareInput
): Promise<McpToolResult> {
  const { kind, dataset, by, only } = input;
  if (by === "year" && (only["month"] !== undefined || only["container"] !== undefined)) {
    return errorResult(
      "group_by='year' works with insulin_group or form, not with month or container. Omit them, or omit group_by and ask for one year."
    );
  }
  if (by === "region" && input.region !== undefined && input.region.toUpperCase() !== "CZ") {
    return errorResult(
      "group_by='region' returns all 14 regions at once. Omit 'region', or use group_by='year' for one region over time."
    );
  }

  const { header, totals } = await readTotals(
    loader,
    by === "year" ? { ...input, year: undefined } : input
  );
  const months = header.monthsByYear ?? {};
  const years = [...new Set(totals.map((t) => t.year))].sort((a, b) => a - b);
  const year =
    input.year ?? years.findLast((y) => (months[String(y)] ?? 12) === 12) ?? years.at(-1);
  if (by === "region" && (year === undefined || !years.includes(year))) {
    return errorResult(
      `No SUKL ${kind} dispensing is published for year ${year ?? "asked"} with these filters. Do NOT extrapolate or invent figures for unpublished years.`
    );
  }

  const regions = new Map(totals.map((t) => [t.region_code, t.region_name]));
  const place = resolveRegionOrError(
    regions,
    input.region ?? "CZ",
    "SUKL region",
    'Use "CZ" ("Czechia") for nationwide totals or a Czech region code or name like "CZ064" ("South Moravia").'
  );
  if (!place.ok) return place.error;

  const wanted = totals.filter((t) =>
    by === "year" ? t.region_code === place.code : t.year === year
  );
  const all = [...Map.groupBy(wanted, (t) => `${t.year}|${t.region_code}`).values()].map((parts) =>
    joinGroups(parts, months[String(parts[0]!.year)])
  );
  const nationwide = by === "region" ? all.find((row) => row.region_code === "CZ") : undefined;
  const compared = all
    .filter((row) => row !== nationwide)
    .sort((a, b) => (by === "year" ? a.year - b.year : (b.packages ?? -1) - (a.packages ?? -1)));
  const page = paginate(compared, input.offset, input.limit, "Pass offset=next_offset.", 5000);
  const provisional = compared.some((row) => (row.months_covered ?? 12) < 12);

  return okResult(
    by === "year"
      ? `SUKL ${kind} dispensing in ${place.code} (${place.name}) by year.`
      : `SUKL ${kind} dispensing in ${year} by region, most packages first.`,
    {
      dataset,
      ...(await answerProof(loader, {
        tables: [dataset],
        page: `data/processed/${dataset}.csv`,
        docs: [header],
        rows: page.slice,
      })),
      caveats: [
        ...(by === "year" && input.year !== undefined
          ? [`All years are listed, not only ${input.year}, because group_by is 'year'.`]
          : []),
        ...(provisional
          ? [
              "INCOMPLETE YEAR: a row with months_covered below 12 holds only the first months of the year. Never compare it with a full year.",
            ]
          : []),
        ...(by === "region"
          ? [
              "A region with more residents has more packages. To compare regions use packages_per_1000_residents, and say that it counts all residents, not people with diabetes. It is not a measure of the quality of care.",
            ]
          : []),
        "Counts are packages dispensed for all types of diabetes, including type 2, not patients and not insulin units. They belong to the region of the place that dispensed them (mostly a pharmacy), not of the patient's home.",
        "HIDDEN FOR PRIVACY: rows_suppressed is the number of cells that are not published. They are not in the totals, their size is unknown, and it must not be worked out by subtracting regions from the nationwide figure. A null total means that every cell is hidden, not zero.",
        schemaNote(dataset),
      ].filter(Boolean),
      kind,
      group_by: by,
      region: place.code,
      resolved_region_name: place.name,
      ...(by === "region" ? { year } : {}),
      provisional,
      ...(nationwide ? { nationwide } : {}),
      ...page.meta,
      rows: page.slice,
    }
  );
}
