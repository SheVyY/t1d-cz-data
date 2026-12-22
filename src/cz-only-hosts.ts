// Hosts that answer only from Czech networks. Why: since 11. 12. 2026 ÚZIS drops every connection
// from outside Czechia. On 22. 12. 2026 Globalping probes in DE, AT, SK, PL, NL, FR, FI and the US
// failed (home lines and datacentres alike) while 10 Czech networks, home and datacentre, got 200.
// GitHub-hosted runners sit outside Czechia, so these hosts are left to `pnpm ops:cz` (#75, #94, #133).
import { hostnameOf } from "./host-queue.ts";

/** ÚZIS hosts behind the Czech-only filter: the open data files and the NZIP fact pages. */
export const CZ_ONLY_HOSTS: readonly string[] = ["datanzis.uzis.gov.cz", "www.nzip.cz"];

type Env = Readonly<Record<string, string | undefined>>;

/**
 * Hosts this run must not contact: all of `CZ_ONLY_HOSTS` on a GitHub-hosted runner, none elsewhere.
 * A runner sends no request to them, so a blocked host costs no time limit and raises no outage.
 */
export function unreachableHere(env: Env): string[] {
  return env.GITHUB_ACTIONS === "true" ? [...CZ_ONLY_HOSTS] : [];
}

/** Which hosts a run covers: `skip` is never contacted, a non-empty `only` keeps just those hosts. */
export type HostScope = { skip: readonly string[]; only: readonly string[] };

/** Scope from `unreachableHere` and a comma-separated host list in `env[onlyVar]`. */
export function hostScope(env: Env, onlyVar: string): HostScope {
  const only = (env[onlyVar] ?? "")
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
  return { skip: unreachableHere(env), only };
}

/** True when the URL's host belongs to the scope. */
export function inScope(url: string, scope: HostScope): boolean {
  const host = hostnameOf(url);
  if (scope.skip.includes(host)) return false;
  return scope.only.length === 0 || scope.only.includes(host);
}
