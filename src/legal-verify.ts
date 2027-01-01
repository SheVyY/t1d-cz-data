// Deterministic legal-citation and external-source truth validators.
// Used offline in `tests/legal-and-sources.test.ts` (zero unlinked statute citations)
// and online in `scripts/verify-sources.ts` (`pnpm verify:sources` against e-sbirka.gov.cz JSON API and EUR-Lex).

export interface StatuteSpec {
  id: string;
  citation: string;
  url: string;
  /** Optional machine-readable HTTPS URL used by `pnpm verify:sources` when `url` sits behind an anti-bot WAF (e.g. EU CELLAR for EUR-Lex). */
  verifyUrl?: string;
  eSbirkaPath: string | null;
  lastVerifiedEffectiveFrom: string;
  expectedTitlePattern: string;
  requiredSections: string[];
  requiredContentPatterns: string[];
  claimSummary: string;
}

export interface ExternalFactSpec {
  id: string;
  url: string;
  requiredContentPatterns: string[];
  claimSummary: string;
}

export interface LegalAndFactsManifest {
  version: string;
  verifiedAt: string;
  statutes: StatuteSpec[];
  externalFacts: ExternalFactSpec[];
}

export interface EsbirkaDetail {
  typZneni?: string;
  datumUcinnostiZneniOd?: string;
  /** Last day of this version; set only when a later version is already approved. */
  datumUcinnostiZneniDo?: string;
  uplnaCitace?: string;
  staleUrl?: string;
}

export interface VerificationResult {
  id: string;
  ok: boolean;
  errors: string[];
  warnings: string[];
  effectiveFrom?: string;
}

export interface VerifyWarning {
  id: string;
  label: string;
  url: string;
  message: string;
}

export interface VerifierFetchOptions {
  userAgent: string;
  allowedHosts?: ReadonlySet<string>;
  maxBytes?: number;
  timeoutMs?: number;
  maxRetries?: number;
  baseDelayMs?: number;
  fetchImpl?: typeof fetch;
  sleepImpl?: (ms: number) => Promise<void>;
  onRetry?: (info: { url: string; attempt: number; reason: string; delayMs: number }) => void;
}

/** Default HTTPS hosts allowed for live statute, GDPR, and fact verification (`pnpm verify:sources`). */
export const ALLOWED_VERIFIER_HOSTS: ReadonlySet<string> = new Set([
  "e-sbirka.gov.cz",
  "www.e-sbirka.cz",
  "eur-lex.europa.eu",
  // Official Publications Office of the EU CELLAR repository (machine-readable mirror of EUR-Lex without AWS WAF).
  "publications.europa.eu",
  "www.nzip.cz",
  "www.vzp.cz",
  "www.ikem.cz",
  "www.detskydiabetes.cz",
  "www.diab.cz",
  "sukl.gov.cz",
  "opendata.sukl.gov.cz",
  "prehledy.sukl.cz",
  // Insurer prevention fund pages (data/prevention-funds/), re-read monthly because offers change.
  "www.vozp.cz",
  "www.cpzp.cz",
  "www.ozp.cz",
  "www.zpskoda.cz",
  "www.zpmvcr.cz",
  "www.rbp213.cz",
]);

/**
 * Response cap against OOM. One page of Decree 134/1998 already has 5.2 MiB and grows with every
 * amendment, so the cap keeps room above it.
 */
export const MAX_VERIFIER_RESPONSE_BYTES = 16 * 1024 * 1024;

/** Relative path for the generated warnings issue body consumed by `verify-sources.yml`. */
export const VERIFY_WARNINGS_PATH = ".local/verify-warnings.md";

class PermanentVerifierError extends Error {}

/** Enforces HTTPS, no embedded credentials or non-default port, and the verifier host allowlist. */
export function assertVerifierUrl(
  rawUrl: string,
  allowedHosts: ReadonlySet<string> = ALLOWED_VERIFIER_HOSTS
): URL {
  const u = new URL(rawUrl);
  if (u.protocol !== "https:") {
    throw new PermanentVerifierError(`Only HTTPS allowed: ${rawUrl}`);
  }
  if (u.username || u.password || u.port) {
    throw new PermanentVerifierError(`Disallowed credentials/port: ${rawUrl}`);
  }
  if (!allowedHosts.has(u.hostname.toLowerCase())) {
    throw new PermanentVerifierError(`Host not in verifier allowlist: ${u.hostname}`);
  }
  return u;
}

