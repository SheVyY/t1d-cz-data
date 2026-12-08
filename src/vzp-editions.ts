// The codebook editions the VZP reimbursement changelog knows (#229): the file each came from, the
// day it starts to apply, and whether the pipeline compared it with the edition before. Why a list:
// an edition without changelog rows reads as "no change" only if it was compared at all.
import { z } from "zod";

export const VzpEditionSchema = z.object({
  version: z.number().int().positive(),
  effective_date: z.iso.date(),
  compared: z.boolean(),
  url: z.url(),
});

/** One codebook edition as the changelog header `editions[]` lists it. */
export type VzpEdition = z.infer<typeof VzpEditionSchema>;

/** A codebook file read in this run, before we know whether it counts as compared. */
export type VzpEditionFile = Omit<VzpEdition, "compared">;

/**
 * The `editions` of an existing changelog JSON. A changelog written before the field existed has
 * none, which gives an empty list; a malformed list throws so a run never drops known editions.
 */
export function parseKnownVzpEditions(changelogJson: unknown): VzpEdition[] {
  const editions = (changelogJson as { editions?: unknown } | null)?.editions;
  return editions === undefined ? [] : z.array(VzpEditionSchema).parse(editions);
}

/**
 * Merges editions read now into the known ones: one entry per version, newest first. A fresh read
 * wins for `url` and `effective_date`; `compared` stays true once set, because a later run that
 * reads an edition only as the older file does not undo the earlier comparison.
 */
export function mergeVzpEditions(
  known: readonly VzpEdition[],
  seen: readonly VzpEdition[]
): VzpEdition[] {
  const byVersion = new Map(known.map((edition) => [edition.version, edition]));
  for (const edition of seen) {
    const compared = edition.compared || (byVersion.get(edition.version)?.compared ?? false);
    byVersion.set(edition.version, { ...edition, compared });
  }
  return [...byVersion.values()].sort((a, b) => b.version - a.version);
}

/**
 * The editions after one comparison run. `current` was just compared with `previous`. `previous`
 * counts as compared when it is the newer edition of some changelog row, because changelogs from
 * before `editions` existed keep that fact only in their rows.
 */
export function editionsAfterRun(
  known: readonly VzpEdition[],
  rows: readonly { current_version: number }[],
  run: { previous: VzpEditionFile | null; current: VzpEditionFile | null }
): VzpEdition[] {
  const newerInRows = new Set(rows.map((row) => row.current_version));
  const entry = (file: VzpEditionFile, compared: boolean): VzpEdition => ({
    version: file.version,
    effective_date: file.effective_date,
    compared,
    url: file.url,
  });
  const seen: VzpEdition[] = [];
  if (run.previous) seen.push(entry(run.previous, newerInRows.has(run.previous.version)));
  if (run.current) seen.push(entry(run.current, true));
  return mergeVzpEditions(known, seen);
}
