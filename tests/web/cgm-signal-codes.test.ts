import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import {
  calculateAnnualCgmBudget,
  getCgmIndicationOptions,
  resolveCgmSignalCode,
  type VzpDeviceRow,
} from "../../docs/explorer-logic.mjs";

const ROOT = path.resolve(import.meta.dirname, "..", "..");

async function loadVzpRows(): Promise<VzpDeviceRow[]> {
  const parsed = JSON.parse(
    await readFile(path.join(ROOT, "data", "processed", "vzp-diabetes-devices.json"), "utf8")
  ) as { rows: VzpDeviceRow[] };
  return parsed.rows;
}

test("resolveCgmSignalCode maps all 9 official VZP 2026 cgm_signal_code entries across both CGM tiers", async () => {
  const vzpRows = await loadVzpRows();
  const signalRows = vzpRows.filter((r) => r.category === "cgm_signal_code");
  const byCode = new Map(signalRows.map((r) => [r.vzp_code, r]));
  assert.equal(signalRows.length, 9, "expected all 9 official VZP cgm_signal_code entries");

  const expectedCases = [
    // Full rtCGM (05.02.05.01: 53 144 CZK standard, 38 959.84 CZK lower_11_14)
    {
      uhsGroup: "05.02.05.01",
      indication: "dm1_child_pregnant",
      code: "0201139",
      regime: "none",
      labelCs: "Bez schválení RL",
      labelEn: "No prior authorization",
      budgetTier: "standard",
      contCode: "0201363",
      isContinuation: false,
    },
    {
      uhsGroup: "05.02.05.01",
      indication: "standard",
      code: "0142942",
      regime: "first_prescription",
      labelCs: "Schválení RL při první preskripci",
      labelEn: "Prior authorization on first prescription",
      budgetTier: "standard",
      contCode: "0201363",
      isContinuation: false,
    },
    {
      uhsGroup: "05.02.05.01",
      indication: "transplant",
      code: "0201138",
      regime: "none",
      labelCs: "Bez schválení RL",
      labelEn: "No prior authorization",
      budgetTier: "standard",
      contCode: "0201363",
      isContinuation: false,
    },
    {
      uhsGroup: "05.02.05.01",
      indication: "lower_11_14",
      code: "0201137",
      regime: "after_month_8",
      labelCs: "Schválení RL po 8. měsíci",
      labelEn: "Prior authorization after month 8",
      budgetTier: "lower_11_14",
      contCode: "0201363",
      isContinuation: false,
    },
    {
      uhsGroup: "05.02.05.01",
      indication: "continuation",
      code: "0201363",
      regime: "none",
      labelCs: "Bez schválení RL",
      labelEn: "No prior authorization",
      budgetTier: "standard",
      contCode: "0201363",
      isContinuation: true,
    },
    // Basic LIM CGM / FGM (05.02.04.02: 36 433.84 CZK)
    {
      uhsGroup: "05.02.04.02",
      indication: "standard",
      code: "0201140",
      regime: "none",
      labelCs: "Bez schválení RL",
      labelEn: "No prior authorization",
      budgetTier: "standard",
      contCode: "0201364",
      isContinuation: false,
    },
    {
      uhsGroup: "05.02.04.02",
      indication: "non_dm1_child_pregnant",
      code: "0201141",
      regime: "none",
      labelCs: "Bez schválení RL",
      labelEn: "No prior authorization",
      budgetTier: "standard",
      contCode: "0201364",
      isContinuation: false,
    },
    {
      uhsGroup: "05.02.04.02",
      indication: "lower_11_14",
      code: "0201142",
      regime: "after_month_8",
      labelCs: "Schválení RL po 8. měsíci",
      labelEn: "Prior authorization after month 8",
      budgetTier: "standard",
      contCode: "0201364",
      isContinuation: false,
    },
    {
      uhsGroup: "05.02.04.02",
      indication: "continuation",
      code: "0201364",
      regime: "none",
      labelCs: "Bez schválení RL",
      labelEn: "No prior authorization",
      budgetTier: "standard",
      contCode: "0201364",
      isContinuation: true,
    },
  ] as const;

  const seenCodes = new Set<string>();
  for (const tc of expectedCases) {
    seenCodes.add(tc.code);
    const catalogRow = byCode.get(tc.code);
    assert.ok(catalogRow, `VZP catalog missing signal code ${tc.code}`);
    assert.equal(catalogRow.reimbursement_group, tc.uhsGroup);

    const cs = resolveCgmSignalCode({
      uhsGroup: tc.uhsGroup,
      indication: tc.indication,
      vzpRows,
      locale: "cs",
    });
    assert.ok(cs, `expected CS signal result for ${tc.uhsGroup}/${tc.indication}`);
    assert.equal(cs.code, tc.code);
    assert.equal(cs.fromCatalog, true);
    assert.equal(cs.officialName, catalogRow.name);
    assert.equal(cs.shortLabel, catalogRow.name);
    assert.equal(cs.officialSupplement, catalogRow.supplement);
    assert.equal(cs.effectiveDate, catalogRow.effective_date);
    assert.equal(cs.approvalRegime, tc.regime);
    assert.equal(cs.approvalLabel, tc.labelCs);
    assert.equal(cs.budgetTier, tc.budgetTier);
    assert.equal(cs.isContinuation, tc.isContinuation);
    assert.equal(cs.continuation.code, tc.contCode);
    assert.equal(cs.continuation.fromCatalog, true);
    assert.equal(cs.continuation.approvalRegime, "none");

    const en = resolveCgmSignalCode({
      uhsGroup: tc.uhsGroup,
      indication: tc.indication,
      vzpRows,
      locale: "en",
    });
    assert.ok(en, `expected EN signal result for ${tc.uhsGroup}/${tc.indication}`);
    assert.equal(en.code, tc.code);
    assert.equal(en.approvalLabel, tc.labelEn);
    assert.equal(en.officialName, catalogRow.name);
    assert.notEqual(en.shortLabel, catalogRow.name, "EN shortLabel should be translated");
    assert.equal(en.continuation.code, tc.contCode);
    assert.equal(en.continuation.approvalLabel, "No prior authorization");
  }

  assert.equal(seenCodes.size, 9, "every one of the 9 signal codes must be covered");
});

