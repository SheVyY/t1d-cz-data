// The breaker that stops asking a dead server, and the dispatcher teardown that ends its retries.
// Both exist because on 11. 12. 2026 an unreachable ÚZIS kept the source check busy for 40 minutes.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { RetryAgent } from "undici";
import { HostBreaker, HostDownError, isConnectionFailure } from "../../src/host-breaker.ts";
import { deferNotes, refreshMode } from "../../src/probe.ts";
import { withDispatcher } from "../../src/retrying-dispatcher.ts";

const coded = (code: string) => Object.assign(new Error(code), { code });

test("isConnectionFailure finds a timeout or a dead connection anywhere in the cause chain", () => {
  assert.equal(isConnectionFailure(coded("UND_ERR_CONNECT_TIMEOUT")), true);
  assert.equal(
    isConnectionFailure(new TypeError("fetch failed", { cause: coded("ECONNRESET") })),
    true
  );
  assert.equal(isConnectionFailure(new DOMException("limit", "TimeoutError")), true);
  assert.equal(
    isConnectionFailure(new AggregateError([new Error("x"), coded("EHOSTUNREACH")])),
    true
  );
  assert.equal(isConnectionFailure(new HostDownError("example.org")), true);
  // An HTTP answer is not a connection failure, nor is a value that is no error at all.
  assert.equal(isConnectionFailure(new Error("HTTP 404")), false);
  assert.equal(isConnectionFailure(coded("ERR_INVALID_URL")), false);
  assert.equal(isConnectionFailure("ECONNRESET"), false);
  assert.equal(isConnectionFailure(null), false);
  // A cause chain deeper than the limit, or one that loops, ends without a match.
  let deep: Error = coded("ECONNRESET");
  for (let i = 0; i < 8; i++) deep = new Error(`wrap ${i}`, { cause: deep });
  assert.equal(isConnectionFailure(deep), false);
  const loop = new Error("loop");
  (loop as { cause?: unknown }).cause = loop;
  assert.equal(isConnectionFailure(loop), false);
});

test("HostBreaker skips a host after two failed connections and reports one line for it", async () => {
  const breaker = new HostBreaker();
  const dead = () => Promise.reject(coded("UND_ERR_CONNECT_TIMEOUT"));
  let sent = 0;
  const counted = () => {
    sent++;
    return dead();
  };
  await assert.rejects(breaker.run("https://a.example/1", counted), {
    code: "UND_ERR_CONNECT_TIMEOUT",
  });
  await assert.rejects(breaker.run("https://a.example/2", counted), {
    code: "UND_ERR_CONNECT_TIMEOUT",
  });
  for (const n of [3, 4, 5]) {
    await assert.rejects(breaker.run(`https://a.example/${n}`, counted), (err: unknown) => {
      assert.ok(err instanceof HostDownError);
      assert.equal(err.host, "a.example");
      return true;
    });
  }
  assert.equal(sent, 2, "no request leaves once the host is down");
  // Another host keeps working.
  assert.equal(await breaker.run("https://b.example/1", async () => "ok"), "ok");
  assert.deepEqual(breaker.down, ["a.example"]);
  assert.deepEqual(breaker.problems(), ["a.example: server neodpověděl, neověřeno 5 adres"]);
});

test("HostBreaker resets the count on any answer, an HTTP error included", async () => {
  const breaker = new HostBreaker();
  const url = "https://c.example/x";
  await assert.rejects(breaker.run(url, () => Promise.reject(coded("ECONNRESET"))));
  assert.equal(await breaker.run(url, async () => 1), 1);
  await assert.rejects(breaker.run(url, () => Promise.reject(coded("ECONNRESET"))));
  await assert.rejects(
    breaker.run(url, () => Promise.reject(new Error("HTTP 503"))),
    /HTTP 503/
  );
  await assert.rejects(breaker.run(url, () => Promise.reject(coded("ECONNRESET"))));
  assert.deepEqual(breaker.down, [], "never two connection failures in a row");
  assert.deepEqual(breaker.problems(), ["c.example: server neodpověděl, neověřeno 3 adresy"]);
});

test("HostBreaker words the count in Czech for one, a few and many addresses", async () => {
  const breaker = new HostBreaker(10);
  const fail = (url: string) => breaker.run(url, () => Promise.reject(coded("ETIMEDOUT")));
  await assert.rejects(fail("https://one.example/"));
  for (let i = 0; i < 2; i++) await assert.rejects(fail("https://two.example/"));
  assert.deepEqual(breaker.problems(), [
    "one.example: server neodpověděl, neověřeno 1 adresa",
    "two.example: server neodpověděl, neověřeno 2 adresy",
  ]);
  assert.deepEqual(breaker.down, [], "a higher limit keeps both hosts open");
});

