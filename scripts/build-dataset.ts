// Thin CLI orchestrator for streaming aggregation across all 8 Czech public registers,
// local SQLite persistence (.local/t1d-cz.sqlite), and deterministic JSON + CSV export (#161).
import { mkdir, readFile } from "node:fs/promises";
import { pathExists } from "../src/path-exists.ts";
import path from "node:path";
import { exportBuildOutputs, type BuildExportPayload } from "../src/build-outputs.ts";
import { buildSqliteTableMap } from "../src/build-outputs-extended.ts";
import { resolveBuildTimestamp } from "../src/build-timestamp.ts";
import { buildDevicePrescribing } from "../src/device-prescribing-tables.ts";
import { loadAndBuildMortalitySmr } from "../src/mortality-smr.ts";
import { loadHospitalCareTables } from "../src/hospital-care-build.ts";
import { loadDeathsByCause } from "../src/csu-deaths.ts";
import { loadInsulinsByInsurer } from "../src/uzis-insulin-insurers.ts";
import { loadCsuMidYearPopulation } from "../src/csu-population.ts";
import { aggregateCdsNetworksFromNrpzs, writeCdsNetworksOutput } from "../src/cds-networks.ts";
import { aggregateUzisClinics } from "../src/clinics.ts";
import {
  assertMinimumRows,
  CdsRegionNetworkRowSchema,
  ClinicSiteRowSchema,
  DeviceInsurerRowSchema,
  DiabetesTypeOverviewRowSchema,
  DistrictClinicSummarySchema,
  HospE10SubcodeRowSchema,
  HospPregnancyO24RowSchema,
  InsulinProductAgeRowSchema,
  MunicipalityClinicSummarySchema,
  NdrAgeSexTechRowSchema,
  NdrDistrictRowSchema,
  NdrDevicePersistenceRowSchema,
  NdrStrictInsulinOnlyRowSchema,
  NdrTransitionCohortRowSchema,
  NdrTransitionRowSchema,
  NdrYearRowSchema,
  NdrYouthOnsetRowSchema,
  RawManifestSchema,
  SourcesCatalogSchema,
  SpecialtyPatientRowSchema,
  VzpDeviceRowSchema,
} from "../src/contracts.ts";
import { buildOnsetRatesByAgeSex } from "../src/onset-rates.ts";
import {
  buildDistrictRatesLatest,
  buildRegionalRatesEsp2013,
  enrichRegionalCountsWithNdr,
} from "../src/regional-rates.ts";
import { assertSexSplitContracts } from "../src/contracts-sex.ts";
import { existingDistinctFiles, loadOptionalSource } from "../src/raw-files.ts";
import { archiveFiles } from "../src/source-family.ts";
import { loadSukl } from "../src/sukl-build.ts";
import { readManifestIfExists, sha256File } from "../src/safe-fetch.ts";
import { assertNoLeftovers } from "../src/leftover-tables.ts";
import { writeLocalSqlite } from "../src/sqlite-store.ts";
import { aggregateUzisDeviceCommuting } from "../src/uzis-commuting.ts";
import { mergeDiabetesTypeOverview } from "../src/uzis-diabetes-types.ts";
import { aggregateUzisHospSubcodes, EMPTY_NR0440_RESULT } from "../src/uzis-hosp-4char.ts";
import { aggregateUzisHospitalizations } from "../src/uzis-hospitalizations.ts";
import { aggregateUzisDevicesByInsurer } from "../src/uzis-insurers.ts";
import { aggregateUzisNdr, emptyNdrAggregate } from "../src/uzis-ndr.ts";
import { aggregateUzisProcedures } from "../src/uzis-procedures.ts";
import { aggregateUzisSpecialtyPatients } from "../src/uzis-specialty-patients.ts";
import { aggregateUzisSpecialtyProcedures } from "../src/uzis-specialty-procedures.ts";
import { aggregateUzisDevices, aggregateUzisInsulins } from "../src/uzis-stream.ts";
import { loadVzpCatalogueWithHistory } from "../src/vzp.ts";

const ROOT = process.cwd();
const RAW_DIR = path.join(ROOT, ".local", "raw");
const OUT_DIR = path.join(ROOT, "data", "processed");
const SQLITE_PATH = path.join(ROOT, ".local", "t1d-cz.sqlite");

