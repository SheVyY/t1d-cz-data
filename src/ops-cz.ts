// Pure parts of the run from a Czech network (`pnpm ops:cz`), so scripts/ops-cz.ts only runs commands.
// Why the run exists: ÚZIS answers only Czech networks (cz-only-hosts.ts), so GitHub cannot rebuild
// the data. Any computer in Czechia with node, pnpm, git and gh runs the same command.
import { z } from "zod";

/** Repository variable with the last finished run; the watchdog reads it to see the monthly refresh. */
export const OPS_STATE_VAR = "CZ_RUN_STATE";
/** The one issue this run opens, rewrites and closes. */
export const OPS_ISSUE_TITLE = "[ops:cz]: Běh z české sítě potřebuje člověka";
/** Marks a commit as written by the run, so a branch with a person's commit is never overwritten. */
export const OPS_TRAILER = "Automated-By: pnpm ops:cz";

/**
 * Files a refresh may change. The same list refresh-data.yml uploads and stages, so a data PR from
 * Czechia holds exactly what one from GitHub would (tests/pipeline/workflow-schedule.test.ts).
 */
export const REFRESH_OUTPUTS: readonly string[] = [
  "data/",
  "reports/",
  "visualizations/svg/",
  "visualizations/en/",
  "visualizations/data/",
  "visualizations/README.md",
  "README.md",
  "README.en.md",
  "SOURCES.md",
  "METHODOLOGY.md",
  "LEGAL.md",
  "LEGAL.en.md",
  "GLOSSARY.md",
  "GLOSSARY.en.md",
  "DATA_CARD.md",
  "DATA_CARD.en.md",
  "DATA_CHANGELOG.md",
  "CHANGELOG.md",
  "AGENTS.md",
  "CONTRIBUTING.md",
  "CONTRIBUTING.en.md",
  ".zenodo.json",
  "CITATION.cff",
  "docs/README.md",
  "docs/index.html",
  "docs/pomucky.html",
  "docs/okresy.html",
  "docs/metodika.html",
  "docs/og.png",
  "docs/en/index.html",
  "docs/en/devices.html",
  "docs/en/districts.html",
  "docs/en/methodology.html",
  "docs/en/og.png",
  "docs/pro-lekare.md",
  "docs/en/for-clinicians.md",
  "docs/pro-novinare.md",
  "docs/en/for-journalists.md",
  "docs/llms.txt",
  "docs/vzp-feed.xml",
  "docs/catalog-previews.json",
  "docs/mobile-shell.mjs",
];

const MONTH = /^\d{4}-\d{2}$/;

/** What the variable holds. No machine name: collaborators can read it, so `runner` is a chosen label. */
export const RunStateSchema = z
  .object({
    lastRun: z.iso.datetime(),
    lastFull: z.string().regex(MONTH).nullable(),
    runner: z.string().min(1).max(40),
  })
  .strict();
export type RunState = z.infer<typeof RunStateSchema>;

