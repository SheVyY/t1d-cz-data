// Finds the right table for a question in Czech or English and says openly when no table fits.
import { formatTimeRangeEn, type LlmsSummaryInput } from "./llms-txt.ts";
import { findKnownDataGaps, gapNotices } from "./mcp-data-gaps.ts";
import { escapeRegExp, norm } from "./mcp-geo.ts";
import {
  assertAllowedKeys,
  clip,
  errorResult,
  loadAllowedJson,
  okResult,
  optBool,
  optEnum,
  optString,
  portalUrl,
  SCHEMA_BY_NAME,
  schemaNote,
  type McpDataLoader,
  type McpToolResult,
} from "./mcp-helpers.ts";
import { closestWords, typoTolerance } from "./mcp-fuzzy.ts";
import { answerProof } from "./mcp-provenance.ts";
import { findTableValues } from "./mcp-value-search.ts";

/** Full notes and URLs of every table are about 75 KB, more than an assistant can use at once. */
const MAX_DETAILED_TABLES = 8;

// Words of a question that fit every table here, so they never help to choose one.
const COMMON_WORD = new RegExp(
  `^(?:${[
    "a|i|v|ve|na|do|k|ke|s|se|z|ze|o|u|pro|podle|je|jsou|ma|maji|mam|jak\\w{0,3}|kter\\w{1,3}|co|kde|kolik|pocet|poctu|pocty|pripad\\w*|cases?|nosi|bere|berou|rok|roce|let|lety",
    "the|of|in|on|by|for|to|and|or|with|is|are|do|does|have|has|how|many|much|what|which|where|number|count|per|year|years|onemocneni|nemoc|nemoci|diseases?|i|my|can|could|get|there|se|si|muzu|muze|dostanu",
    "diabet(?!olog)\\w*|cukrovk\\w*|t1d|t1dm|dm1|typ[ue]?|type|1|cesk\\w*|ubyl\\w*|ubyv\\w*|pokles\\w*|klesa\\w*|klesl\\w*|roste|rostl\\w*|decline\\w*|drop\\w*|czech\\w*|cr|data|dataset\\w*|tabulk\\w*|tables?|statisti\\w*",
  ].join("|")})$`
);

// "How many people die": people alone is a fair question, next to a topic it only blurs the choice.
const PEOPLE_WORD = /^(?:lid[ieé]|osob\w*|pacient\w*|people|persons?|patients?)$/;

// "More children" means new cases, "more pumps" means the yearly trend of pumps.
const GROWTH_WORD = /^p(?:ribyv|ribyl|rirust)/;
const DEVICE_WORD = /^(?:pump|sen[sz]or|snimac|cgm$|fgm$|in[sz]ulin|glu[ck]agon|prouz)/;

// "Vydalo v lékárnách". "Vydaje" (spending) is another topic.
const DISPENSED_WORD = /^(?:vydej|vydal|vydan|vydav|lekarn|dispens|pharmac|erecept)/;
const NOT_DISPENSED_WORD = /^(?:pump|sen[sz]or|snimac|cgm$|fgm$|prouz|strip)/;

// "2018 onwards" holds 2025 as well, so a year in a title must not decide between tables.
const YEAR_WORD = /^20\d\d$/;

// "Die Pumpe" is not about people who die.
const GERMAN_WORD = /^(?:wie|viele?|und|der|das|den|mit|kinder|haben|nutzen|welche\w?)$/;

// What a mistyped word is compared with, when no table knows it ("senzroy").
const SPELLING = [
  "senzor senzory sensor sensors pumpa pumpy inzulin insulin glukagon glucagon okres okresy district",
  "region pojistovna pojistovny insurer hospitalizace hospital ketoacidoza ketoacidosis ambulance",
  "clinics tehotenstvi pregnancy umrtnost mortality pomucky devices children specialty",
]
  .join(" ")
  .split(" ");

