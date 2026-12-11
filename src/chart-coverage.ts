// Every dataset in data/datapackage.json either feeds a chart or sits in the catalog's
// "withoutChart" list with a reason, so a new dataset cannot stay without a chart by accident.
// Pure function: the caller reads the package and the specs, this only compares the lists.
import path from "node:path";

export interface PackageResource {
  name: string;
  /** Relative to data/, as in datapackage.json. */
  path: string;
}

export interface ChartCoverage {
  /** Datasets no chart loads and the catalog does not list. */
  missing: string[];
  /** Listed as without a chart, but a chart already loads them. */
  stale: string[];
  /** Listed, but not a dataset in the package. */
  unknown: string[];
}

/**
 * `specUrls` are the URLs the chart specs load, relative to visualizations/
 * (for example `../data/processed/x.csv`); `listed` are the catalog's withoutChart names.
 */
export function chartCoverage(
  resources: readonly PackageResource[],
  specUrls: Iterable<string>,
  listed: readonly string[]
): ChartCoverage {
  const loaded = new Set(
    [...specUrls].map((url) => path.posix.normalize(path.posix.join("visualizations", url)))
  );
  const charted = new Set(
    resources.filter((r) => loaded.has(path.posix.join("data", r.path))).map((r) => r.name)
  );
  const names = new Set(resources.map((r) => r.name));
  const listedSet = new Set(listed);
  return {
    missing: [...names].filter((n) => !charted.has(n) && !listedSet.has(n)).sort(),
    stale: listed.filter((n) => charted.has(n)).sort(),
    unknown: listed.filter((n) => !names.has(n)).sort(),
  };
}
