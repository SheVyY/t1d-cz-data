// "What insurance covers": one summary row per diabetes device type, derived from the VZP group 05
// rows. Shared by the Excel sheet (src/xlsx-coverage-sheet.ts) and the devices web page, so the
// printout, the phone view and the English page can never disagree. Plain JS: the browser runs it.

/** Row order; CGM devices are split by reimbursement group because each group has its own limit. */
export const COVERAGE_CATEGORY_ORDER = [
  "insulin_pump",
  "pump_consumables",
  "cgm_sensor",
  "cgm_transmitter_receiver",
  "glucometer",
  "test_strips",
  "pens_needles_lancets",
  "other_diabetes",
];

// Signal codes are approvals, not devices (folded into the approval column); non-insulin infusion
// pumps are not diabetes care; non-group-05 items come only from claims, never from this catalog.
export const COVERAGE_EXCLUDED_CATEGORIES = [
  "cgm_signal_code",
  "non_diabetes_infusion",
  "non_group05_e10",
];

const SPLIT_BY_GROUP = new Set(["cgm_sensor", "cgm_transmitter_receiver"]);

// Czech labels must match DEVICE_CATEGORY_LABELS_CS in src/classify.ts (a test checks it).
export const COVERAGE_CATEGORY_LABELS = {
  cs: {
    insulin_pump: "Inzulinové pumpy (včetně náplasťových)",
    pump_consumables: "Infuzní sety, kanyly a zásobníky k inzulinovým pumpám",
    cgm_sensor: "CGM / FGM senzory glukózy",
    cgm_transmitter_receiver: "Vysílače a přijímače CGM",
    glucometer: "Glukometry",
    test_strips: "Diagnostické proužky (glukóza / ketony)",
    pens_needles_lancets: "Inzulinová pera, jehly, stříkačky a lancety",
    cgm_signal_code: "Signální kódy schválení CGM / FGM",
    other_diabetes: "Ostatní diabetologické pomůcky (sk. 05)",
    non_diabetes_infusion: "Neinzulinové infuzní pumpy a sety (CADD / imunoglobuliny)",
    non_group05_e10: "Prostředky mimo sk. 05 vykázané s E10 (např. ortopedická obuv)",
  },
  en: {
    insulin_pump: "Insulin pumps (including patch pumps)",
    pump_consumables: "Infusion sets, cannulas and reservoirs for insulin pumps",
    cgm_sensor: "CGM / FGM glucose sensors",
    cgm_transmitter_receiver: "CGM transmitters and receivers",
    glucometer: "Glucose meters",
    test_strips: "Test strips (glucose / ketones)",
    pens_needles_lancets: "Insulin pens, needles, syringes and lancets",
    cgm_signal_code: "CGM / FGM approval signal codes",
    other_diabetes: "Other diabetes devices (group 05)",
    non_diabetes_infusion: "Non-insulin infusion pumps and sets (CADD / immunoglobulins)",
    non_group05_e10: "Items outside group 05 billed with E10 (for example orthopaedic shoes)",
  },
};

/** Names of the summary fields, in the column order of the printable sheet. */
export const COVERAGE_FIELD_LABELS = {
  cs: {
    label: "Pomůcka",
    noCopayText: "Výrobků bez doplatku",
    copay: "Doplatek pacienta (za balení)",
    reimbursement: "Úhrada pojišťovny (za balení)",
    prescribers: "Kdo předepisuje",
    approval: "Schválení revizním lékařem",
    quantity: "Množstevní limit",
    note: "Poznámka",
  },
  en: {
    label: "Device",
    noCopayText: "Products with no co-payment",
    copay: "Patient co-payment (per pack)",
    reimbursement: "Insurer pays (per pack)",
    prescribers: "Who prescribes",
    approval: "Approval by the insurer's medical officer",
    quantity: "Quantity limit",
    note: "Note",
  },
};

