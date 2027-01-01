// The audit flags must only narrow the matrix: no flags is today's full run, a bad value is an error.
import assert from "node:assert/strict";
import { test } from "node:test";
import { AUDIT_MATRIX, AUDIT_TARGETS } from "../../scripts/web-audit/audit-web-matrix.ts";
import {
  parseAuditOptions,
  planAudit,
  siteChecksRun,
} from "../../scripts/web-audit/audit-web-options.ts";

// Five pages, each in Czech and English.
const PAGES = 10;

const names = (browser: "chromium" | "webkit", argv: string[]) =>
  planAudit(browser, parseAuditOptions(argv)).map((c) => `${c.target.label}@${c.vp.suffix}`);

test("no flags plan the full matrix in the original order", () => {
  const chromium = names("chromium", []);
  const webkit = names("webkit", []);
  // every page x 9 light widths + every page dark 375 + 2 index pages dark 1440
  assert.equal(chromium.length, PAGES * 9 + PAGES + 2);
  // every page x 4 light widths + 2 index pages dark 375
  assert.equal(webkit.length, PAGES * 4 + 2);
  assert.equal(chromium[0], "cs/index@1440");
  assert.equal(chromium.at(-1), "en/index@1440-dark");
  assert.equal(webkit.at(-1), "en/index@375x635-dark");
  assert.equal(parseAuditOptions([]).siteChecks, "run");
});

test("pr preset: Chromium all widths, WebKit 375 and 820, dark only at 375", () => {
  const chromium = names("chromium", ["--preset", "pr"]);
  const webkit = names("webkit", ["--preset=pr"]);
  assert.equal(chromium.length, PAGES * 9 + PAGES);
  assert.ok(!chromium.some((n) => n.endsWith("1440-dark")));
  assert.deepEqual([...new Set(webkit.map((n) => n.split("@")[1]))].sort(), [
    "375x635",
    "375x635-dark",
    "820",
  ]);
  assert.equal(parseAuditOptions(["--preset", "pr"]).siteChecks, "run");
});

test("filters pick one page, browser and width and skip site-wide checks", () => {
  const argv = ["--pages", "cs/okresy", "--browsers", "chromium", "--widths", "375"];
  assert.deepEqual(names("chromium", argv), ["cs/okresy@375x635", "cs/okresy@375x635-dark"]);
  assert.deepEqual(names("webkit", argv), []);
  assert.equal(parseAuditOptions(argv).siteChecks, "skip");
  assert.equal(siteChecksRun(parseAuditOptions(argv)), false);
  assert.deepEqual(names("chromium", [...argv, "--schemes", "light"]), ["cs/okresy@375x635"]);
});

test("--site-checks splits the run into cases only and site checks only", () => {
  const pages = parseAuditOptions(["--preset", "pr", "--site-checks", "skip"]);
  assert.equal(siteChecksRun(pages), false);
  assert.equal(planAudit("chromium", pages).length, PAGES * 9 + PAGES);
  const site = parseAuditOptions(["--site-checks=only"]);
  assert.equal(siteChecksRun(site), true);
  assert.deepEqual([planAudit("chromium", site), planAudit("webkit", site)], [[], []]);
  // An explicit flag beats the "filters skip site checks" default.
  assert.equal(
    parseAuditOptions(["--pages", "cs/index", "--site-checks", "run"]).siteChecks,
    "run"
  );
  assert.throws(
    () => parseAuditOptions(["--site-checks", "only", "--browsers", "webkit"]),
    /needs chromium/
  );
  assert.throws(
    () => parseAuditOptions(["--site-checks", "maybe"]),
    /Unknown value for --site-checks/
  );
});

test("an explicit width overrides the preset's narrower WebKit set", () => {
  const argv = ["--preset", "pr", "--widths", "390", "--schemes", "light"];
  assert.equal(names("webkit", argv).length, PAGES);
});

test("unknown values and empty selections fail with a clear message", () => {
  assert.throws(
    () => parseAuditOptions(["--pages", "cs/nope"]),
    /Unknown value for --pages: "cs\/nope"/
  );
  assert.throws(() => parseAuditOptions(["--browsers", "firefox"]), /Unknown value for --browsers/);
  assert.throws(() => parseAuditOptions(["--widths", "999"]), /Unknown value for --widths: "999"/);
  assert.throws(() => parseAuditOptions(["--preset", "tiny"]), /Unknown value for --preset/);
  assert.throws(() => parseAuditOptions(["--schemes", "sepia"]), /Unknown value for --schemes/);
  assert.throws(() => parseAuditOptions(["--bogus", "1"]), /Unknown flag: --bogus/);
  assert.throws(() => parseAuditOptions(["pages"]), /Unknown argument/);
  assert.throws(() => parseAuditOptions(["--pages"]), /--pages needs a value/);
  assert.throws(() => parseAuditOptions(["--pages", "--widths"]), /--pages needs a value/);
  assert.throws(() => parseAuditOptions(["--pages", ","]), /needs a comma separated list/);
  // 1024 exists only in Chromium, so WebKit alone has nothing to run.
  assert.throws(
    () => parseAuditOptions(["--browsers", "webkit", "--widths", "1024"]),
    /match no audit case/
  );
});

test("the matrix keeps the page and viewport lists the tests above assume", () => {
  assert.equal(AUDIT_TARGETS.length, PAGES);
  assert.equal(AUDIT_MATRIX.chromium.light.length, 9);
  assert.equal(AUDIT_MATRIX.webkit.light.length, 4);
});
