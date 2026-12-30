import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { deviceNotice } from "../../docs/device-notices.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

test("a regulators' notice sits only on codes in the VZP list and links the regulators over https", async () => {
  const raw = await readFile(path.join(ROOT, "data/processed/vzp-diabetes-devices.json"), "utf8");
  const { rows } = JSON.parse(raw) as { rows: { vzp_code: string; name: string }[] };
  const marked = rows.filter((r) => deviceNotice(r.vzp_code) !== null);
  assert.deepEqual(marked.map((r) => r.vzp_code).sort(), ["5014466", "5014467"]);
  for (const row of marked) {
    assert.match(row.name, /A8/i, "the notice is about the A8 TouchCare system");
    for (const locale of ["cs", "en"] as const) {
      const notice = deviceNotice(row.vzp_code, locale);
      assert.ok(notice);
      assert.equal(notice.links.length, 2);
      for (const { href } of notice.links) {
        assert.match(href, /^https:\/\/(www\.aemps\.gob\.es|ansm\.sante\.fr)\//);
      }
    }
  }
  assert.notEqual(deviceNotice("5014467", "cs")?.text, deviceNotice("5014467", "en")?.text);
  assert.equal(deviceNotice("5016549"), null);
  assert.equal(deviceNotice(undefined), null);
});
