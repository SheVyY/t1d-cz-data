// Context-aware Czech & English geographic normalization and token matching for MCP tools.
// Separates region vs. district vs. municipality aliases so regional shortcuts (like
// "Karlovy Vary" -> "karlovarsky" for region) never break district or city lookups.

/** Strips diacritics, lowercases, and trims whitespace (ASCII fast-path avoids NFD cost on codes). */
export function norm(value: string): string {
  const trimmed = value.trim();
  if (!/[^\x00-\x7f]/.test(trimmed)) return trimmed.toLowerCase();
  return trimmed
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

const REGION_ALIASES: Readonly<Record<string, string>> = {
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
};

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
  return CITY_TO_REGION_ALIASES.has(norm(rawRegion));
}

const PLACE_ALIASES: Readonly<Record<string, string>> = {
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
};

/** Normalizes a region filter (accepts NUTS-3 codes, Czech/English region names, and regional capitals). */
export function normRegion(value: string): string {
  const n = norm(value);
  return REGION_ALIASES[n] ?? n;
}

/** Normalizes a Czech district or municipality name without turning city names like "Karlovy Vary" into adjectives. */
export function normPlace(value: string): string {
  const raw = norm(value);
  const direct = PLACE_ALIASES[raw];
  if (direct !== undefined) return direct;
  let n = raw;
  if (n.startsWith("prague ")) n = `praha ${n.slice("prague ".length)}`;
  else if (n.startsWith("pilsen ")) n = `plzen ${n.slice("pilsen ".length)}`;
  return PLACE_ALIASES[n] ?? n;
}

export type SingleRegionResolution =
  | { status: "ok"; code: string; name: string }
  | { status: "none" }
  | { status: "ambiguous"; matches: Array<{ code: string; name: string }> };

function stripRegionDecor(normalizedName: string): string {
  return normalizedName
    .replace(/^hlavni mesto\s+/, "")
    .replace(/^kraj\s+/, "")
    .replace(/\s+kraj$/, "");
}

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
    if (
      norm(code) === rNorm ||
      nNorm === rNorm ||
      normRegion(name) === rNorm ||
      stripRegionDecor(nNorm) === rNorm
    ) {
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

/** Matches a query term cleanly: whole-word boundary for short codes (<= 3 chars like EU/OZP), substring for longer stems. */
export function matchesWordOrStem(normalizedHaystack: string, normalizedToken: string): boolean {
  if (normalizedToken.length <= 3 && /^[a-z0-9]+$/.test(normalizedToken)) {
    return new RegExp(`(^|[^a-z0-9])${escapeRegExp(normalizedToken)}($|[^a-z0-9])`).test(
      normalizedHaystack
    );
  }
  return normalizedHaystack.includes(normalizedToken);
}

/** Maps common Czech/English generic product words directly to VZP categories so "pumpa"/"senzory"/"test strips" never miss items. */
export const VZP_CATEGORY_SYNONYMS: Readonly<Record<string, string>> = {
  pumpa: "insulin_pump",
  pumpy: "insulin_pump",
  "inzulinova pumpa": "insulin_pump",
  "insulin pump": "insulin_pump",
  "insulin pumps": "insulin_pump",
  senzor: "cgm_sensor",
  senzory: "cgm_sensor",
  sensor: "cgm_sensor",
  sensors: "cgm_sensor",
  cgm: "cgm_sensor",
  fgm: "cgm_sensor",
  vysilac: "cgm_transmitter_receiver",
  prijimac: "cgm_transmitter_receiver",
  transmitter: "cgm_transmitter_receiver",
  glukometr: "glucometer",
  glukometry: "glucometer",
  glucometer: "glucometer",
  meter: "glucometer",
  prouzek: "test_strips",
  prouzky: "test_strips",
  "test strips": "test_strips",
  strips: "test_strips",
  kanyla: "pump_consumables",
  kanyly: "pump_consumables",
  "infuzni set": "pump_consumables",
  "infuzni sety": "pump_consumables",
  "signalni kod": "cgm_signal_code",
  "signal code": "cgm_signal_code",
  pero: "pens_needles_lancets",
  pera: "pens_needles_lancets",
  jehly: "pens_needles_lancets",
  lancety: "pens_needles_lancets",
};

/** Priority order for sorting matched VZP devices so primary pumps/sensors precede consumables. */
export const VZP_CATEGORY_PRIORITY: Readonly<Record<string, number>> = {
  insulin_pump: 1,
  cgm_sensor: 2,
  cgm_transmitter_receiver: 3,
  glucometer: 4,
  cgm_signal_code: 5,
  test_strips: 6,
  pens_needles_lancets: 7,
  pump_consumables: 8,
  non_diabetes_infusion: 9,
};

/**
 * Matches a normalized query token against VZP product text with non-digit boundaries on numeric
 * tokens so "2" matches "2Plus" / "2" without leaking into unrelated codes or group numbers.
 */
export function tokenMatchText(hay: string, tok: string): boolean {
  if (/^\d+$/.test(tok)) {
    return new RegExp(`(^|[^0-9])${escapeRegExp(tok)}([^0-9]|$)`).test(hay);
  }
  if (tok.length <= 4 && /^[a-z0-9]+$/.test(tok)) {
    return new RegExp(`(^|[^a-z])${escapeRegExp(tok)}`).test(hay);
  }
  return hay.includes(tok);
}

/** Normalizes common patient typos and brand aliases before matching VZP codebook names. */
export function normalizeVzpQuery(raw: string): string {
  return norm(raw)
    .replace(/\blibra\b/g, "libre")
    .replace(/\bdexcom\s*7\b/g, "dexcom g7")
    .replace(/\bdexcom7\b/g, "dexcom g7")
    .replace(/\bdexcom6\b/g, "dexcom g6")
    .replace(/\bypso\s+pump\b/g, "ypsopump")
    .replace(/\btslim\b/g, "t:slim");
}
