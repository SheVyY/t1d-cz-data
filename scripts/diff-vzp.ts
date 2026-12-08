// Generates monthly VZP Group 05 diff outputs (`data/processed/vzp-monthly-diff.json`,
// `reports/vzp-monthly-diff.md`, and `docs/vzp-feed.xml`) for watching CGM sensors,
// transmitters, insulin pumps, and consumables in `docs/pomucky.html`.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { DeviceCategory } from "../src/classify.ts";
import { assertMinimumRows, ProvenanceSchema, RawManifestSchema } from "../src/contracts.ts";
import { toCsv } from "../src/csv.ts";
import { readManifestIfExists, sha256File } from "../src/safe-fetch.ts";
import {
  backfillChangelogPrescribingMeta,
  buildVzpChangelogRows,
  mergeVzpChangelogRows,
  parseVzpChangelogCsv,
  VZP_CHANGELOG_HEADERS,
  type VzpChangelogRow,
} from "../src/vzp-changelog.ts";
import {
  diffVzpCatalogues,
  findUnmappedWatchedManufacturers,
  renderVzpAtomFeed,
  renderVzpDiffMarkdown,
  WATCHED_DIABETES_CATEGORIES,
  WATCHED_ECOSYSTEM_CATEGORIES,
} from "../src/vzp-diff.ts";
import { editionsAfterRun, parseKnownVzpEditions } from "../src/vzp-editions.ts";
import { extractVzpVersion, parseVzpDiabetesXlsx, readVzpEditionDate } from "../src/vzp.ts";

const ROOT = process.cwd();
const RAW_DIR = path.join(ROOT, ".local", "raw");
const OUT_DIR = path.join(ROOT, "data", "processed");
const CHANGELOG_CSV_PATH = path.join(OUT_DIR, "vzp-reimbursement-changelog.csv");
const CHANGELOG_JSON_PATH = path.join(OUT_DIR, "vzp-reimbursement-changelog.json");
const REPORT_PATH = path.join(ROOT, "reports", "vzp-monthly-diff.md");
const ATOM_FEED_PATH = path.join(ROOT, "docs", "vzp-feed.xml");

const ALL_DIABETIC_CATEGORIES: readonly DeviceCategory[] = [
  "cgm_sensor",
  "cgm_transmitter_receiver",
  "cgm_signal_code",
  "insulin_pump",
  "pump_consumables",
  "test_strips",
  "glucometer",
  "pens_needles_lancets",
  "other_diabetes",
];

