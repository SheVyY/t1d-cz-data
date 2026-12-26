// Reads a free-text device query ("senzor k pumpě Medtronic") as a VZP category plus the words
// that name a product, so Czech word endings and prepositions never turn a real hit into zero.
import { closestWords, typoTolerance } from "./mcp-fuzzy.ts";
import { norm, RANKING_WORD } from "./mcp-geo.ts";

/** A longer query is a sentence, not a product name, and every word costs a scan of the table. */
export const MAX_QUERY_WORDS = 12;

type Kind = { category: string; groups?: readonly string[]; stems: RegExp };

// The more specific kind comes first: "insulin pump infusion set" asks for the set, not the pump.
const KINDS: readonly Kind[] = [
  { category: "cgm_signal_code", stems: /^signal/ },
  { category: "test_strips", stems: /^(?:prouz|strip|testovac)/ },
  {
    category: "pump_consumables",
    groups: ["05.03.05.04", "05.03.05.05"],
    stems: /^(?:zasobni|reservoir|rezervoar)/,
  },
  {
    category: "pump_consumables",
    groups: ["05.03.05.06", "05.03.05.07"],
    stems: /^(?:kanyl|cannula|infuzni|infusion)/,
  },

  {
    category: "pens_needles_lancets",
    groups: ["05.01.02.01", "05.01.01.01"],
    stems: /^(?:autolanc|lancet|lancing)/,
  },
  {
    category: "pens_needles_lancets",
    groups: ["05.03.05.02"],
    stems: /^(?:jehl|jehel|needle)/,
  },
  { category: "pens_needles_lancets", groups: ["05.03.02.01"], stems: /^(?:strikack|syringe)/ },
  { category: "pens_needles_lancets", groups: ["05.03.01.01"], stems: /^(?:per[oaue]m?|pens?)$/ },
  { category: "cgm_transmitter_receiver", stems: /^(?:vysilac|transmitter|prijimac|receiver)/ },
  { category: "glucometer", stems: /^(?:glu[ck]omet|meters?$)/ },
  { category: "cgm_sensor", stems: /^(?:sen[sz]or|cid(?:lo|la|le|el)|(?:rt|is)?cgm$|fgm$)/ },
  { category: "insulin_pump", stems: /^(?:pump|mi[ck]ro-?pump)/ },
];
const INFUSION_SET = KINDS.find((kind) => kind.stems.test("infuzni"))!;
const STRIPS = KINDS.find((kind) => kind.category === "test_strips")!;
/** Correct spellings of the kinds, so "infusni" or "senzro" still names one. */
const KIND_SPELLINGS =
  "proužky strips zásobník reservoir kanyla infuzní infusion lancety jehly needles stříkačky vysílač transmitter glukometr glucometer senzor senzory sensor pumpa pumpy"
    .split(" ")
    .map(norm);

// One kind can be paid in several groups; the words around it say which one is meant.
const PATCH_PUMP_GROUPS = ["05.03.03.04"];
const TUBED_PUMP_GROUPS = ["05.03.03.01", "05.03.03.02", "05.03.03.03"];
const TUBING_WORD = /^(?:naplastov\w*|patch\w*|tubeless|bezhadic\w*|hadic\w*|tubing|bez|without)$/;
const FROM_BLOOD = /^(?:kr(?:ev|ve|vi)|blood)$/;
const FROM_URINE = /^(?:moc|moci|moce|urine?)$/;

