// Finds the closest known word for a typo. A full search library was measured and left out:
// building its index took the whole 10 ms of CPU that one request may use.
import { distance } from "fastest-levenshtein";

/** One shared comparer: creating Czech rules again for every pair of words is slow. */
export const czechOrder = new Intl.Collator("cs").compare;

const sortedLetters = (word: string): string => [...word].sort().join("");

/** Two swapped letters ("Dexocm") are one mistake for a person, but two steps for the library. */
function typoDistance(a: string, b: string): number {
  const steps = distance(a, b);
  return steps === 2 && a.length === b.length && sortedLetters(a) === sortedLetters(b) ? 1 : steps;
}

/** Longer words may differ in two letters, shorter ones in one, so "Omnipod" never becomes another brand. */
export function typoTolerance(word: string): number {
  if (word.length < 5) return 0;
  return word.length < 8 ? 1 : 2;
}

/** Returns the known words that differ in at most `max` letters, closest first. */
export function closestWords(word: string, known: Iterable<string>, max: number): string[] {
  const found: Array<{ word: string; steps: number }> = [];
  for (const candidate of known) {
    if (Math.abs(candidate.length - word.length) > max) continue;
    const steps = typoDistance(word, candidate);
    if (steps <= max) found.push({ word: candidate, steps });
  }
  return found.sort((a, b) => a.steps - b.steps || czechOrder(a.word, b.word)).map((f) => f.word);
}
