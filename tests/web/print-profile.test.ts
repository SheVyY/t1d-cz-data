// Unit tests for docs/print-profile.mjs (Issue #104): District & Region single-page A4 profiles,
// strict < 5 SDC null preservation, aggregate-only clinics, anti-ranking caveat, CS/EN parity, and DOM rendering.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import {
  buildDistrictPrintModel,
  buildRegionPrintModel,
  ensurePrintSheetContainer,
  openDistrictPrintProfile,
  openRegionPrintProfile,
  PRINT_SUPPRESSED_LABEL,
  renderPrintProfileSheet,
} from "../../docs/print-profile.mjs";
import type {
  ClinicDistrictRow,
  DistrictCommutingRow,
  DistrictRow,
} from "../../docs/explorer-logic.mjs";
import { hideBenesovSensors } from "../mcp/hidden-cell.ts";
import { FakeNode, installGlobals } from "./fake-dom.ts";

const ROOT = path.resolve(import.meta.dirname, "..", "..");

async function loadJson<T>(name: string): Promise<T> {
  return JSON.parse(await readFile(path.join(ROOT, "data/processed", name), "utf8")) as T;
}

test("buildDistrictPrintModel preserves < 5 SDC nulls, joins real tables, excludes personal names, and includes anti-ranking caveat", async () => {
  const [ndrDist, ndrTrends, clinicsDist, clinicsSites, commuting, cds, hosp, prov] =
    await Promise.all([
      loadJson<{ rows: DistrictRow[] }>("t1d-ndr-by-district.json"),
      loadJson<{ rows: Array<Record<string, unknown>> }>("t1d-ndr-trends.json"),
      loadJson<{ rows: ClinicDistrictRow[] }>("t1d-clinics-by-district.json"),
      loadJson<{ rows: Array<{ district_code: string; region_code: string; name: string }> }>(
        "t1d-clinics-sites.json"
      ),
      loadJson<{ rows: DistrictCommutingRow[] }>("t1d-device-commuting-by-district.json"),
      loadJson<{ rows: Array<Record<string, unknown>> }>("t1d-cds-networks-by-region.json"),
      loadJson<{ rows: Array<Record<string, unknown>> }>("t1d-hospitalizations-by-region.json"),
      loadJson<{ generatedAt: string }>("provenance.json"),
    ]);

  const snapshotDate = prov.generatedAt.slice(0, 10);

  // Unknown code returns null cleanly
  assert.equal(buildDistrictPrintModel({ districtCode: "", ndrDistrictRows: ndrDist.rows }), null);
  assert.equal(
    buildDistrictPrintModel({ districtCode: "CZ9999", ndrDistrictRows: ndrDist.rows }),
    null
  );

  // Benešov (CZ0201) with a hidden youth CGM share; clinics open and close, so counts come from the table
  const hidden = hideBenesovSensors(ndrDist);
  const clinics = clinicsDist.rows.find((r) => r.district_code === "CZ0201")!.total_sites;
  const institutional = clinicsSites.rows.filter((r) => r.district_code === "CZ0201").length;
  for (const locale of ["cs", "en"] as const) {
    const model = buildDistrictPrintModel({
      districtCode: "CZ0201",
      ndrDistrictRows: hidden.rows,
      ndrTrendRows: ndrTrends.rows,
      clinicDistrictRows: clinicsDist.rows,
      clinicSiteRows: clinicsSites.rows,
      commutingRows: commuting.rows,
      cdsRegionRows: cds.rows,
      hospRegionRows: hosp.rows,
      snapshotDate,
      locale,
    });
    assert.ok(model, "expected CZ0201 district model");
    assert.equal(model.kind, "district");
    assert.equal(model.title, "Benešov");
    assert.ok(model.subtitle.includes("CZ0201"));
    assert.ok(model.subtitle.includes(snapshotDate));
    assert.ok(
      model.canonicalUrl.includes(locale === "en" ? "district=CZ0201" : "okres=CZ0201"),
      `expected localized district query param in ${model.canonicalUrl}`
    );

    // Youth CGM must be explicitly suppressed, never "0%" or "-"
    const cgmMetric = model.metrics[0]!;
    assert.equal(cgmMetric.value, PRINT_SUPPRESSED_LABEL[locale]);
    assert.equal(cgmMetric.suppressed, true);

    // Youth pump is non-null with 95% Wilson CI
    const pumpMetric = model.metrics[1]!;
    assert.equal(pumpMetric.suppressed, false);
    assert.ok(pumpMetric.detail.includes("95% CI:"));

    // Clinics show aggregate institutional vs private split without any site or physician names
    const clinicMetric = model.metrics[2]!;
    assert.equal(clinicMetric.value, String(clinics));
    assert.match(
      clinicMetric.detail,
      new RegExp(`${institutional}.*${Number(clinics) - institutional}`)
    );

    // Mandatory anti-ranking caveat + CC BY 4.0 footer + primary sources
    const joinedCaveats = model.caveats.join(" ");
    assert.match(
      joinedCaveats,
      locale === "en" ? /Not a district ranking/i : /Nejde o žebříček okresů/i
    );
    assert.ok(model.sourcesLine.includes("ÚZIS ČR"));
    assert.ok(model.sourcesLine.includes("VZP ČR"));
    assert.ok(model.citationLine.includes("CC BY 4.0"));
  }

  // Prague (CZ0100) has non-null youth CGM & pump + zero-commuting check coverage
  const prague = buildDistrictPrintModel({
    districtCode: "CZ0100",
    ndrDistrictRows: ndrDist.rows,
    ndrTrendRows: ndrTrends.rows,
    clinicDistrictRows: clinicsDist.rows,
    clinicSiteRows: clinicsSites.rows,
    commutingRows: commuting.rows,
    cdsRegionRows: cds.rows,
    hospRegionRows: hosp.rows,
    snapshotDate,
    locale: "cs",
  });
  assert.ok(prague);
  assert.equal(prague.metrics[0]!.suppressed, false);
  assert.equal(prague.metrics[1]!.suppressed, false);
  assert.ok(prague.sections.length === 2);

  // Synthetic district with missing clinics/CDS/hosp and 0 out-of-district packages
  const synth = buildDistrictPrintModel({
    districtCode: "CZ0991",
    ndrDistrictRows: [
      {
        district_code: "CZ0991",
        district_name: "Test District",
        region_code: "CZ099",
        region_name: "Test Region",
        cohort: "youth_0_19_insulin_only",
        patients: 20,
        pct_any_sensor: 80,
        pct_pump: 50,
      },
    ],
    commutingRows: [
      {
        year: 2025,
        district_code: "CZ0991",
        category: "cgm_sensor",
        out_of_district_prescribed_packages: 0,
        out_of_district_prescribing_pct: 0,
        out_of_region_prescribing_pct: 0,
        top_dest_district_name: null,
        top_dest_share_pct: null,
        national_out_of_district_prescribing_pct: 40,
      },
    ],
    locale: "en",
  });
  assert.ok(synth);
  assert.equal(synth.metrics[2]!.value, "-");
  assert.ok(synth.sections[0]!.rows[2]![4]!.includes("None (0%)"));

  // Czech & English pluralization for 1, 2-4, and 0/5+ ČDS Diabetes Centers
  for (const [total, adult, paed, psych, psychPaed, expectedCs, expectedEn] of [
    [
      1,
      1,
      0,
      1,
      1,
      "1 diabetologické centrum (1 dospělé, 0 dětských)",
      "1 Diabetes Center (1 adult, 0 pediatric)",
    ],
    [
      3,
      2,
      1,
      2,
      2,
      "3 diabetologická centra (2 dospělá, 1 dětské)",
      "3 Diabetes Centers (2 adult, 1 pediatric)",
    ],
    [
      5,
      5,
      0,
      0,
      0,
      "5 diabetologických center (5 dospělých, 0 dětských)",
      "5 Diabetes Centers (5 adult, 0 pediatric)",
    ],
  ] as const) {
    const cdsRow = {
      region_code: "CZ099",
      total_centres: total,
      adult_centres: adult,
      paediatric_centres: paed,
      psychology_sites: psych,
      psychology_paediatric_sites: psychPaed,
      nutrition_sites: 0,
      education_sites: 1,
      podiatry_sites: 1,
    };
    const baseDist = [
      {
        district_code: "CZ0991",
        district_name: "Test District",
        region_code: "CZ099",
        region_name: "Test Region",
        cohort: "youth_0_19_insulin_only",
        patients: 20,
        pct_any_sensor: 80,
        pct_pump: 50,
      },
    ];
    const mCs = buildDistrictPrintModel({
      districtCode: "CZ0991",
      ndrDistrictRows: baseDist,
      cdsRegionRows: [cdsRow],
      locale: "cs",
    });
    const mEn = buildDistrictPrintModel({
      districtCode: "CZ0991",
      ndrDistrictRows: baseDist,
      cdsRegionRows: [cdsRow],
      locale: "en",
    });
    assert.equal(mCs!.sections[1]!.rows[0]![1], expectedCs);
    assert.equal(mEn!.sections[1]!.rows[0]![1], expectedEn);
  }
});

