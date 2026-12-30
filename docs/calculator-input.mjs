// What the CGM calculator accepts and the short notes under its result, apart from the page code
// so they can be tested without a browser.
import { fmtCzk, formatDaysCount } from "./explorer-logic.mjs";

export const WEAR_DAYS_MIN = 1;
export const WEAR_DAYS_MAX = 30;

/** Whole days of wear between 1 and 30, or null: a wrong entry must never turn into a default. */
export function parseWearDays(raw) {
  const text = String(raw ?? "").trim();
  if (!/^\d{1,2}$/.test(text)) return null;
  const days = Number(text);
  return days >= WEAR_DAYS_MIN && days <= WEAR_DAYS_MAX ? days : null;
}

export function wearDaysError(locale = "cs") {
  return locale === "en"
    ? `Enter the sensor wear as a whole number from ${WEAR_DAYS_MIN} to ${WEAR_DAYS_MAX} days.`
    : `Zadejte výdrž senzoru celým číslem od ${WEAR_DAYS_MIN} do ${WEAR_DAYS_MAX} dní.`;
}

/**
 * Why a gap shorter than one pack still costs a whole pack. Empty when the limit covers the year
 * or the gap is a pack or longer. The pack has its own price here, because the total beside it can
 * also hold copays for the reimbursed packs and a transmitter.
 */
export function partialPackNote(budget, locale = "cs") {
  const { uncoveredPacks, uncoveredDays, daysPerPack, outOfLimitSelfPayCzk } = budget;
  if (uncoveredPacks !== 1 || uncoveredDays <= 0 || uncoveredDays >= daysPerPack) return "";
  const gap = formatDaysCount(uncoveredDays, locale);
  const pack = formatDaysCount(daysPerPack, locale);
  const rest = formatDaysCount(daysPerPack - uncoveredDays, locale);
  const price = fmtCzk(outOfLimitSelfPayCzk, locale);
  return locale === "en"
    ? `Uncovered: ${gap}. Sensors are sold in whole packs (${pack}), so a full pack at ${price} is counted. The rest (${rest}) carries over to the next year.`
    : `Bez úhrady: ${gap}. Kupuje se ale celé balení (${pack}), proto se počítá celé za ${price}. Zbytek (${rest}) přejde do dalšího roku.`;
}

/** Shown while a transmitter that can outlast the year is counted as a new one every year. */
export function transmitterLifeNote(compat, transmitterCount, locale = "cs") {
  if (!compat?.mayOutlastYear || !(transmitterCount > 0)) return "";
  return locale === "en"
    ? "One new transmitter a year is counted. If your current one still works, choose 0 above."
    : "Počítá se nový vysílač na každý rok. Když vám ten dosavadní ještě slouží, vyberte nahoře 0 ks.";
}