const PREPOSITIONS: ReadonlySet<string> = new Set(
  "do na pro k ke ku od u s se v ve z ze za by for to with from in on of".split(" ")
);
// Words people add around a product; none of them helps to find one.
const FILLER = new RegExp(
  `^(?:${[
    "a|i|je|jsou|jak\\w{0,3}|kter\\w{1,3}|co|kolik|kdo|mam|mit|muj|moje|muzu|chci|dostan\\w*|potrebuj\\w*|hled\\w*|nebo|narok\\w*",
    "the|and|or|any|an|is|are|what|which|how|much|can|do|does|i|my|me|get|want|need|show|list|all|covered|insurance",
    "cen[auy]|stoji|plat\\w*|doplat\\w*|doplac\\w*|uhrad\\w*|hraz\\w*|price\\w*|costs?|co-?pay\\w*|reimburse\\w*|pojist\\w*",
    "vzp|pomuck\\w*|device\\w*|diabeti\\w*|diabetes|cukrovk\\w*|cesk\\w*|czech\\w*",
  ].join("|")})$`
);
/** The codebook is published by VZP only, so the name of another insurer never helps to find an item. */
const OTHER_INSURER = /^(?:zpmv|zpmvcr|ozp|cpzp|vozp|rbp|zps|zpskoda)$/;
/** Words that only say what a known kind is for: "INZULÍNOVÁ pumpa", "senzor na CUKR". */
const KIND_CONTEXT =
  /^(?:in[sz]ulin|cuk(?:r|er)|sugar|gl[yu][ck]em|glu[ck]o[sz]|mer(?:en|ic|it)|measur)/;
/** A medicine by itself is not a device; "inzulínové pero" and "insulin pump" name a kind first. */
const MEDICINE =
  /^(?:in[sz]ulin(?:u|y|em|s|ech|um)?|glu[ck]agon\w*|baqsimi|glucagen|ogluo|novorapid\w*|fiasp|humalog\w*|lyumjev|apidra|lantus|toujeo|tresiba|levemir|abasaglar|actrapid|insulatard|humulin)$/;
/** Words that only complete a kind: "infuzní SET", "TEST strips", "signální KÓD". */
const KIND_COMPLETION = /^(?:sety?|sets?|setu|test|tests|kody?|codes?|vykon[uy]?)$/;
/** Product texts name no age or diabetes type; only the signal codes do ("CGM – DM1 DĚTI"). */
export const PERSON_WORD =
  /^(?:det(?:i|em|ske|sky|skou|skeho)|dite|child(?:ren)?|kids?|dospel\w*|adults?|tehotn\w*|pregnan\w*|dm[12])$/;

// Letters that look Latin but are Cyrillic; they arrive with text copied from other sites.
const LOOKALIKES = new Map(
  [..."аеорсхукмтвні"].map((letter, i) => [letter, "aeopcxykmtbhi"[i]!] as const)
);

export type DeviceQuery = {
  /** The whole query in normalized form, used for codes and for "YpsoPump"-style joined names. */
  text: string;
  category?: string;
  groups?: readonly string[];
  /** Words that name a product or a brand. */
  words: string[];
  /** The same query with the kind words kept, for a search inside a category given by the caller. */
  allWords: string[];
  /** A medicine such as insulin or glucagon was asked for; those are not in the device codebook. */
  medicine?: string;
  notes: string[];
};

function normalizeQuery(raw: string): string {
  const latin = norm(raw.normalize("NFKC")).replace(
    /[\u0400-\u04ff]/g,
    (letter) => LOOKALIKES.get(letter) ?? letter
  );
  return (
    latin
      .replace(/\blibra\b/g, "libre")
      .replace(/\b(?:diabet\w* )?(?:([12])\. ?typ[ue]?|typ[ue]? ([12]))\b/g, "dm$1$2")
      .replace(/\b(?:t([12])dm?|dm ([12]))\b/g, "dm$1$2")
      // "ketolátky", "ketony" and "ketones" are one thing written three ways.
      .replace(/\bketo\w*/g, "keto")
      .replace(/\btop ?\d+\b/g, "top")
      .replace(/\bdexcom ?([67])\b/g, "dexcom g$1")
      .replace(/\bypso\s+pump\b/g, "ypsopump")
      .replace(/\btslim\b/g, "t:slim")
      .replace(/\b(\d)\+/g, "$1 plus")
  );
}

/** "Infusni" names a kind with a typo, unless a product or a maker is really called that. */
function kindOf(word: string, productWords: ReadonlySet<string>): Kind | undefined {
  const exact = KINDS.find((kind) => kind.stems.test(word));
  if (exact || productWords.has(word) || !/^[a-z]{5,14}$/.test(word)) return exact;
  const spelling = closestWords(word, KIND_SPELLINGS, typoTolerance(word))[0];
  return spelling ? KINDS.find((kind) => kind.stems.test(spelling)) : undefined;
}

