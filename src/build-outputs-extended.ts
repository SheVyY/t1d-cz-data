// Secondary/extended CSV + JSON table writers and SQLite table-map helper split from
// `src/build-outputs.ts` / `scripts/build-dataset.ts` to keep modules under SLOC budgets (#161).
import { buildDevicesMonthlyRows } from "./devices-monthly.ts";
import { writeProcessedTable, type BuildExportPayload, type TableRow } from "./table-writer.ts";
import { familyUrls } from "./source-family.ts";
import { suklSqliteTables } from "./sukl-build.ts";
import { writeSuklTables } from "./sukl-outputs.ts";

/** Assembles the canonical table map written to the local `.local/t1d-cz.sqlite` database. */
export function buildSqliteTableMap(
  p: BuildExportPayload,
  cdsNetworkRows: TableRow[]
): Record<string, readonly TableRow[]> {
  const {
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
  const devicesMonthly = buildDevicesMonthlyRows({
    nr0430Monthly: p.devicesByInsurer?.monthlyTotals ?? [],
    nr0468Monthly: p.devicePrescribing?.monthlyRaw ?? [],
  });
  return {
    "vzp-diabetes-devices": vzpDevices,
    "t1d-devices-e10": devices.e10ByCode,
    "t1d-devices-by-age": devices.allByCodeAge,
    "t1d-devices-quarterly": devices.quarterlyByCodeAge,
    "t1d-devices-by-insurer": devicesByInsurer?.rows ?? [],
    "t1d-insulins-e10": insulins.e10ByName,
    "t1d-insulins-by-age": insulins.allByAtcAge,
    "t1d-insulins-products-by-age": insulins.byProductAge,
    "t1d-clinics-by-region": clinics.byRegionEnriched,
    "t1d-clinics-by-district": clinics.byDistrict,
    "t1d-clinics-by-municipality": clinics.byMunicipality,
    "t1d-clinics-sites": clinics.sites,
    "t1d-ndr-trends": ndr.byYearCohort,
    "t1d-ndr-by-region": ndr.byRegionYearCohort,
    "t1d-ndr-transition": ndr.transitionByAge,
    "t1d-ndr-transition-cohort": ndr.transitionCohort,
    "t1d-ndr-by-district": ndr.byDistrictLatest,
    "t1d-ndr-age-sex-tech": ndr.byAgeSexTech,
    "t1d-ndr-pediatric-age-bands": ndr.byPediatricAgeBand,
    "t1d-ndr-onset-adoption": ndr.youthOnsetByYear,
    "t1d-ndr-onset-by-age": ndr.onsetByAge,
    "t1d-ndr-strict-insulin-only": ndr.strictInsulinOnly,
    "t1d-ndr-adjunct-therapy": ndr.adjunctTherapy,
    "t1d-ndr-device-persistence": ndr.devicePersistence,
    "t1d-ndr-trends-by-sex": ndr.trendsBySex,
    "t1d-ndr-by-region-sex": ndr.byRegionSex,
    "t1d-ndr-onset-adoption-by-sex": ndr.youthOnsetBySex,
    "t1d-hospitalizations-e10": hosp.byYear,
    "t1d-hospitalizations-by-region": hosp.byRegionEnriched,
    "t1d-hospitalizations-by-age": hosp.byAgeBandRecent,
    "t1d-hospitalizations-e10-subcodes": hospSubcodes?.rows ?? [],
    ...(hospSubcodes?.pregnancyRows && hospSubcodes.pregnancyRows.length > 0
      ? { "t1d-pregnancy-hospitalizations-o24": hospSubcodes.pregnancyRows }
      : {}),
    "t1d-procedures-e10": procs.rows,
    "t1d-diabetes-types-overview": p.diabetesTypesOverview,
    ...(p.regionalRatesEsp && p.regionalRatesEsp.length > 0
      ? { "t1d-regional-rates-esp2013": p.regionalRatesEsp }
      : {}),
    ...(p.districtRatesLatest && p.districtRatesLatest.length > 0
      ? { "t1d-district-rates": p.districtRatesLatest }
      : {}),
    ...(p.onsetRatesByAgeSex && p.onsetRatesByAgeSex.length > 0
      ? { "t1d-ndr-onset-rates-by-age-sex": p.onsetRatesByAgeSex }
      : {}),
    ...(p.mortalitySmr && p.mortalitySmr.length > 0
      ? { "t1d-ndr-mortality-smr": p.mortalitySmr }
      : {}),
    ...(p.insulinsByInsurer && p.insulinsByInsurer.rows.length > 0
      ? { "t1d-insulins-by-insurer": p.insulinsByInsurer.rows }
      : {}),
    ...(p.deathsByCause && p.deathsByCause.length > 0
      ? { "t1d-deaths-underlying-cause": p.deathsByCause }
      : {}),
    ...(p.intensiveCare && p.intensiveCare.length > 0
      ? { "t1d-hospitalizations-intensive-care": p.intensiveCare }
      : {}),
    ...(p.hospitalStay && p.hospitalStay.length > 0
      ? { "t1d-hospitalizations-length-of-stay": p.hospitalStay }
      : {}),
    ...(p.hospitalCommuting && p.hospitalCommuting.length > 0
      ? { "t1d-hospitalizations-commuting-by-region": p.hospitalCommuting }
      : {}),
    ...(devicesMonthly.length > 0 ? { "t1d-devices-monthly": devicesMonthly } : {}),
    ...(p.specialtyProcs && p.specialtyProcs.rows.length > 0
      ? { "t1d-procedures-by-specialty": p.specialtyProcs.rows }
      : {}),
    ...(p.specialtyPatients && p.specialtyPatients.rows.length > 0
      ? { "t1d-patients-by-specialty": p.specialtyPatients.rows }
      : {}),
    ...(p.deviceCommuting && p.deviceCommuting.rows.length > 0
      ? { "t1d-device-commuting-by-district": p.deviceCommuting.rows }
      : {}),
    ...(p.sukl ? (suklSqliteTables(p.sukl) as Record<string, readonly TableRow[]>) : {}),
    ...(p.devicePrescribing
      ? {
          "t1d-device-prescribing-by-region": p.devicePrescribing.regionRows,
          "t1d-device-prescribing-by-site-type": p.devicePrescribing.siteTypeRows,
        }
      : {}),
    "t1d-cds-networks-by-region": cdsNetworkRows,
  };
}

/** Writes population-standardized rates, specialty, commuting, prescribing, 4-char hosp & procedure tables. */
export async function writeExtendedBuildOutputs(p: BuildExportPayload): Promise<void> {
  const { outDir, generatedAt, srcUrl, hospSubcodes, procs } = p;
  const write = (name: string, meta: Record<string, unknown>, rows: TableRow[]) =>
    writeProcessedTable(outDir, name, meta, rows);

  if (p.regionalRatesEsp && p.regionalRatesEsp.length > 0) {
    await write(
      "t1d-regional-rates-esp2013",
      {
        generatedAt,
        source: srcUrl("csu-oby02d") || srcUrl("uzis-nr-18-01"),
        note: "Krajské míry na 100 000 obyvatel (ČSÚ OBY02D střední stav k 1. 7.) a přímá věková standardizace ESP 2013 (18 pětiletých pásem) s 95% Byar/Fay-Feuer CI a < 5 SDC.",
      },
      p.regionalRatesEsp
    );
  }
  if (p.districtRatesLatest && p.districtRatesLatest.length > 0) {
    await write(
      "t1d-district-rates",
      {
        generatedAt,
        source: srcUrl("csu-oby02d") || srcUrl("uzis-nr-18-01"),
        note: "Okresní míry mládeže 0–19 let a diabetologických pracovišť na 100 000 obyvatel (77 okresů ČR, ČSÚ OBY02D + ÚZIS NDR/NRPZS) s 95% Byar CI a < 5 SDC.",
      },
      p.districtRatesLatest
    );
  }
  if (p.onsetRatesByAgeSex && p.onsetRatesByAgeSex.length > 0) {
    await write(
      "t1d-ndr-onset-rates-by-age-sex",
      {
        generatedAt,
        source: srcUrl("uzis-nr-18-01"),
        sources: [srcUrl("uzis-nr-18-01"), srcUrl("csu-oby02d")].filter(Boolean),
        note: "Roční počty nových případů čistě na inzulinu a zástupné míry incidence na 100 000 obyvatel (ÚZIS NDR NR-18-01 po 5letém washoutu 2010–2014 + střední stav obyvatel ČSÚ OBY02D k 1. 7. daného roku, 2015–2024, 5letá věková pásma 0–59 let a pohlaví) s 95% Byarovými CI a < 5 SDC.",
      },
      p.onsetRatesByAgeSex
    );
  }
  if (p.mortalitySmr && p.mortalitySmr.length > 0) {
    await write(
      "t1d-ndr-mortality-smr",
      {
        generatedAt,
        source: srcUrl("uzis-nr-18-01"),
        sources: [srcUrl("uzis-nr-18-01"), srcUrl("csu-oby04bcr")].filter(Boolean),
        note: "Standardizovaný poměr celkové úmrtnosti (SMR = O/E) přísné kohorty jen na inzulinu v NR-18-01 vůči úmrtnostním tabulkám ČSÚ OBY04BCR (qx, 2015–2025, prior_history_years >= 5, 95% Byar CI, < 5 SDC). Pozorovaná úmrtí z rok_umrti === rok jsou o 4,3–7,0 % nižší než NR-18-02; vymezení kohorty za celé období zvyšuje SMR v prvních letech, roky proto nesrovnávejte jako trend.",
      },
      p.mortalitySmr
    );
  }
  if (p.insulinsByInsurer && p.insulinsByInsurer.rows.length > 0) {
    await write(
      "t1d-insulins-by-insurer",
      {
        generatedAt,
        source: srcUrl("uzis-nr-04-28"),
        note: "Roční balení a úhrady inzulinů (A10A) a glukagonu (H04AA01) v Kč podle 7 zdravotních pojišťoven (ÚZIS NRHZS NR-04-28). Zdroj nemá diagnózu: čísla platí pro všechny typy diabetu dohromady, nejen pro 1. typ. Balení i úhrady lze sčítat.",
        maxMonthByYear: p.insulinsByInsurer.maxMonthByYear,
      },
      p.insulinsByInsurer.rows
    );
  }
  if (p.deathsByCause && p.deathsByCause.length > 0) {
    await write(
      "t1d-deaths-underlying-cause",
      {
        generatedAt,
        source: srcUrl("csu-oby04pric05"),
        note: "Úmrtí v Česku s prvotní příčinou smrti E10 a E11–E14 v pětiletých obdobích podle věku a pohlaví (ČSÚ OBY04PRIC05, 2001–2025). Období nesrovnávejte jako trend: kódování příčin smrti se měnilo. Většina lidí s diabetem 1. typu má jinou prvotní příčinu smrti a v tabulce není.",
      },
      p.deathsByCause
    );
  }
  if (p.intensiveCare && p.intensiveCare.length > 0) {
    await write(
      "t1d-hospitalizations-intensive-care",
      {
        generatedAt,
        source: srcUrl("uzis-nr-23-01"),
        sources: [srcUrl("uzis-nr-23-01")].filter(Boolean),
        note: "Hospitalizace s hlavní diagnózou E10, při nichž pacient strávil alespoň den na JIP nebo ARO (ÚZIS NRIP NR-23-01, 2010–2025): případy, dny intenzivní péče, z toho JIP, ARO a dětská pracoviště, a průměr dnů na případ podle 4 věkových pásem (< 5 SDC, dny také podle pravidla < 5).",
      },
      p.intensiveCare
    );
  }
  if (p.hospitalStay && p.hospitalStay.length > 0) {
    await write(
      "t1d-hospitalizations-length-of-stay",
      {
        generatedAt,
        source: srcUrl("uzis-nr-04-09"),
        sources: [srcUrl("uzis-nr-04-09")].filter(Boolean),
        note: "Akutní hospitalizace s hlavní diagnózou E10 a ošetřovací dny na standardním lůžku a JIP (ÚZIS NRHZS NR-04-09, 2010–2025) podle typu zařízení (všechna, fakultní nemocnice, ostatní) a 4 věkových pásem, s průměrnou délkou pobytu (< 5 SDC). Počty se liší od NR-05-01 jiným pokrytím; dny JIP se shodují s NR-23-01.",
      },
      p.hospitalStay
    );
  }
  if (p.hospitalCommuting && p.hospitalCommuting.length > 0) {
    await write(
      "t1d-hospitalizations-commuting-by-region",
      {
        generatedAt,
        source: srcUrl("uzis-nr-04-38"),
        note: "Akutní hospitalizace s hlavní diagnózou E10 podle kraje bydliště a kraje nemocnice (ÚZIS NRHZS NR-04-38) ve třech pětiletých obdobích, pro všechny věky, 0–19 let a 20 a více let. Počítají se případy, ne lidé. Případy bez uvedeného bydliště v tabulce nejsou. Nemocnice v jiném kraji může být nejbližší a nic neříká o kvalitě péče.",
      },
      p.hospitalCommuting
    );
  }
  if (p.specialtyProcs && p.specialtyProcs.rows.length > 0) {
    await write(
      "t1d-procedures-by-specialty",
      {
        generatedAt,
        source: srcUrl("uzis-nr-04-78"),
        note: "Výkony u hlavní diagnózy E10 rozdělené podle 14 ověřených lékařských odborností (ÚZIS NR-04-78, 2021–2025). Nikdy nesčítejte unikátní pacienty napříč kódy.",
      },
      p.specialtyProcs.rows
    );
  }
  if (p.specialtyPatients && p.specialtyPatients.rows.length > 0) {
    const nr79Sources = familyUrls(p.sourceIds, "uzis-nr-04-79", srcUrl, true);
    await write(
      "t1d-patients-by-specialty",
      {
        generatedAt,
        source: srcUrl("uzis-nr-04-79"),
        sources: nr79Sources,
        years: p.specialtyPatients.years,
        note: "Deduplikované počty unikátních pacientů s hlavní diagnózou E10 podle smluvní lékařské odbornosti a roku (ÚZIS NR-04-79, 2010–2025, ochrana malých buněk < 5 SDC). Nikdy nesčítejte pacienty napříč odbornostmi (tentýž pacient navštíví více oborů v jednom roce).",
      },
      p.specialtyPatients.rows
    );
  }
  if (p.deviceCommuting && p.deviceCommuting.rows.length > 0) {
    await write(
      "t1d-device-commuting-by-district",
      {
        generatedAt,
        source: srcUrl("uzis-nr-04-46"),
        note: "Meziokresní dojíždění pacientů pro předepsání CGM/FGM senzorů a inzulinových pump (77 okresů LAU-1, ÚZIS NR-04-46, 2021–2025) ze sčitatelného objemu balení (mnozstvi). Počty 1 až 4 a podíly, ze kterých by šly dopočítat, jsou skryté, včetně doplňkové ochrany; celostátní podíl je spočtený před skrytím.",
      },
      p.deviceCommuting.rows
    );
  }
  if (p.devicePrescribing) {
    const note =
      "Osoboměsíce u diagnózy E10 (ÚZIS NR-04-68): součet pojištěnců za každý měsíc, nikoliv počet lidí za rok. Řádky pod 5 pojištěnci u jednoho kódu v nejsilnějším měsíci nebo pod 3 předepisujícími poskytovateli jsou skryty, včetně doplňkové ochrany.";
    const meta = {
      generatedAt,
      source: srcUrl("uzis-nr-04-68"),
      sources: [
        ...familyUrls(p.sourceIds, "uzis-nr-04-68", srcUrl, true),
        ...familyUrls(p.sourceIds, "uzis-nr-01-06", srcUrl, true),
      ],
      note,
      monthsByYear: p.devicePrescribing.monthsByYear,
    };
    await write("t1d-device-prescribing-by-region", meta, p.devicePrescribing.regionRows);
    await write("t1d-device-prescribing-by-site-type", meta, p.devicePrescribing.siteTypeRows);
  }
  const devicesMonthly = buildDevicesMonthlyRows({
    nr0430Monthly: p.devicesByInsurer?.monthlyTotals ?? [],
    nr0468Monthly: p.devicePrescribing?.monthlyRaw ?? [],
  });
  if (devicesMonthly.length > 0) {
    await write(
      "t1d-devices-monthly",
      {
        generatedAt,
        source: srcUrl("uzis-nr-04-30") || srcUrl("uzis-nr-04-68"),
        sources: [
          srcUrl("uzis-nr-04-30"),
          ...familyUrls(p.sourceIds, "uzis-nr-04-68", srcUrl, true),
          srcUrl("vzp-pzt-poukaz"),
        ].filter(Boolean),
        note: "Měsíční dynamika objemu balení a úhrad pomůcek sk. 05 (source_scope = all_diagnoses_nr0430: všech 7 pojišťoven 2021–2025 ze sady NR-04-30; source_scope = e10_nr0468: explicitní E10 pumpy a CGM 2025–2026 ze sady NR-04-68 s ochranou < 5 pojištěnců a < 3 IČO). Obě řady mají rozdílný rozsah diagnóz a nesčítají se.",
      },
      devicesMonthly
    );
  }
  if (p.sukl) {
    await writeSuklTables(
      write as Parameters<typeof writeSuklTables>[0],
      generatedAt,
      srcUrl,
      p.sukl
    );
  }
  if (hospSubcodes && hospSubcodes.rows.length > 0) {
    await write(
      "t1d-hospitalizations-e10-subcodes",
      {
        generatedAt,
        source: srcUrl("uzis-nr-04-40"),
        note: "Akutní hospitalizační případy z NRHZS (NR-04-40, 2010–2025) podle 4znakové hlavní diagnózy E10.0–E10.9 (včetně E10.1 DKA a E10.0 kómatu) s plnou ochranou malých buněk (< 5 SDC).",
        years: hospSubcodes.years,
      },
      hospSubcodes.rows
    );
    if (hospSubcodes.pregnancyRows && hospSubcodes.pregnancyRows.length > 0) {
      await write(
        "t1d-pregnancy-hospitalizations-o24",
        {
          generatedAt,
          source: srcUrl("uzis-nr-04-40"),
          note: "Akutní hospitalizační případy v těhotenství podle 4znakové hlavní diagnózy O24.0–O24.9 z NRHZS (NR-04-40, 2010–2025): oddělení pregestačního diabetu léčeného inzulinem (O24.0) od gestačního diabetu (O24.4) s plnou ochranou malých buněk (< 5 SDC).",
          years: hospSubcodes.pregnancyYears ?? hospSubcodes.years,
        },
        hospSubcodes.pregnancyRows
      );
    }
  }
  if (procs.rows.length > 0) {
    await write(
      "t1d-procedures-e10",
      {
        generatedAt,
        source: srcUrl("uzis-nr-04-77"),
        note: "Vykázané zdravotní výkony u hlavní diagnózy E10 (NR-04-77, 2021–2025). Unikátní pacienty nesčítejte napříč výkony.",
        years: procs.years,
      },
      procs.rows
    );
  }
  if (p.diabetesTypesOverview.length > 0) {
    await write(
      "t1d-diabetes-types-overview",
      {
        generatedAt,
        source: srcUrl("uzis-nr-04-77"),
        sources: [srcUrl("uzis-nr-04-77"), srcUrl("uzis-nr-05-01")].filter(Boolean),
        note: "Srovnání všech 7 diabetických kategorií MKN-10 (E10–E14, O24, P70) v ambulantních výkonech (NR-04-77) a hospitalizacích (NR-05-01, < 5 SDC). Sloupce z NR-04-77 nikdy nesčítejte mezi sebou.",
      },
      p.diabetesTypesOverview
    );
  }
}
