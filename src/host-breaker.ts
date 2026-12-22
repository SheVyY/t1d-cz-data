// Gives up on a host after two connection failures in a row. Why: on 11. 12. 2026 ÚZIS stopped
// answering, every one of its addresses waited out its own time limit and retries, and the check
// ran 40 minutes to report one outage as a long list of identical issue lines.
import { hostnameOf } from "./host-queue.ts";

// Codes of a connection that never got an HTTP answer. An HTTP status such as 404 is an answer.
const CONNECTION_CODES = new Set([
  "UND_ERR_CONNECT_TIMEOUT",
  "UND_ERR_HEADERS_TIMEOUT",
  "UND_ERR_SOCKET",
  "UND_ERR_CLOSED",
  "ECONNRESET",
  "ECONNREFUSED",
  "ENOTFOUND",
  "EAI_AGAIN",
  "ENETDOWN",
  "ENETUNREACH",
  "EHOSTDOWN",
  "EHOSTUNREACH",
  "ETIMEDOUT",
]);

/** Thrown in place of a request once its host has failed to connect twice in a row. */
export class HostDownError extends Error {
  override name = "HostDownError";
  readonly host: string;
  constructor(host: string) {
    super(`${host} neodpovídá, adresa se přeskočila`);
    this.host = host;
  }
}

/** True for a time limit or a failed connection anywhere in the cause chain. */
export function isConnectionFailure(err: unknown, depth = 0): boolean {
  if (depth > 6 || err === null || typeof err !== "object") return false;
  if (err instanceof HostDownError) return true;
  const e = err as { name?: unknown; code?: unknown; cause?: unknown; errors?: unknown };
  if (e.name === "TimeoutError") return true;
  if (typeof e.code === "string" && CONNECTION_CODES.has(e.code)) return true;
  if (Array.isArray(e.errors) && e.errors.some((x) => isConnectionFailure(x, depth + 1))) {
    return true;
  }
  return isConnectionFailure(e.cause, depth + 1);
}

const addresses = (n: number) => (n === 1 ? "adresa" : n >= 2 && n <= 4 ? "adresy" : "adres");

/** Wraps every request of one run; hosts are counted by hostname. */
export class HostBreaker {
  private readonly streak = new Map<string, number>();
  private readonly missed = new Map<string, number>();

  private readonly limit: number;

  constructor(limit = 2) {
    this.limit = limit;
  }

  /** Runs the request, or throws HostDownError without sending it when the host is down. */
  async run<T>(url: string, request: () => Promise<T>): Promise<T> {
    const host = hostnameOf(url);
    if ((this.streak.get(host) ?? 0) >= this.limit) {
      this.missed.set(host, (this.missed.get(host) ?? 0) + 1);
      throw new HostDownError(host);
    }
    try {
      const result = await request();
      this.streak.set(host, 0);
      return result;
    } catch (err) {
      if (isConnectionFailure(err)) {
        this.streak.set(host, (this.streak.get(host) ?? 0) + 1);
        this.missed.set(host, (this.missed.get(host) ?? 0) + 1);
      } else {
        this.streak.set(host, 0);
      }
      throw err;
    }
  }

  /** Hosts that stopped answering for the rest of the run. */
  get down(): string[] {
    return [...this.streak].filter(([, n]) => n >= this.limit).map(([host]) => host);
  }

  /**
   * One issue line per host that missed any address, in place of one line per address. `keep`
   * limits the lines to the hosts a run reports on (`pnpm ops:cz` reports only Czech-only hosts).
   */
  problems(keep: (host: string) => boolean = () => true): string[] {
    return [...this.missed]
      .filter(([host]) => keep(host))
      .map(([host, n]) => `${host}: server neodpověděl, neověřeno ${n} ${addresses(n)}`);
  }
}
