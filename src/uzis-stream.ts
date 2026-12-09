// Streaming readers & exact-key deduplicators for Czech UZIS NRHZS (NR-04-82, NR-04-80)
// and NRPZS (NR-01-06) open datasets. Strictly obeys UZIS methodology: unique-patient counts
// are NEVER summed across distinct codes, types, or documents.
import { createReadStream } from "node:fs";
import readline from "node:readline";
import { pipeline, Transform } from "node:stream";
import zlib from "node:zlib";
import {
  classifyInsulinAtc,
  classifyInsulinProductClass,
  insulinSubstanceName,
  isE10Diagnosis,
  isT1dMedicineAtc,
  isValidIcd10,
  normalizeText,
  normalizeVzpCode,
  type DeviceCategory,
  type InsulinGroup,
  type InsulinProductClass,
} from "./classify.ts";
import { assertRequiredHeaders, type HeaderRequirement } from "./contracts.ts";
import { detectDelimiter, splitCsvLine, stripBom } from "./csv.ts";
import { intAt as readIntAt } from "./regions.ts";
import { openZipEntry } from "./zip-entry.ts";
import type { VzpBasicNameEntry, VzpDeviceRow } from "./vzp.ts";

// NZIS age group codes as the UZIS open data use them: 66<from3><to3>,
// e.g. 66000009 = 0-9, 66010019 = 10-19, 66090999 = 90+.
export const AGE_GROUP_LABELS: Record<number, string> = {
  66000009: "0-9",
  66010019: "10-19",
  66020029: "20-29",
  66030039: "30-39",
  66040049: "40-49",
  66050059: "50-59",
  66060069: "60-69",
  66070079: "70-79",
  66080089: "80-89",
  66090999: "90+",
  // Rare rows outside the 66 range (NR-04-40 uses 70001000, NR-04-80 uses 70002000) are sparse,
  // not totals, so they are read as unknown age.
  70001000: "neuvedeno",
  70002000: "neuvedeno",
};

export function ageGroupLabel(code: number): string {
  if (AGE_GROUP_LABELS[code]) return AGE_GROUP_LABELS[code]!;
  const s = String(code);
  if (/^66\d{6}$/.test(s)) {
    const from = Number(s.slice(2, 5));
    const to = Number(s.slice(5, 8));
    return to >= 999 ? `${from}+` : `${from}-${to}`;
  }
  return `skupina_${code}`;
}

const DEFAULT_MAX_DECOMPRESSED_BYTES = 4 * 1024 * 1024 * 1024; // 4 GiB zip-bomb cap (#121)

export async function streamCsvRows(
  filePath: string,
  onRow: (row: string[], headerIndex: Map<string, number>) => void,
  options?: {
    requiredHeaders?: readonly HeaderRequirement[];
    datasetLabel?: string;
    maxDecompressedBytes?: number;
    /** Read the one zip entry ending with this name instead of the file itself (#236). */
    zipEntrySuffix?: string;
  }
): Promise<number> {
  const maxDecompressed = options?.maxDecompressedBytes ?? DEFAULT_MAX_DECOMPRESSED_BYTES;
  const fileStream = options?.zipEntrySuffix
    ? await openZipEntry(filePath, options.zipEntrySuffix)
    : createReadStream(filePath);
  const gunzip = filePath.endsWith(".gz") ? zlib.createGunzip() : null;
  let decompressedBytes = 0;
  const limiter = new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      decompressedBytes += chunk.byteLength;
      if (decompressedBytes > maxDecompressed) {
        callback(
          new Error(
            `Rozbalený proud překročil bezpečnostní limit ${maxDecompressed} B: ${filePath}`
          )
        );
        return;
      }
      callback(null, chunk);
    },
  });
  // pipeline destroys every stage with the first error, so readline sees it on `limiter`; the
  // callback has nothing left to do, and `finally` below still closes all stages on an early exit.
  pipeline(gunzip ? [fileStream, gunzip, limiter] : [fileStream, limiter], () => {});
  const rl = readline.createInterface({ input: limiter, crlfDelay: Infinity });

  let headerIndex: Map<string, number> | null = null;
  let expectedColumns = 0;
  let delimiter: "," | ";" = ",";
  let count = 0;

  try {
    for await (const rawLine of rl) {
      if (!rawLine) continue;
      if (!headerIndex) {
        const cleanHeader = stripBom(rawLine);
        delimiter = detectDelimiter(cleanHeader);
        const cols = splitCsvLine(cleanHeader, delimiter).map((c) => normalizeText(c));
        expectedColumns = cols.length;
        headerIndex = new Map(cols.map((c, idx) => [c, idx]));
        if (options?.requiredHeaders) {
          assertRequiredHeaders(
            headerIndex,
            options.requiredHeaders,
            options.datasetLabel ?? filePath
          );
        }
        continue;
      }
      count += 1;
      const parsed = splitCsvLine(rawLine, delimiter);
      if (parsed.length !== expectedColumns) {
        throw new Error(
          `${options?.datasetLabel ?? filePath}: řádek ${count + 1} má ${parsed.length} sloupců místo očekávaných ${expectedColumns} (možný neúplný nebo víceřádkový záznam CSV).`
        );
      }
      onRow(parsed, headerIndex);
    }
    return count;
  } finally {
    rl.close();
    limiter.destroy();
    gunzip?.destroy();
    fileStream.destroy();
  }
}