/** Returns the live verification URL for a source (`verifyUrl` override when present, else `url`). */
export function resolveVerifyUrl(spec: { url: string; verifyUrl?: string }): string {
  return spec.verifyUrl ?? spec.url;
}

/** True for transient HTTP status codes worth retrying (408, 429, 5xx); 400/404 are never retried. */
export function isRetryableHttpStatus(status: number): boolean {
  return status === 408 || status === 429 || (status >= 500 && status <= 599);
}

async function cancelQuietly(
  stream: { cancel: () => Promise<unknown> } | null | undefined
): Promise<void> {
  try {
    await stream?.cancel();
  } catch {
    // Cleanup failure on an aborted or already-closed stream is non-actionable.
  }
}

const defaultSleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

async function readBoundedOnce(
  initialUrl: string,
  accept: string,
  cfg: {
    userAgent: string;
    allowedHosts: ReadonlySet<string>;
    maxBytes: number;
    timeoutMs: number;
    fetchImpl: typeof fetch;
    skipBodyOnRetryable: boolean;
  }
): Promise<{ status: number; body: string }> {
  let currentUrl = initialUrl;
  for (let hop = 0; hop <= 5; hop++) {
    assertVerifierUrl(currentUrl, cfg.allowedHosts);
    const res = await cfg.fetchImpl(currentUrl, {
      headers: { accept, "user-agent": cfg.userAgent },
      redirect: "manual",
      signal: AbortSignal.timeout(cfg.timeoutMs),
    });
    if (res.status >= 300 && res.status < 400 && res.status !== 304) {
      const loc = res.headers.get("location");
      await cancelQuietly(res.body);
      if (!loc) {
        throw new PermanentVerifierError(`Redirect without Location header for ${currentUrl}`);
      }
      currentUrl = new URL(loc, currentUrl).toString();
      continue;
    }
    if (cfg.skipBodyOnRetryable && isRetryableHttpStatus(res.status)) {
      await cancelQuietly(res.body);
      return { status: res.status, body: "" };
    }
    const reader = res.body?.getReader();
    if (!reader) return { status: res.status, body: "" };
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > cfg.maxBytes) {
        await cancelQuietly(reader);
        throw new PermanentVerifierError(
          `Response exceeded ${cfg.maxBytes} bytes for ${currentUrl}`
        );
      }
      chunks.push(value);
    }
    return { status: res.status, body: Buffer.concat(chunks).toString("utf8") };
  }
  throw new PermanentVerifierError(`Too many redirects for ${initialUrl}`);
}

/**
 * Fetches a bounded UTF-8 text response across up to 5 allowlisted HTTPS redirects, retrying
 * transient network, timeout, and 408/429/5xx errors with exponential backoff (never 400/404).
 */
export async function safeReadBoundedText(
  initialUrl: string,
  accept: string,
  options: VerifierFetchOptions
): Promise<{ status: number; body: string }> {
  const maxRetries = options.maxRetries ?? 2;
  const baseDelayMs = options.baseDelayMs ?? 500;
  const sleepImpl = options.sleepImpl ?? defaultSleep;
  const baseCfg = {
    userAgent: options.userAgent,
    allowedHosts: options.allowedHosts ?? ALLOWED_VERIFIER_HOSTS,
    maxBytes: options.maxBytes ?? MAX_VERIFIER_RESPONSE_BYTES,
    timeoutMs: options.timeoutMs ?? 20_000,
    fetchImpl: options.fetchImpl ?? fetch,
  };

  for (let attempt = 0; ; attempt++) {
    const canRetry = attempt < maxRetries;
    try {
      const result = await readBoundedOnce(initialUrl, accept, {
        ...baseCfg,
        skipBodyOnRetryable: canRetry,
      });
      if (canRetry && isRetryableHttpStatus(result.status)) {
        const delayMs = baseDelayMs * 2 ** attempt;
        options.onRetry?.({
          url: initialUrl,
          attempt: attempt + 1,
          reason: `HTTP ${result.status}`,
          delayMs,
        });
        await sleepImpl(delayMs);
        continue;
      }
      return result;
    } catch (err) {
      if (err instanceof PermanentVerifierError || !canRetry) throw err;
      const delayMs = baseDelayMs * 2 ** attempt;
      const reason = err instanceof Error ? err.message : String(err);
      options.onRetry?.({ url: initialUrl, attempt: attempt + 1, reason, delayMs });
      await sleepImpl(delayMs);
    }
  }
}

