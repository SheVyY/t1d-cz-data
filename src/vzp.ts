// Parses the official VZP CR Medical Devices Catalogue (PZT Poukaz, Group 05 - Diabetes),
// builds full-catalogue name lookup for non-Group-05 E10 vouchers, and discovers the latest
// monthly `pzt*p.xlsx` download link from vzp.cz.
import { access } from "node:fs/promises";
import path from "node:path";
import { readSheet } from "read-excel-file/node";
import {
  classifyDiabetesDevice,
  isNaturalPersonSupplier,
  normalizeText,
  normalizeVzpCode,
  vzpManufacturerName,
  type DeviceCategory,
} from "./classify.ts";
import { czkToHellers, unitPriceCzk } from "./money.ts";
import { archiveFiles } from "./source-family.ts";
import { assertAllowedUrl } from "./safe-fetch.ts";
import { compareCodeUnits } from "./text-format.ts";

export type VzpDeviceRow = {
  vzp_code: string;
  group_code: string;
  reimbursement_group: string;
  name: string;
  supplement: string;
  manufacturer: string;
  manufacturer_name: string;
  distributor: string;
  prescription_limit: string;
  prescription_limit_tier2: string;
  approval_flag: string;
  unit: string;
  pack_size: number | null;
  pack_type: string;
  max_price_czk: number | null;
  reimbursement_czk: number | null;
  reimbursement_tier2_czk: number | null;
  max_copay_czk: number | null;
  unit_reimbursement_czk: number | null;
  unit_max_copay_czk: number | null;
  quantity_limit: number | null;
  period_months: number | null;
  effective_date: string;
  previous_code: string;
  annual_uhs_limit_czk: number | null;
  category: DeviceCategory;
};

// Official 2026 Czech shared annual reimbursement limits for CGM/FGM UHS groups under
// Act No. 288/2025 Sb. (Annex Table 1), unified to 12% VAT-inclusive CZK:
// - 05.02.04.02: 32,530.21 CZK excl. VAT = 36,433.84 CZK incl. 12% VAT (shared sensors + receiver)
// - 05.02.05.01: 47,450.00 CZK excl. VAT = 53,144.00 CZK incl. 12% VAT for standard DM1 (incl. DM1
//   children/pregnant) and post-transplant/pancreatectomy indications (rows 7-10); rows 11-14 (escalation
//   from limited CGM/FGM, non-DM1 children/pregnant, DM2 adults per VZP PZT_1143) carry 34,785.57 CZK excl. VAT = 38,959.84 CZK incl. VAT.
// Signal approval codes (cgm_signal_code, 0 CZK) do not consume the financial cap -> null.
export function annualUhsLimitCzk(uhs: string, category?: DeviceCategory): number | null {
  if (category === "cgm_signal_code") return null;
  const u = uhs.trim();
  if (u === "05.02.04.02") return 36433.84;
  if (u === "05.02.05.01") return 53144;
  return null;
}

export type VzpLookupEntry = VzpDeviceRow & {
  active_in_current_vzp: boolean;
};

export type VzpBasicNameEntry = {
  name: string;
  manufacturer: string;
  group_code: string;
};

export function extractVzpVersion(url: string): number | null {
  const match = url.match(/pzt(\d+)p\.xlsx/i);
  return match ? Number(match[1]) : null;
}

