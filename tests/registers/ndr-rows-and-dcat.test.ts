import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import {
  datasetLicenseUri,
  dcatEnglishDescription,
  dcatFrequency,
  dcatTemporal,
  findAllCcByUzisSources,
  findCcByUzisSource,
  SUKL_TERMS_URL,
} from "../../src/standards-dcat-parts.ts";
import { DATASET_SCHEMAS } from "../../src/schemas.ts";
import {
  finalizeTrendRows,
  NdrRowAccumulator,
  protectRegionRows,
  sexStrataOf,
} from "../../src/uzis-ndr-rows.ts";

const flags = { insulin: true, pump: true, cgm: true, fgm: false, died: false };
const none = { insulin: false, pump: false, cgm: false, fgm: false, died: false };

test("sexStrataOf maps 1 to male, 2 to female and the rest only to all", () => {
  assert.deepEqual(sexStrataOf(1), ["all", "male"]);
  assert.deepEqual(sexStrataOf(2), ["all", "female"]);
  for (const code of [0, 3, 9, -1]) assert.deepEqual(sexStrataOf(code), ["all"]);
});

test("the accumulator counts a record of unknown sex only in all", () => {
  const acc = new NdrRowAccumulator();
  acc.addTrend(2020, "all_dm", 1, flags);
  acc.addTrend(2020, "all_dm", 2, flags);
  acc.addTrend(2020, "all_dm", 9, flags);
  assert.equal(acc.trendRaw("all").get("2020|all_dm")!.patients, 3);
  assert.equal(acc.trendRaw("male").get("2020|all_dm")!.patients, 1);
  assert.equal(acc.trendRaw("female").get("2020|all_dm")!.patients, 1);
});

const printed = (rows: readonly object[]) =>
  rows.flatMap((r) => Object.values(r)).filter((v): v is number => typeof v === "number");

test("finalizeTrendRows withholds small device and death counts", () => {
  const acc = new NdrRowAccumulator();
  for (let i = 0; i < 40; i++) {
    acc.addTrend(2020, "all_dm", 1, { ...none, pump: i < 2, died: i < 3, insulin: true });
  }
  const rows = finalizeTrendRows(acc.trendRaw("all"));
  assert.equal(rows.length, 1);
  assert.equal(rows[0]!.patients, 40);
  assert.equal(rows[0]!.with_pump, null);
  assert.equal(rows[0]!.deaths_in_year, null);
  for (const n of printed(rows).filter((n) => Number.isInteger(n) && n < 5)) assert.equal(n, 0);
});

test("protectRegionRows gives a primary row for a small region and hides small device counts", () => {
  const acc = new NdrRowAccumulator();
  for (let i = 0; i < 3; i++) acc.addRegion(2020, "CZ010", "youth_0_19", 1, flags);
  for (let i = 0; i < 40; i++) {
    acc.addRegion(2020, "CZ020", "youth_0_19", 1, { pump: i < 2, cgm: i < 20, fgm: false });
  }
  const rows = protectRegionRows(acc.regionRaw("all"));
  const small = rows.find((r) => r.region_code === "CZ010")!;
  assert.equal(small.suppression_flag, "primary");
  assert.equal(small.patients, null);
  const big = rows.find((r) => r.region_code === "CZ020")!;
  assert.equal(big.with_pump, null);
  assert.notEqual(big.suppression_flag, "none");
  for (const n of printed(rows).filter((n) => Number.isInteger(n) && n < 5)) assert.equal(n, 0);
});

test("dcatTemporal gives the by-sex onset table the same years as the all-sex table", () => {
  const a = dcatTemporal("t1d-ndr-onset-adoption", "2026-12-01T00:00:00Z");
  const b = dcatTemporal("t1d-ndr-onset-adoption-by-sex", "2026-12-01T00:00:00Z");
  assert.deepEqual(b, a);
  assert.equal(b.začátek, "2013-01-01");
  assert.equal(b.konec, "2025-12-31");
});

test("dcatFrequency is annual for an NDR source and datasetLicenseUri is CC BY for it", () => {
  assert.match(dcatFrequency("t1d-ndr-trends-by-sex", ["uzis-nr-18-01"]), /frequency\/ANNUAL$/);
  assert.match(
    dcatFrequency("t1d-procedures-by-specialty", ["uzis-nr-04-78"]),
    /frequency\/ANNUAL$/
  );
  assert.match(dcatFrequency("t1d-patients-by-specialty", ["uzis-nr-04-79"]), /frequency\/ANNUAL$/);
  assert.match(
    dcatFrequency("t1d-device-commuting-by-district", ["uzis-nr-04-46", "vzp-pzt-poukaz"]),
    /frequency\/ANNUAL$/
  );
  assert.match(
    dcatFrequency("sukl-insulin-dispensing-by-region", ["sukl-erecept-vydej", "sukl-dlp"]),
    /frequency\/MONTHLY$/
  );
  assert.equal(datasetLicenseUri(["sukl-something-unlisted"]), SUKL_TERMS_URL);
  assert.notEqual(
    datasetLicenseUri(["uzis-nr-18-01"]),
    datasetLicenseUri(["sukl-something-unlisted"])
  );
  assert.match(datasetLicenseUri(["uzis-nr-18-01"]), /creativecommons\.org\/licenses\/by\/4\.0/);
  assert.equal(
    dcatTemporal("sukl-insulin-dispensing-by-region", "2026-12-01T00:00:00Z").začátek,
    "2018-01-01"
  );
  assert.equal(findCcByUzisSource(["vzp-pzt-poukaz"]), null);
  assert.equal(findCcByUzisSource(["uzis-nr-18-01"])?.label, "NR-18-01");
  const combined = findCcByUzisSource(["uzis-nr-18-01", "uzis-nr-05-01"]);
  assert.equal(findAllCcByUzisSources(["uzis-nr-18-01", "uzis-nr-05-01"]).length, 2);
  assert.match(combined!.authorsCs, /Benešová K\./);
  assert.match(combined!.authorsCs, /Davidová H\./);
  const districtRatesSpec = DATASET_SCHEMAS.find((s) => s.name === "t1d-district-rates")!;
  assert.match(
    dcatEnglishDescription(districtRatesSpec, "UZIS CR and CZSO"),
    /77 LAU-1 districts with 95% Byar Poisson CIs/
  );
});

