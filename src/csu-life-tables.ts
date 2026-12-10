// Streaming parser for Czech Statistical Office (CZSO DataStat) national life tables (`OBY04BCR`,
// 1920-2025, single-year ages 0..105+ by sex). Extracts annual death probability `qx` (`5500UT`)
// for ages 0..84 and computes the exact `Px`-weighted (`9379UT`) open-ended `85+` death probability
// matching UZIS NR-18-01's `vek_kod` top bracket (`66085999` = 85+) (#13).
import { streamCsvRows } from "./uzis-stream.ts";

export type CsuLifeTables = {
  rowsScanned: number;
  years: number[];
  /** Keyed by `${year}|${sex}|${ageKey}` where `sex` is `male|female` and `ageKey` is `0`..`84` or `85+`. */
  qxByYearSexAge: Map<string, number>;
};

const INDICATOR_QX = "5500UT";
const INDICATOR_PX = "9379UT";

/**
 * Extracts exact integer age (`0..105`) from CZSO `Věk (roky)` or `VEK1UT` code
 * (`400000600001000` -> 0, `410030610031000` -> 30, `420105799999000` -> 105).
 */
export function parseCsuLifeTableAge(rawAgeLabel: string, rawVek1ut: string): number | null {
  const cleanLabel = rawAgeLabel.trim().replace(/\+$/, "");
  if (/^\d{1,3}$/.test(cleanLabel)) {
    const n = Number(cleanLabel);
    if (n >= 0 && n <= 120) return n;
  }
  const cleanCode = rawVek1ut.trim();
  if (/^\d{15}$/.test(cleanCode)) {
    const n = Number(cleanCode.slice(3, 6));
    if (Number.isInteger(n) && n >= 0 && n <= 120) return n;
  }
  return null;
}

function parseFinite(raw: string | undefined, label: string): number {
  const s = (raw ?? "").trim().replace(",", ".");
  if (s === "") throw new Error(`ČSÚ OBY04BCR: prázdná číselná hodnota (${label})`);
  const n = Number(s);
  if (!Number.isFinite(n)) throw new Error(`ČSÚ OBY04BCR: neplatná hodnota "${s}" (${label})`);
  return n;
}

/**
 * Streams CZSO `OBY04BCR` CSV and returns annual `qx` (`5500UT`) lookup keyed by
 * `${year}|${sex}|${ageKey}` for single years `0..84` plus the `Px`-weighted `85+` bracket.
 */
export async function loadCsuLifeTables(filePath: string, minYear = 2010): Promise<CsuLifeTables> {
  const qxByYearSexAge = new Map<string, number>();
  const qx85 = new Map<string, Map<number, number>>();
  const px85 = new Map<string, Map<number, number>>();
  const yearsSet = new Set<number>();

  const rowsScanned = await streamCsvRows(
    filePath,
    (cols, h) => {
      const ind = (cols[h.get("indicatortype")!] ?? "").trim().toUpperCase();
      if (ind !== INDICATOR_QX && ind !== INDICATOR_PX) return;

      const area = (cols[h.get("uz0a")!] ?? "").trim().toUpperCase();
      if (area !== "CZ") return;

      const rawYear = (cols[h.get("casrc")!] ?? "").trim();
      const year = rawYear === "" ? NaN : Number(rawYear);
      if (!Number.isInteger(year) || year < minYear) return;

      const sexCode = (cols[h.get("pohzm")!] ?? "").trim();
      const sex = sexCode === "1" ? "male" : sexCode === "2" ? "female" : null;
      if (!sex) return;

      const ageLabelIdx = h.get("věk (roky)") ?? h.get("vek (roky)");
      const ageLabel = ageLabelIdx !== undefined ? (cols[ageLabelIdx] ?? "") : "";
      const age = parseCsuLifeTableAge(ageLabel, cols[h.get("vek1ut")!] ?? "");
      if (age === null) return;

      const val = parseFinite(cols[h.get("hodnota")!], `${year}/${sex}/${age}/${ind}`);
      if (ind === INDICATOR_QX) {
        if (val < 0 || val > 1) {
          throw new Error(`ČSÚ OBY04BCR: qx mimo rozsah [0, 1] (${val}) pro ${year}/${sex}/${age}`);
        }
        yearsSet.add(year);
        if (age < 85) {
          qxByYearSexAge.set(`${year}|${sex}|${age}`, val);
        } else {
          const k = `${year}|${sex}`;
          let m = qx85.get(k);
          if (!m) {
            m = new Map();
            qx85.set(k, m);
          }
          m.set(age, val);
        }
      } else if (age >= 85) {
        if (val < 0) {
          throw new Error(`ČSÚ OBY04BCR: záporné Px (${val}) pro ${year}/${sex}/${age}`);
        }
        const k = `${year}|${sex}`;
        let m = px85.get(k);
        if (!m) {
          m = new Map();
          px85.set(k, m);
        }
        m.set(age, val);
      }
    },
    {
      requiredHeaders: ["indicatortype", "vek1ut", "pohzm", "casrc", "uz0a", "hodnota"],
      datasetLabel: "ČSÚ OBY04BCR",
    }
  );

  // Collapse 85..105+ into one open-ended 85+ death probability weighted by CZSO mid-year Px.
  for (const [ysKey, ageMap] of qx85.entries()) {
    const popMap = px85.get(ysKey);
    let weightedSum = 0;
    let totalPop = 0;
    let plainSum = 0;
    let plainCount = 0;
    for (const [age, qx] of ageMap.entries()) {
      plainSum += qx;
      plainCount += 1;
      const pop = popMap?.get(age) ?? 0;
      if (pop > 0) {
        weightedSum += pop * qx;
        totalPop += pop;
      }
    }
    const collapsed = totalPop > 0 ? weightedSum / totalPop : plainSum / Math.max(1, plainCount);
    qxByYearSexAge.set(`${ysKey}|85+`, collapsed);
  }

  return {
    rowsScanned,
    years: [...yearsSet].sort((a, b) => a - b),
    qxByYearSexAge,
  };
}