/** Narrows a kind by the words around it: "náplasťová pumpa", "proužky na ketony z krve". */
function narrow(
  kind: Kind | undefined,
  found: readonly string[]
): { kind: Kind | undefined; used: (word: string) => boolean } {
  const has = (pattern: RegExp): boolean => found.some((word) => pattern.test(word));
  const ketones = found.includes("keto");
  if (kind?.category === "insulin_pump") {
    const tubing = has(/^(?:hadic|tubing)/);
    const patch = has(/^(?:naplastov|patch|tubeless|bezhadic|mi[ck]ro-?pump)/);
    if (patch || tubing) {
      const tubeless = patch || has(/^(?:bez|without)$/);
      const groups = tubeless ? PATCH_PUMP_GROUPS : TUBED_PUMP_GROUPS;
      return { kind: { ...kind, groups }, used: (word) => TUBING_WORD.test(word) };
    }
  }
  if (kind === STRIPS || (!kind && ketones)) {
    if (has(FROM_BLOOD)) {
      const groups = ketones ? ["05.02.02.02"] : ["05.02.02.01"];
      return { kind: { ...STRIPS, groups }, used: (w) => FROM_BLOOD.test(w) || w === "keto" };
    }
    if (has(FROM_URINE)) {
      return { kind: { ...STRIPS, groups: ["05.02.03.01"] }, used: (w) => FROM_URINE.test(w) };
    }
  }
  return { kind, used: () => false };
}

/** Returns null when the query has too many words to be a product name. */
export function readDeviceQuery(
  raw: string,
  productWords: ReadonlySet<string> = new Set()
): DeviceQuery | null {
  const text = normalizeQuery(raw);
  const found = text
    .split(/[\s,;/()"'!?]+/)
    .map((word) => word.replace(/^[^a-z0-9]+|[^a-z0-9+]+$/g, ""))
    .filter(Boolean);
  if (new Set(found).size > MAX_QUERY_WORDS) return null;

  const firstPreposition = found.findIndex((word) => PREPOSITIONS.has(word));
  const kindAt = found.map((word) => kindOf(word, productWords));
  // "senzor k pumpě" asks for a sensor: what stands before the preposition is the thing itself.
  const before = firstPreposition > 0 ? kindAt.slice(0, firstPreposition).filter(Boolean) : [];
  const candidates = before.length > 0 ? before : kindAt.filter(Boolean);
  const named = KINDS.find((k) => candidates.includes(k));
  const bareSet = !named && found.some((word) => /^set[suy]?$/.test(word));
  const { kind, used } = narrow(bareSet ? INFUSION_SET : named, found);

  const notes: string[] = [];
  const insurers = [...new Set(found.filter((word) => OTHER_INSURER.test(word)))];
  if (insurers.length > 0) {
    notes.push(
      `"${insurers.join(", ")}" was left out: this is the codebook of VZP. Confirm the price and the co-pay with the other insurer.`
    );
  }
  if (found.some((word) => RANKING_WORD.test(word))) {
    notes.push(
      "The register does not compare or rank products, the order below says nothing about quality."
    );
  }

  const useful = (word: string): boolean =>
    !PREPOSITIONS.has(word) &&
    !FILLER.test(word) &&
    !RANKING_WORD.test(word) &&
    !OTHER_INSURER.test(word);
  const words = found.filter(
    (word, i) =>
      useful(word) &&
      !used(word) &&
      !(kind && (kindAt[i] || KIND_CONTEXT.test(word) || KIND_COMPLETION.test(word)))
  );
  const allWords = found.filter((word) => useful(word) && !used(word));
  const medicine = kind ? undefined : found.find((word) => MEDICINE.test(word));
  return {
    text,
    ...(kind ? { category: kind.category } : {}),
    ...(kind?.groups ? { groups: kind.groups } : {}),
    ...(medicine ? { medicine } : {}),
    words: [...new Set(words)],
    allWords: [...new Set(allWords.length > 0 ? allWords : found)],
    notes,
  };
}
