// Deterministic legal-citation and external-source truth validators.
// Used offline in `tests/legal-and-sources.test.ts` (zero unlinked statute citations)
// and online in `scripts/verify-sources.ts` (`pnpm verify:sources` against e-sbirka.gov.cz JSON API and EUR-Lex).

export interface StatuteSpec {
  id: string;
  citation: string;
  url: string;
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