/** The stored state, or null when it is missing or unreadable: then the next run is a full one. */
export function parseRunState(text: string | undefined): RunState | null {
  try {
    const parsed = RunStateSchema.safeParse(JSON.parse(text ?? ""));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** UTC month, the same calendar the watchdog and the monthly cron use. */
export const monthOf = (d: Date): string => d.toISOString().slice(0, 7);

/** A full refresh is due once per calendar month, as the monthly cron on GitHub used to do it. */
export function needsFullRun(prev: RunState | null, now: Date): boolean {
  return prev?.lastFull !== monthOf(now);
}

/** State after a run that finished. The month counts only when a full refresh actually rebuilt the data. */
export function nextRunState(
  prev: RunState | null,
  o: { now: Date; full: boolean; refreshed: boolean; runner: string }
): RunState {
  return {
    lastRun: o.now.toISOString(),
    lastFull: o.full && o.refreshed ? monthOf(o.now) : (prev?.lastFull ?? null),
    runner: o.runner.slice(0, 40) || "local",
  };
}

/** `key=value` lines as the probe and the summary write them for GitHub. */
export function parseOutputs(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.split("\n")) {
    const eq = line.indexOf("=");
    if (eq > 0) out[line.slice(0, eq)] = line.slice(eq + 1).trim();
  }
  return out;
}

/** A new branch per run, to the minute; `-cz` tells it apart from a branch opened on GitHub. */
export const branchFor = (now: Date): string =>
  `data/refresh-${now.toISOString().slice(0, 16).replace("T", "-").replace(":", "")}-cz`;

/** The run may overwrite an open data branch only if it wrote every commit on it. */
export function canReplace(messages: readonly string[]): boolean {
  return messages.length > 0 && messages.every((m) => m.includes(OPS_TRAILER));
}

/** Data PR text: the refresh summary, plus the drifted numbers when hand-written text needs an edit. */
export function prBody(summary: string, drift: string | null): string {
  const base =
    summary.trim() ||
    "Aktualizace ze zdrojů ÚZIS, ČSÚ, VZP a SÚKL z české sítě. Prošly kontroly dat, schémat, ochrany malých buněk, typů a formátování.";
  if (drift === null) return base;
  const lines = drift
    .split("\n")
    .filter((l) => /✖|AssertionError|drift|expected|actual/.test(l))
    .map((l) => l.replaceAll("`", "").replaceAll("~~~~", "----"))
    .slice(0, 30);
  return [
    base,
    "## Ručně psaná čísla",
    "Otevřeno jako **koncept (Draft)**, protože se změnila čísla uvedená v ručně psaných textech:",
    `~~~~text\n${lines.join("\n")}\n~~~~`,
    "Po úpravě textů a úspěšném `pnpm validate` lze PR označit jako připravený ke sloučení.",
  ].join("\n\n");
}

/** What needs a person after a run. */
export type OpsFindings = {
  /** The step that failed and the end of its output. */
  failure?: { step: string; tail: string } | null;
  /** The probe's issue text for the Czech-only hosts. */
  watch?: string | null;
  /** FAIL lines of the fact check for the Czech-only hosts, and its warnings text. */
  verify?: { failures: readonly string[]; warnings: string | null } | null;
  /** An open data branch with a person's commit, left as it was. */
  keptBranch?: string | null;
};

/** Czech issue body, or null when the run needs nobody. */
export function renderOpsIssue(f: OpsFindings): string | null {
  const parts: string[] = [];
  if (f.failure) {
    parts.push(
      `## Běh selhal: ${f.failure.step}`,
      `~~~~text\n${f.failure.tail.replaceAll("~~~~", "----")}\n~~~~`,
      "- [ ] Opravit příčinu a spustit `pnpm ops:cz` znovu."
    );
  }
  if (f.keptBranch) {
    parts.push(
      "## Datové PR má ruční úpravy",
      `Větev \`${f.keptBranch}\` má commit od člověka, proto ji běh nepřepsal. Nová data čekají.`,
      "- [ ] PR sloučit nebo zavřít, další běh pak otevře nové."
    );
  }
  if (f.verify && (f.verify.failures.length > 0 || f.verify.warnings)) {
    parts.push("## Ověření zdrojů ÚZIS");
    if (f.verify.failures.length > 0) {
      parts.push(
        f.verify.failures.map((l) => `- ${l}`).join("\n"),
        "- [ ] Otevřít adresu v prohlížeči. Když se stránka změnila, opravit `legal-and-facts.json`."
      );
    }
    if (f.verify.warnings) parts.push(f.verify.warnings.trim());
  }
  if (f.watch) parts.push(f.watch.trim());
  if (parts.length === 0) return null;
  return [
    "Běh `pnpm ops:cz` z české sítě našel něco, co potřebuje člověka. Stránky dál ukazují poslední ověřená data.",
    ...parts,
    "Issue se zavře samo po dalším běhu, který nic nenajde.",
  ].join("\n\n");
}
