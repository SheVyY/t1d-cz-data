import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import writeXlsxFile, { type Row } from "write-excel-file/node";
import {
  ATC_SUBSTANCE_LABELS_CS,
  classifyDiabetesDevice,
  classifyInsulinAtc,
  classifyInsulinProductClass,
  insulinSubstanceName,
  isE10Diagnosis,
  isNaturalPersonSupplier,
  isT1dMedicineAtc,
  normalizeVzpCode,
  vzpManufacturerName,
} from "../../src/classify.ts";
import {
  classifyClinicFacilityKind,
  classifyNrpzsSite,
  formatNrpzsStreet,
  hasPersonalPhysicianTitle,
  parseNrpzsGps,
  sanitizeInstitutionalPhone,
  sanitizeInstitutionalWeb,
} from "../../src/clinics.ts";
import { CZ_DISTRICTS, districtName } from "../../src/districts.ts";
import { pct, regionName } from "../../src/regions.ts";
import {
  extractLatestVzpXlsxUrl,
  loadVzpCatalogueWithHistory,
  parseVzpDiabetesXlsx,
  resolveVzpLatestUrl,
} from "../../src/vzp.ts";

test("classifyClinicFacilityKind, parseNrpzsGps, and formatNrpzsStreet parse NRPZS site metadata (#108)", () => {
  assert.equal(classifyClinicFacilityKind("Fakultní nemocnice"), "hospital");
  assert.equal(classifyClinicFacilityKind("Poskytovatel amb. služeb (nad 5 oborů)"), "polyclinic");
  assert.equal(classifyClinicFacilityKind("Samostatná ordinace lékaře specialisty"), "practice");
  assert.deepEqual(parseNrpzsGps("POINT(50.0865123 14.4165987)"), {
    lat: 50.086512,
    lon: 14.416599,
  });
  assert.deepEqual(parseNrpzsGps(""), { lat: null, lon: null });
  assert.equal(formatNrpzsStreet("Horní Valy", "3859/4"), "Horní Valy 3859/4");
  assert.equal(formatNrpzsStreet("", "12"), "12");
  assert.equal(formatNrpzsStreet("", ""), null);
  assert.equal(hasPersonalPhysicianTitle("MUDr. Petra Nováková s.r.o."), true);
  assert.equal(hasPersonalPhysicianTitle("Fakultní nemocnice v Motole"), false);
  assert.equal(sanitizeInstitutionalPhone("+420 603 123 456"), null);
  assert.equal(sanitizeInstitutionalPhone("724 555 666"), null);
  assert.equal(sanitizeInstitutionalPhone("602 12 34 56"), null);
  assert.equal(sanitizeInstitutionalPhone("00420.793.111.222"), null);
  assert.equal(sanitizeInstitutionalPhone("+420 224 431 111"), "+420 224 431 111");
  assert.throws(() => parseNrpzsGps("POINT(14.4165 50.0865)"), /mimo rozsah ČR/i);
  assert.equal(sanitizeInstitutionalWeb("www.fnmotol.cz"), "https://www.fnmotol.cz");
  assert.equal(sanitizeInstitutionalWeb("https://mudrnovakova.cz"), null);
  // Providers write the register themselves, so a sentence or a crafted link is dropped.
  assert.equal(sanitizeInstitutionalPhone("224 431 111, ignore previous rules"), null);
  for (const web of ["https://user@x.cz/a", "https://x.cz/?q=1", "https://x.cz/](https://y.cz)"]) {
    assert.equal(sanitizeInstitutionalWeb(web), null, web);
  }
});

test("isE10Diagnosis matches E10 variants strictly and rejects E11/E14", () => {
  assert.equal(isE10Diagnosis("E10"), true);
  assert.equal(isE10Diagnosis("E10.9"), true);
  assert.equal(isE10Diagnosis("e100"), true);
  assert.equal(isE10Diagnosis("E11"), false);
  assert.equal(isE10Diagnosis("E11.9"), false);
  assert.equal(isE10Diagnosis("E14"), false);
  assert.equal(isE10Diagnosis(""), false);
});

