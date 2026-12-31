// Pure print data model for the one-page region profile; no DOM.
import { fmtCzk, translateRegionName } from "./explorer-logic.mjs";
import {
  CANONICAL_DOCS_BASE,
  suppressedText,
  fmtNum,
  fmtPct,
  fmtCount,
  fmtCi,
  fmtDeltaPp,
  formatCdsSummary,
  formatHospRows,
  formatClinicSplit,
  latestByYear,
} from "./print-profile-format.mjs";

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
        ? "Reimbursed sensor, 0–19 on insulin only (" + latestYear + ")"
        : "Hrazený senzor, 0–19 let jen na inzulinu (" + latestYear + ")",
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
        ? "Reimbursed pump, 0–19 on insulin only (" + latestYear + ")"
        : "Hrazená pumpa, 0–19 let jen na inzulinu (" + latestYear + ")",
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
        "Not a regional ranking: NDR (NR-18-01) reflects patient residence, whereas prescribing counts (NR-04-68) reflect the clinic location. Both show insurer-paid care only, not HbA1c, time in range or people who pay themselves. Differences may reflect Diabetes Center networks and commuting, not quality of care.",
        "Disclosure control: Suppressed (SDC) marks cells with fewer than 5 patients (or fewer than 3 prescribing providers) and complementary cells. Never interpret suppressed cells as zero.",
        "Privacy & clinics: Registered natural-person private practices are reported strictly as an aggregate count (no individual physician names).",
      ]
    : [
        "Nejde o žebříček krajů: NDR (NR-18-01) odpovídá bydlišti pacienta, zatímco předepisování pomůcek (NR-04-68) sídlu pracoviště. Obojí ukazuje jen hrazenou péči, ne HbA1c, čas v cílovém rozmezí ani lidi, kteří si pomůcky platí sami. Rozdíly mohou souviset s rozložením diabetologických center a dojížděním, kvalitu péče neměří.",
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