async function main() {
  await mkdir(OUT_DIR, { recursive: true });
  await mkdir(path.dirname(REPORT_PATH), { recursive: true });
  await mkdir(path.dirname(ATOM_FEED_PATH), { recursive: true });

  const rawManifestJson = await readManifestIfExists<unknown>(path.join(RAW_DIR, "manifest.json"));
  if (!rawManifestJson) {
    throw new Error("Chybí .local/raw/manifest.json. Spusťte nejdříve `pnpm fetch:sources`.");
  }
  const rawManifest = RawManifestSchema.parse(rawManifestJson);

  const prevPath = path.join(RAW_DIR, "vzp-pzt-prev.xlsx");
  const currPath = path.join(RAW_DIR, "vzp-pzt-poukaz.xlsx");
  for (const [id, filePath] of [
    ["vzp-pzt-prev", prevPath],
    ["vzp-pzt-poukaz", currPath],
  ] as const) {
    const expected = rawManifest.files[id]?.sha256;
    if (expected) {
      const actual = await sha256File(filePath);
      if (actual !== expected) {
        throw new Error(
          `SHA-256 neshoda vstupu ${id} (${path.basename(filePath)}): manifest očekává ${expected}, na disku je ${actual}.`
        );
      }
    }
  }

  const prevRows = await parseVzpDiabetesXlsx(prevPath);
  const currRows = await parseVzpDiabetesXlsx(currPath);
  assertMinimumRows(prevRows.length, 100, "VZP skupina 05 (předchozí měsíc)");
  assertMinimumRows(currRows.length, 100, "VZP skupina 05 (aktuální měsíc)");

  const diff = diffVzpCatalogues(prevRows, currRows, WATCHED_DIABETES_CATEGORIES);
  const allDiff = diffVzpCatalogues(prevRows, currRows, ALL_DIABETIC_CATEGORIES);

  // Prefer SOURCE_DATE_EPOCH, then provenance.json generatedAt, so repeated runs stay deterministic (#141).
  let generatedAt: string;
  if (process.env.SOURCE_DATE_EPOCH && /^\d+$/.test(process.env.SOURCE_DATE_EPOCH.trim())) {
    generatedAt = new Date(Number(process.env.SOURCE_DATE_EPOCH.trim()) * 1000).toISOString();
  } else {
    try {
      const prov = ProvenanceSchema.parse(
        JSON.parse(await readFile(path.join(OUT_DIR, "provenance.json"), "utf8"))
      );
      generatedAt = prov.generatedAt;
    } catch {
      generatedAt = new Date().toISOString();
    }
  }
  const previousUrl = rawManifest.files["vzp-pzt-prev"]?.finalUrl ?? "";
  const currentUrl = rawManifest.files["vzp-pzt-poukaz"]?.finalUrl ?? "";
  const previousVersion = extractVzpVersion(previousUrl);
  const currentVersion = extractVzpVersion(currentUrl);

  const unmappedVyr = findUnmappedWatchedManufacturers(currRows, WATCHED_ECOSYSTEM_CATEGORIES);

  const payload = {
    generatedAt,
    previous: {
      version: previousVersion,
      url: previousUrl,
      sha256: rawManifest.files["vzp-pzt-prev"]?.sha256 ?? null,
    },
    current: {
      version: currentVersion,
      url: currentUrl,
      sha256: rawManifest.files["vzp-pzt-poukaz"]?.sha256 ?? null,
    },
    allDiabeticGroup05Counts: allDiff.counts,
    unmappedManufacturers: unmappedVyr,
    ...diff,
  };

  await writeFile(
    path.join(OUT_DIR, "vzp-monthly-diff.json"),
    `${JSON.stringify(payload, null, 2)}\n`
  );

  // Append/update the cumulative idempotent VZP reimbursement changelog (#36).
  let existingChangelog: VzpChangelogRow[] = [];
  try {
    existingChangelog = parseVzpChangelogCsv(await readFile(CHANGELOG_CSV_PATH, "utf8"));
  } catch {
    existingChangelog = [];
  }
  // Only a missing file starts the edition list empty; a broken one must stop the run (#229).
  const knownEditions = parseKnownVzpEditions(
    await readFile(CHANGELOG_JSON_PATH, "utf8").then(JSON.parse, (err: NodeJS.ErrnoException) => {
      if (err.code === "ENOENT") return {};
      throw err;
    })
  );
  const incomingChangelog = buildVzpChangelogRows(diff, { previousVersion, currentVersion });
  const mergedChangelog = backfillChangelogPrescribingMeta(
    mergeVzpChangelogRows(existingChangelog, incomingChangelog, {
      previousVersion,
      currentVersion,
    }),
    currRows
  );
  await writeFile(CHANGELOG_CSV_PATH, toCsv([...VZP_CHANGELOG_HEADERS], mergedChangelog));
  const editionFile = async (version: number | null, url: string, filePath: string) =>
    version === null || !url
      ? null
      : { version, effective_date: await readVzpEditionDate(filePath), url };
  const editions = editionsAfterRun(knownEditions, mergedChangelog, {
    previous: await editionFile(previousVersion, previousUrl, prevPath),
    current: await editionFile(currentVersion, currentUrl, currPath),
  });
  await writeFile(
    CHANGELOG_JSON_PATH,
    `${JSON.stringify(
      {
        generatedAt,
        source: currentUrl,
        sources: [previousUrl, currentUrl].filter(Boolean),
        editions,
        watchedCategories: diff.watchedCategories,
        rowCount: mergedChangelog.length,
        rows: mergedChangelog,
      },
      null,
      2
    )}\n`
  );

  const md = renderVzpDiffMarkdown(diff, {
    generatedAt,
    previousUrl,
    currentUrl,
    previousVersion,
    currentVersion,
    allDiabeticSummary: {
      added: allDiff.counts.added,
      removed: allDiff.counts.removed,
      changed: allDiff.counts.changed,
    },
    unmappedManufacturers: unmappedVyr,
  });
  await writeFile(REPORT_PATH, md);

  const atomXml = renderVzpAtomFeed(diff, {
    generatedAt,
    previousVersion,
    currentVersion,
  });
  await writeFile(ATOM_FEED_PATH, atomXml);

  console.log(
    `[vzp-diff] v${previousVersion ?? "?"} -> v${currentVersion ?? "?"}: ` +
      `+${diff.counts.added} přidáno, -${diff.counts.removed} vyřazeno, ~${diff.counts.changed} upraveno ` +
      `(celá sk. 05: +${allDiff.counts.added}/-${allDiff.counts.removed}/~${allDiff.counts.changed})`
  );
  if (unmappedVyr.length > 0) {
    console.warn(
      `[vzp-diff] Upozornění (#158): ${unmappedVyr.length} nenamapovaných VYR kódů ve sledovaných kategoriích: ` +
        unmappedVyr.map((u) => `${u.vyr_code} (${u.sample_vzp_code} ${u.sample_name})`).join(", ")
    );
  }
  console.log(`Report uložen: ${REPORT_PATH}`);
  console.log(`Atom feed uložen: ${ATOM_FEED_PATH}`);
  console.log(
    `Kumulativní changelog uložen: ${CHANGELOG_CSV_PATH} (${mergedChangelog.length} řádků)`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
