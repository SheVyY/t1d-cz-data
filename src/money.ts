// Exact money arithmetic for published CZK values. Binary floats cannot hold most decimal
// fractions (0.145 is stored as 0.14499…), so summing raw amounts or calling `toFixed` on a ratio
// can land one unit off. Amounts are therefore parsed into integers of the smallest unit, summed
// as integers and rounded half up exactly once.

/**
 * Parses a plain decimal string ("8880.000", "12,5", "-3.25") into an integer number of
 * `10^-decimals` units. Digits beyond `decimals` are rounded half up; anything that is not a plain
 * decimal number throws. Empty or whitespace-only input is 0 (an empty cell means no amount).
 */
export function parseFixedPoint(raw: string | undefined, decimals: number): number {
  const trimmed = (raw ?? "").trim();
  if (trimmed === "") return 0;
  // #233: a changed export format must stop the build, not silently count as 0.
  const m = /^([+-]?)(\d*)(?:[.,](\d*))?$/.exec(trimmed);
  if (!m || (m[2] === "" && (m[3] ?? "") === "")) {
    throw new Error(`parseFixedPoint: hodnota "${trimmed}" není desetinné číslo`);
  }
  const frac = m[3] ?? "";
  const kept = frac.slice(0, decimals).padEnd(decimals, "0");
  let units = Number(`${m[2] || "0"}${kept}`);
  if (frac.length > decimals && frac.charCodeAt(decimals) >= 53) units += 1; // next digit >= 5
  return m[1] === "-" ? -units : units;
}

/**
 * Strict decimal for raw cells: empty is 0, a decimal comma is fine, anything else throws.
 * #233: `Number()`/`parseFloat` quietly accept or drop malformed text and skew the totals.
 */
export function parseStrictDecimal(raw: string | undefined, label: string): number {
  const trimmed = (raw ?? "").trim();
  if (trimmed === "") return 0;
  if (!/^[+-]?\d+(?:[.,]\d+)?$/.test(trimmed)) {
    throw new Error(`${label}: hodnota "${trimmed}" není desetinné číslo`);
  }
  return Number(trimmed.replace(",", "."));
}

/** Integer division rounded half up (half away from zero for negatives), without float drift. */
export function roundHalfUpDiv(numerator: number, divisor: number): number {
  if (!Number.isSafeInteger(numerator) || !Number.isSafeInteger(divisor) || divisor <= 0) {
    throw new RangeError(`roundHalfUpDiv expects safe integers and a positive divisor.`);
  }
  const abs = Math.abs(numerator);
  const rest = abs % divisor;
  const quotient = (abs - rest) / divisor + (rest * 2 >= divisor ? 1 : 0);
  return numerator < 0 ? -quotient : quotient;
}

/** Converts a CZK amount that carries at most 2 decimals into integer hellers. */
export function czkToHellers(czk: number): number {
  return Math.round(czk * 100);
}

/** Price per unit in CZK with 2 decimals: hellers divided by pack size, rounded half up once. */
export function unitPriceCzk(czk: number, packSize: number): number {
  return roundHalfUpDiv(czkToHellers(czk), packSize) / 100;
}
