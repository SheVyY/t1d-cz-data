// Live content truth verifier for all cited Czech laws (via official e-sbirka.gov.cz JSON API),
// EU GDPR (EUR-Lex), and external clinical/institutional fact sources in legal-and-facts.json.
// Usage: `pnpm verify:sources` (on-demand or scheduled; polite 300ms spacing per request).
// On GitHub the Czech-only hosts are skipped; `pnpm ops:cz` checks just them via VERIFY_ONLY_HOSTS.
import { appendFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { CDS_NETWORK_PAGES, countCdsPageCards } from "../src/cds-networks.ts";
import { hostScope, inScope } from "../src/cz-only-hosts.ts";
import {
  renderVerifyWarningsIssue,
  resolveVerifyUrl,
  safeReadBoundedText,
  stripHtml,
  validateEsbirkaResponse,
  validateHtmlContentClaim,
  VERIFY_WARNINGS_PATH,
  type EsbirkaDetail,
  type LegalAndFactsManifest,
  type StatuteSpec,
  type VerifyWarning,
} from "../src/legal-verify.ts";
import { USER_AGENT } from "../src/safe-fetch.ts";

const ROOT = process.cwd();
const MANIFEST_PATH = path.join(ROOT, "legal-and-facts.json");
const WARNINGS_PATH = path.join(ROOT, VERIFY_WARNINGS_PATH);
const SCOPE = hostScope(process.env, "VERIFY_ONLY_HOSTS");
const ESBIRKA_API_BASE = "https://e-sbirka.gov.cz/sbr-cache/dokumenty-sbirky/";

async function sleep(ms: number) {
  await new Promise((r) => setTimeout(r, ms));
}

async function fetchBoundedText(
  initialUrl: string,
  accept: string
): Promise<{ status: number; body: string }> {
  return safeReadBoundedText(initialUrl, accept, {
    userAgent: USER_AGENT,
    onRetry: ({ url, attempt, reason, delayMs }) => {
      console.warn(`  RETRY #${attempt} (${reason}, čekám ${delayMs} ms): ${url}`);
    },
  });
}

async function fetchJson<T>(url: string): Promise<T> {
  const { status, body } = await fetchBoundedText(url, "application/json");
  if (status < 200 || status >= 300) {
    throw new Error(`HTTP ${status} for ${url}`);
  }
  return JSON.parse(body) as T;
}

async function verifyEsbirkaStatute(statute: StatuteSpec) {
  const encodedPath = encodeURIComponent(statute.eSbirkaPath!);
  const detailUrl = `${ESBIRKA_API_BASE}${encodedPath}`;
  const detail = await fetchJson<EsbirkaDetail>(detailUrl);
  await sleep(250);

  const fragBase = `${ESBIRKA_API_BASE}${encodedPath}/fragmenty`;
  const firstPage = await fetchJson<{ seznam?: Array<{ xhtml?: string }>; pocetStranek?: number }>(
    `${fragBase}?cisloStranky=0`
  );
  const texts = (firstPage.seznam ?? []).map((f) => stripHtml(f.xhtml ?? ""));
  const totalPages = Math.min(firstPage.pocetStranek ?? 1, 25);

  // Stop fetching further pages once every section and content pattern is already verified.
  for (let p = 1; p < totalPages; p++) {
    const probe = validateEsbirkaResponse(statute, detail, texts);
    if (probe.ok) break;
    await sleep(200);
    const page = await fetchJson<{ seznam?: Array<{ xhtml?: string }> }>(
      `${fragBase}?cisloStranky=${p}`
    );
    texts.push(...(page.seznam ?? []).map((f) => stripHtml(f.xhtml ?? "")));
  }

  return validateEsbirkaResponse(statute, detail, texts);
}

async function verifyHtmlSource(spec: {
  id: string;
  url: string;
  verifyUrl?: string;
  requiredContentPatterns: string[];
}) {
  const { status, body } = await fetchBoundedText(resolveVerifyUrl(spec), "*/*");
  return validateHtmlContentClaim(spec, status, body);
}

async function main() {
  const manifest = JSON.parse(await readFile(MANIFEST_PATH, "utf8")) as LegalAndFactsManifest;
  console.log(
    `[verify:sources] Ověřuji ${manifest.statutes.length} právních předpisů a ${manifest.externalFacts.length} externích faktických zdrojů…\n`
  );

  let failures = 0;
  let skipped = 0;
  const warningItems: VerifyWarning[] = [];
  // Out of scope: a Czech-only host on GitHub, or anything else when ops:cz names its hosts.
  const outOfScope = (id: string, url: string) => {
    if (inScope(url, SCOPE)) return false;
    skipped += 1;
    if (SCOPE.only.length === 0)
      console.log(`  SKIP ${id}: dostupné jen z české sítě (pnpm ops:cz)`);
    return true;
  };

  console.log("=== 1. Právní předpisy (e-sbirka.cz JSON API & EUR-Lex) ===");
  for (const statute of manifest.statutes) {
    if (outOfScope(statute.id, statute.url)) continue;
    try {
      const result = statute.eSbirkaPath
        ? await verifyEsbirkaStatute(statute)
        : await verifyHtmlSource(statute);
      if (result.ok) {
        const eff = result.effectiveFrom ? ` (účinnost znění ${result.effectiveFrom})` : "";
        console.log(`  OK   ${statute.id}: ${statute.citation}${eff}`);
      } else {
        failures += 1;
        console.error(`  FAIL ${statute.id}: ${statute.citation} (${result.errors.join("; ")})`);
      }
      for (const w of result.warnings) {
        warningItems.push({
          id: statute.id,
          label: statute.citation,
          url: statute.url,
          message: w,
        });
        console.warn(`  WARN ${statute.id}: ${w}`);
      }
    } catch (err) {
      failures += 1;
      console.error(
        `  FAIL ${statute.id}: ${statute.citation} (${err instanceof Error ? err.message : String(err)})`
      );
    }
    await sleep(300);
  }

  console.log("\n=== 2. Externí faktické zdroje (HTTP 200 + obsahová shoda) ===");
  for (const fact of manifest.externalFacts) {
    if (outOfScope(fact.id, resolveVerifyUrl(fact))) continue;
    try {
      const result = await verifyHtmlSource(fact);
      if (result.ok) {
        console.log(`  OK   ${fact.id} (${fact.url})`);
      } else {
        failures += 1;
        console.error(`  FAIL ${fact.id} (${fact.url}): ${result.errors.join("; ")}`);
      }
      for (const w of result.warnings) {
        warningItems.push({ id: fact.id, label: fact.id, url: fact.url, message: w });
        console.warn(`  WARN ${fact.id}: ${w}`);
      }
    } catch (err) {
      failures += 1;
      console.error(
        `  FAIL ${fact.id} (${fact.url}): ${err instanceof Error ? err.message : String(err)}`
      );
    }
    await sleep(300);
  }

  console.log("\n=== 3. Počty pracovišť v 5 specializovaných sítích ČDS (diab.cz) ===");
  for (const page of CDS_NETWORK_PAGES) {
    if (outOfScope(`cds:${page.id}`, page.url)) continue;
    try {
      const { status, body } = await fetchBoundedText(page.url, "*/*");
      if (status < 200 || status >= 300) {
        failures += 1;
        console.error(`  FAIL cds:${page.id} (${page.url}): HTTP ${status}`);
      } else {
        const liveCount = countCdsPageCards(body);
        if (liveCount === page.expectedCardCount) {
          console.log(
            `  OK   cds:${page.id}: ${liveCount} karet sedí (ověřeno ${page.verifiedAt})`
          );
        } else {
          failures += 1;
          console.error(
            `  FAIL cds:${page.id} (${page.url}): na stránce je ${liveCount} karet, v src/cds-networks-data.ts je ${page.expectedCardCount}`
          );
        }
      }
    } catch (err) {
      failures += 1;
      console.error(
        `  FAIL cds:${page.id} (${page.url}): ${err instanceof Error ? err.message : String(err)}`
      );
    }
    await sleep(300);
  }

  const warningsBody = renderVerifyWarningsIssue(warningItems);
  if (warningsBody) {
    await mkdir(path.dirname(WARNINGS_PATH), { recursive: true });
    await writeFile(WARNINGS_PATH, warningsBody);
  } else {
    await rm(WARNINGS_PATH, { force: true });
  }
  if (process.env.GITHUB_OUTPUT) {
    await appendFile(
      process.env.GITHUB_OUTPUT,
      `warnings=${warningItems.length}\nhas_warnings=${warningItems.length > 0}\n`
    );
  }

  console.log(
    `\n[verify:sources] Hotovo: ${failures} selhání, ${warningItems.length} upozornění na novější novelu či neověřený zdroj, ${skipped} mimo rozsah tohoto běhu.`
  );
  if (failures > 0) {
    process.exitCode = 1;
  }
}

if (import.meta.main) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
