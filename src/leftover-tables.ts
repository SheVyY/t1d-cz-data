// A table that comes out empty is not written, so the file of the last build would stay and be
// published as current. This finds such files, whatever the reason the table came out empty.
import { stat } from "node:fs/promises";
import path from "node:path";
import { DATASET_SCHEMAS } from "./schemas.ts";

/** Names of tables whose file in `dir` was last written before `since` (ms). Missing files are fine. */
export async function leftoverTables(
  dir: string,
  tables: readonly string[],
  since: number
): Promise<string[]> {
  const written = await Promise.all(
    tables.map((t) =>
      stat(path.join(dir, `${t}.json`)).then(
        (s) => s.mtimeMs,
        (err: NodeJS.ErrnoException) => {
          if (err.code === "ENOENT") return null;
          throw err;
        }
      )
    )
  );
  return tables.filter((_, i) => written[i] !== null && written[i]! < since);
}

/** Stops the build that would otherwise pass old tables on as current. */
export async function assertNoLeftovers(dir: string, since: number): Promise<void> {
  // The change log of VZP editions is written by the next step, `diff-vzp`.
  const built = DATASET_SCHEMAS.map((d) => d.name).filter(
    (n) => n !== "vzp-reimbursement-changelog"
  );
  const leftover = await leftoverTables(dir, built, since);
  if (leftover.length === 0) return;
  throw new Error(
    `Tyto tabulky teď vyšly prázdné a na disku zůstala stará verze: ${leftover.join(", ")}. ` +
      "Nejspíš chybí zdroj nebo jeho nový rok (třeba populace ČSÚ k novému roku registru)."
  );
}
