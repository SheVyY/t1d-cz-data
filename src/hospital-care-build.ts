// Loads NR-23-01 (intensive care) and NR-04-09 (length of stay) for the build in one call,
// so scripts/build-dataset.ts stays under its size guard.
import path from "node:path";
import { assertMinimumRows, HospitalStayRowSchema, IntensiveCareRowSchema } from "./contracts.ts";
import { loadOptionalSource } from "./raw-files.ts";
import { aggregateUzisHospitalStay, EMPTY_NR0409_RESULT } from "./uzis-hospital-stay.ts";
import { aggregateUzisIntensiveCare, EMPTY_NR2301_RESULT } from "./uzis-intensive-care.ts";

export type HospitalCareTables = {
  intensiveCare: (typeof EMPTY_NR2301_RESULT)["rows"];
  hospitalStay: (typeof EMPTY_NR0409_RESULT)["rows"];
};

/** Both registers count the same ICU days: NR-04-09 sum_OD_JIP equals NR-23-01 OD_ARO_JIP. */
export function assertIcuDaysAgree(tables: HospitalCareTables): void {
  const byYear = new Map(tables.intensiveCare.map((r) => [r.year, r.intensive_days]));
  for (const r of tables.hospitalStay) {
    if (r.hospital_type !== "all") continue;
    const nrip = byYear.get(r.year);
    if (nrip == null || r.icu_days === null) continue;
    if (nrip !== r.icu_days) {
      throw new Error(
        `Dny intenzivní péče se liší mezi NR-23-01 (${nrip}) a NR-04-09 (${r.icu_days}) v roce ${r.year}.`
      );
    }
  }
}

export async function loadHospitalCareTables(rawDir: string): Promise<HospitalCareTables> {
  console.log("[8b/13] Streamuji ÚZIS NR-23-01 a NR-04-09 (intenzivní péče a délka pobytu E10)…");
  const intensive = await loadOptionalSource(
    path.join(rawDir, "uzis-nr-23-01.csv.gz"),
    "NR-23-01",
    aggregateUzisIntensiveCare,
    EMPTY_NR2301_RESULT
  );
  const stay = await loadOptionalSource(
    path.join(rawDir, "uzis-nr-04-09.csv.gz"),
    "NR-04-09",
    aggregateUzisHospitalStay,
    EMPTY_NR0409_RESULT
  );
  if (intensive.rowsScanned > 0) {
    assertMinimumRows(intensive.rows.length, 10, "ÚZIS NR-23-01");
    for (const r of intensive.rows) IntensiveCareRowSchema.parse(r);
  }
  if (stay.rowsScanned > 0) {
    assertMinimumRows(stay.rows.length, 30, "ÚZIS NR-04-09");
    for (const r of stay.rows) HospitalStayRowSchema.parse(r);
  }
  const tables = { intensiveCare: intensive.rows, hospitalStay: stay.rows };
  assertIcuDaysAgree(tables);
  console.log(
    `  ok (${intensive.rowsScanned.toLocaleString("cs-CZ")} + ${stay.rowsScanned.toLocaleString("cs-CZ")} řádků)`
  );
  return tables;
}
