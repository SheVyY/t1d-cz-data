// Unit tests for docs/devices-compare.mjs (Issue #105): URL deep-links, max-3 cap,
// factual VZP comparison rows, changelog matching, and strict CSP-safe DOM tray rendering.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import {
  buildDeviceComparisonRows,
  buildDeviceShareUrl,
  isValidVzpCode,
  matchDeviceChangelog,
  MAX_COMPARE_DEVICES,
  parseDeviceUrlState,
  renderDeviceCompareTray,
  toggleCompareCode,
  writeDeviceUrlState,
  type CompareDeviceRow,
} from "../../docs/devices-compare.mjs";
import type { VzpChangelogRow } from "../../docs/explorer-logic.mjs";
import { FakeNode, installGlobals } from "./fake-dom.ts";

const ROOT = path.resolve(import.meta.dirname, "..", "..");

async function loadRealVzp(): Promise<{
  devices: CompareDeviceRow[];
  changelog: VzpChangelogRow[];
}> {
  const [devRaw, clRaw] = await Promise.all([
    readFile(path.join(ROOT, "data/processed/vzp-diabetes-devices.json"), "utf8"),
    readFile(path.join(ROOT, "data/processed/vzp-reimbursement-changelog.json"), "utf8"),
  ]);
  return {
    devices: (JSON.parse(devRaw) as { rows: CompareDeviceRow[] }).rows,
    changelog: (JSON.parse(clRaw) as { rows: VzpChangelogRow[] }).rows,
  };
}

test("parseDeviceUrlState and writeDeviceUrlState handle CS/EN aliases, max-3 cap, and preserve ?senzor= / ?kat=", () => {
  assert.equal(isValidVzpCode("5020261"), true);
  assert.equal(isValidVzpCode("502026"), false);
  assert.equal(isValidVzpCode("abcdefg"), false);

  const valid = new Set(["5020261", "5020197", "5016549", "5013079"]);

  // Single ?kod= seeds both focusedCode and 1-item compareCodes
  const p1 = new URLSearchParams("kod=5020261&senzor=5016549&kat=cgm_sensor");
  assert.deepEqual(parseDeviceUrlState(p1, valid), {
    focusedCode: "5020261",
    compareCodes: ["5020261"],
    category: "cgm_sensor",
  });

  // EN aliases ?code= and ?compare= dedupe, drop unknown/invalid codes, and cap at 3
  const p2 = new URLSearchParams(
    "code=5020261&compare=5020261,bad,9999999,5020197,5016549,5013079&cat=insulin_pump"
  );
  assert.deepEqual(parseDeviceUrlState(p2, valid), {
    focusedCode: "5020261",
    compareCodes: ["5020261", "5020197", "5016549"],
    category: "insulin_pump",
  });

  // Unknown category falls back to ""
  assert.equal(parseDeviceUrlState(new URLSearchParams("kat=unknown")).category, "");

  // writeDeviceUrlState writes localized CS keys without breaking ?senzor= or ?kat=
  const csParams = new URLSearchParams("senzor=5016549&kat=cgm_sensor&compare=5020261,5020197");
  writeDeviceUrlState(csParams, {
    focusedCode: "5020261",
    compareCodes: ["5020261", "5020197", "5016549", "5013079"],
    locale: "cs",
  });
  assert.equal(csParams.get("senzor"), "5016549");
  assert.equal(csParams.get("kat"), "cgm_sensor");
  assert.equal(csParams.get("kod"), "5020261");
  assert.equal(csParams.get("srovnat"), "5020261,5020197,5016549");
  assert.equal(csParams.get("code"), null);
  assert.equal(csParams.get("compare"), null);

  // Single focused item writes clean ?code= on EN and removes ?compare=
  const enParams = new URLSearchParams("srovnat=5020261,5020197");
  writeDeviceUrlState(enParams, {
    focusedCode: "5020261",
    compareCodes: ["5020261"],
    locale: "en",
  });
  assert.equal(enParams.get("code"), "5020261");
  assert.equal(enParams.get("compare"), null);
  assert.equal(enParams.get("srovnat"), null);

  // Single pinned item without focusedCode writes ?srovnat= on CS
  const singlePin = new URLSearchParams();
  writeDeviceUrlState(singlePin, { compareCodes: ["5020197"], locale: "cs" });
  assert.equal(singlePin.get("srovnat"), "5020197");
  assert.equal(singlePin.get("kod"), null);

  // Empty state clears comparison keys while keeping ?senzor=
  const cleared = new URLSearchParams("senzor=5016549&kod=5020261&srovnat=5020261,5020197");
  writeDeviceUrlState(cleared, { focusedCode: "", compareCodes: [], locale: "cs" });
  assert.equal(cleared.toString(), "senzor=5016549");

  // Focused code without compareCodes keeps ?kod=
  const focusOnly = new URLSearchParams();
  writeDeviceUrlState(focusOnly, { focusedCode: "5020261", compareCodes: [], locale: "cs" });
  assert.equal(focusOnly.get("kod"), "5020261");

  // Multi compare without focusedCode clears ?kod=
  const multiNoFocus = new URLSearchParams("kod=5020261");
  writeDeviceUrlState(multiNoFocus, {
    focusedCode: "",
    compareCodes: ["5020261", "5020197"],
    locale: "cs",
  });
  assert.equal(multiNoFocus.get("kod"), null);
  assert.equal(multiNoFocus.get("srovnat"), "5020261,5020197");
});

