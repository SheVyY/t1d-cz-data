// New data held back by a source that is down must surface after a week, with dates that do not
// change from one check to the next (the watch issue is rewritten only when its text changes).
import assert from "node:assert/strict";
import test from "node:test";
import { LAG_DAYS, lateRefreshes, waitingRefreshes } from "../../src/refresh-lag.ts";

const at = (iso: string) => new Date(iso);
const dlp = {
  key: "sukl-dlp",
  upstream: "Sat, 26 Dec 2026 18:45:45 GMT",
  have: "Fri, 27 Nov 2026 18:45:45 GMT",
};

test("a newer upstream file is late only after LAG_DAYS days", () => {
  assert.equal(LAG_DAYS, 7);
  assert.deepEqual(lateRefreshes([dlp], at("2027-01-02T18:00:00Z")), []);
  const late = lateRefreshes([dlp], at("2027-01-02T19:00:00Z"));
  assert.deepEqual(late, [
    "`sukl-dlp`: u zdroje je soubor z 26. 12. 2026, data jsou ze souboru z 27. 11. 2026.",
  ]);
});

test("the text is the same on every later check", () => {
  const a = lateRefreshes([dlp], at("2027-01-05T00:00:00Z"));
  const b = lateRefreshes([dlp], at("2027-01-20T00:00:00Z"));
  assert.deepEqual(a, b);
  assert.ok(!/\d+ dní/.test(a[0]!));
});

test("no claim without two readable dates or when the data are not older", () => {
  const now = at("2030-01-01T00:00:00Z");
  assert.deepEqual(lateRefreshes([{ ...dlp, have: null }], now), []);
  assert.deepEqual(lateRefreshes([{ ...dlp, upstream: "not a date" }], now), []);
  assert.deepEqual(lateRefreshes([{ ...dlp, have: dlp.upstream }], now), []);
  assert.deepEqual(lateRefreshes([{ ...dlp, upstream: dlp.have, have: dlp.upstream }], now), []);
});

test("the Czech lines carry no long dash", () => {
  const late = lateRefreshes([dlp], at("2027-02-01T00:00:00Z"));
  assert.ok(!late[0]!.includes("—"));
});

test("waitingRefreshes surfaces >7-day updates on defer and on stale fallback (reuseReady=false)", () => {
  const now = at("2027-01-10T00:00:00Z");
  const expected = [
    "`sukl-dlp`: u zdroje je soubor z 26. 12. 2026, data jsou ze souboru z 27. 11. 2026.",
  ];
  assert.deepEqual(waitingRefreshes({ mode: "defer", pending: [dlp], now }), expected);
  assert.deepEqual(
    waitingRefreshes({ mode: "stale", reuseReady: false, pending: [dlp], now }),
    expected
  );
  // While stale reuse succeeds (or before offline check completes), no waiting alarm is raised.
  assert.deepEqual(waitingRefreshes({ mode: "stale", reuseReady: true, pending: [dlp], now }), []);
  assert.deepEqual(waitingRefreshes({ mode: "stale", pending: [dlp], now }), []);
  assert.deepEqual(waitingRefreshes({ mode: "run", pending: [dlp], now }), []);
  assert.deepEqual(waitingRefreshes({ mode: "skip", pending: [dlp], now }), []);
});