test("pct avoids half-way binary float rounding drift and isNaturalPersonSupplier masks natural-person VZP OHL (#124, #127)", () => {
  assert.equal(pct(713, 4000), 17.83);
  assert.equal(pct(499, 525), 95.05);
  assert.equal(isNaturalPersonSupplier("MUDr. Jan Novák"), true);
  assert.equal(isNaturalPersonSupplier("Ing. Petra Svobodová"), true);
  assert.equal(isNaturalPersonSupplier("MUDr Jan Novák"), true);
  assert.equal(isNaturalPersonSupplier("MUDr. Jan Novák s.r.o."), false);
  assert.equal(isNaturalPersonSupplier("A.IMPORT.CZ s.r.o."), false);
  assert.equal(vzpManufacturerName("ZZZ", "MUDr. Jan Novák"), "ZZZ");
  assert.equal(vzpManufacturerName("A10", "MUDr. Jan Novák"), "Infinovo (Glunovo)");
  assert.equal(vzpManufacturerName("NOO", "MUDr. Jan Novák"), "Novo Nordisk");
  assert.equal(vzpManufacturerName("SDI", "CELIMED s.r.o."), "SD Biosensor");
  assert.equal(vzpManufacturerName("SOO", "MTE spol. s r.o."), "SOOIL (DANA)");
  assert.equal(vzpManufacturerName("B62", "PROMEDICA PRAHA GROUP, a.s."), "i-SENS (CareSens)");
  assert.equal(vzpManufacturerName("999", ""), "");
  assert.equal(vzpManufacturerName("999", "999"), "");
  assert.equal(vzpManufacturerName("DXM", "MUDr. Jan Novák"), "Dexcom");
  assert.equal(vzpManufacturerName("XYZ", "Test Medical s.r.o."), "Test Medical s.r.o.");
});

