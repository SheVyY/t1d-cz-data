// Failure paths of the hardened fetcher: timeouts that must name the file (#263), redirect limits
// and every check that has to stop a bad download before it replaces a cached register.
import assert from "node:assert/strict";
import { mkdtemp, readdir, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { mock, test } from "node:test";
import {
  describeTimeout,
  readManifestIfExists,
  safeDownloadFile,
  safeFetchText,
  sha256File,
} from "../../src/safe-fetch.ts";

const url = "https://datanzis.uzis.gov.cz/data/test.csv";
const validCsv = "a,b\n1,2\n";
type FetchHandler = (input: unknown, init?: RequestInit) => Promise<Response>;

async function withFetch<T>(
  handler: FetchHandler,
  run: (calls: () => RequestInit[]) => Promise<T>
): Promise<T> {
  const m = mock.method(globalThis, "fetch", handler);
  try {
    return await run(() => m.mock.calls.map((c) => (c.arguments[1] ?? {}) as RequestInit));
  } finally {
    m.mock.restore();
  }
}

async function withTempDir(run: (dir: string) => Promise<void>): Promise<void> {
  const dir = await mkdtemp(path.join(os.tmpdir(), "t1d-safefetch-branches-"));
  try {
    await run(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** Rejects with the abort reason, like the real fetch when `AbortSignal.timeout` fires. */
function untilAborted(signal: AbortSignal | null | undefined): Promise<never> {
  return new Promise((_, reject) => {
    signal?.addEventListener("abort", () => reject(signal.reason), { once: true });
  });
}

function chunkedBody(chunks: string[]): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const c of chunks) controller.enqueue(new TextEncoder().encode(c));
      controller.close();
    },
  });
}

test("describeTimeout names the URL and the limit and passes other errors through", () => {
  const reason = new DOMException("The operation was aborted due to timeout", "TimeoutError");
  const named = describeTimeout(reason, 600_000, url) as Error;
  assert.match(named.message, /Vypršel celkový časový limit \(600000 ms\) pro .*test\.csv/);
  assert.equal(named.cause, reason);
  const other = new Error("jiná chyba");
  assert.equal(describeTimeout(other, 1, url), other);
  assert.equal(describeTimeout(null, 1, url), null);
});

test("a body that stalls past the deadline fails with the file name and leaves no temp file", async () => {
  await withTempDir(async (dir) => {
    const dest = path.join(dir, "slow.csv");
    await withFetch(
      async (_input, init) => {
        const signal = init?.signal;
        const body = new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(new TextEncoder().encode("a,b\n"));
            signal?.addEventListener("abort", () => controller.error(signal.reason), {
              once: true,
            });
          },
        });
        return new Response(body, { status: 200 });
      },
      async (calls) => {
        await assert.rejects(
          () =>
            safeDownloadFile({
              url,
              destPath: dest,
              format: "csv",
              politenessDelayMs: 0,
              timeoutMs: 300,
            }),
          /Vypršel celkový časový limit \(300 ms\) pro .*test\.csv/
        );
        assert.equal(calls().length, 1, "a timeout is not retried");
      }
    );
    assert.deepEqual(await readdir(dir), []);
  });
});

test("safeFetchText names the URL when the server never answers", async () => {
  await withFetch(
    (_input, init) => untilAborted(init?.signal),
    async () => {
      await assert.rejects(
        () => safeFetchText(url, 300, 0),
        /Vypršel celkový časový limit \(300 ms\) pro .*test\.csv/
      );
    }
  );
});

test("a network error that reaches the fetcher is thrown as is: retrying is the dispatcher's job", async () => {
  await withFetch(
    async () => {
      throw new TypeError("fetch failed");
    },
    async (calls) => {
      await assert.rejects(() => safeFetchText(url, 400, 0), /fetch failed/);
      assert.equal(calls().length, 1);
    }
  );
});

test("redirects without Location or in an endless chain are refused", async () => {
  await withFetch(
    async () => new Response(null, { status: 302 }),
    async () => {
      await assert.rejects(() => safeFetchText(url, 5000, 0), /Redirect bez hlavičky Location/);
    }
  );
  await withFetch(
    async () => new Response(null, { status: 302, headers: { location: "/data/next.csv" } }),
    async (calls) => {
      await assert.rejects(() => safeFetchText(url, 5000, 0), /Příliš mnoho přesměrování/);
      assert.equal(calls().length, 4);
    }
  );
});

