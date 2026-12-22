import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { hostnameOf, runByHost } from "../../src/host-queue.ts";
import {
  evaluateSourceProbe,
  fetchForce,
  frozenArchiveState,
  safeHeadRequest,
  type RemoteHeadMeta,
} from "../../src/probe.ts";
import { shouldSkipRemoteCheck } from "../../src/safe-fetch.ts";
import {
  CLOSED_SUKL_YEAR_TTL_HOURS,
  isClosedSuklYear,
  isQuarterlyRefreshMonth,
  SUKL_ERECEPT_ID,
} from "../../src/sukl-sources.ts";

test("evaluateSourceProbe detects URL, ETag, Last-Modified, and size changes without false positives", () => {
  const baseUrl = "https://datanzis.uzis.gov.cz/data/NR-01-NRPZS/NR-01-06/nrpzs.csv";
  const prev = {
    finalUrl: baseUrl,
    bytes: 27_000_000,
    etag: '"abc-1"',
    lastModified: "Tue, 01 Nov 2026 06:00:00 GMT",
  };
  const sameRemote: RemoteHeadMeta = {
    finalUrl: baseUrl,
    status: 200,
    etag: '"abc-1"',
    lastModified: "Tue, 01 Nov 2026 06:00:00 GMT",
    contentLength: 27_000_000,
  };

  assert.deepEqual(evaluateSourceProbe(prev, sameRemote), { changed: false, reason: "unchanged" });
  assert.deepEqual(evaluateSourceProbe(undefined, sameRemote), {
    changed: true,
    reason: "missing_provenance",
  });
  assert.deepEqual(
    evaluateSourceProbe(prev, {
      ...sameRemote,
      finalUrl: "https://media.vzpstatic.cz/media/Default/dokumenty/ciselniky/zp/pzt1152p.xlsx",
    }),
    { changed: true, reason: "url_changed" }
  );
  assert.deepEqual(evaluateSourceProbe(prev, { ...sameRemote, etag: '"abc-2"' }), {
    changed: true,
    reason: "etag_changed",
  });
  assert.deepEqual(
    evaluateSourceProbe(prev, {
      ...sameRemote,
      etag: null,
      lastModified: "Wed, 02 Dec 2026 06:00:00 GMT",
    }),
    { changed: true, reason: "last_modified_changed" }
  );
  assert.deepEqual(
    evaluateSourceProbe(prev, {
      ...sameRemote,
      etag: null,
      lastModified: null,
      contentLength: 27_001_500,
    }),
    { changed: true, reason: "size_changed" }
  );
});

test("safeHeadRequest enforces allowlist on initial URL and redirects", async () => {
  await assert.rejects(
    () => safeHeadRequest("https://evil.example/file.csv", 5000, 0),
    /Doména není na seznamu/
  );

  const m = mock.method(globalThis, "fetch", async (input: unknown, init?: RequestInit) => {
    assert.equal(init?.method, "HEAD");
    if (String(input).includes("redirect")) {
      return new Response(null, {
        status: 302,
        headers: { location: "https://evil.example/leak.csv" },
      });
    }
    return new Response(null, {
      status: 200,
      headers: {
        etag: '"v1"',
        "last-modified": "Thu, 22 Oct 2026 06:28:48 GMT",
        "content-length": "12345",
      },
    });
  });

  try {
    await assert.rejects(
      () => safeHeadRequest("https://datanzis.uzis.gov.cz/redirect", 5000, 0),
      /Doména není na seznamu/
    );
    const meta = await safeHeadRequest("https://datanzis.uzis.gov.cz/data/ok.csv.gz", 5000, 0);
    assert.equal(meta.status, 200);
    assert.equal(meta.etag, '"v1"');
    assert.equal(meta.contentLength, 12345);
  } finally {
    m.mock.restore();
  }
});

test("frozenArchiveState waits for a person on a revised archive and refetches after a new pin", () => {
  const same = { changed: false, reason: "unchanged" } as const;
  const moved = { changed: true, reason: "etag_changed" } as const;
  assert.equal(frozenArchiveState("aaa", "aaa", same), "same");
  assert.equal(frozenArchiveState("aaa", "aaa", moved), "revised");
  assert.equal(frozenArchiveState(undefined, "aaa", moved), "revised");
  // The owner wrote the new checksum into sources.json: rebuild, whatever HEAD says.
  assert.equal(frozenArchiveState("bbb", "aaa", same), "refetch");
  // A newly catalogued archive has no build yet.
  assert.equal(frozenArchiveState("ccc", undefined, same), "refetch");
});

test("fetchForce forces the keys the probe saw change, or everything with all", () => {
  const some = fetchForce(" uzis-nr-04-82, sukl-erecept-vydej-2026 ,");
  assert.equal(some("uzis-nr-04-82"), true);
  assert.equal(some("sukl-erecept-vydej-2026"), true);
  assert.equal(some("uzis-nr-04-80"), false);
  assert.equal(fetchForce("all")("vzp-pzt-2031"), true);
  assert.equal(fetchForce("all")("uzis-nr-04-82-2024", true), false);
  assert.equal(fetchForce(undefined)("uzis-nr-04-82"), false);
  assert.equal(fetchForce("")("uzis-nr-04-82"), false);
});