test("buildDeviceShareUrl and toggleCompareCode enforce localized URLs and max-3 cap", () => {
  assert.equal(MAX_COMPARE_DEVICES, 3);

  const singleCs = buildDeviceShareUrl(
    "https://data.sjednickou.cz/docs/pomucky.html?srovnat=5020261,5020197",
    {
      code: "5020261",
      locale: "cs",
    }
  );
  assert.equal(singleCs, "https://data.sjednickou.cz/docs/pomucky.html?kod=5020261");

  const singleFromListEn = buildDeviceShareUrl("https://data.sjednickou.cz/docs/en/devices.html", {
    compareCodes: ["5020261"],
    locale: "en",
  });
  assert.equal(singleFromListEn, "https://data.sjednickou.cz/docs/en/devices.html?code=5020261");

  const multiEn = buildDeviceShareUrl(
    "https://data.sjednickou.cz/docs/en/devices.html?code=5020261",
    {
      compareCodes: ["5020261", "5020197", "5016549", "5013079"],
      locale: "en",
    }
  );
  assert.equal(
    multiEn,
    "https://data.sjednickou.cz/docs/en/devices.html?compare=5020261%2C5020197%2C5016549"
  );

  // Toggle lifecycle: invalid -> add -> add -> add -> 4th refused -> remove
  assert.equal(toggleCompareCode([], "bad").action, "invalid");
  const s1 = toggleCompareCode([], "5020261");
  assert.deepEqual(s1.codes, ["5020261"]);
  assert.equal(s1.action, "added");
  const s2 = toggleCompareCode(s1.codes, "5020197");
  const s3 = toggleCompareCode(s2.codes, "5016549");
  const s4 = toggleCompareCode(s3.codes, "5013079");
  assert.equal(s4.changed, false);
  assert.equal(s4.limitReached, true);
  assert.equal(s4.action, "limit");
  assert.equal(s4.codes.length, 3);

  const sRem = toggleCompareCode(s3.codes, "5020197");
  assert.deepEqual(sRem.codes, ["5020261", "5016549"]);
  assert.equal(sRem.action, "removed");
});

