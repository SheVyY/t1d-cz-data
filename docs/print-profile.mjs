// Single-page A4 printable editorial data profiles for Czech LAU-1 districts and NUTS-3 regions.
// Preserves < 5 SDC null suppression explicitly, never ranks districts or regions, excludes all
// natural-person doctor names (aggregate counts only), and uses strict CSP-safe DOM APIs only.
import { fmtCzk, formatExactDistrictPct, translateRegionName } from "./explorer-logic.mjs";

export const PRINT_SUPPRESSED_LABEL = Object.freeze({
  cs: "Skryto (SDC)",
  en: "Suppressed (SDC)",
});

const CANONICAL_DOCS_BASE = "https://data.sjednickou.cz/docs";

const EXTRA_DATA_FILES = {
  clinicsSites: "t1d-clinics-sites.json",
  cdsNetworks: "t1d-cds-networks-by-region.json",
  hospitalizations: "t1d-hospitalizations-by-region.json",
  clinicsRegion: "t1d-clinics-by-region.json",
  prescribingRegion: "t1d-device-prescribing-by-region.json",
  provenance: "provenance.json",
};

const fetchCache = new Map();

function resolveSafeRoot(rootPrefix) {
  return rootPrefix === "../.." ? "../.." : "..";
}

function suppressedText(locale) {
  return locale === "en" ? PRINT_SUPPRESSED_LABEL.en : PRINT_SUPPRESSED_LABEL.cs;
}

function fmtNum(val, isEn, maxFrac = 1, minFrac = 0) {
  if (val === null || val === undefined || !Number.isFinite(Number(val))) return null;
  return Number(val).toLocaleString(isEn ? "en-US" : "cs-CZ", {
    minimumFractionDigits: minFrac,
    maximumFractionDigits: maxFrac,
  });
}

function fmtPct(val, isEn) {
  const n = fmtNum(val, isEn, 1, 1);
  if (n === null) return suppressedText(isEn ? "en" : "cs");
  return isEn ? n + "%" : n + " %";
}

function fmtCount(val, isEn) {
  const n = fmtNum(val, isEn, 0, 0);
  return n === null ? suppressedText(isEn ? "en" : "cs") : n;
}

function fmtCi(lo, hi, isEn) {
  const a = fmtNum(lo, isEn, 1, 1);
  const b = fmtNum(hi, isEn, 1, 1);
  if (a === null || b === null) return "";
  return isEn ? "95% CI: " + a + "–" + b + "%" : "95% CI: " + a + "–" + b + " %";
}