// Codes and counts here are never negative, so a negative cell stops the build like junk does (#233).
function intAt(row: string[], idx: number | undefined): number {
  const n = readIntAt(row, idx);
  if (n < 0) throw new Error(`intAt: záporná hodnota ${n} ve sloupci ${idx}`);
  return n;
}

function strAt(row: string[], idx: number | undefined): string {
  if (idx === undefined || idx < 0) return "";
  return (row[idx] ?? "").trim();
}

export type DeviceE10Row = {
  year: number;
  max_quarter: number;
  provisional: boolean;
  vzp_code: string;
  device_type: string;
  vzp_name: string;
  manufacturer: string;
  category: DeviceCategory;
  active_in_current_vzp: boolean;
  document_type: string;
  icd10: string;
  unique_patients_year: number;
};

export type DeviceAgeRow = {
  year: number;
  max_quarter: number;
  provisional: boolean;
  vzp_code: string;
  device_type: string;
  vzp_name: string;
  manufacturer: string;
  category: DeviceCategory;
  active_in_current_vzp: boolean;
  age_group_code: number;
  age_group: string;
  unique_patients_year: number;
};

export type DeviceQuarterlyRow = {
  year: number;
  quarter: number;
  period: string;
  vzp_code: string;
  category: DeviceCategory;
  active_in_current_vzp: boolean;
  vzp_name: string;
  manufacturer: string;
  age_group_code: number;
  age_group: string;
  unique_patients_quarter: number;
};

const QUARTERLY_DEVICE_CATEGORIES = new Set<DeviceCategory>([
  "cgm_sensor",
  "cgm_transmitter_receiver",
  "insulin_pump",
  "pump_consumables",
]);