test("refreshMode runs on change, waits while a source is down and always runs by hand", () => {
  const base = { changed: false, full: false, manual: false, down: [] as string[] };
  assert.equal(refreshMode(base), "skip");
  assert.equal(refreshMode({ ...base, changed: true }), "run");
  assert.equal(refreshMode({ ...base, full: true }), "run");
  assert.equal(refreshMode({ ...base, changed: true, down: ["a.example"] }), "defer");
  assert.equal(refreshMode({ ...base, full: true, down: ["a.example"] }), "defer");
  assert.equal(refreshMode({ ...base, down: ["a.example"] }), "skip", "nothing to refresh");
  assert.equal(refreshMode({ ...base, manual: true, down: ["a.example"] }), "run");
});

test("refreshMode reuses a down host's files only when an answering source changed", () => {
  const base = { changed: true, full: false, manual: false, down: ["a.example"] };
  const reusable = ["a.example", "b.example"];
  assert.equal(refreshMode({ ...base, changedUp: true, reusable }), "stale");
  assert.equal(
    refreshMode({ ...base, changedUp: false, reusable }),
    "defer",
    "only the down host changed"
  );
  assert.equal(
    refreshMode({ ...base, changedUp: true, reusable: ["b.example"] }),
    "defer",
    "host not reusable"
  );
  assert.equal(
    refreshMode({ ...base, down: ["a.example", "c.example"], changedUp: true, reusable }),
    "defer",
    "one of two down hosts is not reusable"
  );
  assert.equal(
    refreshMode({ ...base, full: true, changedUp: true, reusable }),
    "defer",
    "monthly run"
  );
  assert.equal(refreshMode({ ...base, changedUp: true }), "defer", "no reusable list");
  assert.equal(refreshMode({ ...base, manual: true, changedUp: true, reusable }), "run");
  assert.equal(refreshMode({ ...base, down: [], changedUp: true, reusable }), "run");
});

test("withDispatcher destroys its dispatcher after the work, and after a failure too", async () => {
  // A destroyed dispatcher refuses every new request, which is what ends a pending retry.
  const refuses = (dispatcher: RetryAgent) =>
    assert.rejects(
      dispatcher.request({ origin: "http://127.0.0.1:9", path: "/", method: "HEAD" }),
      {
        name: "ClientDestroyedError",
      }
    );
  let kept: RetryAgent | undefined;
  const result = await withDispatcher({ maxRetries: 0 }, async (dispatcher) => {
    kept = dispatcher;
    return "done";
  });
  assert.equal(result, "done");
  assert.ok(kept);
  await refuses(kept);
  kept = undefined;
  await assert.rejects(
    withDispatcher({ maxRetries: 0 }, async (dispatcher) => {
      kept = dispatcher;
      throw new Error("probe failed");
    }),
    /probe failed/
  );
  assert.ok(kept);
  await refuses(kept);
});

test("refreshMode never builds on GitHub without the Czech-only hosts, even by hand", () => {
  // Their files can never be in the Actions cache, so reuse is impossible and a build would fail.
  const away = ["datanzis.uzis.gov.cz"];
  const base = { changed: true, full: false, manual: false, down: [] as string[], away };
  assert.equal(refreshMode(base), "defer");
  assert.equal(refreshMode({ ...base, changedUp: true, reusable: away }), "defer");
  assert.equal(refreshMode({ ...base, manual: true, full: true }), "defer");
  assert.equal(refreshMode({ ...base, changed: false }), "skip");
  assert.equal(refreshMode({ ...base, away: [] }), "run");
});

test("deferNotes stay quiet when only the Czech-only split holds the refresh back", () => {
  assert.deepEqual(deferNotes({ mode: "defer", full: true, down: [] }), []);
  assert.deepEqual(deferNotes({ mode: "run", full: false, down: [] }), []);
  assert.match(deferNotes({ mode: "defer", full: true, down: ["a.example"] })[0]!, /Měsíční/);
  assert.match(deferNotes({ mode: "defer", full: false, down: ["a.example"] })[0]!, /počká/);
  assert.match(deferNotes({ mode: "stale", full: false, down: ["a.example"] })[0]!, /jeho data/);
  assert.match(deferNotes({ mode: "stale", full: false, down: ["a", "b"] })[0]!, /a, b: jejich/);
});

test("HostBreaker reports only the hosts a run is responsible for", async () => {
  const breaker = new HostBreaker();
  const dead = () => Promise.reject(coded("ECONNRESET"));
  for (const url of ["https://a.example/1", "https://b.example/1"]) {
    await breaker.run(url, dead).catch(() => {});
  }
  assert.equal(breaker.problems().length, 2);
  assert.deepEqual(
    breaker.problems((host) => host === "b.example"),
    ["b.example: server neodpověděl, neověřeno 1 adresa"]
  );
});