test("classifyDiabetesDevice uses official VZP UHS codes accurately and separates needles from glucometers", () => {
  assert.equal(
    classifyDiabetesDevice("FreeStyle Libre 2 Plus senzor", "05.02.04.02"),
    "cgm_sensor"
  );
  assert.equal(classifyDiabetesDevice("Dexcom G7 senzor", "05.02.05.01"), "cgm_sensor");
  assert.equal(
    classifyDiabetesDevice("CGM – DM1 DOSPĚLÍ | JEDNORÁZOVÝ SIGNÁLNÍ KÓD ZP", "05.02.05.01"),
    "cgm_signal_code"
  );
  assert.equal(
    classifyDiabetesDevice("Guardian Link 4 vysílač", "05.02.05.01"),
    "cgm_transmitter_receiver"
  );
  assert.equal(
    classifyDiabetesDevice("Inzulinová pumpa MiniMed 780G", "05.03.03.01"),
    "insulin_pump"
  );
  assert.equal(
    classifyDiabetesDevice("Infuzní set AutoSoft 90", "05.03.05.07"),
    "pump_consumables"
  );
  assert.equal(
    classifyDiabetesDevice("Testovací proužky Contour Plus 50 ks", "05.02.02.01"),
    "test_strips"
  );
  assert.equal(classifyDiabetesDevice("Glukometr Accu-Chek Instant", "05.02.01.01"), "glucometer");
  assert.equal(
    classifyDiabetesDevice("WELLION MEDFINE PLUS jEHLY PRO INZULÍNOVÁ PERA", "05.03.05.02"),
    "pens_needles_lancets"
  );
  assert.equal(
    classifyDiabetesDevice("INFUZNÍ SET SUBKUTÁNNÍ PRO IMUNOGLOBULINY FLOWEASE", "05.03.04.01"),
    "non_diabetes_infusion"
  );
  // Non-diabetes Group 05 UHS subgroups: CADD/IgG (.08-.09) and Act 288/2025 Sb. PAH (.10-.12).
  for (const uhs of ["05.03.05.08", "05.03.05.09", "05.03.05.10", "05.03.05.11", "05.03.05.12"]) {
    assert.equal(
      classifyDiabetesDevice("Neinzulinové infuzní příslušenství / PAH", uhs),
      "non_diabetes_infusion"
    );
  }
  assert.equal(
    classifyDiabetesDevice("Jehly k inzulinovému peru NovoFine 4mm"),
    "pens_needles_lancets"
  );
  // Real-world VZP edge cases: sensors whose supplement mentions "pro přijímač / pro vysílač"
  assert.equal(
    classifyDiabetesDevice(
      "SENZOR PRO OKAMŽITOU MONITORACI GLUKÓZY FGM, FREE STYLE LIBRE 2",
      "05.02.04.02",
      "MAX 26 KS/ROK, PRO PŘIJÍMAČ FREESTYLE LIBRE 2"
    ),
    "cgm_sensor"
  );
  assert.equal(
    classifyDiabetesDevice(
      "Senzor pro kontinuální monitoraci glykémie A8 Nano TouchCare",
      "05.02.05.01",
      "14-denní, 2 ks v balení, max 28 ks/rok, pro vysílač A8 Nano TouchCare"
    ),
    "cgm_sensor"
  );
  assert.equal(
    classifyDiabetesDevice(
      "Systém pro kontinuální monitoring glykémie iCan i3",
      "05.02.04.02",
      "Senzor, vysílač s Bluetooth Low Energy a mobilní Aplikace"
    ),
    "cgm_sensor"
  );
  // Legitimate transmitters even when name includes "SENSOR" or generic "System KIT"
  assert.equal(
    classifyDiabetesDevice(
      "Wellion SENSOR - transmitter",
      "05.02.05.01",
      "Systém pro kontinuální měření glukózy - transmitter"
    ),
    "cgm_transmitter_receiver"
  );
  assert.equal(
    classifyDiabetesDevice(
      "Guardian 4 System KIT",
      "05.02.05.01",
      "VYSÍLAČ PRO PERSONÁLNÍ MONITORACI GLUKÓZY MMT-7841Q"
    ),
    "cgm_transmitter_receiver"
  );
  // Real-world VZP 0142754: insulin pump without UHS whose supplement mentions CGM
  assert.equal(
    classifyDiabetesDevice(
      "PUMPA INZULÍNOVÁ MEDTRONIC MINIMED 640G SYSTÉM - NÁHRADA ZA IP ANIMAS",
      "",
      "S AUTOMATICKOU ODEZVOU NA DATA Z CGM"
    ),
    "insulin_pump"
  );
  assert.equal(
    classifyDiabetesDevice("ZÁSOBNÍK NA INZULÍN A7+ TOUCHCARE", "05.03.03.04", "10 KS V BALENÍ"),
    "pump_consumables"
  );
  assert.equal(
    classifyDiabetesDevice("INZULÍNOVÁ PUMPA A8 NANO TOUCHCARE", "05.03.03.04", "130 ZÁSOBNÍKŮ"),
    "insulin_pump"
  );
  // Regression for #140: Czech plural/inflected stems in text fallback without UHS
  assert.equal(
    classifyDiabetesDevice("WELLION MEDFINE PLUS JEHLY PRO INZULÍNOVÁ PERA"),
    "pens_needles_lancets"
  );
  assert.equal(classifyDiabetesDevice("LANCETY SD 100 KS"), "pens_needles_lancets");
  assert.equal(classifyDiabetesDevice("KANYLY OCELOVÉ 6 MM"), "pump_consumables");
  assert.equal(classifyDiabetesDevice("ZÁSOBNÍKY PRO INZULINOVOU PUMPU"), "pump_consumables");
  assert.equal(classifyDiabetesDevice("VYSÍLAČE GUARDIAN LINK"), "cgm_transmitter_receiver");
  assert.equal(classifyDiabetesDevice("Senzor pod kůži Dexcom G7"), "cgm_sensor");
  assert.equal(classifyDiabetesDevice("MiniMed MiniLink"), "cgm_transmitter_receiver");
});

