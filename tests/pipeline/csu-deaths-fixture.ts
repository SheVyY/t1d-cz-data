// Synthetic ČSÚ OBY04PRIC05: every total ČSÚ prints is there, so the add-up checks have work to do.
// Each region and five-year band has the same count for men and women.
const HEADER =
  '"Ukazatel","IndicatorType","Roky","CasR","Pohlaví","POHL2","Věkové skupiny (pětileté)","VEK5C","ČR, kraje","Uz02A","Nemoci endokrinní, výživy a přeměny látek (E00–E90)","PRICSMRTE","Hodnota","MJ_TEXT","MJ_SYMBOL"';

export const REGION_CODES = [
  ...["CZ010", "CZ020", "CZ031", "CZ032", "CZ041", "CZ042", "CZ051"],
  ...["CZ052", "CZ053", "CZ063", "CZ064", "CZ071", "CZ072", "CZ080"],
];

const three = (n: number) => String(n).padStart(3, "0");
/** ČSÚ codes of the 21 bands: 0, 1-4, 5-9 … 90-94, 95+. */
export const AGE_CODES = [
  "400000600001000",
  "400001600005000",
  "400005610010000",
  ...Array.from({ length: 17 }, (_, i) => `410${three(10 + i * 5)}610${three(15 + i * 5)}000`),
  "410095799999000",
];

/** `perCell` = deaths of one region, band and sex. */
export function deathsCsv(years: readonly number[], perCell: Record<string, number>): string {
  const lines = [HEADER];
  const row = (year: number, sex: string, age: string, area: string, cause: string, n: number) =>
    lines.push(
      `"Počet zemřelých","5393C","${year}","${year}","x","${sex}","x","${age}","x","${area}","x, y","${cause}","${n}.0","osoba","os."`
    );
  for (const year of years) {
    for (const [cause, n] of Object.entries(perCell)) {
      for (const sex of ["0", "1", "2"]) {
        const one = sex === "0" ? 2 * n : n;
        for (const area of ["CZ", ...REGION_CODES]) {
          const cell = area === "CZ" ? one * REGION_CODES.length : one;
          row(year, sex, "VEKC", area, cause, cell * AGE_CODES.length);
          for (const age of AGE_CODES) row(year, sex, age, area, cause, cell);
        }
      }
    }
  }
  return `${lines.join("\n")}\n`;
}
