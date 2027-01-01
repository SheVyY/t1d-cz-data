// Unit tests for the NR-04-68 prescribing pipeline: E10 filter, age groups, prescriber region
// resolution through NRPZS, ČDS centre codelist, site types, aggregation and primary suppression.
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { gzipSync } from "node:zlib";
import { CDS_CENTRES, CDS_LIST_VERIFIED_AT, CDS_PROVIDER_ICOS } from "../../src/cds-centres.ts";
import type { DeviceCategory } from "../../src/classify.ts";
import { czkUnit, CZK_UNIT_YEAR_VAT, inferUnit } from "../../src/codelists.ts";
import { DATASET_SCHEMAS } from "../../src/schemas.ts";
import {
  DevicePrescribingRegionRowSchema,
  DevicePrescribingSiteTypeRowSchema,
} from "../../src/contracts.ts";
import {
  buildDevicePrescribingTables,
  busiestMonthPersons,
  isPrimarySuppressed,
} from "../../src/device-prescribing-tables.ts";
import {
  loadProviderRegions,
  normalizeIco,
  resolvePrescriberRegion,
  type ProviderRegionIndex,
} from "../../src/prescriber-region.ts";
import {
  aggregateUzisDevicePrescribing,
  classifySiteType,
  isE10PrescribingRow,
  prescribingAgeGroup,
  type PrescribingCell,
} from "../../src/uzis-device-prescribing.ts";

const NR68_HEADER =
  '"rok","mesic","kod","doklad","vek","diagnoza_polozky","diagnoza_dokladu","ZVLU","ICP_predpis","ICZ_predpis","ICO_predpis","ICZ_vydej","ICO_vydej","odbornost","pocet_UOP","mnozstvi","uhrada_ZP"';

const index = (all: Record<string, string[]>, bySpec: Record<string, string[]> = {}) =>
  ({
    all: new Map(Object.entries(all).map(([k, v]) => [k, new Set(v)])),
    bySpecialty: new Map(Object.entries(bySpec).map(([k, v]) => [k, new Set(v)])),
  }) satisfies ProviderRegionIndex;

test("E10 filter uses the document or the item diagnosis and never E11", () => {
  assert.equal(isE10PrescribingRow("E109", ""), true);
  assert.equal(isE10PrescribingRow("", "E105"), true);
  assert.equal(isE10PrescribingRow("Z000", "E10"), true);
  assert.equal(isE10PrescribingRow("E119", "E11"), false);
  assert.equal(isE10PrescribingRow("", ""), false);
});

test("NZIS age codes map to 0-19 and 20+ only for valid bands", () => {
  assert.equal(prescribingAgeGroup("66000009"), "0-19");
  assert.equal(prescribingAgeGroup("66010019"), "0-19");
  assert.equal(prescribingAgeGroup("66020029"), "20+");
  assert.equal(prescribingAgeGroup("66080999"), "20+");
  assert.equal(prescribingAgeGroup("99"), null);
  assert.equal(prescribingAgeGroup(""), null);
});

test("prescriber region: single region, specialty sites, multi and unknown are never guessed", () => {
  const idx = index(
    { "00000001": ["CZ010"], "00000002": ["CZ051", "CZ010"], "00000003": ["CZ064", "CZ063"] },
    { "00000002|103": ["CZ051"], "00000003|103": ["CZ064", "CZ063"] }
  );
  assert.equal(resolvePrescriberRegion(idx, "00000001", "999"), "CZ010");
  assert.equal(resolvePrescriberRegion(idx, "00000002", "103"), "CZ051");
  assert.equal(resolvePrescriberRegion(idx, "00000002", "301"), "multi");
  assert.equal(resolvePrescriberRegion(idx, "00000003", "103"), "multi");
  assert.equal(resolvePrescriberRegion(idx, "00000009", "103"), "unknown");
  assert.equal(normalizeIco("843989"), "00843989");
  assert.equal(normalizeIco(" "), "");
});