test("politeness delay spaces two requests to the same host", async () => {
  const sukl = "https://opendata.sukl.gov.cz/soubory/test.csv";
  await withFetch(
    async () => new Response("ok", { status: 200 }),
    async () => {
      await safeFetchText(sukl, 5000, 60);
      const started = Date.now();
      await safeFetchText(sukl, 5000, 60);
      assert.ok(Date.now() - started >= 40, "the second request waited for its slot");
    }
  );
});

test("safeFetchText refuses error statuses and a declared oversize body", async () => {
  await withFetch(
    async () => new Response("nenalezeno", { status: 404 }),
    async () => {
      await assert.rejects(() => safeFetchText(url, 5000, 0), /Stažení selhalo \(404\)/);
    }
  );
  await withFetch(
    async () => new Response("a,b\n", { status: 200, headers: { "content-length": "999" } }),
    async () => {
      await assert.rejects(() => safeFetchText(url, 5000, 0, 10), /překračuje limit 10 B/);
    }
  );
});

test("a cross-host redirect drops conditional headers and 304 keeps the verified file", async () => {
  await withTempDir(async (dir) => {
    const dest = path.join(dir, "cached.csv");
    await writeFile(dest, validCsv);
    const sha256 = await sha256File(dest);
    const mirror = "https://data.mzcr.cz/mirror/test.csv";
    let n = 0;
    await withFetch(
      async () => {
        n += 1;
        return n === 1
          ? new Response(null, { status: 302, headers: { location: mirror } })
          : new Response(null, { status: 304, headers: { etag: '"v2"' } });
      },
      async (calls) => {
        const result = await safeDownloadFile({
          url,
          destPath: dest,
          format: "csv",
          politenessDelayMs: 0,
          previous: {
            url,
            finalUrl: url,
            sha256,
            etag: '"v1"',
            lastModified: "Mon, 01 Dec 2026 00:00:00 GMT",
            fetchedAt: "2026-01-01T00:00:00Z",
          },
        });
        assert.equal(result.notModified, true);
        assert.equal(result.skippedNetwork, false);
        assert.equal(result.finalUrl, mirror);
        assert.equal(result.etag, '"v2"');
        assert.equal(result.lastModified, "Mon, 01 Dec 2026 00:00:00 GMT");
        const [first, second] = calls().map((c) => c.headers as Record<string, string>);
        assert.equal(first?.["if-none-match"], '"v1"');
        assert.equal(second?.["if-none-match"], undefined, "no cache headers to another host");
      }
    );
  });
});

test("304 over a local file that no longer matches the manifest forces a clean download", async () => {
  await withTempDir(async (dir) => {
    const dest = path.join(dir, "diverged.csv");
    await writeFile(dest, validCsv);
    const goodSha = await sha256File(dest);
    await writeFile(dest, "stara,data\n");
    const customDispatcher = {} as NonNullable<
      Parameters<typeof safeDownloadFile>[0]["dispatcher"]
    >;
    let n = 0;
    await withFetch(
      async () => {
        n += 1;
        return n === 1
          ? new Response(null, { status: 304 })
          : new Response(validCsv, { status: 200 });
      },
      async (calls) => {
        const result = await safeDownloadFile({
          url,
          destPath: dest,
          format: "csv",
          politenessDelayMs: 0,
          dispatcher: customDispatcher,
          previous: { url, sha256: goodSha, etag: '"v1"', fetchedAt: "2026-01-01T00:00:00Z" },
        });
        assert.equal(result.notModified, false);
        assert.equal(result.sha256, goodSha);
        const secondInit = calls()[1] as RequestInit & { dispatcher?: unknown };
        const second = secondInit?.headers as Record<string, string>;
        assert.equal(second["if-none-match"], undefined, "the forced download is unconditional");
        assert.equal(
          secondInit?.dispatcher,
          customDispatcher,
          "forced re-download after 304 hash mismatch preserves custom dispatcher"
        );
      }
    );
  });
});

