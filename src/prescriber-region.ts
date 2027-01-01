// Maps a prescribing provider (IČO in NRHZS) to a NUTS-3 region through its care sites in NRPZS
// (NR-01-06). NRHZS carries no prescriber address, so the region is that of the provider's sites:
// one region when all sites lie in it, otherwise the region of the sites registered for the
// prescribing specialty, and "multi" when even those span several regions (never guessed).
// Older registers place providers that have since left, so past months do not change region.
import { normalizeText } from "./classify.ts";
import { CZ_REGIONS } from "./regions.ts";
import { streamCsvRows } from "./uzis-stream.ts";

export const MULTI_REGION = "multi";
export const UNKNOWN_REGION = "unknown";

/** Labels for the two non-geographic prescriber region codes. */
export const PRESCRIBER_REGION_EXTRA_LABELS_CS: Readonly<Record<string, string>> = {
  [MULTI_REGION]: "Poskytovatel s pracovišti ve více krajích",
  [UNKNOWN_REGION]: "Poskytovatel nenalezen v NRPZS",
};

// NRPZS field-of-care tokens for the specialties that prescribe pumps and CGM (MZČR codes).
const SPECIALTY_FIELD_RE: Readonly<Record<string, RegExp>> = {
  "103": /diabetolog/,
  "104": /endokrinolog|diabetolog/,
  "301": /detske lekarstvi|pediatr|detska diabetolog/,
  "101": /vnitrni lekarstvi/,
};

export type ProviderRegionIndex = {
  readonly all: ReadonlyMap<string, ReadonlySet<string>>;
  readonly bySpecialty: ReadonlyMap<string, ReadonlySet<string>>;
};

/** Normalizes an IČO to 8 zero-padded digits ("" when blank). */
export function normalizeIco(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  return digits ? digits.padStart(8, "0") : "";
}

function addTo(map: Map<string, Set<string>>, key: string, value: string): void {
  const set = map.get(key);
  if (set) set.add(value);
  else map.set(key, new Set([value]));
}

/**
 * Indexes the regions of every provider's sites (all, and per specialty) from one or more NRPZS
 * registers, newest first. A provider is read only from the newest register that lists it.
 */
export async function loadProviderRegions(
  nrpzsPaths: string | readonly string[]
): Promise<ProviderRegionIndex> {
  const all = new Map<string, ReadonlySet<string>>();
  const bySpecialty = new Map<string, ReadonlySet<string>>();
  for (const nrpzsPath of typeof nrpzsPaths === "string" ? [nrpzsPaths] : nrpzsPaths) {
    const register = await readRegister(nrpzsPath, all);
    for (const [ico, regions] of register.all) all.set(ico, regions);
    for (const [key, regions] of register.bySpecialty) bySpecialty.set(key, regions);
  }
  return { all, bySpecialty };
}

/** Streams one NRPZS register, leaving out providers already `known` from a newer one. */
async function readRegister(
  nrpzsPath: string,
  known: ReadonlyMap<string, unknown>
): Promise<ProviderRegionIndex> {
  const all = new Map<string, Set<string>>();
  const bySpecialty = new Map<string, Set<string>>();
  await streamCsvRows(
    nrpzsPath,
    (cols, h) => {
      const ico = normalizeIco(cols[h.get("poskytovatel_ico")!] ?? "");
      const region = (cols[h.get("zz_kraj_kod")!] ?? "").trim().toUpperCase();
      if (!ico || known.has(ico) || !CZ_REGIONS[region] || region === "CZ099") return;
      addTo(all, ico, region);
      const field = normalizeText(cols[h.get("zz_obor_pece")!] ?? "");
      for (const [specialty, re] of Object.entries(SPECIALTY_FIELD_RE)) {
        if (re.test(field)) addTo(bySpecialty, `${ico}|${specialty}`, region);
      }
    },
    {
      requiredHeaders: ["poskytovatel_ico", "zz_kraj_kod", "zz_obor_pece"],
      datasetLabel: "ÚZIS NRPZS NR-01-06",
    }
  );
  return { all, bySpecialty };
}

/**
 * Resolves the prescriber region for one NRHZS row: a single-region provider gets its region;
 * a multi-region provider gets the region of its sites registered for the row's specialty when
 * those lie in one region; otherwise `multi`. Providers missing from every register get
 * `unknown`.
 */
export function resolvePrescriberRegion(
  index: ProviderRegionIndex,
  ico: string,
  specialty: string
): string {
  const regions = index.all.get(ico);
  if (!regions || regions.size === 0) return UNKNOWN_REGION;
  if (regions.size === 1) return [...regions][0]!;
  const bySpec = index.bySpecialty.get(`${ico}|${specialty}`);
  if (bySpec && bySpec.size === 1) return [...bySpec][0]!;
  return MULTI_REGION;
}