/** What people call a topic, and how the table titles and notes call it. */
const TOPICS: ReadonlyArray<readonly [asked: RegExp, written: readonly string[]]> = [
  [/^(?:transit|prechod|dospiv|adolesc|osmnact|devatenact|dospel)/, ["transition", "prechod"]],
  [
    /^(?:det|dit|child|kids?$|p?aediatr|pediatr|youth|mladez)/,
    ["youth", "pediatr", "paediatr", "deti"],
  ],
  [/^(?:tehot|pregn|gesta|matern|materst|gravid|porod|birth)/, ["o24", "pregnan"]],
  [
    /^(?:naklad|vydaj|spend|cost|expens|utrat|uhrad|platb|stoji$|reimburs)/,
    ["czk", "uhrad", "reimbursement"],
  ],
  [/^(?:pojist|insur)/, ["insurer", "pojistovn"]],
  [/^(?:cen[auy]?$|price|doplat|co-?pay)/, ["copay", "doplat", "vzp-diabetes-devices"]],
  [
    /^(?:nov[aeyiou]\w?$|new|diagnos|diagnoz|zachyt|onset|inciden|manifest|pribyv|pribyl|prirust|onemocni$|onemocnel)/,
    ["onset", "newly"],
  ],
  [
    /^(?:lid[ieé]|osob|pacient|people|person|patient|prevalen)/,
    ["therapy history", "rates per 100,000"],
  ],
  [/^(?:kidney|renal|ledvin|nefro|nephro)/, ["ledvin", "kidney", "renal"]],
  [/^(?:eye|oci$|ocni|oko$|retin|zrak|sight|vision)/, ["ocni", "eye", "retino"]],
  [/^(?:foot|feet|noh[ayou]|podiat)/, ["podiat", "foot", "t1d-procedures-e10"]],
  [/^(?:dka$|keto)/, ["dka", "ketoacid"]],
  [
    /^(?:cent(?:er|re|r)|ambulan|klini|clinic|ordinac|lekar|leci[tm]$|doctor|diabetolog|pracovist|specialist)/,
    ["clinic", "diabetology sites", "care sites", "pracovist", "specialty"],
  ],
  [/^(?:okres|district)/, ["okres", "district"]],
  [/^(?:kraj|region)/, ["kraj", "region"]],
  // "Stopped wearing the sensor": the tables call it persistence or follow-up.
  [/^(?:prestav|prestal|prestan|vysad|stop|quit|discontin)/, ["persistence", "follow-up"]],
  [/^(?:pump)/, ["pump"]],
  [/^(?:sen[sz]or|snimac|cgm$|fgm$)/, ["cgm", "senzor", "sensor"]],
  [/^(?:pomuck|device)/, ["device", "pomuck"]],
  // What pharmacies hand out. Sensors and pumps are not handed out on these prescriptions, so a
  // question about them skips this word (see readQuestion).
  [DISPENSED_WORD, ["dispensed"]],
  [/^in[sz]ulin/, ["insulin", "inzulin"]],
  [/^(?:glu[ck]agon|baqsimi|glucagen)/, ["glucagon", "glukagon"]],
  [/^(?:zen[ay]?$|women|female|muz|men$|male|pohlav|sex|gender)/, ["by sex", "sex", "pohlav"]],
  [
    /^(?:umr|umir|zemr|smrt|mrtv|mortal|death|die[ds]?$|dying)/,
    ["mortality", "deaths", "umrti", "umrtnost"],
  ],
  [/^(?:prouz|strip)/, ["strip", "prouz", "vzp-diabetes-devices"]],
  [/^(?:jehl|needle|lancet|glukomet|glucomet)/, ["vzp-diabetes-devices"]],
  [/^(?:predep|predpis|prescri)/, ["prescrib", "predepis"]],
  [/^(?:lek[yu]?$|leku$|medic(?:ines?|ations?)$|drug)/, ["adjunct"]],
  [/^(?:hospital|nemocnic)/, ["hospital"]],
  [/^(?:jip|aro|icu|intenziv|intensive)/, ["intensive", "jip"]],
  [/^(?:vek|veku|age|ages)$/, ["age", "vek"]],
];

type TableText = { title: string; all: string };

/** Short codes match whole ("EU", "OZP"), longer words match from the start of a word. */
function wordPattern(written: string): RegExp {
  const end = written.length <= 3 ? "(?![a-z0-9])" : /\d$/.test(written) ? "(?!\\d)" : "";
  return new RegExp(`(?:^|[^a-z0-9])${escapeRegExp(written)}${end}`);
}

type AskedWord = { word: string; patterns: RegExp[] };