test("getCgmIndicationOptions and indication aliases keep switching between CGM tiers consistent", async () => {
  const vzpRows = await loadVzpRows();
  const rtCs = getCgmIndicationOptions("05.02.05.01", "cs");
  const rtEn = getCgmIndicationOptions("05.02.05.01", "en");
  const limCs = getCgmIndicationOptions("05.02.04.02", "cs");
  const limEn = getCgmIndicationOptions("05.02.04.02", "en");

  assert.equal(rtCs.length, 5);
  assert.equal(rtEn.length, 5);
  assert.equal(limCs.length, 4);
  assert.equal(limEn.length, 4);
  assert.deepEqual(getCgmIndicationOptions("05.03.03.01"), []);
  assert.deepEqual(getCgmIndicationOptions(null), []);

  // Statutory age boundaries under Act No. 288/2025 Sb. (Table 1) must not overlap at age 18:
  // children are 0–18 (inclusive), adults are 19+.
  for (const list of [rtCs, rtEn, limCs, limEn]) {
    for (const opt of list) {
      assert.doesNotMatch(
        opt.label,
        /\b18\+/,
        `CGM indication label must use 19+ rather than overlapping 18+: ${opt.label}`
      );
    }
  }
  assert.match(rtCs[0]!.label, /dospělí 19\+/);
  assert.match(rtCs[1]!.label, /děti 0–18 let \(včetně\)/);
  assert.match(rtEn[0]!.label, /adults 19\+/);
  assert.match(rtEn[1]!.label, /children 0–18 \(inclusive\)/);
  assert.match(limCs[1]!.label, /děti 0–18 let \(včetně\)/);
  assert.match(limCs[2]!.label, /dospělí 19\+/);
  assert.match(limEn[1]!.label, /children 0–18 \(inclusive\)/);
  assert.match(limEn[2]!.label, /adults 19\+/);

  const adultEnSignal = resolveCgmSignalCode({
    uhsGroup: "05.02.05.01",
    indication: "standard",
    vzpRows,
    locale: "en",
  });
  const childEnSignal = resolveCgmSignalCode({
    uhsGroup: "05.02.05.01",
    indication: "dm1_child_pregnant",
    vzpRows,
    locale: "en",
  });
  assert.match(adultEnSignal?.shortLabel ?? "", /adults \(19\+\)/);
  assert.doesNotMatch(adultEnSignal?.shortLabel ?? "", /\b18\+/);
  assert.match(childEnSignal?.shortLabel ?? "", /children 0–18 \(inclusive\)/);

  // Cross-tier aliases map cleanly when switching between rtCGM and LIM CGM/FGM sensors.
  assert.equal(
    resolveCgmSignalCode({ uhsGroup: "05.02.04.02", indication: "dm1_child_pregnant", vzpRows })
      ?.code,
    "0201140"
  );
  assert.equal(
    resolveCgmSignalCode({ uhsGroup: "05.02.04.02", indication: "transplant", vzpRows })?.code,
    "0201140"
  );
  assert.equal(
    resolveCgmSignalCode({ uhsGroup: "05.02.05.01", indication: "non_dm1_child_pregnant", vzpRows })
      ?.code,
    "0201137"
  );
  assert.equal(
    resolveCgmSignalCode({ uhsGroup: "05.02.05.01", indication: "dm1_adult", vzpRows })?.code,
    "0142942"
  );
  assert.equal(
    resolveCgmSignalCode({ uhsGroup: "05.02.04.02", indication: "dm2_other_adult", vzpRows })?.code,
    "0201142"
  );
  // Unknown indication defaults safely to the standard indication for that group.
  assert.equal(
    resolveCgmSignalCode({ uhsGroup: "05.02.05.01", indication: "unknown_key", vzpRows })?.code,
    "0142942"
  );
  assert.equal(resolveCgmSignalCode({ uhsGroup: "05.03.03.01", vzpRows }), null);
  assert.equal(resolveCgmSignalCode({ uhsGroup: "", vzpRows }), null);

  // Signal budgetTier integrates directly with calculateAnnualCgmBudget caps.
  const g7 = vzpRows.find((r) => r.vzp_code === "5016549");
  const libre = vzpRows.find((r) => r.vzp_code === "5018758");
  assert.ok(g7 && libre);
  const g7Dm2 = resolveCgmSignalCode({
    uhsGroup: g7.reimbursement_group,
    indication: "lower_11_14",
    vzpRows,
  });
  const g7Child = resolveCgmSignalCode({
    uhsGroup: g7.reimbursement_group,
    indication: "dm1_child_pregnant",
    vzpRows,
  });
  const libreDm2 = resolveCgmSignalCode({
    uhsGroup: libre.reimbursement_group,
    indication: "lower_11_14",
    vzpRows,
  });
  assert.ok(g7Dm2 && g7Child && libreDm2);
  assert.equal(
    calculateAnnualCgmBudget({ sensor: g7, indicationTier: g7Dm2.budgetTier }).annualLimitCzk,
    38959.84
  );
  assert.equal(
    calculateAnnualCgmBudget({ sensor: g7, indicationTier: g7Child.budgetTier }).annualLimitCzk,
    53144
  );
  assert.equal(
    calculateAnnualCgmBudget({ sensor: libre, indicationTier: libreDm2.budgetTier }).annualLimitCzk,
    36433.84
  );
});

