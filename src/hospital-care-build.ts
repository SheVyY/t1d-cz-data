// Loads NR-23-01 (intensive care), NR-04-09 (length of stay) and NR-04-38 (commuting) in one call,
// so scripts/build-dataset.ts stays under its size guard.
import path from "node:path";
import {
  assertMinimumRows,
  HospitalCommutingRowSchema,
  HospitalStayRowSchema,
  IntensiveCareRowSchema,
} from "./contracts.ts";
import { loadOptionalSource } from "./raw-files.ts";
import { aggregateUzisHospitalCommuting, EMPTY_NR0438_RESULT } from "./uzis-hospital-commuting.ts";
import { aggregateUzisHospitalStay, EMPTY_NR0409_RESULT } from "./uzis-hospital-stay.ts";
import { aggregateUzisIntensiveCare, EMPTY_NR2301_RESULT } from "./uzis-intensive-care.ts";

export type HospitalCareTables = {
  intensiveCare: (typeof EMPTY_NR2301_RESULT)["rows"];
  hospitalStay: (typeof EMPTY_NR0409_RESULT)["rows"];
  hospitalCommuting: (typeof EMPTY_NR0438_RESULT)["rows"];
  /** Input rows per source; the names become counters in `provenance.json`. */
  hospitalRowsScanned: Record<string, number>;
};

/** Both registers count the same ICU days: NR-04-09 sum_OD_JIP equals NR-23-01 OD_ARO_JIP. */
export function assertIcuDaysAgree(
  tables: Pick<HospitalCareTables, "intensiveCare" | "hospitalStay">
): void {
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

/** NR-04-09 and NR-04-38 describe the same acute cases, so their yearly totals must be equal. */
export function assertAcuteCasesAgree(
  stay: HospitalCareTables["hospitalStay"],
  casesByYear: ReadonlyMap<number, number>
): void {
  for (const r of stay) {
    const cases = casesByYear.get(r.year);
    if (r.hospital_type !== "all" || r.acute_cases === null || cases === undefined) continue;
    if (cases !== r.acute_cases) {
      throw new Error(
        `Počet akutních případů E10 se v roce ${r.year} liší mezi NR-04-09 (${r.acute_cases}) a NR-04-38 (${cases}).`
      );
    }
  }
}

export async function loadHospitalCareTables(rawDir: string): Promise<HospitalCareTables> {
  console.log(
    "[8b/13] Streamuji ÚZIS NR-23-01, NR-04-09 a NR-04-38 (intenzivní péče, délka pobytu a dojíždění E10)…"
  );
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
  const commuting = await loadOptionalSource(
    path.join(rawDir, "uzis-nr-04-38.csv.gz"),
    "NR-04-38",
    aggregateUzisHospitalCommuting,
    EMPTY_NR0438_RESULT
  );
  if (intensive.rowsScanned > 0) {
    assertMinimumRows(intensive.rows.length, 10, "ÚZIS NR-23-01");
    for (const r of intensive.rows) IntensiveCareRowSchema.parse(r);
  }
  if (stay.rowsScanned > 0) {
    assertMinimumRows(stay.rows.length, 30, "ÚZIS NR-04-09");
    for (const r of stay.rows) HospitalStayRowSchema.parse(r);
  }
  if (commuting.rowsScanned > 0) {
    // One 5-year period has 15 areas in 3 age bands.
    assertMinimumRows(commuting.rows.length, 45, "ÚZIS NR-04-38");
    for (const r of commuting.rows) HospitalCommutingRowSchema.parse(r);
    assertAcuteCasesAgree(stay.rows, commuting.casesByYear);
  }
  const tables = {
    intensiveCare: intensive.rows,
    hospitalStay: stay.rows,
    hospitalCommuting: commuting.rows,
    hospitalRowsScanned: {
      uzisIntensiveCareRowsScanned: intensive.rowsScanned,
      uzisHospitalStayRowsScanned: stay.rowsScanned,
      uzisHospitalCommutingRowsScanned: commuting.rowsScanned,
    },
  };
  assertIcuDaysAgree(tables);
  const scanned = Object.values(tables.hospitalRowsScanned).map((n) => n.toLocaleString("cs-CZ"));
  console.log(`  ok (${scanned.join(" + ")} řádků)`);
  return tables;
}