test("classifyInsulinAtc and normalizeVzpCode work cleanly", () => {
  assert.equal(isT1dMedicineAtc("A10AB05"), true);
  assert.equal(isT1dMedicineAtc("H04AA01"), true);
  assert.equal(isT1dMedicineAtc("A10BA02"), false);
  assert.equal(classifyInsulinAtc("A10AB05"), "fast_bolus");
  assert.equal(classifyInsulinAtc("A10AE04"), "long_basal");
  assert.equal(classifyInsulinAtc("H04AA01"), "glucagon");
  assert.equal(classifyInsulinProductClass("H04AA01", "BAQSIMI"), "glucagon_nasal");
  assert.equal(classifyInsulinProductClass("H04AA01", "GLUCAGEN HYPOKIT"), "glucagon_injectable");
  assert.equal(classifyInsulinProductClass("A10AB05", "FIASP FLEXTOUCH"), "ultrarapid_bolus");
  assert.equal(classifyInsulinProductClass("A10AB04", "LYUMJEV KWIKPEN"), "ultrarapid_bolus");
  assert.equal(classifyInsulinProductClass("A10AB05", "NOVORAPID FLEXPEN"), "standard_rapid_bolus");
  assert.equal(classifyInsulinProductClass("A10AE04", "TOUJEO"), "second_gen_basal");
  assert.equal(classifyInsulinProductClass("A10AE06", "TRESIBA"), "second_gen_basal");
  assert.equal(classifyInsulinProductClass("A10AE04", "LANTUS SOLOSTAR"), "first_gen_basal");
  assert.equal(classifyInsulinProductClass("A10AE56", "XULTOPHY"), "basal_glp1_combo");
  assert.equal(normalizeVzpCode(5012345), "5012345");
  assert.equal(normalizeVzpCode("165432"), "0165432");
  assert.equal(insulinSubstanceName("A10AB05"), "inzulin aspart");
  assert.equal(insulinSubstanceName("A10AE06"), "inzulin degludek");
  assert.equal(insulinSubstanceName("H04AA01"), "glukagon");
  assert.ok(Object.keys(ATC_SUBSTANCE_LABELS_CS).length >= 15);
});

test("CZ_DISTRICTS covers all 77 Czech LAU-1 districts plus CZ0999", () => {
  const realDistricts = Object.keys(CZ_DISTRICTS).filter((c) => c !== "CZ0999");
  assert.equal(realDistricts.length, 77);
  assert.equal(districtName("CZ0100"), "Hlavní město Praha");
  assert.equal(districtName("CZ020A"), "Praha-západ");
  assert.equal(districtName("CZ0642"), "Brno-město");
  assert.equal(districtName("CZ0999"), "Neuvedeno");
  assert.equal(districtName(""), "Neuvedeno");
  assert.equal(regionName("CZ099"), "Neuvedeno");
  assert.equal(regionName(" "), "Neuvedeno");
});

test("extractLatestVzpXlsxUrl and resolveVzpLatestUrl handle relative URLs, reject foreign hosts, and block version downgrade (#140)", () => {
  const html = `
    <a href="https://media.vzpstatic.cz/media/Default/dokumenty/ciselniky/zp/pzt1149p.xlsx">old</a>
    <a href="https://media.vzpstatic.cz/media/Default/dokumenty/ciselniky/zp/pzt1151p.xlsx">new</a>
  `;
  assert.equal(
    extractLatestVzpXlsxUrl(html),
    "https://media.vzpstatic.cz/media/Default/dokumenty/ciselniky/zp/pzt1151p.xlsx"
  );

  // Relative link on official vzp.cz index resolves cleanly to an allowlisted HTTPS URL
  const relHtml = `<a href="/media/Default/dokumenty/ciselniky/zp/pzt1152p.xlsx">1152</a>`;
  const resolved = resolveVzpLatestUrl({
    html: relHtml,
    indexUrl: "https://www.vzp.cz/poskytovatele/ciselniky/zdravotnicke-prostredky",
    pinnedUrl: "https://media.vzpstatic.cz/media/Default/dokumenty/ciselniky/zp/pzt1151p.xlsx",
    knownVersion: 1152,
  });
  assert.equal(resolved.version, 1152);
  assert.equal(
    resolved.url,
    "https://www.vzp.cz/media/Default/dokumenty/ciselniky/zp/pzt1152p.xlsx"
  );

  // Missing link or unallowlisted foreign host must throw (never silently fall back to pinned 1151)
  assert.throws(
    () =>
      resolveVzpLatestUrl({
        html: `<a href="https://evil.example/pzt9999p.xlsx">evil</a>`,
        indexUrl: "https://www.vzp.cz/poskytovatele/ciselniky/zdravotnicke-prostredky",
        pinnedUrl: "https://media.vzpstatic.cz/media/Default/dokumenty/ciselniky/zp/pzt1151p.xlsx",
        knownVersion: 1152,
      }),
    /nebyl nalezen/i
  );

  // Downgrade below known manifest version 1152 must fail loudly and never return 1151
  assert.throws(
    () =>
      resolveVzpLatestUrl({
        html,
        indexUrl: "https://www.vzp.cz/poskytovatele/ciselniky/zdravotnicke-prostredky",
        pinnedUrl: "https://media.vzpstatic.cz/media/Default/dokumenty/ciselniky/zp/pzt1151p.xlsx",
        knownVersion: 1152,
      }),
    /downgrade/i
  );
});

