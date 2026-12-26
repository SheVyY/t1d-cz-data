// Context-aware Czech & English geographic normalization and token matching for MCP tools.
// Separates region vs. district vs. municipality aliases so regional shortcuts (like
// "Karlovy Vary" -> "karlovarsky" for region) never break district or city lookups.

/**
 * Words that ask for a ranking, in normalized form. Czech superlatives all start with "nej"
 * (nejlepší, nejpřesnější, nejhorší), so one rule covers them whatever quality is named. The
 * exceptions are words like "nějakou", "nejistota" and "nejprve".
 */
export const RANKING_WORD =
  /^(?:nej(?!ak|asn|ist|spis|prv|driv)[a-z]{4,}|best|worst|top\d*|doporuc\w*|recommend\w*|rated|ranked|ranking|zebric\w*|safest|cheapest|highest|lowest|(?:most|more)|accurate|reliable|better|lepsi|horsi|kvalitn\w*|spolehliv\w*|presn\w*)$/;

/**
 * Strips diacritics and invisible characters, lowercases, and trims whitespace (ASCII fast-path
 * avoids NFD cost on codes). A zero-width character inside a word must not hide it from the rules.
 */
export function norm(value: string): string {
  const trimmed = value.trim();
  if (!/[^\x20-\x7e]/.test(trimmed)) return trimmed.toLowerCase();
  return trimmed
    .normalize("NFD")
    .replace(/[\t\n\r]+/g, " ")
    .replace(/[\p{Diacritic}\p{C}]/gu, "")
    .toLowerCase();
}

/** Own keys only: a plain object would also answer to "constructor" and other inherited names. */
function aliasMap(aliases: Record<string, string>): ReadonlyMap<string, string> {
  return new Map(Object.entries(aliases));
}

const REGION_ALIASES = aliasMap({
  czechia: "cz",
  "czech republic": "cz",
  "ceska republika": "cz",
  cesko: "cz",
  prague: "praha",
  "hlavni mesto praha": "praha",
  "central bohemia": "stredocesky",
  "central bohemian": "stredocesky",
  "central bohemian region": "stredocesky",
  "south bohemia": "jihocesky",
  "south bohemian": "jihocesky",
  "south bohemian region": "jihocesky",
  "ceske budejovice": "jihocesky",
  budweis: "jihocesky",
  pilsen: "plzensky",
  "pilsen region": "plzensky",
  plzen: "plzensky",
  "karlovy vary": "karlovarsky",
  "karlovy vary region": "karlovarsky",
  carlsbad: "karlovarsky",
  "usti nad labem": "ustecky",
  "usti nad labem region": "ustecky",
  usti: "ustecky",
  liberec: "liberecky",
  "liberec region": "liberecky",
  "hradec kralove": "kralovehradecky",
  "hradec kralove region": "kralovehradecky",
  pardubice: "pardubicky",
  "pardubice region": "pardubicky",
  highlands: "vysocina",
  "vysocina region": "vysocina",
  jihlava: "vysocina",
  "south moravia": "jihomoravsky",
  "jizni morava": "jihomoravsky",
  juhomoravsky: "jihomoravsky",
  "severni morava": "moravskoslezsky",
  "jizni cechy": "jihocesky",
  juhocesky: "jihocesky",
  "stredni cechy": "stredocesky",
  "south moravian": "jihomoravsky",
  "south moravian region": "jihomoravsky",
  brno: "jihomoravsky",
  olomouc: "olomoucky",
  "olomouc region": "olomoucky",
  zlin: "zlinsky",
  "zlin region": "zlinsky",
  "moravian-silesian": "moravskoslezsky",
  "moravian silesian": "moravskoslezsky",
  "moravian-silesian region": "moravskoslezsky",
  "moravia-silesia": "moravskoslezsky",
  ostrava: "moravskoslezsky",
  vysocine: "vysocina",
  vysociny: "vysocina",
  vysocinu: "vysocina",
});

/** City/regional-capital aliases in REGION_ALIASES mapped to a broader NUTS-3 region (excludes Prague, which is NUTS-3 CZ010). */
const CITY_TO_REGION_ALIASES: ReadonlySet<string> = new Set([
  "ceske budejovice",
  "budweis",
  "pilsen",
  "plzen",
  "karlovy vary",
  "carlsbad",
  "usti nad labem",
  "usti",
  "liberec",
  "hradec kralove",
  "pardubice",
  "jihlava",
  "brno",
  "olomouc",
  "zlin",
  "ostrava",
]);

