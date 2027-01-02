// Pure Markdown section builders for Sections 5-9 of `reports/cz-t1d-overview.md`
// (NRPZS clinics, NDR trends/pediatric/regions/transition/cohort/age-sex/onset, NRHOSP
// hospitalizations, NR-04-77 procedures + preventive trend + ICD-10 diabetes types, provenance).
import type { DistrictClinicSummary, RegionClinicSummary } from "./clinics.ts";
import type { DiabetesTypeOverviewRow } from "./uzis-diabetes-types.ts";
import type { HospE10SubcodeRow } from "./uzis-hosp-4char.ts";
import type { HospitalizationYearRow } from "./uzis-hospitalizations.ts";
import type { NdrTransitionCohortRow } from "./uzis-ndr-cohort.ts";
import type { NdrOnsetByAgeRow, NdrPediatricAgeBandRow } from "./uzis-ndr-pediatric.ts";
import type {
  NdrAgeSexTechRow,
  NdrRegionYearRow,
  NdrTransitionRow,
  NdrYearRow,
  NdrYouthOnsetRow,
} from "./uzis-ndr.ts";
import type { ProcedureE10Row } from "./uzis-procedures.ts";

const fmt = (n: number) => n.toLocaleString("cs-CZ");
const HIDDEN_CS = "skryto (ochrana soukromí)";

// Suppressed counts are null in the data; the report uses opaque wording so primary and secondary SDC stay indistinguishable.
const hiddenOr = (n: number | null): string => (n === null ? HIDDEN_CS : fmt(n));

export type RegistersReportInput = {
  clinics: {
    totalSites: number;
    adultSites?: number;
    paediatricSites: number;
    bothSites?: number;
    rows: RegionClinicSummary[];
  };
  clinicsByDistrict: {
    districtsWithPaediatricSpecialty: number;
    districtsWithoutPaediatricSpecialty: number;
    rows: DistrictClinicSummary[];
  } | null;
  clinicsSites: {
    totalSitesAll: number;
    publishedLegalEntitySites: number;
    excludedNaturalPersonSites: number;
  } | null;
  ndrTrends: { years: number[]; rows: NdrYearRow[] } | null;
  ndrRegions: { years: number[]; rows: NdrRegionYearRow[] } | null;
  ndrTransition: { rows: NdrTransitionRow[] } | null;
  ndrTransitionCohort: { rows: NdrTransitionCohortRow[] } | null;
  ndrAgeSex: { rows: NdrAgeSexTechRow[] } | null;
  ndrOnset: { rows: NdrYouthOnsetRow[] } | null;
  ndrPedBands: { rows: NdrPediatricAgeBandRow[] } | null;
  ndrOnsetByAge: { rows: NdrOnsetByAgeRow[] } | null;
  hosp: { years: number[]; rows: HospitalizationYearRow[] } | null;
  hospSubcodes?: { years: number[]; rows: HospE10SubcodeRow[] } | null;
  hospByAge: {
    rows: Array<{
      year: number;
      age_from: number;
      total_cases: number | null;
      urgent_cases: number | null;
      planned_cases: number | null;
      other_admission_cases: number | null;
    }>;
  } | null;
  procs: { years: number[]; rows: ProcedureE10Row[] } | null;
  diabetesTypes: { rows: DiabetesTypeOverviewRow[] } | null;
  fullDevYear: number;
  latestDevYear: number;
  uzisDevicesMaxQuarterByYear: Record<string, number>;
  sources: Record<string, { finalUrl: string; sha256: string; lastModified: string | null }>;
};