// Short names a patient recognises; the full specialty names live in src/codelists.ts.
const PRESCRIBERS = {
  cs: { DIA: "diabetolog", INT: "internista", PRL: "praktický lékař", J4: "dětský diabetolog" },
  en: { DIA: "diabetologist", INT: "internist", PRL: "GP", J4: "paediatric diabetologist" },
};

// Plain names for the two CGM limit groups, the same split the calculator's sensor list uses.
const GROUP_NAMES = {
  cs: { "05.02.05.01": "plnohodnotné CGM", "05.02.04.02": "základní CGM" },
  en: { "05.02.05.01": "real-time CGM", "05.02.04.02": "basic CGM" },
};

const T = {
  cs: {
    notListed: "v číselníku neuvedeno",
    varies: (sheet) => `liší se podle výrobku, viz ${sheet}`,
    of: (n, m) => `${n} z ${m}`,
    range: (a, b) => `${a} až ${b} Kč`,
    one: (a) => `${a} Kč`,
    some: (list) => `u některých výrobků i ${list}`,
    per: (q, unit, period) => `${q} ${unit} za ${period}`,
    partial: (text, n, m) => `${text} (u ${n} z ${m})`,
    years: (n) => (n === 1 ? "1 rok" : n < 5 ? `${n} roky` : `${n} let`),
    months: (n) => `${n} měsíců`,
    pumpCenterNote: "smluvní diabetologické centrum",
    approvalSignal: "ano, revizní lékař schvaluje indikaci (signální kód)",
    approvalSignalBasic:
      "u DM1, dětí, těhotných a pokračování bez RL; u dospělých s DM2/jiným DM po 8. měsíci (signální kód)",
    approvalSignalRt:
      "u dětí s DM1, těhotných, po transplantaci a při pokračování bez RL; u dospělých s DM1 při 1. preskripci, u DM2/jiného DM po 8. měsíci (signální kód)",
    approvalSignalMixed:
      "podle indikace: u části signálních kódů bez RL, u vybraných indikací RL schvaluje",
    approvalSignalNone: "bez schválení revizním lékařem (signální kód)",
    approvalAll: "ano, revizní lékař",
    approvalSome: (n, m) => `ano u ${n} z ${m}`,
    limit: (v) => `společný roční limit ${v} Kč na senzory, vysílače a přijímače této skupiny`,
    noReimbursement: (n) => `${n} bez úhrady v číselníku`,
    tier2: "u některých výrobků druhá, nižší úhrada",
    group: (label, g) => {
      const name = GROUP_NAMES.cs[g];
      return name ? `${label}: ${name}, skupina ${g}` : `${label}, skupina ${g || "neuvedena"}`;
    },
    disclaimer: (date) =>
      `Neoficiální orientační přehled bez záruky. Výrobky a ceny jsou z číselníku VZP k ${date}, ` +
      "roční limity stanoví zákon a platí u všech 7 pojišťoven. " +
      "O úhradě rozhoduje pojišťovna a předepisující lékař. Vše ověřte u své pojišťovny nebo diabetologa.",
  },
  en: {
    notListed: "not listed in the price list",
    varies: (sheet) => `varies by product, see ${sheet}`,
    of: (n, m) => `${n} of ${m}`,
    range: (a, b) => `CZK ${a} to ${b}`,
    one: (a) => `CZK ${a}`,
    some: (list) => `for some products also ${list}`,
    per: (q, unit, period) => `${q} ${unit === "ks" ? "pcs" : unit} per ${period}`,
    partial: (text, n, m) => `${text} (for ${n} of ${m})`,
    years: (n) => (n === 1 ? "1 year" : `${n} years`),
    months: (n) => `${n} months`,
    pumpCenterNote: "contracted diabetes center",
    approvalSignal: "yes, the insurer's medical officer approves the indication (signal code)",
    approvalSignalBasic:
      "not required for T1D, children, pregnancy or continuation; required after month 8 for adults with T2D/other DM (signal code)",
    approvalSignalRt:
      "not required for children with T1D, pregnancy, transplant or continuation; required on first prescription for adults with T1D and after month 8 for T2D/other DM (signal code)",
    approvalSignalMixed:
      "depends on indication: signal codes include both no-approval and prior-authorization indications",
    approvalSignalNone: "no prior authorization required (signal code)",
    approvalAll: "yes, insurer's medical officer",
    approvalSome: (n, m) => `yes for ${n} of ${m}`,
    limit: (v) =>
      `shared annual limit of CZK ${v} for sensors, transmitters and receivers in this group`,
    noReimbursement: (n) => `${n} with no reimbursement listed`,
    tier2: "some products have a second, lower reimbursement",
    group: (label, g) => {
      const name = GROUP_NAMES.en[g];
      return name ? `${label}: ${name}, group ${g}` : `${label}, group ${g || "not listed"}`;
    },
    disclaimer: (date) =>
      `Unofficial overview with no warranty. Products and prices come from the VZP price list as of ${date}; ` +
      "the annual limits are set by law and apply at all 7 insurers. " +
      "The insurer and the prescribing doctor decide on coverage. Check everything with your insurer or diabetologist.",
  },
};

