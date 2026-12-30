// One plain answer to "what will a CGM sensor cost us a year", computed from the VZP catalog with the
// exact defaults of the calculator below it, so the sentence and the calculator can never disagree.
// No brand is named: the answer is a count and a range over every covered sensor.
import {
  calculateAnnualCgmBudget,
  getCompatibleTransmittersForSensor,
  inferSensorWearDays,
} from "./explorer-logic.mjs";

const isCovered = (row, category) =>
  row?.category === category && Number(row.reimbursement_czk) > 0;

/**
 * Annual copay of every covered CGM sensor under the calculator defaults (typical wear, default
 * transmitter, standard limit), rounded to whole CZK. `minPositive`/`max` are null when no sensor
 * has a copay.
 */
export function summarizeCgmAnnualCopay(rows) {
  const list = Array.isArray(rows) ? rows : [];
  const sensors = list.filter((r) => isCovered(r, "cgm_sensor"));
  const transmitters = list.filter((r) => isCovered(r, "cgm_transmitter_receiver"));
  const costs = sensors.map((sensor) => {
    const compat = getCompatibleTransmittersForSensor(sensor, transmitters);
    const transmitter = transmitters.find((t) => String(t.vzp_code) === compat.defaultCode) ?? null;
    const budget = calculateAnnualCgmBudget({
      sensor,
      transmitter,
      transmitterCountPerYear: compat.defaultCount,
      wearDays: inferSensorWearDays(sensor),
    });
    return Math.round(budget.totalAnnualPatientCostCzk);
  });
  const positive = costs.filter((c) => c > 0);
  return {
    total: costs.length,
    zero: costs.length - positive.length,
    minPositive: positive.length ? Math.min(...positive) : null,
    max: positive.length ? Math.max(...positive) : null,
  };
}

// No-break spaces keep every amount and its currency on one line.
const T = {
  cs: {
    lead: "Senzor CGM hradí pojišťovna dětem i dospělým s diabetem 1. typu do jednoho ze dvou ročních limitů podle indikovaného typu senzoru: 53\u00a0144\u00a0Kč pro plnohodnotný rtCGM nebo 36\u00a0433,84\u00a0Kč pro základní CGM/isCGM. Oba limity nelze kombinovat.",
    czk: (v) => `${v}\u00a0Kč`,
    range: (a, b) => `${a} až ${b}\u00a0Kč`,
    sensors: (n) => (n === 1 ? "senzoru" : "senzorů"),
    allZero: (total, s) =>
      `S běžnou výdrží senzoru a vysílače vychází doplatek 0\u00a0Kč za rok u všech ${total} ${s}.`,
    noneZero: (span) =>
      `S běžnou výdrží senzoru a vysílače vychází doplatek ${span} za rok (horní odhad).`,
    mixed: (zero, total, s, span) =>
      `S běžnou výdrží senzoru a vysílače vychází doplatek 0\u00a0Kč za rok u ${zero} z ${total} ${s}, ` +
      `u ostatních ${span} za rok (horní odhad).`,
    before: "Částku pro konkrétní senzor spočítá ",
    link: "kalkulačka níže",
    after: ".",
  },
  en: {
    lead: "Insurers cover CGM sensors for children and adults with type 1 diabetes up to one of two annual statutory caps set by clinical indication: CZK\u00a053,144 for full rtCGM or CZK\u00a036,433.84 for basic CGM/isCGM. The two caps cannot be combined.",
    czk: (v) => `CZK\u00a0${v}`,
    range: (a, b) => `CZK\u00a0${a} to ${b}`,
    sensors: (n) => (n === 1 ? "sensor" : "sensors"),
    allZero: (total, s) =>
      `With typical sensor and transmitter life, the copay is CZK\u00a00 a year for all ${total} ${s}.`,
    noneZero: (span) =>
      `With typical sensor and transmitter life, the copay is ${span} a year (upper estimate).`,
    mixed: (zero, total, s, span) =>
      `With typical sensor and transmitter life, the copay is CZK\u00a00 a year for ${zero} of ${total} ${s} ` +
      `and ${span} for the rest (upper estimate).`,
    before: "The ",
    link: "calculator below",
    after: " shows the amount for each sensor.",
  },
};

/**
 * The sentence in parts, so the web can bold the lead and link the calculator while the Excel
 * sheet joins it into one line. Returns null when the catalog has no covered sensor.
 */
export function cgmCopayAnswer(summary, lang = "cs") {
  const l = lang === "en" ? "en" : "cs";
  const t = T[l];
  if (!summary || !(summary.total > 0)) return null;
  const n = (v) => new Intl.NumberFormat(l === "en" ? "en-GB" : "cs-CZ").format(v);
  const s = t.sensors(summary.total);
  let body;
  if (summary.minPositive === null || summary.max === null) {
    body = t.allZero(summary.total, s);
  } else {
    const span =
      summary.minPositive === summary.max
        ? t.czk(n(summary.max))
        : t.range(n(summary.minPositive), n(summary.max));
    body = summary.zero > 0 ? t.mixed(summary.zero, summary.total, s, span) : t.noneZero(span);
  }
  return { lead: t.lead, body, before: t.before, link: t.link, after: t.after };
}

/** Lead and figures as one plain line, without the on-page calculator pointer (Excel sheet). */
export function cgmCopaySentence(summary, lang = "cs") {
  const a = cgmCopayAnswer(summary, lang);
  return a ? `${a.lead} ${a.body}` : null;
}
