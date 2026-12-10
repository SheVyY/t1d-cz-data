import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";

type SourceEntry = {
  id: string;
  name: string;
  publisher: string;
  license: string;
  format: string;
  cadence: string;
  fetchPolicy?: string;
  sha256?: string;
  url: string;
  t1dFilter: string;
};

test("sources.json manifest has unique IDs, valid HTTPS URLs, pinned immutable SHA-256, and complete provenance", async () => {
  const raw = await readFile(path.join(process.cwd(), "sources.json"), "utf8");
  const manifest = JSON.parse(raw) as { version: string; sources: SourceEntry[] };
  const prov = JSON.parse(
    await readFile(path.join(process.cwd(), "data", "processed", "provenance.json"), "utf8")
  ) as { sources: Record<string, { sha256: string }> };
  assert.ok(manifest.sources.length >= 4);
  const ids = new Set<string>();
  for (const s of manifest.sources) {
    assert.ok(s.id.length > 0 && !ids.has(s.id), `duplicate or empty source id: ${s.id}`);
    ids.add(s.id);
    assert.ok(s.url.startsWith("https://"), `non-HTTPS URL in ${s.id}: ${s.url}`);
    assert.ok(s.publisher.length > 0, `missing publisher in ${s.id}`);
    assert.ok(s.license.length > 0, `missing license in ${s.id}`);
    assert.ok(s.t1dFilter.length > 0, `missing t1dFilter in ${s.id}`);
    if (s.fetchPolicy === "immutable") {
      assert.match(
        s.sha256 ?? "",
        /^[a-f0-9]{64}$/,
        `immutable source ${s.id} must pin an exact SHA-256 digest in sources.json (#121)`
      );
      if (prov.sources[s.id]) {
        assert.equal(
          s.sha256,
          prov.sources[s.id]!.sha256,
          `immutable source ${s.id} pinned SHA-256 diverges from provenance.json`
        );
      }
    }
  }
});