test("fetchForce monthly mode rechecks closed SÚKL eRecept years quarterly unless probe saw a change (#16)", () => {
  const feb = new Date("2026-02-01T07:23:00Z");
  const apr = new Date("2026-04-01T07:23:00Z");
  assert.equal(isQuarterlyRefreshMonth(feb), false);
  assert.equal(isQuarterlyRefreshMonth(apr), true);
  const suklTarget = (year: number) => ({ key: `${SUKL_ERECEPT_ID}-${year}`, year });
  assert.equal(isClosedSuklYear(suklTarget(2024), 2026), true);
  assert.equal(isClosedSuklYear(suklTarget(2025), 2026), false);
  assert.equal(isClosedSuklYear(suklTarget(2026), 2026), false);
  assert.equal(isClosedSuklYear({ key: "uzis-nr-04-82", year: 2024 }, 2026), false);

  const monthlyOnly = fetchForce("monthly");
  // Non-quarterly month (Feb): active years (2025, 2026) and non-SUKL sources are forced; closed years skip.
  assert.equal(monthlyOnly("uzis-nr-18-01", false, { year: null, now: feb }), true);
  assert.equal(monthlyOnly("sukl-erecept-vydej-2026", false, { year: 2026, now: feb }), true);
  assert.equal(monthlyOnly("sukl-erecept-vydej-2025", false, { year: 2025, now: feb }), true);
  assert.equal(monthlyOnly("sukl-erecept-vydej-2024", false, { year: 2024, now: feb }), false);
  assert.equal(monthlyOnly("sukl-erecept-vydej-2018", false, { year: 2018, now: feb }), false);
  // Quarterly month (Apr): closed years are force-verified too.
  assert.equal(monthlyOnly("sukl-erecept-vydej-2024", false, { year: 2024, now: apr }), true);
  // Explicit header change from daily probe still forces a closed year even in February.
  const monthlyPlusChanged = fetchForce("monthly,sukl-erecept-vydej-2019");
  assert.equal(
    monthlyPlusChanged("sukl-erecept-vydej-2019", false, { year: 2019, now: feb }),
    true
  );
  assert.equal(
    monthlyPlusChanged("sukl-erecept-vydej-2018", false, { year: 2018, now: feb }),
    false
  );
  // A person's --full run ('all') always forces closed years regardless of month.
  assert.equal(fetchForce("all")("sukl-erecept-vydej-2018", false, { year: 2018, now: feb }), true);

  // ttlHoursOverride keeps closed SÚKL files cached between quarterly refreshes (e.g. 40 days old).
  const fortyDaysLater = Date.parse("2026-02-10T07:23:00Z");
  const skip = shouldSkipRemoteCheck({
    policy: "monthly",
    hasLocalFile: true,
    previousFetchedAt: "2026-01-01T07:23:00Z",
    previousUrl: "https://opendata.sukl.gov.cz/soubory/ERECEPT_HISTORIE/erecept_vydej_2024.zip",
    targetUrl: "https://opendata.sukl.gov.cz/soubory/ERECEPT_HISTORIE/erecept_vydej_2024.zip",
    force: false,
    ttlHoursOverride: CLOSED_SUKL_YEAR_TTL_HOURS,
    nowMs: fortyDaysLater,
  });
  assert.deepEqual(skip, { skip: true, reason: "within_quarterly_closed_ttl" });
});

test("runByHost runs distinct hosts concurrently, keeps same-host work sequential, and preserves input order (#16)", async () => {
  assert.equal(hostnameOf("https://OpenData.SUKL.gov.cz/a.zip"), "opendata.sukl.gov.cz");
  assert.deepEqual(
    await runByHost(
      [],
      () => "",
      async (x) => x
    ),
    []
  );

  const items = [
    { id: "a1", host: "host-a" },
    { id: "b1", host: "host-b" },
    { id: "a2", host: "host-a" },
    { id: "b2", host: "host-b" },
  ];
  const inFlight = new Map<string, number>();
  let maxTotalInFlight = 0;
  let totalInFlight = 0;
  const hostOrder: Record<string, string[]> = { "host-a": [], "host-b": [] };

  const results = await runByHost(
    items,
    (x) => x.host,
    async (x) => {
      const hCount = (inFlight.get(x.host) ?? 0) + 1;
      assert.equal(hCount, 1, `host ${x.host} must never have >1 concurrent request`);
      inFlight.set(x.host, hCount);
      totalInFlight++;
      if (totalInFlight > maxTotalInFlight) maxTotalInFlight = totalInFlight;
      hostOrder[x.host]!.push(x.id);
      await new Promise((r) => setTimeout(r, 15));
      inFlight.set(x.host, (inFlight.get(x.host) ?? 1) - 1);
      totalInFlight--;
      return `done:${x.id}`;
    }
  );

  assert.deepEqual(results, ["done:a1", "done:b1", "done:a2", "done:b2"]);
  assert.deepEqual(hostOrder["host-a"], ["a1", "a2"]);
  assert.deepEqual(hostOrder["host-b"], ["b1", "b2"]);
  assert.equal(maxTotalInFlight, 2, "distinct hosts should overlap concurrently");
});

test("fetchForce never forces a pinned archive, so a moved upstream copy cannot fail the refresh", () => {
  assert.equal(fetchForce("all")("uzis-nr-04-82-2024", true), false);
  assert.equal(fetchForce("uzis-nr-04-82-2024")("uzis-nr-04-82-2024", true), false);
  assert.equal(fetchForce("all")("uzis-nr-04-82", false), true);
});