test("buildDeviceComparisonRows renders factual rtCGM, FGM, tubed pump, patch pump, and changelog rows in CS and EN", async () => {
  const { devices, changelog } = await loadRealVzp();
  const byCode = new Map(devices.map((d) => [d.vzp_code, d]));

  const rtCgm = byCode.get("5020261"); // Instinct rtCGM, added in changelog
  const fgm = byCode.get("5020197"); // Sibionics GS3-R 05.02.04.02, added in changelog
  const patchPump = byCode.get("5008064"); // Accu-Chek Solo patch pump 05.03.03.04 with tier2
  const tubedPump = byCode.get("5006276"); // Tandem t:slim X2 05.03.03.03 with copay & LIM1=Z
  const multiPackSensor = byCode.get("5019560"); // Simplera Sync 5-pack
  assert.ok(rtCgm && fgm && patchPump && tubedPump && multiPackSensor);

  // Exact changelog matching
  assert.equal(matchDeviceChangelog("bad", changelog).length, 0);
  const instLogs = matchDeviceChangelog("5020261", changelog);
  assert.ok(instLogs.length >= 1, "5020261 should match real changelog entry");

  for (const locale of ["cs", "en"] as const) {
    const rows = buildDeviceComparisonRows([rtCgm, fgm, patchPump], changelog, locale);
    const byKey = new Map(rows.map((r) => [r.key, r]));

    assert.ok(String(byKey.get("vzp_code")?.values[0]).startsWith("5020261"));
    assert.match(String(byKey.get("category_uhs")?.values[0]), /05\.02\.05\.01/);
    assert.match(String(byKey.get("category_uhs")?.values[1]), /05\.02\.04\.02/);
    assert.match(String(byKey.get("category_uhs")?.values[2]), /05\.03\.03\.04/);
    // Annual cap and Act No. 288/2025 Sb. test-strip rule distinction
    assert.match(String(byKey.get("cap_strips")?.values[0]), /288\/2025/);
    assert.match(String(byKey.get("cap_strips")?.values[1]), /100/);
    assert.match(String(byKey.get("reimbursement")?.values[2]), /73/); // tier2 reimbursement
    assert.match(String(byKey.get("prior_auth")?.values[2]), /LIM1 = Z.*LIM2 = Z/);
    // Changelog matched for 5020261 and 5020197, empty message for 5008064
    const cl0 = byKey.get("changelog")?.values[0] as string[];
    assert.ok(cl0[0]?.includes("v1151"));
    const cl2 = byKey.get("changelog")?.values[2] as string[];
    assert.match(cl2[0] ?? "", /Bez zaznamenané|No recorded/);

    // Tubed pump + multi-pack sensor + synthetic edge cases (missing prices, non-patch tier2, quantity_limit)
    const extraSynthetic: CompareDeviceRow = {
      vzp_code: "5099999",
      category: "test_strips",
      name: "Test Strips Synthetic",
      reimbursement_group: "05.02.02.01",
      pack_size: 2,
      unit: "ks",
      reimbursement_czk: 300,
      unit_reimbursement_czk: 150,
      reimbursement_tier2_czk: 200,
      max_price_czk: null,
      max_copay_czk: 50,
      unit_max_copay_czk: 25,
      quantity_limit: 1500,
      period_months: 12,
      prescription_limit: "DIA, PRL",
      approval_flag: null,
    };
    const unpriced: CompareDeviceRow = {
      vzp_code: "5099998",
      category: "other_diabetes",
      name: "Unpriced Item",
      reimbursement_czk: null,
      max_price_czk: null,
      max_copay_czk: null,
      annual_uhs_limit_czk: 10000,
    };
    const rows2 = buildDeviceComparisonRows(
      [tubedPump, multiPackSensor, extraSynthetic],
      changelog,
      locale
    );
    const byKey2 = new Map(rows2.map((r) => [r.key, r]));
    assert.match(String(byKey2.get("category_uhs")?.values[0]), /48/);
    assert.match(String(byKey2.get("prior_auth")?.values[0]), /LIM1 = Z/);
    assert.match(String(byKey2.get("reimbursement")?.values[1]), /5/);
    assert.match(String(byKey2.get("cap_strips")?.values[2]), /1500/);

    const rows3 = buildDeviceComparisonRows([unpriced], [], locale);
    const byKey3 = new Map(rows3.map((r) => [r.key, r]));
    assert.equal(byKey3.get("reimbursement")?.values[0], "-");
    assert.equal(byKey3.get("price_copay")?.values[0], "-");
    assert.match(String(byKey3.get("cap_strips")?.values[0]), /10/);
  }
});