async function main() {
  const startedAt = Date.now();
  await mkdir(OUT_DIR, { recursive: true });
  const rawManifestJson = await readManifestIfExists<unknown>(path.join(RAW_DIR, "manifest.json"));
  if (!rawManifestJson) {
    throw new Error("Chybí .local/raw/manifest.json. Spusťte nejdříve `pnpm fetch:sources`.");
  }
  const rawManifest = RawManifestSchema.parse(rawManifestJson);

  // Verify every raw file matches its recorded SHA-256 on disk before propagating provenance (#140).
  for (const [id, entry] of Object.entries(rawManifest.files)) {
    const rawFilePath = path.join(RAW_DIR, entry.filename);
    if (!(await pathExists(rawFilePath))) {
      throw new Error(
        `Chybí surový soubor ${entry.filename} uvedený v manifest.json pro zdroj ${id}.`
      );
    }
    const actualSha256 = await sha256File(rawFilePath);
    if (actualSha256 !== entry.sha256) {
      throw new Error(
        `SHA-256 neshoda surového vstupu ${id} (${entry.filename}): manifest očekává ${entry.sha256}, na disku je ${actualSha256}. Spusťte znovu \`pnpm fetch:sources\`.`
      );
    }
  }

  console.log("[1/13] Parsuji VZP PZT skupina 05 (aktuální + historické číselníky)…");
  const { vzpDevices, vzpByCode, allVzpNames, currentCatalogueCodes, historicalFallbackCount } =
    await loadVzpCatalogueWithHistory(RAW_DIR);
  for (const r of vzpDevices) VzpDeviceRowSchema.parse(r);
  assertMinimumRows(vzpDevices.length, 100, "VZP skupina 05");
  console.log(
    `  ok (${vzpDevices.length} aktuálních položek + ${historicalFallbackCount} historických kódů; ${allVzpNames.size} kódů v celém PZT)`
  );

  // Yearly archives are found by file name, oldest first, so next year's archive needs no code change.
  const withArchives = async (baseId: string, live: string, newestFirst = false) => {
    const archives = await archiveFiles(RAW_DIR, baseId);
    const livePath = path.join(RAW_DIR, live);
    return existingDistinctFiles(
      newestFirst ? [livePath, ...archives.reverse()] : [...archives, livePath]
    );
  };
  const deviceFiles = await withArchives("uzis-nr-04-82", "uzis-nr-04-82.csv.gz");
  console.log(`[2/13] Streamuji ÚZIS NR-04-82 (${deviceFiles.length} soubory)…`);
  const devices = await aggregateUzisDevices(
    deviceFiles,
    vzpByCode,
    allVzpNames,
    currentCatalogueCodes
  );
  console.log(`  ok (${devices.rowsScanned.toLocaleString("cs-CZ")} řádků)`);

  const insulinFiles = await withArchives("uzis-nr-04-80", "uzis-nr-04-80.csv.gz");
  console.log(`[3/13] Streamuji ÚZIS NR-04-80 (${insulinFiles.length} soubory)…`);
  const insulins = await aggregateUzisInsulins(insulinFiles);
  for (const r of insulins.byProductAge) InsulinProductAgeRowSchema.parse(r);
  console.log(`  ok (${insulins.rowsScanned.toLocaleString("cs-CZ")} řádků)`);

  console.log("[4/13] Streamuji ÚZIS NR-01-06 (NRPZS pracoviště diabetologie a sítě ČDS)…");
  const nrpzsPath = path.join(RAW_DIR, "uzis-nr-01-06.csv");
  const [clinics, cdsNetworks] = await Promise.all([
    aggregateUzisClinics(nrpzsPath),
    aggregateCdsNetworksFromNrpzs(nrpzsPath),
  ]);
  assertMinimumRows(clinics.sites.length, 1, "ÚZIS NRPZS NR-01-06 právnické osoby");
  for (const r of clinics.byDistrict) DistrictClinicSummarySchema.parse(r);
  for (const r of clinics.byMunicipality) MunicipalityClinicSummarySchema.parse(r);
  for (const r of clinics.sites) ClinicSiteRowSchema.parse(r);
  for (const r of cdsNetworks.rows) CdsRegionNetworkRowSchema.parse(r);
  console.log(
    `  ok (${clinics.totalSites} pracovišť celkem, ${clinics.paediatricSites} dětských, ${clinics.byDistrict.length} okresů, ${clinics.sites.length} právnických osob v seznamu)`
  );

  console.log("[5/13] Streamuji ÚZIS NDR NR-18-01 (2010–2025)…");
  const ndr = await loadOptionalSource(
    path.join(RAW_DIR, "uzis-nr-18-01.csv.gz"),
    "NDR NR-18-01",
    aggregateUzisNdr,
    emptyNdrAggregate()
  );
  if (ndr.rowsScanned > 0) {
    assertMinimumRows(ndr.byYearCohort.length, 20, "ÚZIS NDR NR-18-01");
    for (const r of ndr.byYearCohort) NdrYearRowSchema.parse(r);
    for (const r of ndr.transitionByAge) NdrTransitionRowSchema.parse(r);
    for (const r of ndr.transitionCohort) NdrTransitionCohortRowSchema.parse(r);
    for (const r of ndr.byDistrictLatest) NdrDistrictRowSchema.parse(r);
    for (const r of ndr.byAgeSexTech) NdrAgeSexTechRowSchema.parse(r);
    for (const r of ndr.youthOnsetByYear) NdrYouthOnsetRowSchema.parse(r);
    for (const r of ndr.strictInsulinOnly) NdrStrictInsulinOnlyRowSchema.parse(r);
    for (const r of ndr.devicePersistence) NdrDevicePersistenceRowSchema.parse(r);
    assertSexSplitContracts(ndr);
    const a = ndr.sexAudit;
    // Why fail: a small count the older tables already fix needs a fix there, not a note in a log.
    if (a.preExisting.length > 0) {
      throw new Error(
        `Starší tabulky NDR dovolí dopočítat ${a.preExisting.length} malých buněk (první ${a.preExisting[0]})`
      );
    }
    console.log(
      `  rozdělení podle pohlaví: ${a.targets} hlídaných součtů, ${a.hiddenCells} skrytých buněk, ${a.pinnedCells} skrytých jde dopočítat (žádná malá), ${a.pairsUnderMin} dvojic pod 10 osob`
    );
  }
  console.log(`  ok (${ndr.rowsScanned.toLocaleString("cs-CZ")} osoboroků)`);

  console.log("[6/13] Streamuji ÚZIS NRHOSP NR-05-01 (1994–2024)…");
  const emptyTypes = { diabetesTypesMap: new Map(), diabetesTypesYears: [] as number[] };
  const hosp = await loadOptionalSource(
    path.join(RAW_DIR, "uzis-nr-05-01.csv.gz"),
    "NRHOSP NR-05-01",
    aggregateUzisHospitalizations,
    {
      rowsScanned: 0,
      e10RowsMatched: 0,
      years: [],
      byYear: [],
      byRegionYear: [],
      byAgeBandRecent: [],
      ...emptyTypes,
    }
  );
  console.log(`  ok (${hosp.rowsScanned.toLocaleString("cs-CZ")} řádků)`);

  console.log("[7/13] Streamuji ÚZIS NR-04-77 (výkony E10)…");
  const procs = await loadOptionalSource(
    path.join(RAW_DIR, "uzis-nr-04-77.csv.gz"),
    "NR-04-77",
    aggregateUzisProcedures,
    { rowsScanned: 0, e10RowsMatched: 0, years: [], rows: [], ...emptyTypes }
  );
  console.log(`  ok (${procs.rowsScanned.toLocaleString("cs-CZ")} řádků)`);

  console.log(
    "[8/13] Streamuji ÚZIS NR-04-40 (4znakové akutní hospitalizace E10 a O24, 2010–2025)…"
  );
  const hospSubcodes = await loadOptionalSource(
    path.join(RAW_DIR, "uzis-nr-04-40.csv.gz"),
    "NR-04-40",
    aggregateUzisHospSubcodes,
    EMPTY_NR0440_RESULT
  );
  if (hospSubcodes.rowsScanned > 0) {
    assertMinimumRows(hospSubcodes.rows.length, 50, "ÚZIS NR-04-40");
    for (const r of hospSubcodes.rows) HospE10SubcodeRowSchema.parse(r);
    for (const r of hospSubcodes.pregnancyRows) HospPregnancyO24RowSchema.parse(r);
  }
  console.log(`  ok (${hospSubcodes.rowsScanned.toLocaleString("cs-CZ")} řádků)`);
  const hospitalCare = await loadHospitalCareTables(RAW_DIR);

  console.log(
    "[9/13] Streamuji ÚZIS NR-04-30 (úhrady a balení pomůcek sk. 05 podle 7 zdravotních pojišťoven)…"
  );
  const devicesByInsurer = await loadOptionalSource(
    path.join(RAW_DIR, "uzis-nr-04-30.csv.gz"),
    "NR-04-30",
    (file) => aggregateUzisDevicesByInsurer(file, vzpByCode, allVzpNames),
    {
      rowsScanned: 0,
      diabetesRowsMatched: 0,
      years: [],
      maxMonthByYear: {},
      rows: [],
      monthlyTotals: [],
    }
  );
  if (devicesByInsurer.rowsScanned > 0) {
    assertMinimumRows(devicesByInsurer.rows.length, 50, "ÚZIS NR-04-30");
    for (const r of devicesByInsurer.rows) DeviceInsurerRowSchema.parse(r);
  }
  console.log(`  ok (${devicesByInsurer.rowsScanned.toLocaleString("cs-CZ")} řádků)`);
  const insulinsByInsurer = await loadInsulinsByInsurer(RAW_DIR);

  const diabetesTypesOverview = mergeDiabetesTypeOverview(
    procs.diabetesTypesMap,
    procs.diabetesTypesYears,
    hosp.diabetesTypesMap,
    hosp.diabetesTypesYears
  );
  for (const r of diabetesTypesOverview) DiabetesTypeOverviewRowSchema.parse(r);

  const latestNdrYear = ndr.years[ndr.years.length - 1] ?? 0;
  const { clinicsByRegionEnriched, hospRegionsEnriched } = enrichRegionalCountsWithNdr(
    latestNdrYear,
    ndr.byRegionYearCohort,
    clinics.byRegion,
    hosp.byRegionYear
  );

  const csu = await loadOptionalSource(
    path.join(RAW_DIR, "csu-oby02d.csv"),
    "ČSÚ OBY02D",
    (file) => loadCsuMidYearPopulation(file, 2010),
    { rowsScanned: 0, years: [], byYearArea: new Map(), czByYearAgeSex: new Map() }
  );
  if (csu.rowsScanned > 0) {
    console.log(
      `[10/13] Streamuji ČSÚ DataStat OBY02D (${csu.rowsScanned.toLocaleString("cs-CZ")} řádků, roky ${csu.years[0]}–${csu.years[csu.years.length - 1]})…`
    );
  }
  const regionalRatesEsp =
    csu.byYearArea.size > 0 && ndr.byRegionYearCohort.length > 0
      ? buildRegionalRatesEsp2013({
          years: ndr.years,
          latestYear: latestNdrYear,
          csuByYearArea: csu.byYearArea,
          ndrRegions: ndr.byRegionYearCohort,
          regionEspAgeCounts: ndr.regionEspAgeCounts,
          hospRegions: hosp.byRegionYear,
          clinicsByRegion: clinics.byRegion,
        })
      : [];
  const districtRatesLatest =
    csu.byYearArea.size > 0 && ndr.byDistrictLatest.length > 0
      ? buildDistrictRatesLatest({
          latestYear: latestNdrYear,
          csuByYearArea: csu.byYearArea,
          ndrDistricts: ndr.byDistrictLatest,
          clinicsByDistrict: clinics.byDistrict,
        })
      : [];
  const onsetRatesByAgeSex =
    csu.czByYearAgeSex.size > 0 && ndr.onsetByAgeAnnualRaw.length > 0
      ? buildOnsetRatesByAgeSex(ndr.onsetByAgeAnnualRaw, csu.czByYearAgeSex)
      : [];
  const mortalitySmr = await loadAndBuildMortalitySmr(RAW_DIR, ndr.strictMortalityRaw);
  const deaths = await loadDeathsByCause(RAW_DIR);

  const specialtyProcs = await loadOptionalSource(
    path.join(RAW_DIR, "uzis-nr-04-78.csv.gz"),
    "NR-04-78",
    aggregateUzisSpecialtyProcedures,
    { rowsScanned: 0, e10RowsMatched: 0, years: [], rows: [] }
  );
  if (specialtyProcs.rowsScanned > 0) {
    console.log(
      `[11/13] Streamuji ÚZIS NR-04-78 (${specialtyProcs.rowsScanned.toLocaleString("cs-CZ")} řádků, ${specialtyProcs.rows.length} řádků odborností)…`
    );
  }

  const nr79Files = await withArchives("uzis-nr-04-79", "uzis-nr-04-79.csv");
  const specialtyPatients =
    nr79Files.length > 0
      ? await aggregateUzisSpecialtyPatients(nr79Files)
      : { rowsScanned: 0, e10RowsMatched: 0, years: [] as number[], suppressedCells: 0, rows: [] };
  if (specialtyPatients.rowsScanned > 0) {
    assertMinimumRows(specialtyPatients.rows.length, 3, "ÚZIS NR-04-79 pacienti dle odborností");
    for (const r of specialtyPatients.rows) SpecialtyPatientRowSchema.parse(r);
    console.log(
      `[11b/13] Streamuji ÚZIS NR-04-79 (${specialtyPatients.rowsScanned.toLocaleString("cs-CZ")} řádků, ${specialtyPatients.rows.length} řádků odborností, skryto ${specialtyPatients.suppressedCells} buněk < 5)…`
    );
  }

  const codeToCategory = new Map(
    [...vzpByCode.entries()].map(([code, row]) => [code, row.category])
  );
  const deviceCommuting = await loadOptionalSource(
    path.join(RAW_DIR, "uzis-nr-04-46.csv.gz"),
    "NR-04-46",
    (file) => aggregateUzisDeviceCommuting(file, codeToCategory),
    { rowsScanned: 0, matchedRows: 0, years: [], rows: [] }
  );
  if (deviceCommuting.rowsScanned > 0) {
    console.log(
      `[12/13] Streamuji ÚZIS NR-04-46 (${deviceCommuting.rowsScanned.toLocaleString("cs-CZ")} řádků, ${deviceCommuting.rows.length} okresních řádků dojíždění)…`
    );
  }

  // Live file first: years it covers are skipped in the archives. A local archive can be a copy of
  // the live file; identical content is read once.
  const nr68Files = await withArchives("uzis-nr-04-68", "uzis-nr-04-68.csv.gz", true);
  const devicePrescribing =
    nr68Files.length > 0
      ? await buildDevicePrescribing(
          nr68Files,
          // Newest first: a provider that left the register keeps the region it had there last.
          await withArchives("uzis-nr-01-06", "uzis-nr-01-06.csv", true),
          codeToCategory
        )
      : null;
  if (devicePrescribing) {
    const { stats } = devicePrescribing;
    console.log(
      `[13/13] Streamuji ÚZIS NR-04-68 (${devicePrescribing.rowsScanned.toLocaleString("cs-CZ")} řádků, ${devicePrescribing.e10Rows.toLocaleString("cs-CZ")} řádků E10; skryto ${stats.primary} primárně + ${stats.complementary} doplňkově)…`
    );
  }

  const sukl = await loadSukl(RAW_DIR, Object.keys(rawManifest.files), csu.byYearArea);

  const generatedAt = resolveBuildTimestamp(rawManifest, process.env);
  const provenanceSources = { ...rawManifest.files };
  const sourcesCatalogPath = path.join(ROOT, "sources.json");
  if (await pathExists(sourcesCatalogPath)) {
    const catalog = SourcesCatalogSchema.parse(
      JSON.parse(await readFile(sourcesCatalogPath, "utf8"))
    );
    for (const s of catalog.sources) {
      const existing = provenanceSources[s.id];
      if (existing) {
        provenanceSources[s.id] = {
          ...existing,
          name: s.name,
          publisher: s.publisher,
          license: s.license,
        };
      }
    }
  }

  const exportPayload: BuildExportPayload = {
    outDir: OUT_DIR,
    generatedAt,
    srcUrl: (id) => rawManifest.files[id]?.finalUrl ?? "",
    sourceIds: Object.keys(rawManifest.files),
    provenanceSources,
    historicalFallbackCount,
    vzpDevices,
    devices,
    devicesByInsurer,
    insulinsByInsurer,
    insulins,
    clinics: { ...clinics, byRegionEnriched: clinicsByRegionEnriched },
    ndr,
    hosp: { ...hosp, byRegionEnriched: hospRegionsEnriched },
    hospSubcodes,
    procs,
    diabetesTypesOverview,
    csuCoverage: { rowsScanned: csu.rowsScanned, years: csu.years },
    regionalRatesEsp,
    districtRatesLatest,
    onsetRatesByAgeSex,
    mortalitySmr: mortalitySmr.rows,
    ...deaths,
    ...hospitalCare,
    specialtyProcs,
    specialtyPatients,
    deviceCommuting,
    devicePrescribing,
    sukl,
  };

  await writeLocalSqlite(SQLITE_PATH, buildSqliteTableMap(exportPayload, cdsNetworks.rows));
  await exportBuildOutputs(exportPayload);
  await writeCdsNetworksOutput(
    OUT_DIR,
    generatedAt,
    rawManifest.files["uzis-nr-01-06"]?.finalUrl ?? "",
    cdsNetworks
  );

  await assertNoLeftovers(OUT_DIR, startedAt);
  console.log(`\nHotovo: SQLite (${SQLITE_PATH}) + zpracovaná data v ${OUT_DIR}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
