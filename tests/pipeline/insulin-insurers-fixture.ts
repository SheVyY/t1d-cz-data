// Synthetic UZIS NR-04-28: every month has all 7 insurers, as the completeness check requires.
export const NR28_HEADER =
  '"rok","mesic","kod","ATC","pojistovna","mnozstvi","pocet_DDD","pocet_ODTD","uhrada_ZP"';
export const INSURERS = ["111", "201", "205", "207", "209", "211", "213"];
const ATCS = ["A10AB05", "A10AC01", "A10AD06", "A10AE04", "A10AE56", "H04AA01"];

/** One package row of `perRow` packages for each month, insurer and ATC, at 100.10 CZK a package. */
export function insulinInsurersCsv(years: readonly number[], months = 12, perRow = 10): string {
  const lines = [NR28_HEADER];
  for (const year of years) {
    for (let month = 1; month <= months; month++) {
      for (const insurer of INSURERS) {
        for (const atc of ATCS) {
          lines.push(
            `${year},${month},"0000001","${atc}",${insurer},${perRow}.000,1.0000000,,${(perRow * 100.1).toFixed(2)}`
          );
        }
      }
    }
  }
  return lines.join("\n");
}
