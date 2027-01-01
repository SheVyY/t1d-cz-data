// Compares dispensed packages between years or regions in one answer. Without it an assistant called
// the server up to 16 times to find out where the most insulin was dispensed.
import { FIRST_ERECEPT_YEAR_NOTE } from "./mcp-clinical-caveats.ts";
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
import { isNationwideQuery } from "./mcp-geo.ts";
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

/**
 * Names every filter in the title and the notes. Without it one month of one container read as all
 * insulin of the year.
 */
function filterWords(applied: CompareInput["only"]): string {
  return Object.entries(applied)
    .map(([column, value]) => `${column}=${value}`)
    .join(", ");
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
  if (by === "region" && input.region !== undefined && !isNationwideQuery(input.region)) {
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
  const month = only["month"];
  const year =
    input.year ?? years.findLast((y) => (months[String(y)] ?? 12) === 12) ?? years.at(-1);
  const published = input.year === undefined ? undefined : months[String(input.year)];
  if (by === "region" && typeof month === "number" && published && month > published) {
    return errorResult(
      `Month ${month} of ${input.year} is not published (year ${input.year} covers months 1..${published} only). Do NOT extrapolate or invent figures for unpublished months.`
    );
  }
  const applied = Object.fromEntries(Object.entries(only).filter(([, v]) => v !== undefined));
  const filters = filterWords(applied);
  if (by === "region" && (year === undefined || !years.includes(year))) {
    return errorResult(
      `No SUKL ${kind} dispensing rows fit ${[input.year === undefined ? "" : `year=${input.year}`, filters].filter(Boolean).join(", ")}. The combination or the year is not published, which is not a zero. Do NOT extrapolate or invent figures.`
    );
  }

  const regions = new Map(totals.map((t) => [t.region_code, t.region_name]));
  const place = resolveRegionOrError(
    regions,
    input.region === undefined || isNationwideQuery(input.region) ? "CZ" : input.region,
    "SUKL region",
    'Use "CZ" ("Czechia") for nationwide totals or a Czech region code or name like "CZ064" ("South Moravia").'
  );
  if (!place.ok) return place.error;

  const wanted = totals.filter((t) =>
    by === "year" ? t.region_code === place.code : t.year === year
  );
  const all = [...Map.groupBy(wanted, (t) => `${t.year}|${t.region_code}`).values()].map((parts) =>
    // One month is whole even in an unfinished year, and "12 months" next to it would be wrong.
    joinGroups(parts, month === undefined ? months[String(parts[0]!.year)] : undefined)
  );
  const nationwide = by === "region" ? all.find((row) => row.region_code === "CZ") : undefined;
  const compared = all
    .filter((row) => row !== nationwide)
    .sort((a, b) => (by === "year" ? a.year - b.year : (b.packages ?? -1) - (a.packages ?? -1)));
  const page = paginate(compared, input.offset, input.limit, "Pass offset=next_offset.", 5000);
  const provisional = compared.some((row) => (row.months_covered ?? 12) < 12);
  const scope = filters ? `, only ${filters}` : "";

  return okResult(
    by === "year"
      ? `SUKL ${kind} dispensing in ${place.code} (${place.name}) by year${scope}.`
      : `SUKL ${kind} dispensing in ${year} by region${scope}, most packages first.`,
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
          ? [
              years.includes(input.year)
                ? `All years are listed, not only ${input.year}, because group_by is 'year'.`
                : published
                  ? `Year ${input.year} has no rows for ${filters}, which is not a zero. The years with rows are listed.`
                  : `Year ${input.year} is NOT PUBLISHED. The published years are listed; never extrapolate to ${input.year}.`,
            ]
          : []),
        ...(filters
          ? [
              `PART OF THE PACKAGES ONLY: every figure here is limited to ${filters}. Say so with the number and never call it all ${kind} of the year.`,
            ]
          : []),
        ...(compared.some((row) => row.year === 2018) ? [FIRST_ERECEPT_YEAR_NOTE] : []),
        ...(compared.some(
          (row) => row.packages !== null && row.packages_per_1000_residents === null
        )
          ? [
              "NO POPULATION YET: where packages_per_1000_residents is null, the number of residents of that year is not published. Use the last complete year to compare regions.",
            ]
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
      ...applied,
      provisional,
      ...(nationwide ? { nationwide } : {}),
      ...page.meta,
      rows: page.slice,
    }
  );
}
