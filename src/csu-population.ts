// Streams Czech Statistical Office (CSU) DataStat open dataset `OBY02D`
// ("Počet obyvatel podle pohlaví a pětiletých věkových skupin", mid-year July 1 population `9379`)
// to produce exact regional (14 NUTS-3), district (77 LAU-1), and national denominators aligned 1:1
// with our 18-band ESP 2013 age structure and youth (0-19) / young-adult (0-39) T1D cohorts.
import { ESP_2013_BANDS } from "./esp2013.ts";
import { streamCsvRows } from "./uzis-stream.ts";

export type CsuAreaPop = {
  year: number;
  area_code: string;
  pop_total: number;
  pop_0_19: number;
  pop_0_39: number;
  byEspBand: number[];
};

// Maps CSU `VEK5C` 5-year age group codes directly to our 0-based `ESP_2013_BANDS` index (0..17).
// Band 0 (`0-4`) sums `0` + `1-4`; band 17 (`85+`) sums `85-89` + `90-94` + `95+`.
const CSU_VEK5C_TO_ESP_IDX: Readonly<Record<string, number>> = {
  "400000600001000": 0, // 0
  "400001600005000": 0, // 1 - 4
  "400005610010000": 1, // 5 - 9
  "410010610015000": 2, // 10 - 14
  "410015610020000": 3, // 15 - 19
  "410020610025000": 4, // 20 - 24
  "410025610030000": 5, // 25 - 29
  "410030610035000": 6, // 30 - 34
  "410035610040000": 7, // 35 - 39
  "410040610045000": 8, // 40 - 44
  "410045610050000": 9, // 45 - 49
  "410050610055000": 10, // 50 - 54
  "410055610060000": 11, // 55 - 59
  "410060610065000": 12, // 60 - 64
  "410065610070000": 13, // 65 - 69
  "410070610075000": 14, // 70 - 74
  "410075610080000": 15, // 75 - 79
  "410080610085000": 16, // 80 - 84
  "410085610090000": 17, // 85 - 89
  "410090610095000": 17, // 90 - 94
  "410095799999000": 17, // 95+
};

/** Parses a required finite numeric cell; rejects empty/whitespace and non-finite text while keeping 0 valid. */
function num(raw: string | undefined, column: string): number {
  const s = (raw ?? "").trim();
  if (s === "") {
    throw new Error(`ČSÚ OBY02D: prázdná číselná hodnota ve sloupci "${column}"`);
  }
  const n = Number(s);
  if (!Number.isFinite(n)) {
    throw new Error(`ČSÚ OBY02D: neplatné číslo "${s}" ve sloupci "${column}"`);
  }
  return n;
}

function createAreaPop(year: number, areaCode: string): CsuAreaPop {
  return {
    year,
    area_code: areaCode,
    pop_total: 0,
    pop_0_19: 0,
    pop_0_39: 0,
    byEspBand: new Array<number>(ESP_2013_BANDS.length).fill(0),
  };
}

/**
 * Streams CSU `OBY02D.csv` and returns mid-year (July 1, `IndicatorType = 9379`, sex `POHL2 = 0`)
 * population denominators keyed by `${year}|${area_code}` for `CZ`, all 14 NUTS-3 regions,
 * and all 77 LAU-1 districts (Prague `CZ010` is mirrored to LAU-1 `CZ0100`).
 */
export async function loadCsuMidYearPopulation(
  filePath: string,
  minYear = 2010
): Promise<{
  rowsScanned: number;
  years: number[];
  byYearArea: Map<string, CsuAreaPop>;
  czByYearAgeSex: Map<string, number>;
}> {
  const byYearArea = new Map<string, CsuAreaPop>();
  const czByYearAgeSex = new Map<string, number>();
  const yearsSet = new Set<number>();

  const rowsScanned = await streamCsvRows(
    filePath,
    (cols, h) => {
      const ind = (cols[h.get("indicatortype")!] ?? "").trim();
      // Mid-year (July 1) population is the standard epidemiological denominator for annual rates.
      if (ind !== "9379") return;
      const sex = (cols[h.get("pohl2")!] ?? "").trim();
      const sexStr = sex === "0" ? "all" : sex === "1" ? "male" : sex === "2" ? "female" : null;
      if (!sexStr) return;

      const rawYear = (cols[h.get("casrb")!] ?? "").trim();
      const year = rawYear === "" ? NaN : Number(rawYear);
      if (!Number.isInteger(year) || year < minYear) return;

      const area = (cols[h.get("uz01234596d")!] ?? "").trim().toUpperCase();
      // Keep only Czechia (`CZ`), 14 NUTS-3 regions (`CZ010..CZ080`), and LAU-1 districts (`CZ0201..CZ0806`).
      if (area !== "CZ" && !/^CZ0\d{2}$/.test(area) && !/^CZ0\d{2}[0-9A-Z]$/.test(area)) return;
      if (sex !== "0" && area !== "CZ") return;

      const ageCode = (cols[h.get("vek5c")!] ?? "").trim();
      const bandIdx = ageCode === "VEKC" ? null : CSU_VEK5C_TO_ESP_IDX[ageCode];
      if (bandIdx === undefined) return;

      const val = Math.round(num(cols[h.get("hodnota")!], "hodnota"));
      if (val < 0) {
        throw new Error(
          `ČSÚ OBY02D: záporná hodnota populace (${val}) pro ${year}/${area}/${ageCode}`
        );
      }

      if (area === "CZ" && bandIdx !== null) {
        const bandLabel = ESP_2013_BANDS[bandIdx]!.label;
        const czKey = `${year}|${bandLabel}|${sexStr}`;
        czByYearAgeSex.set(czKey, (czByYearAgeSex.get(czKey) ?? 0) + val);
      }
      if (sex !== "0") return;

      yearsSet.add(year);
      const key = `${year}|${area}`;
      let entry = byYearArea.get(key);
      if (!entry) {
        entry = createAreaPop(year, area);
        byYearArea.set(key, entry);
      }

      if (ageCode === "VEKC") {
        entry.pop_total = val;
        return;
      }
      entry.byEspBand[bandIdx!] = (entry.byEspBand[bandIdx!] ?? 0) + val;
      if (bandIdx! <= 3) entry.pop_0_19 += val;
      if (bandIdx! <= 7) entry.pop_0_39 += val;
    },
    {
      requiredHeaders: ["indicatortype", "pohl2", "vek5c", "uz01234596d", "casrb", "hodnota"],
      datasetLabel: "ČSÚ OBY02D",
    }
  );

  // Mirror Prague NUTS-3 (`CZ010`) to LAU-1 (`CZ0100`) because Prague is both a region and a district.
  for (const year of yearsSet) {
    const pragueReg = byYearArea.get(`${year}|CZ010`);
    if (pragueReg && !byYearArea.has(`${year}|CZ0100`)) {
      byYearArea.set(`${year}|CZ0100`, {
        ...pragueReg,
        area_code: "CZ0100",
        byEspBand: [...pragueReg.byEspBand],
      });
    }
  }

  return {
    rowsScanned,
    years: [...yearsSet].sort((a, b) => a - b),
    byYearArea,
    czByYearAgeSex,
  };
}
