import assert from "node:assert/strict";
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { mock, test } from "node:test";
import {
  assertAllowedUrl,
  isRedirectStatus,
  safeDownloadFile,
  safeFetchText,
  sha256File,
  shouldSkipRemoteCheck,
  verifyMagicBytes,
} from "../../src/safe-fetch.ts";

test("assertAllowedUrl allows only official HTTPS Czech public hosts", () => {
  assert.equal(
    assertAllowedUrl("https://datanzis.uzis.gov.cz/data/NR-04-NRHZS/NR-04-82/test.csv.gz").hostname,
    "datanzis.uzis.gov.cz"
  );
  assert.equal(
    assertAllowedUrl(
      "https://media.vzpstatic.cz/media/Default/dokumenty/ciselniky/zp/pzt1151p.xlsx"
    ).hostname,
    "media.vzpstatic.cz"
  );

  assert.equal(
    assertAllowedUrl(
      "https://data.mzcr.cz/data/distribuce/469/Otevrena-data-NR-05-01-hospitalizacni-pripady-dlouhodoba-casova-rada.csv.gz"
    ).hostname,
    "data.mzcr.cz"
  );

  assert.equal(
    assertAllowedUrl("https://opendata.sukl.gov.cz/soubory/ERECEPT_HISTORIE/erecept_vydej_2025.zip")
      .hostname,
    "opendata.sukl.gov.cz"
  );

  assert.throws(() => assertAllowedUrl("http://datanzis.uzis.gov.cz/file.csv"), /HTTPS/);
  assert.throws(() => assertAllowedUrl("https://www.vzp.cz:8443/path"), /port/);
  assert.throws(() => assertAllowedUrl("https://user:pass@www.vzp.cz/path"), /Přihlašovací/);
  assert.throws(() => assertAllowedUrl("https://evil.example.com/payload.gz"), /povolených/);
  assert.throws(() => assertAllowedUrl("https://127.0.0.1/internal"), /povolených/);
  assert.throws(() => assertAllowedUrl("not-a-url"), /Neplatná URL/);
});

test("verifyMagicBytes rejects HTML error pages disguised as gzip, xlsx, or csv", () => {
  const html = Buffer.from("<!DOCTYPE html><html><body>404</body></html>");
  assert.equal(verifyMagicBytes(html, "gzip"), false);
  assert.equal(verifyMagicBytes(html, "xlsx"), false);
  assert.equal(verifyMagicBytes(html, "csv"), false);

  assert.equal(verifyMagicBytes(Buffer.from([0x1f, 0x8b, 0x08, 0x00]), "gzip"), true);
  assert.equal(verifyMagicBytes(Buffer.from([0x50, 0x4b, 0x03, 0x04]), "xlsx"), true);
  assert.equal(verifyMagicBytes(html, "zip"), false);
  assert.equal(verifyMagicBytes(Buffer.from([0x50, 0x4b, 0x03, 0x04]), "zip"), true);
  assert.equal(verifyMagicBytes(Buffer.from("rok,ctvrtleti,kod\n2025,1,5012345"), "csv"), true);
});

test("isRedirectStatus treats 304 Not Modified as non-redirect and only follows real 3xx redirects", () => {
  for (const s of [301, 302, 303, 307, 308]) {
    assert.equal(isRedirectStatus(s), true);
  }
  for (const s of [200, 304, 404, 500]) {
    assert.equal(isRedirectStatus(s), false);
  }
});

test("shouldSkipRemoteCheck respects immutable archives, cadence TTL, URL changes, and force", () => {
  const now = Date.parse("2026-11-25T12:00:00Z");
  const url = "https://datanzis.uzis.gov.cz/data/NR-04-NRHZS/NR-04-82/Archiv/2024.csv.gz";

  // Immutable cached archive skips network completely
  assert.equal(
    shouldSkipRemoteCheck({
      policy: "immutable",
      hasLocalFile: true,
      previousFetchedAt: "2025-01-01T00:00:00Z",
      previousUrl: url,
      targetUrl: url,
      nowMs: now,
    }).skip,
    true
  );

  // Force overrides cache
  assert.equal(
    shouldSkipRemoteCheck({
      policy: "immutable",
      hasLocalFile: true,
      previousFetchedAt: "2026-11-25T11:00:00Z",
      previousUrl: url,
      targetUrl: url,
      force: true,
      nowMs: now,
    }).skip,
    false
  );

  // Yearly source fetched 5 days ago stays cached; 40 days ago expires
  assert.equal(
    shouldSkipRemoteCheck({
      policy: "yearly",
      hasLocalFile: true,
      previousFetchedAt: "2026-11-20T12:00:00Z",
      previousUrl: url,
      targetUrl: url,
      nowMs: now,
    }).skip,
    true
  );
  assert.equal(
    shouldSkipRemoteCheck({
      policy: "yearly",
      hasLocalFile: true,
      previousFetchedAt: "2026-10-10T12:00:00Z",
      previousUrl: url,
      targetUrl: url,
      nowMs: now,
    }).skip,
    false
  );
  // Future fetchedAt timestamp must never permanently suppress network checks
  assert.equal(
    shouldSkipRemoteCheck({
      policy: "yearly",
      hasLocalFile: true,
      previousFetchedAt: "2027-01-01T12:00:00Z",
      previousUrl: url,
      targetUrl: url,
      nowMs: now,
    }).skip,
    false
  );

  // URL change always re-fetches
  assert.equal(
    shouldSkipRemoteCheck({
      policy: "monthly",
      hasLocalFile: true,
      previousFetchedAt: "2026-11-25T11:55:00Z",
      previousUrl: "https://media.vzpstatic.cz/pzt1150p.xlsx",
      targetUrl: "https://media.vzpstatic.cz/pzt1151p.xlsx",
      nowMs: now,
    }).skip,
    false
  );
});