export async function aggregateUzisDevices(
  filePaths: string | string[],
  vzpByCode: ReadonlyMap<string, VzpDeviceRow & { active_in_current_vzp?: boolean }>,
  allCatalogueNames?: ReadonlyMap<string, VzpBasicNameEntry>,
  // Codes of the current poukaz edition only. allCatalogueNames also holds archived editions (names
  // only), so it cannot tell which codes are active now. Omitted = names map is all current.
  currentCatalogueCodes?: ReadonlySet<string>
): Promise<{
  rowsScanned: number;
  diabetesRowsMatched: number;
  diabetesRowsWithDiagnosis: number;
  maxQuarterByYear: Record<number, number>;
  e10ByCode: DeviceE10Row[];
  allByCodeAge: DeviceAgeRow[];
  quarterlyByCodeAge: DeviceQuarterlyRow[];
}> {
  const paths = Array.isArray(filePaths) ? filePaths : [filePaths];
  const maxQuarterByYear = new Map<number, number>();
  const e10Map = new Map<string, DeviceE10Row>();
  const ageMap = new Map<string, DeviceAgeRow>();
  const quarterlyMap = new Map<string, DeviceQuarterlyRow>();

  let rowsScanned = 0;
  let diabetesRowsMatched = 0;
  let diabetesRowsWithDiagnosis = 0;

  const requiredDeviceHeaders: readonly HeaderRequirement[] = [
    "rok",
    "ctvrtleti",
    "kod",
    "typ",
    "vek",
    "doklad",
    "diagnoza",
    "rok_kod_vek",
    "rok_ctvrtleti_kod_vek",
    "rok_kod_doklad_diagnoza",
  ];

  for (const filePath of paths) {
    rowsScanned += await streamCsvRows(
      filePath,
      (row, h) => {
        const rawCode = strAt(row, h.get("kod"));
        const code = normalizeVzpCode(rawCode);
        const vzp = code ? vzpByCode.get(code) : undefined;
        const typ = strAt(row, h.get("typ"));
        const diag = strAt(row, h.get("diagnoza")).toUpperCase();

        // Keep records belonging to diabetic VZP Group 05 items (including recently retired Group 05
        // codes present in prior-year NR-04-82 via typ === "05", while excluding non-diabetes CADD/IgG)
        // OR explicitly coded with E10.
        const isDiabetesDevice = vzp ? vzp.category !== "non_diabetes_infusion" : typ === "05";
        const isE10 = isE10Diagnosis(diag);
        if (!isDiabetesDevice && !isE10) return;

        const year = intAt(row, h.get("rok"));
        const quarter = intAt(row, h.get("ctvrtleti"));
        if (year < 2000) return;

        diabetesRowsMatched += 1;
        if (isValidIcd10(diag)) diabetesRowsWithDiagnosis += 1;

        const prevMaxQ = maxQuarterByYear.get(year) ?? 0;
        if (quarter > prevMaxQ) maxQuarterByYear.set(year, quarter);

        const category: DeviceCategory =
          vzp?.category ?? (typ === "05" ? "other_diabetes" : "non_group05_e10");
        const fallbackEntry = !vzp && code ? allCatalogueNames?.get(code) : undefined;
        const vzpName =
          vzp?.name ??
          fallbackEntry?.name ??
          (typ === "05"
            ? `(historický kód VZP ${code || rawCode}, sk. 05)`
            : `(kód VZP ${code || rawCode} mimo sk. 05, sk. ${typ || "?"})`);
        const rawMfg =
          vzp?.manufacturer_name ||
          (vzp?.manufacturer && vzp.manufacturer !== "999" ? vzp.manufacturer : "") ||
          (fallbackEntry?.manufacturer && fallbackEntry.manufacturer !== "999"
            ? fallbackEntry.manufacturer
            : "");
        const manufacturer = rawMfg;
        const activeInCurrentVzp = vzp
          ? (vzp.active_in_current_vzp ?? true)
          : Boolean(fallbackEntry) && (currentCatalogueCodes?.has(code) ?? true);

        // View 1: complete national count per (year, code, age_group) for VZP Group 05 devices.
        if (isDiabetesDevice) {
          const ageCode = intAt(row, h.get("vek"));
          const patientsAge = intAt(row, h.get("rok_kod_vek"));
          if (patientsAge > 0) {
            const devCode = code || rawCode;
            const key = `${year}|${devCode}|${ageCode}`;
            const existing = ageMap.get(key);
            if (!existing || patientsAge > existing.unique_patients_year) {
              ageMap.set(key, {
                year,
                max_quarter: quarter,
                provisional: false,
                vzp_code: devCode,
                device_type: typ,
                vzp_name: vzpName,
                manufacturer,
                category,
                active_in_current_vzp: activeInCurrentVzp,
                age_group_code: ageCode,
                age_group: ageGroupLabel(ageCode),
                unique_patients_year: patientsAge,
              });
            }
          }
          // View 3: quarterly unique patients for modern T1D hardware (sensors, pumps, consumables; #167).
          if (quarter >= 1 && quarter <= 4 && QUARTERLY_DEVICE_CATEGORIES.has(category)) {
            const patientsQ = intAt(row, h.get("rok_ctvrtleti_kod_vek"));
            if (patientsQ > 0) {
              const devCode = code || rawCode;
              const qKey = `${year}|${quarter}|${devCode}|${ageCode}`;
              const prevQ = quarterlyMap.get(qKey);
              if (!prevQ || patientsQ > prevQ.unique_patients_quarter) {
                quarterlyMap.set(qKey, {
                  year,
                  quarter,
                  period: `${year}-Q${quarter}`,
                  vzp_code: devCode,
                  category,
                  active_in_current_vzp: activeInCurrentVzp,
                  vzp_name: vzpName,
                  manufacturer,
                  age_group_code: ageCode,
                  age_group: ageGroupLabel(ageCode),
                  unique_patients_quarter: patientsQ,
                });
              }
            }
          }
        }

        // View 2: explicit E10 count per (year, code, document_type, icd10).
        if (isE10) {
          const doklad = strAt(row, h.get("doklad"));
          const patientsDiag = intAt(row, h.get("rok_kod_doklad_diagnoza"));
          if (patientsDiag > 0) {
            const key = `${year}|${code || rawCode}|${doklad}|${diag}`;
            const existing = e10Map.get(key);
            if (!existing || patientsDiag > existing.unique_patients_year) {
              e10Map.set(key, {
                year,
                max_quarter: quarter,
                provisional: false,
                vzp_code: code || rawCode,
                device_type: typ,
                vzp_name: vzpName,
                manufacturer,
                category,
                active_in_current_vzp: activeInCurrentVzp,
                document_type: doklad,
                icd10: diag,
                unique_patients_year: patientsDiag,
              });
            }
          }
        }
      },
      { requiredHeaders: requiredDeviceHeaders, datasetLabel: "ÚZIS NR-04-82" }
    );
  }

  const maxQObj: Record<number, number> = {};
  for (const [y, q] of maxQuarterByYear) maxQObj[y] = q;

  const finalize = <T extends { year: number; max_quarter: number; provisional: boolean }>(
    list: T[]
  ): T[] =>
    list.map((item) => {
      const mq = maxQuarterByYear.get(item.year) ?? item.max_quarter;
      return { ...item, max_quarter: mq, provisional: mq < 4 };
    });

  const e10ByCode = finalize([...e10Map.values()]).sort(
    (a, b) => b.year - a.year || b.unique_patients_year - a.unique_patients_year
  );
  const allByCodeAge = finalize([...ageMap.values()]).sort(
    (a, b) =>
      b.year - a.year || a.vzp_code.localeCompare(b.vzp_code) || a.age_group_code - b.age_group_code
  );
  const quarterlyByCodeAge = [...quarterlyMap.values()].sort(
    (a, b) =>
      b.year - a.year ||
      b.quarter - a.quarter ||
      a.vzp_code.localeCompare(b.vzp_code) ||
      a.age_group_code - b.age_group_code
  );

  return {
    rowsScanned,
    diabetesRowsMatched,
    diabetesRowsWithDiagnosis,
    maxQuarterByYear: maxQObj,
    e10ByCode,
    allByCodeAge,
    quarterlyByCodeAge,
  };
}