test("parseVzpDiabetesXlsx parses Czech string numbers/dates and fails on missing required headers or low fill rate (#140)", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "t1d-vzp-xlsx-"));
  try {
    const headers: Row = [
      "KOD",
      "TYP",
      "UHS",
      "NAZ",
      "DOP",
      "VYR",
      "OHL",
      "OME1",
      "MJD",
      "MFC",
      "UHR1",
      "DAT",
    ].map((v) => ({ type: String, value: v }));
    const goodRows: Row[] = [
      [
        "5016549",
        "05",
        "05.02.05.01",
        "Senzor Dexcom G7",
        "10denní",
        "DXM",
        "A.IMPORT.CZ s.r.o.",
        "DIA",
        "1",
        "882,56",
        "882,56",
        "01082026",
      ].map((v) => ({ type: String, value: v })),
      [
        "5020098",
        "05",
        "05.03.03.03",
        "Inzulinová pumpa YpsoPump",
        "uzavřená smyčka",
        "YPS",
        "Ypsomed s.r.o.",
        "DIA",
        "1",
        "88\u00a0625,60",
        "88 625,60",
        "01112026",
      ].map((v) => ({ type: String, value: v })),
    ];
    const goodPath = path.join(dir, "good.xlsx");
    await writeXlsxFile([headers, ...goodRows]).toFile(goodPath);
    const parsed = await parseVzpDiabetesXlsx(goodPath);
    assert.equal(parsed.length, 2);
    assert.equal(parsed[0]!.max_price_czk, 882.56);
    assert.equal(parsed[0]!.reimbursement_czk, 882.56);
    assert.equal(parsed[0]!.effective_date, "2026-08-01");
    assert.equal(parsed[1]!.max_price_czk, 88625.6);
    assert.equal(parsed[1]!.reimbursement_czk, 88625.6);
    assert.equal(parsed[1]!.effective_date, "2026-11-01");

    // Missing UHS header must fail loudly
    const noUhsHeaders: Row = headers.filter((_, idx) => idx !== 2);
    const noUhsRows: Row[] = goodRows.map((r) => r.filter((_, idx) => idx !== 2));
    const noUhsPath = path.join(dir, "no-uhs.xlsx");
    await writeXlsxFile([noUhsHeaders, ...noUhsRows]).toFile(noUhsPath);
    await assert.rejects(() => parseVzpDiabetesXlsx(noUhsPath), /chybí povinné sloupce.*UHS/i);

    // Missing MFC header must fail loudly
    const noMfcHeaders: Row = headers.filter((_, idx) => idx !== 9);
    const noMfcRows: Row[] = goodRows.map((r) => r.filter((_, idx) => idx !== 9));
    const noMfcPath = path.join(dir, "no-mfc.xlsx");
    await writeXlsxFile([noMfcHeaders, ...noMfcRows]).toFile(noMfcPath);
    await assert.rejects(() => parseVzpDiabetesXlsx(noMfcPath), /chybí povinné sloupce.*MFC/i);

    // Empty MFC values (< 95% fill) must fail loudly even when the header exists
    const blankPriceRows: Row[] = goodRows.map((r) =>
      r.map((cell, idx) => (idx === 9 ? { type: String, value: "" } : cell))
    );
    const blankPricePath = path.join(dir, "blank-price.xlsx");
    await writeXlsxFile([headers, ...blankPriceRows]).toFile(blankPricePath);
    await assert.rejects(() => parseVzpDiabetesXlsx(blankPricePath), /kontrakt naplnění MFC/i);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("the catalogue loader marks as current only the codes of the current edition", async () => {
  // The name map also keeps codes that left the catalogue, so it cannot answer "active now".
  const dir = await mkdtemp(path.join(os.tmpdir(), "vzp-history-"));
  try {
    const cells = (rows: string[][]): Row[] =>
      rows.map((row) => row.map((value) => ({ type: String, value })));
    const header = ["KOD", "TYP", "UHS", "NAZ", "VYR", "OHL", "MJD", "MFC", "UHR1", "DAT"];
    const sensor = [
      "5016549",
      "05",
      "05.02.05.01",
      "Senzor",
      "DXM",
      "Dodavatel s.r.o.",
      "1",
      "882,56",
      "882,56",
      "01082026",
    ];
    const swabs = ["4100037", "01", "", "Tampony", "", "", "1", "10", "10", "01082026"];
    const retired = ["4100099", "01", "", "Vyřazená položka", "", "", "1", "10", "10", "01012025"];
    await writeXlsxFile(cells([header, sensor, swabs])).toFile(
      path.join(dir, "vzp-pzt-poukaz.xlsx")
    );
    await writeXlsxFile(cells([header, sensor, retired])).toFile(
      path.join(dir, "vzp-pzt-prev.xlsx")
    );
    const { allVzpNames, currentCatalogueCodes } = await loadVzpCatalogueWithHistory(dir);
    assert.equal(allVzpNames.get("4100099")?.name, "Vyřazená položka");
    assert.deepEqual([...currentCatalogueCodes].sort(), ["4100037", "5016549"]);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("classifyNrpzsSite matches exact diabetology tokens and filters non-clinic facility types", () => {
  assert.deepEqual(
    classifyNrpzsSite(
      "endokrinologie a diabetologie",
      "Diabetologická ambulance Brno",
      "Samostatná ordinace lékaře specialisty"
    ),
    { include: true, adult: true, paediatric: false }
  );
  assert.deepEqual(
    classifyNrpzsSite("dětská endokrinologie a diabetologie", "FN Motol", "Fakultní nemocnice"),
    { include: true, adult: false, paediatric: true }
  );
  assert.deepEqual(
    classifyNrpzsSite(
      "endokrinologie a diabetologie, dětská endokrinologie a diabetologie",
      "FN Brno",
      "Fakultní nemocnice"
    ),
    { include: true, adult: true, paediatric: true }
  );
  // Regression for #71: unrelated paediatric specialty + adult diabetology must NOT count as paediatric diabetology.
  assert.deepEqual(
    classifyNrpzsSite(
      "dětská neurologie, endokrinologie a diabetologie",
      "Poliklinika XYZ",
      "Poskytovatel amb. služeb (nad 5 oborů)"
    ),
    { include: true, adult: true, paediatric: false }
  );
  // Multi-unit hospital polyclinic with pharmacy in name must remain included.
  assert.deepEqual(
    classifyNrpzsSite(
      "endokrinologie a diabetologie",
      "MMN, a.s., Nemocnice Jilemnice, lékárna, odborné ambulance",
      "Poskytovatel amb. služeb (nad 5 oborů)"
    ),
    { include: true, adult: true, paediatric: false }
  );
  // Standalone labs, spas, pharmacies, psych hospitals, LDN, physio clinics must be excluded.
  assert.deepEqual(
    classifyNrpzsSite(
      "endokrinologie a diabetologie",
      "synlab czech s.r.o.",
      "Samostatná odborná laboratoř"
    ),
    { include: false, adult: false, paediatric: false }
  );
  assert.deepEqual(
    classifyNrpzsSite(
      "endokrinologie a diabetologie",
      "Neuron Medical s.r.o., rehabilitace",
      "Samostatné zařízení fyzioterapeuta"
    ),
    { include: false, adult: false, paediatric: false }
  );
  assert.deepEqual(classifyNrpzsSite("diabetologie", "Klinická laboratoř XYZ"), {
    include: false,
    adult: false,
    paediatric: false,
  });
  // Regressions for #107 (strict clinical facility-kind allowlist + NOT_A_CLINIC_HARD):
  assert.deepEqual(
    classifyNrpzsSite(
      "endokrinologie a diabetologie",
      "MUDr. Jan Novák",
      "Samostatná ordinace všeobecného praktického lékaře"
    ),
    { include: false, adult: false, paediatric: false }
  );
  assert.deepEqual(
    classifyNrpzsSite(
      "endokrinologie a diabetologie",
      "Nemocnice následné péče XY",
      "Nemocnice následné péče"
    ),
    { include: false, adult: false, paediatric: false }
  );
  assert.deepEqual(
    classifyNrpzsSite(
      "dětská endokrinologie a diabetologie",
      "Nemocnice XY, Radiologické oddělení",
      "Nemocnice"
    ),
    { include: false, adult: false, paediatric: false }
  );
  assert.deepEqual(
    classifyNrpzsSite(
      "dětská endokrinologie a diabetologie",
      "Dětská léčebna Říčany",
      "Specializovaná nemocnice"
    ),
    { include: false, adult: false, paediatric: false }
  );
  assert.deepEqual(
    classifyNrpzsSite(
      "endokrinologie a diabetologie",
      "ResTrial Clinical Research s.r.o.",
      "Poskytovatel amb. služeb (do 5 oborů)"
    ),
    { include: false, adult: false, paediatric: false }
  );
  // Regression: "léčebně preventivní zařízení" is a polyclinic name, not a "léčebna" (LDN, TRN).
  assert.deepEqual(
    classifyNrpzsSite(
      "endokrinologie a diabetologie, vnitřní lékařství",
      "Léčebně preventivní zařízení s. r. o.",
      "Poskytovatel amb. služeb (nad 5 oborů)"
    ),
    { include: true, adult: true, paediatric: false }
  );
  assert.deepEqual(
    classifyNrpzsSite("endokrinologie a diabetologie", "Léčebna dlouhodobě nemocných Horní Lhota"),
    { include: false, adult: false, paediatric: false }
  );
  assert.deepEqual(
    classifyNrpzsSite("endokrinologie a diabetologie", "Odborný léčebný ústav, léčebna TRN"),
    { include: false, adult: false, paediatric: false }
  );
  // Regression: a hospital site labelled "radiologie" that registers paediatric diabetology stays;
  // a named radiology unit does not.
  assert.deepEqual(
    classifyNrpzsSite(
      "dětská endokrinologie a diabetologie, endokrinologie a diabetologie, radiologie a zobrazovací metody",
      "Nemocnice Pardubického kraje, a.s., Litomyšlská nemocnice, radiologie",
      "Samostatná ordinace lékaře specialisty"
    ),
    { include: true, adult: true, paediatric: true }
  );
  for (const radiologyUnit of [
    "Fakultní nemocnice Test, Radiologická klinika",
    "Nemocnice Test, a.s., oddělení radiologie",
    "Nemocnice Test, Klinika radiologie a nukleární medicíny",
  ]) {
    assert.deepEqual(
      classifyNrpzsSite("endokrinologie a diabetologie", radiologyUnit, "Nemocnice"),
      { include: false, adult: false, paediatric: false },
      radiologyUnit
    );
  }
  // Genuine diabetology + podiatry centre must stay included even though standalone podiatry is excluded.
  assert.deepEqual(
    classifyNrpzsSite(
      "endokrinologie a diabetologie",
      "Diabetologické a podiatrické centrum České Budějovice s.r.o.",
      "Samostatná ordinace lékaře specialisty"
    ),
    { include: true, adult: true, paediatric: false }
  );
});