test("loadProviderRegions indexes NRPZS sites per provider and per prescribing specialty", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "nrpzs-test-"));
  try {
    const file = path.join(dir, "nrpzs.csv");
    await writeFile(
      file,
      [
        '"poskytovatel_ICO","ZZ_kraj_kod","ZZ_obor_pece"',
        '27283933,"CZ051","endokrinologie a diabetologie, vnitřní lékařství"',
        '27283933,"CZ010","klinická biochemie"',
        '843989,"CZ080","dětské lékařství"',
      ].join("\n")
    );
    const idx = await loadProviderRegions(file);
    assert.deepEqual([...idx.all.get("27283933")!].sort(), ["CZ010", "CZ051"]);
    assert.deepEqual([...idx.bySpecialty.get("27283933|103")!], ["CZ051"]);
    assert.equal(resolvePrescriberRegion(idx, "27283933", "103"), "CZ051");
    assert.equal(resolvePrescriberRegion(idx, "00843989", "301"), "CZ080");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("loadProviderRegions keeps a departed provider in its last region and never mixes registers", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "nrpzs-archive-"));
  const write = async (name: string, rows: string[]) => {
    const file = path.join(dir, name);
    await writeFile(file, ['"poskytovatel_ICO","ZZ_kraj_kod","ZZ_obor_pece"', ...rows].join("\n"));
    return file;
  };
  try {
    const live = await write("live.csv", ['11111111,"CZ010","diabetologie"']);
    const newer = await write("2026.csv", [
      '11111111,"CZ064","diabetologie"',
      '22222222,"CZ032","diabetologie"',
    ]);
    const older = await write("2025.csv", [
      '22222222,"CZ041","dětské lékařství"',
      '33333333,"CZ064","diabetologie"',
      '33333333,"CZ063","dětské lékařství"',
    ]);
    const idx = await loadProviderRegions([live, newer, older]);
    assert.equal(resolvePrescriberRegion(idx, "11111111", "103"), "CZ010");
    assert.equal(resolvePrescriberRegion(idx, "22222222", "103"), "CZ032");
    assert.equal(idx.bySpecialty.has("22222222|301"), false);
    assert.equal(resolvePrescriberRegion(idx, "33333333", "301"), "CZ063");
    assert.equal(resolvePrescriberRegion(idx, "44444444", "103"), "unknown");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("ČDS centre codelist: 20 adult + 6 paediatric centres, dated, matched to 21 provider IČOs", () => {
  assert.equal(CDS_CENTRES.length, 26);
  assert.equal(CDS_CENTRES.filter((c) => c.group === "adult").length, 20);
  assert.equal(CDS_CENTRES.filter((c) => c.group === "paediatric").length, 6);
  assert.match(CDS_LIST_VERIFIED_AT, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(new Set(CDS_CENTRES.map((c) => c.slug)).size, 26);
  assert.equal(CDS_PROVIDER_ICOS.size, 21);
  // One provider can run several centres, but never twice in the same group and city (a listing duplicate).
  const keys = CDS_CENTRES.map((c) => `${c.providerIco}|${c.group}|${c.city}`);
  assert.equal(new Set(keys).size, keys.length);
  for (const c of CDS_CENTRES) {
    assert.match(c.providerIco, /^\d{8}$/, c.slug);
    assert.match(c.evidence, /^NRPZS: .+; místo .+/, c.slug);
  }
  assert.equal(classifySiteType("00064203", "301"), "cds_centre");
  assert.equal(classifySiteType("12345678", "103"), "diabetology");
  assert.equal(classifySiteType("12345678", "301"), "paediatrics");
  assert.equal(classifySiteType("12345678", "001"), "other");
});

test("aggregateUzisDevicePrescribing keeps E10 device rows and sums person-months per cell", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "nr68-test-"));
  try {
    const file = path.join(dir, "nr68.csv.gz");
    const row = (
      m: number,
      kod: string,
      vek: string,
      itemDg: string,
      docDg: string,
      icz: string,
      ico: string,
      odb: string,
      uop: number
    ) =>
      `2025,${m},"${kod}","13",${vek},"${itemDg}","${docDg}","","${icz}","${icz}","${ico}","1","1","${odb}",${uop},${uop * 2}.000,${uop * 100}.00`;
    await writeFile(
      file,
      gzipSync(
        [
          NR68_HEADER,
          row(1, "5015875", "66010019", "", "E109", "11", "00000001", "103", 3),
          row(2, "5015875", "66010019", "E105", "E105", "12", "00000001", "103", 4),
          row(2, "5015875", "66030039", "", "E109", "13", "00064203", "103", 2),
          // E11, unknown code, missing age: all ignored for the cells
          row(3, "5015875", "66030039", "", "E119", "14", "00000001", "103", 9),
          row(3, "9999999", "66030039", "", "E109", "15", "00000001", "103", 9),
          row(3, "5015875", "99", "", "E109", "16", "00000001", "103", 9),
          // A non-E10 row from another month still counts as a covered month.
          row(4, "0000001", "66030039", "", "J45", "17", "00000001", "001", 1),
        ].join("\n")
      )
    );
    const codes = new Map<string, DeviceCategory>([["5015875", "cgm_sensor"]]);
    const agg = await aggregateUzisDevicePrescribing(file, codes, index({ "00000001": ["CZ052"] }));
    assert.equal(agg.rowsScanned, 7);
    assert.equal(agg.e10Rows, 5);
    assert.equal(agg.e10RowsWithItemDiagnosis, 1);
    assert.equal(agg.e10RowsWithoutAgeGroup, 1);
    assert.deepEqual([...agg.monthsByYear.get(2025)!].sort(), [1, 2, 3, 4]);
    const youth = agg.byRegion.get("2025|CZ052|cgm_sensor|0-19")!;
    assert.equal(youth.person_months, 7);
    assert.equal(youth.quantity, 14);
    assert.equal(youth.reimbursement_milli_czk, 700_000);
    assert.equal(youth.sites.size, 2);
    assert.equal(youth.providers.size, 1);
    assert.deepEqual(
      [...youth.monthly],
      [
        [1, 3],
        [2, 4],
      ]
    );
    assert.deepEqual(
      [...youth.monthlyByCode],
      [
        ["1|5015875", 3],
        ["2|5015875", 4],
      ]
    );
    assert.equal(agg.byRegion.get("2025|unknown|cgm_sensor|20+")!.person_months, 2);
    assert.equal(agg.bySiteType.get("2025|cds_centre|cgm_sensor|20+")!.person_months, 2);
    assert.equal(agg.bySiteType.get("2025|diabetology|cgm_sensor|0-19")!.person_months, 7);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

const cell = (key: string, monthly: number[], providers: number, year = 2025): PrescribingCell => ({
  year,
  key,
  device_category: "cgm_sensor",
  age_group: "0-19",
  person_months: monthly.reduce((a, b) => a + b, 0),
  quantity: monthly.reduce((a, b) => a + b, 0) * 3,
  reimbursement_milli_czk: 1_000_000,
  // Every provider holds two IČZ, so a site count alone would overstate the contributors.
  sites: new Set(Array.from({ length: providers * 2 }, (_, i) => `ICZ${i}`)),
  providers: new Set(Array.from({ length: providers }, (_, i) => `ICO${i}`)),
  monthly: new Map(monthly.map((v, i) => [i + 1, v])),
  monthlyByCode: new Map(monthly.map((v, i) => [`${i + 1}|5015875`, v])),
});

test("primary rule hides cells whose busiest month has < 5 persons or that rest on < 3 providers", () => {
  // Twelve person-months spread as 1 per month can be a single person, so it is hidden.
  assert.equal(isPrimarySuppressed(cell("CZ010", Array(12).fill(1), 5)), true);
  assert.equal(isPrimarySuppressed(cell("CZ010", [5, 1], 3)), false);
  assert.equal(isPrimarySuppressed(cell("CZ010", [50, 40], 2)), true);
});

test("primary rule counts people per code, so a few people with many consumables stay hidden (#232)", () => {
  // Two people, each with three consumable codes in January: the month sums to 6 person-rows.
  const byCode = new Map([
    ["1|A", 2],
    ["1|B", 2],
    ["1|C", 2],
  ]);
  const few: PrescribingCell = {
    ...cell("CZ010", [6], 3),
    device_category: "pump_consumables",
    monthlyByCode: byCode,
  };
  assert.equal(busiestMonthPersons(few), 2);
  assert.equal(isPrimarySuppressed(few), true);
  // A pump is one device per person, so six people across three pump models are six people.
  const pumps: PrescribingCell = { ...few, device_category: "insulin_pump" };
  assert.equal(busiestMonthPersons(pumps), 6);
  assert.equal(isPrimarySuppressed(pumps), false);
});

test("buildDevicePrescribingTables publishes strict rows without identifiers and with paired suppression", () => {
  const byRegion = new Map<string, PrescribingCell>();
  const bySiteType = new Map<string, PrescribingCell>();
  for (const [code, monthly, sites] of [
    ["CZ010", [40, 41], 9],
    ["CZ020", [2, 1], 3],
    ["CZ031", [30, 31], 4],
    ["CZ032", [20, 22], 5],
  ] as const) {
    byRegion.set(code, cell(code, [...monthly], sites));
  }
  for (const [type, monthly, sites] of [
    ["cds_centre", [60, 61], 8],
    ["diabetology", [30, 31], 10],
    ["other", [2, 3], 3],
  ] as const) {
    bySiteType.set(type, cell(type, [...monthly], sites));
  }
  const { regionRows, siteTypeRows, stats } = buildDevicePrescribingTables({
    rowsScanned: 0,
    e10Rows: 0,
    e10RowsWithItemDiagnosis: 0,
    e10RowsWithoutAgeGroup: 0,
    deviceRowsByRegion: new Map(),
    monthsByYear: new Map([[2025, new Set([1, 2])]]),
    byRegion,
    bySiteType,
  });
  assert.equal(stats.primary, 2);
  assert.equal(stats.complementary, 2);
  assert.equal(regionRows.filter((r) => r.person_months === null).length, 2);
  assert.equal(siteTypeRows.filter((r) => r.person_months === null).length, 2);
  // Rows come out by region code, not by value.
  assert.deepEqual(
    regionRows.map((r) => r.region_code),
    ["CZ010", "CZ020", "CZ031", "CZ032"]
  );
  for (const r of regionRows) DevicePrescribingRegionRowSchema.parse(r);
  for (const r of siteTypeRows) DevicePrescribingSiteTypeRowSchema.parse(r);
  assert.equal(regionRows[0]!.provisional, true);
  assert.equal(regionRows[0]!.mean_monthly_persons, 40.5);
  assert.throws(() =>
    DevicePrescribingRegionRowSchema.parse({ ...regionRows[0]!, icz_predpis: "12345678" })
  );
});

test("published prescribing tables carry no prescriber identifiers, names or small visible cells", async () => {
  const outDir = path.join(process.cwd(), "data", "processed");
  for (const name of ["t1d-device-prescribing-by-region", "t1d-device-prescribing-by-site-type"]) {
    const csv = await readFile(path.join(outDir, `${name}.csv`), "utf8").catch(() => null);
    if (csv === null) continue;
    const header = csv.split("\n")[0]!;
    assert.doesNotMatch(header, /ic[opz]|ico_|name_site|lekar|doctor/i, name);
    const json = JSON.parse(await readFile(path.join(outDir, `${name}.json`), "utf8")) as {
      rows: Array<Record<string, unknown>>;
    };
    const schema =
      name === "t1d-device-prescribing-by-region"
        ? DevicePrescribingRegionRowSchema
        : DevicePrescribingSiteTypeRowSchema;
    for (const r of json.rows) {
      schema.parse(r);
      // No text cell may carry an 8-digit identifier (IČO, IČZ, IČP).
      for (const v of Object.values(r)) {
        if (typeof v === "string") assert.doesNotMatch(v, /\d{8}/, `${name}: ${v}`);
      }
    }
    for (const centre of CDS_CENTRES) assert.equal(csv.includes(centre.hospital), false);
  }
});

test("aggregateUzisDevicePrescribing falls back to archive for missing years without double-counting overlaps (#222)", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "nr68-archive-"));
  try {
    const header =
      "rok,mesic,kod,doklad,vek,diagnoza_polozky,diagnoza_dokladu,ZVLU,ICP_predpis,ICZ_predpis,ICO_predpis,ICZ_vydej,ICO_vydej,odbornost,pocet_UOP,mnozstvi,uhrada_ZP\n";
    const row2025 =
      "2025,1,5016549,13,66010019,E109,E109,0,1,11111111,00064203,22222222,99999999,103,10,20,30000\n";
    const row2026 =
      "2026,1,5016549,13,66010019,E109,E109,0,1,11111111,00064203,22222222,99999999,103,12,24,36000\n";

    const currentOnly2026 = path.join(dir, "current-2026.csv");
    const currentBoth = path.join(dir, "current-both.csv");
    const archive2025 = path.join(dir, "archive-2025.csv");
    await writeFile(currentOnly2026, header + row2026, "utf8");
    await writeFile(currentBoth, header + row2025 + row2026, "utf8");
    await writeFile(archive2025, header + row2025, "utf8");

    const codeToCat = new Map([["5016549", "cgm_sensor" as const]]);
    const regions: ProviderRegionIndex = {
      all: new Map([["00064203", new Set(["CZ010"])]]),
      bySpecialty: new Map([["00064203|103", new Set(["CZ010"])]]),
    };

    // Case 1: current file lost 2025 -> archive fills 2025 cleanly.
    const mergedFallback = await aggregateUzisDevicePrescribing(
      [currentOnly2026, archive2025],
      codeToCat,
      regions
    );
    assert.deepEqual([...mergedFallback.monthsByYear.keys()].sort(), [2025, 2026]);
    assert.equal(mergedFallback.byRegion.get("2025|CZ010|cgm_sensor|0-19")?.person_months, 10);
    assert.equal(mergedFallback.byRegion.get("2026|CZ010|cgm_sensor|0-19")?.person_months, 12);

    // Case 2: both current and archive hold 2025 -> 2025 is counted once, never doubled.
    const mergedOverlap = await aggregateUzisDevicePrescribing(
      [currentBoth, archive2025],
      codeToCat,
      regions
    );
    assert.equal(mergedOverlap.byRegion.get("2025|CZ010|cgm_sensor|0-19")?.person_months, 10);
    assert.equal(mergedOverlap.byRegion.get("2026|CZ010|cgm_sensor|0-19")?.person_months, 12);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("aggregateUzisDevicePrescribing keeps 0 valid and throws on empty or non-finite numeric cells", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "nr68-num-"));
  const codeToCat = new Map<string, DeviceCategory>([["5016549", "cgm_sensor"]]);
  const regions = index({ "00000001": ["CZ052"] });
  const makeRow = (rok: string, mesic: string, uop: string, mnoz: string) =>
    `${rok},${mesic},"5016549","13",66010019,"E109","E109","","11","11","00000001","1","1","103",${uop},${mnoz},0.00`;
  try {
    const zeroFile = path.join(dir, "zero.csv");
    await writeFile(zeroFile, `${NR68_HEADER}\n${makeRow("2025", "1", "0", "0")}\n`, "utf8");
    const agg = await aggregateUzisDevicePrescribing(zeroFile, codeToCat, regions);
    const cell0 = agg.byRegion.get("2025|CZ052|cgm_sensor|0-19");
    assert.ok(cell0);
    assert.equal(cell0.person_months, 0);
    assert.equal(cell0.quantity, 0);

    const badCases: Array<[string, string, RegExp]> = [
      ["empty-uop", makeRow("2025", "1", "", "2"), /prázdná číselná hodnota.*"pocet_uop"/],
      ["ws-mnoz", makeRow("2025", "1", "3", "   "), /prázdná číselná hodnota.*"mnozstvi"/],
      ["nan-uop", makeRow("2025", "1", "NaN", "2"), /neplatné číslo.*"pocet_uop"/],
      ["inf-mnoz", makeRow("2025", "1", "3", "Infinity"), /neplatné číslo.*"mnozstvi"/],
      ["abc-rok", makeRow("abc", "1", "3", "2"), /neplatné číslo.*"rok"/],
      ["empty-mesic", makeRow("2025", "", "3", "2"), /prázdná číselná hodnota.*"mesic"/],
    ];
    for (const [label, line, pattern] of badCases) {
      const f = path.join(dir, `${label}.csv`);
      await writeFile(f, `${NR68_HEADER}\n${line}\n`, "utf8");
      await assert.rejects(
        () => aggregateUzisDevicePrescribing(f, codeToCat, regions),
        pattern,
        label
      );
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("NR-04-68 and all *_czk schema fields share consistent VAT units matching czkUnit() and codebook.csv (#43)", async () => {
  const bySourceAndCol = new Map<string, Map<string, string>>();
  for (const spec of DATASET_SCHEMAS) {
    const primarySource = spec.sourceIds[0] ?? "";
    for (const field of spec.fields) {
      const resolvedUnit = inferUnit(spec.name, field);
      if (field.name.endsWith("_czk")) {
        assert.equal(
          resolvedUnit,
          czkUnit(spec.name),
          `${spec.name}.${field.name} unit "${resolvedUnit}" drifted from czkUnit() "${czkUnit(spec.name)}"`
        );
      }
      if (field.name === "reimbursement_czk" && primarySource.startsWith("uzis-nr-04-")) {
        const key = `${primarySource}:${field.name}`;
        const seen = bySourceAndCol.get(key) ?? new Map<string, string>();
        seen.set(spec.name, resolvedUnit);
        bySourceAndCol.set(key, seen);
      }
    }
  }

  // Both NR-04-68 prescribing tables derive reimbursement_czk from uhrada_ZP and must declare identical VAT units.
  const nr0468Units = bySourceAndCol.get("uzis-nr-04-68:reimbursement_czk");
  assert.ok(
    nr0468Units && nr0468Units.size === 2,
    "expected 2 NR-04-68 tables with reimbursement_czk"
  );
  for (const [tableName, unit] of nr0468Units) {
    assert.equal(
      unit,
      CZK_UNIT_YEAR_VAT,
      `${tableName}.reimbursement_czk must use CZK_UNIT_YEAR_VAT`
    );
  }

  const codebook = await readFile(path.join(process.cwd(), "data/processed/codebook.csv"), "utf8");
  for (const tableName of [
    "t1d-device-prescribing-by-region",
    "t1d-device-prescribing-by-site-type",
  ]) {
    const line = codebook
      .split(/\r?\n/)
      .find((l) => l.startsWith(`${tableName},reimbursement_czk,`));
    assert.ok(line, `codebook.csv missing ${tableName}.reimbursement_czk`);
    assert.ok(line.includes(CZK_UNIT_YEAR_VAT), `codebook.csv row drifted: ${line}`);
  }
});
