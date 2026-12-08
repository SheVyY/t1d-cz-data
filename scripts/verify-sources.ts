// Live content truth verifier for all cited Czech laws (via official e-sbirka.cz JSON API),
// EU GDPR (EUR-Lex), and external clinical/institutional fact sources in legal-and-facts.json.
// Usage: `pnpm verify:sources` (on-demand or scheduled; polite 300ms spacing per request).
import { readFile } from "node:fs/promises";
import path from "node:path";
import { CDS_NETWORK_PAGES, countCdsPageCards } from "../src/cds-networks.ts";
import {
  stripHtml,
  validateEsbirkaResponse,
  validateHtmlContentClaim,
  type EsbirkaDetail,
  type LegalAndFactsManifest,
  type StatuteSpec,
} from "../src/legal-verify.ts";
import { USER_AGENT } from "../src/safe-fetch.ts";

const ROOT = process.cwd();
const MANIFEST_PATH = path.join(ROOT, "legal-and-facts.json");
const ESBIRKA_API_BASE = "https://www.e-sbirka.cz/sbr-cache/dokumenty-sbirky/";
const MAX_RESPONSE_BYTES = 5 * 1024 * 1024; // 5 MiB cap against OOM / giant upstream payloads
const ALLOWED_VERIFIER_HOSTS = new Set([
  "www.e-sbirka.cz",
  "e-sbirka.gov.cz",
  "www.e-sbirka.gov.cz",
  "eur-lex.europa.eu",
  "www.nzip.cz",
  "www.vzp.cz",
  "www.ikem.cz",
  "www.detskydiabetes.cz",
  "www.diab.cz",
  "sukl.gov.cz",
  "opendata.sukl.gov.cz",
  // Insurer prevention fund pages (data/prevention-funds/), re-read monthly because offers change.
  "www.vozp.cz",
  "www.cpzp.cz",
  "www.ozp.cz",
  "www.zpskoda.cz",
  "www.zpmvcr.cz",
  "www.rbp213.cz",
]);

async function sleep(ms: number) {
  await new Promise((r) => setTimeout(r, ms));
}

function assertVerifierUrl(rawUrl: string): URL {
  const u = new URL(rawUrl);
  if (u.protocol !== "https:") throw new Error(`Only HTTPS allowed: ${rawUrl}`);
  if (u.username || u.password || u.port) throw new Error(`Disallowed credentials/port: ${rawUrl}`);
  if (!ALLOWED_VERIFIER_HOSTS.has(u.hostname.toLowerCase())) {
    throw new Error(`Host not in verifier allowlist: ${u.hostname}`);
  }
  return u;
}

async function safeReadBoundedText(
  initialUrl: string,
  accept: string
): Promise<{ status: number; body: string }> {
  let currentUrl = initialUrl;
  for (let hop = 0; hop <= 5; hop++) {
    assertVerifierUrl(currentUrl);
    const res = await fetch(currentUrl, {
      headers: { accept, "user-agent": USER_AGENT },
      redirect: "manual",
      signal: AbortSignal.timeout(20_000),
    });
    if (res.status >= 300 && res.status < 400 && res.status !== 304) {
      const loc = res.headers.get("location");
      await res.body?.cancel().catch(() => {});
      if (!loc) throw new Error(`Redirect without Location header for ${currentUrl}`);
      currentUrl = new URL(loc, currentUrl).toString();
      continue;
    }
    const reader = res.body?.getReader();
    if (!reader) return { status: res.status, body: "" };
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_RESPONSE_BYTES) {
        await reader.cancel().catch(() => {});
        throw new Error(`Response exceeded ${MAX_RESPONSE_BYTES} bytes for ${currentUrl}`);
      }
      chunks.push(value);
    }
    return { status: res.status, body: Buffer.concat(chunks).toString("utf8") };
  }
  throw new Error(`Too many redirects for ${initialUrl}`);
}

async function fetchJson<T>(url: string): Promise<T> {
  const { status, body } = await safeReadBoundedText(url, "application/json");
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
  requiredContentPatterns: string[];
}) {
  const { status, body } = await safeReadBoundedText(spec.url, "*/*");
  return validateHtmlContentClaim(spec, status, body);
}

async function main() {
  const manifest = JSON.parse(await readFile(MANIFEST_PATH, "utf8")) as LegalAndFactsManifest;
  console.log(
    `[verify:sources] Ověřuji ${manifest.statutes.length} právních předpisů a ${manifest.externalFacts.length} externích faktických zdrojů…\n`
  );

  let failures = 0;
  let warnings = 0;

  console.log("=== 1. Právní předpisy (e-sbirka.cz JSON API & EUR-Lex) ===");
  for (const statute of manifest.statutes) {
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
        warnings += 1;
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
    try {
      const result = await verifyHtmlSource(fact);
      if (result.ok) {
        console.log(`  OK   ${fact.id} (${fact.url})`);
      } else {
        failures += 1;
        console.error(`  FAIL ${fact.id} (${fact.url}): ${result.errors.join("; ")}`);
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
    try {
      const { status, body } = await safeReadBoundedText(page.url, "*/*");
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

  console.log(
    `\n[verify:sources] Hotovo: ${failures} selhání, ${warnings} upozornění na novější novelu.`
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
