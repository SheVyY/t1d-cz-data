// Finds upstream files the catalogue does not know yet: a new yearly archive, a split live file,
// a new `Archiv/` folder. Why: every January ÚZIS moves a year into a new file and nothing else
// announces it. Years are never listed here, so 2027, 2028 and later are found the same way.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { LAG_DAYS, waitingRefreshes } from "./refresh-lag.ts";
import { archiveIds } from "./source-family.ts";

/** Paths for the watch issue body and stale-mode handoff state, relative to repository root. */
export const WATCH_PATHS = {
  markdown: path.join(".local", "source-watch.md"),
  state: path.join(".local", "source-watch-state.json"),
} as const;

const LISTING_HOST = "datanzis.uzis.gov.cz";
const ARCHIVE_FOLDER = "Archiv/";

// Files that are never a dataset: per-file metadata, and the monthly snapshots NR-01-06 keeps of
// its provider register (only a few are catalogued, to place providers that left the register).
const IGNORED = [/-metadata\.json$/, /-\d{4}-\d{2}\.csv(?:\.gz)?$/];

/** `.github/archive-watch.json`: upstream files we know about and chose not to use. */
export const ArchiveWatchSchema = z.object({
  notUsed: z.array(z.object({ url: z.url().startsWith("https://"), why: z.string().min(1) })),
});

/** File and folder links of an Apache directory listing, without sort links and parent paths. */
export function parseListing(html: string): { files: string[]; folders: string[] } {
  const files: string[] = [];
  const folders: string[] = [];
  for (const [, href] of html.matchAll(/<a\s[^>]*href="([^"]+)"/gi)) {
    if (/^[?/]|:|\.\./.test(href!)) continue;
    const name = decodeURIComponent(href!.replace(/&amp;/g, "&"));
    (name.endsWith("/") ? folders : files).push(name);
  }
  return { files, folders };
}

/**
 * Dataset folders to list: the folder of every catalogue address on the ÚZIS data portal, with
 * archive addresses mapped to their register folder. Sorted, without duplicates.
 */
export function listingFolders(urls: readonly string[]): string[] {
  const folders = new Set<string>();
  for (const url of urls) {
    const u = new URL(url);
    if (u.hostname !== LISTING_HOST) continue;
    const folder = new URL(".", u).href;
    folders.add(folder.endsWith(`/${ARCHIVE_FOLDER}`) ? new URL("..", folder).href : folder);
  }
  return [...folders].sort();
}

/** Listed file addresses that are neither catalogued, known as unused, nor ignored by name. */
export function unknownFiles(
  listed: readonly string[],
  catalogueUrls: readonly string[],
  notUsed: readonly string[]
): string[] {
  const known = new Set([...catalogueUrls, ...notUsed]);
  return listed.filter((url) => !known.has(url) && !IGNORED.some((re) => re.test(url))).sort();
}

/**
 * The year whose closing VZP catalogue snapshot (`vzp-pzt-YYYY`) is still missing, or null.
 * Why: comparing devices across years needs the last VZP version of each finished year.
 */
export function missingVzpYear(ids: readonly string[], today: Date): number | null {
  const needed = today.getUTCFullYear() - 1;
  const newest = archiveIds(ids, "vzp-pzt").at(-1);
  const newestYear = newest ? Number(newest.slice(-4)) : 0;
  return newestYear < needed ? needed : null;
}

/** What the watch found, in the order the issue shows it. */
export type WatchFindings = {
  problems: readonly string[];
  /** Newer upstream files held back by a deferred refresh for more than `LAG_DAYS` days. */
  waiting: readonly string[];
  overdue: readonly string[];
  revised: readonly string[];
  unknown: readonly string[];
  vzpYear: number | null;
  /** Why `waiting` waits: a source that does not answer, or the run from a Czech network (`pnpm ops:cz`). */
  waitingFor?: "source" | "czech-run";
};

