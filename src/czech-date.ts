// One Czech date format for issue texts. Why UTC: runners and laptops sit in different time zones,
// and a file stamped at 00:30 Prague time must not show as the previous day on GitHub.

/** `D. M. YYYY` in UTC, the way Czech readers write a date. */
export const czechDate = (d: Date): string =>
  `${d.getUTCDate()}. ${d.getUTCMonth() + 1}. ${d.getUTCFullYear()}`;
