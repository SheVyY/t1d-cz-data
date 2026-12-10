// Runs polite sequential queues per distinct hostname in parallel across hosts (#16).
// Each upstream government host still receives strictly one request at a time in its original
// order, while independent hosts (ÚZIS, ČSÚ, VZP, SÚKL) overlap instead of blocking each other.

/** Extracts the lowercased hostname of an HTTPS URL for per-host queue grouping. */
export function hostnameOf(url: string): string {
  return new URL(url).hostname.toLowerCase();
}

/**
 * Executes `worker` for every item: items sharing a host key run strictly sequentially in input
 * order, while distinct hosts run concurrently. Returned results stay in original input order.
 */
export async function runByHost<T, R>(
  items: readonly T[],
  hostOf: (item: T) => string,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  if (items.length === 0) return [];
  const queues = new Map<string, Array<{ item: T; index: number }>>();
  for (let i = 0; i < items.length; i++) {
    const item = items[i]!;
    const host = hostOf(item);
    let q = queues.get(host);
    if (!q) {
      q = [];
      queues.set(host, q);
    }
    q.push({ item, index: i });
  }

  const results = new Array<R>(items.length);
  await Promise.all(
    [...queues.values()].map(async (queue) => {
      for (const { item, index } of queue) {
        results[index] = await worker(item, index);
      }
    })
  );
  return results;
}