export type InsulinE10Row = {
  year: number;
  max_quarter: number;
  provisional: boolean;
  atc: string;
  substance_name: string;
  insulin_group: InsulinGroup;
  medicine_name: string;
  document_type: string;
  icd10: string;
  unique_patients_name_year: number;
  unique_patients_atc_year: number;
};

export type InsulinAgeRow = {
  year: number;
  max_quarter: number;
  provisional: boolean;
  atc: string;
  substance_name: string;
  insulin_group: InsulinGroup;
  age_group_code: number;
  age_group: string;
  unique_patients_atc_year: number;
};

export type InsulinProductAgeRow = {
  year: number;
  max_quarter: number;
  provisional: boolean;
  atc: string;
  substance_name: string;
  product_class: InsulinProductClass;
  medicine_name: string;
  age_group_code: number;
  age_group: string;
  unique_patients_name_year: number;
};

export async function aggregateUzisInsulins(filePaths: string | string[]): Promise<{
  rowsScanned: number;
  insulinRowsMatched: number;
  insulinRowsWithDiagnosis: number;
  maxQuarterByYear: Record<number, number>;
  e10ByName: InsulinE10Row[];
  allByAtcAge: InsulinAgeRow[];
  byProductAge: InsulinProductAgeRow[];
}> {
  const paths = Array.isArray(filePaths) ? filePaths : [filePaths];
  const maxQuarterByYear = new Map<number, number>();
  const e10Map = new Map<string, InsulinE10Row>();
  const atcAgeMap = new Map<string, InsulinAgeRow>();
  const productAgeMap = new Map<string, InsulinProductAgeRow>();

  let rowsScanned = 0;
  let insulinRowsMatched = 0;
  let insulinRowsWithDiagnosis = 0;

  const requiredInsulinHeaders: readonly HeaderRequirement[] = [
    "rok",
    "ctvrtleti",
    "atc",
    "nazev",
    "vek",
    "doklad",
    "diagnoza",
    "rok_nazev_vek",
    "rok_atc_vek",
    "rok_nazev_doklad_diagnoza",
    "rok_atc_doklad_diagnoza",
  ];

  for (const filePath of paths) {
    rowsScanned += await streamCsvRows(
      filePath,
      (row, h) => {
        const atc = strAt(row, h.get("atc")).toUpperCase();
        if (!isT1dMedicineAtc(atc)) return;

        const year = intAt(row, h.get("rok"));
        const quarter = intAt(row, h.get("ctvrtleti"));
        if (year < 2000) return;

        const diag = strAt(row, h.get("diagnoza")).toUpperCase();
        insulinRowsMatched += 1;
        if (isValidIcd10(diag)) insulinRowsWithDiagnosis += 1;

        const prevMaxQ = maxQuarterByYear.get(year) ?? 0;
        if (quarter > prevMaxQ) maxQuarterByYear.set(year, quarter);

        const group = classifyInsulinAtc(atc);
        const substanceName = insulinSubstanceName(atc);

        // View 1: national unique patients per (year, ATC, age_group).
        const ageCode = intAt(row, h.get("vek"));
        const patientsAtcAge = intAt(row, h.get("rok_atc_vek"));
        if (patientsAtcAge > 0) {
          const key = `${year}|${atc}|${ageCode}`;
          const existing = atcAgeMap.get(key);
          if (!existing || patientsAtcAge > existing.unique_patients_atc_year) {
            atcAgeMap.set(key, {
              year,
              max_quarter: quarter,
              provisional: false,
              atc,
              substance_name: substanceName,
              insulin_group: group,
              age_group_code: ageCode,
              age_group: ageGroupLabel(ageCode),
              unique_patients_atc_year: patientsAtcAge,
            });
          }
        }

        // View 1b: national unique patients per (year, ATC, medicine_name, age_group) via `rok_nazev_vek`
        // (avoids the 84.5% missing-diagnosis bias on eRecepts; separates Baqsimi vs. GlucaGen and Fiasp/Lyumjev, #87).
        const prodName = strAt(row, h.get("nazev"));
        const patientsNameAge = intAt(row, h.get("rok_nazev_vek"));
        if (patientsNameAge > 0 && prodName) {
          const pKey = `${year}|${atc}|${prodName}|${ageCode}`;
          const existingP = productAgeMap.get(pKey);
          if (!existingP || patientsNameAge > existingP.unique_patients_name_year) {
            productAgeMap.set(pKey, {
              year,
              max_quarter: quarter,
              provisional: false,
              atc,
              substance_name: substanceName,
              product_class: classifyInsulinProductClass(atc, prodName),
              medicine_name: prodName,
              age_group_code: ageCode,
              age_group: ageGroupLabel(ageCode),
              unique_patients_name_year: patientsNameAge,
            });
          }
        }

        // View 2: explicit E10 unique patients per (year, medicine_name, document_type, icd10).
        if (isE10Diagnosis(diag)) {
          const name = strAt(row, h.get("nazev"));
          const doklad = strAt(row, h.get("doklad"));
          const patientsName = intAt(row, h.get("rok_nazev_doklad_diagnoza"));
          const patientsAtc = intAt(row, h.get("rok_atc_doklad_diagnoza"));
          if (patientsName > 0 && name) {
            const key = `${year}|${atc}|${name}|${doklad}|${diag}`;
            const existing = e10Map.get(key);
            if (!existing || patientsName > existing.unique_patients_name_year) {
              e10Map.set(key, {
                year,
                max_quarter: quarter,
                provisional: false,
                atc,
                substance_name: substanceName,
                insulin_group: group,
                medicine_name: name,
                document_type: doklad,
                icd10: diag,
                unique_patients_name_year: patientsName,
                unique_patients_atc_year: Math.max(
                  patientsAtc,
                  existing?.unique_patients_atc_year ?? 0
                ),
              });
            } else if (patientsAtc > existing.unique_patients_atc_year) {
              existing.unique_patients_atc_year = patientsAtc;
            }
          }
        }
      },
      { requiredHeaders: requiredInsulinHeaders, datasetLabel: "ÚZIS NR-04-80" }
    );
  }

  const maxQObj: Record<number, number> = {};
  for (const [y, q] of maxQuarterByYear) maxQObj[y] = q;

  const finalize = <T extends { year: number; max_quarter: number; provisional: boolean }>(
    list: T[]
  ): T[] =>
    list.map((item) => {
      const mq = maxQuarterByYear.get(item.year) ?? item.max_quarter;
      return { ...item, max_quarter: mq, provisional: mq < 4 };
    });

  return {
    rowsScanned,
    insulinRowsMatched,
    insulinRowsWithDiagnosis,
    maxQuarterByYear: maxQObj,
    e10ByName: finalize([...e10Map.values()]).sort(
      (a, b) => b.year - a.year || b.unique_patients_name_year - a.unique_patients_name_year
    ),
    allByAtcAge: finalize([...atcAgeMap.values()]).sort(
      (a, b) => b.year - a.year || a.atc.localeCompare(b.atc) || a.age_group_code - b.age_group_code
    ),
    byProductAge: finalize([...productAgeMap.values()]).sort(
      (a, b) =>
        b.year - a.year ||
        a.product_class.localeCompare(b.product_class) ||
        a.medicine_name.localeCompare(b.medicine_name) ||
        a.age_group_code - b.age_group_code
    ),
  };
}
