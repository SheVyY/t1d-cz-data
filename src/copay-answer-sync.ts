// The CGM copay sentence at the top of the devices page is written into the HTML from the VZP
// catalog, so the first paint already holds the full answer and the page below it does not move
// when app.js renders the same sentence again. `pnpm sync:docs` keeps it in step with the data.
import { cgmCopayAnswer, summarizeCgmAnnualCopay } from "../docs/cgm-copay-summary.mjs";
import type { VzpDeviceRow } from "../docs/explorer-logic.mjs";
import type { PageLang } from "./meta-date-sync.ts";

// The slot is a <div> holding two paragraphs, so the answer and the figures each stay short (#116).
const ANSWER_RE = /(<div\b[^>]*\bdata-cgm-copay-answer\b[^>]*>)([\s\S]*?)(<\/div\s*>)/;

const escapeHtml = (text: string): string =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * Formatter line breaks folded away, so a prettier-wrapped copy compares equal to a fresh one.
 * Only ASCII whitespace: the no-break space inside Czech numbers ("1 012") must survive.
 */
const canonical = (html: string): string =>
  html
    .replace(/[ \t\r\n]+/g, " ")
    .replace(/ >/g, ">")
    .replace(/> </g, "><")
    // Space at the start or end of a paragraph does not render.
    .replace(/<p> /g, "<p>")
    .replace(/ <\/p>/g, "</p>")
    .trim();

/**
 * The same markup `renderCgmCopayAnswer` (docs/coverage-view.mjs) builds in the browser: the bold
 * lead in one paragraph, the figures and the calculator link in the next. Null when the catalog
 * has no covered sensor.
 */
export function copayAnswerHtml(rows: readonly VzpDeviceRow[], lang: PageLang): string | null {
  const a = cgmCopayAnswer(summarizeCgmAnnualCopay(rows), lang);
  if (!a) return null;
  const [lead, body, before, link, after] = [a.lead, a.body, a.before, a.link, a.after].map(
    escapeHtml
  );
  return `<p><strong>${lead}</strong></p><p>${body} ${before}<a href="#cgm-kalkulacka">${link}</a>${after}</p>`;
}

/** The copay answer inside `div[data-cgm-copay-answer]`, if the page has one; else the page as is. */
export function readCopayAnswer(html: string): string | null {
  const m = ANSWER_RE.exec(html);
  return m ? canonical(m[2] ?? "") : null;
}

/**
 * Writes the answer computed from `rows` into the page. Pages without the slot, an empty catalog
 * (the static fallback stays) and an answer that already matches come back unchanged.
 */
export function syncCopayAnswer(
  html: string,
  rows: readonly VzpDeviceRow[],
  lang: PageLang
): string {
  const current = readCopayAnswer(html);
  const next = current === null ? null : copayAnswerHtml(rows, lang);
  if (next === null || current === canonical(next)) return html;
  return html.replace(ANSWER_RE, (_m, open: string, _inner, close: string) => {
    return `${open}${next}${close}`;
  });
}