/** Czech issue body with a checklist, or null when there is nothing to do. */
export function renderWatchIssue(f: WatchFindings): string | null {
  const parts: string[] = [];
  if (f.problems.length > 0) {
    parts.push(
      "## Zdroj neodpovídá",
      f.problems.map((p) => `- ${p}`).join("\n"),
      "Data z těchto zdrojů se dnes neověřila. Ostatní zdroje se zkontrolovaly normálně.\n\n- [ ] Otevřít adresu v prohlížeči. Pokud se soubor přesunul, opravit `url` v `sources.json`."
    );
  }
  if (f.waiting.length > 0) {
    parts.push(
      `## Nová data čekají déle než ${LAG_DAYS} dní`,
      f.waiting.map((line) => `- ${line}`).join("\n"),
      f.waitingFor === "czech-run"
        ? "Data ÚZIS jdou stáhnout jen z české sítě, proto data přepočítá běh `pnpm ops:cz` na počítači v Česku.\n\n- [ ] Sloučit otevřené datové PR, nebo spustit `pnpm ops:cz`."
        : "Obnova dat čeká, dokud neodpoví zdroje z části Zdroj neodpovídá.\n\n- [ ] Až odpoví, spustit na počítači v Česku `pnpm ops:cz`.\n- [ ] Pokud výpadek trvá, kontaktovat správce zdroje, který neodpovídá."
    );
  }
  if (f.overdue.length > 0) {
    parts.push(
      "## Zdroj nevyšel v obvyklém termínu",
      f.overdue.map((line) => `- ${line}`).join("\n"),
      [
        "- [ ] Otevřít stránku zdroje. Pokud se soubor přesunul, opravit `url` v `sources.json`.",
        "- [ ] Pokud zdroj jen vydání vynechal, není co dělat. Úkol se zavře sám, až nový soubor vyjde.",
      ].join("\n")
    );
  }
  if (f.revised.length > 0) {
    parts.push(
      "## Zmrazený archiv se změnil",
      f.revised.map((id) => `- \`${id}\``).join("\n"),
      [
        "Archiv za uzavřené roky se u zdroje změnil. Tabulky zůstávají ze staré verze, dokud změnu neschválí člověk.",
        "",
        "- [ ] Stáhnout nový soubor a porovnat ho se starým.",
        "- [ ] Pokud jde o opravu u zdroje, zapsat nový `sha256` do `sources.json`. Další obnova dat archiv stáhne a tabulky přepočítá.",
      ].join("\n")
    );
  }
  if (f.unknown.length > 0) {
    parts.push(
      "## Nové soubory u zdrojů",
      f.unknown.map((u) => `- ${u}`).join("\n"),
      [
        "- [ ] Roční archiv: přidat do `sources.json` jako `<id registru>-RRRR` s `fetchPolicy: immutable`. Build ho pak najde sám.",
        "- [ ] Doplnit ho do `sourceIds` tabulek v `src/schemas-*.ts`. Které to jsou, ukáže `node --test tests/pipeline/source-family.test.ts`.",
        "- [ ] Soubor, který nepoužijeme, zapsat s důvodem do `.github/archive-watch.json`.",
      ].join("\n")
    );
  }
  if (f.vzpYear !== null) {
    parts.push(
      "## Číselník VZP",
      `- [ ] Přidat poslední verzi číselníku za rok ${f.vzpYear} jako \`vzp-pzt-${f.vzpYear}\` (\`fetchPolicy: immutable\`).`
    );
  }
  if (parts.length === 0) return null;
  return `Denní kontrola zdrojů našla něco, co potřebuje člověka.\n\n${parts.join("\n\n")}\n`;
}

/** Saved watch inputs written by `probe-sources.ts` in `stale` mode so `check-reuse.ts` can add `waiting` on fallback. */
export const StaleWatchStateSchema = z.object({
  findings: z.object({
    problems: z.array(z.string()),
    overdue: z.array(z.string()),
    revised: z.array(z.string()),
    unknown: z.array(z.string()),
    vzpYear: z.number().int().nullable(),
  }),
  pending: z.array(
    z.object({
      key: z.string().min(1),
      upstream: z.string().nullable(),
      have: z.string().nullable(),
    })
  ),
});

export type StaleWatchState = z.infer<typeof StaleWatchStateSchema>;

/** Saves validated watch findings and pending changes so `check-reuse.ts` can finalize `source-watch.md` when `ready=false`. */
export async function writeStaleWatchState(root: string, state: StaleWatchState): Promise<void> {
  const file = path.join(root, WATCH_PATHS.state);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, `${JSON.stringify(StaleWatchStateSchema.parse(state), null, 2)}\n`);
}

/**
 * Updates `.local/source-watch.md` with overdue `waiting` lines when `stale` mode falls back to
 * waiting (`ready=false`). Missing or invalid state is ignored so `check-reuse.ts` never fails.
 */
export async function applyStaleFallbackWatch(o: {
  root: string;
  now?: Date;
}): Promise<{ updated: boolean; hasWatch: boolean }> {
  const statePath = path.join(o.root, WATCH_PATHS.state);
  let raw: unknown;
  try {
    raw = JSON.parse(await readFile(statePath, "utf8")) as unknown;
  } catch {
    return { updated: false, hasWatch: false };
  }
  const parsed = StaleWatchStateSchema.safeParse(raw);
  if (!parsed.success) return { updated: false, hasWatch: false };
  const { findings, pending } = parsed.data;
  const waiting = waitingRefreshes({
    mode: "stale",
    reuseReady: false,
    pending,
    now: o.now ?? new Date(),
  });
  if (waiting.length === 0) {
    return { updated: false, hasWatch: renderWatchIssue({ ...findings, waiting: [] }) !== null };
  }
  const issue = renderWatchIssue({ ...findings, waiting })!;
  const mdPath = path.join(o.root, WATCH_PATHS.markdown);
  await mkdir(path.dirname(mdPath), { recursive: true });
  await writeFile(mdPath, issue);
  return { updated: true, hasWatch: true };
}