test("safeDownloadFile enforces allowlist before cache/mkdir, rejects cross-host redirects, verifies SHA-256 on 304, and enforces maxBytes", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "t1d-safefetch-"));
  try {
    // 1. Disallowed URL is rejected immediately even when previous cache matches
    await assert.rejects(
      () =>
        safeDownloadFile({
          url: "https://evil.example/data.csv",
          destPath: path.join(dir, "never", "out.csv"),
          format: "csv",
          policy: "immutable",
          politenessDelayMs: 0,
        }),
      /Doména není na seznamu/
    );

    const dest = path.join(dir, "sample.csv");
    const validCsv = "a,b\n1,2\n";
    const allowedUrl = "https://datanzis.uzis.gov.cz/data/test.csv";

    // 2. Redirect to disallowed host is blocked
    {
      const m = mock.method(globalThis, "fetch", async () => {
        return new Response(null, {
          status: 302,
          headers: { location: "https://evil.example/steal.csv" },
        });
      });
      try {
        await assert.rejects(
          () =>
            safeDownloadFile({
              url: allowedUrl,
              destPath: dest,
              format: "csv",
              politenessDelayMs: 0,
            }),
          /Doména není na seznamu/
        );
      } finally {
        m.mock.restore();
      }
    }

    // 3. Successful download + immutable cache hit + tampered cache re-download
    let calls = 0;
    {
      const m = mock.method(globalThis, "fetch", async () => {
        calls += 1;
        return new Response(validCsv, { status: 200, headers: { etag: '"v1"' } });
      });
      try {
        const first = await safeDownloadFile({
          url: allowedUrl,
          destPath: dest,
          format: "csv",
          policy: "immutable",
          politenessDelayMs: 0,
        });
        assert.equal(first.skippedNetwork, false);
        assert.equal(first.sha256, await sha256File(dest));

        // Unchanged file skips network completely
        const cached = await safeDownloadFile({
          url: allowedUrl,
          destPath: dest,
          format: "csv",
          policy: "immutable",
          politenessDelayMs: 0,
          previous: {
            url: allowedUrl,
            finalUrl: allowedUrl,
            sha256: first.sha256,
            fetchedAt: first.fetchedAt,
          },
        });
        assert.equal(cached.skippedNetwork, true);
        assert.equal(calls, 1);

        // Tampered local file fails SHA-256 verification and triggers clean re-download
        await writeFile(dest, "corrupted,data\n");
        const repaired = await safeDownloadFile({
          url: allowedUrl,
          destPath: dest,
          format: "csv",
          policy: "immutable",
          politenessDelayMs: 0,
          previous: {
            url: allowedUrl,
            finalUrl: allowedUrl,
            sha256: first.sha256,
            fetchedAt: first.fetchedAt,
          },
        });
        assert.equal(repaired.skippedNetwork, false);
        assert.equal(calls, 2);
      } finally {
        m.mock.restore();
      }
    }

    // 4. maxBytes enforcement on safeFetchText
    {
      const m = mock.method(globalThis, "fetch", async () => {
        return new Response("x".repeat(200), { status: 200 });
      });
      try {
        await assert.rejects(() => safeFetchText(allowedUrl, 5000, 0, 50), /překročila limit/);
      } finally {
        m.mock.restore();
      }
    }

    // 5. A stream cut below fetch fails once here: resuming it is the shared dispatcher's job
    //    (tests/download-resume.test.ts), so no second request and no temp file is left behind.
    {
      let streamCalls = 0;
      const destRetry = path.join(dir, "retry-stream.csv");
      const m = mock.method(globalThis, "fetch", async () => {
        streamCalls += 1;
        const broken = new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(new TextEncoder().encode("a,b\n"));
            controller.error(new TypeError("terminated"));
          },
        });
        return new Response(broken, { status: 200 });
      });
      try {
        await assert.rejects(
          () =>
            safeDownloadFile({
              url: allowedUrl,
              destPath: destRetry,
              format: "csv",
              politenessDelayMs: 0,
              timeoutMs: 10_000,
            }),
          /terminated/
        );
        assert.equal(streamCalls, 1);
        assert.deepEqual(
          (await readdir(dir)).filter((f) => f.endsWith(".tmp")),
          []
        );
      } finally {
        m.mock.restore();
      }
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