test("bad downloads are refused before they replace the cached file", async () => {
  const cases: { name: string; response: () => Response; opts?: object; error: RegExp }[] = [
    { name: "HTTP 404", response: () => new Response("x", { status: 404 }), error: /HTTP 404/ },
    {
      name: "declared size over the limit",
      response: () => new Response(validCsv, { status: 200, headers: { "content-length": "999" } }),
      opts: { maxBytes: 10 },
      error: /překračuje povolený limit 10 B/,
    },
    {
      name: "streamed size over the limit",
      response: () => new Response(chunkedBody(["a,b,c\n", "1,2,3\n", "4,5,6\n"]), { status: 200 }),
      opts: { maxBytes: 10 },
      error: /Stream překročil limit 10 B/,
    },
    {
      name: "HTML page instead of gzip",
      response: () => new Response("<!doctype html><p>údržba</p>", { status: 200 }),
      opts: { format: "gzip" },
      error: /neodpovídá očekávanému formátu 'gzip'/,
    },
    {
      name: "empty body",
      response: () => new Response(chunkedBody([]), { status: 200 }),
      error: /neodpovídá očekávanému formátu 'csv'/,
    },
    {
      name: "pinned digest mismatch",
      response: () => new Response(validCsv, { status: 200 }),
      opts: { expectedSha256: "0".repeat(64) },
      error: /Nesoulad připnutého SHA-256/,
    },
  ];
  for (const c of cases) {
    await withTempDir(async (dir) => {
      const dest = path.join(dir, "out.csv");
      await withFetch(
        async () => c.response(),
        async () => {
          await assert.rejects(
            () =>
              safeDownloadFile({
                url,
                destPath: dest,
                format: "csv",
                politenessDelayMs: 0,
                ...c.opts,
              }),
            c.error,
            c.name
          );
        }
      );
      assert.deepEqual(await readdir(dir), [], `${c.name}: no file and no temp file left`);
    });
  }
});

test("an exhausted deadline stops before any request", async () => {
  await withTempDir(async (dir) => {
    await withFetch(
      async () => new Response(validCsv, { status: 200 }),
      async (calls) => {
        await assert.rejects(
          () =>
            safeDownloadFile({
              url,
              destPath: path.join(dir, "late.csv"),
              format: "csv",
              politenessDelayMs: 0,
              timeoutMs: 0,
            }),
          /Vypršel celkový časový limit \(0 ms\)/
        );
        assert.equal(calls().length, 0);
      }
    );
  });
});

test("a pinned archive skips the network only while the cached file matches the pin", async () => {
  await withTempDir(async (dir) => {
    const dest = path.join(dir, "archive.csv");
    await writeFile(dest, validCsv);
    const pin = await sha256File(dest);
    await withFetch(
      async () => new Response(validCsv, { status: 200 }),
      async (calls) => {
        const opts = {
          url,
          destPath: dest,
          format: "csv" as const,
          policy: "immutable" as const,
          politenessDelayMs: 0,
          expectedSha256: pin,
          previous: { url },
        };
        const cached = await safeDownloadFile(opts);
        assert.equal(cached.skippedNetwork, true);
        assert.equal(calls().length, 0);

        await writeFile(dest, "poskozeno,ano\n");
        const repaired = await safeDownloadFile(opts);
        assert.equal(repaired.skippedNetwork, false);
        assert.equal(repaired.sha256, pin);
        assert.equal((await stat(dest)).size, Buffer.byteLength(validCsv));
      }
    );
  });
});

test("readManifestIfExists returns null for a missing or broken manifest", async () => {
  await withTempDir(async (dir) => {
    assert.equal(await readManifestIfExists(path.join(dir, "missing.json")), null);
    const broken = path.join(dir, "broken.json");
    await writeFile(broken, "{ nedokonceny");
    const warn = mock.method(console, "warn", () => {});
    try {
      assert.equal(await readManifestIfExists(broken), null);
      assert.equal(warn.mock.callCount(), 1);
    } finally {
      warn.mock.restore();
    }
    const good = path.join(dir, "good.json");
    await writeFile(good, '{"generated":"2026-12-07"}');
    assert.deepEqual(await readManifestIfExists(good), { generated: "2026-12-07" });
  });
});