// Finds all allowlisted `pzt<version>p.xlsx` links on a VZP page sorted newest-first
// (supports absolute, protocol-relative, and relative hrefs resolved against `baseUrl`).
export function extractVzpXlsxUrls(
  html: string,
  baseUrl = "https://www.vzp.cz/"
): { version: number; url: string }[] {
  const byVersion = new Map<number, string>();
  const candidates: string[] = [];

  for (const m of html.matchAll(
    /href\s*=\s*(?:"([^"]*pzt\d+p\.xlsx(?=[?#"]|$)[^"]*)"|'([^']*pzt\d+p\.xlsx(?=[?#']|$)[^']*)'|([^\s"'<>]*pzt\d+p\.xlsx(?=[?#\s"'<>]|$)))/gi
  )) {
    const raw = (m[1] ?? m[2] ?? m[3] ?? "").replaceAll("&amp;", "&").trim();
    if (raw) candidates.push(raw);
  }
  for (const m of html.matchAll(/(?:https?:)?\/\/[^\s"'<>]*pzt\d+p\.xlsx(?=[?#\s"'<>]|$)/gi)) {
    candidates.push(m[0].replaceAll("&amp;", "&"));
  }

  for (const raw of candidates) {
    let resolved: string;
    try {
      resolved = new URL(raw, baseUrl).toString();
      assertAllowedUrl(resolved);
    } catch {
      continue;
    }
    const version = extractVzpVersion(resolved);
    if (version !== null && !byVersion.has(version)) {
      byVersion.set(version, resolved);
    }
  }
  return [...byVersion.entries()]
    .map(([version, url]) => ({ version, url }))
    .sort((a, b) => b.version - a.version);
}

// Finds the newest allowlisted `pzt<version>p.xlsx` link on the official VZP ZP page.
export function extractLatestVzpXlsxUrl(
  html: string,
  baseUrl = "https://www.vzp.cz/"
): string | null {
  return extractVzpXlsxUrls(html, baseUrl)[0]?.url ?? null;
}

// Finds the newest archived allowlisted `pzt<version>p.xlsx` strictly older than `currentVersion`.
export function extractPreviousVzpXlsxUrl(
  html: string,
  currentVersion: number,
  baseUrl = "https://www.vzp.cz/"
): string | null {
  return (
    extractVzpXlsxUrls(html, baseUrl).find((entry) => entry.version < currentVersion)?.url ?? null
  );
}

/**
 * Resolves the latest VZP PZT XLSX URL from the official index HTML and enforces monotonic
 * versioning: fails loudly when no valid link is found or when the discovered version would
 * downgrade below the pinned/known version (#140).
 */
export function resolveVzpLatestUrl(opts: {
  html: string;
  indexUrl: string;
  pinnedUrl: string;
  knownVersion?: number | null;
}): { url: string; version: number } {
  const discovered = extractLatestVzpXlsxUrl(opts.html, opts.indexUrl);
  if (!discovered) {
    throw new Error(
      `Na stránce VZP (${opts.indexUrl}) nebyl nalezen žádný platný odkaz na pzt<verze>p.xlsx.`
    );
  }
  const version = extractVzpVersion(discovered);
  if (version === null) {
    throw new Error(`Nelze určit číslo verze z nalezené adresy VZP: ${discovered}`);
  }
  const pinnedVersion = extractVzpVersion(opts.pinnedUrl) ?? 0;
  const minAllowed = Math.max(pinnedVersion, opts.knownVersion ?? 0);
  if (minAllowed > 0 && version < minAllowed) {
    throw new Error(
      `Odmítnut downgrade číselníku VZP: nalezena verze ${version} (${discovered}), ale známá/připnutá verze je ${minAllowed}.`
    );
  }
  return { url: discovered, version };
}

// Builds a unified VZP Group 05 lookup map: current catalogue takes precedence
// (`active_in_current_vzp: true`), while older catalogues backfill retired codes
// (`active_in_current_vzp: false`) in newest-first order.
export function buildHistoricalVzpLookup(
  current: readonly VzpDeviceRow[],
  historicalLayers: readonly (readonly VzpDeviceRow[])[]
): {
  lookup: Map<string, VzpLookupEntry>;
  historicalFallbackCount: number;
} {
  const lookup = new Map<string, VzpLookupEntry>();
  for (const row of current) {
    lookup.set(row.vzp_code, { ...row, active_in_current_vzp: true });
  }
  let historicalFallbackCount = 0;
  for (const layer of historicalLayers) {
    for (const row of layer) {
      if (lookup.has(row.vzp_code)) continue;
      lookup.set(row.vzp_code, { ...row, active_in_current_vzp: false });
      historicalFallbackCount += 1;
    }
  }
  return { lookup, historicalFallbackCount };
}

function toNum(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string") {
    const cleaned = v.replace(/\s+/g, "").replace(",", ".");
    if (!cleaned) return null;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function toPositiveInt(v: unknown): number | null {
  const n = toNum(v);
  if (n === null || n <= 0) return null;
  return Math.round(n);
}

function toStr(v: unknown): string {
  if (v === null || v === undefined) return "";
  return String(v).replaceAll("\u00a0", " ").replace(/\s+/g, " ").trim();
}

function parseVzpDate(raw: unknown): string {
  if (raw instanceof Date && Number.isFinite(raw.getTime())) {
    return raw.toISOString().slice(0, 10);
  }
  const s = toStr(raw);
  const digits = /^\d{7,8}$/.test(s) ? s.padStart(8, "0") : s;
  const m = digits.match(/^(\d{2})(\d{2})(\d{4})$/);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  return s;
}

function parsePredecessorCode(raw: unknown): string {
  const code = normalizeVzpCode(raw as string | number | null);
  return code && code !== "0000000" ? code : "";
}

/** Normalizes comma-separated VZP specialty prescription limits to canonical sorted order (e.g. `DIA, INT, PRL`, #116). */
function normalizePrescriptionLimit(raw: unknown): string {
  const s = toStr(raw);
  if (!s) return "";
  const tokens = [
    ...new Set(
      s
        .split(",")
        .map((t) => t.trim().toUpperCase())
        .filter(Boolean)
    ),
  ].sort();
  return tokens.join(", ");
}

function locateVzpHeader(rows: readonly (readonly unknown[])[]): {
  headerIdx: number;
  headers: string[];
} {
  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    const candidate = rows[i]!.map((c) => normalizeText(toStr(c)));
    if (candidate.some((h) => h === "kod" || h === "kod zp" || h === "kod_zp")) {
      return { headerIdx: i, headers: candidate };
    }
  }
  throw new Error("Could not find VZP header row (expected 'KOD' column).");
}

/**
 * The first day a codebook edition is valid: the newest "platnost od" (`DAT`) in the whole sheet.
 * Why the whole sheet: the file states no edition date, and the diabetes rows alone may not change
 * in an edition (checked on editions 1065, 1086, 1100, 1116, 1151 and 1152, #229).
 */
export function newestVzpValidityDate(rows: readonly (readonly unknown[])[]): string {
  const { headerIdx, headers } = locateVzpHeader(rows);
  const iDat = headers.indexOf("dat");
  if (iDat < 0) throw new Error("VZP XLSX chybí sloupec DAT (platnost od).");
  let newest = "";
  for (const row of rows.slice(headerIdx + 1)) {
    const date = parseVzpDate(row[iDat]);
    if (/^\d{4}-\d{2}-\d{2}$/.test(date) && date > newest) newest = date;
  }
  if (!newest) throw new Error("VZP XLSX nemá ve sloupci DAT žádné platné datum.");
  return newest;
}

/** Reads a codebook file and returns its {@link newestVzpValidityDate}. */
export async function readVzpEditionDate(filePath: string): Promise<string> {
  return newestVzpValidityDate(await readSheet(filePath));
}

export async function parseVzpDiabetesXlsx(filePath: string): Promise<VzpDeviceRow[]> {
  const rows = await readSheet(filePath);
  if (rows.length < 2) return [];

  const { headerIdx, headers } = locateVzpHeader(rows);
  const col = (...names: string[]) => {
    for (const n of names) {
      const idx = headers.indexOf(n);
      if (idx >= 0) return idx;
    }
    return -1;
  };
  const iCode = col("kod", "kod zp", "kod_zp");
  const iPrevCode = col("pkod");
  const iGroup = col("typ", "sk", "skupina", "skup");
  const iUhrSk = col("uhs", "uhrsk", "uhr_sk", "uhradova skupina", "uhradova_skupina");
  const iName = col("naz", "nazev", "obchodni nazev", "nazev zp");
  const iSupp = col("dop", "doplnek", "doplnek nazvu", "specifikace");
  const iMfr = col("vyr", "vyrobce", "ohl", "drzitel");
  const iDist = col("ohl", "drzitel");
  const iOme1 = col("ome1", "ome", "omezeni");
  const iOme2 = col("ome2");
  const iLim1 = col("lim1");
  const iUnit = col("mj", "merna jednotka");
  const iMjd = col("mjd");
  const iTbal = col("tbal");
  const iPrice = col("mfc", "cena", "max cena", "konecna cena", "c_vyrobce");
  const iReimb = col("uhr1", "uhr", "uhrada", "uhrada zp", "uhrada 1");
  const iReimb2 = col("uhr2", "uhrada 2");
  const iUdoks = col("udoks");
  const iUdo = col("udo");
  const iDat = col("dat");

  const missingRequired: string[] = [];
  if (iCode < 0) missingRequired.push("KOD");
  if (iName < 0) missingRequired.push("NAZ");
  if (iGroup < 0) missingRequired.push("TYP/SKUP");
  if (iUhrSk < 0) missingRequired.push("UHS");
  if (iPrice < 0) missingRequired.push("MFC");
  if (iReimb < 0) missingRequired.push("UHR1");
  if (iMjd < 0) missingRequired.push("MJD");
  if (iDat < 0) missingRequired.push("DAT");
  if (missingRequired.length > 0) {
    throw new Error(
      `VZP XLSX chybí povinné sloupce [${missingRequired.join(", ")}]. Nalezená záhlaví: ${headers.join(", ")}`
    );
  }

  const out: VzpDeviceRow[] = [];
  for (let r = headerIdx + 1; r < rows.length; r++) {
    const row = rows[r]!;
    const groupRaw = iGroup >= 0 ? toStr(row[iGroup]) : "";
    const uhrSkRaw = iUhrSk >= 0 ? toStr(row[iUhrSk]) : "";
    const isGroup05 =
      groupRaw === "05" ||
      groupRaw === "5" ||
      groupRaw.startsWith("05.") ||
      uhrSkRaw.startsWith("05.");

    if (!isGroup05) continue;

    const code = normalizeVzpCode(row[iCode] as string | number | null);
    const name = toStr(row[iName]);
    if (!code || !name) continue;

    const supplement = iSupp >= 0 ? toStr(row[iSupp]) : "";
    const manufacturer = iMfr >= 0 ? toStr(row[iMfr]) : "";
    const rawDistributor = iDist >= 0 ? toStr(row[iDist]) : "";
    // Replace natural-person supplier names in VZP OHL with their official VYR code so published
    // tables remain strictly free of natural-person names and aligned with DCAT zero-PII (#127).
    const distributor = isNaturalPersonSupplier(rawDistributor) ? manufacturer : rawDistributor;
    const manufacturerName = vzpManufacturerName(manufacturer, distributor);
    const prescriptionLimit = iOme1 >= 0 ? normalizePrescriptionLimit(row[iOme1]) : "";
    const prescriptionLimitTier2 = iOme2 >= 0 ? normalizePrescriptionLimit(row[iOme2]) : "";
    const approvalFlag = iLim1 >= 0 ? toStr(row[iLim1]).toUpperCase() : "";
    const unit = iUnit >= 0 ? toStr(row[iUnit]) : "";
    const packSize = iMjd >= 0 ? toPositiveInt(row[iMjd]) : null;
    const packType = iTbal >= 0 ? toStr(row[iTbal]) : "";
    const maxPrice = iPrice >= 0 ? toNum(row[iPrice]) : null;
    const reimb = iReimb >= 0 ? toNum(row[iReimb]) : null;
    const reimb2Raw = iReimb2 >= 0 ? toNum(row[iReimb2]) : null;
    const reimb2 = reimb2Raw !== null && reimb2Raw > 0 ? reimb2Raw : null;
    const quantityLimit = iUdoks >= 0 ? toPositiveInt(row[iUdoks]) : null;
    const periodMonths = iUdo >= 0 ? toPositiveInt(row[iUdo]) : null;
    const effectiveDate = iDat >= 0 ? parseVzpDate(row[iDat]) : "";
    const previousCode = iPrevCode >= 0 ? parsePredecessorCode(row[iPrevCode]) : "";
    const category = classifyDiabetesDevice(name, uhrSkRaw, supplement);

    // Only compute statutory copay when the item actually carries positive reimbursement
    // (0 CZK signal codes or non-reimbursed replacement entries are not patient copays).
    const maxCopay =
      maxPrice !== null && reimb !== null && reimb > 0
        ? Math.max(0, (czkToHellers(maxPrice) - czkToHellers(reimb)) / 100)
        : null;
    const effectivePack = packSize ?? 1;
    // Unit prices divide integer hellers and round half up once: a copay of 1.45 CZK per pack
    // of 10 is 0.15 CZK per piece, where `toFixed(2)` on the float ratio gave 0.14.
    const unitReimbursement =
      reimb !== null && reimb > 0 ? unitPriceCzk(reimb, effectivePack) : null;
    const unitMaxCopay = maxCopay !== null ? unitPriceCzk(maxCopay, effectivePack) : null;

    out.push({
      vzp_code: code,
      group_code: groupRaw || "05",
      reimbursement_group: uhrSkRaw,
      name,
      supplement,
      manufacturer,
      manufacturer_name: manufacturerName,
      distributor,
      prescription_limit: prescriptionLimit,
      prescription_limit_tier2: prescriptionLimitTier2,
      approval_flag: approvalFlag,
      unit,
      pack_size: packSize,
      pack_type: packType,
      max_price_czk: maxPrice,
      reimbursement_czk: reimb,
      reimbursement_tier2_czk: reimb2,
      max_copay_czk: maxCopay,
      unit_reimbursement_czk: unitReimbursement,
      unit_max_copay_czk: unitMaxCopay,
      quantity_limit: quantityLimit,
      period_months: periodMonths,
      effective_date: effectiveDate,
      previous_code: previousCode,
      annual_uhs_limit_czk: annualUhsLimitCzk(uhrSkRaw, category),
      category,
    });
  }

  if (out.length === 0) {
    throw new Error(
      `VZP XLSX neobsahuje žádné položky úhradové skupiny 05 (${filePath}). Zkontrolujte formát sloupce TYP/UHS.`
    );
  }
  const withUhs = out.filter((r) => r.reimbursement_group.length > 0).length;
  const withPrice = out.filter((r) => r.max_price_czk !== null).length;
  const uhsRatio = withUhs / out.length;
  const priceRatio = withPrice / out.length;
  if (uhsRatio < 0.95) {
    throw new Error(
      `VZP XLSX porušuje kontrakt naplnění UHS: jen ${withUhs}/${out.length} (${(uhsRatio * 100).toFixed(1)} %) řádků má UHS (požadováno >= 95 %).`
    );
  }
  if (priceRatio < 0.95) {
    throw new Error(
      `VZP XLSX porušuje kontrakt naplnění MFC ceny: jen ${withPrice}/${out.length} (${(priceRatio * 100).toFixed(1)} %) řádků má cenu (požadováno >= 95 %).`
    );
  }

  return out;
}

/**
 * Extracts a lightweight code -> {name, manufacturer, group_code} lookup across ALL VZP PZT
 * groups (not only Group 05) so non-Group-05 vouchers billed with ICD-10 E10 in NR-04-82
 * (e.g. `4100037` pump battery replacement, diabetic footwear, swabs) carry official Czech names.
 */
export async function parseVzpAllNamesXlsx(
  filePath: string
): Promise<Map<string, VzpBasicNameEntry>> {
  const rows = await readSheet(filePath);
  const map = new Map<string, VzpBasicNameEntry>();
  if (rows.length < 2) return map;

  const { headerIdx, headers } = locateVzpHeader(rows);
  const col = (...names: string[]) => {
    for (const n of names) {
      const idx = headers.indexOf(n);
      if (idx >= 0) return idx;
    }
    return -1;
  };
  const iCode = col("kod", "kod zp", "kod_zp");
  const iGroup = col("typ", "sk", "skupina", "skup");
  const iName = col("naz", "nazev", "obchodni nazev", "nazev zp");
  const iMfr = col("vyr", "vyrobce");
  const iDist = col("ohl", "drzitel");
  if (iCode < 0 || iName < 0) return map;

  for (let r = headerIdx + 1; r < rows.length; r++) {
    const row = rows[r]!;
    const code = normalizeVzpCode(row[iCode] as string | number | null);
    const name = toStr(row[iName]);
    if (!code || !name || map.has(code)) continue;
    const vyr = iMfr >= 0 ? toStr(row[iMfr]) : "";
    const ohl = iDist >= 0 ? toStr(row[iDist]) : "";
    map.set(code, {
      name,
      manufacturer: vzpManufacturerName(vyr, ohl),
      group_code: iGroup >= 0 ? toStr(row[iGroup]) : "",
    });
  }
  return map;
}

/**
 * Archived VZP catalogue editions, newest first (order decides which edition names a retired code):
 * the previous monthly edition, then yearly snapshots `vzp-pzt-YYYY` found by name, so a new
 * year's snapshot needs only its catalogue entry.
 */
async function historicalVzpFiles(rawDir: string): Promise<string[]> {
  const yearly = await archiveFiles(rawDir, "vzp-pzt");
  return [path.join(rawDir, "vzp-pzt-prev.xlsx"), ...yearly.reverse()];
}

async function fileExists(p: string): Promise<boolean> {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}

/**
 * Loads the current VZP PZT Group 05 catalogue plus any archived editions under `rawDir`,
 * building both the Group 05 historical fallback lookup and the full-catalogue name map.
 * `currentCatalogueCodes` lists the codes of the current edition only: the name map also holds
 * codes that have left the catalogue, so it cannot say which codes are active now.
 */
export async function loadVzpCatalogueWithHistory(rawDir: string): Promise<{
  vzpDevices: VzpDeviceRow[];
  vzpByCode: Map<string, VzpDeviceRow>;
  allVzpNames: Map<string, VzpBasicNameEntry>;
  currentCatalogueCodes: Set<string>;
  historicalFallbackCount: number;
}> {
  const currentPath = path.join(rawDir, "vzp-pzt-poukaz.xlsx");
  const vzpDevices = await parseVzpDiabetesXlsx(currentPath);
  vzpDevices.sort((a, b) => compareCodeUnits(a.vzp_code, b.vzp_code));
  const olderNames: Map<string, VzpBasicNameEntry>[] = [];
  const historicalEditions: VzpDeviceRow[][] = [];
  for (const full of await historicalVzpFiles(rawDir)) {
    if (await fileExists(full)) {
      olderNames.push(await parseVzpAllNamesXlsx(full));
      historicalEditions.push(await parseVzpDiabetesXlsx(full));
    } else {
      historicalEditions.push([]);
    }
  }
  const currentNames = await parseVzpAllNamesXlsx(currentPath);
  const allVzpNames = mergeCatalogueNames(currentNames, olderNames);
  const { lookup: vzpByCode, historicalFallbackCount } = buildHistoricalVzpLookup(
    vzpDevices,
    historicalEditions
  );
  const currentCatalogueCodes = new Set(currentNames.keys());
  return { vzpDevices, vzpByCode, allVzpNames, currentCatalogueCodes, historicalFallbackCount };
}

/**
 * Full-catalogue name lookup across several editions: the current edition wins, then each older
 * edition (newest first) fills in codes that have since left the catalogue. Without the older
 * editions a retired non-Group-05 code vouchered with E10 gets a placeholder instead of its name.
 */
export function mergeCatalogueNames(
  current: ReadonlyMap<string, VzpBasicNameEntry>,
  olderEditionsNewestFirst: ReadonlyArray<ReadonlyMap<string, VzpBasicNameEntry>>
): Map<string, VzpBasicNameEntry> {
  const merged = new Map(current);
  for (const edition of olderEditionsNewestFirst) {
    for (const [code, entry] of edition) {
      if (!merged.has(code)) merged.set(code, entry);
    }
  }
  return merged;
}