function fmtDeltaPp(current, baseline, isEn) {
  if (
    current === null ||
    current === undefined ||
    baseline === null ||
    baseline === undefined ||
    !Number.isFinite(Number(current)) ||
    !Number.isFinite(Number(baseline))
  ) {
    return suppressedText(isEn ? "en" : "cs");
  }
  const diff = Number(current) - Number(baseline);
  const sign = diff > 0 ? "+" : diff < 0 ? "-" : "";
  const abs = Math.abs(diff).toLocaleString(isEn ? "en-US" : "cs-CZ", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  return isEn ? sign + abs + " pp" : sign + abs + " p. b.";
}

function csPlural(n, one, few, many) {
  const v = Math.abs(Number(n));
  if (v === 1) return one;
  if (v >= 2 && v <= 4) return few;
  return many;
}

function formatCdsSummary(cdsRow, isEn) {
  if (!cdsRow) return isEn ? "Not available" : "Nedostupné";
  const total = Number(cdsRow.total_centres ?? 0);
  const adult = Number(cdsRow.adult_centres ?? 0);
  const paed = Number(cdsRow.paediatric_centres ?? 0);
  const psychTotal = Number(cdsRow.psychology_sites ?? 0);
  const psychPaed = Number(cdsRow.psychology_paediatric_sites ?? 0);
  const centers = isEn
    ? total +
      " " +
      (total === 1 ? "Diabetes Center" : "Diabetes Centers") +
      " (" +
      adult +
      " adult, " +
      paed +
      " pediatric)"
    : total +
      " " +
      csPlural(
        total,
        "diabetologické centrum",
        "diabetologická centra",
        "diabetologických center"
      ) +
      " (" +
      adult +
      " " +
      csPlural(adult, "dospělé", "dospělá", "dospělých") +
      ", " +
      paed +
      " " +
      csPlural(paed, "dětské", "dětská", "dětských") +
      ")";
  const psych =
    psychTotal > 0
      ? isEn
        ? "Psychology: " + psychTotal + " (" + psychPaed + " pediatric)"
        : "Psychologie: " +
          psychTotal +
          " (z toho " +
          psychPaed +
          " " +
          csPlural(psychPaed, "dětské", "dětská", "dětských") +
          ")"
      : isEn
        ? "Psychology: 0 (none listed in ČDS)"
        : "Psychologie: 0 (v síti ČDS neuvedeno)";
  const nutr =
    cdsRow.nutrition_sites > 0
      ? (isEn ? "Nutrition: " : "Nutriční terapie: ") + cdsRow.nutrition_sites
      : isEn
        ? "Nutrition: 0 (none listed in ČDS)"
        : "Nutriční terapie: 0 (v síti ČDS neuvedeno)";
  const extra = isEn
    ? "Education: " + cdsRow.education_sites + ", podiatry: " + cdsRow.podiatry_sites
    : "Edukace: " + cdsRow.education_sites + ", podiatrie: " + cdsRow.podiatry_sites;
  return { centers, psych, nutr, extra };
}

function formatHospRows(hospRow, isEn) {
  if (!hospRow) return [];
  const totalStr = fmtCount(hospRow.total_cases, isEn);
  const urgentStr = fmtCount(hospRow.urgent_cases, isEn);
  const urgentPct =
    hospRow.total_cases && hospRow.urgent_cases !== null && hospRow.urgent_cases !== undefined
      ? " (" +
        fmtPct((Number(hospRow.urgent_cases) / Number(hospRow.total_cases)) * 100, isEn) +
        ")"
      : "";
  const plannedStr = fmtCount(hospRow.planned_cases, isEn);
  const youthStr = fmtCount(hospRow.youth_0_19_cases, isEn);
  const rateStr =
    hospRow.hosp_per_1000_ndr !== null && hospRow.hosp_per_1000_ndr !== undefined
      ? fmtNum(hospRow.hosp_per_1000_ndr, isEn, 1, 1) +
        (isEn ? " / 1,000 NDR" : " / 1 000 osob v NDR")
      : suppressedText(isEn ? "en" : "cs");
  return [
    {
      label: isEn ? "Total acute E10 episodes" : "Celkem hospitalizačních případů E10",
      value: totalStr,
      detail: isEn ? "Discharges (" + hospRow.year + ")" : "Propuštění (" + hospRow.year + ")",
    },
    {
      label: isEn ? "Emergency / planned" : "Neodkladná / plánovaná přijetí",
      value: urgentStr + urgentPct + " / " + plannedStr,
      detail: isEn ? "Youth 0–19: " + youthStr : "Mládež 0–19 let: " + youthStr,
    },
    {
      label: isEn ? "Rate per 1,000 NDR patients" : "Míra na 1 000 osob v NDR",
      value: rateStr,
      detail: isEn ? "Episodes, not unique people" : "Případy, nikoli unikátní osoby",
    },
  ];
}

function formatClinicSplit(totalSites, adultSites, paediatricSites, institutionalCount, isEn) {
  if (totalSites === null || totalSites === undefined) {
    return { main: "-", detail: isEn ? "Not available" : "Nedostupné" };
  }
  const hasSplit = institutionalCount !== null && institutionalCount !== undefined;
  const privateCount = hasSplit
    ? Math.max(0, Number(totalSites) - Number(institutionalCount))
    : null;
  const splitPart = hasSplit
    ? isEn
      ? institutionalCount + " institutional, " + privateCount + " private (aggregate)"
      : institutionalCount +
        " " +
        csPlural(institutionalCount, "právnická osoba", "právnické osoby", "právnických osob") +
        ", " +
        privateCount +
        " " +
        csPlural(privateCount, "soukromá praxe", "soukromé praxe", "soukromých praxí") +
        " (souhrn)"
    : "";
  const paedPart = isEn
    ? paediatricSites + " with pediatric diabetology"
    : paediatricSites + " s dětskou diabetologií";
  const detailParts = [splitPart, paedPart].filter(Boolean);
  if (adultSites !== null && adultSites !== undefined) {
    detailParts.push(
      isEn ? adultSites + " with adult diabetology" : adultSites + " s diabetologií pro dospělé"
    );
  }
  return {
    main: String(totalSites),
    detail: detailParts.join(" · "),
  };
}

function latestByYear(rows, predicate) {
  let best = null;
  for (const r of rows || []) {
    if (!predicate(r)) continue;
    if (!best || Number(r.year) > Number(best.year)) best = r;
  }
  return best;
}

/**
 * Builds a pure, serializable single-page A4 print data model for one Czech LAU-1 district.
 * Preserves all < 5 SDC nulls explicitly as "Potlačeno (< 5)" / "Suppressed (< 5)".
 */
export function buildDistrictPrintModel({
  districtCode,
  ndrDistrictRows = [],
  ndrTrendRows = [],
  clinicDistrictRows = [],
  clinicSiteRows = null,
  commutingRows = [],
  cdsRegionRows = [],
  hospRegionRows = [],
  snapshotDate = "",
  locale = "cs",
}) {
  const isEn = locale === "en";
  const sdc = suppressedText(locale);
  const normCode = String(districtCode ?? "")
    .trim()
    .toUpperCase();
  if (!normCode) return null;

  const youthRow =
    ndrDistrictRows.find(
      (r) =>
        String(r.district_code || "").toUpperCase() === normCode &&
        r.cohort === "youth_0_19_insulin_only"
    ) || null;
  const allAgesRow =
    ndrDistrictRows.find(
      (r) =>
        String(r.district_code || "").toUpperCase() === normCode && r.cohort === "insulin_only_all"
    ) || null;
  const primary = youthRow || allAgesRow;
  if (!primary) return null;

  const year = primary.year || 2025;
  const regionCode = primary.region_code || "";
  const districtName = primary.district_name || normCode;
  const parentRegionName = translateRegionName(primary.region_name || regionCode, locale);

  const youthCz = latestByYear(ndrTrendRows, (r) => r.cohort === "youth_0_19_insulin_only");
  const allCz = latestByYear(ndrTrendRows, (r) => r.cohort === "insulin_only_all");

  const clinicRow =
    clinicDistrictRows.find((r) => String(r.district_code || "").toUpperCase() === normCode) ||
    null;
  const institutionalCount = Array.isArray(clinicSiteRows)
    ? clinicSiteRows.filter((s) => String(s.district_code || "").toUpperCase() === normCode).length
    : null;
  const clinicSummary = formatClinicSplit(
    clinicRow?.total_sites ?? primary.clinics_total ?? null,
    clinicRow?.adult_diabetology_sites ?? primary.clinics_adult ?? null,
    clinicRow?.paediatric_diabetology_sites ?? primary.clinics_paediatric ?? null,
    institutionalCount,
    isEn
  );

  const commCgm = latestByYear(
    commutingRows,
    (r) => String(r.district_code || "").toUpperCase() === normCode && r.category === "cgm_sensor"
  );
  const commPump = latestByYear(
    commutingRows,
    (r) => String(r.district_code || "").toUpperCase() === normCode && r.category === "insulin_pump"
  );

  const cdsRow =
    cdsRegionRows.find((r) => String(r.region_code || "").toUpperCase() === regionCode) || null;
  const hospRow = latestByYear(
    hospRegionRows,
    (r) => String(r.region_code || "").toUpperCase() === regionCode
  );

  const formatShareCell = (row, numField, pctField, ciLowField, ciHighField) => {
    if (!row || row[pctField] === null || row[pctField] === undefined) {
      return { value: sdc, ci: "", suppressed: true };
    }
    const exact = formatExactDistrictPct(row[numField], row.patients, row[pctField], locale);
    return {
      value: exact,
      ci: fmtCi(row[ciLowField], row[ciHighField], isEn),
      suppressed: false,
    };
  };

  const youthCgm = formatShareCell(
    youthRow,
    "with_any_sensor",
    "pct_any_sensor",
    "cgm_share_ci_low",
    "cgm_share_ci_high"
  );
  const youthPump = formatShareCell(
    youthRow,
    "with_pump",
    "pct_pump",
    "pct_pump_ci_low",
    "pct_pump_ci_high"
  );
  const allCgm = formatShareCell(
    allAgesRow,
    "with_any_sensor",
    "pct_any_sensor",
    "cgm_share_ci_low",
    "cgm_share_ci_high"
  );
  const allPump = formatShareCell(
    allAgesRow,
    "with_pump",
    "pct_pump",
    "pct_pump_ci_low",
    "pct_pump_ci_high"
  );

  const youthCzCgm = youthCz ? fmtPct(youthCz.pct_any_sensor, isEn) : "-";
  const youthCzPump = youthCz ? fmtPct(youthCz.pct_pump, isEn) : "-";
  const allCzCgm = allCz ? fmtPct(allCz.pct_any_sensor, isEn) : "-";
  const allCzPump = allCz ? fmtPct(allCz.pct_pump, isEn) : "-";

  const formatCommRow = (label, entry) => {
    const ood =
      entry &&
      entry.out_of_district_prescribing_pct !== null &&
      entry.out_of_district_prescribing_pct !== undefined
        ? fmtPct(entry.out_of_district_prescribing_pct, isEn)
        : sdc;
    const oor =
      entry &&
      entry.out_of_region_prescribing_pct !== null &&
      entry.out_of_region_prescribing_pct !== undefined
        ? fmtPct(entry.out_of_region_prescribing_pct, isEn)
        : sdc;
    const nat =
      entry &&
      entry.national_out_of_district_prescribing_pct !== null &&
      entry.national_out_of_district_prescribing_pct !== undefined
        ? fmtPct(entry.national_out_of_district_prescribing_pct, isEn)
        : "-";
    let dest = sdc;
    if (entry && entry.top_dest_district_name) {
      const share =
        entry.top_dest_share_pct !== null && entry.top_dest_share_pct !== undefined
          ? " (" + fmtPct(entry.top_dest_share_pct, isEn) + ")"
          : "";
      dest = translateRegionName(entry.top_dest_district_name, locale) + share;
    } else if (entry && entry.out_of_district_prescribed_packages === 0) {
      dest = isEn ? "None (0%)" : "Žádný (0 %)";
    }
    return { label, ood, oor, nat, dest };
  };

  const cgmCommFormatted = formatCommRow(isEn ? "CGM/FGM sensors" : "Senzory CGM/FGM", commCgm);
  const pumpCommFormatted = formatCommRow(isEn ? "Insulin pumps" : "Inzulinové pumpy", commPump);
  const cdsFormatted = formatCdsSummary(cdsRow, isEn);

  const canonicalUrl = isEn
    ? CANONICAL_DOCS_BASE + "/en/districts.html?district=" + encodeURIComponent(normCode)
    : CANONICAL_DOCS_BASE + "/okresy.html?okres=" + encodeURIComponent(normCode);

  const metrics = [
    {
      label: isEn ? "Youth 0–19 CGM/FGM sensors" : "Senzory CGM/FGM (mládež 0–19 let)",
      value: youthCgm.value,
      suppressed: youthCgm.suppressed,
      detail: [
        youthCgm.ci,
        youthRow ? "n = " + fmtCount(youthRow.patients, isEn) : "",
        (isEn ? "CZ avg: " : "Průměr ČR: ") + youthCzCgm,
      ]
        .filter(Boolean)
        .join(" · "),
    },
    {
      label: isEn ? "Youth 0–19 insulin pumps" : "Inzulinové pumpy (mládež 0–19 let)",
      value: youthPump.value,
      suppressed: youthPump.suppressed,
      detail: [
        youthPump.ci,
        youthRow ? "n = " + fmtCount(youthRow.patients, isEn) : "",
        (isEn ? "CZ avg: " : "Průměr ČR: ") + youthCzPump,
      ]
        .filter(Boolean)
        .join(" · "),
    },
    {
      label: isEn ? "Registered clinics (NRPZS)" : "Registrované ambulance (NRPZS)",
      value: clinicSummary.main,
      suppressed: false,
      detail: clinicSummary.detail,
    },
    {
      label: isEn
        ? "Out-of-district prescribing (" + (commCgm?.year || commPump?.year || 2025) + ")"
        : "Předepsání pomůcek mimo okres (" + (commCgm?.year || commPump?.year || 2025) + ")",
      value: (isEn ? "CGM: " : "CGM: ") + cgmCommFormatted.ood,
      suppressed: cgmCommFormatted.ood === sdc,
      detail:
        (isEn ? "Pumps: " : "Pumpy: ") +
        pumpCommFormatted.ood +
        " · " +
        (isEn ? "CZ avg CGM: " : "Průměr ČR CGM: ") +
        cgmCommFormatted.nat,
    },
  ];

  const sections = [
    {
      heading: isEn
        ? "National Diabetes Register (NR-18-01, " +
          year +
          ") & out-of-district prescribing (NR-04-46)"
        : "Národní diabetologický registr (NR-18-01, " +
          year +
          ") a předepsání mimo okres (NR-04-46)",
      columns: isEn
        ? ["Cohort / indicator", "Patients (n)", "CGM / FGM", "Insulin pumps", "CZ benchmark"]
        : [
            "Kohorta / ukazatel",
            "Pacienti (n)",
            "Senzory CGM/FGM",
            "Inzulinové pumpy",
            "Průměr ČR",
          ],
      rows: [
        [
          isEn ? "Youth 0–19 (insulin-only)" : "Mládež 0–19 let (čistě na inzulinu)",
          fmtCount(youthRow?.patients ?? null, isEn),
          youthCgm.ci ? youthCgm.value + " (" + youthCgm.ci + ")" : youthCgm.value,
          youthPump.ci ? youthPump.value + " (" + youthPump.ci + ")" : youthPump.value,
          "CGM " + youthCzCgm + " / " + (isEn ? "Pumps " : "Pumpy ") + youthCzPump,
        ],
        [
          isEn ? "All ages (insulin-only, incl. T2D)" : "Všechny věky (čistě na inzulinu, vč. T2D)",
          fmtCount(allAgesRow?.patients ?? null, isEn),
          allCgm.ci ? allCgm.value + " (" + allCgm.ci + ")" : allCgm.value,
          allPump.ci ? allPump.value + " (" + allPump.ci + ")" : allPump.value,
          "CGM " + allCzCgm + " / " + (isEn ? "Pumps " : "Pumpy ") + allCzPump,
        ],
        [
          isEn ? "Prescribed outside district / region" : "Předepsáno mimo okres / kraj",
          "-",
          cgmCommFormatted.ood + " / " + cgmCommFormatted.oor,
          pumpCommFormatted.ood + " / " + pumpCommFormatted.oor,
          (isEn ? "Top CGM dest.: " : "Nejčastější cíl CGM: ") + cgmCommFormatted.dest,
        ],
      ],
    },
    {
      heading: isEn
        ? "Parent region context: " + parentRegionName + " (" + regionCode + ")"
        : "Kontext nadřazeného kraje: " + parentRegionName + " (" + regionCode + ")",
      columns: isEn ? ["Indicator", "Value", "Context"] : ["Ukazatel", "Hodnota", "Kontext"],
      rows: [
        ...(typeof cdsFormatted === "object"
          ? [
              [
                isEn ? "ČDS Diabetes Centers" : "Diabetologická centra ČDS",
                cdsFormatted.centers,
                cdsFormatted.extra,
              ],
              [
                isEn ? "ČDS psychology & nutrition" : "Psychologická a nutriční péče ČDS",
                cdsFormatted.psych,
                cdsFormatted.nutr,
              ],
            ]
          : []),
        ...formatHospRows(hospRow, isEn).map((h) => [h.label, h.value, h.detail]),
      ],
    },
  ];

  const caveats = isEn
    ? [
        "Not a district ranking: 95% Wilson confidence intervals overlap across small districts, and 1 to 2 youth shift shares by several percentage points. Data reflect patient residence (NR-18-01), not quality of care.",
        "Disclosure control: Suppressed (SDC) marks primary small cells (1–4 patients) and complementary/secondary cells protecting small totals. Never interpret suppressed cells as zero.",
        "Privacy & clinics: Registered natural-person private practices are reported strictly as an aggregate count (no individual physician names). Zero standalone pediatric-specialty sites in NRPZS does not imply absent care (ČENDA clinics may be listed under general pediatrics or nearby centers).",
      ]
    : [
        "Nejde o žebříček okresů: 95% Wilsonovy intervaly spolehlivosti se u menších okresů překrývají a 1 až 2 děti posunou podíl o několik procentních bodů. Údaje odpovídají bydlišti pacienta (NR-18-01), neměří kvalitu péče.",
        "Ochrana důvěrnosti: Skryto (SDC) označuje primárně malé buňky (1–4 osoby) i doplňkové/sekundární potlačení. Skrytou hodnotu nikdy nelze číst jako nulu.",
        "Soukromí a ambulance: Soukromé praxe fyzických osob jsou uvedeny pouze jako souhrnný počet bez jmen lékařů. Nula u samostatného dětského oboru v NRPZS neznamená chybějící péči (část pracovišť ČENDA je vedena pod obecnou pediatrií nebo v sousedním centru).",
      ];

  const sourcesLine = isEn
    ? "Primary sources: ÚZIS ČR (NDR NR-18-01, NRPZS NR-01-06, NR-04-46, NRHOSP NR-05-01), VZP ČR, ČDS."
    : "Primární zdroje: ÚZIS ČR (NDR NR-18-01, NRPZS NR-01-06, NR-04-46, NRHOSP NR-05-01), VZP ČR, ČDS.";

  const citationLine = isEn
    ? "License: CC BY 4.0 (t1d-cz-data, independent open-data publication, no medical advice) · Snapshot: " +
      (snapshotDate || String(year)) +
      " · " +
      canonicalUrl
    : "Licence: CC BY 4.0 (t1d-cz-data, nezávislá otevřená publikace, nenahrazuje lékařskou radu) · Data k: " +
      (snapshotDate || String(year)) +
      " · " +
      canonicalUrl;

  return {
    kind: "district",
    locale,
    eyebrow: isEn
      ? "District Data Profile (A4) · t1d-cz-data"
      : "Datový profil okresu (A4) · t1d-cz-data",
    title: districtName,
    subtitle: [
      isEn ? "LAU-1: " + normCode : "Kód LAU-1: " + normCode,
      parentRegionName + " (" + regionCode + ")",
      isEn ? "Data year: " + year : "Rok dat: " + year,
      snapshotDate ? (isEn ? "Snapshot: " + snapshotDate : "Data k: " + snapshotDate) : "",
    ]
      .filter(Boolean)
      .join(" · "),
    canonicalUrl,
    metrics,
    sections,
    caveats,
    sourcesLine,
    citationLine,
  };
}

/**
 * Builds a pure, serializable single-page A4 print data model for one Czech NUTS-3 region.
 * Preserves all < 5 SDC nulls explicitly as "Potlačeno (< 5)" / "Suppressed (< 5)".
 */
export function buildRegionPrintModel({
  regionCode,
  ndrRegionRows = [],
  ndrTrendRows = [],
  clinicRegionRows = [],
  clinicSiteRows = null,
  cdsRegionRows = [],
  hospRegionRows = [],
  prescribingRegionRows = [],
  snapshotDate = "",
  locale = "cs",
}) {
  const isEn = locale === "en";
  const sdc = suppressedText(locale);
  const normCode = String(regionCode ?? "")
    .trim()
    .toUpperCase();
  if (!normCode) return null;

  const regionNdr = ndrRegionRows.filter(
    (r) => String(r.region_code || "").toUpperCase() === normCode
  );
  if (regionNdr.length === 0) return null;

  const years = [...new Set(regionNdr.map((r) => Number(r.year)).filter(Number.isFinite))].sort(
    (a, b) => a - b
  );
  const latestYear = years[years.length - 1] || 2025;
  const targetBaseline = latestYear - 5;
  const baselineYear = years.includes(targetBaseline) ? targetBaseline : years[0] || latestYear;

  const findNdr = (cohort, yr) =>
    regionNdr.find((r) => r.cohort === cohort && Number(r.year) === yr) || null;
  const youthNow = findNdr("youth_0_19_insulin_only", latestYear);
  const youthBase = findNdr("youth_0_19_insulin_only", baselineYear);
  const u40Now = findNdr("insulin_only_0_39", latestYear);
  const u40Base = findNdr("insulin_only_0_39", baselineYear);

  const youthCzNow = ndrTrendRows.find(
    (r) => r.cohort === "youth_0_19_insulin_only" && Number(r.year) === latestYear
  );
  const u40CzNow = ndrTrendRows.find(
    (r) => r.cohort === "insulin_only_0_39" && Number(r.year) === latestYear
  );

  const rawName = (youthNow || u40Now || regionNdr[0]).region_name || normCode;
  const regionName = translateRegionName(rawName, locale);

  const clinicRow =
    clinicRegionRows.find((r) => String(r.region_code || "").toUpperCase() === normCode) || null;
  const institutionalCount = Array.isArray(clinicSiteRows)
    ? clinicSiteRows.filter((s) => String(s.region_code || "").toUpperCase() === normCode).length
    : null;
  const clinicSummary = formatClinicSplit(
    clinicRow?.total_sites ?? null,
    clinicRow?.adult_diabetology_sites ?? null,
    clinicRow?.paediatric_diabetology_sites ?? null,
    institutionalCount,
    isEn
  );
  const clinicRate =
    clinicRow?.clinics_per_1000_ndr !== null && clinicRow?.clinics_per_1000_ndr !== undefined
      ? fmtNum(clinicRow.clinics_per_1000_ndr, isEn, 1, 1) +
        (isEn ? " / 1,000 NDR" : " / 1 000 NDR")
      : "";

  const cdsRow =
    cdsRegionRows.find((r) => String(r.region_code || "").toUpperCase() === normCode) || null;
  const cdsFormatted = formatCdsSummary(cdsRow, isEn);

  const hospRow = latestByYear(
    hospRegionRows,
    (r) => String(r.region_code || "").toUpperCase() === normCode
  );

  const regPrescFull = prescribingRegionRows.filter(
    (r) => String(r.region_code || "").toUpperCase() === normCode && !r.provisional
  );
  const prescYear =
    regPrescFull.length > 0 ? Math.max(...regPrescFull.map((r) => Number(r.year))) : latestYear;
  const findPresc = (cat, age) =>
    regPrescFull.find(
      (r) => Number(r.year) === prescYear && r.device_category === cat && r.age_group === age
    ) || null;

  const canonicalUrl = isEn
    ? CANONICAL_DOCS_BASE +
      "/en/index.html?kraje=" +
      encodeURIComponent(normCode) +
      "#srovnavac-kraju"
    : CANONICAL_DOCS_BASE +
      "/index.html?kraje=" +
      encodeURIComponent(normCode) +
      "#srovnavac-kraju";

  const yCgmVal = fmtPct(youthNow?.pct_any_sensor ?? null, isEn);
  const yPumpVal = fmtPct(youthNow?.pct_pump ?? null, isEn);
  const yCgmCi = fmtCi(youthNow?.cgm_share_ci_low, youthNow?.cgm_share_ci_high, isEn);
  const yPumpCi = fmtCi(youthNow?.pct_pump_ci_low, youthNow?.pct_pump_ci_high, isEn);
  const yCgmVsCz = fmtDeltaPp(youthNow?.pct_any_sensor, youthCzNow?.pct_any_sensor, isEn);
  const yPumpVsCz = fmtDeltaPp(youthNow?.pct_pump, youthCzNow?.pct_pump, isEn);
  const yCgmDelta = fmtDeltaPp(youthNow?.pct_any_sensor, youthBase?.pct_any_sensor, isEn);
  const yPumpDelta = fmtDeltaPp(youthNow?.pct_pump, youthBase?.pct_pump, isEn);

  const u40CgmVal = fmtPct(u40Now?.pct_any_sensor ?? null, isEn);
  const u40PumpVal = fmtPct(u40Now?.pct_pump ?? null, isEn);
  const u40CgmVsCz = fmtDeltaPp(u40Now?.pct_any_sensor, u40CzNow?.pct_any_sensor, isEn);
  const u40PumpVsCz = fmtDeltaPp(u40Now?.pct_pump, u40CzNow?.pct_pump, isEn);
  const u40CgmDelta = fmtDeltaPp(u40Now?.pct_any_sensor, u40Base?.pct_any_sensor, isEn);
  const u40PumpDelta = fmtDeltaPp(u40Now?.pct_pump, u40Base?.pct_pump, isEn);

  const deltaSpanLabel = baselineYear + "–" + latestYear;

  const metrics = [
    {
      label: isEn
        ? "Youth 0–19 CGM/FGM (" + latestYear + ")"
        : "Senzory CGM/FGM, mládež 0–19 (" + latestYear + ")",
      value: yCgmVal,
      suppressed: yCgmVal === sdc,
      detail: [
        yCgmCi,
        (isEn ? "vs CZ: " : "oproti ČR: ") + yCgmVsCz,
        deltaSpanLabel + ": " + yCgmDelta,
      ]
        .filter(Boolean)
        .join(" · "),
    },
    {
      label: isEn
        ? "Youth 0–19 insulin pumps (" + latestYear + ")"
        : "Inzulinové pumpy, mládež 0–19 (" + latestYear + ")",
      value: yPumpVal,
      suppressed: yPumpVal === sdc,
      detail: [
        yPumpCi,
        (isEn ? "vs CZ: " : "oproti ČR: ") + yPumpVsCz,
        deltaSpanLabel + ": " + yPumpDelta,
      ]
        .filter(Boolean)
        .join(" · "),
    },
    {
      label: isEn ? "Registered clinics (NRPZS)" : "Registrované ambulance (NRPZS)",
      value: clinicSummary.main,
      suppressed: false,
      detail: [clinicSummary.detail, clinicRate].filter(Boolean).join(" · "),
    },
    {
      label: isEn ? "ČDS specialized network" : "Specializovaná síť ČDS",
      value: typeof cdsFormatted === "object" ? cdsFormatted.centers : cdsFormatted,
      suppressed: false,
      detail:
        typeof cdsFormatted === "object" ? cdsFormatted.psych + " · " + cdsFormatted.nutr : "",
    },
  ];

  const prescSpecs = [
    {
      label: isEn ? "CGM/FGM sensors (0–19)" : "Senzory CGM/FGM (0–19 let)",
      row: findPresc("cgm_sensor", "0-19"),
    },
    {
      label: isEn ? "CGM/FGM sensors (20+)" : "Senzory CGM/FGM (20+ let)",
      row: findPresc("cgm_sensor", "20+"),
    },
    {
      label: isEn ? "Insulin pumps (0–19)" : "Inzulinové pumpy (0–19 let)",
      row: findPresc("insulin_pump", "0-19"),
    },
    {
      label: isEn ? "Insulin pumps (20+)" : "Inzulinové pumpy (20+ let)",
      row: findPresc("insulin_pump", "20+"),
    },
  ];

  const sections = [
    {
      heading: isEn
        ? "Technology adoption & multi-year change (" + deltaSpanLabel + ", NR-18-01)"
        : "Využívání technologií a víceletá změna (" + deltaSpanLabel + ", NR-18-01)",
      columns: isEn
        ? [
            "Cohort",
            "Patients (n)",
            "CGM (" + latestYear + " / Δ)",
            "Pumps (" + latestYear + " / Δ)",
            "vs CZ avg",
          ]
        : [
            "Kohorta",
            "Pacienti (n)",
            "CGM (" + latestYear + " / Δ)",
            "Pumpy (" + latestYear + " / Δ)",
            "Oproti ČR",
          ],
      rows: [
        [
          isEn ? "Youth 0–19 (insulin-only)" : "Mládež 0–19 let (čistě na inzulinu)",
          fmtCount(youthNow?.patients ?? null, isEn),
          yCgmVal + " (" + yCgmDelta + ")",
          yPumpVal + " (" + yPumpDelta + ")",
          "CGM " + yCgmVsCz + " / " + (isEn ? "Pumps " : "Pumpy ") + yPumpVsCz,
        ],
        [
          isEn ? "Ages 0–39 (insulin-only)" : "Věk 0–39 let (čistě na inzulinu)",
          fmtCount(u40Now?.patients ?? null, isEn),
          u40CgmVal + " (" + u40CgmDelta + ")",
          u40PumpVal + " (" + u40PumpDelta + ")",
          "CGM " + u40CgmVsCz + " / " + (isEn ? "Pumps " : "Pumpy ") + u40PumpVsCz,
        ],
      ],
    },
    {
      heading: isEn
        ? "Device prescribing by region (" +
          prescYear +
          ", NR-04-82) & acute E10 hospitalizations (NR-05-01)"
        : "Předepisování pomůcek v kraji (" +
          prescYear +
          ", NR-04-82) a hospitalizace E10 (NR-05-01)",
      columns: isEn
        ? [
            "Category / age",
            "Prescribing sites",
            "Mean monthly persons",
            "Quantity",
            "Reimbursement",
          ]
        : [
            "Kategorie / věk",
            "Předepisující pracoviště",
            "Prům. osob / měsíc",
            "Množství",
            "Úhrada VZP",
          ],
      rows: prescSpecs.map(({ label, row }) => [
        label,
        fmtCount(row?.prescribing_sites ?? null, isEn),
        row?.mean_monthly_persons !== null && row?.mean_monthly_persons !== undefined
          ? fmtNum(row.mean_monthly_persons, isEn, 1, 1)
          : sdc,
        fmtCount(row?.quantity ?? null, isEn),
        row?.reimbursement_czk !== null && row?.reimbursement_czk !== undefined
          ? fmtCzk(row.reimbursement_czk, locale)
          : sdc,
      ]),
    },
    ...(hospRow
      ? [
          {
            heading: isEn
              ? "Acute E10 hospitalizations & ČDS network (" + hospRow.year + ")"
              : "Hospitalizace E10 (" + hospRow.year + ") a síť ČDS",
            columns: isEn ? ["Indicator", "Value", "Context"] : ["Ukazatel", "Hodnota", "Kontext"],
            rows: [
              ...formatHospRows(hospRow, isEn).map((h) => [h.label, h.value, h.detail]),
              ...(typeof cdsFormatted === "object"
                ? [
                    [
                      isEn ? "ČDS education & podiatry" : "Edukace a podiatrie ČDS",
                      cdsFormatted.extra,
                      cdsFormatted.psych + " · " + cdsFormatted.nutr,
                    ],
                  ]
                : []),
            ],
          },
        ]
      : []),
  ];

  const caveats = isEn
    ? [
        "Not a regional ranking: NDR (NR-18-01) reflects patient residence, whereas prescribing counts (NR-04-68) reflect the clinic location. Differences reflect Diabetes Center networks and commuting, not quality of care.",
        "Disclosure control: Suppressed (SDC) marks cells with fewer than 5 patients (or fewer than 3 prescribing providers) and complementary cells. Never interpret suppressed cells as zero.",
        "Privacy & clinics: Registered natural-person private practices are reported strictly as an aggregate count (no individual physician names).",
      ]
    : [
        "Nejde o žebříček krajů: NDR (NR-18-01) odpovídá bydlišti pacienta, zatímco předepisování pomůcek (NR-04-68) sídlu pracoviště. Rozdíly odrážejí rozložení diabetologických center a dojíždění, neměří kvalitu péče.",
        "Ochrana důvěrnosti: Skryto (SDC) označuje buňky s méně než 5 osobami (nebo méně než 3 předepisujícími pracovišti) i doplňkové potlačení. Skrytou hodnotu nikdy nelze číst jako nulu.",
        "Soukromí a ambulance: Soukromé praxe fyzických osob jsou uvedeny pouze jako souhrnný počet bez jmen lékařů.",
      ];

  const sourcesLine = isEn
    ? "Primary sources: ÚZIS ČR (NDR NR-18-01, NRPZS NR-01-06, NR-04-68, NRHOSP NR-05-01), VZP ČR, ČDS."
    : "Primární zdroje: ÚZIS ČR (NDR NR-18-01, NRPZS NR-01-06, NR-04-68, NRHOSP NR-05-01), VZP ČR, ČDS.";

  const citationLine = isEn
    ? "License: CC BY 4.0 (t1d-cz-data, independent open-data publication, no medical advice) · Snapshot: " +
      (snapshotDate || String(latestYear)) +
      " · " +
      canonicalUrl
    : "Licence: CC BY 4.0 (t1d-cz-data, nezávislá otevřená publikace, nenahrazuje lékařskou radu) · Data k: " +
      (snapshotDate || String(latestYear)) +
      " · " +
      canonicalUrl;

  return {
    kind: "region",
    locale,
    eyebrow: isEn
      ? "Region Data Profile (A4) · t1d-cz-data"
      : "Datový profil kraje (A4) · t1d-cz-data",
    title: regionName,
    subtitle: [
      "NUTS-3: " + normCode,
      isEn ? "Data year: " + latestYear : "Rok dat: " + latestYear,
      snapshotDate ? (isEn ? "Snapshot: " + snapshotDate : "Data k: " + snapshotDate) : "",
    ]
      .filter(Boolean)
      .join(" · "),
    canonicalUrl,
    metrics,
    sections,
    caveats,
    sourcesLine,
    citationLine,
  };
}

/** Ensures the dedicated `#print-profile-sheet` container exists directly under `document.body`. */
export function ensurePrintSheetContainer(doc = document) {
  let el = doc.getElementById ? doc.getElementById("print-profile-sheet") : null;
  if (!el) {
    el = doc.createElement("section");
    el.setAttribute("id", "print-profile-sheet");
    el.className = "print-profile-sheet";
    el.setAttribute("aria-label", "Printable A4 data profile");
    if (doc.body) doc.body.appendChild(el);
  }
  return el;
}

/**
 * Populates `#print-profile-sheet` with a clean single-page A4 editorial brief using strict CSP-safe DOM APIs.
 */
export function renderPrintProfileSheet(model, container = ensurePrintSheetContainer()) {
  if (!model || !container) return false;

  container.setAttribute("data-profile-kind", model.kind);
  container.setAttribute("aria-label", model.eyebrow + " " + model.title);

  const header = document.createElement("header");
  header.className = "pps-header";
  const eyebrow = document.createElement("p");
  eyebrow.className = "pps-eyebrow";
  eyebrow.textContent = model.eyebrow;
  const h1 = document.createElement("h2");
  h1.className = "pps-title";
  h1.textContent = model.title;
  const sub = document.createElement("p");
  sub.className = "pps-subtitle";
  sub.textContent = model.subtitle;
  const urlLine = document.createElement("p");
  urlLine.className = "pps-url";
  urlLine.textContent = model.canonicalUrl;
  header.append(eyebrow, h1, sub, urlLine);

  const strip = document.createElement("div");
  strip.className = "pps-metrics";
  for (const m of model.metrics) {
    const item = document.createElement("div");
    item.className = "pps-metric";
    const lbl = document.createElement("span");
    lbl.className = "pps-metric-label";
    lbl.textContent = m.label;
    const val = document.createElement("strong");
    val.className = m.suppressed ? "pps-metric-val is-sdc" : "pps-metric-val";
    val.textContent = m.value;
    item.append(lbl, val);
    if (m.detail) {
      const det = document.createElement("span");
      det.className = "pps-metric-detail";
      det.textContent = m.detail;
      item.appendChild(det);
    }
    strip.appendChild(item);
  }

  const body = document.createElement("div");
  body.className = "pps-sections";
  for (const sec of model.sections) {
    const block = document.createElement("div");
    block.className = "pps-section";
    const h3 = document.createElement("h3");
    h3.className = "pps-section-title";
    h3.textContent = sec.heading;
    const table = document.createElement("table");
    table.className = "pps-table";
    const thead = document.createElement("thead");
    const trHead = document.createElement("tr");
    for (const col of sec.columns) {
      const th = document.createElement("th");
      th.scope = "col";
      th.textContent = col;
      trHead.appendChild(th);
    }
    thead.appendChild(trHead);
    const tbody = document.createElement("tbody");
    for (const r of sec.rows) {
      const tr = document.createElement("tr");
      r.forEach((cell, idx) => {
        const node = document.createElement(idx === 0 ? "th" : "td");
        if (idx === 0) node.scope = "row";
        node.textContent = String(cell);
        tr.appendChild(node);
      });
      tbody.appendChild(tr);
    }
    table.append(thead, tbody);
    block.append(h3, table);
    body.appendChild(block);
  }

  const caveatBox = document.createElement("div");
  caveatBox.className = "pps-caveats";
  for (const text of model.caveats) {
    const p = document.createElement("p");
    p.textContent = text;
    caveatBox.appendChild(p);
  }

  const footer = document.createElement("footer");
  footer.className = "pps-footer";
  const srcP = document.createElement("p");
  srcP.textContent = model.sourcesLine;
  const citP = document.createElement("p");
  citP.textContent = model.citationLine;
  footer.append(srcP, citP);

  container.replaceChildren(header, strip, body, caveatBox, footer);
  return true;
}

async function fetchCachedJson(rootPrefix, filename) {
  const safeRoot = resolveSafeRoot(rootPrefix);
  const key = safeRoot + "/" + filename;
  if (fetchCache.has(key)) return fetchCache.get(key);
  const promise = fetch(safeRoot + "/data/processed/" + filename)
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
  fetchCache.set(key, promise);
  return promise;
}

function invokeBrowserPrint(model, announceStatus) {
  const container = ensurePrintSheetContainer(document);
  renderPrintProfileSheet(model, container);
  if (document.body) {
    document.body.classList.add("print-profile-mode");
    const cleanup = () => {
      document.body.classList.remove("print-profile-mode");
    };
    window.addEventListener("afterprint", cleanup, { once: true });
  }
  if (typeof announceStatus === "function") {
    announceStatus(
      model.locale === "en"
        ? "Prepared printable A4 data profile for " + model.title + "."
        : "Připraven tiskový datový profil A4 pro: " + model.title + "."
    );
  }
  if (typeof window.print === "function") {
    window.print();
  }
}

/** Lazy-loads supplementary JSONs, builds the District A4 profile, renders `#print-profile-sheet`, and prints. */
export async function openDistrictPrintProfile({
  districtCode,
  rootPrefix = "..",
  locale = "cs",
  ndrDistrictRows = [],
  ndrTrendRows = [],
  clinicDistrictRows = [],
  commutingRows = [],
  snapshotDate = "",
  announceStatus,
}) {
  const [sitesJson, cdsJson, hospJson, provJson] = await Promise.all([
    fetchCachedJson(rootPrefix, EXTRA_DATA_FILES.clinicsSites),
    fetchCachedJson(rootPrefix, EXTRA_DATA_FILES.cdsNetworks),
    fetchCachedJson(rootPrefix, EXTRA_DATA_FILES.hospitalizations),
    snapshotDate ? Promise.resolve(null) : fetchCachedJson(rootPrefix, EXTRA_DATA_FILES.provenance),
  ]);
  const resolvedDate =
    snapshotDate || (provJson?.generatedAt ? String(provJson.generatedAt).slice(0, 10) : "");
  const model = buildDistrictPrintModel({
    districtCode,
    ndrDistrictRows,
    ndrTrendRows,
    clinicDistrictRows,
    clinicSiteRows: Array.isArray(sitesJson?.rows) ? sitesJson.rows : null,
    commutingRows,
    cdsRegionRows: Array.isArray(cdsJson?.rows) ? cdsJson.rows : [],
    hospRegionRows: Array.isArray(hospJson?.rows) ? hospJson.rows : [],
    snapshotDate: resolvedDate,
    locale,
  });
  if (!model) return false;
  invokeBrowserPrint(model, announceStatus);
  return true;
}

/** Lazy-loads supplementary JSONs, builds the Region A4 profile, renders `#print-profile-sheet`, and prints. */
export async function openRegionPrintProfile({
  regionCode,
  rootPrefix = "..",
  locale = "cs",
  ndrRegionRows = [],
  ndrTrendRows = [],
  snapshotDate = "",
  announceStatus,
}) {
  const [clinicsRegJson, sitesJson, cdsJson, hospJson, prescJson, provJson] = await Promise.all([
    fetchCachedJson(rootPrefix, EXTRA_DATA_FILES.clinicsRegion),
    fetchCachedJson(rootPrefix, EXTRA_DATA_FILES.clinicsSites),
    fetchCachedJson(rootPrefix, EXTRA_DATA_FILES.cdsNetworks),
    fetchCachedJson(rootPrefix, EXTRA_DATA_FILES.hospitalizations),
    fetchCachedJson(rootPrefix, EXTRA_DATA_FILES.prescribingRegion),
    snapshotDate ? Promise.resolve(null) : fetchCachedJson(rootPrefix, EXTRA_DATA_FILES.provenance),
  ]);
  const resolvedDate =
    snapshotDate || (provJson?.generatedAt ? String(provJson.generatedAt).slice(0, 10) : "");
  const model = buildRegionPrintModel({
    regionCode,
    ndrRegionRows,
    ndrTrendRows,
    clinicRegionRows: Array.isArray(clinicsRegJson?.rows) ? clinicsRegJson.rows : [],
    clinicSiteRows: Array.isArray(sitesJson?.rows) ? sitesJson.rows : null,
    cdsRegionRows: Array.isArray(cdsJson?.rows) ? cdsJson.rows : [],
    hospRegionRows: Array.isArray(hospJson?.rows) ? hospJson.rows : [],
    prescribingRegionRows: Array.isArray(prescJson?.rows) ? prescJson.rows : [],
    snapshotDate: resolvedDate,
    locale,
  });
  if (!model) return false;
  invokeBrowserPrint(model, announceStatus);
  return true;
}
