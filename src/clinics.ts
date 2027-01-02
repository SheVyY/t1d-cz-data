// Filters Czech diabetology & paediatric diabetology care sites from UZIS NRPZS (NR-01-06)
// and aggregates regional, district, municipality and legal-entity site tables, matching exact specialty tokens
// and excluding non-clinic types (pharmacies, standalone laboratories, spas, psychiatric hospitals, LDN).
import {
  countByMunicipality,
  type MunicipalityClinicSummary,
  type MunicipalitySite,
} from "./clinics-municipalities.ts";
import { normalizeText } from "./classify.ts";
import { CZ_DISTRICTS, districtName } from "./districts.ts";
import { regionName } from "./regions.ts";
import { REVIEWED_CLINICS, RUIAN_POSITIONS } from "./clinics-reviewed.ts";
import { streamCsvRows } from "./uzis-stream.ts";

export type ClinicFacilityKind = "hospital" | "polyclinic" | "practice";

export type ClinicSiteRow = {
  site_id: string;
  name: string;
  facility_type: string;
  facility_kind: ClinicFacilityKind;
  adult: boolean;
  paediatric: boolean;
  region_code: string;
  district_code: string;
  municipality: string;
  street: string | null;
  postcode: string | null;
  lat: number | null;
  lon: number | null;
  phone: string | null;
  web: string | null;
};

export type RegionClinicSummary = {
  region_code: string;
  region_name: string;
  total_sites: number;
  adult_diabetology_sites: number;
  paediatric_diabetology_sites: number;
  both_diabetology_sites: number;
  clinics_per_1000_ndr?: number | null;
};

export type DistrictClinicSummary = {
  region_code: string;
  region_name: string;
  district_code: string;
  district_name: string;
  total_sites: number;
  adult_diabetology_sites: number;
  paediatric_diabetology_sites: number;
  both_diabetology_sites: number;
  has_registered_paediatric_specialty: boolean;
};

/**
 * Ensures every official Czech LAU-1 district belonging to the observed regions is present
 * (including districts with 0 registered paediatric diabetology specialty entries), sorted by
 * region_code then district_code for deterministic 1:1 joins with `t1d-ndr-by-district`.
 */
export function finalizeDistrictClinics(
  counts: ReadonlyMap<string, Omit<DistrictClinicSummary, "has_registered_paediatric_specialty">>,
  observedRegionCodes: ReadonlySet<string>
): DistrictClinicSummary[] {
  const merged = new Map<
    string,
    Omit<DistrictClinicSummary, "has_registered_paediatric_specialty">
  >(counts);
  for (const [distCode, distName] of Object.entries(CZ_DISTRICTS)) {
    if (distCode === "CZ0999") continue;
    const regCode = distCode.slice(0, 5);
    if (!observedRegionCodes.has(regCode)) continue;
    if (!merged.has(distCode)) {
      merged.set(distCode, {
        region_code: regCode,
        region_name: regionName(regCode),
        district_code: distCode,
        district_name: distName,
        total_sites: 0,
        adult_diabetology_sites: 0,
        paediatric_diabetology_sites: 0,
        both_diabetology_sites: 0,
      });
    }
  }
  return [...merged.values()]
    .map((r) => ({
      ...r,
      has_registered_paediatric_specialty: r.paediatric_diabetology_sites > 0,
    }))
    .sort(
      (a, b) =>
        a.region_code.localeCompare(b.region_code) || a.district_code.localeCompare(b.district_code)
    );
}

// Strict allowlist of NRPZS facility kinds (ZZ_druh_nazev, diacritics-stripped) that operate
// actual diabetology clinics (exported as part of the v1.x downstream consumer contract, #107, #109).
// Excludes general practitioners (28), long-term/follow-up hospitals (15), pharmacies, standalone
// labs, spas, psychiatric hospitals, LDN, gynaecology, addiction centres, and children's sanatoria.
export const ALLOWED_FACILITY_TYPES = new Set([
  "samostatna ordinace lekare specialisty",
  "nemocnice",
  "fakultni nemocnice",
  "specializovana nemocnice",
  "poskytovatel amb. sluzeb (nad 5 oboru)",
  "poskytovatel amb. sluzeb (do 5 oboru)",
  "sdruzeni ambulantnich zarizeni",
  "zdravotnicke stredisko",
]);

