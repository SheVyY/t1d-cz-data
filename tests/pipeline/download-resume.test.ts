// The shared dispatcher against a real local server (#263): a download cut mid-body resumes with a
// Range request from the last byte, and a 503 with Retry-After is waited out. A mocked fetch cannot
// show this, because undici retries below fetch.
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { once } from "node:events";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { mock, test } from "node:test";
import { createRetryingDispatcher, dispatchHeader } from "../../src/retrying-dispatcher.ts";
import { safeDownloadFile, safeFetchText } from "../../src/safe-fetch.ts";

const body = Buffer.from(`a,b\n${"1,2\n".repeat(50_000)}`);
const etag = '"v1"';

/**
 * Runs `check` against a local server. safe-fetch only talks to allowlisted HTTPS hosts, so fetch
 * is wrapped to send the same request, with the same dispatcher, to the local server instead.
 */
async function withServer(
  handle: (req: IncomingMessage, res: ServerResponse, n: number) => void,
  check: (requests: IncomingMessage[], warn: ReturnType<typeof mock.fn>) => Promise<void>
): Promise<void> {
  const requests: IncomingMessage[] = [];
  const server = createServer((req, res) => {
    requests.push(req);
    handle(req, res, requests.length);
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const realFetch = globalThis.fetch;
  const fetchMock = mock.method(globalThis, "fetch", (input: string | URL, init?: RequestInit) =>
    realFetch(`${origin}${new URL(String(input)).pathname}`, init)
  );
  const warn = mock.method(console, "warn", () => {});
  try {
    await check(requests, warn as unknown as ReturnType<typeof mock.fn>);
  } finally {
    warn.mock.restore();
    fetchMock.mock.restore();
    server.closeAllConnections();
    server.close();
  }
}

test("a download cut mid-body resumes from the last byte and still matches its SHA-256", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "t1d-resume-"));
  const dispatcher = createRetryingDispatcher({ minTimeout: 10 });
  try {
    await withServer(
      (req, res) => {
        const start = Number(/^bytes=(\d+)-/.exec(req.headers.range ?? "")?.[1] ?? 0);
        if (start === 0) {
          // The SÚKL failure: headers and half the body arrive, then the server drops the socket.
          res.writeHead(200, { "content-length": body.length, etag, "accept-ranges": "bytes" });
          res.write(body.subarray(0, body.length / 2), () => res.socket?.destroy());
          return;
        }
        res.writeHead(206, {
          "content-length": body.length - start,
          "content-range": `bytes ${start}-${body.length - 1}/${body.length}`,
          etag,
        });
        res.end(body.subarray(start));
      },
      async (requests, warn) => {
        const result = await safeDownloadFile({
          url: "https://opendata.sukl.gov.cz/soubory/test.csv",
          destPath: path.join(dir, "cut.csv"),
          format: "csv",
          politenessDelayMs: 0,
          timeoutMs: 20_000,
          dispatcher,
        });
        assert.equal(result.sha256, crypto.createHash("sha256").update(body).digest("hex"));
        assert.equal(requests.length, 2);
        assert.match(requests[1]?.headers.range ?? "", /^bytes=[1-9]\d*-/);
        assert.equal(requests[1]?.headers["if-match"], etag);
        assert.match(String(warn.mock.calls[0]?.arguments[0]), /Pokus 2 navazuje od bajtu [1-9]/);
        assert.deepEqual(await readdir(dir), ["cut.csv"]);
      }
    );
  } finally {
    await dispatcher.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test("a 503 with Retry-After is waited out and the next answer is used", async () => {
  await withServer(
    (_req, res, n) => {
      if (n === 1) res.writeHead(503, { "retry-after": "1" }).end();
      else res.writeHead(200).end("ok");
    },
    async (requests, warn) => {
      assert.equal(await safeFetchText("https://data.csu.gov.cz/x.csv", 10_000, 0), "ok");
      assert.equal(requests.length, 2);
      assert.match(String(warn.mock.calls[0]?.arguments[0]), /Pokus 2 začíná znovu/);
    }
  );
});

test("after the last retry the 503 itself comes back, so the error can name the status", async () => {
  const dispatcher = createRetryingDispatcher({ maxRetries: 2, minTimeout: 1 });
  try {
    await withServer(
      (_req, res) => res.writeHead(503).end(),
      async (requests) => {
        const res = await fetch("https://data.csu.gov.cz/x.csv", { dispatcher });
        assert.equal(res.status, 503);
        assert.equal(requests.length, 3);
      }
    );
  } finally {
    await dispatcher.close();
  }
});

test("dispatchHeader reads a header from both shapes undici uses", () => {
  assert.equal(dispatchHeader(["Range", "bytes=5-", "If-Match", etag], "range"), "bytes=5-");
  assert.equal(dispatchHeader({ range: "bytes=7-" }, "range"), "bytes=7-");
  assert.equal(dispatchHeader(["accept", "*/*"], "range"), undefined);
  assert.equal(dispatchHeader({ accept: "*/*" }, "range"), undefined);
  assert.equal(dispatchHeader(undefined, "range"), undefined);
});
