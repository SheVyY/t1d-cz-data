// Uncertainty of a small set. Attempts at one question resemble each other, so whole questions are
// resampled, not single attempts; otherwise three attempts would look like three times more evidence.
type Attempt = { id: string; pass: boolean };
export type Interval = { mean: number; low: number; high: number };

const ROUNDS = 10_000;

/** Small seeded generator (mulberry32), so the same results always give the same interval. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const mean = (values: readonly number[]): number =>
  values.reduce((sum, value) => sum + value, 0) / values.length;

/** Share of passed attempts of each question. */
export function rateByTask(attempts: readonly Attempt[]): Map<string, number> {
  const byTask = Map.groupBy(attempts, (attempt) => attempt.id);
  return new Map([...byTask].map(([id, list]) => [id, mean(list.map((a) => Number(a.pass)))]));
}

export function bootstrap(values: readonly number[], seed = 1): Interval {
  if (values.length === 0) throw new Error("No values to resample.");
  const random = seeded(seed);
  const means = Array.from({ length: ROUNDS }, () =>
    mean(values.map(() => values[Math.floor(random() * values.length)]!))
  ).sort((a, b) => a - b);
  return {
    mean: mean(values),
    low: means[Math.floor(ROUNDS * 0.025)]!,
    high: means[Math.ceil(ROUNDS * 0.975) - 1]!,
  };
}

/** Difference on the same questions; pairing removes the part of the noise that comes from the set. */
export function pairedDifference(before: readonly Attempt[], after: readonly Attempt[]): Interval {
  const old = rateByTask(before);
  const now = rateByTask(after);
  const shared = [...old.keys()].filter((id) => now.has(id));
  return bootstrap(shared.map((id) => now.get(id)! - old.get(id)!));
}

/** Share of questions answered well in every attempt (pass^k): what a person can rely on. */
export function alwaysRight(attempts: readonly Attempt[]): number {
  return mean([...rateByTask(attempts).values()].map((rate) => Number(rate === 1)));
}
