// Streaming aggregator for UZIS NRHZS `NR-04-46`
// ("Poukazy (zdravotnické prostředky) podle okresu předepsání, okresu výdeje a okresu bydliště pacienta").
// Measures cross-district and cross-region patient commuting for CGM/FGM sensors and insulin pumps
// across all 77 Czech LAU-1 districts using strictly additive reimbursed package volumes (`mnozstvi`)
// so values never double-count patients switching device codes within a year.
// Packages without a known prescribing district (empty, CZ0999, unknown code) are left out of every
// column: counting them as "elsewhere" made the out-of-district share look larger than it is (#233).
import { normalizeVzpCode, type DeviceCategory } from "./classify.ts";
import { CZ_DISTRICTS } from "./districts.ts";
import {
  suppressCommutingRows,
  type CommutingCategory,
  type DeviceCommutingDistrictRow,
  type RawCommutingRow,
} from "./commuting-sdc.ts";
import { regionName } from "./regions.ts";
import { streamCsvRows } from "./uzis-stream.ts";

export type { CommutingCategory, DeviceCommutingDistrictRow } from "./commuting-sdc.ts";

type Acc = {
  total: number;
  samePresc: number;
  outPresc: number;
  outRegionPresc: number;
  outDisp: number;
  destPackages: Map<string, number>;
};

const REQUIRED_NR46_HEADERS = [
  "rok",
  "kod",
  "okres_pacient",
  "okres_predepsani",
  "okres_vydeje",
  "pocet_uop",
  "mnozstvi",
] as const;

const OFFICIAL_77_DISTRICTS = Object.entries(CZ_DISTRICTS)
  .filter(([code]) => code !== "CZ0999")
  .map(([district_code, district_name]) => {
    const region_code = district_code.slice(0, 5);
    return {
      district_code,
      district_name,
      region_code,
      region_name: regionName(region_code),
    };
  })
  .sort((a, b) => a.district_code.localeCompare(b.district_code));

const WATCHED_COMMUTING_CATS: readonly CommutingCategory[] = ["cgm_sensor", "insulin_pump"];

/**
 * Streams `uzis-nr-04-46.csv.gz` and returns annual district-level commuting metrics for
 * `cgm_sensor` and `insulin_pump` prescriptions across all 77 Czech LAU-1 districts.
 */
export async function aggregateUzisDeviceCommuting(
  filePath: string,
  codeToCategory: ReadonlyMap<string, DeviceCategory>
): Promise<{
  rowsScanned: number;
  matchedRows: number;
  years: number[];
  rows: DeviceCommutingDistrictRow[];
}> {
  const byKey = new Map<string, Acc>();
  const yearsSet = new Set<number>();
  let matchedRows = 0;

  const rowsScanned = await streamCsvRows(
    filePath,
    (cols, h) => {
      const year = Number((cols[h.get("rok")!] ?? "").trim());
      if (!Number.isInteger(year) || year < 2010 || year > 2100) return;

      const vzpCode = normalizeVzpCode(cols[h.get("kod")!] ?? "");
      const cat = codeToCategory.get(vzpCode);
      if (cat !== "cgm_sensor" && cat !== "insulin_pump") return;

      const patDist = (cols[h.get("okres_pacient")!] ?? "").trim().toUpperCase();
      if (!CZ_DISTRICTS[patDist] || patDist === "CZ0999") return;
      const patRegion = patDist.slice(0, 5);

      const qty = Number((cols[h.get("mnozstvi")!] ?? "").trim());
      if (!Number.isFinite(qty) || qty <= 0) return;

      const prescDist = (cols[h.get("okres_predepsani")!] ?? "").trim().toUpperCase();
      const dispDist = (cols[h.get("okres_vydeje")!] ?? "").trim().toUpperCase();
      if (!CZ_DISTRICTS[prescDist] || prescDist === "CZ0999") return;

      matchedRows += 1;
      yearsSet.add(year);

      const key = `${year}|${patDist}|${cat}`;
      let acc = byKey.get(key);
      if (!acc) {
        acc = {
          total: 0,
          samePresc: 0,
          outPresc: 0,
          outRegionPresc: 0,
          outDisp: 0,
          destPackages: new Map(),
        };
        byKey.set(key, acc);
      }

      acc.total += qty;
      if (prescDist === patDist) {
        acc.samePresc += qty;
      } else {
        acc.outPresc += qty;
        acc.destPackages.set(prescDist, (acc.destPackages.get(prescDist) ?? 0) + qty);
        if (prescDist.slice(0, 5) !== patRegion) {
          acc.outRegionPresc += qty;
        }
      }
      if (dispDist && dispDist !== patDist) {
        acc.outDisp += qty;
      }
    },
    { requiredHeaders: [...REQUIRED_NR46_HEADERS], datasetLabel: "ÚZIS NR-04-46" }
  );

  const years = [...yearsSet].sort((a, b) => a - b);
  const raw: RawCommutingRow[] = [];

  for (const year of [...years].reverse()) {
    for (const cat of WATCHED_COMMUTING_CATS) {
      for (const d of OFFICIAL_77_DISTRICTS) {
        const acc = byKey.get(`${year}|${d.district_code}|${cat}`);
        if (!acc || acc.total <= 0) continue;

        let topDestCode: string | null = null;
        let topDestName: string | null = null;
        let topDestPkg = 0;
        for (const [destCode, destQty] of acc.destPackages.entries()) {
          if (
            destQty > topDestPkg ||
            (destQty === topDestPkg && topDestCode !== null && destCode < topDestCode)
          ) {
            topDestPkg = destQty;
            topDestCode = destCode;
            topDestName = CZ_DISTRICTS[destCode] ?? destCode;
          }
        }

        raw.push({
          year,
          region_code: d.region_code,
          region_name: d.region_name,
          district_code: d.district_code,
          district_name: d.district_name,
          category: cat,
          total: acc.total,
          same: acc.samePresc,
          out: acc.outPresc,
          outRegion: acc.outRegionPresc,
          outDisp: acc.outDisp,
          topDestCode,
          topDestName,
          topDest: topDestPkg,
        });
      }
    }
  }

  return { rowsScanned, matchedRows, years, rows: suppressCommutingRows(raw) };
}