test("deaths_in_year vs. NR-18-02 difference and non-reproducibility are documented in METHODOLOGY and DATA_CARD (#44)", async () => {
  const root = process.cwd();
  const [methodology, dataCardCs, dataCardEn] = await Promise.all([
    readFile(path.join(root, "METHODOLOGY.md"), "utf8"),
    readFile(path.join(root, "DATA_CARD.md"), "utf8"),
    readFile(path.join(root, "DATA_CARD.en.md"), "utf8"),
  ]);
  assert.match(methodology, /deaths_in_year.*NR-18-02.*4,3–7,0 %/s);
  assert.match(methodology, /Srovnatelnou řadu totožnou s `NR-18-02` nelze/);
  assert.match(dataCardCs, /deaths_in_year.*4,3–7,0 %.*NR-18-02/s);
  assert.match(dataCardCs, /Řadu totožnou s `NR-18-02` nelze/);
  assert.match(dataCardEn, /deaths_in_year.*4\.3–7\.0%.*NR-18-02/s);
  assert.match(dataCardEn, /series identical to `NR-18-02` cannot be built/i);
});

test("NR-23-01 and NR-04-09 carry CC BY 4.0 and ANNUAL cadence across DCAT-AP-CZ, CSVW, and DataCatalog JSON-LD", async () => {
  const root = process.cwd();
  const CC_BY = "https://creativecommons.org/licenses/by/4.0/";
  for (const [dsName, sourceId, regCode] of [
    ["t1d-hospitalizations-intensive-care", "uzis-nr-23-01", "NR-23-01"],
    ["t1d-hospitalizations-length-of-stay", "uzis-nr-04-09", "NR-04-09"],
  ] as const) {
    assert.equal(datasetLicenseUri([sourceId]), CC_BY);
    assert.match(dcatFrequency(dsName, [sourceId]), /frequency\/ANNUAL$/);
    assert.equal(findCcByUzisSource([sourceId])?.label, regCode);

    const dsDcat = JSON.parse(
      await readFile(path.join(root, "data", "dcat", `${dsName}.jsonld`), "utf8")
    ) as {
      periodicita_aktualizace: string;
      distribuce: Array<{
        podmínky_užití: {
          databáze_jako_autorské_dílo: string;
          autor_databáze?: { cs: string; en: string };
        };
      }>;
    };
    assert.match(dsDcat.periodicita_aktualizace, /ANNUAL$/, `${dsName}: ANNUAL cadence`);
    for (const dist of dsDcat.distribuce) {
      assert.equal(dist.podmínky_užití.databáze_jako_autorské_dílo, CC_BY);
      assert.ok(
        dist.podmínky_užití.autor_databáze?.cs.includes("Kyseľová A., Opatřilová K.") &&
          dist.podmínky_užití.autor_databáze?.cs.includes(regCode),
        `${dsName}: DCAT autor_databáze must credit ${regCode} authors`
      );
    }

    const dsCsvw = JSON.parse(
      await readFile(path.join(root, "data", "processed", `${dsName}.csv-metadata.json`), "utf8")
    ) as { "dc:license": { "@id": string }; "dc:rights": string };
    assert.equal(dsCsvw["dc:license"]["@id"], CC_BY);
    assert.ok(dsCsvw["dc:rights"].includes(regCode));
  }

  for (const rel of ["docs/metodika.html", "docs/en/methodology.html"]) {
    const html = await readFile(path.join(root, rel), "utf8");
    const match = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    assert.ok(match, `${rel}: missing DataCatalog JSON-LD`);
    const ld = JSON.parse(match[1]!) as {
      dataset: Array<{ identifier: string; license: string }>;
    };
    for (const dsName of [
      "t1d-hospitalizations-intensive-care",
      "t1d-hospitalizations-length-of-stay",
    ]) {
      const entry = ld.dataset.find((d) => d.identifier === dsName);
      assert.equal(entry?.license, CC_BY, `${rel}: JSON-LD license mismatch for ${dsName}`);
    }
  }
});
