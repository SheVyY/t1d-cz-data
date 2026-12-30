import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  parseWearDays,
  partialPackNote,
  transmitterLifeNote,
  wearDaysError,
} from "../../docs/calculator-input.mjs";
import {
  calculateAnnualCgmBudget,
  filterAndSortVzpRows,
  fmtCzk,
  getCompatibleTransmittersForSensor,
} from "../../docs/explorer-logic.mjs";
import type { VzpDeviceRow } from "../../docs/explorer-logic.mjs";
import {
  buildCalculatorShareUrl,
  decodeCalculatorInputParams,
  encodeCalculatorInputParams,
  translateSearchParamsForLang,
} from "../../docs/page-url.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const vzp = JSON.parse(
  await readFile(path.join(ROOT, "data/processed/vzp-diabetes-devices.json"), "utf8")
) as { rows: VzpDeviceRow[] };
const device = (code: string): VzpDeviceRow => {
  const row = vzp.rows.find((r) => r.vzp_code === code);
  assert.ok(row, `missing ${code}`);
  return row;
};
const plain = (text: string) => text.replace(/[\u00a0\u202f]/g, " ");

test("sensor wear is a whole number from 1 to 30, anything else is an error and never a default", () => {
  assert.deepEqual(["1", "14", " 30 "].map(parseWearDays), [1, 14, 30]);
  for (const bad of ["", "0", "-5", "31", "100", "7.5", "7,5", "1e1", "abc", null, undefined]) {
    assert.equal(parseWearDays(bad), null, String(bad));
  }
  assert.match(wearDaysError("cs"), /od 1 do 30 dní/);
  assert.match(wearDaysError("en"), /from 1 to 30 days/);
});

test("a gap shorter than one pack is explained, a covered year and a longer gap are not", () => {
  const glunovo = calculateAnnualCgmBudget({
    sensor: device("5011964"),
    transmitter: device("5011965"),
    transmitterCountPerYear: 1,
    wearDays: 14,
  });
  assert.equal(glunovo.uncoveredDays, 1, "13 packs of 28 days cover 364 of 365 days");
  const cs = plain(partialPackNote(glunovo, "cs"));
  assert.match(cs, /Bez úhrady: 1 den\./);
  assert.match(cs, /28 dní/);
  assert.match(cs, /27 dní/);
  // The total can also hold copays within the limit, so the note names the pack's own price.
  const withCopays = { ...glunovo, outOfLimitSelfPayCzk: 1500, totalAnnualPatientCostCzk: 2000 };
  assert.match(plain(partialPackNote(withCopays, "cs")), /celé za 1 500 Kč\./);
  assert.match(plain(partialPackNote(withCopays, "en")), /a full pack at .*1,500/);
  assert.match(plain(partialPackNote(glunovo, "en")), /1 day\b.*28 days.*27 days/);
  assert.equal(
    partialPackNote({
      uncoveredPacks: 0,
      uncoveredDays: 0,
      daysPerPack: 28,
      outOfLimitSelfPayCzk: 0,
    }),
    ""
  );
  assert.equal(
    partialPackNote({
      uncoveredPacks: 1,
      uncoveredDays: 28,
      daysPerPack: 28,
      outOfLimitSelfPayCzk: 0,
    }),
    ""
  );
  assert.equal(
    partialPackNote({
      uncoveredPacks: 2,
      uncoveredDays: 29,
      daysPerPack: 28,
      outOfLimitSelfPayCzk: 0,
    }),
    ""
  );
});

