import assert from "node:assert/strict";
import { test } from "node:test";
import {
  SUKL_DLP_ID,
  SUKL_ERECEPT_ID,
  canSkipMissingYear,
  dlpTarget,
  targetsFor,
  yearTargets,
} from "../../src/sukl-sources.ts";

const erecept = {
  id: SUKL_ERECEPT_ID,
  firstYear: 2018,
  url: "https://opendata.sukl.gov.cz/soubory/ERECEPT_HISTORIE/erecept_vydej_{YYYY}.zip",
} as never;
const dlp = {
  id: SUKL_DLP_ID,
  url: "https://opendata.sukl.gov.cz/katalog-otevrenych-dat/databaze-lecivych-pripravku-dlp",
  indexUrl: "https://opendata.sukl.gov.cz/katalog-otevrenych-dat/databaze-lecivych-pripravku-dlp",
} as never;
const html =
  '<a href="/soubory/SOD20261027/DLP20261027.zip">a</a><a href="/soubory/SOD20261127/DLP20261127.zip">b</a>';

test("yearTargets expands firstYear..currentYear with year in key and file", () => {
  const t = yearTargets(erecept, 2020);
  assert.deepEqual(
    t.map((x) => x.key),
    ["sukl-erecept-vydej-2018", "sukl-erecept-vydej-2019", "sukl-erecept-vydej-2020"]
  );
  assert.equal(t[2]!.filename, "sukl-erecept-vydej-2020.zip");
  assert.ok(t[2]!.url.endsWith("erecept_vydej_2020.zip"));
});

test("yearTargets rejects a source without template or firstYear", () => {
  assert.throws(() => yearTargets({ id: "x", url: "https://a/b.zip" } as never, 2020));
  assert.throws(() => yearTargets(erecept, 2017));
});

test("canSkipMissingYear only for a 404 of the current year", () => {
  const [first, current] = [yearTargets(erecept, 2026)[0]!, yearTargets(erecept, 2026).at(-1)!];
  assert.equal(canSkipMissingYear(current, 2026, new Error("HTTP 404 x")), true);
  assert.equal(canSkipMissingYear(current, 2026, new Error("HTTP 500 x")), false);
  assert.equal(canSkipMissingYear(first, 2026, new Error("HTTP 404 x")), false);
});

test("dlpTarget picks the newest link and needs an indexUrl", async () => {
  const t = await dlpTarget(dlp, async () => html);
  assert.equal(t.key, "sukl-dlp");
  assert.equal(t.filename, "sukl-dlp.zip");
  assert.ok(t.url.endsWith("/soubory/SOD20261127/DLP20261127.zip"));
  await assert.rejects(dlpTarget({ id: "sukl-dlp" } as never, async () => html));
});

test("targetsFor dispatches by id and rejects unknown ids", async () => {
  assert.equal((await targetsFor(erecept, 2019, async () => html)).length, 2);
  assert.equal((await targetsFor(dlp, 2019, async () => html)).length, 1);
  await assert.rejects(targetsFor({ id: "other" } as never, 2019, async () => html));
});