test("resolveCgmSignalCode reads VZP catalog updates dynamically and falls back cleanly when rows are absent", () => {
  // 1. Missing catalog rows fall back to known static defaults without crashing.
  const fallbackRt = resolveCgmSignalCode({
    uhsGroup: "05.02.05.01",
    indication: "standard",
    vzpRows: [],
    locale: "cs",
  });
  assert.ok(fallbackRt);
  assert.equal(fallbackRt.code, "0142942");
  assert.equal(fallbackRt.fromCatalog, false);
  assert.equal(fallbackRt.officialName, "CGM – DM1 DOSPĚLÍ");
  assert.equal(fallbackRt.officialSupplement, "");
  assert.equal(fallbackRt.effectiveDate, null);
  assert.equal(fallbackRt.approvalRegime, "first_prescription");
  assert.equal(fallbackRt.continuation.code, "0201363");
  assert.equal(fallbackRt.continuation.fromCatalog, false);

  const fallbackLimEn = resolveCgmSignalCode({
    uhsGroup: "05.02.04.02",
    indication: "lower_11_14",
    vzpRows: null,
    locale: "en",
  });
  assert.ok(fallbackLimEn);
  assert.equal(fallbackLimEn.code, "0201142");
  assert.equal(fallbackLimEn.fromCatalog, false);
  assert.equal(fallbackLimEn.approvalRegime, "after_month_8");
  assert.equal(fallbackLimEn.approvalLabel, "Prior authorization after month 8");
  assert.equal(fallbackLimEn.continuation.code, "0201364");

  // 2. Live VZP catalog refresh overrides official name, supplement, and parsed RL regime.
  const refreshedRows: VzpDeviceRow[] = [
    {
      vzp_code: "0142942",
      category: "cgm_signal_code",
      reimbursement_group: "05.02.05.01",
      name: "CGM – DM1 DOSPĚLÍ (NOVÁ VERZE VZP)",
      supplement: "JEDNORÁZOVÝ SIGNÁLNÍ KÓD ZP; SENZORY NESCHVALOVÁNY",
      effective_date: "2027-01-01",
    },
    {
      vzp_code: "0201363",
      category: "cgm_signal_code",
      reimbursement_group: "05.02.05.01",
      name: "CGM – POKRAČOVÁNÍ",
      supplement: "BEZ DOPLŇKOVÉHO TEXTU",
      effective_date: "2027-01-01",
    },
    // Non-signal row with same code must be ignored.
    {
      vzp_code: "0201139",
      category: "cgm_sensor",
      reimbursement_group: "05.02.05.01",
      name: "IGNORED SENSOR ROW",
    },
  ];
  const updated = resolveCgmSignalCode({
    uhsGroup: "05.02.05.01",
    indication: "standard",
    vzpRows: refreshedRows,
    locale: "cs",
  });
  assert.ok(updated);
  assert.equal(updated.fromCatalog, true);
  assert.equal(updated.shortLabel, "CGM – DM1 DOSPĚLÍ (NOVÁ VERZE VZP)");
  assert.equal(updated.approvalRegime, "none");
  assert.equal(updated.approvalLabel, "Bez schválení RL");
  assert.equal(updated.effectiveDate, "2027-01-01");
  // Unrecognized supplement text falls back to the code's default approval regime.
  assert.equal(updated.continuation.fromCatalog, true);
  assert.equal(updated.continuation.approvalRegime, "none");

  const ignoredNonSignal = resolveCgmSignalCode({
    uhsGroup: "05.02.05.01",
    indication: "dm1_child_pregnant",
    vzpRows: refreshedRows,
    locale: "cs",
  });
  assert.ok(ignoredNonSignal);
  assert.equal(ignoredNonSignal.fromCatalog, false);
});