test("buildRegionPrintModel joins regional tables, computes multi-year deltas, and preserves < 5 SDC nulls on Karlovarský kraj", async () => {
  const [ndrReg, ndrTrends, clinicsReg, clinicsSites, cds, hosp, presc, prov] = await Promise.all([
    loadJson<{ rows: Array<Record<string, unknown>> }>("t1d-ndr-by-region.json"),
    loadJson<{ rows: Array<Record<string, unknown>> }>("t1d-ndr-trends.json"),
    loadJson<{ rows: Array<Record<string, unknown>> }>("t1d-clinics-by-region.json"),
    loadJson<{ rows: Array<{ district_code: string; region_code: string }> }>(
      "t1d-clinics-sites.json"
    ),
    loadJson<{ rows: Array<Record<string, unknown>> }>("t1d-cds-networks-by-region.json"),
    loadJson<{ rows: Array<Record<string, unknown>> }>("t1d-hospitalizations-by-region.json"),
    loadJson<{ rows: Array<Record<string, unknown>> }>("t1d-device-prescribing-by-region.json"),
    loadJson<{ generatedAt: string }>("provenance.json"),
  ]);
  const snapshotDate = prov.generatedAt.slice(0, 10);
  // The hidden cells and the 2020-2025 change below belong to 2025, so newer years stay out.
  for (const file of [ndrReg, ndrTrends, hosp, presc])
    file.rows = file.rows.filter((r) => Number(r.year) <= 2025);

  assert.equal(buildRegionPrintModel({ regionCode: "", ndrRegionRows: ndrReg.rows }), null);
  assert.equal(buildRegionPrintModel({ regionCode: "CZ999", ndrRegionRows: ndrReg.rows }), null);

  // Karlovarský kraj (CZ041) has suppressed youth pump (null) AND suppressed pump prescribing rows
  for (const locale of ["cs", "en"] as const) {
    const kv = buildRegionPrintModel({
      regionCode: "CZ041",
      ndrRegionRows: ndrReg.rows,
      ndrTrendRows: ndrTrends.rows,
      clinicRegionRows: clinicsReg.rows,
      clinicSiteRows: clinicsSites.rows,
      cdsRegionRows: cds.rows,
      hospRegionRows: hosp.rows,
      prescribingRegionRows: presc.rows,
      snapshotDate,
      locale,
    });
    assert.ok(kv);
    assert.equal(kv.kind, "region");
    assert.ok(kv.canonicalUrl.includes("kraje=CZ041#srovnavac-kraju"));
    // Pump metric is suppressed (< 5 SDC)
    assert.equal(kv.metrics[1]!.value, PRINT_SUPPRESSED_LABEL[locale]);
    assert.equal(kv.metrics[1]!.suppressed, true);
    // Prescribing table preserves suppression on insulin pumps
    const prescSection = kv.sections[1]!;
    assert.ok(
      prescSection.rows.some((r) => r.includes(PRINT_SUPPRESSED_LABEL[locale])),
      "CZ041 pump prescribing rows must preserve suppressed label"
    );
    assert.match(
      kv.caveats.join(" "),
      locale === "en" ? /Not a regional ranking/i : /Nejde o žebříček krajů/i
    );
    assert.ok(kv.citationLine.includes("CC BY 4.0"));
  }

  // South Bohemia (CZ031) has 0 ČDS psychology sites -> explicitly reported, non-null multi-year deltas
  const jc = buildRegionPrintModel({
    regionCode: "CZ031",
    ndrRegionRows: ndrReg.rows,
    ndrTrendRows: ndrTrends.rows,
    clinicRegionRows: clinicsReg.rows,
    clinicSiteRows: clinicsSites.rows,
    cdsRegionRows: cds.rows,
    hospRegionRows: hosp.rows,
    prescribingRegionRows: presc.rows,
    snapshotDate,
    locale: "en",
  });
  assert.ok(jc);
  assert.equal(jc.title, "South Bohemia");
  assert.match(jc.metrics[3]!.detail, /Psychology: 0/);
  assert.match(jc.metrics[0]!.detail, /2020–2025:/);
  assert.equal(jc.sections.length, 3);
});

