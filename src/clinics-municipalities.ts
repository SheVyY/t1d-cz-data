// Care sites per municipality. Sites under a doctor's own name are never listed one by one
// (GDPR data minimisation), so without this table a reader would think such towns have no care.
// It gives counts only; the name and address stay in the public register itself.

export type MunicipalityClinicSummary = {
  region_code: string;
  district_code: string;
  municipality: string;
  total_sites: number;
  adult_diabetology_sites: number;
  paediatric_diabetology_sites: number;
  listed_sites: number;
  unlisted_sites: number;
};

export type MunicipalitySite = {
  regionCode: string;
  districtCode: string;
  municipality: string;
  adult: boolean;
  paediatric: boolean;
  /** Has its own row in `t1d-clinics-sites`. */
  listed: boolean;
};

/** One row per municipality with at least one site. Names repeat, so the key includes the district. */
export function countByMunicipality(
  sites: readonly MunicipalitySite[]
): MunicipalityClinicSummary[] {
  const rows = new Map<string, MunicipalityClinicSummary>();
  for (const site of sites) {
    const key = `${site.districtCode}|${site.municipality}`;
    const row = rows.get(key) ?? {
      region_code: site.regionCode,
      district_code: site.districtCode,
      municipality: site.municipality,
      total_sites: 0,
      adult_diabetology_sites: 0,
      paediatric_diabetology_sites: 0,
      listed_sites: 0,
      unlisted_sites: 0,
    };
    row.total_sites += 1;
    if (site.adult) row.adult_diabetology_sites += 1;
    if (site.paediatric) row.paediatric_diabetology_sites += 1;
    if (site.listed) row.listed_sites += 1;
    else row.unlisted_sites += 1;
    rows.set(key, row);
  }
  return [...rows.values()].sort(
    (a, b) =>
      a.district_code.localeCompare(b.district_code) ||
      a.municipality.localeCompare(b.municipality, "cs")
  );
}
