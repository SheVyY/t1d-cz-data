import assert from "node:assert/strict";
import { mock, test } from "node:test";
import {
  evaluateSourceProbe,
  fetchForce,
  frozenArchiveState,
  safeHeadRequest,
  type RemoteHeadMeta,
} from "../src/probe.ts";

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
  assert.equal(fetchForce(undefined)("uzis-nr-04-82"), false);
  assert.equal(fetchForce("")("uzis-nr-04-82"), false);
});

test("fetchForce never forces a pinned archive, so a moved upstream copy cannot fail the refresh", () => {
  assert.equal(fetchForce("all")("uzis-nr-04-82-2024", true), false);
  assert.equal(fetchForce("uzis-nr-04-82-2024")("uzis-nr-04-82-2024", true), false);
  assert.equal(fetchForce("all")("uzis-nr-04-82", false), true);
});