/** Returns true when rawRegion is a city/capital alias that maps to a broader NUTS-3 region. */
export function isRegionCityAlias(rawRegion: string): boolean {
  const n = norm(rawRegion);
  // "Pilsen Region" already names the region, so nothing was mapped.
  if (/(?:^| )(?:region|kraj[ei]?)(?: |$)/.test(n)) return false;
  return CITY_TO_REGION_ALIASES.has(baseCityName(stripPlaceWords(n)));
}

/** Czech cases of the regional capitals ("v Brně", "z Prahy"). Other towns get a suggestion instead. */
const CITY_CASES = aliasMap({
  praze: "praha",
  prahy: "praha",
  prahu: "praha",
  brne: "brno",
  brna: "brno",
  ostrave: "ostrava",
  ostravy: "ostrava",
  ostravu: "ostrava",
  plzni: "plzen",
  plzne: "plzen",
  liberci: "liberec",
  liberce: "liberec",
  olomouci: "olomouc",
  olomouce: "olomouc",
  zline: "zlin",
  zlina: "zlin",
  jihlave: "jihlava",
  jihlavy: "jihlava",
  pardubicich: "pardubice",
  pardubic: "pardubice",
  "hradci kralove": "hradec kralove",
  "hradce kralove": "hradec kralove",
  "ceskych budejovicich": "ceske budejovice",
  "ceskych budejovic": "ceske budejovice",
  "karlovych varech": "karlovy vary",
  "karlovych varu": "karlovy vary",
});

function baseCityName(normalized: string): string {
  return CITY_CASES.get(normalized) ?? normalized;
}

const PLACE_ALIASES = aliasMap({
  prague: "praha",
  "prague-west": "praha-zapad",
  "prague west": "praha-zapad",
  "prague-east": "praha-vychod",
  "prague east": "praha-vychod",
  "brno-city": "brno-mesto",
  "brno city": "brno-mesto",
  "brno-country": "brno-venkov",
  "brno country": "brno-venkov",
  pilsen: "plzen",
  "pilsen-city": "plzen-mesto",
  "pilsen city": "plzen-mesto",
  "pilsen-north": "plzen-sever",
  "pilsen north": "plzen-sever",
  "pilsen-south": "plzen-jih",
  "pilsen south": "plzen-jih",
  carlsbad: "karlovy vary",
  budweis: "ceske budejovice",
  czechia: "cz",
  "czech republic": "cz",
  "ceska republika": "cz",
  cesko: "cz",
  "brno mesto": "brno-mesto",
  "brno venkov": "brno-venkov",
  "praha vychod": "praha-vychod",
  "praha zapad": "praha-zapad",
  "plzen mesto": "plzen-mesto",
  "plzen jih": "plzen-jih",
  "plzen sever": "plzen-sever",
  "frydek mistek": "frydek-mistek",
});

/** Removes words around the name: "v Jihomoravském kraji", "okres Karlovy Vary", "hl. m. Praha". */
function stripPlaceWords(normalized: string): string {
  return normalized
    .replace(/^(?:v|ve|u|z|ze|na|do|in|near) /, "")
    .replace(/^(?:okres[eu]?|kraj[ei]?|mest[oaeu]|region|district|city of) /, "")
    .replace(/^(?:hlavni(?:ho|m)? mest[oaeu]|hl\. ?m(?:\.|esto)|hl m) ?/, "")
    .replace(/ (?:kraj[ei]?|region|okres[eu]?|district)$/, "");
}

/** Normalizes a region filter (accepts NUTS-3 codes, Czech/English region names, and regional capitals). */
export function normRegion(value: string): string {
  const n = norm(value);
  const direct = REGION_ALIASES.get(n);
  if (direct !== undefined) return direct;
  const name = baseCityName(stripPlaceWords(n));
  // "jihomoravskem", "jihomoravskeho" and "jihomoravska" are cases of "jihomoravsky".
  return REGION_ALIASES.get(name) ?? name.replace(/([sc]k)(?:em|eho|emu|ou|a|e)$/, "$1y");
}

