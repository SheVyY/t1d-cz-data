// Finds the closest care sites when an area has none of its own. A straight line is enough to name
// the right towns; travel times are not in the data.

type Site = Record<string, unknown>;

const EARTH_RADIUS_KM = 6371;
const radians = (degrees: number): number => (degrees * Math.PI) / 180;

function place(site: Site): { lat: number; lon: number } | null {
  const { lat, lon } = site;
  return typeof lat === "number" && typeof lon === "number" ? { lat, lon } : null;
}

const mean = (values: readonly number[]): number =>
  values.reduce((sum, value) => sum + value, 0) / values.length;

/** Three closest sites to the middle of the area, which is the average place of its own sites. */
export function nearestSites<T extends Site>(
  area: readonly T[],
  wanted: readonly T[],
  count = 3
): Array<{ site: T; km: number }> {
  const places = area.map(place).filter((p) => p !== null);
  if (places.length === 0) return [];
  const middle = { lat: mean(places.map((p) => p.lat)), lon: mean(places.map((p) => p.lon)) };
  return wanted
    .flatMap((site) => {
      const to = place(site);
      if (!to) return [];
      const a =
        Math.sin(radians(to.lat - middle.lat) / 2) ** 2 +
        Math.cos(radians(middle.lat)) *
          Math.cos(radians(to.lat)) *
          Math.sin(radians(to.lon - middle.lon) / 2) ** 2;
      return [{ site, km: Math.round(2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(a))) }];
    })
    .sort((a, b) => a.km - b.km)
    .slice(0, count);
}
