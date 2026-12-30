// Number, plural and table-row formatting shared by the printable district and region profiles.

export const PRINT_SUPPRESSED_LABEL = Object.freeze({
  cs: "Skryto (SDC)",
  en: "Suppressed (SDC)",
});

export const CANONICAL_DOCS_BASE = "https://data.sjednickou.cz/docs";

export function suppressedText(locale) {
  return locale === "en" ? PRINT_SUPPRESSED_LABEL.en : PRINT_SUPPRESSED_LABEL.cs;
}

export function fmtNum(val, isEn, maxFrac = 1, minFrac = 0) {
  if (val === null || val === undefined || !Number.isFinite(Number(val))) return null;
  return Number(val).toLocaleString(isEn ? "en-US" : "cs-CZ", {
    minimumFractionDigits: minFrac,
    maximumFractionDigits: maxFrac,
  });
}

export function fmtPct(val, isEn) {
  const n = fmtNum(val, isEn, 1, 1);
  if (n === null) return suppressedText(isEn ? "en" : "cs");
  return isEn ? n + "%" : n + " %";
}

export function fmtCount(val, isEn) {
  const n = fmtNum(val, isEn, 0, 0);
  return n === null ? suppressedText(isEn ? "en" : "cs") : n;
}

export function fmtCi(lo, hi, isEn) {
  const a = fmtNum(lo, isEn, 1, 1);
  const b = fmtNum(hi, isEn, 1, 1);
  if (a === null || b === null) return "";
  return isEn ? "95% CI: " + a + "–" + b + "%" : "95% CI: " + a + "–" + b + " %";
}

export function fmtDeltaPp(current, baseline, isEn) {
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

export function formatCdsSummary(cdsRow, isEn) {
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

export function formatHospRows(hospRow, isEn) {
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

export function formatClinicSplit(
  totalSites,
  adultSites,
  paediatricSites,
  institutionalCount,
  isEn
) {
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

export function latestByYear(rows, predicate) {
  let best = null;
  for (const r of rows || []) {
    if (!predicate(r)) continue;
    if (!best || Number(r.year) > Number(best.year)) best = r;
  }
  return best;
}
