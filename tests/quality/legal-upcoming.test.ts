// Look-ahead check of approved law versions (src/legal-upcoming.ts) and the recorded version date.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  compareUpcomingVersion,
  dayAfter,
  sectionText,
  upcomingWarning,
} from "../../src/legal-upcoming.ts";
import { validateEsbirkaResponse, type StatuteSpec } from "../../src/legal-verify.ts";

const NOW = ["§ 39", "Starý text.", "§ 39t", "(1) Limit je 39 kusů.", "§ 40", "Jiný."];
const spec = { requiredSections: ["39t"], requiredContentPatterns: ["39 kusů"] };

test("dayAfter crosses a year and a leap day and rejects a broken date", () => {
  assert.equal(dayAfter("2026-12-31"), "2027-01-01");
  assert.equal(dayAfter("2028-02-28"), "2028-02-29");
  assert.throws(() => dayAfter("31. 12. 2026"), /neplatné datum/);
});

test("sectionText does not mix § 39 with § 39t", () => {
  assert.equal(sectionText(NOW, "39t"), "§ 39t\n(1) Limit je 39 kusů.");
  assert.equal(sectionText(NOW, "39"), "§ 39\nStarý text.");
  assert.equal(sectionText(NOW, "99"), null);
});

test("a change outside the cited sections gives no warning", () => {
  const next = NOW.map((t) => (t === "Jiný." ? "Nový." : t));
  assert.equal(upcomingWarning(compareUpcomingVersion(spec, "2027-01-01", NOW, next)), null);
});

test("a changed limit and a dropped section are both reported with the date", () => {
  const next = NOW.map((t) => t.replace("39 kusů", "52 kusů"));
  const change = compareUpcomingVersion(spec, "2027-01-01", NOW, next);
  assert.deepEqual(change.changed, ["§ 39t"]);
  assert.match(upcomingWarning(change)!, /2027-01-01 changes § 39t and no longer contains/);
  assert.deepEqual(compareUpcomingVersion(spec, "2027-01-01", NOW, ["§ 40"]).missing, [
    "§ 39t",
    "/39 kusů/i",
  ]);
});

test("a recorded version newer than e-Sbírka fails instead of passing", () => {
  const statute: StatuteSpec = {
    id: "x",
    citation: "1/2000 Sb.",
    url: "https://e-sbirka.gov.cz/sb/2000/1",
    eSbirkaPath: "/sb/2000/1",
    lastVerifiedEffectiveFrom: "2026-07-01",
    expectedTitlePattern: "1/2000",
    claimSummary: "",
    ...spec,
  };
  const detail = {
    typZneni: "AKTUALNI",
    uplnaCitace: "Zákon č. 1/2000 Sb.",
    datumUcinnostiZneniOd: "2026-01-01",
  };
  const bad = validateEsbirkaResponse(statute, detail, NOW);
  assert.equal(bad.ok, false);
  assert.match(bad.errors.join(), /does not exist in e-sbirka/);
  const fixed = { ...statute, lastVerifiedEffectiveFrom: "2026-01-01" };
  assert.equal(validateEsbirkaResponse(fixed, detail, NOW).ok, true);
});
