// Sums SÚKL eRecept dispensed insulin and glucagon packages per kraj (#236). Quantities can be
// partial packages, so everything is added as integer thousandths and rounded only on publication.
import { okresNameMatches, okresToRegion } from "./csu-okres.ts";
import { classifyErecept, firstWord, type DlpIndex, type SuklProduct } from "./sukl-dlp.ts";
import { streamCsvRows } from "./uzis-stream.ts";

export const ERECEPT_HEADERS = [
  "okres_kod",
  "okres_nazev",
  "rok",
  "mesic",
  "kod_sukl",
  "nazev",
  "forma",
  "mnozstvi",
] as const;

export type EreceptAggregate = {
  /** key `${year}|${month}|${group}|${container}|${region}`, region is a kraj code or `CZ` */
  insulin: Map<string, number>;
  /** key `${year}|${form}|${region}` */
  glucagon: Map<string, number>;
  monthsByYear: Map<number, Set<number>>;
  rowsScanned: number;
  relevantRows: number;
  negativeRows: number;
  emptyDistrictRows: number;
  unmatched: Map<string, string>;
  matchedFirstWords: Set<string>;
};

export const NATIONAL = "CZ";

export function emptyAggregate(): EreceptAggregate {
  return {
    insulin: new Map(),
    glucagon: new Map(),
    monthsByYear: new Map(),
    rowsScanned: 0,
    relevantRows: 0,
    negativeRows: 0,
    emptyDistrictRows: 0,
    unmatched: new Map(),
    matchedFirstWords: new Set(),
  };
}

/** "659.8" -> 659800, "-2" -> -2000; integer thousandths, never a float sum. */
export function parseThousandths(text: string): number {
  const m = /^(-?)(\d+)(?:[.,](\d{1,3}))?$/.exec(text.trim());
  if (!m) throw new Error(`eRecept: neplatné MNOZSTVI "${text}"`);
  const value = Number(m[2]) * 1000 + Number((m[3] ?? "").padEnd(3, "0"));
  return m[1] ? -value : value;
}

/** Half-up rounding of thousandths to whole packages (negatives are rejected before publication). */
export function roundPackages(thousandths: number): number {
  return Math.floor((thousandths + 500) / 1000);
}

function add(map: Map<string, number>, key: string, value: number): void {
  map.set(key, (map.get(key) ?? 0) + value);
}

/** Adds one zip file of one year; `index` is the DLP classification index. */
export async function aggregateEreceptFile(
  zipPath: string,
  index: DlpIndex,
  agg: EreceptAggregate
): Promise<number> {
  // Classification depends on the code (and the name only for name-fallback codes).
  const cache = new Map<string, SuklProduct | null | "unmatched">();
  const checkedNames = new Map<string, string>();
  return streamCsvRows(
    zipPath,
    (row, h) => {
      agg.rowsScanned += 1;
      const at = (name: (typeof ERECEPT_HEADERS)[number]) => row[h.get(name)!] ?? "";
      const year = Number(at("rok"));
      const month = Number(at("mesic"));
      if (!Number.isInteger(year) || !(month >= 1 && month <= 12)) {
        throw new Error(`eRecept: neplatný ROK/MESIC "${at("rok")}/${at("mesic")}"`);
      }
      let months = agg.monthsByYear.get(year);
      if (!months) agg.monthsByYear.set(year, (months = new Set()));
      months.add(month);

      const code = at("kod_sukl");
      const name = at("nazev");
      const cacheKey = index.byCode.has(code.padStart(7, "0")) ? code : `${code}\t${name}`;
      let product = cache.get(cacheKey);
      if (product === undefined) {
        product = classifyErecept(index, code, name, at("forma"));
        cache.set(cacheKey, product);
        if (product !== null && product !== "unmatched") agg.matchedFirstWords.add(firstWord(name));
      }
      if (product === "unmatched") {
        agg.unmatched.set(code, name);
        return;
      }
      if (product === null) return;

      const okres = at("okres_kod").trim();
      const okresName = at("okres_nazev");
      if (okres !== "" && checkedNames.get(okres) !== okresName) {
        if (!okresNameMatches(okres, okresName)) {
          throw new Error(`eRecept: okres ${okres} má jiný název než v číselníku okresů`);
        }
        checkedNames.set(okres, okresName);
      }
      const quantity = parseThousandths(at("mnozstvi"));
      agg.relevantRows += 1;
      if (quantity < 0) agg.negativeRows += 1;
      const region = okres === "" ? null : okresToRegion(okres);
      if (region === null) agg.emptyDistrictRows += 1;
      for (const where of region === null ? [NATIONAL] : [NATIONAL, region]) {
        if (product.kind === "insulin") {
          add(
            agg.insulin,
            `${year}|${month}|${product.group}|${product.container}|${where}`,
            quantity
          );
        } else {
          add(agg.glucagon, `${year}|${product.form}|${where}`, quantity);
        }
      }
    },
    {
      requiredHeaders: ERECEPT_HEADERS,
      datasetLabel: `SÚKL eRecept ${zipPath}`,
      zipEntrySuffix: ".csv",
    }
  );
}
