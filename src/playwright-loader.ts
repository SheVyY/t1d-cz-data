// Playwright is not a dependency (CI installs a pinned version only for the web audit and the
// share images), so the scripts load it at run time from PLAYWRIGHT_MODULE or node_modules.
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

/** Module paths to try in order: PLAYWRIGHT_MODULE, the package name, then `<root>/node_modules`. */
export function playwrightCandidates(root: string, envModule: string | undefined): string[] {
  return [
    envModule ? path.resolve(root, envModule) : null,
    "playwright",
    path.resolve(root, "node_modules/playwright"),
  ].filter((x): x is string => Boolean(x));
}

/** Loads Playwright typed as `T` by the caller, or throws one Czech error with the install hint. */
export function loadPlaywright<T>(root = process.cwd()): T {
  const req = createRequire(path.join(root, "package.json"));
  for (const mod of playwrightCandidates(root, process.env.PLAYWRIGHT_MODULE)) {
    if (mod !== "playwright" && !existsSync(mod)) continue;
    try {
      return req(mod) as T;
    } catch {
      // Try the next candidate.
    }
  }
  throw new Error(
    "Playwright není dostupný. Nainstalujte jej (např. `npm i --no-save playwright && npx playwright install chromium webkit`) nebo nastavte PLAYWRIGHT_MODULE."
  );
}
