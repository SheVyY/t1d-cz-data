// Guards the hand-checked prevention fund overview (#210): shape, all 7 insurers, each program
// citing its own insurer's site, and that every page we quote is re-read by the source verifier.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import {
  INSURER_HOSTS,
  loadPreventionFunds,
  PREVENTION_FUNDS_VERIFIED_AT,
  PREVENTION_FUNDS_YEAR,
} from "../../src/prevention-funds.ts";

const ROOT = process.cwd();
const YEAR = PREVENTION_FUNDS_YEAR;

test("the current overview parses and lists each of the 7 insurers once", async () => {
  const funds = await loadPreventionFunds(ROOT, YEAR);
  assert.equal(funds.year, YEAR);
  assert.equal(funds.verified_at, PREVENTION_FUNDS_VERIFIED_AT);
  assert.deepEqual(
    funds.insurers.map((i) => i.code),
    ["111", "201", "205", "207", "209", "211", "213"]
  );
});

test("every link points to its own insurer's site", async () => {
  const funds = await loadPreventionFunds(ROOT, YEAR);
  for (const insurer of funds.insurers) {
    const host = INSURER_HOSTS[insurer.code];
    assert.equal(new URL(insurer.overview_url).hostname, host, insurer.short);
    for (const program of insurer.programs) {
      assert.equal(new URL(program.source_url).hostname, host, program.program);
    }
  }
});

test("an insurer without programs says why, and deadlines fall in the year or January after", async () => {
  const funds = await loadPreventionFunds(ROOT, YEAR);
  for (const insurer of funds.insurers) {
    if (insurer.programs.length === 0) assert.ok(insurer.note, `${insurer.short} needs a note`);
    if (insurer.claim_deadline) {
      const d = insurer.claim_deadline;
      assert.ok(d.startsWith(`${YEAR}-`) || d.startsWith(`${YEAR + 1}-01-`), insurer.short);
    }
  }
});

test("the source verifier re-reads every page the overview quotes", async () => {
  const funds = await loadPreventionFunds(ROOT, YEAR);
  const manifest = JSON.parse(await readFile(path.join(ROOT, "legal-and-facts.json"), "utf8")) as {
    externalFacts: { url: string }[];
  };
  const verified = new Set(manifest.externalFacts.map((f) => f.url));
  const quoted = new Set(funds.insurers.flatMap((i) => i.programs.map((p) => p.source_url)));
  const missing = [...quoted].filter((url) => !verified.has(url));
  assert.deepEqual(missing, [], "add these pages to externalFacts in legal-and-facts.json");
});

test("the overview keeps the editorial rules: no em-dash, Czech text", async () => {
  const raw = await readFile(path.join(ROOT, "data", "prevention-funds", `${YEAR}.json`), "utf8");
  assert.ok(!raw.includes("—"), "no em-dashes");
  assert.match(raw, /fondu prevence/);
});

test("ČPZP explicitly separates the 2026 general deadline from the 2027 exception for Diabetes v rovnováze (#47)", async () => {
  const funds = await loadPreventionFunds(ROOT, YEAR);
  const cpzp = funds.insurers.find((i) => i.code === "205");
  assert.ok(cpzp, "ČPZP (205) missing");
  assert.equal(cpzp.claim_deadline, "2026-11-30");
  assert.match(cpzp.claim_window, /30\.\s*11\.\s*2026/);
  assert.match(cpzp.claim_window, /2027/);
  assert.ok(cpzp.note && cpzp.note.includes("2027") && cpzp.note.includes("2026-12-09"));
  const balance = cpzp.programs.find((p) => p.program === "Diabetes v rovnováze");
  assert.ok(balance?.conditions.some((c) => c.includes("2027") && c.includes("30. 11. 2026")));
});
