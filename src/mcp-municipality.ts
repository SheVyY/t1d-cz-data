// Matches a Czech town or a Prague city district ("Praha 4") against the names in a table.
import { closestWords } from "./mcp-fuzzy.ts";
import { escapeRegExp, norm, normPlace } from "./mcp-geo.ts";

export type MunicipalityMatch = { names: ReadonlySet<string>; suggestions: string[] };

/**
 * Prefers the exact name, then whole words ("Praha" finds every Prague district, "Hradec" both
 * towns), then a part of a word. A number never continues, so "Praha 1" cannot find "Praha 10".
 */
export function matchMunicipalities(
  names: ReadonlySet<string>,
  rawMunicipality: string
): MunicipalityMatch {
  const wanted = normPlace(rawMunicipality);
  const known = [...names].map((name) => ({ name, normalized: norm(name) }));
  const pick = (test: (normalized: string) => boolean): Set<string> =>
    new Set(known.filter((k) => test(k.normalized)).map((k) => k.name));

  const exact = pick((n) => n === wanted);
  if (exact.size > 0) return { names: exact, suggestions: [] };

  const wholeWords = new RegExp(`(^|[^a-z0-9])${escapeRegExp(wanted)}($|[^a-z0-9])`);
  const words = pick((n) => wholeWords.test(n));
  if (words.size > 0) return { names: words, suggestions: [] };

  if (wanted.length >= 3 && !/\d$/.test(wanted)) {
    const part = pick((n) => n.includes(wanted));
    if (part.size > 0) return { names: part, suggestions: [] };
  }
  return { names: new Set(), suggestions: closestPlaces(rawMunicipality, names) };
}

/** Names to offer when nothing matched, so a case ending ("u Kladna") is one step from the answer. */
export function closestPlaces(rawPlace: string, names: Iterable<string>): string[] {
  const wanted = normPlace(rawPlace);
  const known = [...new Set(names)].map((name) => ({ name, normalized: norm(name) }));
  const nameByNormalized = new Map(known.map((k) => [k.normalized, k.name]));
  // Czech endings change up to three letters ("v Benešově"), so the start of the word counts too.
  const close = closestWords(wanted, nameByNormalized.keys(), 3);
  const sameStart =
    wanted.length >= 4
      ? known.map((k) => k.normalized).filter((n) => n.startsWith(wanted.slice(0, 4)))
      : [];
  return [...new Set([...close, ...sameStart])].slice(0, 5).map((n) => nameByNormalized.get(n)!);
}
