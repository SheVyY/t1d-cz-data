// Shared by the chart tests: spots Czech words left in English output. Proper nouns (regions,
// institutions) stay Czech on purpose, so they are removed before the check.
export const CZECH_LEAK_RE =
  /\b(kraj|Kč|mld|mil|předb|dětská|mládež|dospěl|pojištěn|unikátní|případ|záchyt|kóma|pumpa|pumpy|senzor|senzory|ženy|muži|rok|věk|průměr|podíl|pásmo|ostatní)\b/i;
const CZECH_DIACRITIC_RE = /[áčďéěíňóřšťúůýžÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ]/;

const stripProperNouns = (s: string) =>
  s.replace(
    /(?:^|[^\p{L}])(ÚZIS|ČR|ČSÚ|ČDS|ČLS|SÚKL|Plzeň|Ústí|Králové|Vysočina|Zlín)(?=$|[^\p{L}])/gu,
    " "
  );

/** True when English text still holds a Czech word or a Czech letter outside a proper noun. */
export function hasCzechLeak(text: string): boolean {
  const clean = stripProperNouns(text);
  return CZECH_LEAK_RE.test(clean) || CZECH_DIACRITIC_RE.test(clean);
}