const cleanInline = (text: string): string =>
  text
    .replace(/[`\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/**
 * Deterministic Czech issue body listing statute amendment or unverified-source warnings from
 * `pnpm verify:sources`, or `null` when there are no warnings.
 */
export function renderVerifyWarningsIssue(warnings: readonly VerifyWarning[]): string | null {
  if (warnings.length === 0) return null;
  const lines = warnings.map(
    (w) =>
      `- \`${cleanInline(w.id)}\` (${cleanInline(w.label)}, ${cleanInline(w.url)}): ${cleanInline(w.message)}`
  );
  return [
    "Týdenní kontrola zákonů a externích zdrojů (`pnpm verify:sources`) prošla bez selhání, ale hlásí upozornění vyžadující kontrolu člověkem.",
    "",
    "## Nalezená upozornění",
    "",
    ...lines,
    "",
    "## Co zkontrolovat",
    "",
    "- [ ] U novelizovaného předpisu ověřit na e-Sbírce, zda se nezměnily citované paragrafy nebo zákonné limity (např. roční limity CGM/FGM v zákoně č. 288/2025 Sb.).",
    "- [ ] Aktualizovat případné změny v dokumentaci (`LEGAL.md`, `LEGAL.en.md`, `METHODOLOGY.md`, `SOURCES.md`) a zapsat nové datum `lastVerifiedEffectiveFrom` v `legal-and-facts.json`.",
    "- [ ] U upozornění na dočasný blok (HTTP 202 WAF) ověřit stránku ručně v prohlížeči.",
    "",
    "Issue se zavře samo, až příští kontrola proběhne bez upozornění.",
    "",
  ].join("\n");
}

/** Strips HTML tags (including script/style blocks) linearly without regex tag filters. */
export function stripHtml(html: string): string {
  const lower = html.toLowerCase();
  const out: string[] = [];
  let i = 0;
  let hiddenBlock: "script" | "style" | null = null;

  while (i < html.length) {
    if (hiddenBlock !== null) {
      const closeMarker = `</${hiddenBlock}`;
      const closeIdx = lower.indexOf(closeMarker, i);
      if (closeIdx < 0) break;
      const gtIdx = html.indexOf(">", closeIdx + closeMarker.length);
      if (gtIdx < 0) break;
      out.push(" ");
      i = gtIdx + 1;
      hiddenBlock = null;
      continue;
    }
    if (html[i] === "<") {
      if (lower.startsWith("<script", i) && /[\s>/]/.test(lower[i + 7] ?? "")) {
        const gtIdx = html.indexOf(">", i + 7);
        if (gtIdx < 0) break;
        i = gtIdx + 1;
        hiddenBlock = "script";
        continue;
      }
      if (lower.startsWith("<style", i) && /[\s>/]/.test(lower[i + 6] ?? "")) {
        const gtIdx = html.indexOf(">", i + 6);
        if (gtIdx < 0) break;
        i = gtIdx + 1;
        hiddenBlock = "style";
        continue;
      }
      const gtIdx = html.indexOf(">", i + 1);
      if (gtIdx < 0) break;
      out.push(" ");
      i = gtIdx + 1;
      continue;
    }
    out.push(html[i]!);
    i += 1;
  }

  return out
    .join("")
    .replace(/&nbsp;/gi, " ")
    .replace(/&sect;|&#167;|&#x0*a7;/gi, "§")
    .replace(/\s+/g, " ")
    .trim();
}

/** Replaces matched characters with spaces while preserving newlines so line numbers stay exact. */
function maskPreservingNewlines(match: string): string {
  return match.replace(/[^\r\n]/g, " ");
}

/**
 * Finds Czech statute citations (`N/YYYY Sb.`) or GDPR (`2016/679`) in Markdown/HTML prose
 * that are not wrapped in a clickable link (`[...](https://...)` or `<a href="...">...</a>`).
 */
export function findUnlinkedStatuteCitations(content: string, fileName: string): string[] {
  // Mask fenced code blocks, official Markdown/HTML links, and bare URLs while keeping exact line numbers.
  const scrubbed = content
    .replace(/```[\s\S]*?```/g, maskPreservingNewlines)
    .replace(
      /\[[^\]]*\]\(https:\/\/(?:e-sbirka\.gov\.cz|eur-lex\.europa\.eu)[^)]+\)/g,
      maskPreservingNewlines
    )
    .replace(
      /<a\b[^>]*href="https:\/\/(?:e-sbirka\.gov\.cz|eur-lex\.europa\.eu)[^"]*"[^>]*>[^<]*<\/a\s*>/gi,
      maskPreservingNewlines
    )
    .replace(
      /https:\/\/(?:e-sbirka\.gov\.cz|eur-lex\.europa\.eu)[^\s)"'<>`]+/g,
      maskPreservingNewlines
    );

  const findings: string[] = [];
  const lines = scrubbed.split(/\r?\n/);
  const citationRe = /\b(\d{1,4}\/\d{4}\s*Sb\.|2016\/679\b)/g;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    for (const m of line.matchAll(citationRe)) {
      findings.push(`${fileName}:${i + 1}: unlinked legal citation "${m[1]}"`);
    }
  }
  return findings;
}

