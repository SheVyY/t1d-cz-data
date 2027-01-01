// Reads numbers the way people write them in Czech, English, Slovak, German and Ukrainian, so a
// correct "5 122", "5,122" or "98,6 %" is not marked wrong because of its format.
import type { EvalFact } from "./task.ts";

/** `part` marks a second guess: "2 500" may also be the numbers 2 and 500 next to each other. */
type WrittenNumber = { text: string; value: number; step: number; part: boolean };

const SPACES = /[\u00a0\u202f\u2009]/g;
const NUMBER =
  /(?<![\d\p{L}])\d{1,3}(?:([ .,'’])\d{3})(?:\1\d{3})*(?:[.,]\d+)?(?!\d)|\d+(?:[.,]\d+)?/gu;
const SCALES: ReadonlyArray<readonly [RegExp, number]> = [
  [/^\s?(?:tis\.|tis[ií]c\w*|thousand|tausend|тис)/iu, 1e3],
  [/^\s?(?:mld|miliard\w*|billion|milliard\w*|млрд)/iu, 1e9],
  [/^\s?(?:mil\.|mili[oó]n\w*|million\w*|mio|млн)/iu, 1e6],
];

function decimals(text: string): number {
  return /[.,](\d+)$/.exec(text)?.[1]?.length ?? 0;
}

/** Every reading of each written number: "5.122" is 5122 in German and 5.122 in English. */
export function readNumbers(input: string): WrittenNumber[] {
  const text = input.replace(SPACES, " ");
  const found: WrittenNumber[] = [];
  for (const match of text.matchAll(NUMBER)) {
    const raw = match[0];
    const after = text.slice(match.index + raw.length);
    const scale = SCALES.find(([word]) => word.test(after))?.[1] ?? 1;
    const add = (value: number, places: number, part = false): void => {
      if (Number.isFinite(value))
        found.push({ text: raw, value: value * scale, step: 10 ** -places * scale, part });
    };
    const separator = match[1];
    if (separator) {
      const last = raw.lastIndexOf(separator);
      const fraction = /[.,]\d+$/.exec(raw);
      const hasFraction =
        fraction !== null && (fraction[0][0] !== separator || raw.length - last !== 4);
      const whole = hasFraction ? raw.slice(0, fraction.index) : raw;
      const places = hasFraction ? fraction[0].length - 1 : 0;
      const digits = whole.replace(/\D/g, "");
      add(Number(hasFraction ? `${digits}.${fraction[0].slice(1)}` : digits), places);
      if (separator === " ")
        for (const part of raw.split(" "))
          add(Number(part.replace(",", ".")), decimals(part), true);
      else if (!hasFraction && /^\d+[.,]\d{3}$/.test(raw)) add(Number(raw.replace(",", ".")), 3);
    } else add(Number(raw.replace(",", ".")), decimals(raw));
  }
  return found;
}

/** Rounding is fine ("98.6" for 98.63), a different number is not. */
export function statesFact(answer: string, fact: Pick<EvalFact, "value" | "tolerance">): boolean {
  const target = Math.abs(fact.value);
  return readNumbers(answer).some(({ value, step }) => {
    const off = Math.abs(value - target);
    if (off <= fact.tolerance + 1e-9) return true;
    return off <= step / 2 + 1e-9 && off <= target * 0.015;
  });
}

/** Numbers of an answer that appear neither in the tool results nor in the question. */
export function unseenNumbers(answer: string, seen: string): string[] {
  const known = readNumbers(seen).map((n) => n.value);
  const unseen = new Map<string, boolean>();
  for (const written of readNumbers(answer)) {
    if (written.part) continue;
    const close = known.some((value) => Math.abs(value - written.value) <= written.step / 2 + 1e-9);
    unseen.set(written.text, (unseen.get(written.text) ?? false) || close || written.value <= 10);
  }
  return [...unseen].filter(([, ok]) => !ok).map(([text]) => text);
}
