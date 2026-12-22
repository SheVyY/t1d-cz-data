// Looks ahead in e-Sbírka: when the current version of a cited act has an end date, the next approved
// version is already public, so a change of a cited section is known before it takes effect.
import type { StatuteSpec } from "./legal-verify.ts";

/** Day after an ISO date, in UTC so the result never depends on the time zone. */
export function dayAfter(isoDate: string): string {
  const t = Date.parse(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(t)) throw new Error(`e-Sbírka: neplatné datum "${isoDate}"`);
  return new Date(t + 86_400_000).toISOString().slice(0, 10);
}

const SECTION_HEADING = /^§ (\d+[a-z]*)(?:\s|$)/;

/** Text of one section: from its heading to the next section heading. Null when the act lacks it. */
export function sectionText(fragments: readonly string[], section: string): string | null {
  const out: string[] = [];
  let inside = false;
  for (const raw of fragments) {
    const text = raw.replace(/\s+/g, " ").trim();
    const heading = SECTION_HEADING.exec(text);
    if (heading) inside = heading[1] === section;
    if (inside && text) out.push(text);
  }
  return out.length > 0 ? out.join("\n") : null;
}

export type UpcomingChange = { effectiveFrom: string; changed: string[]; missing: string[] };

/** Compares the cited sections and required clauses of the current and the next version. */
export function compareUpcomingVersion(
  statute: Pick<StatuteSpec, "requiredSections" | "requiredContentPatterns">,
  effectiveFrom: string,
  current: readonly string[],
  next: readonly string[]
): UpcomingChange {
  const changed: string[] = [];
  const missing: string[] = [];
  for (const section of statute.requiredSections) {
    const after = sectionText(next, section);
    if (after === null) missing.push(`§ ${section}`);
    else if (after !== sectionText(current, section)) changed.push(`§ ${section}`);
  }
  const joined = next.join("\n");
  for (const pattern of statute.requiredContentPatterns) {
    if (!new RegExp(pattern, "i").test(joined)) missing.push(`/${pattern}/i`);
  }
  return { effectiveFrom, changed, missing };
}

/** One warning line; null when the next version leaves everything we cite as it is. */
export function upcomingWarning(change: UpcomingChange): string | null {
  const parts = [
    change.changed.length > 0 ? `changes ${change.changed.join(", ")}` : "",
    change.missing.length > 0 ? `no longer contains ${change.missing.join(", ")}` : "",
  ].filter(Boolean);
  if (parts.length === 0) return null;
  return `approved version effective from ${change.effectiveFrom} ${parts.join(" and ")}; review cited clauses before that day`;
}