// Non-diabetology units carrying hospital-wide specialty lists in NRPZS (radiology, labs, blood
// centres, clinical trial sites ResTrial/Synexus/Pratia, aesthetics, dental, urology, ob/gyn).
// Two patterns are narrow on purpose: `lecebn` skips "léčebně preventivní zařízení" (an old name
// for an outpatient polyclinic, not a "léčebna"), and radiology counts only when the name says a
// radiology unit ("radiologická klinika", "oddělení radiologie"), because a hospital site can
// carry "radiologie" as a plain label and still register paediatric diabetology.
// Keep this a one-line regex literal with no "|" inside a group: the website reads the rule from
// this source line and splits it on "|" to compare it with its own copy.
export const NOT_A_CLINIC_HARD =
  /krevn|transfuz|lazn|lecebn(?!e[ -]preventivn)|\bldn\b|nasledn|hospic|dialyz|laborato|odberov|rehabilit|pedikur|psychiatr|radiologick|oddeleni radiolog|klinika radiolog|ustav radiolog|centrum radiolog|pracoviste radiolog|gynekolog|porodn|soudn|ulbld|\blps\b|pohotovost|nefro|affidea|restrial|zobrazov|synlab|aeskulab|spadia|unilabs|citolab|medila|imalab|krasy|estet|kosmet|-dent\b|\bdent\b|stomat|zubn|andros|urolog|urosant|perfect clinic|plastick|synexus|pratia/;

/** Maps an NRPZS facility type (`ZZ_druh_nazev`) into a coarse map category (`hospital`, `polyclinic`, `practice`). */
export function classifyClinicFacilityKind(facilityType: string): ClinicFacilityKind {
  const norm = normalizeText(facilityType);
  if (norm.includes("nemocnic")) return "hospital";
  if (norm.includes("samostatna ordinace")) return "practice";
  return "polyclinic";
}

