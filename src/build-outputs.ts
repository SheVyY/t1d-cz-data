// Deterministic CSV + JSON table exporter and provenance writer for build-dataset.ts.
// Derives canonical column ordering and nullable-text normalization directly from DATASET_SCHEMAS
// so JSON, CSV, and Parquet never diverge (#117, #161).
import { writeFile } from "node:fs/promises";
import { DATA_VERSION } from "./portal-constants.ts";
import path from "node:path";
import { writeExtendedBuildOutputs } from "./build-outputs-extended.ts";
import { familyUrls } from "./source-family.ts";
import { suklCoverage } from "./sukl-outputs.ts";
import { writeProcessedTable, type BuildExportPayload, type TableRow } from "./table-writer.ts";

export { writeProcessedTable, type BuildExportPayload };

/** Writes `provenance.json` and all build-stage processed tables (CSV + JSON) into `outDir`. */
export async function exportBuildOutputs(p: BuildExportPayload): Promise<void> {
  const {
    outDir,
    generatedAt,
    srcUrl,
    vzpDevices,
    devices,
    devicesByInsurer,
    insulins,
    clinics,
    ndr,
    hosp,
    hospSubcodes,
    procs,
  } = p;
  const nr82Sources = familyUrls(p.sourceIds, "uzis-nr-04-82", srcUrl);
  const nr80Sources = familyUrls(p.sourceIds, "uzis-nr-04-80", srcUrl);
  const write = (name: string, meta: Record<string, unknown>, rows: TableRow[]) =>
    writeProcessedTable(outDir, name, meta, rows);

  await writeFile(
    path.join(outDir, "provenance.json"),
    `${JSON.stringify(
      {
        generatedAt,
        pipelineVersion: DATA_VERSION,
        nodeVersion: process.version,
        license: "CC BY 4.0 (kód MIT, primární zdroje ÚZIS ČR a VZP ČR)",
        methodology: "METHODOLOGY.md",
        coverage: {
          uzisDevicesRowsScanned: devices.rowsScanned,
          uzisDevicesDiabetesRows: devices.diabetesRowsMatched,
          uzisDevicesMaxQuarterByYear: devices.maxQuarterByYear,
          ...(devicesByInsurer && devicesByInsurer.rowsScanned > 0
            ? {
                uzisDevicesInsurerRowsScanned: devicesByInsurer.rowsScanned,
                uzisDevicesInsurerDiabetesRows: devicesByInsurer.diabetesRowsMatched,
                uzisDevicesInsurerYears: devicesByInsurer.years,
                uzisDevicesInsurerMaxMonthByYear: devicesByInsurer.maxMonthByYear,
              }
            : {}),
          ...(p.insulinsByInsurer && p.insulinsByInsurer.rowsScanned > 0
            ? {
                uzisInsulinsInsurerRowsScanned: p.insulinsByInsurer.rowsScanned,
                uzisInsulinsInsurerMatchedRows: p.insulinsByInsurer.rowsMatched,
                uzisInsulinsInsurerMaxMonthByYear: p.insulinsByInsurer.maxMonthByYear,
              }
            : {}),
          uzisInsulinsRowsScanned: insulins.rowsScanned,
          uzisInsulinsMatchedRows: insulins.insulinRowsMatched,
          uzisInsulinsMaxQuarterByYear: insulins.maxQuarterByYear,
          uzisClinicsRowsScanned: clinics.rowsScanned,
          uzisClinicsTotalSites: clinics.totalSites,
          uzisClinicsAdultSites: clinics.adultSites,
          uzisClinicsPaediatricSites: clinics.paediatricSites,
          uzisClinicsBothSites: clinics.bothSites,
          uzisNdrRowsScanned: ndr.rowsScanned,
          uzisNdrYears: ndr.years,
          uzisHospRowsScanned: hosp.rowsScanned,
          uzisHospE10Years: hosp.years,
          ...(hospSubcodes && hospSubcodes.rowsScanned > 0
            ? {
                uzisHosp4CharRowsScanned: hospSubcodes.rowsScanned,
                uzisHosp4CharE10Years: hospSubcodes.years,
              }
            : {}),
          uzisProcRowsScanned: procs.rowsScanned,
          uzisProcE10Years: procs.years,
          ...(p.csuCoverage && p.csuCoverage.rowsScanned > 0
            ? {
                csuPopulationRowsScanned: p.csuCoverage.rowsScanned,
                csuPopulationYears: p.csuCoverage.years,
              }
            : {}),
          ...(p.specialtyProcs && p.specialtyProcs.rowsScanned > 0
            ? {
                uzisSpecialtyProcRowsScanned: p.specialtyProcs.rowsScanned,
                uzisSpecialtyProcYears: p.specialtyProcs.years,
              }
            : {}),
          ...(p.specialtyPatients && p.specialtyPatients.rowsScanned > 0
            ? {
                uzisSpecialtyPatientsRowsScanned: p.specialtyPatients.rowsScanned,
                uzisSpecialtyPatientsYears: p.specialtyPatients.years,
                uzisSpecialtyPatientsSuppressedCells: p.specialtyPatients.suppressedCells,
              }
            : {}),
          ...(p.deviceCommuting && p.deviceCommuting.rowsScanned > 0
            ? {
                uzisCommutingRowsScanned: p.deviceCommuting.rowsScanned,
                uzisCommutingYears: p.deviceCommuting.years,
              }
            : {}),
          ...p.hospitalRowsScanned,
          ...(p.deathsRowsScanned ? { csuDeathsRowsScanned: p.deathsRowsScanned } : {}),
          ...(p.sukl ? suklCoverage(p.sukl) : {}),
          ...(p.devicePrescribing
            ? {
                uzisPrescribingRowsScanned: p.devicePrescribing.rowsScanned,
                uzisPrescribingE10Rows: p.devicePrescribing.e10Rows,
                uzisPrescribingMonthsByYear: p.devicePrescribing.monthsByYear,
                uzisPrescribingDeviceRowsByRegion: p.devicePrescribing.deviceRowsByRegion,
                uzisPrescribingSuppressedCells: {
                  primary: p.devicePrescribing.stats.primary,
                  complementary: p.devicePrescribing.stats.complementary,
                },
              }
            : {}),
          vzpGroup05Items: vzpDevices.length,
          vzpHistoricalFallbackItems: p.historicalFallbackCount,
        },
        sources: p.provenanceSources,
      },
      null,
      2
    )}\n`
  );

  await write(
    "vzp-diabetes-devices",
    { generatedAt, source: srcUrl("vzp-pzt-poukaz"), count: vzpDevices.length },
    vzpDevices
  );
  await write(
    "t1d-devices-e10",
    {
      generatedAt,
      source: srcUrl("uzis-nr-04-82"),
      sources: nr82Sources,
      note: "Explicitně vykázaná diagnóza E10 (na poukazech sk. 05 doklad 13 je diagnóza vyplněna v 99,999 % záznamů); nesčítejte napříč kódy ani podkódy E100–E109.",
      maxQuarterByYear: devices.maxQuarterByYear,
    },
    devices.e10ByCode
  );
  await write(
    "t1d-devices-by-age",
    {
      generatedAt,
      source: srcUrl("uzis-nr-04-82"),
      sources: nr82Sources,
      note: "Všichni pojištěnci v ČR podle věkových skupin pro prostředky VZP sk. 05. Nesčítejte napříč kódy.",
      maxQuarterByYear: devices.maxQuarterByYear,
    },
    devices.allByCodeAge
  );
  await write(
    "t1d-devices-quarterly",
    {
      generatedAt,
      source: srcUrl("uzis-nr-04-82"),
      sources: nr82Sources,
      note: "Čtvrtletní unikátní pojištěnci (rok_ctvrtleti_kod_vek) pro CGM/FGM senzory, vysílače, inzulinové pumpy a sety/zásobníky. Čtvrtletí nikdy nesčítejte do ročních počtů ani napříč kódy.",
      maxQuarterByYear: devices.maxQuarterByYear,
    },
    devices.quarterlyByCodeAge
  );
  if (devicesByInsurer && devicesByInsurer.rows.length > 0) {
    await write(
      "t1d-devices-by-insurer",
      {
        generatedAt,
        source: srcUrl("uzis-nr-04-30"),
        note: "Roční objem vykázaných balení a celková úhrada zdravotních pojišťoven v Kč (uhrada_ZP) pro skupinu 05 (bez neinzulinových infuzních pump a nulových signálních kódů) napříč všemi 7 českými pojišťovnami. Úhrady i balení lze sčítat.",
        years: devicesByInsurer.years,
        maxMonthByYear: devicesByInsurer.maxMonthByYear,
      },
      devicesByInsurer.rows
    );
  }
  await write(
    "t1d-insulins-e10",
    {
      generatedAt,
      source: srcUrl("uzis-nr-04-80"),
      sources: nr80Sources,
      note: "ATC A10A a H04AA01 s explicitní diagnózou E10. Na receptech diagnóza často chybí; nesčítejte napříč léky.",
      maxQuarterByYear: insulins.maxQuarterByYear,
    },
    insulins.e10ByName
  );
  await write(
    "t1d-insulins-by-age",
    {
      generatedAt,
      source: srcUrl("uzis-nr-04-80"),
      sources: nr80Sources,
      note: "Všichni pojištěnci v ČR na inzulinech (A10A) a glukagonu (H04AA01) podle ATC a věku. Nesčítejte napříč ATC.",
      maxQuarterByYear: insulins.maxQuarterByYear,
    },
    insulins.allByAtcAge
  );
  await write(
    "t1d-insulins-products-by-age",
    {
      generatedAt,
      source: srcUrl("uzis-nr-04-80"),
      sources: nr80Sources,
      note: "Celopopulační unikátní pacienti podle názvu přípravku a 10letého věku (rok_nazev_vek, bez zkreslení chybějících diagnóz): nosní glukagon Baqsimi vs. injekční GlucaGen, ultrarychlé inzuliny Fiasp/Lyumjev a 2. generace bazálních inzulinů. Nesčítejte napříč přípravky.",
      maxQuarterByYear: insulins.maxQuarterByYear,
    },
    insulins.byProductAge
  );
  await write(
    "t1d-clinics-by-region",
    {
      generatedAt,
      source: srcUrl("uzis-nr-01-06"),
      totalSites: clinics.totalSites,
      adultSites: clinics.adultSites,
      paediatricSites: clinics.paediatricSites,
      bothSites: clinics.bothSites,
    },
    clinics.byRegionEnriched
  );

  if (clinics.byDistrict.length > 0) {
    await write(
      "t1d-clinics-by-district",
      {
        generatedAt,
        source: srcUrl("uzis-nr-01-06"),
        note: "Všech 77 okresů ČR (LAU-1): registrovaná pracoviště diabetologie v NRPZS (připojitelné 1:1 přes district_code na t1d-ndr-by-district). Hodnota 0 u dětské diabetologie neznamená chybějící péči (část center je v NRPZS zapsána pod pediatrií).",
        districtsWithPaediatricSpecialty: clinics.byDistrict.filter(
          (d) => d.has_registered_paediatric_specialty
        ).length,
        districtsWithoutPaediatricSpecialty: clinics.byDistrict.filter(
          (d) => !d.has_registered_paediatric_specialty
        ).length,
      },
      clinics.byDistrict
    );
  }
  if (clinics.byMunicipality.length > 0) {
    await write(
      "t1d-clinics-by-municipality",
      {
        generatedAt,
        source: srcUrl("uzis-nr-01-06"),
        note: "Počty diabetologických pracovišť v obcích, kde je aspoň jedno. Pracoviště vedená pod jménem lékaře (unlisted_sites) jsou jen v počtu, bez jména a adresy. Obec bez řádku nemá v registru žádné pracoviště s oborem diabetologie.",
        totalSites: clinics.totalSites,
        unlistedSites: clinics.excludedNaturalPersonSites,
      },
      clinics.byMunicipality
    );
  }
  if (clinics.sites.length > 0) {
    await write(
      "t1d-clinics-sites",
      {
        generatedAt,
        source: srcUrl("uzis-nr-01-06"),
        note: "Jednotlivá diabetologická pracoviště právnických osob a nemocnic (poskytovatel_osoba_typ = právnická osoba bez akademických/lékařských titulů a bez mobilních čísel) dle shodného filtru NRPZS jako t1d-clinics-by-region. Soukromé ordinace OSVČ jsou zahrnuty pouze v součtech za kraj, okres a obec; z důvodu možného výskytu jména zakladatele v obchodní firmě s.r.o. (SDEU Schecke) deklaruje DCAT-AP-CZ obsahuje-osobni-udaje dle čl. 6(1)(f) GDPR (viz LEGAL.md).",
        totalSitesAll: clinics.totalSites,
        publishedLegalEntitySites: clinics.sites.length,
        excludedNaturalPersonSites: clinics.excludedNaturalPersonSites,
      },
      clinics.sites
    );
  }

  if (ndr.byYearCohort.length > 0) {
    const ndrSrc = srcUrl("uzis-nr-18-01");
    await write(
      "t1d-ndr-trends",
      {
        generatedAt,
        source: ndrSrc,
        note: "Národní diabetologický registr (NR-18-01, 2010–2025). Primární dětská T1D kohorta je youth_0_19_insulin_only.",
        years: ndr.years,
      },
      ndr.byYearCohort
    );
    await write(
      "t1d-ndr-by-region",
      {
        generatedAt,
        source: ndrSrc,
        note: "Krajské podíly inzulinových pump a CGM/FGM senzorů (NR-18-01, 2010–2025) s ochranou malých buněk (< 5).",
        years: ndr.years,
      },
      ndr.byRegionYearCohort
    );
    const optionalNdr: Array<[string, string, TableRow[]]> = [
      [
        "t1d-ndr-transition",
        "Longitudinální přechod 14–25 let (čistě inzulinová kohorta, stratifikováno podle pohlaví; přítomnost další rok vůči celému NDR).",
        ndr.transitionByAge,
      ],
      [
        "t1d-ndr-transition-cohort",
        "Uzavřené longitudinální kohorty (cohort_2018_age14 věk 14–21; cohort_2018_age16 věk 16–23) sledované po anonymním id_pacient 2018–2025. Procenta používají ITT jmenovatel baseline_patients (ochrana < 5 SDC).",
        ndr.transitionCohort,
      ],
      [
        "t1d-ndr-by-district",
        "77 okresů ČR (LAU-1) za poslední uzavřený rok NDR s primární i sekundární ochranou malých buněk (< 5) a 95% Wilsonovými intervaly spolehlivosti.",
        ndr.byDistrictLatest,
      ],
      [
        "t1d-ndr-age-sex-tech",
        "Členění čistě inzulinové kohorty NDR (2018–2025) podle 6 věkových pásem a pohlaví: rtCGM, FGM, pumpa a souběh pumpa + rtCGM (orientační odhad AID) s ochranou malých buněk (< 5).",
        ndr.byAgeSexTech,
      ],
      [
        "t1d-ndr-pediatric-age-bands",
        "Členění dětské čistě inzulinové kohorty NDR (2015–2025) na 5letá věková pásma 0–4, 5–9, 10–14 a 15–19 let podle pohlaví s plnou < 5 SDC ochranou včetně křížové ochrany vůči součtu 0–19.",
        ndr.byPediatricAgeBand,
      ],
      [
        "t1d-ndr-onset-by-age",
        "Věkové rozdělení prvního záznamu v NDR (5letá pásma 0–59 let, okno 2015–2024 po 5letém vstupním filtračním období 2010–2014) s oddělením trvale čistě inzulinových pacientů (Y0 + Y+1) pro odfiltrování přechodného GDM, s ochranou < 5 SDC.",
        ndr.onsetByAge,
      ],
      [
        "t1d-ndr-onset-adoption",
        "Rychlost nasazení senzoru, pumpy a kombinace pumpa + rtCGM (orientační odhad AID) v roce záchytu Y0 a v roce Y+1 u nově zachycených dětí 0–19 let čistě na inzulinu (vstupní filtrační období 2010–2012, ochrana < 5 SDC).",
        ndr.youthOnsetByYear,
      ],
      [
        "t1d-ndr-strict-insulin-only",
        "Přísná kohorta jen na inzulinu (odhad diabetu 1. typu z historie léčby): v daném roce jen inzulin, v žádném roce souboru neinzulinové antidiabetikum a inzulin nejpozději rok po prvním záznamu. Starší roky se s každým vydáním přepočítávají; roky blízko roku 2010 jsou nadsazené. Ochrana malých buněk (< 5).",
        ndr.strictInsulinOnly,
      ],
      [
        "t1d-ndr-adjunct-therapy",
        "Longitudinální přídatná neinzulinová léčba (metformin, SGLT2i, GLP-1 RA, ostatní A10B) u pacientů na inzulinu, kteří v NR-18-01 zahájili čistě inzulinovou léčbou (2015–2025, 5 věkových pásem, vč. kódů ATC před rokem 2017 A10BX* a fixních kombinací A10BD*/A10AE5*, ochrana < 5 SDC).",
        ndr.adjunctTherapy,
      ],
      [
        "t1d-ndr-device-persistence",
        "Lidé bez hrazené pumpy nebo senzoru 1 až 3 roky po první úhradě podle věku a pohlaví (NR-18-01, přísná kohorta jen na inzulinu). Rok bez úhrady není důkaz ukončení, část lidí se k zařízení vrací. Ochrana malých buněk (< 5).",
        ndr.devicePersistence,
      ],
      [
        "t1d-ndr-trends-by-sex",
        "Tabulka t1d-ndr-trends rozdělená na ženy a muže (NR-18-01, 2010–2025). Řádky sex = all se shodují s t1d-ndr-trends; skryté jsou malé buňky (< 5), jejich doplňky a vše, co by šlo dopočítat z jiných tabulek NDR.",
        ndr.trendsBySex,
      ],
      [
        "t1d-ndr-by-region-sex",
        "Tabulka t1d-ndr-by-region rozdělená na ženy a muže (NR-18-01, 2010–2025) s ochranou malých buněk (< 5) napříč tabulkami NDR a 95% Wilsonovými intervaly ze zveřejněných počtů.",
        ndr.byRegionSex,
      ],
      [
        "t1d-ndr-onset-adoption-by-sex",
        "Tabulka t1d-ndr-onset-adoption rozdělená na dívky a chlapce 0–19 let (NR-18-01, 2013–2025) s ochranou malých buněk (< 5) napříč tabulkami NDR.",
        ndr.youthOnsetBySex,
      ],
    ];
    for (const [name, note, rows] of optionalNdr) {
      if (rows.length > 0) await write(name, { generatedAt, source: ndrSrc, note }, rows);
    }
  }

  if (hosp.byYear.length > 0) {
    const hospSrc = srcUrl("uzis-nr-05-01");
    await write(
      "t1d-hospitalizations-e10",
      {
        generatedAt,
        source: hospSrc,
        note: "Hospitalizační případy v ČR (NRHOSP NR-05-01, 1994–2024) s hlavní diagnózou E10, včetně rozdělení podle pohlaví s ochranou malých buněk (< 5).",
        years: hosp.years,
      },
      hosp.byYear
    );
    await write(
      "t1d-hospitalizations-by-region",
      {
        generatedAt,
        source: hospSrc,
        note: "Hospitalizační případy E10 po krajích ČR od roku 2010 s ochranou malých buněk (< 5).",
      },
      hosp.byRegionEnriched
    );
    if (hosp.byAgeBandRecent.length > 0) {
      await write(
        "t1d-hospitalizations-by-age",
        {
          generatedAt,
          source: hospSrc,
          note: "Hospitalizační případy E10 podle 5letých věkových pásem od roku 2015.",
        },
        hosp.byAgeBandRecent
      );
    }
  }

  await writeExtendedBuildOutputs(p);
}