const fmt = (lang, v) =>
  new Intl.NumberFormat(lang === "en" ? "en-GB" : "cs-CZ", {
    minimumFractionDigits: Number.isInteger(v) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(v);

/** "2026-12-01" -> "1. 12. 2026" (cs) or "1 December 2026" (en). */
export function formatCoverageDate(iso, lang = "cs") {
  const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number);
  if (lang !== "en") return `${d}. ${m}. ${y}`;
  const month = new Intl.DateTimeFormat("en-GB", { month: "long", timeZone: "UTC" }).format(
    new Date(Date.UTC(y, m - 1, 1))
  );
  return `${d} ${month} ${y}`;
}

/** Newest effective date in the rows: the date the price list describes. */
export function coverageAsOf(rows) {
  return (
    rows
      .map((r) => r.effective_date)
      .filter(Boolean)
      .sort()
      .at(-1) ?? null
  );
}

export function coverageDisclaimer(asOfIso, lang = "cs") {
  return T[lang === "en" ? "en" : "cs"].disclaimer(formatCoverageDate(asOfIso, lang));
}

function range(t, lang, values) {
  const min = Math.min(...values);
  const max = Math.max(...values);
  return min === max ? t.one(fmt(lang, min)) : t.range(fmt(lang, min), fmt(lang, max));
}

function prescribers(t, lang, rows, category) {
  const lists = rows.map((r) =>
    String(r.prescription_limit ?? "")
      .split(",")
      .map((c) => c.trim())
      .filter(Boolean)
  );
  const all = [...new Set(lists.flat())];
  if (all.length === 0) return t.notListed;
  const label = (c) => PRESCRIBERS[lang][c] ?? c;
  const always = all.filter((c) => lists.every((l) => l.includes(c)));
  const sometimes = all.filter((c) => !always.includes(c));
  const head = always.map(label).join(", ");
  const withCenter = category === "insulin_pump" && head ? `${head} (${t.pumpCenterNote})` : head;
  if (sometimes.length === 0) return withCenter;
  const tail = t.some(sometimes.map(label).join(", "));
  return withCenter ? `${withCenter}; ${tail}` : tail;
}

function quantity(t, rows, variesText) {
  const limited = rows.filter((r) => r.quantity_limit != null && r.period_months != null);
  if (limited.length === 0) return t.notListed;
  const period = (m) => (m % 12 === 0 ? t.years(m / 12) : t.months(m));
  const texts = new Set(
    limited.map((r) => t.per(r.quantity_limit, r.unit ?? "ks", period(r.period_months)))
  );
  if (texts.size > 1) return variesText;
  const [text] = texts;
  return limited.length === rows.length ? text : t.partial(text, limited.length, rows.length);
}

function approval(t, category, rows, signal) {
  // CGM devices carry no flag themselves: prior-authorization rules sit on the signal codes of the
  // same reimbursement group (VZP supplement distinguishes SENZORY NESCHVALOVÁNY vs. SCHVALOVÁNY).
  const groups = new Set(rows.map((r) => r.reimbursement_group));
  if (SPLIT_BY_GROUP.has(category)) {
    const matched = signal.filter((s) => groups.has(s.reimbursement_group));
    if (matched.length > 0) {
      const hasNoApproval = matched.some((s) => /NESCHVALOV/i.test(String(s.supplement ?? "")));
      const hasApproval = matched.some((s) => {
        const text = String(s.supplement ?? "");
        return /SCHVALOV/i.test(text) && !/NESCHVALOV/i.test(text);
      });
      if (hasNoApproval && hasApproval) {
        if (groups.has("05.02.04.02")) return t.approvalSignalBasic;
        if (groups.has("05.02.05.01")) return t.approvalSignalRt;
        return t.approvalSignalMixed;
      }
      if (hasNoApproval && !hasApproval) return t.approvalSignalNone;
      return t.approvalSignal;
    }
  }
  const flagged = rows.filter((r) => r.approval_flag === "Z").length;
  if (flagged === 0) return t.notListed;
  return flagged === rows.length ? t.approvalAll : t.approvalSome(flagged, rows.length);
}

function note(t, lang, rows) {
  const parts = [];
  const limits = [...new Set(rows.map((r) => r.annual_uhs_limit_czk).filter((v) => v != null))];
  if (limits.length === 1) parts.push(t.limit(fmt(lang, limits[0])));
  const unpaid = rows.filter((r) => !r.reimbursement_czk).length;
  if (unpaid > 0) parts.push(t.noReimbursement(unpaid));
  if (rows.some((r) => r.reimbursement_tier2_czk)) parts.push(t.tier2);
  return parts.join("; ");
}

function lines(rows, lang) {
  const known = new Set([...COVERAGE_CATEGORY_ORDER, ...COVERAGE_EXCLUDED_CATEGORIES]);
  const unknown = [...new Set(rows.map((r) => r.category))].filter((c) => !known.has(c));
  // A new VZP category must be placed on purpose, never dropped from the summary in silence.
  if (unknown.length > 0) throw new Error(`coverage summary: unplaced category ${unknown}`);
  const out = [];
  for (const category of COVERAGE_CATEGORY_ORDER) {
    const inCat = rows.filter((r) => r.category === category);
    if (inCat.length === 0) continue;
    const label = COVERAGE_CATEGORY_LABELS[lang][category];
    if (!SPLIT_BY_GROUP.has(category)) {
      out.push({ category, label, rows: inCat });
      continue;
    }
    const groups = [...new Set(inCat.map((r) => r.reimbursement_group ?? ""))].sort();
    for (const g of groups) {
      const inGroup = inCat.filter((r) => (r.reimbursement_group ?? "") === g);
      out.push({ category, label: T[lang].group(label, g), rows: inGroup });
    }
  }
  return out;
}

/**
 * One summary item per device type. `seeAlso` names where the per-product detail lives
 * (the Excel sheet name, or the catalog on the web page).
 */
export function coverageSummary(rows, { lang = "cs", seeAlso = "" } = {}) {
  const l = lang === "en" ? "en" : "cs";
  const t = T[l];
  const signal = rows.filter((r) => r.category === "cgm_signal_code");
  return lines(rows, l).map(({ category, label, rows: r }) => {
    const copays = r.map((x) => x.max_copay_czk).filter((v) => v != null);
    const paid = r.map((x) => x.reimbursement_czk).filter((v) => !!v);
    return {
      category,
      label,
      total: r.length,
      noCopay: copays.filter((v) => v === 0).length,
      noCopayText: t.of(copays.filter((v) => v === 0).length, r.length),
      copay: copays.length > 0 ? range(t, l, copays) : t.notListed,
      reimbursement: paid.length > 0 ? range(t, l, paid) : t.notListed,
      prescribers: prescribers(t, l, r, category),
      approval: approval(t, category, r, signal),
      quantity: quantity(t, r, t.varies(seeAlso)),
      note: note(t, l, r),
    };
  });
}
