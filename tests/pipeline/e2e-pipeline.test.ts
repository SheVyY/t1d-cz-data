// End-to-end offline integration test (#62):
// Generates tiny synthetic raw UZIS + VZP fixtures in an isolated temp directory, runs the real
// `scripts/build-dataset.ts` -> `scripts/export-standards.ts` -> `scripts/generate-report.ts`
// scripts with a fixed SOURCE_DATE_EPOCH, validates all 21 outputs + SQLite + Excel + Parquet +
// DCAT-AP-CZ + SHA256SUMS, and verifies bit-for-bit deterministic reproducibility on a second run.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { access, cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";
import { formatForRepo } from "../../src/format-output.ts";
import { sha256File } from "../../src/safe-fetch.ts";
import { DATASET_SCHEMAS } from "../../src/standards.ts";
import { createSyntheticRawFixtures } from "./e2e-synthetic-fixtures.ts";

const execFileAsync = promisify(execFile);
const ROOT = path.resolve(import.meta.dirname, "..", "..");

test("end-to-end build + export-standards + generate-report runs cleanly on synthetic fixtures and is bit-deterministic with SOURCE_DATE_EPOCH", async () => {
  const [tmpRootA, tmpRootB] = await Promise.all([
    mkdtemp(path.join(os.tmpdir(), "t1d-e2e-a-")),
    mkdtemp(path.join(os.tmpdir(), "t1d-e2e-b-")),
  ]);
  const env = { ...process.env, SOURCE_DATE_EPOCH: "1764115200" };
  try {
    // Generate synthetic raw fixtures once and copy to tmpRootB so raw ZIP mtimes are identical
    // and the test measures pipeline determinism rather than fixture-writer clock ticks.
    await createSyntheticRawFixtures(tmpRootA);
    await cp(path.join(tmpRootA, ".local"), path.join(tmpRootB, ".local"), { recursive: true });

    const buildScript = path.join(ROOT, "scripts", "build-dataset.ts");
    const diffVzpScript = path.join(ROOT, "scripts", "diff-vzp.ts");
    const exportScript = path.join(ROOT, "scripts", "export-standards.ts");
    const reportScript = path.join(ROOT, "scripts", "generate-report.ts");

    const runPipeline = async (cwd: string) => {
      await execFileAsync(process.execPath, [buildScript], { cwd, env });
      await execFileAsync(process.execPath, [diffVzpScript], { cwd, env });
      await execFileAsync(process.execPath, [exportScript], { cwd, env });
      await execFileAsync(process.execPath, [reportScript], { cwd, env });
    };

    // Start the second run > 2s later (exceeds ZIP DOS 2-second timestamp granularity) in parallel
    // in a separate directory: every entry in data/SHA256SUMS (incl. .xlsx and vzp-monthly-diff.json)
    // and docs/vzp-feed.xml must remain bit-for-bit identical (#141, #266).
    await Promise.all([
      runPipeline(tmpRootA),
      new Promise((r) => setTimeout(r, 2100)).then(() => runPipeline(tmpRootB)),
    ]);

    // Verify every registered dataset across CSV, JSON, CSVW, Parquet, and DCAT-AP-CZ
    for (const spec of DATASET_SCHEMAS) {
      await access(path.join(tmpRootA, "data", "processed", `${spec.name}.csv`));
      await access(path.join(tmpRootA, "data", "processed", `${spec.name}.json`));
      await access(path.join(tmpRootA, "data", "processed", `${spec.name}.csv-metadata.json`));
      await access(path.join(tmpRootA, "data", "parquet", `${spec.name}.parquet`));
      await access(path.join(tmpRootA, "data", "dcat", `${spec.name}.jsonld`));
    }
    await access(path.join(tmpRootA, ".local", "t1d-cz.sqlite"));
    await access(path.join(tmpRootA, "data", "excel", "t1d-cz-data.xlsx"));
    await access(path.join(tmpRootA, "data", "excel", "t1d-cz-prehled.xlsx"));
    await access(path.join(tmpRootA, "data", "datapackage.json"));
    await access(path.join(tmpRootA, "data", "catalog.dcat.jsonld"));
    await access(path.join(tmpRootA, "reports", "cz-t1d-overview.md"));
    await access(path.join(tmpRootA, "docs", "vzp-feed.xml"));

    // The report must come out of the generator already Prettier-formatted (a later
    // `pnpm format` used to be needed, so a plain refresh left formatting-only diffs).
    const reportPath = path.join(tmpRootA, "reports", "cz-t1d-overview.md");
    const reportMd = await readFile(reportPath, "utf8");
    assert.equal(await formatForRepo(reportMd, reportPath), reportMd, "report is not formatted");

    // Verify every single SHA256SUMS entry in the temp build matches disk
    const firstSha256Sums = await readFile(path.join(tmpRootA, "data", "SHA256SUMS"), "utf8");
    const firstAtomFeed = await readFile(path.join(tmpRootA, "docs", "vzp-feed.xml"), "utf8");
    const sums = firstSha256Sums.trim().split(/\r?\n/);
    assert.ok(sums.length >= 70, `expected >= 70 SHA256SUMS entries, got ${sums.length}`);
    for (const line of sums) {
      const [expected, rel] = line.split("  ");
      const actual = await sha256File(path.join(tmpRootA, "data", rel!));
      assert.equal(actual, expected, `E2E SHA256SUMS mismatch on ${rel}`);
    }

    const secondSha256Sums = await readFile(path.join(tmpRootB, "data", "SHA256SUMS"), "utf8");
    const secondAtomFeed = await readFile(path.join(tmpRootB, "docs", "vzp-feed.xml"), "utf8");
    assert.equal(
      secondSha256Sums,
      firstSha256Sums,
      "entire data/SHA256SUMS (including Excel .xlsx and vzp-monthly-diff.json) must be bit-deterministic under SOURCE_DATE_EPOCH"
    );
    assert.equal(
      secondAtomFeed,
      firstAtomFeed,
      "docs/vzp-feed.xml must be bit-deterministic under SOURCE_DATE_EPOCH"
    );

    // Tampering with a raw file without updating manifest.json must fail build-dataset.ts (#140).
    const nr06Path = path.join(tmpRootA, ".local", "raw", "uzis-nr-01-06.csv");
    await writeFile(nr06Path, `${await readFile(nr06Path, "utf8")}\n`);
    await assert.rejects(
      () => execFileAsync(process.execPath, [buildScript], { cwd: tmpRootA, env }),
      /SHA-256 neshoda/i
    );
  } finally {
    await Promise.all([
      rm(tmpRootA, { recursive: true, force: true }),
      rm(tmpRootB, { recursive: true, force: true }),
    ]);
  }
});