test("a transmitter that may outlast the year is counted, and the page says how to leave it out", () => {
  const transmitters = vzp.rows.filter((r) => r.category === "cgm_transmitter_receiver");
  for (const code of ["5011964", "5015990"]) {
    const sensor = device(code);
    const compat = getCompatibleTransmittersForSensor(sensor, transmitters);
    const cost = (transmitterCountPerYear: number) =>
      calculateAnnualCgmBudget({ sensor, transmitter: compat.items[0], transmitterCountPerYear })
        .totalAnnualPatientCostCzk;
    assert.ok(cost(compat.defaultCount) > 0, `${code}: a new transmitter exceeds the limit`);
    assert.equal(cost(0), 0, `${code}: no new transmitter, no copay`);
    for (const locale of ["cs", "en"] as const) {
      assert.match(transmitterLifeNote(compat, 1, locale), /\b0\b/);
      assert.equal(transmitterLifeNote(compat, 0, locale), "");
    }
  }
  const g6 = getCompatibleTransmittersForSensor(device("5006657"), transmitters);
  assert.equal(transmitterLifeNote(g6, 4, "cs"), "", "G6 transmitters last months, not years");
});

test("the shared calculator link carries wear and transmitter, and both languages read it", () => {
  const url = buildCalculatorShareUrl("https://data.sjednickou.cz/docs/pomucky.html#x", {
    sensor: "5006657",
    indication: "standard",
    locale: "cs",
    wearDays: 7,
    transmitter: "5006667",
    transmitterCount: 1,
  });
  const query = new URL(url).search;
  const expected = { wearDays: 7, transmitter: "5006667", transmitterCount: 1 };
  assert.deepEqual(decodeCalculatorInputParams(query), expected);
  assert.equal(new URL(url).searchParams.get("vydrz"), "7");

  const en = translateSearchParamsForLang(query, "en");
  assert.deepEqual(decodeCalculatorInputParams(en), expected);
  assert.equal(new URLSearchParams(en).get("wear"), "7");

  assert.deepEqual(
    decodeCalculatorInputParams("?vydrz=100&vysilac=<script>&ks=9"),
    { wearDays: null, transmitter: "", transmitterCount: null },
    "values the page does not offer are ignored"
  );
  const params = new URLSearchParams("wear=9&transmitter=5006667&count=4&senzor=5006657");
  encodeCalculatorInputParams(params, { locale: "cs" });
  assert.equal(params.toString(), "senzor=5006657", "defaults leave a clean address");
});

test("device search finds words in any order and without spaces, the exact phrase first", () => {
  const search = (query: string) =>
    filterAndSortVzpRows(vzp.rows, {
      category: "cgm_sensor",
      query,
      zeroOnly: false,
      sort: { key: "name", dir: "asc" },
    }).rows.map((r) => `${r.manufacturer_name} ${r.name}`);
  assert.deepEqual(search("g7 dexcom"), search("dexcom g7"));
  assert.ok(search("g7 dexcom").length > 0);
  assert.deepEqual(search("libre3"), search("libre 3"));
  assert.ok(search("libre3").length > 0);
  const abbott = search("abbott libre");
  assert.ok(abbott.length > 0);
  assert.ok(abbott.every((name) => /abbott/i.test(name) && /libre/i.test(name)));
  assert.deepEqual(search("libre dexcom"), [], "every word has to match");
});

test("amounts have two decimal places or none", () => {
  assert.equal(plain(fmtCzk(2213.4, "cs")), "2 213,40 Kč");
  assert.equal(plain(fmtCzk(2213, "cs")), "2 213 Kč");
  assert.equal(plain(fmtCzk(2213.4, "en")), "2,213.40 CZK");
  assert.equal(plain(fmtCzk(0, "cs")), "0 Kč");
});

test("a hit hidden by the zero-copay filter does not narrow the search for the rest", () => {
  const base = device("5011964");
  const row = (vzp_code: string, name: string, max_copay_czk: number) => ({
    ...base,
    vzp_code,
    name,
    max_copay_czk,
  });
  const found = filterAndSortVzpRows([row("1", "ALFA BETA", 100), row("2", "BETA ALFA", 0)], {
    category: base.category,
    query: "alfa beta",
    zeroOnly: true,
    sort: { key: "name", dir: "asc" },
  });
  assert.deepEqual(
    found.rows.map((r) => r.vzp_code),
    ["2"]
  );
});