function readQuestion(query: string): AskedWord[] {
  const words = norm(query)
    .split(/[\s,;:/()"'!?]+/)
    .map((word) => word.replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, ""))
    .filter(Boolean);
  const german = words.some((word) => GERMAN_WORD.test(word));
  const useful = [
    ...new Set(words.filter((word) => !COMMON_WORD.test(word) && !(german && word === "die"))),
  ];
  // "Kolik lidí má cukrovku" has only common words, but it is a fair question about people.
  const aboutDevice = useful.some((word) => DEVICE_WORD.test(word));
  const notDispensed = useful.some((word) => NOT_DISPENSED_WORD.test(word));
  const topics = useful.filter(
    (word) =>
      !PEOPLE_WORD.test(word) &&
      !YEAR_WORD.test(word) &&
      !(aboutDevice && GROWTH_WORD.test(word)) &&
      !(notDispensed && DISPENSED_WORD.test(word))
  );
  const asked =
    topics.length > 0 ? topics : useful.length > 0 ? useful : words.length > 0 ? ["people"] : [];
  const topicOf = (word: string) => TOPICS.find(([stem]) => stem.test(word))?.[1];
  return asked.map((word) => {
    const written = topicOf(word) ?? [word];
    return { word, patterns: written.map(wordPattern) };
  });
}

/** Reads a word that no table knows as the closest topic word, so a typo does not end the search. */
function fixTypos(asked: readonly AskedWord[], known: readonly string[]): AskedWord[] {
  return asked.map((entry) => {
    if (known.some((text) => entry.patterns.some((p) => p.test(text)))) return entry;
    const [meant] = closestWords(entry.word, SPELLING, typoTolerance(entry.word));
    return meant ? { ...readQuestion(meant)[0]!, word: entry.word } : entry;
  });
}

type Found<T> = { tables: T[]; missing: string[] };

/** Takes tables that match every word; when there are none, the ones that match the most words. */
function findTables<T extends { name: string; titleCs: string; titleEn: string }>(
  tables: readonly T[],
  asked: readonly AskedWord[]
): Found<T> {
  if (asked.length === 0) return { tables: [...tables], missing: [] };
  const texts = tables.map(tableText);
  asked = fixTypos(
    asked,
    texts.map((text) => text.all)
  );
  const read = tables.map((table, i) => {
    const text = texts[i]!;
    const hits = asked.filter(({ patterns }) => patterns.some((p) => p.test(text.all)));
    const titled = asked.filter(({ patterns }) => patterns.some((p) => p.test(text.title)));
    return { table, hits, titled };
  });
  // In "glucagon children" the rarer word says more about what is asked, so its tables come first.
  const weight = (word: AskedWord): number =>
    1 / read.filter((r) => r.titled.includes(word)).length;
  const scored = read.map((r) => ({
    ...r,
    inTitle: r.titled.length,
    rank: r.titled.reduce((sum, word) => sum + weight(word), 0),
  }));
  const most = Math.max(0, ...scored.map((s) => s.hits.length));
  if (most === 0) return { tables: [], missing: asked.map((a) => a.word) };
  let best = scored.filter((s) => s.hits.length === most);
  // A word that is only in the notes of a table is a weak sign once other tables have it in the title.
  const bestTitle = Math.max(...best.map((s) => s.inTitle));
  if (most < asked.length) {
    best = bestTitle > 0 ? best.filter((s) => s.inTitle === bestTitle) : [];
    if (best.length === 0) return { tables: [], missing: asked.map((a) => a.word) };
  }
  const matchedWords = new Set(best.flatMap((s) => s.hits.map((h) => h.word)));
  return {
    tables: best.sort((a, b) => b.rank - a.rank).map((s) => s.table),
    missing:
      most === asked.length ? [] : asked.map((a) => a.word).filter((w) => !matchedWords.has(w)),
  };
}

function tableText(table: { name: string; titleCs: string; titleEn: string }): TableText {
  const spec = SCHEMA_BY_NAME.get(table.name);
  const title = norm(`${table.name} ${table.titleCs} ${table.titleEn}`);
  const rest = norm(
    `${spec?.descriptionCs ?? ""} ${spec?.descriptionEn ?? ""} ${spec?.methodologyNoteCs ?? ""}`
  );
  return { title, all: `${title} ${rest}` };
}

export async function toolListDatasets(
  args: Record<string, unknown>,
  loader: McpDataLoader
): Promise<McpToolResult> {
  assertAllowedKeys("t1d_list_datasets", args, ["query", "section", "include_details"]);
  const query = optString(args, "query");
  const section = optEnum(args, "section", ["1", "2", "3", "4", "5", "6"] as const);
  const detailsWanted =
    args["include_details"] === undefined ? undefined : optBool(args, "include_details", false);
  const metrics = await loadAllowedJson<LlmsSummaryInput>(loader, "summary-metrics.json");

  const asked = query ? readQuestion(query) : [];
  const inSection = metrics.datasets.filter((ds) => !section || ds.section === section);
  const { tables: titled, missing } = findTables(inSection, asked);
  const values = query
    ? findTableValues(query, (word) => COMMON_WORD.test(word) || PEOPLE_WORD.test(word)).filter(
        (value) => inSection.some((ds) => ds.name === value.dataset)
      )
    : [];
  // A row that fits is a better answer than "nothing found" on the titles alone.
  const matched =
    titled.length > 0
      ? titled
      : inSection.filter((ds) => values.some((value) => value.dataset === ds.name));
  const gaps = query ? findKnownDataGaps(norm(query)) : [];
  const partial = titled.length > 0 && asked.length > 1 && missing.length > 0;

  if (gaps.length > 0 && (titled.length === 0 || partial)) {
    return okResult(
      `Not available in Czech public registers for query="${clip(query ?? "")}". Do NOT estimate or invent figures from memory.`,
      {
        dataset: "GAPS.md",
        ...(await answerProof(loader, {
          tables: [],
          page: "docs/metodika.html#chybejici",
          docs: [metrics],
        })),
        available_in_public_registers: false,
        do_not_fabricate: true,
        caveats: [
          "ZERO-FABRICATION: This metric is not published in Czech public open registers (t1d-cz-data). State explicitly that the data is unavailable; never guess from memory.",
          ...(values.length > 0
            ? [
                "RELATED ROWS: matching_rows are counts of billed care, not the missing metric. Offer them only as what they are.",
              ]
            : []),
        ],
        known_data_gaps: gapNotices(gaps),
        ...(values.length > 0 ? { matching_rows: values } : {}),
        total_matched: 0,
        datasets: [],
      }
    );
  }

  if (matched.length === 0) {
    return errorResult(
      `No datasets matched query="${clip(query ?? "")}" section="${section ?? ""}". This only says that no keyword matched, not that the data is missing. Try one topic word (for example sensors, pumps, hospitalizations, insurers, clinics, mortality), omit the filters to list all ${metrics.datasets.length} datasets, or read t1d://data-gaps. This server covers only type 1 diabetes care in Czechia; for anything else say that it is not in this data. Never invent missing statistics.`
    );
  }

  const includeDetails = (detailsWanted ?? true) && matched.length <= MAX_DETAILED_TABLES;
  const datasets = matched.map((ds) => {
    const spec = SCHEMA_BY_NAME.get(ds.name);
    return {
      name: ds.name,
      section: ds.section,
      title_en: ds.titleEn,
      row_count: ds.rowCount,
      time_range: formatTimeRangeEn(ds.timeRange),
      sdc_mode: ds.sdcModeCs,
      ...(includeDetails
        ? {
            title_cs: ds.titleCs,
            columns: spec ? spec.fields.map((f) => f.name) : [],
            methodology_note_cs: schemaNote(ds.name),
            json_url: portalUrl(`data/processed/${ds.name}.json`),
            csv_url: portalUrl(`data/processed/${ds.name}.csv`),
            parquet_url: portalUrl(`data/parquet/${ds.name}.parquet`),
          }
        : {}),
    };
  });

  return okResult(
    `Matched ${datasets.length} of ${metrics.datasets.length} published Czech T1D datasets.${gaps.length > 0 ? " Part of the question is NOT in the data, see known_data_gaps." : ""}`,
    {
      dataset: "summary-metrics",
      ...(await answerProof(loader, {
        tables: includeDetails ? matched.map((ds) => ds.name) : [],
        page: "data/CATALOG.md",
        docs: [metrics],
      })),
      // One pattern instead of a URL per entry keeps the full listing under the 16 KB guard.
      parquet_url_pattern: portalUrl("data/parquet/{name}.parquet"),
      caveats: [
        ...(partial
          ? [
              `PARTIAL MATCH: no table matches ${missing.map((w) => `"${clip(w, 24)}"`).join(", ")}. The tables below match only the other words, so check that they really answer the question. A place name belongs in a filter of t1d_query_dataset, not here.`,
            ]
          : []),
        ...(detailsWanted && !includeDetails
          ? [
              `Details are sent for at most ${MAX_DETAILED_TABLES} tables at once; narrow the list with query or section.`,
            ]
          : []),
        ...(values.length > 0
          ? [
              "MATCHING ROWS: matching_rows names rows or columns inside a table that fit the question. Query that dataset with that filter before saying that something is not in the data.",
            ]
          : []),
        "Pass include_details=true or query a specific table via t1d_query_dataset to read full methodological caveats before citing counts.",
        "Never sum unique patients across rows in UZIS NRHZS tables (NR-04-82, NR-04-80, NR-04-77).",
      ],
      ...(gaps.length > 0 ? { known_data_gaps: gapNotices(gaps) } : {}),
      ...(values.length > 0 ? { matching_rows: values } : {}),
      total_matched: datasets.length,
      datasets,
    }
  );
}