/** Extracts all unique e-sbirka.gov.cz and EUR-Lex URLs referenced in a document. */
export function extractCitedLegalUrls(content: string): string[] {
  const urls = new Set<string>();
  for (const m of content.matchAll(
    /https:\/\/(?:e-sbirka\.gov\.cz\/sb\/\d{4}\/\d+|eur-lex\.europa\.eu\/eli\/reg\/\d{4}\/\d+\/oj)/g
  )) {
    urls.add(m[0]);
  }
  return [...urls].sort();
}

/**
 * Validates an e-sbirka.gov.cz JSON detail response and fragment texts against a StatuteSpec.
 * Fails if the act is not active (`AKTUALNI`), the official citation drifted, a cited section
 * is missing, or any required statutory figure/clause is absent; warns if a newer amendment took effect.
 */
export function validateEsbirkaResponse(
  statute: StatuteSpec,
  detail: EsbirkaDetail,
  fragmentTexts: string[]
): VerificationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (detail.typZneni !== "AKTUALNI") {
    errors.push(`expected typZneni="AKTUALNI", got "${detail.typZneni ?? "missing"}"`);
  }

  const fullCitation = detail.uplnaCitace ?? "";
  if (!new RegExp(statute.expectedTitlePattern, "i").test(fullCitation)) {
    errors.push(
      `official title "${fullCitation}" does not match /${statute.expectedTitlePattern}/i`
    );
  }

  if (
    detail.datumUcinnostiZneniOd &&
    detail.datumUcinnostiZneniOd > statute.lastVerifiedEffectiveFrom
  ) {
    warnings.push(
      `newer amendment effective from ${detail.datumUcinnostiZneniOd} (last verified ${statute.lastVerifiedEffectiveFrom}); review cited clauses`
    );
  }

  // An older version than the recorded one means the record is wrong: nobody can have read a text that
  // e-Sbírka does not have. This passed silently for 372/2011 until 22. 12. 2026.
  if (
    detail.datumUcinnostiZneniOd &&
    detail.datumUcinnostiZneniOd < statute.lastVerifiedEffectiveFrom
  ) {
    errors.push(
      `recorded version ${statute.lastVerifiedEffectiveFrom} does not exist in e-sbirka (current one is effective from ${detail.datumUcinnostiZneniOd}); fix lastVerifiedEffectiveFrom`
    );
  }

  const joined = fragmentTexts.join("\n");
  for (const sec of statute.requiredSections) {
    const headingFound = fragmentTexts.some((t) => t === `§ ${sec}` || t.startsWith(`§ ${sec} `));
    if (!headingFound) {
      errors.push(`cited section "§ ${sec}" not found in current e-sbirka fragments`);
    }
  }

  for (const pattern of statute.requiredContentPatterns) {
    if (!new RegExp(pattern, "i").test(joined)) {
      errors.push(`required statutory clause /${pattern}/i not found in current text`);
    }
  }

  return {
    id: statute.id,
    ok: errors.length === 0,
    errors,
    warnings,
    effectiveFrom: detail.datumUcinnostiZneniOd,
  };
}

/**
 * Validates a fetched HTML/text page against an ExternalFactSpec or EUR-Lex statute.
 * Catches soft-404 pages and homepage redirects that return HTTP 200 without the cited content.
 */
export function validateHtmlContentClaim(
  spec: { id: string; requiredContentPatterns: string[] },
  status: number,
  body: string
): VerificationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (status === 202 && body.trim().length === 0) {
    warnings.push(
      "HTTP 202 empty anti-bot WAF challenge; content could not be inspected in this run"
    );
    return { id: spec.id, ok: true, errors, warnings };
  }
  if (status < 200 || status >= 300) {
    errors.push(`HTTP ${status} (expected 2xx)`);
  } else {
    for (const pattern of spec.requiredContentPatterns) {
      if (!new RegExp(pattern, "i").test(body)) {
        errors.push(`expected content pattern /${pattern}/i missing from live page`);
      }
    }
  }
  return { id: spec.id, ok: errors.length === 0, errors, warnings };
}
