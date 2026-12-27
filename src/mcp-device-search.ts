// Finds VZP Group 05 products for a text query and says how the query was understood.
import {
  MAX_QUERY_WORDS,
  PERSON_WORD,
  readDeviceQuery,
  type DeviceQuery,
} from "./mcp-device-words.ts";
import { closestWords, typoTolerance } from "./mcp-fuzzy.ts";
import { escapeRegExp, norm } from "./mcp-geo.ts";
import { clip, McpInputError } from "./mcp-helpers.ts";

export type DeviceRow = Record<string, unknown> & {
  vzp_code: string;
  category: string;
  reimbursement_czk: number | null;
};

/** Primary devices come before consumables. */
const CATEGORY_PRIORITY: ReadonlyMap<string, number> = new Map(
  [
    "insulin_pump",
    "cgm_sensor",
    "cgm_transmitter_receiver",
    "glucometer",
    "cgm_signal_code",
    "test_strips",
    "pens_needles_lancets",
    "pump_consumables",
    "non_diabetes_infusion",
  ].map((category, i) => [category, i + 1])
);
const HIDDEN_CATEGORY = "non_diabetes_infusion";
const MAX_CORRECTED_WORDS = 4;

type IndexedRow = { row: DeviceRow; name: string; text: string; joined: string };
type DeviceIndex = { rows: IndexedRow[]; vocabulary: ReadonlySet<string> };
type Matcher = (row: IndexedRow) => { hit: boolean; inName: boolean };

const join = (value: string): string => value.replace(/[^a-z0-9+]/g, "");

// The Worker keeps parsed tables between calls, so the text work is done once per table.
const indexes = new WeakMap<object, DeviceIndex>();

function indexOf(rows: readonly DeviceRow[]): DeviceIndex {
  const known = indexes.get(rows);
  if (known) return known;
  const vocabulary = new Set<string>();
  const indexed = rows.map((row) => {
    const name = norm(String(row["name"] ?? ""));
    const maker = norm(String(row["manufacturer_name"] ?? ""));
    for (const word of `${name} ${maker}`.split(/[^a-z]+/)) {
      if (word.length >= 5) vocabulary.add(word);
    }
    // Codes stay out of the text, so the 2 in "Libre 2" cannot match group "05.02.05.01".
    const text = `${name} ${norm(`${String(row["supplement"] ?? "")} ${String(row["distributor"] ?? "")}`)} ${maker}`;
    return { row, name, text, joined: join(text) };
  });
  const index = { rows: indexed, vocabulary };
  indexes.set(rows, index);
  return index;
}

/** Numbers match whole ("2" finds "2Plus", not "12"); short words match the start of a word. */
function wordMatcher(word: string): Matcher {
  if (word === "ypsopump") {
    // Ypsomed sells the YpsoPump as "mylife Loop-CamAPS FX".
    return ({ row, name, joined }) => {
      const alias = row.category === "insulin_pump" && joined.includes("ypsomed");
      return { hit: alias || joined.includes(word), inName: name.includes(word) };
    };
  }
  const bounded = /^\d+$/.test(word)
    ? new RegExp(`(^|[^0-9])${escapeRegExp(word)}([^0-9]|$)`)
    : /^[a-z0-9]{1,4}$/.test(word)
      ? new RegExp(`(^|[^a-z])${escapeRegExp(word)}`)
      : null;
  if (bounded) {
    return ({ name, text }) => ({ hit: bounded.test(text), inName: bounded.test(name) });
  }
  const joinedWord = join(word);
  return ({ name, text, joined }) => ({
    hit: text.includes(word) || (joinedWord.length >= 5 && joined.includes(joinedWord)),
    inName: name.includes(word),
  });
}

/** Replaces a word no product contains: first a Czech ending ("Dexcomu"), then a typo ("Dexkom"). */
function correctWord(word: string, index: DeviceIndex): string {
  if (!/^[a-z-]{5,20}$/.test(word)) return word;
  const matches = wordMatcher(word);
  if (index.rows.some((row) => matches(row).hit)) return word;
  let stem = "";
  for (const known of index.vocabulary) {
    if (word.startsWith(known) && word.length - known.length <= 3 && known.length > stem.length) {
      stem = known;
    }
  }
  if (stem) return stem;
  return closestWords(word, index.vocabulary, typoTolerance(word))[0] ?? word;
}

export type DeviceSearch = {
  matched: DeviceRow[];
  category?: string;
  /** The query asked for a medicine, which this codebook never holds. */
  medicine?: string;
  notes: string[];
};

export type DeviceSearchOptions = {
  vzpCode?: string | undefined;
  category?: string | undefined;
  query?: string | undefined;
  activeOnly: boolean;
  activeOnlyExplicit: boolean;
};

const isReimbursed = (row: DeviceRow): boolean =>
  typeof row.reimbursement_czk === "number" && row.reimbursement_czk > 0;