test("renderDeviceCompareTray renders CSP-safe DOM, hides when empty, and wires Remove/Clear/Copy/Calc", async () => {
  const undo = installGlobals();
  try {
    const { devices, changelog } = await loadRealVzp();
    const byCode = new Map(devices.map((d) => [d.vzp_code, d]));
    const d1 = byCode.get("5020261")!;
    const d2 = byCode.get("5020197")!;
    const d3 = byCode.get("5016549")!;

    assert.equal(renderDeviceCompareTray({ container: null, devices: [d1] }), false);

    const container = new FakeNode("div");
    assert.equal(
      renderDeviceCompareTray({
        container: container as unknown as Parameters<
          typeof renderDeviceCompareTray
        >[0]["container"],
        devices: [],
      }),
      false
    );
    assert.equal(container.hidden, true);

    // Render 3 devices + synthetic multi-entry changelog so <ul> branch runs
    const multiLogs: VzpChangelogRow[] = [
      ...changelog,
      {
        previous_version: 1150,
        current_version: 1151,
        effective_date: "2026-11-01",
        change_type: "changed",
        vzp_code: "5020261",
        category: "cgm_sensor",
        reimbursement_group: "05.02.05.01",
        name: "Instinct Sensor",
        manufacturer_name: "Abbott",
        changed_field: "reimbursement_czk",
        before_value: "1700",
        after_value: "1800",
        reimbursement_czk: 1800,
        max_copay_czk: 0,
      },
    ];

    let removed = "";
    let cleared = 0;
    let copied = 0;
    let calcCode = "";

    const ok = renderDeviceCompareTray({
      container: container as unknown as Parameters<typeof renderDeviceCompareTray>[0]["container"],
      devices: [d1, d2, d3],
      changelogRows: multiLogs,
      locale: "cs",
      onRemove: (c) => {
        removed = c;
      },
      onClear: () => {
        cleared += 1;
      },
      onCopyCompareLink: () => {
        copied += 1;
      },
      onSelectForCalc: (c) => {
        calcCode = c;
      },
    });
    assert.equal(ok, true);
    assert.equal(container.hidden, false);
    assert.ok(container.textContent.includes("3/3"));
    assert.ok(container.querySelectorAll(".vzp-compare-history-list").length >= 1);

    // Identical statutory cap/prior-auth prose across 2 same-group sensors collapses to one spanning cell.
    const sameGroup = devices.filter(
      (d) => d.category === "cgm_sensor" && d.reimbursement_group === "05.02.05.01"
    );
    const sameGroupOk = renderDeviceCompareTray({
      container: container as unknown as Parameters<typeof renderDeviceCompareTray>[0]["container"],
      devices: [sameGroup[0]!, sameGroup[1]!],
      changelogRows: multiLogs,
      locale: "cs",
    });
    assert.equal(sameGroupOk, true);
    const sharedCells = container.querySelectorAll(".vzp-compare-shared");
    assert.ok(sharedCells.length >= 1, "shared statutory prose should collapse with colspan");
    assert.equal(sharedCells[0]!.getAttribute("colspan"), "2");
    assert.ok(sharedCells[0]!.textContent.includes("Stejné pro všechny vybrané:"));

    // Re-render 3 devices for interaction assertions below.
    renderDeviceCompareTray({
      container: container as unknown as Parameters<typeof renderDeviceCompareTray>[0]["container"],
      devices: [d1, d2, d3],
      changelogRows: multiLogs,
      locale: "cs",
      onRemove: (c) => {
        removed = c;
      },
      onClear: () => {
        cleared += 1;
      },
      onCopyCompareLink: () => {
        copied += 1;
      },
      onSelectForCalc: (c) => {
        calcCode = c;
      },
    });

    container.querySelector(".vzp-compare-copy-btn")?.click();
    container.querySelector(".reset-filter-btn")?.click();
    container.querySelector(".compare-col-rm")?.click();
    container.querySelector(".row-calc-btn")?.click();

    assert.equal(copied, 1);
    assert.equal(cleared, 1);
    assert.equal(removed, "5020261");
    assert.equal(calcCode, "5020261");

    // 1-device EN rendering
    const okEn = renderDeviceCompareTray({
      container: container as unknown as Parameters<typeof renderDeviceCompareTray>[0]["container"],
      devices: [d1],
      changelogRows: multiLogs,
      locale: "en",
    });
    assert.equal(okEn, true);
    assert.ok(container.textContent.includes("Selected VZP device (1/3)"));
  } finally {
    undo();
  }
});
