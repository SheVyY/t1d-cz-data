// Pure, DOM-free client logic for the t1d-cz-data static web explorer (docs/).
// Exported as a native ES module so both browsers (via docs/app.js) and Node tests
// (tests/docs-logic.test.ts) execute the exact same allowlist, filtering, sorting,
// and Czech 2026 UHS annual CGM limit calculator code without a bundler.

export const ALLOWED_SOURCE_HOSTS = new Set([
  "datanzis.uzis.gov.cz",
  "data.mzcr.cz",
  "data.csu.gov.cz",
  "www.vzp.cz",
  "media.vzpstatic.cz",
  "www.nzip.cz",
  "opendata.sukl.gov.cz",
]);

// Statutory 2026 annual CGM/FGM caps (CZK incl. 12% VAT, Act No. 288/2025 Sb., Annex Table 1).
// The lower 05.02.05.01 tier (rows 11-14: 34,785.57 CZK excl. VAT = 38,959.84 CZK incl. 12% VAT)
// comes directly from statute rather than a separate column in the VZP PZT catalog.
export const UHS_ANNUAL_LIMITS_2026 = {
  "05.02.04.02": 36433.84,
  "05.02.05.01": 53144.0,
  "05.02.05.01_lower": 38959.84,
};

function round2(n) {
  return Math.round(n * 100) / 100;
}

export function isSafeOfficialUrl(raw) {
  try {
    const parsed = new URL(raw);
    return (
      parsed.protocol === "https:" &&
      parsed.port === "" &&
      parsed.username === "" &&
      parsed.password === "" &&
      ALLOWED_SOURCE_HOSTS.has(parsed.hostname.toLowerCase())
    );
  } catch {
    return false;
  }
}

export function fmtCzk(val, locale = "cs") {
  if (val === null || val === undefined || !Number.isFinite(Number(val))) return "-";
  const isEn = locale === "en";
  // Whole amounts stay short; an amount with hellers always has both places ("2 213,40").
  const cents = Math.round(Number(val) * 100) % 100 !== 0 ? 2 : 0;
  const text = Number(val).toLocaleString(isEn ? "en-US" : "cs-CZ", {
    minimumFractionDigits: cents,
    maximumFractionDigits: cents,
  });
  return `${text} ${isEn ? "CZK" : "Kč"}`;
}

