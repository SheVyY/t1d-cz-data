// Pure print data model for the one-page district profile; no DOM.
import { formatExactDistrictPct, translateRegionName } from "./explorer-logic.mjs";
import {
  CANONICAL_DOCS_BASE,
  suppressedText,
  fmtPct,
  fmtCount,
  fmtCi,
  formatCdsSummary,
  formatHospRows,
  formatClinicSplit,
  latestByYear,
} from "./print-profile-format.mjs";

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
      label: isEn
        ? "Reimbursed sensor (0–19, insulin only)"
        : "Hrazený senzor (0–19 let, jen na inzulinu)",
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
      label: isEn
        ? "Reimbursed pump (0–19, insulin only)"
        : "Hrazená pumpa (0–19 let, jen na inzulinu)",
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
        "Not a district ranking: 95% Wilson confidence intervals overlap across small districts, and 1 to 2 youth shift shares by several percentage points. Data reflect patient residence (NR-18-01) and insurer-paid care only, not HbA1c, time in range, quality of care or people who pay themselves.",
        "Disclosure control: Suppressed (SDC) marks primary small cells (1–4 patients) and complementary/secondary cells protecting small totals. Never interpret suppressed cells as zero.",
        "Privacy & clinics: Registered natural-person private practices are reported strictly as an aggregate count (no individual physician names). Zero standalone pediatric-specialty sites in NRPZS does not imply absent care (ČENDA clinics may be listed under general pediatrics or nearby centers).",
      ]
    : [
        "Nejde o žebříček okresů: 95% Wilsonovy intervaly spolehlivosti se u menších okresů překrývají a 1 až 2 děti posunou podíl o několik procentních bodů. Údaje odpovídají bydlišti pacienta (NR-18-01) a ukazují jen hrazenou péči, ne HbA1c, čas v cílovém rozmezí, kvalitu péče ani lidi, kteří si pomůcky platí sami.",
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