/** Parses NRPZS WKT `POINT(lat lon)` coordinates into finite Czech WGS-84 coordinates (validates CZ bounding box). */
export function parseNrpzsGps(raw: string): { lat: number | null; lon: number | null } {
  const m = raw.trim().match(/^POINT\(\s*([+-]?\d+(?:\.\d+)?)\s+([+-]?\d+(?:\.\d+)?)\s*\)$/i);
  if (!m) return { lat: null, lon: null };
  const lat = Number(m[1]);
  const lon = Number(m[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return { lat: null, lon: null };
  // Czech Republic WGS-84 bounds (48.0..51.5 N, 11.8..19.2 E): fails loudly if upstream flips WKT to POINT(lon lat).
  if (lat < 48.0 || lat > 51.5 || lon < 11.8 || lon > 19.2) {
    throw new Error(
      `ÚZIS NRPZS GPS souřadnice mimo rozsah ČR (možné prohození lat/lon): "${raw.trim()}"`
    );
  }
  return { lat: Number(lat.toFixed(6)), lon: Number(lon.toFixed(6)) };
}

/** Joins NRPZS street name and house/orientation number cleanly. */
export function formatNrpzsStreet(street: string, houseNumber: string): string | null {
  const s = street.trim();
  const h = houseNumber.trim();
  if (s && h) return `${s} ${h}`;
  return s || h || null;
}

/**
 * Classifies one UZIS NRPZS (NR-01-06) site as adult and/or paediatric diabetology.
 * Uses the strict facility-type allowlist + non-clinic name filter (#107) while preserving
 * university hospitals and genuine multi-unit diabetology/podiatry sites.
 * A site in `REVIEWED_CLINICS` skips both filters, never the specialty test.
 */
export function classifyNrpzsSite(
  fieldOfCare: string,
  facilityName: string,
  facilityType = "",
  siteId = ""
): { include: boolean; adult: boolean; paediatric: boolean } {
  const tokens = normalizeText(fieldOfCare)
    .split(/[,;]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  // Match individual specialty tokens strictly so unrelated paediatric specialties
  // (e.g. "detska neurologie" + adult "endokrinologie a diabetologie") are never
  // misclassified as paediatric diabetology.
  const paediatric = tokens.some((t) => t.includes("detsk") && t.includes("diabetolog"));
  const adult = tokens.some((t) => t.includes("diabetolog") && !t.includes("detsk"));
  if (!adult && !paediatric) {
    return { include: false, adult: false, paediatric: false };
  }

  if (REVIEWED_CLINICS.has(siteId)) return { include: true, adult, paediatric };

  const normalizedType = normalizeText(facilityType);
  if (normalizedType && !ALLOWED_FACILITY_TYPES.has(normalizedType)) {
    return { include: false, adult: false, paediatric: false };
  }

  const name = normalizeText(facilityName);
  if (!name || NOT_A_CLINIC_HARD.test(name)) {
    return { include: false, adult: false, paediatric: false };
  }
  // Exclude standalone pharmacies or standalone podiatry unless explicitly a diabetology clinic or hospital outpatient wing.
  if (name.includes("lekarn") && !/odborne?\s+ambulanc/.test(name)) {
    return { include: false, adult: false, paediatric: false };
  }
  if (name.includes("podiatr") && !name.includes("diabet")) {
    return { include: false, adult: false, paediatric: false };
  }
  return { include: true, adult, paediatric };
}

/** Detects Czech academic/medical titles in a care-site name (used to exclude one-person physician s.r.o. under GDPR Schecke). */
export const PERSONAL_PHYSICIAN_TITLE_RE =
  /\b(?:dr|mudr|mddr|mvdr|rndr|phdr|judr|pharmdr|ing|mgr|bc|ph\.?\s*d|csc|drsc|doc|prof)\b/i;

export function hasPersonalPhysicianTitle(name: string): boolean {
  return PERSONAL_PHYSICIAN_TITLE_RE.test(name);
}

/** Strips Czech mobile phone numbers (+420/00420 60x/70x/72x/73x/77x/79x regardless of spacing/separators), retaining institutional landlines only. */
export function sanitizeInstitutionalPhone(raw: string): string | null {
  const cleaned = raw.replace(/\s+/g, " ").trim();
  // Providers fill the register in themselves, so anything but a phone number is dropped.
  if (!/^[+\d ,;/().-]+$/.test(cleaned)) return null;
  // Normalize separators per phone token so spaced/dotted/slashed mobiles ("602 12 34 56", "00420.724.555.666") are always caught.
  const mobileDigitsRe = /^(?:(?:00)?420)?(?:60[1-8]|70[2-5]|72\d|73\d|77\d|79\d)\d{6}$/;
  for (const part of cleaned.split(/[,;/|\n]+/)) {
    const digits = part.replace(/\D/g, "");
    if (mobileDigitsRe.test(digits)) return null;
  }
  const compactDigits = cleaned.replace(/\D/g, "");
  if (mobileDigitsRe.test(compactDigits)) return null;
  if (/(?:^|[^\d])(?:60[1-8]|70[2-5]|72\d|73\d|77\d|79\d)(?:[\s.\-/]*\d){6}(?!\d)/.test(cleaned)) {
    return null;
  }
  return cleaned;
}

/** Normalizes valid institutional web URLs (adds https:// when scheme is absent) and drops personal physician (`mudr`) domains. */
export function sanitizeInstitutionalWeb(raw: string): string | null {
  const candidate = raw.trim();
  if (!/^(https?:\/\/)?[^\s/$.?#]+\.[^\s]+$/i.test(candidate)) return null;
  if (/mudr/i.test(candidate)) return null;
  const address = /^https?:\/\//i.test(candidate) ? candidate : `https://${candidate}`;
  const url = URL.parse(address);
  // A plain address only: no login part, query or characters that Markdown reads as a link.
  if (!url || url.username || url.password || url.search || url.hash) return null;
  return /^[\w.:/~%-]+$/.test(address) ? address : null;
}

function cellStr(row: string[], idx: number | undefined): string {
  if (idx === undefined || idx < 0) return "";
  return (row[idx] ?? "").replace(/\s+/g, " ").trim();
}

/**
 * Streams UZIS NRPZS (`NR-01-06`) in a single pass and builds:
 * - regional & 77-district totals across all diabetology sites (legal + natural persons), and
 * - `sites` (`t1d-clinics-sites`, #108): individual care sites operated by legal entities & hospitals
 *   (`poskytovatel_osoba_typ = právnická osoba`), keeping natural-person practices in aggregates only
 *   so the open dataset stays strictly free of natural-person names.
 */
export async function aggregateUzisClinics(filePath: string): Promise<{
  rowsScanned: number;
  totalSites: number;
  adultSites: number;
  paediatricSites: number;
  bothSites: number;
  excludedNaturalPersonSites: number;
  byRegion: RegionClinicSummary[];
  byDistrict: DistrictClinicSummary[];
  byMunicipality: MunicipalityClinicSummary[];
  sites: ClinicSiteRow[];
}> {
  const seenSites = new Set<string>();
  const regions = new Map<string, RegionClinicSummary>();
  const districts = new Map<
    string,
    Omit<DistrictClinicSummary, "has_registered_paediatric_specialty">
  >();
  const sites: ClinicSiteRow[] = [];
  const municipalitySites: MunicipalitySite[] = [];
  let totalSites = 0;
  let adultSites = 0;
  let paediatricSites = 0;
  let bothSites = 0;
  let excludedNaturalPersonSites = 0;

  const rowsScanned = await streamCsvRows(
    filePath,
    (row, h) => {
      const field = cellStr(row, h.get("zz_obor_pece") ?? h.get("oborpece"));
      const name = cellStr(row, h.get("zz_nazev") ?? h.get("nazevzarizeni"));
      const facilityType = cellStr(row, h.get("zz_druh_nazev") ?? h.get("druhzarizeni"));
      const placeId = cellStr(row, h.get("zz_misto_poskytovani_id") ?? h.get("mistoposkytovaniid"));
      const check = classifyNrpzsSite(field, name, facilityType, placeId);
      if (!check.include) return;
      if (!facilityType) {
        throw new Error(
          `ÚZIS NRPZS NR-01-06: zahrnuté diabetologické pracoviště "${name}" má prázdný druh zařízení (ZZ_druh_nazev).`
        );
      }

      const siteId =
        placeId ||
        `${cellStr(row, h.get("zz_kod") ?? h.get("icz"))}|${name}|${cellStr(row, h.get("zz_obec") ?? h.get("obec"))}`;
      if (seenSites.has(siteId)) return;
      seenSites.add(siteId);

      const regionCode = cellStr(row, h.get("zz_kraj_kod") ?? h.get("krajcode")) || "NEUVEDENO";
      const regName = cellStr(row, h.get("zz_kraj_nazev") ?? h.get("kraj")) || "Neuvedeno";
      const entry = regions.get(regionCode) ?? {
        region_code: regionCode,
        region_name: regName,
        total_sites: 0,
        adult_diabetology_sites: 0,
        paediatric_diabetology_sites: 0,
        both_diabetology_sites: 0,
      };

      entry.total_sites += 1;
      totalSites += 1;
      if (check.adult) {
        entry.adult_diabetology_sites += 1;
        adultSites += 1;
      }
      if (check.paediatric) {
        entry.paediatric_diabetology_sites += 1;
        paediatricSites += 1;
      }
      if (check.adult && check.paediatric) {
        entry.both_diabetology_sites += 1;
        bothSites += 1;
      }
      regions.set(regionCode, entry);

      const distCode = cellStr(row, h.get("zz_okres_kod") ?? h.get("okrescode")).toUpperCase();
      if (/^CZ\d{3}[0-9A-Z]$/.test(distCode)) {
        const dEntry = districts.get(distCode) ?? {
          region_code: regionCode,
          region_name: regName,
          district_code: distCode,
          district_name: districtName(distCode),
          total_sites: 0,
          adult_diabetology_sites: 0,
          paediatric_diabetology_sites: 0,
          both_diabetology_sites: 0,
        };
        dEntry.total_sites += 1;
        if (check.adult) dEntry.adult_diabetology_sites += 1;
        if (check.paediatric) dEntry.paediatric_diabetology_sites += 1;
        if (check.adult && check.paediatric) dEntry.both_diabetology_sites += 1;
        districts.set(distCode, dEntry);
      }

      // Publish individual site rows strictly for institutional legal entities & hospitals
      // (`právnická osoba` without personal physician titles in the name, keeping OSVČ and
      // named physician s.r.o. in regional/district aggregates under GDPR data minimization).
      const personType = normalizeText(cellStr(row, h.get("poskytovatel_osoba_typ")));
      const listed = personType === "pravnicka osoba" && !hasPersonalPhysicianTitle(name);
      const districtKnown = /^CZ\d{3}[0-9A-Z]$/.test(distCode);
      const municipality =
        cellStr(row, h.get("zz_obec") ?? h.get("obec")) || districtName(distCode);
      if (districtKnown) {
        municipalitySites.push({
          regionCode,
          districtCode: distCode,
          municipality,
          adult: check.adult,
          paediatric: check.paediatric,
          listed,
        });
      }
      if (!listed) {
        excludedNaturalPersonSites += 1;
        return;
      }
      if (!districtKnown) return;

      const registered = parseNrpzsGps(cellStr(row, h.get("zz_gps")));
      const { lat, lon } =
        registered.lat === null ? (RUIAN_POSITIONS.get(siteId) ?? registered) : registered;
      const street = formatNrpzsStreet(
        cellStr(row, h.get("zz_ulice")),
        cellStr(row, h.get("zz_cislo_domovni_orientacni"))
      );
      const postcodeRaw = cellStr(row, h.get("zz_psc")).replace(/\s+/g, "");
      const phone = sanitizeInstitutionalPhone(cellStr(row, h.get("poskytovatel_telefon")));
      const web = sanitizeInstitutionalWeb(cellStr(row, h.get("poskytovatel_web")));

      sites.push({
        site_id: siteId,
        name,
        facility_type: facilityType,
        facility_kind: classifyClinicFacilityKind(facilityType),
        adult: check.adult,
        paediatric: check.paediatric,
        region_code: regionCode,
        district_code: distCode,
        municipality,
        street,
        postcode: postcodeRaw || null,
        lat,
        lon,
        phone,
        web,
      });
    },
    {
      requiredHeaders: [
        ["zz_obor_pece", "oborpece"],
        ["zz_nazev", "nazevzarizeni"],
        ["zz_druh_nazev", "druhzarizeni"],
        ["zz_kraj_kod", "krajcode"],
        ["zz_kraj_nazev", "kraj"],
        ["zz_okres_kod", "okrescode"],
        ["zz_misto_poskytovani_id", "mistoposkytovaniid"],
        "poskytovatel_osoba_typ",
      ],
      datasetLabel: "ÚZIS NRPZS NR-01-06",
    }
  );

  const byRegion = [...regions.values()].sort((a, b) => b.total_sites - a.total_sites);
  const observedRegions = new Set(byRegion.map((r) => r.region_code));
  const byDistrict = finalizeDistrictClinics(districts, observedRegions);
  sites.sort(
    (a, b) =>
      a.region_code.localeCompare(b.region_code) ||
      a.district_code.localeCompare(b.district_code) ||
      a.site_id.localeCompare(b.site_id)
  );

  return {
    rowsScanned,
    totalSites,
    adultSites,
    paediatricSites,
    bothSites,
    excludedNaturalPersonSites,
    byRegion,
    byDistrict,
    byMunicipality: countByMunicipality(municipalitySites),
    sites,
  };
}