/** Renders Sections 5-9 (clinics, NDR, hospitalizations, procedures/types, SHA-256 provenance). */
export function renderRegistersAndProvenanceSections(input: RegistersReportInput): string[] {
  const {
    clinics,
    clinicsByDistrict,
    clinicsSites,
    ndrTrends,
    ndrRegions,
    ndrTransition,
    ndrTransitionCohort,
    ndrAgeSex,
    ndrOnset,
    ndrPedBands,
    ndrOnsetByAge,
    hosp,
    hospByAge,
    procs,
    diabetesTypes,
    fullDevYear,
    latestDevYear,
    uzisDevicesMaxQuarterByYear,
    sources,
  } = input;

  const latestNdrYear = ndrTrends?.years[ndrTrends.years.length - 1] ?? 0;
  const ndrYouthRows = (ndrTrends?.rows ?? []).filter(
    (r) => r.cohort === "youth_0_19_insulin_only" && r.year >= 2015
  );
  const ndrAdultYoungRows = (ndrTrends?.rows ?? [])
    .filter((r) => r.cohort === "insulin_only_0_39" && r.year >= 2015)
    .sort((a, b) => a.year - b.year);
  const ndrLatestRegionYouth = (ndrRegions?.rows ?? [])
    .filter(
      (r) =>
        r.year === latestNdrYear &&
        r.cohort === "youth_0_19_insulin_only" &&
        r.region_code !== "CZ099"
    )
    .sort((a, b) => a.region_code.localeCompare(b.region_code));

  const transAllByAge = new Map(
    (ndrTransition?.rows ?? []).filter((r) => r.sex === "all").map((r) => [r.age, r])
  );
  const transMaleByAge = new Map(
    (ndrTransition?.rows ?? []).filter((r) => r.sex === "male").map((r) => [r.age, r])
  );
  const transFemaleByAge = new Map(
    (ndrTransition?.rows ?? []).filter((r) => r.sex === "female").map((r) => [r.age, r])
  );
  const transAges = [...transAllByAge.keys()].sort((a, b) => a - b);
  const closedCohortAge14 = (ndrTransitionCohort?.rows ?? [])
    .filter((r) => r.cohort_id === "cohort_2018_age14" && r.sex === "all")
    .sort((a, b) => a.year - b.year);

  const latestAgeSexYear = ndrAgeSex
    ? Math.max(...ndrAgeSex.rows.map((r) => r.year))
    : latestNdrYear;
  const ageSexLatestRows = (ndrAgeSex?.rows ?? []).filter((r) => r.year === latestAgeSexYear);
  const ageSexBands = ["0-19", "20-29", "30-39", "40-49", "50-59", "60+"] as const;
  const ageSexLookup = new Map(ageSexLatestRows.map((r) => [`${r.age_band}|${r.sex}`, r]));

  const latestPedYear =
    ndrPedBands && ndrPedBands.rows.length > 0
      ? Math.max(...ndrPedBands.rows.map((r) => r.year))
      : 0;
  const pedBandsOrder = ["0-4", "5-9", "10-14", "15-19"] as const;
  const pedLatestLookup = new Map(
    (ndrPedBands?.rows ?? [])
      .filter((r) => r.year === latestPedYear)
      .map((r) => [`${r.age_band}|${r.sex}`, r])
  );

  const onsetAgeBandsOrder = [
    "0-4",
    "5-9",
    "10-14",
    "15-19",
    "20-24",
    "25-29",
    "30-34",
    "35-39",
    "40-44",
    "45-49",
    "50-54",
    "55-59",
  ] as const;
  const onsetByAgeLookup = new Map(
    (ndrOnsetByAge?.rows ?? []).map((r) => [`${r.age_band}|${r.sex}`, r])
  );
  const onsetWindow = ndrOnsetByAge?.rows[0]?.window?.replace("-", "–") ?? "2015–2024";
  // Compute 0-19 vs 20-39 shares directly from integer `persistent_y0_y1` totals to avoid
  // accumulating pre-rounded band percentages across refreshes.
  const onsetCount019 = (["0-4", "5-9", "10-14", "15-19"] as const).reduce(
    (acc, b) => acc + (onsetByAgeLookup.get(`${b}|all`)?.persistent_y0_y1 ?? 0),
    0
  );
  const onsetCount2039 = (["20-24", "25-29", "30-34", "35-39"] as const).reduce(
    (acc, b) => acc + (onsetByAgeLookup.get(`${b}|all`)?.persistent_y0_y1 ?? 0),
    0
  );
  const onsetCount039 = onsetCount019 + onsetCount2039;
  const onsetShare019 = onsetCount039 > 0 ? (onsetCount019 * 100) / onsetCount039 : 0;
  const onsetShare2039 = onsetCount039 > 0 ? (onsetCount2039 * 100) / onsetCount039 : 0;

  const hospRecent = (hosp?.rows ?? []).filter((r) => r.year >= 2010);
  const latestHospYear = hospRecent[hospRecent.length - 1]?.year;
  const youthHospLatest = (hospByAge?.rows ?? [])
    .filter((r) => r.year === latestHospYear && r.age_from <= 15)
    .reduce(
      (acc, r) => ({
        total: acc.total + (r.total_cases ?? 0),
        urgent: acc.urgent + (r.urgent_cases ?? 0),
        planned: acc.planned + (r.planned_cases ?? 0),
        other: acc.other + (r.other_admission_cases ?? 0),
      }),
      { total: 0, urgent: 0, planned: 0, other: 0 }
    );
  const youthHospNote =
    latestHospYear && youthHospLatest.total > 0
      ? `v roce ${latestHospYear} šlo u dětí 0–19 let o ${((youthHospLatest.urgent / youthHospLatest.total) * 100).toLocaleString("cs-CZ", { maximumFractionDigits: 1 })} % neodkladných, ${((youthHospLatest.planned / youthHospLatest.total) * 100).toLocaleString("cs-CZ", { maximumFractionDigits: 1 })} % plánovaných a ${((youthHospLatest.other / youthHospLatest.total) * 100).toLocaleString("cs-CZ", { maximumFractionDigits: 1 })} % ostatních či překladových přijetí (důvod přijetí registr NR-05-01 neuvádí)`
      : "u dětí 0–19 let tvoří nadpoloviční část hospitalizací neakutní (plánovaná a ostatní/překladová) přijetí";

  const latestProcYear = procs?.years[procs.years.length - 1] ?? 0;
  const procYearsAsc = [...(procs?.years ?? [])].sort((a, b) => a - b);
  const keyProcsLatest = (procs?.rows ?? [])
    .filter((r) => r.year === latestProcYear && r.is_key_diabetology)
    .sort((a, b) => (b.unique_patients ?? 0) - (a.unique_patients ?? 0));

  const preventiveCodes = [
    "13022",
    "13051",
    "13053",
    "13024",
    "13055",
    "06130",
    "06131",
    "81675",
    "81449",
    "13117",
    "13118",
    "13119",
  ] as const;
  const preventiveTrend = preventiveCodes
    .map((code) => {
      const matches = (procs?.rows ?? []).filter((r) => r.procedure_code === code);
      if (matches.length === 0) return null;
      const byYear: Record<number, number | null> = {};
      for (const r of matches) byYear[r.year] = r.unique_patients;
      return { code, label: matches[matches.length - 1]!.procedure_label, byYear };
    })
    .filter(
      (
        x
      ): x is {
        code: (typeof preventiveCodes)[number];
        label: string;
        byYear: Record<number, number | null>;
      } => x !== null
    );

  const latestTypesProcYear = diabetesTypes
    ? Math.max(
        ...diabetesTypes.rows
          .filter((r) => r.outpatient_diab_patients_13022 !== null)
          .map((r) => r.year)
      )
    : 0;
  const latestTypesHospYear = diabetesTypes
    ? Math.max(
        ...diabetesTypes.rows.filter((r) => r.hospitalizations_total !== null).map((r) => r.year)
      )
    : 0;
  const typesProcLatest = (diabetesTypes?.rows ?? []).filter((r) => r.year === latestTypesProcYear);
  const typesHospByCode = new Map(
    (diabetesTypes?.rows ?? [])
      .filter((r) => r.year === latestTypesHospYear)
      .map((r) => [r.icd10_code, r])
  );

  return [
    "## 5. Diabetologická pracoviště v krajích ČR (ÚZIS NRPZS NR-01-06)",
    "",
    `Celkem **${fmt(clinics.totalSites)}** registrovaných diabetologických pracovišť (z toho **${fmt(clinics.adultSites ?? clinics.totalSites)}** s oborem endokrinologie a diabetologie pro dospělé, **${fmt(clinics.paediatricSites)}** s přesným oborem dětská endokrinologie a diabetologie a **${fmt(clinics.bothSites ?? 0)}** smíšených pracovišť s oběma obory současně; po přísném vyřazení praktiků, následné péče, lékáren, laboratoří, radiologií, lázní a center klinických studií, kromě pracovišť ručně ověřených na jejich webu).${clinicsByDistrict ? ` V okresním pohledu (\`t1d-clinics-by-district.csv\`, 77 okresů LAU-1 připojitelných 1:1 k \`t1d-ndr-by-district.csv\`) má přesný obor dětské diabetologie zapsán **${clinicsByDistrict.districtsWithPaediatricSpecialty} okresů** a **${clinicsByDistrict.districtsWithoutPaediatricSpecialty} okresů** vykazuje 0.` : ""}${clinicsSites ? ` Samostatný adresář \`t1d-clinics-sites.csv\` publikuje **${fmt(clinicsSites.publishedLegalEntitySites)}** pracovišť právnických osob a nemocnic (${fmt(clinicsSites.excludedNaturalPersonSites)} ordinací fyzických osob a pojmenovaných \`s.r.o.\` s lékařským titulem zůstává z důvodu minimalizace osobních údajů jen v součtech).` : ""} Nejde o přepočtené úvazky (FTE) ani o seznam akreditovaných Diabetologických center oprávněných k indikaci inzulinových pump (dle seznamu ČDS 20 dospělých center typu 1 a 2 a 6 pediatrických Center vysoce specializované péče; v [registru ČENDA](https://www.detskydiabetes.cz/registr-detskeho-diabetu-cenda) je zapojeno 48 dětských pracovišť, stav 12/2026, z nichž část je v NRPZS vedena pod obecným dětským lékařstvím + diabetologií):`,
    "",
    "| Kraj | Celkem unikátních pracovišť | Dospělá diabetologie | Dětská diabetologie | Smíšená (oba obory) |",
    "| --- | ---: | ---: | ---: | ---: |",
    ...clinics.rows.map(
      (r) =>
        `| ${r.region_name} | ${fmt(r.total_sites)} | ${fmt(r.adult_diabetology_sites)} | ${fmt(r.paediatric_diabetology_sites)} | ${fmt(r.both_diabetology_sites)} |`
    ),
    "",
    ...(ndrYouthRows.length > 0
      ? [
          `## 6. Dlouhodobé využívání CGM/FGM a inzulinových pump (NDR NR-18-01, 2015–${latestNdrYear})`,
          "",
          "Národní diabetologický registr (`NR-18-01`, 16 mil. osoboroků, 16 ročníků 2010–2025) neodděluje `E10`/`E11`. Příznak senzoru či pumpy znamená **alespoň jeden hrazený poukaz za kalendářní rok** (nejde o potvrzení nepřetržitého 365denního nošení). Níže uvádíme nejprve **primární dětskou inzulinovou kohortu `youth_0_19_insulin_only`** (`0–19 let`, `ATC A10A` bez `A10B` a `A10AE5*`) a hned poté širší kohortu **`insulin_only_0_39`** (děti i mladší dospělí s T1D do 39 let); všechny kohorty od roku 2010 jsou v `data/processed/t1d-ndr-trends.csv`.",
          "",
          "### Děti a dospívající 0–19 let čistě na inzulinu (`youth_0_19_insulin_only`)",
          "",
          "| Rok | Děti 0–19 let čistě na inzulinu | S inzulinovou pumpou | Podíl pump | Se senzorem (CGM/FGM) | Podíl senzorů |",
          "| --- | ---: | ---: | ---: | ---: | ---: |",
          ...ndrYouthRows.map(
            (r) =>
              `| ${r.year} | ${fmt(r.patients)} | ${hiddenOr(r.with_pump)} | ${r.pct_pump !== null ? `${r.pct_pump.toLocaleString("cs-CZ")} %` : HIDDEN_CS} | ${hiddenOr(r.with_any_sensor)} | ${r.pct_any_sensor !== null ? `${r.pct_any_sensor.toLocaleString("cs-CZ")} %` : HIDDEN_CS} |`
          ),
          "",
          ...(latestPedYear > 0
            ? [
                `### Dětská kohorta podle 5letých věkových pásem (${latestPedYear}, \`t1d-ndr-pediatric-age-bands\`)`,
                "",
                `Podrobné členění dětské čistě inzulinové kohorty \`0–19 let\` v \`t1d-ndr-pediatric-age-bands.csv\` (celá řada 2015–${latestPedYear} včetně chlapců a dívek). Podíl inzulinových pump klesá s věkem z předškolních dětí (\`0–4\` let) směrem k dospívajícím (\`15–19\` let); v pásmech \`0–4\` a \`5–9\` let je souběh \`Pumpa + rtCGM\` v roce ${latestPedYear} skrytý z důvodu ochrany soukromí (\`< 5\` SDC včetně sekundární ochrany):`,
                "",
                "| Věkové pásmo | Děti celkem | Senzory celkem (%) | Pumpa celkem (%) | Pumpa + rtCGM (%) | Pumpa dívky (%) | Pumpa chlapci (%) |",
                "| --- | ---: | ---: | ---: | ---: | ---: | ---: |",
                ...pedBandsOrder
                  .filter((b) => pedLatestLookup.has(`${b}|all`))
                  .map((b) => {
                    const a = pedLatestLookup.get(`${b}|all`)!;
                    const f = pedLatestLookup.get(`${b}|female`);
                    const m = pedLatestLookup.get(`${b}|male`);
                    const fmtP = (v: number | null | undefined) =>
                      v === null
                        ? HIDDEN_CS
                        : v !== undefined
                          ? `${v.toLocaleString("cs-CZ")} %`
                          : "-";
                    return `| ${b} let | ${hiddenOr(a.patients)} | ${fmtP(a.pct_any_sensor)} | ${fmtP(a.pct_pump)} | ${fmtP(a.pct_pump_and_cgm)} | ${fmtP(f?.pct_pump)} | ${fmtP(m?.pct_pump)} |`;
                  }),
                "",
              ]
            : []),
          ...(ndrAdultYoungRows.length > 0
            ? [
                "### Děti i mladší dospělí 0–39 let čistě na inzulinu (`insulin_only_0_39`)",
                "",
                "_Zahrnuje většinu mladších dospělých s T1D (ve věku 20–39 let s příměsí těhotenského diabetu GDM na inzulinu)._",
                "",
                "| Rok | Osoby 0–39 let čistě na inzulinu | S inzulinovou pumpou | Podíl pump | Se senzorem (CGM/FGM) | Podíl senzorů |",
                "| --- | ---: | ---: | ---: | ---: | ---: |",
                ...ndrAdultYoungRows.map(
                  (r) =>
                    `| ${r.year} | ${fmt(r.patients)} | ${hiddenOr(r.with_pump)} | ${r.pct_pump !== null ? `${r.pct_pump.toLocaleString("cs-CZ")} %` : HIDDEN_CS} | ${hiddenOr(r.with_any_sensor)} | ${r.pct_any_sensor !== null ? `${r.pct_any_sensor.toLocaleString("cs-CZ")} %` : HIDDEN_CS} |`
                ),
                "",
              ]
            : []),
          `### Krajské rozdíly u dětí a dospívajících 0–19 let čistě na inzulinu (${latestNdrYear}, všech 14 krajů podle kódu NUTS-3)`,
          "",
          "| Kód | Kraj | Děti 0–19 let čistě na inzulinu | Podíl senzorů (CGM/FGM) | Podíl inzulinových pump | 95% Wilsonův CI (pumpy) |",
          "| --- | --- | ---: | ---: | ---: | --- |",
          ...ndrLatestRegionYouth.map((r) => {
            const sensorLabel =
              r.pct_any_sensor !== null
                ? `${r.pct_any_sensor.toLocaleString("cs-CZ")} %`
                : HIDDEN_CS;
            const pumpLabel =
              r.pct_pump !== null ? `${r.pct_pump.toLocaleString("cs-CZ")} %` : HIDDEN_CS;
            const pumpCiLabel =
              r.pct_pump_ci_low !== null && r.pct_pump_ci_high !== null
                ? `${r.pct_pump_ci_low.toLocaleString("cs-CZ")}–${r.pct_pump_ci_high.toLocaleString("cs-CZ")} %`
                : HIDDEN_CS;
            return `| \`${r.region_code}\` | ${r.region_name} | ${hiddenOr(r.patients)} | ${sensorLabel} | ${pumpLabel} | ${pumpCiLabel} |`;
          }),
          "",
          "_Poznámka k ochraně soukromí (SDC): Skryté buňky v krajích (včetně sekundárního potlačení proti zpětnému dopočtu) chrání počty 1–4 osob i doplňky 1–4 osob bez senzoru; veřejné tabulky záměrně nerozlišují primární a sekundární potlačení._",
          "",
        ]
      : []),
    ...(transAges.length > 0
      ? [
          `### Přechod z dětské do dospělé péče (14–25 let, ženy i muži čistě na inzulinu, ${transAllByAge.get(transAges[0]!)!.window.replace("-", "–")})`,
          "",
          "Průřezové podíly senzorů a pump podle věku (odrážejí jak přechod, tak efekt ročníku narození) vedle ročních longitudinálních ukazatelů sledovaných po `id_pacient` (`výpadek z NDR` a `rok bez hrazeného senzoru`, podmíněný setrváním v NDR; výpadek z NDR zahrnuje i odchod do zahraničí). Setrvání v roce `y+1` ověřujeme vůči **celému NDR** (přidání metforminu není započteno jako výpadek). Zobrazujeme **obě pohlaví vedle sebe**: u žen ve věku 14–25 let se podíl pump pohybuje mezi 34,2 % a 40,2 % (u mužů 26,4–32,2 %), v dospělosti (19–25 let) mají ženy nižší podíl roku bez hrazeného senzoru (1,86–3,17 % vs. 3,73–4,48 % u mužů); u vybraných věků je `výpadek z NDR` nebo `rok bez hrazeného senzoru` skryt pod ochranou `< 5` (včetně ochrany proti zpětnému dopočtu 1–4 úmrtí):",
          "",
          "| Věk | Osoboroky (celkem) | Senzory muži | Senzory ženy | Pumpy muži | Pumpy ženy | Výpadek NDR muži | Výpadek NDR ženy | Rok bez hrazeného senzoru muži | Rok bez hrazeného senzoru ženy |",
          "| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
          ...transAges.map((age) => {
            const a = transAllByAge.get(age)!;
            const m = transMaleByAge.get(age);
            const f = transFemaleByAge.get(age);
            const fmtP = (v: number | null | undefined) =>
              v === null ? HIDDEN_CS : v !== undefined ? `${v.toLocaleString("cs-CZ")} %` : "-";
            return `| ${age} let | ${fmt(a.patient_years)} | ${fmtP(m?.pct_any_sensor)} | ${fmtP(f?.pct_any_sensor)} | ${fmtP(m?.pct_pump)} | ${fmtP(f?.pct_pump)} | ${fmtP(m?.care_gap_pct)} | ${fmtP(f?.care_gap_pct)} | ${fmtP(m?.sensor_dropped_next_year_pct)} | ${fmtP(f?.sensor_dropped_next_year_pct)} |`;
          }),
          "",
        ]
      : []),
    ...(closedCohortAge14.length > 0
      ? [
          "### Uzavřená longitudinální kohorta přechodu 14→21 let (`cohort_2018_age14`, 2018–2025, `t1d-ndr-transition-cohort`)",
          "",
          "Sleduje tutéž uzavřenou skupinu 14letých pojištěnců čistě na inzulinu z roku 2018 po anonymním `id_pacient` napříč 8 lety bez vlivu nově zachycených dospělých. Podíly senzorů a pump používají pevný **intention-to-treat (ITT)** jmenovatel `baseline_patients` a 95% Wilsonův interval spolehlivosti (`cgm_share_ci_*` platí pro všechny senzory rtCGM+FGM; úbytky 1–4 osob v `observed_in_ndr` jsou chráněny pod `< 5` SDC). **Pozor na Age-Period-Cohort (APC) efekt:** kohorta 2018 stárne současně s celostátním rozmachem úhrad CGM/pump 2018–2025, takže růst v tabulce odráží i kalendářní trend a je nutné ji číst vedle průřezově-longitudinální tabulky výše (druhá kohorta `cohort_2018_age16` 16→23 let a členění podle pohlaví jsou v `t1d-ndr-transition-cohort.csv`):",
          "",
          "| Rok | Věk | Výchozí kohorta (ITT) | Zachyceno v NDR | Podíl senzorů (ITT) | 95% Wilsonův CI (senzor) | Podíl pump (ITT) |",
          "| --- | ---: | ---: | ---: | ---: | --- | ---: |",
          ...closedCohortAge14.map((r) => {
            const fmtP = (v: number | null) =>
              v === null ? HIDDEN_CS : `${v.toLocaleString("cs-CZ")} %`;
            const ci =
              r.cgm_share_ci_low !== null && r.cgm_share_ci_high !== null
                ? `${r.cgm_share_ci_low.toLocaleString("cs-CZ")}–${r.cgm_share_ci_high.toLocaleString("cs-CZ")} %`
                : HIDDEN_CS;
            return `| ${r.year} | ${r.age} let | ${hiddenOr(r.baseline_patients)} | ${hiddenOr(r.observed_in_ndr)} | ${fmtP(r.pct_any_sensor)} | ${ci} | ${fmtP(r.pct_pump)} |`;
          }),
          "",
        ]
      : []),
    ...(ageSexLatestRows.length > 0
      ? [
          `### Technologie, FGM vs. rtCGM a zástupný odhad uzavřených smyček (AID) podle věku a pohlaví (${latestAgeSexYear})`,
          "",
          `Členění čistě inzulinové kohorty NDR (\`A10A\` bez \`A10B\` a fixních kombinací \`A10AE5*\`) v \`t1d-ndr-age-sex-tech.csv\` (řada 2018–${latestAgeSexYear}). Souběh pumpy a rtCGM v témže roce (\`pct_pump_and_cgm\`) slouží jako orientační zástupný odhad hybridních uzavřených smyček (AID, se zkreslením oběma směry: zahrnuje i nepropojené kombinace, na druhé straně nezahrnuje případné kombinace pumpy se senzorem vedeným v úhradové skupině \`FGM\` (\`05.02.04.02\`, např. komunitní otevřené smyčky typu AAPS; samotnou skupinu \`05.02.04.02\` zákon č. 288/2025 Sb. definuje bez komerčního napojení na pumpu, zatímco schválené komerční smyčky v ČR používají senzory ze skupiny \`05.02.05.01\`, např. \`FreeStyle Libre 3 Plus\` či \`Dexcom\`)); u dětí a mladých dospělých do 29 let už rtCGM překonalo FGM, zatímco od 30 let výše převažuje FGM (30–39 let: 40,9 % vs. 38,7 %; u žen v tomto pásmu ještě vede rtCGM):`,
          "",
          "| Věkové pásmo | Pacienti celkem | rtCGM (%) | FGM (%) | Pumpa + rtCGM (%) | rtCGM mezi uživateli pump (%) | Pumpa + rtCGM ženy (%) | Pumpa + rtCGM muži (%) |",
          "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
          ...ageSexBands
            .filter((b) => ageSexLookup.has(`${b}|all`))
            .map((b) => {
              const all = ageSexLookup.get(`${b}|all`)!;
              const f = ageSexLookup.get(`${b}|female`);
              const m = ageSexLookup.get(`${b}|male`);
              const fmtP = (v: number | null | undefined) =>
                v === null ? HIDDEN_CS : v !== undefined ? `${v.toLocaleString("cs-CZ")} %` : "-";
              return `| ${b} let | ${hiddenOr(all.patients)} | ${fmtP(all.pct_cgm)} | ${fmtP(all.pct_fgm)} | ${fmtP(all.pct_pump_and_cgm)} | ${fmtP(all.pct_cgm_among_pump)} | ${fmtP(f?.pct_pump_and_cgm)} | ${fmtP(m?.pct_pump_and_cgm)} |`;
            }),
          "",
          `#### Poměr mužů a žen podle věkových pásem (${latestAgeSexYear}, čistě inzulinová kohorta \`NR-18-01\`)`,
          "",
          "_Výkony `NR-04-77` sloupec pohlaví neuvádějí; pro poměr mužů a žen je proto nejpřesnějším veřejným zdrojem `t1d-ndr-age-sex-tech.csv`. V pásmech `0–39 let` převažují muži a chlapci stabilně zhruba 55 % ku 45 % (v `20–39` letech je mezi ženami navíc podíl GDM na inzulinu); od 40 let roste podíl T2D a v pásmu `60+` se poměr obrací v důsledku vyššího dožití žen._",
          "",
          "| Věkové pásmo | Celkem | Muži / chlapci | Podíl mužů | Ženy / dívky | Podíl žen |",
          "| --- | ---: | ---: | ---: | ---: | ---: |",
          ...ageSexBands
            .filter((b) => ageSexLookup.has(`${b}|all`))
            .map((b) => {
              const all = ageSexLookup.get(`${b}|all`)!;
              const m = ageSexLookup.get(`${b}|male`);
              const f = ageSexLookup.get(`${b}|female`);
              const fmtShare = (part: number | null | undefined, total: number | null) =>
                part !== null && part !== undefined && total !== null && total > 0
                  ? `${((part * 100) / total).toFixed(1).replace(".", ",")} %`
                  : HIDDEN_CS;
              return `| ${b} let | ${hiddenOr(all.patients)} | ${hiddenOr(m?.patients ?? null)} | ${fmtShare(m?.patients, all.patients)} | ${hiddenOr(f?.patients ?? null)} | ${fmtShare(f?.patients, all.patients)} |`;
            }),
          "",
        ]
      : []),
    ...(ndrOnset && ndrOnset.rows.length > 0
      ? [
          `### Rychlost nasazení senzoru a pumpy v 1. roce záchytu mládeže 0–19 let (${ndrOnset.rows[0]!.year}–${ndrOnset.rows[ndrOnset.rows.length - 1]!.year})`,
          "",
          "První výskyt `id_pacient` v NDR (čistě inzulinová kohorta `0–19 let` po 3letém vstupním filtračním období `2010–2012`, soubor `t1d-ndr-onset-adoption.csv`). Rychlý nárůst podílu senzorů po roce 2019 odráží rozšíření jejich úhrad ze zdravotního pojištění; v roce `2022` (`n = 754`) se v registru poprvé objevilo o 148 dětí více než v roce 2021 a o 214 více než v roce 2023 (registr neuvádí důvod ani státní příslušnost, rok 2022 proto nečtěte jako skok v počtu nových onemocnění); rok `2025` nemá uzavřené `Y+1`:",
          "",
          "| Rok záchytu | Nově zachycené děti | Senzor v Y0 | Pumpa v Y0 | Pumpa + rtCGM v Y0 | Senzor v Y+1 | Pumpa v Y+1 |",
          "| --- | ---: | ---: | ---: | ---: | ---: | ---: |",
          ...ndrOnset.rows.map((r) => {
            const fmtY0 = (v: number | null) =>
              v === null ? HIDDEN_CS : `${v.toLocaleString("cs-CZ")} %`;
            const fmtY1 = (v: number | null) =>
              r.observed_y1 === null && r.year >= latestNdrYear
                ? "neuzavřeno"
                : v === null
                  ? HIDDEN_CS
                  : `${v.toLocaleString("cs-CZ")} %`;
            return `| ${r.year} | ${hiddenOr(r.new_patients)} | ${fmtY0(r.pct_sensor_y0)} | ${fmtY0(r.pct_pump_y0)} | ${fmtY0(r.pct_pump_and_cgm_y0)} | ${fmtY1(r.pct_sensor_y1)} | ${fmtY1(r.pct_pump_y1)} |`;
          }),
          "",
        ]
      : []),
    ...(ndrOnsetByAge && ndrOnsetByAge.rows.length > 0
      ? [
          `### Věk při prvním záchytu diabetu léčeného čistě inzulinem (${onsetWindow}, 0–59 let, \`t1d-ndr-onset-by-age\`)`,
          "",
          `Rozdělení nově zachycených pojištěnců čistě na inzulinu (\`A10A\` bez \`A10B\` a fixních kombinací \`A10AE5*\`) podle věku při 1. výskytu v NDR po 5letém vstupním filtračním období \`2010–2014\` (doporučení NZIP 1768 proti falešné incidenci). Sloupec \`trvale na inzulinu (Y0 + Y+1)\` vyžaduje čistě inzulinovou léčbu i v následujícím roce, čímž odfiltruje zhruba 80 % nových ženských záznamů ve věku 20–39 let (převážně přechodného těhotenského diabetu GDM). V pásmu 0–39 let připadá zhruba **${onsetShare019.toFixed(1).replace(".", ",")} %** trvalých nových záchytů na dětství a dospívání (\`0–19\` let) a **${onsetShare2039.toFixed(1).replace(".", ",")} %** na mladou dospělost (\`20–39\` let; od 40 let výše roste v datech příměs diabetu 2. typu nasazeného přímo na inzulin a pozdního autoimunitního diabetu LADA; v roce 2022 se v registru objevilo skokově více nových záznamů, registr ale důvod ani státní příslušnost neeviduje):`,
          "",
          "| Věk při záchytu | Nově zachyceno (Y0, 10 let) | Trvale na inzulinu (Y0 + Y+1) | Roční průměr (Y0 + Y+1) | Podíl na 0–39 let | Muži (Y0 + Y+1) | Ženy (Y0 + Y+1) |",
          "| --- | ---: | ---: | ---: | ---: | ---: | ---: |",
          ...onsetAgeBandsOrder
            .filter((b) => onsetByAgeLookup.has(`${b}|all`))
            .map((b) => {
              const a = onsetByAgeLookup.get(`${b}|all`)!;
              const m = onsetByAgeLookup.get(`${b}|male`);
              const f = onsetByAgeLookup.get(`${b}|female`);
              const fmtN = (v: number | null | undefined) =>
                v === null ? HIDDEN_CS : v !== undefined ? fmt(v) : "-";
              const fmtAvg = (v: number | null | undefined) =>
                v === null
                  ? HIDDEN_CS
                  : v !== undefined
                    ? v.toLocaleString("cs-CZ", { maximumFractionDigits: 1 })
                    : "-";
              const fmtShare = (v: number | null | undefined) =>
                v === null ? "-" : v !== undefined ? `${v.toLocaleString("cs-CZ")} %` : "-";
              return `| ${b} let | ${fmtN(a.new_patients_y0)} | ${fmtN(a.persistent_y0_y1)} | ${fmtAvg(a.annual_avg_persistent)} | ${fmtShare(a.share_of_0_39_persistent_pct)} | ${fmtN(m?.persistent_y0_y1)} | ${fmtN(f?.persistent_y0_y1)} |`;
            }),
          "",
        ]
      : []),
    ...(hospRecent.length > 0
      ? [
          `## 7. Hospitalizace s hlavní diagnózou E10 (NRHOSP NR-05-01, 2010–${hospRecent[hospRecent.length - 1]!.year})`,
          "",
          `Kompletní řada 31 kalendářních let od roku 1994 je v \`data/processed/t1d-hospitalizations-e10.csv\`. Uvádí počty hospitalizačních případů s hlavní diagnózou E10 (nikoliv unikátních osob; hospitalizace, kde je E10 jen vedlejší diagnózou, registr NR-05-01 neobsahuje). **Pozor na interpretaci:** postupný pokles po roce 2010 se týká hlavně seniorů 60+ a nejspíš odráží odklon od staršího kódování inzulinovaného T2D jako E10. Skokový zlom v letech 2020–2021 přišel v době pandemie COVID-19 a nástupu úhradového systému CZ-DRG; skládání případů ÚZIS sjednocuje zpětně, takže zlom nevzniká ze skládání, a jeho příčinu otevřená data neukazují; ${youthHospNote}:`,
          "",
          "| Rok | Hospitalizace E10 celkem | Neodkladné (akutní) | Podíl akutních | Z toho 0–19 let | Akutní 0–19 let |",
          "| --- | ---: | ---: | ---: | ---: | ---: |",
          ...hospRecent.map(
            (r) =>
              `| ${r.year} | ${fmt(r.total_cases)} | ${fmt(r.urgent_cases)} | ${r.urgent_share_pct.toLocaleString("cs-CZ")} % | ${fmt(r.youth_0_19_cases)} | ${fmt(r.youth_0_19_urgent_cases)} |`
          ),
          "",
          ...(input.hospSubcodes && input.hospSubcodes.rows.length > 0
            ? (() => {
                const subMaxYear = Math.max(...input.hospSubcodes!.rows.map((r) => r.year));
                const subLatest = input.hospSubcodes!.rows.filter((r) => r.year === subMaxYear);
                const fmtCell = (v: number | null) => (v === null ? HIDDEN_CS : fmt(v));
                const fmtPct = (v: number | null) =>
                  v === null ? HIDDEN_CS : `${v.toLocaleString("cs-CZ")} %`;
                return [
                  `### 4znakové akutní hospitalizace podle podkódu MKN-10 E10.0–E10.9 (${subMaxYear}, NRHZS NR-04-40, pokrytí 2010–${subMaxYear})`,
                  "",
                  "_Akutní hospitalizační případy z NRHZS (metodika CZ-DRG; nezahrnuje následnou/dlouhodobou péči ani samoplátce). Bez `id_pacient` neoddělí DKA při prvním záchytu (manifestaci) od opakované DKA u již známého T1D. Celá 16letá řada je v `data/processed/t1d-hospitalizations-e10-subcodes.csv` (`< 5` SDC):_",
                  "",
                  "| MKN-10 | Podkód | Celkem | Podíl z roku | 0–19 let | 20–39 let | 40–59 let | 60+ let | Muži | Ženy |",
                  "| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
                  ...subLatest.map(
                    (r) =>
                      `| \`${r.icd10_code}\` | ${r.subcode_label_cs} | ${fmtCell(r.total_cases)} | ${fmtPct(r.share_of_year_pct)} | ${fmtCell(r.youth_0_19_cases)} | ${fmtCell(r.young_adult_20_39_cases)} | ${fmtCell(r.adult_40_59_cases)} | ${fmtCell(r.senior_60_plus_cases)} | ${fmtCell(r.male_cases)} | ${fmtCell(r.female_cases)} |`
                  ),
                  "",
                ];
              })()
            : []),
        ]
      : []),
    ...(keyProcsLatest.length > 0
      ? [
          `## 8. Klíčové diabetologické výkony u diagnózy E10 (${latestProcYear}, NR-04-77, pokrytí 2021–${latestProcYear})`,
          "",
          "Výkony odbornosti 103 (diabetologie), sesterské výkony odbornosti 911 (`06130`, `06131`, `06145`) a VZP-specifické kódy: signální pásma HbA1c (`13111`–`13114`, pouze ambulance v dobrovolném bonifikačním programu VZP PLUS – Diabetes) a AI screening retinopatie (`13117`–`13119`, ambulance se zvláštním smluvním dodatkem VZP pro fundus kameru s AI). Bodové výkony mají `total_czk = null`. Počty unikátních pacientů se nikdy nesčítají napříč různými kódy výkonů:",
          "",
          "| Kód výkonu | Název výkonu | Unikátní pacienti | Počet kontaktů | Vykázané body |",
          "| --- | --- | ---: | ---: | ---: |",
          ...keyProcsLatest.map(
            (r) =>
              `| \`${r.procedure_code}\` | ${r.procedure_label} | ${hiddenOr(r.unique_patients)} | ${hiddenOr(r.contacts)} | ${hiddenOr(r.total_points)} |`
          ),
          "",
          ...(preventiveTrend.length > 0 && procYearsAsc.length >= 2
            ? [
                `### ${procYearsAsc[procYearsAsc.length - 1]! - procYearsAsc[0]!}letý vývoj preventivní a edukační péče u diagnózy E10 (${procYearsAsc[0]}–${procYearsAsc[procYearsAsc.length - 1]}, ${procYearsAsc.length} ročníků, NR-04-77)`,
                "",
                "_Každý řádek uvádí unikátní pacienty s vykázaným výkonem a hlavní diagnózou `E10` v daném kalendářním roce; **řádky nikdy nesčítejte mezi sebou** (jeden pacient má typicky více výkonů ročně). Kódy `13117`–`13119` (AI screening retinopatie) platí pouze u pojištěnců VZP ČR v ambulancích se smluvním dodatkem VZP pro fundus kameru s AI (ne celá ČR):_",
                "",
                `| Kód | Výkon | ${procYearsAsc.join(" | ")} |`,
                `| --- | --- | ${procYearsAsc.map(() => "---:").join(" | ")} |`,
                ...preventiveTrend.map(
                  (p) =>
                    `| \`${p.code}\` | ${p.label} | ${procYearsAsc.map((y) => (p.byYear[y] !== undefined ? hiddenOr(p.byYear[y]!) : "-")).join(" | ")} |`
                ),
                "",
              ]
            : []),
        ]
      : []),
    ...(typesProcLatest.length > 0
      ? [
          `### Srovnání všech typů diabetu v MKN-10 (E10–E14, O24, P70; výkony ${latestTypesProcYear} a hospitalizace ${latestTypesHospYear})`,
          "",
          "Celá víceletá řada `2021–2025` je v `data/processed/t1d-diabetes-types-overview.csv`. Sloupce z `NR-04-77` jsou unikátní pacienti u jednoho výkonu (nikdy je nesčítejte mezi sebou); `13081` podhodnocuje reálný počet uživatelů pump (část péče se vykazuje pod jiným výkonem či pediatrií), `E11` nezahrnuje pacienty léčené jen u praktika (`odb. 001`), `O24` zahrnuje kromě GDM i pregestační T1D/T2D (`O24.0`/`O24.1`), `E12` je v ČR reziduální kódovací artefakt a `P70` tvoří novorozenecké hypoglykémie (`P70.0`–`P70.1`, `P70.3`–`P70.4`) vedle raritního neonatálního diabetu (`P70.2`). `LADA` a `MODY` nemají vlastní 3znakový kód MKN-10:",
          "",
          `| MKN-10 | Typ diabetu | Kontrola 13022 (${latestTypesProcYear}) | Pumpa 13081 (${latestTypesProcYear}) | HbA1c 81449 (${latestTypesProcYear}) | Hospitalizace (${latestTypesHospYear}) | Z toho akutní (%) |`,
          "| --- | --- | ---: | ---: | ---: | ---: | ---: |",
          ...typesProcLatest.map((r) => {
            const h = typesHospByCode.get(r.icd10_code);
            const fmtProc = (v: number | null | undefined) =>
              v === null || v === undefined ? HIDDEN_CS : fmt(v);
            const fmtHosp = (v: number | null | undefined) =>
              v === null || v === undefined ? HIDDEN_CS : fmt(v);
            const fmtPct = (v: number | null | undefined) =>
              v === null || v === undefined ? "-" : `${v.toLocaleString("cs-CZ")} %`;
            return `| \`${r.icd10_code}\` | ${r.type_label_cs} | ${fmtProc(r.outpatient_diab_patients_13022)} | ${fmtProc(r.pump_care_patients_13081)} | ${fmtProc(r.hba1c_lab_patients_81449)} | ${fmtHosp(h?.hospitalizations_total)} | ${fmtPct(h?.hospitalizations_urgent_pct)} |`;
          }),
          "",
        ]
      : []),
    "## 9. Ověření původu dat (SHA-256)",
    "",
    ...(latestDevYear !== fullDevYear
      ? [
          `Poznámka: data za rok **${latestDevYear}** jsou zatím předběžná (uzavřeno po Q${uzisDevicesMaxQuarterByYear[String(latestDevYear)]}).`,
          "",
        ]
      : []),
    "| Zdroj | Poslední změna | SHA-256 (začátek) |",
    "| --- | --- | --- |",
    ...Object.entries(sources).map(
      ([id, meta]) =>
        `| \`${id}\` | ${meta.lastModified ?? "neuvedeno"} | \`${meta.sha256.slice(0, 16)}\` |`
    ),
    "",
  ];
}