export function searchDevices(
  rows: readonly DeviceRow[],
  options: DeviceSearchOptions
): DeviceSearch {
  const { vzpCode, category, query, activeOnly, activeOnlyExplicit } = options;
  const index = indexOf(rows);

  if (vzpCode) {
    return {
      matched: rows.filter((r) => r.vzp_code === vzpCode && (!category || r.category === category)),
      ...(category ? { category } : {}),
      notes: [],
    };
  }
  const code = query?.trim() ?? "";
  if (/^\d{4,7}$/.test(code) || /^05\.[\d.]*$/.test(code)) {
    // An exact code is always shown, even without a reimbursement, unless the caller said otherwise.
    const active = activeOnly && !(code.length === 7 && /^\d+$/.test(code) && !activeOnlyExplicit);
    const matched = rows.filter(
      (r) =>
        (r.vzp_code === code || String(r["reimbursement_group"] ?? "").startsWith(code)) &&
        (!category || r.category === category) &&
        (!active || isReimbursed(r))
    );
    return { matched: newestFirst(matched), ...(category ? { category } : {}), notes: [] };
  }

  const read = query
    ? readDeviceQuery(query, index.vocabulary)
    : { text: "", words: [], allWords: [], notes: [] };
  if (!read) {
    throw new McpInputError(
      `Parameter "query" has more than ${MAX_QUERY_WORDS} words. Pass a short product, brand, or device name (e.g. "Dexcom G7", "senzor", "Accu-Chek").`
    );
  }
  // Every pen and pump text contains "insulin", so a text search would answer with devices.
  if (read.medicine && !category) {
    return { matched: [], medicine: read.medicine, notes: read.notes };
  }
  return searchText(index, read, options);
}

function newestFirst(rows: DeviceRow[]): DeviceRow[] {
  return rows.sort((a, b) => b.vzp_code.localeCompare(a.vzp_code));
}

function searchText(
  index: DeviceIndex,
  read: DeviceQuery,
  options: DeviceSearchOptions
): DeviceSearch {
  const { category: wanted, query, activeOnly, activeOnlyExplicit } = options;
  const notes = [...read.notes];
  const detected = !wanted || wanted === read.category;
  const category = wanted ?? read.category;
  const groups = detected ? read.groups : undefined;
  const asked = detected ? read.words : read.allWords;
  const people =
    category === "cgm_signal_code" ? [] : asked.filter((word) => PERSON_WORD.test(word));
  const original = asked.filter((word) => !people.includes(word));
  if (people.length > 0) {
    notes.push(
      `"${people.join(", ")}" was left out, because product texts do not state an age group or a type of diabetes.`
    );
  }

  let corrections = 0;
  const words = original.map((word) => {
    if (corrections >= MAX_CORRECTED_WORDS) return word;
    const corrected = correctWord(word, index);
    if (corrected === word) return word;
    corrections += 1;
    notes.push(`"${clip(word, 24)}" was read as "${corrected}".`);
    return corrected;
  });

  const matchers = words.map(wordMatcher);
  const joinedQuery = join(words.join(""));
  const find = (within: string | undefined, active: boolean, hidden: boolean): DeviceRow[] => {
    const scored: Array<{ row: DeviceRow; score: number }> = [];
    for (const item of index.rows) {
      const { row } = item;
      if (within ? row.category !== within : (row.category === HIDDEN_CATEGORY) !== hidden) {
        continue;
      }
      if (within && groups && !groups.includes(String(row["reimbursement_group"]))) continue;
      if (active && !isReimbursed(row)) continue;
      const results = matchers.map((matches) => matches(item));
      const joinedHit = joinedQuery.length >= 4 && item.joined.includes(joinedQuery);
      if (!joinedHit && !results.every((r) => r.hit)) continue;
      const inName =
        matchers.length > 0 &&
        (results.every((r) => r.inName) ||
          (joinedQuery.length >= 4 && join(item.name).includes(joinedQuery)));
      const rank = within ? 0 : (CATEGORY_PRIORITY.get(row.category) ?? 99) * 10;
      scored.push({ row, score: rank + (inName ? 0 : 3) });
    }
    return scored
      .sort((a, b) => a.score - b.score || b.row.vzp_code.localeCompare(a.row.vzp_code))
      .map((s) => s.row);
  };

  // Signal codes are billed at 0 CZK by design, so the default filter would hide all of them.
  const active = activeOnly && !(category === "cgm_signal_code" && !activeOnlyExplicit);
  let matched = find(category, active, false);
  let usedCategory = category;
  if (matched.length === 0 && !wanted && category && words.length > 0) {
    matched = find(undefined, active, false);
    if (matched.length > 0) usedCategory = undefined;
  }

  if (matched.length > 0) {
    if (query && !wanted && category) {
      notes.push(
        usedCategory
          ? `The query was read as category="${category}"${groups ? ` (reimbursement groups ${groups.join(", ")})` : ""}${words.length > 0 ? ` and text "${clip(words.join(" "))}"` : ""}.`
          : `No ${category} item matched "${clip(words.join(" "))}", so these are matches in other categories.${category === "pump_consumables" ? ' Sets and reservoirs often name only the maker, not the pump model: search again with the maker, for example "infuzní set Medtronic".' : ""}`
      );
    }
    return { matched, ...(usedCategory ? { category: usedCategory } : {}), notes };
  }

  if (words.length > 1) {
    const unknown = words.filter((_, i) => !index.rows.some((row) => matchers[i]!(row).hit));
    if (unknown.length > 0) {
      notes.push(`No product text contains ${unknown.map((w) => `"${clip(w, 24)}"`).join(", ")}.`);
    }
  }
  if (words.length > 0 || category) {
    const inactive = active ? find(category, false, false).length : 0;
    if (inactive > 0) {
      notes.push(
        `${inactive} matching item(s) exist without a current reimbursement; pass active_only=false to see them.`
      );
    }
    const hidden = wanted || words.length === 0 ? 0 : find(undefined, false, true).length;
    if (hidden > 0) {
      notes.push(
        `${hidden} matching item(s) are infusion pumps or sets not used for diabetes; pass category="${HIDDEN_CATEGORY}" to see them.`
      );
    }
  }
  return { matched, ...(category ? { category } : {}), notes };
}