/** Normalizes a Czech district or municipality name without turning city names like "Karlovy Vary" into adjectives. */
export function normPlace(value: string): string {
  const raw = norm(value);
  const direct = PLACE_ALIASES.get(raw);
  if (direct !== undefined) return direct;
  const [first = "", ...rest] = stripPlaceWords(raw).split(" ");
  const city = first === "prague" ? "praha" : first === "pilsen" ? "plzen" : baseCityName(first);
  const n = baseCityName([city, ...rest].join(" "));
  // "praha4", "Praha 4 - Krč" and "Praha 4, Nusle" all mean the city district Praha 4.
  const cityDistrict = /^praha ?(\d{1,2})(?!\d)/.exec(n);
  if (cityDistrict) return `praha ${Number(cityDistrict[1])}`;
  return PLACE_ALIASES.get(n) ?? n;
}

/** Prague city districts are towns in the clinic list, but one single district everywhere else. */
export function pragueDistrictHint(value: string): string {
  const name = /^praha \d+$/.exec(normPlace(value))?.[0];
  if (!name) return "";
  const label = `Praha ${name.slice("praha ".length)}`;
  return ` "${label}" is a city district inside the single district Praha (CZ0100). For clinics there use t1d_find_clinics with municipality="${label}"; for district figures use "Praha".`;
}

export type SingleRegionResolution =
  | { status: "ok"; code: string; name: string }
  | { status: "none" }
  | { status: "ambiguous"; matches: Array<{ code: string; name: string }> };

/**
 * Resolves a region query against distinct (region_code, region_name) pairs without silently
 * mixing multiple regions under substring matching (e.g. "morav" or "kraj" returns "ambiguous").
 */
export function resolveSingleRegion(
  regions: ReadonlyMap<string, string>,
  rawRegion: string
): SingleRegionResolution {
  const rNorm = normRegion(rawRegion);
  const exact: Array<{ code: string; name: string }> = [];
  for (const [code, name] of regions) {
    const nNorm = norm(name);
    if (norm(code) === rNorm || nNorm === rNorm || normRegion(name) === rNorm) {
      exact.push({ code, name });
    }
  }
  if (exact.length === 1) return { status: "ok", code: exact[0]!.code, name: exact[0]!.name };
  if (exact.length > 1) return { status: "ambiguous", matches: exact };

  const partial: Array<{ code: string; name: string }> = [];
  for (const [code, name] of regions) {
    if (norm(name).includes(rNorm)) partial.push({ code, name });
  }
  if (partial.length === 1) return { status: "ok", code: partial[0]!.code, name: partial[0]!.name };
  if (partial.length > 1) return { status: "ambiguous", matches: partial };
  return { status: "none" };
}

/** Returns true when a region filter refers to nationwide Czechia ("CZ" / "Czechia"). */
export function isNationwideQuery(value: string): boolean {
  return normRegion(value) === "cz";
}

/**
 * Matches a normalized district name/code with exact-match preference so "Prague"/"Praha"
 * matches only CZ0100 (Hlavní město Praha) rather than spilling into Praha-východ/západ,
 * while genuinely ambiguous inputs like "Brno" still return Brno-město + Brno-venkov.
 */
export function filterByDistrict<T>(
  rows: readonly T[],
  rawDistrict: string,
  getCode: (row: T) => string,
  getName: (row: T) => string
): T[] {
  const dNorm = normPlace(rawDistrict);
  const exact = rows.filter((r) => {
    const code = norm(getCode(r));
    const name = norm(getName(r));
    return code === dNorm || name === dNorm || name === `hlavni mesto ${dNorm}`;
  });
  if (exact.length > 0) return exact;
  return rows.filter((r) => norm(getName(r)).includes(dNorm));
}

/** Escapes regex special characters for safe word-boundary token matching. */
export function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Matches a query term cleanly: whole-word boundary for short codes (<= 3 chars like EU/OZP),
 * substring for longer stems. A number at the end never continues ("Praha 1" is not "Praha 10").
 */
export function matchesWordOrStem(normalizedHaystack: string, normalizedToken: string): boolean {
  if (normalizedToken.length <= 3 && /^[a-z0-9]+$/.test(normalizedToken)) {
    return new RegExp(`(^|[^a-z0-9])${escapeRegExp(normalizedToken)}($|[^a-z0-9])`).test(
      normalizedHaystack
    );
  }
  if (/\d$/.test(normalizedToken)) {
    return new RegExp(`${escapeRegExp(normalizedToken)}(?!\\d)`).test(normalizedHaystack);
  }
  return normalizedHaystack.includes(normalizedToken);
}