test("renderPrintProfileSheet, openDistrictPrintProfile, and openRegionPrintProfile render DOM and trigger print cleanly", async () => {
  const body = new FakeNode("body");
  const classSet = new Set<string>();
  (body as unknown as { classList: unknown }).classList = {
    add: (c: string) => classSet.add(c),
    remove: (c: string) => classSet.delete(c),
    has: (c: string) => classSet.has(c),
  };

  const listeners = new Map<string, () => void>();
  let printCalls = 0;
  const fakeWin = {
    print: () => {
      printCalls += 1;
    },
    addEventListener: (ev: string, fn: () => void) => {
      listeners.set(ev, fn);
    },
  };

  const undo = installGlobals(
    { window: fakeWin },
    {
      body,
      getElementById: (id: string) => body.children.find((c) => c.attrs.get("id") === id) ?? null,
    }
  );

  const origFetch = globalThis.fetch;
  const jsonMap = new Map<string, unknown>([
    ["../data/processed/t1d-clinics-sites.json", await loadJson("t1d-clinics-sites.json")],
    [
      "../data/processed/t1d-cds-networks-by-region.json",
      await loadJson("t1d-cds-networks-by-region.json"),
    ],
    [
      "../data/processed/t1d-hospitalizations-by-region.json",
      await loadJson("t1d-hospitalizations-by-region.json"),
    ],
    ["../data/processed/t1d-clinics-by-region.json", await loadJson("t1d-clinics-by-region.json")],
    [
      "../data/processed/t1d-device-prescribing-by-region.json",
      await loadJson("t1d-device-prescribing-by-region.json"),
    ],
    ["../data/processed/provenance.json", await loadJson("provenance.json")],
    ["../../data/processed/t1d-clinics-sites.json", await loadJson("t1d-clinics-sites.json")],
    [
      "../../data/processed/t1d-cds-networks-by-region.json",
      await loadJson("t1d-cds-networks-by-region.json"),
    ],
    [
      "../../data/processed/t1d-hospitalizations-by-region.json",
      await loadJson("t1d-hospitalizations-by-region.json"),
    ],
    [
      "../../data/processed/t1d-clinics-by-region.json",
      await loadJson("t1d-clinics-by-region.json"),
    ],
    [
      "../../data/processed/t1d-device-prescribing-by-region.json",
      await loadJson("t1d-device-prescribing-by-region.json"),
    ],
    ["../../data/processed/provenance.json", await loadJson("provenance.json")],
  ]);

  globalThis.fetch = (async (url: string | URL | Request) => {
    const key = String(url);
    const data = jsonMap.get(key);
    return {
      ok: data !== undefined,
      json: async () => data,
    } as Response;
  }) as typeof fetch;

  try {
    assert.equal(renderPrintProfileSheet(null, null), false);

    const [ndrDist, ndrTrends, clinicsDist, commuting, ndrReg] = await Promise.all([
      loadJson<{ rows: DistrictRow[] }>("t1d-ndr-by-district.json"),
      loadJson<{ rows: Array<Record<string, unknown>> }>("t1d-ndr-trends.json"),
      loadJson<{ rows: ClinicDistrictRow[] }>("t1d-clinics-by-district.json"),
      loadJson<{ rows: DistrictCommutingRow[] }>("t1d-device-commuting-by-district.json"),
      loadJson<{ rows: Array<Record<string, unknown>> }>("t1d-ndr-by-region.json"),
    ]);

    const notices: string[] = [];
    const okDist = await openDistrictPrintProfile({
      districtCode: "CZ0201",
      rootPrefix: "..",
      locale: "cs",
      ndrDistrictRows: ndrDist.rows,
      ndrTrendRows: ndrTrends.rows,
      clinicDistrictRows: clinicsDist.rows,
      commutingRows: commuting.rows,
      announceStatus: (m) => notices.push(m),
    });
    assert.equal(okDist, true);
    assert.equal(printCalls, 1);
    assert.equal(classSet.has("print-profile-mode"), true);

    const sheet = ensurePrintSheetContainer();
    assert.equal(sheet.getAttribute("data-profile-kind"), "district");
    assert.ok((sheet.textContent || "").includes("Benešov"));
    assert.ok((sheet.textContent || "").includes("Skryto (SDC)"));
    assert.ok(notices[0]?.includes("Benešov"));

    // afterprint removes print-profile-mode cleanly
    listeners.get("afterprint")?.();
    assert.equal(classSet.has("print-profile-mode"), false);

    // Region print profile in EN with "../.." rootPrefix
    const okReg = await openRegionPrintProfile({
      regionCode: "CZ041",
      rootPrefix: "../..",
      locale: "en",
      ndrRegionRows: ndrReg.rows,
      ndrTrendRows: ndrTrends.rows,
      announceStatus: (m) => notices.push(m),
    });
    assert.equal(okReg, true);
    assert.equal(printCalls, 2);
    assert.equal(sheet.getAttribute("data-profile-kind"), "region");
    assert.ok((sheet.textContent || "").includes("Suppressed (SDC)"));

    // Unknown codes return false without printing
    assert.equal(
      await openDistrictPrintProfile({ districtCode: "CZ9999", ndrDistrictRows: ndrDist.rows }),
      false
    );
    assert.equal(
      await openRegionPrintProfile({ regionCode: "CZ999", ndrRegionRows: ndrReg.rows }),
      false
    );
    assert.equal(printCalls, 2);
  } finally {
    globalThis.fetch = origFetch;
    undo();
  }
});
