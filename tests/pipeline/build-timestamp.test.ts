import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveBuildTimestamp } from "../../src/build-timestamp.ts";

test("resolveBuildTimestamp prefers SOURCE_DATE_EPOCH when set", () => {
  const iso = resolveBuildTimestamp(
    {
      updatedAt: "2026-12-02T10:00:00.000Z",
      files: {
        a: { lastModified: "Tue, 01 Dec 2026 06:05:59 GMT", fetchedAt: "2026-12-02T10:00:00.000Z" },
      },
    },
    { SOURCE_DATE_EPOCH: "1764115200" }
  );
  assert.equal(iso, "2025-11-26T00:00:00.000Z");
});

test("resolveBuildTimestamp picks the newest upstream lastModified deterministically across runs", () => {
  const manifest = {
    updatedAt: "2026-12-02T13:00:00.000Z",
    files: {
      older: {
        lastModified: "Thu, 22 Oct 2026 06:24:09 GMT",
        fetchedAt: "2026-12-02T13:03:00.000Z",
      },
      newest: {
        lastModified: "Tue, 01 Dec 2026 06:05:59 GMT",
        fetchedAt: "2026-12-02T13:03:26.000Z",
      },
      missing: { lastModified: null, fetchedAt: "2026-12-02T13:03:27.000Z" },
    },
  };
  const first = resolveBuildTimestamp(manifest, {}, () => new Date("2026-12-02T14:00:00Z"));
  const second = resolveBuildTimestamp(manifest, {}, () => new Date("2026-12-09T09:15:00Z"));
  assert.equal(first, "2026-12-01T06:05:59.000Z");
  assert.equal(second, first);
});

test("resolveBuildTimestamp falls back to fetchedAt when no source has lastModified", () => {
  const iso = resolveBuildTimestamp(
    {
      updatedAt: "2026-11-30T08:00:00.000Z",
      files: {
        a: { lastModified: null, fetchedAt: "2026-11-29T12:00:00.000Z" },
        b: { lastModified: null, fetchedAt: "2026-11-30T15:30:00.000Z" },
      },
    },
    {}
  );
  assert.equal(iso, "2026-11-30T15:30:00.000Z");
});