test("CS and EN devices pages wire the signal-code cheat sheet and all portal pages link to the clinician guide", async () => {
  for (const rel of ["docs/pomucky.html", "docs/en/devices.html"]) {
    const html = await readFile(path.join(ROOT, rel), "utf8");
    for (const id of [
      'id="calc-tier-label"',
      'id="calc-signal"',
      'id="calc-signal-heading"',
      'id="calc-signal-regime"',
      'id="calc-signal-code"',
      'id="calc-signal-name"',
      'id="calc-signal-copy"',
      'id="calc-signal-cont"',
    ]) {
      assert.ok(html.includes(id), `${rel} missing ${id}`);
    }
    const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]!);
    const hasAct48 = hrefs.some((href) => {
      try {
        const u = new URL(href);
        return u.hostname === "e-sbirka.gov.cz" && u.pathname === "/sb/1997/48";
      } catch {
        return false;
      }
    });
    assert.ok(hasAct48, `${rel} must hyperlink Act No. 48/1997 Sb. via e-sbirka.gov.cz`);

    // Initial static <select id="calc-tier"> options must match getCgmIndicationOptions("05.02.05.01")
    // with non-overlapping 19+ vs. 0–18 (inclusive) age bounds.
    const tierSelectMatch = html.match(/<select id="calc-tier"[^>]*>([\s\S]*?)<\/select>/);
    assert.ok(tierSelectMatch, `${rel} missing <select id="calc-tier">`);
    const optionTexts = [...tierSelectMatch[1]!.matchAll(/<option[^>]*>([\s\S]*?)<\/option>/g)].map(
      (m) =>
        m[1]!
          .replace(/&nbsp;/g, " ")
          .replace(/&amp;/g, "&")
          .replace(/\s+/g, " ")
          .trim()
    );
    const locale = rel.includes("/en/") ? "en" : "cs";
    assert.deepEqual(
      optionTexts,
      getCgmIndicationOptions("05.02.05.01", locale).map((o) => o.label),
      `${rel} static #calc-tier options must match explorer-logic.mjs`
    );
    assert.doesNotMatch(tierSelectMatch[1]!, /\b18\+/, `${rel} #calc-tier must not contain 18+`);
  }

  for (const rel of ["docs/pro-lekare.md", "docs/en/for-clinicians.md"]) {
    const md = await readFile(path.join(ROOT, rel), "utf8");
    assert.ok(
      md.includes("mailto:data@sjednickou.cz"),
      `${rel} must offer direct data@sjednickou.cz email contact for clinicians without GitHub`
    );
  }

  for (const rel of [
    "docs/index.html",
    "docs/pomucky.html",
    "docs/okresy.html",
    "docs/metodika.html",
  ]) {
    const html = await readFile(path.join(ROOT, rel), "utf8");
    const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]!);
    const hasClinicianGuide = hrefs.some((href) => {
      try {
        const u = new URL(href);
        return (
          u.hostname === "github.com" &&
          u.pathname === "/SheVyY/t1d-cz-data/blob/main/docs/pro-lekare.md"
        );
      } catch {
        return false;
      }
    });
    assert.ok(hasClinicianGuide, `${rel} missing link to docs/pro-lekare.md`);
  }

  for (const rel of [
    "docs/en/index.html",
    "docs/en/devices.html",
    "docs/en/districts.html",
    "docs/en/methodology.html",
  ]) {
    const html = await readFile(path.join(ROOT, rel), "utf8");
    const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]!);
    const hasClinicianGuide = hrefs.some((href) => {
      try {
        const u = new URL(href);
        return (
          u.hostname === "github.com" &&
          u.pathname === "/SheVyY/t1d-cz-data/blob/main/docs/en/for-clinicians.md"
        );
      } catch {
        return false;
      }
    });
    assert.ok(hasClinicianGuide, `${rel} missing link to docs/en/for-clinicians.md`);
  }
});
