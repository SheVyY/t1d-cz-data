// A late monthly source must open the watch issue on the right day, and never on the day before.
// The clock is pinned, so the test means the same in any month and in January.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { MONTHLY_RHYTHM, overdueSources } from "../../src/source-overdue.ts";

const at = (iso: string) => new Date(iso);
const one = (id: string, ...dates: (string | null)[]) => new Map([[id, dates]]);

test("NR-01-06 is late only after 35 days without a new file", () => {
  const dates = one("uzis-nr-01-06", "Tue, 01 Dec 2026 06:05:59 GMT");
  assert.deepEqual(overdueSources(dates, at("2027-01-05T06:00:00Z")), []);
  const late = overdueSources(dates, at("2027-01-06T07:00:00Z"));
  assert.equal(late.length, 1);
  assert.match(
    late[0]!,
    /^`uzis-nr-01-06`: nejnovější soubor je z 1\. 12\. 2026, tedy 36 dní starý\./
  );
});

test("e-recept counts the newest of its year files, so January does not cry wolf", () => {
  // Old years were rewritten in August; the 2026 file got the December data on 9 January.
  const dates = one(
    "sukl-erecept-vydej",
    "Tue, 25 Aug 2026 10:56:29 GMT",
    "Sat, 09 Jan 2027 17:56:14 GMT",
    null
  );
  assert.deepEqual(overdueSources(dates, at("2027-02-10T12:00:00Z")), []);
  assert.equal(overdueSources(dates, at("2027-02-19T18:00:00Z")).length, 1);
});

test("no readable date means no claim: a failed probe is reported elsewhere", () => {
  assert.deepEqual(
    overdueSources(one("sukl-dlp", null, "not a date"), at("2030-01-01T00:00:00Z")),
    []
  );
  assert.deepEqual(overdueSources(new Map(), at("2030-01-01T00:00:00Z")), []);
});

test("sources outside the monthly rhythm are never checked", () => {
  const old = one("uzis-nr-05-01", "Fri, 31 Oct 2025 09:56:59 GMT");
  assert.deepEqual(overdueSources(old, at("2026-12-10T00:00:00Z")), []);
});

test("every id in the rhythm is a catalogue source and is named in SOURCES.md", () => {
  const catalog = JSON.parse(readFileSync("sources.json", "utf8")) as { sources: { id: string }[] };
  const ids = new Set(catalog.sources.map((s) => s.id));
  const doc = readFileSync("SOURCES.md", "utf8");
  for (const id of Object.keys(MONTHLY_RHYTHM)) {
    assert.ok(ids.has(id), `${id} chybí v sources.json`);
    assert.ok(doc.includes(`\`${id}\``), `${id} chybí v SOURCES.md`);
  }
});

test("the Czech lines carry no long dash", () => {
  const late = overdueSources(
    one("vzp-pzt-poukaz", "Mon, 30 Nov 2026 11:12:09 GMT"),
    at("2027-03-01T00:00:00Z")
  );
  assert.equal(late.length, 1);
  assert.ok(!late[0]!.includes("—"));
});
