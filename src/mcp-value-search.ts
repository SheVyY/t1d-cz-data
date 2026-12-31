// Finds a row inside a table by its name, so a search for a table also answers "is this counted".
// Zero Node-only imports (Edge-safe).
import { norm } from "./mcp-geo.ts";
import { TABLE_VALUES } from "./mcp-table-values.ts";

export type ValueMatch = { dataset: string; filter: Record<string, string>; label: string };

/** Columns that hold an answer nobody would look for under the title of their table. */
const COLUMN_HINTS: ReadonlyArray<ValueMatch> = [
  {
    dataset: "t1d-cds-networks-by-region",
    filter: {},
    label:
      "Akreditovaná centra pro dospělé a děti, edukační, podiatrická, psychologická a nutriční pracoviště / Accredited adult and paediatric centres, education, podiatry, psychology and nutrition sites",
  },
  {
    dataset: "t1d-diabetes-types-overview",
    filter: {},
    label:
      "Vyšetření, péče o pumpu a hospitalizace podle typu diabetu: E11 je 2. typ, O24 těhotenství / Examinations, pump care and hospital stays by type of diabetes: E11 is type 2, O24 pregnancy",
  },
  {
    dataset: "t1d-ndr-onset-by-age",
    filter: {},
    label:
      "Pumpa a senzor v prvním roce po záchytu podle věku / Pump and sensor in the first year after onset by age",
  },
];

const ENTRIES = [
  ...TABLE_VALUES.flatMap(({ dataset, column, values }) =>
    Object.entries(values).map(([code, label]) => ({ dataset, filter: { [column]: code }, label }))
  ),
  ...COLUMN_HINTS,
].map((entry) => ({
  entry,
  words: norm(`${Object.values(entry.filter).join(" ")} ${entry.label}`).split(/[^a-z0-9.]+/),
}));

const MAX_MATCHES = 6;

/** Case endings differ ("edukace", "edukaci"), so only the start of a word is compared. */
const stem = (word: string): string =>
  /\d/.test(word) ? word : word.replace(/(?<=\w{3})[aeiouy]+$/, "").slice(0, 6);

export function findTableValues(query: string, ignored: (word: string) => boolean): ValueMatch[] {
  const asked = [
    ...new Set(
      norm(query)
        .split(/[^a-z0-9.]+/)
        .filter((word) => word.length > 2 && !ignored(word))
        .map(stem)
    ),
  ];
  const scored = ENTRIES.map(({ entry, words }) => ({
    entry,
    hits: asked.filter((start) => words.some((word) => word.startsWith(start))).length,
  }));
  const most = Math.max(0, ...scored.map((s) => s.hits));
  // "Children on a pump" is not answered by a row that only mentions children.
  if (most === 0 || most < Math.min(asked.length, 2)) return [];
  const best = scored.filter((s) => s.hits === most);
  // One word out of several that fits many rows ("patient") says nothing about the question.
  if (best.length > MAX_MATCHES) return [];
  return best.map((s) => s.entry);
}
