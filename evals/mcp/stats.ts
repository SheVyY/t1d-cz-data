// Uncertainty of a small set. Attempts at one question resemble each other, so the unit is the
// question: right in every attempt, or not. Resampling (bootstrap) is left out on purpose, because
// below 100 questions its intervals come out too narrow (arXiv 2503.01747 and 2609.35815).
type Attempt = { id: string; pass: boolean };
export type Interval = { mean: number; low: number; high: number };

/** Two-sided 95 %. */
const Z = 1.959964;

const mean = (values: readonly number[]): number =>
  values.reduce((sum, value) => sum + value, 0) / values.length;

/** Share of passed attempts of each question. */
export function rateByTask(attempts: readonly Attempt[]): Map<string, number> {
  const byTask = Map.groupBy(attempts, (attempt) => attempt.id);
  return new Map([...byTask].map(([id, list]) => [id, mean(list.map((a) => Number(a.pass)))]));
}

/** Wilson score interval of a share; unlike "± 1.96 SE" it stays honest near 0 and 100 %. */
export function wilson(right: number, total: number): Interval {
  if (total === 0) throw new Error("No questions to count.");
  const share = right / total;
  const scale = 1 + Z ** 2 / total;
  const centre = (share + Z ** 2 / (2 * total)) / scale;
  const half = (Z / scale) * Math.sqrt((share * (1 - share)) / total + Z ** 2 / (4 * total ** 2));
  return { mean: share, low: Math.max(0, centre - half), high: Math.min(1, centre + half) };
}

/** Share of questions answered well in every attempt (pass^k): what a person can rely on. */
export function alwaysRight(attempts: readonly Attempt[]): Interval {
  const rates = [...rateByTask(attempts).values()];
  return wilson(rates.filter((rate) => rate === 1).length, rates.length);
}

export type Change = Interval & { better: number; worse: number; p: number };

/**
 * Change of `alwaysRight` on the questions both runs share. Only questions that changed carry
 * information: Bonett-Price interval for paired shares and the exact McNemar test.
 */
export function pairedChange(before: readonly Attempt[], after: readonly Attempt[]): Change {
  const old = rateByTask(before);
  const now = rateByTask(after);
  const shared = [...old.keys()].filter((id) => now.has(id));
  if (shared.length === 0) throw new Error("The runs share no question.");
  const better = shared.filter((id) => old.get(id)! < 1 && now.get(id) === 1).length;
  const worse = shared.filter((id) => old.get(id) === 1 && now.get(id)! < 1).length;
  const up = (better + 1) / (shared.length + 2);
  const down = (worse + 1) / (shared.length + 2);
  const half = Z * Math.sqrt((up + down - (up - down) ** 2) / (shared.length + 2));
  return {
    mean: (better - worse) / shared.length,
    low: Math.max(-1, up - down - half),
    high: Math.min(1, up - down + half),
    better,
    worse,
    p: exactSignTest(better, worse),
  };
}

/** Chance of a split at least this uneven if each changed question went either way like a coin. */
function exactSignTest(better: number, worse: number): number {
  const changed = better + worse;
  let ways = 1;
  let tail = 0;
  for (let k = 0; k <= Math.min(better, worse); k += 1) {
    tail += ways;
    ways = (ways * (changed - k)) / (k + 1);
  }
  return Math.min(1, (2 * tail) / 2 ** changed);
}