export function normQuery(s) {
  return String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

const squash = (text) => text.replace(/[^a-z0-9+]/g, "");

/**
 * Chooses which of `texts` a search finds, as a predicate over one text. The exact phrase wins;
 * only when nothing contains it do "libre3" (no space) and then "g7 dexcom" (any word order) count.
 * A word of one or two characters must start a word, or "g7" would hit the middle of a code.
 */
export function createTextMatcher(query, texts) {
  const q = normQuery(query).replace(/\s+/g, " ");
  if (!q) return () => true;
  const words = q.split(" ");
  const joined = squash(q);
  const hasWord = (hay, word) =>
    word.length <= 2
      ? hay.split(/[^a-z0-9+]+/).some((part) => part.startsWith(word))
      : hay.includes(word) || (squash(word) !== "" && squash(hay).includes(squash(word)));
  const ways = [
    (hay) => hay.includes(q),
    (hay) => joined !== "" && squash(hay).includes(joined),
    (hay) => words.every((word) => hasWord(hay, word)),
  ];
  const all = Array.from(texts, normQuery);
  const way = ways.find((matches) => all.some(matches));
  return way ? (text) => way(normQuery(text)) : () => false;
}

export function compareNullableNum(a, b, dir) {
  const aNull = a === null || a === undefined || !Number.isFinite(Number(a));
  const bNull = b === null || b === undefined || !Number.isFinite(Number(b));
  if (aNull && bNull) return 0;
  if (aNull) return 1;
  if (bNull) return -1;
  const an = Number(a);
  const bn = Number(b);
  if (an === bn) return 0;
  return dir === "asc" ? an - bn : bn - an;
}

// Non-breaking spaces keep each fact on one line, and the "·" stays with the fact before it. The
// catalog cell may wrap only after a "·" and before the years 2–4 amount, so the pump table fits
// beside the calculator without side scrolling.
const NBSP = "\u00a0";
const keepTogether = (text) => text.replace(/ /g, NBSP);

export function formatVzpLimitOrTerm(s, locale = "cs") {
  const isEn = locale === "en";
  if (s.annual_uhs_limit_czk) {
    return keepTogether(`${fmtCzk(s.annual_uhs_limit_czk, locale)} / ${isEn ? "yr" : "rok"}`);
  }
  const parts = [];
  if (s.period_months) {
    parts.push(keepTogether(`1× / ${s.period_months} ${isEn ? "mo." : "měs."}`));
  }
  if (s.reimbursement_tier2_czk) {
    const amount = keepTogether(
      `${fmtCzk(s.reimbursement_tier2_czk, locale)}/${isEn ? "yr" : "rok"}`
    );
    parts.push(`${keepTogether(isEn ? "yrs 2–4" : "2.–4. rok")} ${amount}`);
  }
  if (s.approval_flag === "Z") {
    parts.push(keepTogether(isEn ? "prior auth." : "schválení RL"));
  }
  return parts.length > 0 ? parts.join(`${NBSP}· `) : "-";
}

// A hidden cell is small or would let someone work out a small one, so it can sit near 0 % or near
// 100 %. The label must never read as "none" (issue #67), and it does not claim "< 5".
export function districtHiddenLabel(locale = "cs") {
  return locale === "en" ? "hidden, not zero" : "skryto, není nula";
}

export function formatDistrictPct(val) {
  if (val !== null && val !== undefined) {
    return `${Number(val).toLocaleString("cs-CZ", { maximumFractionDigits: 1 })} %`;
  }
  return districtHiddenLabel("cs");
}

const CS_PLURAL = new Intl.PluralRules("cs");

/** "1 ambulance", "3 ambulance", "31 ambulancí" (EN "1 clinic", "31 clinics"). */
export function formatClinicsCount(total, locale = "cs") {
  if (total === null || total === undefined) return "-";
  const n = Number(total);
  if (locale === "en") return `${n.toLocaleString("en-US")} ${n === 1 ? "clinic" : "clinics"}`;
  const form = CS_PLURAL.select(n);
  return `${n.toLocaleString("cs-CZ")} ${form === "one" || form === "few" ? "ambulance" : "ambulancí"}`;
}

// clinics_paediatric counts sites registered under pediatric diabetology and overlaps clinics_adult, so the
// old "31 dosp. · 1 dět." summed past the total. Phrase it as a subset of the total instead.
export function formatClinicsPaediatric(paediatric, locale = "cs") {
  const n = Number(paediatric ?? 0);
  return locale === "en"
    ? `${n.toLocaleString("en-US")} with pediatric diabetology`
    : `z toho ${n.toLocaleString("cs-CZ")} s dětskou diabetologií`;
}

/** One-line summary for district cards: "31 ambulancí, z toho 1 s dětskou diabetologií". */
export function formatClinicsSummary(total, paediatric, locale = "cs") {
  if (total === null || total === undefined) {
    return locale === "en" ? "Clinics: not listed" : "Ambulance: neuvedeno";
  }
  if (Number(total) === 0) return formatClinicsCount(0, locale);
  return `${formatClinicsCount(total, locale)}, ${formatClinicsPaediatric(paediatric, locale)}`;
}

// Sort keys the district list accepts from the address bar; anything else falls back to the default.
const DISTRICT_SORT_KEYS = new Set([
  "district_name",
  "region_name",
  "patients",
  "pct_any_sensor",
  "pct_pump",
  "clinics_total",
]);
export const DEFAULT_DISTRICT_SORT = Object.freeze({ key: "district_name", dir: "asc" });

/** Numbers start from the largest, names from A. */
export function defaultDistrictSortDir(key) {
  return key === "district_name" || key === "region_name" ? "asc" : "desc";
}

/** "pct_any_sensor-desc" -> { key, dir }; unknown or empty input gives the default sort. */
export function parseDistrictSort(raw) {
  const [key, dir] = String(raw || "").split("-");
  if (!DISTRICT_SORT_KEYS.has(key)) return { ...DEFAULT_DISTRICT_SORT };
  return { key, dir: dir === "asc" || dir === "desc" ? dir : defaultDistrictSortDir(key) };
}

/** The address-bar value for a sort, or "" when it is the default (keeps shared links short). */
export function serializeDistrictSort(sort) {
  if (!sort || !DISTRICT_SORT_KEYS.has(sort.key)) return "";
  if (sort.key === DEFAULT_DISTRICT_SORT.key && sort.dir === DEFAULT_DISTRICT_SORT.dir) return "";
  return `${sort.key}-${sort.dir}`;
}

/**
 * Formats a 1-decimal district percentage directly from raw integer counts (`numerator / denominator`)
 * whenever both are available, preventing display-layer double rounding of pre-rounded 2-decimal CSV values
 * (e.g., 48/88 = 54.545% -> 54.55 -> 54.6% instead of exact 54.5%).
 */
export function formatExactDistrictPct(numerator, denominator, fallbackPct, locale = "cs") {
  const isEn = locale === "en";
  if (
    numerator !== null &&
    numerator !== undefined &&
    denominator !== null &&
    denominator !== undefined &&
    Number(denominator) > 0
  ) {
    const exact1 = Math.round((Number(numerator) * 1000) / Number(denominator)) / 10;
    return isEn
      ? `${exact1.toLocaleString("en-US", { maximumFractionDigits: 1 })}%`
      : `${exact1.toLocaleString("cs-CZ", { maximumFractionDigits: 1 })} %`;
  }
  if (fallbackPct !== null && fallbackPct !== undefined) {
    return isEn
      ? `${Number(fallbackPct).toLocaleString("en-US", { maximumFractionDigits: 1 })}%`
      : `${Number(fallbackPct).toLocaleString("cs-CZ", { maximumFractionDigits: 1 })} %`;
  }
  return districtHiddenLabel(locale);
}

export function filterAndSortVzpRows(allRows, { category, query, zeroOnly, sort, locale = "cs" }) {
  const inCategory = allRows.filter(
    (r) => r.category === category && (r.reimbursement_czk ?? 0) > 0
  );
  const searchText = (s) => {
    const disp = formatVzpTableDisplay(s, locale);
    return `${s.vzp_code ?? ""} ${disp.name} ${disp.supplement} ${s.name ?? ""} ${s.supplement ?? ""} ${s.manufacturer_name ?? ""} ${s.distributor ?? ""} ${s.manufacturer ?? ""} ${s.reimbursement_group ?? ""}`;
  };
  // The copay filter goes first: a hit it hides must not decide how loosely the rest is searched.
  const offered = inCategory.filter((s) => !(zeroOnly && s.max_copay_czk !== 0));
  const found = createTextMatcher(query, offered.map(searchText));
  const filtered = offered.filter((s) => found(searchText(s)));

  const { key, dir } = sort;
  const cmpLocale = locale === "en" ? "en" : "cs";
  const displayName = (row) => formatVzpTableDisplay(row, locale).name;
  filtered.sort((a, b) => {
    let cmp = 0;
    if (key === "reimbursement_czk" || key === "max_copay_czk" || key === "annual_uhs_limit_czk") {
      cmp = compareNullableNum(a[key], b[key], dir);
    } else if (key === "name") {
      cmp = displayName(a).localeCompare(displayName(b), cmpLocale);
      if (dir === "desc") cmp = -cmp;
    } else {
      const av = String(a[key] || "");
      const bv = String(b[key] || "");
      cmp = av.localeCompare(bv, cmpLocale);
      if (dir === "desc") cmp = -cmp;
    }
    return cmp || displayName(a).localeCompare(displayName(b), cmpLocale);
  });

  return { inCategoryCount: inCategory.length, rows: filtered };
}

export function mergeDistrictClinics(districtRows, clinicDistrictRows) {
  const byCode = new Map();
  for (const c of clinicDistrictRows || []) {
    if (c && c.district_code) byCode.set(c.district_code, c);
  }
  return (districtRows || []).map((r) => {
    const c = byCode.get(r.district_code);
    return {
      ...r,
      clinics_total: c ? Number(c.total_sites ?? 0) : null,
      clinics_adult: c ? Number(c.adult_diabetology_sites ?? 0) : null,
      clinics_paediatric: c ? Number(c.paediatric_diabetology_sites ?? 0) : null,
    };
  });
}

export function enrichDistrictRows(ndrRows, clinicRows, commutingRows, rateRows) {
  const clinicsByCode = new Map();
  for (const c of clinicRows || []) {
    if (c && c.district_code) clinicsByCode.set(c.district_code, c);
  }

  const commutingList = Array.isArray(commutingRows) ? commutingRows : [];
  const commutingYear = commutingList.reduce((mx, r) => Math.max(mx, Number(r?.year) || 0), 0);
  const commutingByCode = new Map();
  const commutingBenchmarks = { cgm: null, pump: null };
  for (const r of commutingList) {
    if (!r || Number(r.year) !== commutingYear || !r.district_code) continue;
    let bucket = commutingByCode.get(r.district_code);
    if (!bucket) {
      bucket = { cgm: null, pump: null };
      commutingByCode.set(r.district_code, bucket);
    }
    if (r.category === "cgm_sensor") {
      bucket.cgm = r;
      if (commutingBenchmarks.cgm === null && r.national_out_of_district_prescribing_pct != null) {
        commutingBenchmarks.cgm = Number(r.national_out_of_district_prescribing_pct);
      }
    } else if (r.category === "insulin_pump") {
      bucket.pump = r;
      if (commutingBenchmarks.pump === null && r.national_out_of_district_prescribing_pct != null) {
        commutingBenchmarks.pump = Number(r.national_out_of_district_prescribing_pct);
      }
    }
  }

  const ratesByCode = new Map();
  let sumPop = 0;
  let sumPop019 = 0;
  let sumYouth = 0;
  let sumAll = 0;
  let sumSites = 0;
  for (const r of rateRows || []) {
    if (!r || !r.district_code) continue;
    ratesByCode.set(r.district_code, r);
    if (r.pop_total != null) sumPop += Number(r.pop_total);
    if (r.pop_0_19 != null) sumPop019 += Number(r.pop_0_19);
    if (r.youth_0_19_patients != null) sumYouth += Number(r.youth_0_19_patients);
    if (r.insulin_only_all_patients != null) sumAll += Number(r.insulin_only_all_patients);
    const cl = clinicsByCode.get(r.district_code);
    if (cl && cl.total_sites != null) sumSites += Number(cl.total_sites);
  }
  const czRates = {
    youthPer100k: sumPop019 > 0 ? Math.round((sumYouth / sumPop019) * 1000000) / 10 : null,
    allCrudePer100k: sumPop > 0 ? Math.round((sumAll / sumPop) * 1000000) / 10 : null,
    clinicsPer100k: sumPop > 0 ? Math.round((sumSites / sumPop) * 10000000) / 100 : null,
  };

  const rows = (ndrRows || []).map((r) => {
    const c = clinicsByCode.get(r.district_code);
    return {
      ...r,
      clinics_total: c ? c.total_sites : null,
      clinics_adult: c ? c.adult_diabetology_sites : null,
      clinics_paediatric: c ? c.paediatric_diabetology_sites : null,
      clinics_both: c ? c.both_diabetology_sites : null,
      commuting: commutingByCode.get(r.district_code) || { cgm: null, pump: null },
      rates: ratesByCode.get(r.district_code) || null,
    };
  });

  return { rows, czRates, commutingYear, commutingBenchmarks };
}

export const CZ_REGION_NAMES_EN = {
  "Hlavní město Praha": "Prague",
  "Středočeský kraj": "Central Bohemia",
  "Jihočeský kraj": "South Bohemia",
  "Plzeňský kraj": "Plzeň",
  "Karlovarský kraj": "Karlovy Vary",
  "Ústecký kraj": "Ústí nad Labem",
  "Liberecký kraj": "Liberec",
  "Královéhradecký kraj": "Hradec Králové",
  "Pardubický kraj": "Pardubice",
  "Kraj Vysočina": "Vysočina",
  "Jihomoravský kraj": "South Moravia",
  "Olomoucký kraj": "Olomouc",
  "Zlínský kraj": "Zlín",
  "Moravskoslezský kraj": "Moravian-Silesian",
};

export function translateRegionName(name, locale = "cs") {
  if (!name) return "";
  if (locale !== "en") return String(name);
  return CZ_REGION_NAMES_EN[String(name)] || String(name);
}

export function translateProvenanceField(value, locale = "cs") {
  if (!value) return "-";
  const s = String(value);
  if (locale !== "en") return s;
  if (s.includes("Ústav zdravotnických informací")) {
    return "Institute of Health Information and Statistics (ÚZIS ČR)";
  }
  if (s.includes("Všeobecná zdravotní pojišťovna")) {
    return "General Health Insurance Company (VZP ČR)";
  }
  if (s.includes("Český statistický úřad")) {
    return "Czech Statistical Office (ČSÚ)";
  }
  if (s.includes("Státní ústav pro kontrolu léčiv")) {
    return "State Institute for Drug Control (SÚKL)";
  }
  if (s.startsWith("Volný přístup / HVD")) {
    return "Open access / EU HVD (data.csu.gov.cz, Act 106/1999 Sb. § 5b, Reg. EU 2023/138)";
  }
  if (s.startsWith("Volný přístup")) {
    return "Open access (data.gov.cz, Act 106/1999 Sb.)";
  }
  if (s.startsWith("Veřejný provozní úhradový katalog")) {
    return "Public operational reimbursement catalog (Act 106/1999 Sb., SÚKL List under Act 48/1997 Sb. & Act 288/2025 Sb.)";
  }
  if (s.startsWith("Otevřená data SÚKL")) {
    return "SÚKL open data: credit source and preserve data meaning (opendata.sukl.gov.cz)";
  }
  return s;
}

export function filterAndSortDistrictRows(
  allRows,
  { cohort, query, region = "", sort, locale = "cs" }
) {
  const q = normQuery(query);
  const cohortRows = allRows.filter((r) => r.cohort === cohort);
  const filtered = cohortRows.filter((r) => {
    if (region && r.region_code !== region) return false;
    if (!q) return true;
    const regionEn = CZ_REGION_NAMES_EN[r.region_name] || "";
    const hay = normQuery(`${r.district_name} ${r.region_name} ${regionEn} ${r.district_code}`);
    return hay.includes(q);
  });

  const { key, dir } = sort;
  const cmpLocale = locale === "en" ? "en" : "cs";
  filtered.sort((a, b) => {
    let cmp = 0;
    if (
      key === "patients" ||
      key === "pct_any_sensor" ||
      key === "pct_pump" ||
      key === "clinics_total" ||
      key === "clinics_paediatric"
    ) {
      cmp = compareNullableNum(a[key], b[key], dir);
    } else if (key === "region_name") {
      // Sort by localized display region name so English users see alphabetical A-Z order.
      const av = translateRegionName(a.region_name || "", locale);
      const bv = translateRegionName(b.region_name || "", locale);
      cmp = av.localeCompare(bv, cmpLocale);
      if (dir === "desc") cmp = -cmp;
    } else {
      const av = String(a[key] || "");
      const bv = String(b[key] || "");
      cmp = av.localeCompare(bv, cmpLocale);
      if (dir === "desc") cmp = -cmp;
    }
    return (
      cmp ||
      String(a.district_name || a.district_code).localeCompare(
        String(b.district_name || b.district_code),
        cmpLocale
      )
    );
  });

  return { cohortCount: cohortRows.length, rows: filtered };
}

/**
 * Serializes filtered browser table rows to RFC 4180 UTF-8 CSV with Excel BOM and
 * formula-injection neutralization (preserves negative numbers).
 */
export function serializeSafeCsv(columns, rows) {
  const escapeCell = (val) => {
    if (val === null || val === undefined) return "";
    if (typeof val === "number") return Number.isFinite(val) ? String(val) : "";
    let s = String(val);
    // Neutralize formula injection including leading LF and whitespace-padded formulas.
    if ((/^[\t\r\n]/.test(s) || /^\s*[=+@\-]/.test(s)) && !/^-?\d+(\.\d+)?$/.test(s)) {
      s = `'${s}`;
    }
    return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  const header = columns.map((c) => escapeCell(c.label)).join(",");
  const body = rows.map((r) => columns.map((c) => escapeCell(r[c.key])).join(","));
  return `\uFEFF${[header, ...body].join("\r\n")}\r\n`;
}

/**
 * Infers typical wear duration (days per single sensor) from official VZP name/supplement
 * or known Czech CGM product lines. Users can override this in the calculator UI.
 */
export function inferSensorWearDays(row) {
  const text = normQuery(`${row?.name || ""} ${row?.supplement || ""}`);
  const m = text.match(/\b(\d{1,2})\s*(?:-?ti\s*)?-?\s*(?:denni|d\b|dni|dnu)/);
  if (m) {
    const d = Number(m[1]);
    if (d >= 5 && d <= 30) return d;
  }
  if (
    /libre\s*[23]\s*plus|ican\s*i3|instinct|5018758|5018789|5017592|5020261/.test(
      `${text} ${row?.vzp_code || ""}`
    )
  ) {
    return 15;
  }
  if (/guardian|simplera/.test(text)) return 7;
  if (/dexcom|ct-?202|5014448/.test(`${text} ${row?.vzp_code || ""}`)) return 10;
  if (/instara|tx-21/.test(text)) return 21;
  return 14;
}

/**
 * Resolves the annual shared UHS limit (CZK incl. 12% VAT) directly from the live VZP row
 * whenever present, falling back to statutory 2026 defaults (or the explicit lower_11_14 tier).
 */
export function resolveAnnualUhsLimit(sensor, indicationTier = "standard") {
  const uhs = String(sensor?.reimbursement_group || "");
  if (uhs === "05.02.05.01" && indicationTier === "lower_11_14") {
    return UHS_ANNUAL_LIMITS_2026["05.02.05.01_lower"];
  }
  const dataLimit = Number(sensor?.annual_uhs_limit_czk || 0);
  if (dataLimit > 0) return dataLimit;
  return Number(UHS_ANNUAL_LIMITS_2026[uhs] || 0);
}

/**
 * Estimates annual CGM coverage (days & packs) and maximum statutory patient out-of-pocket
 * cost under Czech 2026 shared UHS caps (sensors + optional transmitter/receiver combined).
 */
export function calculateAnnualCgmBudget({
  sensor,
  transmitter = null,
  transmitterCountPerYear = 0,
  indicationTier = "standard",
  wearDays,
}) {
  if (!sensor || !(Number(sensor.reimbursement_czk) > 0)) {
    throw new Error("Senzor musí mít kladnou úhradu VZP.");
  }
  if (
    transmitter &&
    transmitterCountPerYear > 0 &&
    sensor.reimbursement_group &&
    transmitter.reimbursement_group &&
    String(sensor.reimbursement_group) !== String(transmitter.reimbursement_group)
  ) {
    throw new Error(
      `Vysílač (${transmitter.reimbursement_group}) nelze kombinovat se senzorem z jiné úhradové skupiny (${sensor.reimbursement_group}).`
    );
  }
  const effectiveWearDays = Math.max(
    1,
    Math.min(30, Number(wearDays || inferSensorWearDays(sensor)))
  );
  const packSize = Math.max(1, Number(sensor.pack_size || 1));
  const daysPerPack = effectiveWearDays * packSize;
  const neededPacksFor365 = Math.ceil(365 / daysPerPack);

  const annualLimitCzk = resolveAnnualUhsLimit(sensor, indicationTier);
  const txCount = transmitter
    ? Math.max(0, Math.min(6, Math.trunc(Number(transmitterCountPerYear || 0))))
    : 0;
  const transmitterReimbTotal = transmitter
    ? round2(Number(transmitter.reimbursement_czk || 0) * txCount)
    : 0;
  const transmitterCopayTotal = transmitter
    ? round2(Number(transmitter.max_copay_czk || 0) * txCount)
    : 0;

  const remainingLimitForSensors = round2(Math.max(0, annualLimitCzk - transmitterReimbTotal));
  const sensorReimb = Number(sensor.reimbursement_czk);
  const sensorCopay = Number(sensor.max_copay_czk || 0);
  const sensorMaxPrice = Number(sensor.max_price_czk || sensorReimb + sensorCopay);

  // Small 0.005 CZK epsilon prevents floating-point truncation when limit is an exact multiple.
  const maxReimbursedPacks = Math.floor((remainingLimitForSensors + 0.005) / sensorReimb);
  const reimbursedPacks = Math.min(neededPacksFor365, maxReimbursedPacks);
  const uncoveredPacks = Math.max(0, neededPacksFor365 - reimbursedPacks);
  const coveredDays = Math.min(365, reimbursedPacks * daysPerPack);
  const uncoveredDays = Math.max(0, 365 - coveredDays);

  const reimbursedUsedCzk = round2(transmitterReimbTotal + reimbursedPacks * sensorReimb);
  const unusedLimitCzk = round2(Math.max(0, annualLimitCzk - reimbursedUsedCzk));
  const inLimitCopayCzk = round2(transmitterCopayTotal + reimbursedPacks * sensorCopay);
  const outOfLimitSelfPayCzk = round2(uncoveredPacks * sensorMaxPrice);
  const totalAnnualPatientCostCzk = round2(inLimitCopayCzk + outOfLimitSelfPayCzk);

  return {
    uhsGroup: String(sensor.reimbursement_group || ""),
    annualLimitCzk,
    wearDays: effectiveWearDays,
    packSize,
    daysPerPack,
    neededPacksFor365,
    transmitterCount: txCount,
    transmitterReimbTotal,
    remainingLimitForSensors,
    reimbursedPacks,
    uncoveredPacks,
    coveredDays,
    uncoveredDays,
    reimbursedUsedCzk,
    unusedLimitCzk,
    inLimitCopayCzk,
    outOfLimitSelfPayCzk,
    totalAnnualPatientCostCzk,
    coversFullYear: uncoveredDays === 0,
  };
}

const VZP_CHANGE_LABELS_CS = {
  added: "Nově hrazeno",
  removed: "Vyřazeno",
  changed: "Změna",
};

const VZP_CHANGE_LABELS_EN = {
  added: "Newly covered",
  removed: "Removed",
  changed: "Updated",
};

const VZP_CHANGELOG_CATEGORY_CS = {
  cgm_sensor: "CGM / FGM senzor",
  cgm_transmitter_receiver: "Vysílač / přijímač",
  cgm_signal_code: "Signální kód CGM",
  insulin_pump: "Inzulinová pumpa",
  pump_consumables: "Příslušenství k pumpě",
  test_strips: "Testovací proužky",
  glucometer: "Glukometr",
  pens_needles_lancets: "Pera, jehly a lancety",
};

const VZP_CHANGELOG_CATEGORY_EN = {
  cgm_sensor: "CGM / FGM sensor",
  cgm_transmitter_receiver: "Transmitter / receiver",
  cgm_signal_code: "CGM signal code",
  insulin_pump: "Insulin pump",
  pump_consumables: "Pump consumables",
  test_strips: "Test strips",
  glucometer: "Glucometer",
  pens_needles_lancets: "Pens, needles & lancets",
};

/**
 * Adds the date each change took effect. Why not the row's `effective_date`: that is the item's own
 * validity date in the codebook, often years older than the edition that changed its price.
 */
export function withEditionDates(changelog) {
  const dates = new Map(
    (Array.isArray(changelog?.editions) ? changelog.editions : []).map((e) => [
      e.version,
      e.effective_date,
    ])
  );
  return (Array.isArray(changelog?.rows) ? changelog.rows : []).map((row) => ({
    ...row,
    edition_date: dates.get(row.current_version) ?? "",
  }));
}

/**
 * Formats one row from `vzp-reimbursement-changelog.json` into plain display cells
 * for the collapsible history table in `docs/index.html` and `docs/en/index.html` (#160).
 */
export function formatVzpChangelogEntry(row, locale = "cs") {
  const isEn = locale === "en";
  const changeMap = isEn ? VZP_CHANGE_LABELS_EN : VZP_CHANGE_LABELS_CS;
  const catMap = isEn ? VZP_CHANGELOG_CATEGORY_EN : VZP_CHANGELOG_CATEGORY_CS;
  const versionRange = `v${row.previous_version} → v${row.current_version}`;
  const changeLabel = changeMap[row.change_type] || String(row.change_type || "-");
  const categoryLabel = catMap[row.category] || String(row.category || "-");
  const detail =
    row.change_type === "changed"
      ? `${row.changed_field}: ${row.before_value ?? "-"} → ${row.after_value ?? "-"}`
      : row.reimbursement_group
        ? `${isEn ? "UHS" : "ÚHS"} ${row.reimbursement_group}`
        : "-";
  return {
    versionRange,
    effectiveDate: (row.edition_date ?? row.effective_date) || "-",
    changeLabel,
    categoryLabel,
    detail,
    reimbursementText: fmtCzk(row.reimbursement_czk, locale),
    copayText: fmtCzk(row.max_copay_czk, locale),
  };
}

const KNOWN_CGM_TITLES = {
  5006657: { cs: "Dexcom G6", en: "Dexcom G6" },
  5008665: { cs: "Guardian 3 (Medtronic)", en: "Guardian 3 (Medtronic)" },
  5011964: { cs: "Glunovo i3", en: "Glunovo i3" },
  5014171: {
    cs: "Guardian 4 (pro pumpu MiniMed)",
    en: "Guardian 4 (for MiniMed pump)",
  },
  5014173: {
    cs: "Guardian 4 (samostatný / osobní)",
    en: "Guardian 4 (standalone)",
  },
  5014448: { cs: "POCTech CT-202", en: "POCTech CT-202" },
  5014467: { cs: "Medtrum A8 Nano TouchCare", en: "Medtrum A8 Nano TouchCare" },
  5015087: { cs: "Wellion Sensor (10denní)", en: "Wellion Sensor (10-day)" },
  5015990: {
    cs: "Glunovo p3 (bezkalibrační)",
    en: "Glunovo p3 (calibration-free)",
  },
  5016549: { cs: "Dexcom G7", en: "Dexcom G7" },
  5016736: { cs: "Wellion Sensor (14denní)", en: "Wellion Sensor (14-day)" },
  5017248: { cs: "Simplera (samostatný)", en: "Simplera (standalone)" },
  5017558: { cs: "Sibionics GS1", en: "Sibionics GS1" },
  5017559: { cs: "POCTech CT3", en: "POCTech CT3" },
  5017592: { cs: "iCan i3 (Sinocare)", en: "iCan i3 (Sinocare)" },
  5017754: { cs: "Syai (s aplikátorem)", en: "Syai (with applicator)" },
  5017858: { cs: "Dexcom ONE+", en: "Dexcom ONE+" },
  5018179: { cs: "Accu-Chek SmartGuide", en: "Accu-Chek SmartGuide" },
  5018610: { cs: "CareSens Air", en: "CareSens Air" },
  5018753: { cs: "Medtrum S9 CGM", en: "Medtrum S9 CGM" },
  5018755: { cs: "Hippo CGMS H1", en: "Hippo CGMS H1" },
  5018758: { cs: "FreeStyle Libre 2 Plus", en: "FreeStyle Libre 2 Plus" },
  5018789: { cs: "FreeStyle Libre 3 Plus", en: "FreeStyle Libre 3 Plus" },
  5019560: {
    cs: "Simplera Sync (5 ks, pro pumpu MiniMed)",
    en: "Simplera Sync (5-pack, for MiniMed pump)",
  },
  5019561: {
    cs: "Simplera Sync (1 ks, pro pumpu MiniMed)",
    en: "Simplera Sync (1-pack, for MiniMed pump)",
  },
  5019576: { cs: "Syai CGMS", en: "Syai CGMS" },
  5019757: { cs: "Instara TX-21", en: "Instara TX-21" },
  5020197: { cs: "Sibionics GS3-R", en: "Sibionics GS3-R" },
  5020261: {
    cs: "Instinct Sensor (Abbott / pro MiniMed 780G)",
    en: "Instinct Sensor (Abbott / for MiniMed 780G)",
  },
  // Transmitters & receivers (cleaned from ALL-CAPS VZP entries)
  5006667: { cs: "Vysílač Dexcom G6 (3měsíční)", en: "Dexcom G6 Transmitter (3-month)" },
  5008431: {
    cs: "Vysílač Guardian Link 3 (MiniMed 6xxG)",
    en: "Guardian Link 3 Transmitter (MiniMed 6xxG)",
  },
  5011965: { cs: "Vysílač Glunovo i3", en: "Glunovo i3 Transmitter" },
  5013076: {
    cs: "Vysílač Guardian Link 3 BLE (MiniMed 780G)",
    en: "Guardian Link 3 BLE Transmitter (MiniMed 780G)",
  },
  5014172: {
    cs: "Vysílač Guardian 4 (pro pumpu MiniMed 780G)",
    en: "Guardian 4 Transmitter (for MiniMed 780G)",
  },
  5014174: {
    cs: "Vysílač Guardian 4 (samostatný / osobní)",
    en: "Guardian 4 Transmitter (standalone)",
  },
  5014466: {
    cs: "Vysílač Medtrum A8 Nano TouchCare (roční)",
    en: "Medtrum A8 Nano Transmitter (annual)",
  },
  5015991: { cs: "Vysílač Glunovo p3", en: "Glunovo p3 Transmitter" },
  5016090: {
    cs: "Čtečka / přijímač FreeStyle Libre 2",
    en: "FreeStyle Libre 2 Reader / Receiver",
  },
  5016577: { cs: "Přijímač Dexcom G7", en: "Dexcom G7 Receiver" },
  5017859: { cs: "Přijímač Dexcom ONE+", en: "Dexcom ONE+ Receiver" },
  5018752: { cs: "Vysílač Medtrum S9 CGM (roční)", en: "Medtrum S9 CGM Transmitter (annual)" },
  // Active insulin pumps (clean English titles for docs/en/devices.html)
  5006276: {
    cs: "Tandem t:slim X2",
    en: "Tandem t:slim X2 Insulin Pump",
    subEn: "Integrated CGM, color touchscreen, Control-IQ / Basal-IQ",
  },
  5008064: {
    cs: "Accu-Chek Solo (mikropumpa)",
    en: "Accu-Chek Solo Micropump System",
    subEn: "Patch pump base, cannulas, reservoirs, and Diabetes Manager",
  },
  5013079: {
    cs: "MiniMed 780G",
    en: "MiniMed 780G Insulin Pump",
    subEn: "Advanced Hybrid Closed Loop (AHCL) system",
  },
  5014079: {
    cs: "Diabecare DANA-i",
    en: "Diabecare DANA-i Insulin Pump",
    subEn: "Tubed pump (1 pc)",
  },
  5014413: {
    cs: "MiniMed 720G",
    en: "MiniMed 720G Insulin Pump",
    subEn: "Basic insulin pump",
  },
  5014469: {
    cs: "Medtrum A8 Nano TouchCare (náplasťová)",
    en: "Medtrum A8 Nano TouchCare Patch Pump",
    subEn: "All-inclusive annual kit (PDM + 130 reservoirs with batteries)",
  },
  5014746: {
    cs: "Wellion Micro-Pump",
    en: "Wellion Micro-Pump",
    subEn: "Patch insulin pump system",
  },
  5015109: {
    cs: "mylife YpsoPump (CamAPS FX)",
    en: "mylife Loop / CamAPS FX Insulin Pump",
    subEn: "Advanced hybrid closed-loop system",
  },
  5015413: {
    cs: "MiniMed 740G",
    en: "MiniMed 740G Insulin Pump",
    subEn: "Integrated CGM, color display",
  },
  5019891: {
    cs: "Tandem Mobi",
    en: "Tandem Mobi Insulin Pump",
    subEn: "CGM connectivity, automated insulin delivery",
  },
  5020098: {
    cs: "YpsoPump (CamAPS FX)",
    en: "YpsoPump (CamAPS FX Loop)",
    subEn: "Advanced hybrid closed-loop system",
  },
};

/**
 * Returns clean display name & subtitle for the VZP catalog table.
 * Known devices lead with the product name people know; in Czech the official
 * catalog wording stays underneath so a row can still be matched to the VZP list.
 */
export function formatVzpTableDisplay(row, locale = "cs") {
  const code = String(row?.vzp_code || "");
  const known = KNOWN_CGM_TITLES[code];
  if (locale !== "en") {
    const official = [row?.name, row?.supplement].filter(Boolean).map(String).join(", ");
    if (known) {
      return { name: known.cs, supplement: official ? `Název ve VZP: ${official}` : "" };
    }
    return {
      name: String(row?.name || "-"),
      supplement: row?.supplement ? String(row.supplement) : "",
    };
  }
  if (known) {
    return {
      name: known.en,
      supplement: known.subEn || "",
    };
  }
  const fallback = formatCgmDeviceOption(row, "en");
  // Translate common Czech infusion-set / consumable labels and decimal commas in mm/cm dimensions.
  const enTitle = fallback.title
    .replace(/^Infuzní sety\b/i, "Infusion sets")
    .replace(/^Infuzní set\b/i, "Infusion set")
    .replace(/^Zásobník(?:y)? na inzul[ií]n\b/i, "Insulin reservoir")
    .replace(/(\d),(\d)\s*(mm|cm|ml)\b/gi, "$1.$2 $3");
  return { name: enTitle, supplement: "" };
}

// Exact compatibility map between VZP CGM sensor codes and their matching transmitters/receivers.
// Prevents pairing incompatible hardware (e.g. Dexcom G6 transmitter with Dexcom G7 or Simplera).
const SENSOR_TRANSMITTER_COMPAT = {
  5006657: { codes: ["5006667"], required: true, defaultCount: 4 },
  5008665: { codes: ["5013076", "5008431"], required: true, defaultCount: 1 },
  5014171: { codes: ["5014172"], required: true, defaultCount: 1 },
  5014173: { codes: ["5014174"], required: true, defaultCount: 1 },
  5014467: { codes: ["5014466"], required: true, defaultCount: 1 },
  5018753: { codes: ["5018752"], required: true, defaultCount: 1 },
  // The Glunovo i3 manual says the transmitter lasts "at least 1 year", so it can outlast the year.
  5011964: { codes: ["5011965"], required: true, defaultCount: 1, mayOutlastYear: true },
  5015990: { codes: ["5015991"], required: true, defaultCount: 1, mayOutlastYear: true },
  // Optional standalone receivers (sensors work directly with a smartphone)
  5016549: { codes: ["5016577"], required: false, defaultCount: 0 },
  5017858: { codes: ["5017859"], required: false, defaultCount: 0 },
  5018758: { codes: ["5016090"], required: false, defaultCount: 0 },
};

/**
 * Returns only hardware-compatible transmitters/receivers for a given VZP CGM sensor,
 * along with whether a separate transmitter is required, how many a year takes and whether one can
 * outlast the year.
 */
export function getCompatibleTransmittersForSensor(sensor, allTransmitters) {
  const code = String(sensor?.vzp_code || "");
  const spec = SENSOR_TRANSMITTER_COMPAT[code];
  if (spec) {
    const allowed = new Set(spec.codes);
    const items = (allTransmitters || []).filter((t) => allowed.has(String(t?.vzp_code || "")));
    return {
      items,
      required: spec.required && items.length > 0,
      defaultCode: spec.defaultCount > 0 && items[0] ? String(items[0].vzp_code) : "",
      defaultCount: items[0] ? spec.defaultCount : 0,
      mayOutlastYear: spec.mayOutlastYear ?? false,
    };
  }
  // Known all-in-one sensors (Simplera, Libre 3 Plus, SmartGuide, CareSens, Sibionics, Syai, etc.)
  // have no separate VZP transmitter/receiver code.
  if (KNOWN_CGM_TITLES[code]) {
    return { items: [], required: false, defaultCode: "", defaultCount: 0, mayOutlastYear: false };
  }
  // Unknown future VZP code: fall back safely to same UHS + manufacturer.
  const uhs = String(sensor?.reimbursement_group || "");
  const mfr = String(sensor?.manufacturer_name || "").toLowerCase();
  const items = (allTransmitters || []).filter(
    (t) =>
      (!uhs || t.reimbursement_group === uhs) &&
      (!mfr || String(t.manufacturer_name || "").toLowerCase() === mfr)
  );
  return { items, required: false, defaultCode: "", defaultCount: 0, mayOutlastYear: false };
}

/** Czech & English plural helper for days (`1 den` / `2–4 dny` / `5 dní`). */
export function formatDaysCount(days, locale = "cs") {
  const n = Math.max(0, Math.round(Number(days) || 0));
  if (locale === "en") return `${n} ${n === 1 ? "day" : "days"}`;
  if (n === 1) return "1 den";
  if (n >= 2 && n <= 4) return `${n} dny`;
  return `${n} dní`;
}

/**
 * Formats a VZP CGM sensor or transmitter/receiver row into clean human-readable dropdown text
 * (stripped of bureaucratic prefixes and ALL-CAPS noise) plus UHS group metadata.
 */
export function formatCgmDeviceOption(row, locale = "cs") {
  const isEn = locale === "en";
  const code = String(row?.vzp_code || "");
  const known = KNOWN_CGM_TITLES[code];
  let title = known ? (isEn ? known.en : known.cs) : "";
  if (!title) {
    title = String(row?.name || "")
      .replace(
        /^SYST[EÉ]M\s+(?:CGM\s+)?(?:PRO\s+)?(?:KONTINU[AÁ]LN[IÍ](?:HO)?|OKAM[ZŽ]IT[EÉ](?:HO)?)\s+MONITOR(?:ACI|ING|OV[AÁ]N[IÍ])\s+(?:HLADINY\s+)?GL[UY]K[OÓE][SZ]Y\s*(?:FGM,?\s*)?/i,
        ""
      )
      .replace(
        /^SENZOR\s+PRO\s+(?:KONTINU[AÁ]LN[IÍ]|OKAM[ZŽ]ITOU)\s+MONITOR(?:ACI|ING)\s+GL[UY]K[OÓE][SZ]Y\s*/i,
        ""
      )
      .replace(/^GLYKEMICK[YÝ]\s+SENZOR\s+/i, "")
      .replace(/^SENZOR\s+/i, "")
      .replace(/\s+SENZOR$/i, "")
      .trim();
    if (!title && row?.supplement) title = String(row.supplement).trim();
    if (!title) title = String(row?.name || code);
  }

  const packSize = Number(row?.pack_size || 1);
  const packLabel = packSize > 1 ? ` · ${packSize} ${isEn ? "pcs" : "ks"}` : "";
  const isSensor = row?.category === "cgm_sensor";
  const wearDays = isSensor ? inferSensorWearDays(row) : null;
  const metaParts = [fmtCzk(row?.reimbursement_czk, locale)];
  if (wearDays) metaParts.push(`${wearDays} ${isEn ? "days" : "dní"}`);
  if (code) metaParts.push(code);

  const uhs = String(row?.reimbursement_group || "");
  const groupLabel =
    uhs === "05.02.05.01"
      ? isEn
        ? "Real-time CGM · cap 53,144 CZK/yr (05.02.05.01)"
        : "Plnohodnotné rtCGM · limit 53 144 Kč/rok (05.02.05.01)"
      : uhs === "05.02.04.02"
        ? isEn
          ? "Basic CGM / isCGM · cap 36,433.84 CZK/yr (05.02.04.02)"
          : "Základní CGM / isCGM · limit 36 433,84 Kč/rok (05.02.04.02)"
        : uhs || (isEn ? "Other" : "Ostatní");

  return {
    title: `${title}${packLabel}`,
    meta: metaParts.join(" · "),
    groupKey: uhs || "other",
    groupLabel,
  };
}

// Official 2026 VZP Group 05 ePoukaz signal codes for CGM/FGM reimbursement groups.
// Live official names, supplements, and effective dates are read dynamically from loaded
// `vzp-diabetes-devices` rows (`category === "cgm_signal_code"`); fallback labels are used
// only when catalog rows are unavailable.
const CGM_SIGNAL_SPECS = {
  "0142942": {
    uhsGroup: "05.02.05.01",
    defaultRegime: "first_prescription",
    fallbackCs: "CGM – DM1 DOSPĚLÍ",
    en: "rtCGM: T1D adults (19+)",
  },
  "0201139": {
    uhsGroup: "05.02.05.01",
    defaultRegime: "none",
    fallbackCs: "CGM – DM1 DĚTI A TĚHOTNÉ",
    en: "rtCGM: T1D children 0–18 (inclusive) & pregnancy",
  },
  "0201138": {
    uhsGroup: "05.02.05.01",
    defaultRegime: "none",
    fallbackCs: "CGM – TRANSPLANTACE A PANKREATEKTOMIE",
    en: "rtCGM: post-transplant & pancreatectomy",
  },
  "0201137": {
    uhsGroup: "05.02.05.01",
    defaultRegime: "after_month_8",
    fallbackCs: "CGM – DM2 A DALŠÍ DM KROMĚ DM1",
    en: "rtCGM: T2D & other non-T1D",
  },
  "0201363": {
    uhsGroup: "05.02.05.01",
    defaultRegime: "none",
    fallbackCs: "CGM – POKRAČOVÁNÍ V LÉČBĚ",
    en: "rtCGM: continuation of therapy",
  },
  "0201140": {
    uhsGroup: "05.02.04.02",
    defaultRegime: "none",
    fallbackCs: "LIM CGM/FGM – DM1; PO TRANSPLANTACI; PO PANKREATEKTOMII",
    en: "Basic CGM/FGM: T1D, post-transplant, pancreatectomy",
  },
  "0201141": {
    uhsGroup: "05.02.04.02",
    defaultRegime: "none",
    fallbackCs: "LIM CGM/FGM – DM DĚTI A TĚHOTNÉ KROMĚ DM1",
    en: "Basic CGM/FGM: non-T1D children 0–18 (inclusive) & pregnancy",
  },
  "0201142": {
    uhsGroup: "05.02.04.02",
    defaultRegime: "after_month_8",
    fallbackCs: "LIM CGM/FGM – DM2 A DALŠÍ DM DOSPĚLÍ KROMĚ DM1",
    en: "Basic CGM/FGM: T2D & other non-T1D adults 19+",
  },
  "0201364": {
    uhsGroup: "05.02.04.02",
    defaultRegime: "none",
    fallbackCs: "LIM CGM/FGM - POKRAČOVÁNÍ V LÉČBĚ",
    en: "Basic CGM/FGM: continuation of therapy",
  },
};

const CGM_INDICATION_DEFS = {
  "05.02.05.01": {
    continuationCode: "0201363",
    options: [
      {
        value: "standard",
        budgetTier: "standard",
        signalCode: "0142942",
        cs: "DM1 dospělí 19+ (53 144 Kč)",
        en: "T1D adults 19+ (53,144 CZK)",
      },
      {
        value: "dm1_child_pregnant",
        budgetTier: "standard",
        signalCode: "0201139",
        cs: "DM1 děti 0–18 let (včetně) a těhotné (53 144 Kč)",
        en: "T1D children 0–18 (inclusive) & pregnancy (53,144 CZK)",
      },
      {
        value: "transplant",
        budgetTier: "standard",
        signalCode: "0201138",
        cs: "Transplantace / pankreatektomie (53 144 Kč)",
        en: "Post-transplant / pancreatectomy (53,144 CZK)",
      },
      {
        value: "lower_11_14",
        budgetTier: "lower_11_14",
        signalCode: "0201137",
        cs: "DM2 a jiný DM mimo DM1 (38 959,84 Kč)",
        en: "T2D & other non-T1D (38,959.84 CZK)",
      },
      {
        value: "continuation",
        budgetTier: "standard",
        signalCode: "0201363",
        cs: "Pokračování v léčbě / změna ZP (53 144 Kč)",
        en: "Continuation / insurer switch (53,144 CZK)",
      },
    ],
    aliases: {
      dm1_adult: "standard",
      dm2_other: "lower_11_14",
      non_dm1_child_pregnant: "lower_11_14",
    },
  },
  "05.02.04.02": {
    continuationCode: "0201364",
    options: [
      {
        value: "standard",
        budgetTier: "standard",
        signalCode: "0201140",
        cs: "DM1, transplantace, pankreatektomie (36 433,84 Kč)",
        en: "T1D, post-transplant, pancreatectomy (36,433.84 CZK)",
      },
      {
        value: "non_dm1_child_pregnant",
        budgetTier: "standard",
        signalCode: "0201141",
        cs: "DM děti 0–18 let (včetně) a těhotné mimo DM1 (36 433,84 Kč)",
        en: "Non-T1D children 0–18 (inclusive) & pregnancy (36,433.84 CZK)",
      },
      {
        value: "lower_11_14",
        budgetTier: "standard",
        signalCode: "0201142",
        cs: "DM2 a jiný DM dospělí 19+ mimo DM1 (36 433,84 Kč)",
        en: "T2D & other non-T1D adults 19+ (36,433.84 CZK)",
      },
      {
        value: "continuation",
        budgetTier: "standard",
        signalCode: "0201364",
        cs: "Pokračování v léčbě / změna ZP (36 433,84 Kč)",
        en: "Continuation / insurer switch (36,433.84 CZK)",
      },
    ],
    aliases: {
      dm1_transplant: "standard",
      dm1_adult: "standard",
      dm1_child_pregnant: "standard",
      transplant: "standard",
      dm2_other: "lower_11_14",
      dm2_other_adult: "lower_11_14",
    },
  },
};

const CGM_APPROVAL_LABELS = {
  cs: {
    none: "Bez schválení RL",
    first_prescription: "Schválení RL při první preskripci",
    after_month_8: "Schválení RL po 8. měsíci",
  },
  en: {
    none: "No prior authorization",
    first_prescription: "Prior authorization on first prescription",
    after_month_8: "Prior authorization after month 8",
  },
};

function parseSignalApprovalRegime(supplement, fallback) {
  const norm = normQuery(supplement || "");
  if (norm.includes("neschvalovany")) return "none";
  if (norm.includes("prvni preskripci")) return "first_prescription";
  if (norm.includes("po 8")) return "after_month_8";
  return fallback;
}

/**
 * Returns the selectable 2026 CGM patient indications for a VZP UHS group
 * (`05.02.05.01` real-time CGM or `05.02.04.02` basic LIM CGM/FGM).
 */
export function getCgmIndicationOptions(uhsGroup, locale = "cs") {
  const def = CGM_INDICATION_DEFS[String(uhsGroup || "").trim()];
  if (!def) return [];
  const isEn = locale === "en";
  return def.options.map((opt) => ({
    value: opt.value,
    label: isEn ? opt.en : opt.cs,
    budgetTier: opt.budgetTier,
    signalCode: opt.signalCode,
  }));
}

/**
 * Resolves the official Czech 2026 VZP Group 05 ePoukaz signal code, insurer medical-reviewer
 * (RL) approval regime, and continuation code for a CGM/FGM UHS group and indication.
 * Reads live official names and supplements from `vzpRows` (`category === "cgm_signal_code"`),
 * falling back cleanly when catalog rows are absent.
 */
export function resolveCgmSignalCode({
  uhsGroup,
  indication = "standard",
  vzpRows = [],
  locale = "cs",
}) {
  const uhs = String(uhsGroup || "").trim();
  const groupDef = CGM_INDICATION_DEFS[uhs];
  if (!groupDef) return null;

  const isEn = locale === "en";
  const labels = isEn ? CGM_APPROVAL_LABELS.en : CGM_APPROVAL_LABELS.cs;
  const rawKey = String(indication || "standard").trim();
  const canonicalKey = groupDef.aliases[rawKey] || rawKey;
  const option = groupDef.options.find((opt) => opt.value === canonicalKey) || groupDef.options[0];

  const byCode = new Map();
  if (Array.isArray(vzpRows)) {
    for (const row of vzpRows) {
      if (row && row.category === "cgm_signal_code" && row.vzp_code) {
        byCode.set(String(row.vzp_code), row);
      }
    }
  }

  const buildEntry = (code) => {
    const spec = CGM_SIGNAL_SPECS[code];
    const row = byCode.get(code) || null;
    const officialName = row && row.name ? String(row.name) : spec.fallbackCs;
    const officialSupplement = row && row.supplement ? String(row.supplement) : "";
    const approvalRegime = parseSignalApprovalRegime(officialSupplement, spec.defaultRegime);
    return {
      code,
      shortLabel: isEn ? spec.en : officialName,
      officialName,
      officialSupplement,
      effectiveDate: row && row.effective_date ? String(row.effective_date) : null,
      fromCatalog: Boolean(row),
      approvalRegime,
      approvalLabel: labels[approvalRegime],
    };
  };

  const primary = buildEntry(option.signalCode);
  const continuation = buildEntry(groupDef.continuationCode);

  return {
    uhsGroup: uhs,
    indication: option.value,
    budgetTier: option.budgetTier,
    ...primary,
    isContinuation: option.value === "continuation",
    continuation,
  };
}
