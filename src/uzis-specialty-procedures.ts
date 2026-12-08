// Streaming aggregator for UZIS NRHZS `NR-04-78`
// ("Výkony zdravotní péče dle hlavní diagnózy a odbornosti", 2021-2025).
// Breaks down billed procedures with primary ICD-10 diagnosis `E10` across 14 clinically verified
// Czech medical specialties (`103` diabetology, `104` endocrinology, `301` outpatient pediatrics,
// `3F1` inpatient pediatrics, `705` ophthalmology, `801` biochemistry, etc.) without ever summing
// non-additive unique patient counts across procedure codes.
import { parseStrictDecimal } from "./money.ts";
import { assertNoSmallCells } from "./regions.ts";
import { streamCsvRows } from "./uzis-stream.ts";

export type SpecialtyMeta = {
  readonly code: string;
  readonly nameCs: string;
  readonly nameEn: string;
};

/** Officially verified Czech MZCR/VZP specialty codes relevant to ICD-10 `E10` care. */
export const E10_SPECIALTIES: Readonly<Record<string, SpecialtyMeta>> = {
  "103": { code: "103", nameCs: "Diabetologie", nameEn: "Diabetology" },
  "104": { code: "104", nameCs: "Endokrinologie", nameEn: "Endocrinology" },
  "301": {
    code: "301",
    nameCs: "Dětské lékařství (ambulantní)",
    nameEn: "Pediatrics (outpatient)",
  },
  "3F1": {
    code: "3F1",
    nameCs: "Dětské lékařství (lůžková péče)",
    nameEn: "Pediatrics (inpatient/hospital)",
  },
  "705": { code: "705", nameCs: "Oftalmologie (oční)", nameEn: "Ophthalmology" },
  "801": { code: "801", nameCs: "Klinická biochemie", nameEn: "Clinical biochemistry" },
  "818": { code: "818", nameCs: "Hematologická laboratoř", nameEn: "Hematology laboratory" },
  "001": {
    code: "001",
    nameCs: "Všeobecné praktické lékařství",
    nameEn: "General practice (adults)",
  },
  "002": {
    code: "002",
    nameCs: "Praktické lékařství pro děti a dorost",
    nameEn: "General pediatrics (PLDD)",
  },
  "101": { code: "101", nameCs: "Vnitřní lékařství", nameEn: "Internal medicine" },
  "108": { code: "108", nameCs: "Nefrologie", nameEn: "Nephrology" },
  "209": { code: "209", nameCs: "Neurologie", nameEn: "Neurology" },
  "501": { code: "501", nameCs: "Chirurgie", nameEn: "Surgery" },
  "925": { code: "925", nameCs: "Domácí zdravotní péče", nameEn: "Home nursing care" },
};

export type E10ProcedureSpecialtyRow = {
  year: number;
  specialty_code: string;
  specialty_name_cs: string;
  specialty_name_en: string;
  distinct_procedure_codes: number;
  total_quantity: number;
  total_contacts: number;
  total_points: number;
  max_unique_patients_single_code: number;
  top_procedure_code: string;
};

type Acc = {
  codes: Set<string>;
  quantity: number;
  contacts: number;
  points: number;
  maxPatients: number;
  topCode: string;
};

const REQUIRED_NR78_HEADERS = [
  "rok",
  "kod",
  "diagnoza",
  "odbornost",
  "body",
  "kc",
  "mnozstvi",
  "pocet_pacientu",
  "pocet_kontaktu",
] as const;

/**
 * Streams `uzis-nr-04-78.csv.gz` and summarizes primary `E10` procedures by year and verified
 * medical specialty. Keeps `max_unique_patients_single_code` as a strict lower bound (never sums
 * unique patients across distinct procedure codes).
 */
export async function aggregateUzisSpecialtyProcedures(filePath: string): Promise<{
  rowsScanned: number;
  e10RowsMatched: number;
  years: number[];
  rows: E10ProcedureSpecialtyRow[];
}> {
  const byKey = new Map<string, Acc>();
  const yearsSet = new Set<number>();
  let e10RowsMatched = 0;

  const rowsScanned = await streamCsvRows(
    filePath,
    (cols, h) => {
      const diag = (cols[h.get("diagnoza")!] ?? "").trim().toUpperCase();
      if (diag !== "E10") return;

      const year = Number((cols[h.get("rok")!] ?? "").trim());
      if (!Number.isInteger(year) || year < 2010 || year > 2100) return;

      const odb = (cols[h.get("odbornost")!] ?? "").trim().toUpperCase();
      if (!E10_SPECIALTIES[odb]) return;

      const kod = (cols[h.get("kod")!] ?? "").trim();
      // #233: strict cells; a decimal comma used to give NaN and the row was silently skipped.
      const num = (name: string) => parseStrictDecimal(cols[h.get(name)!], `ÚZIS NR-04-78 ${name}`);
      const body = num("body");
      const qty = num("mnozstvi");
      const pat = num("pocet_pacientu");
      const contacts = num("pocet_kontaktu");

      e10RowsMatched += 1;
      yearsSet.add(year);

      const key = `${year}|${odb}`;
      let acc = byKey.get(key);
      if (!acc) {
        acc = {
          codes: new Set(),
          quantity: 0,
          contacts: 0,
          points: 0,
          maxPatients: -1, // #233: first row always sets it, so all-zero keys keep a code
          topCode: "",
        };
        byKey.set(key, acc);
      }

      if (kod) acc.codes.add(kod);
      acc.quantity += qty;
      acc.contacts += contacts;
      acc.points += body;
      if (pat > acc.maxPatients || (pat === acc.maxPatients && kod < acc.topCode)) {
        acc.maxPatients = pat;
        acc.topCode = kod;
      }
    },
    { requiredHeaders: [...REQUIRED_NR78_HEADERS], datasetLabel: "ÚZIS NR-04-78" }
  );

  const years = [...yearsSet].sort((a, b) => a - b);
  const rows: E10ProcedureSpecialtyRow[] = [];

  for (const [key, acc] of byKey.entries()) {
    const [yearStr, odb] = key.split("|") as [string, string];
    const meta = E10_SPECIALTIES[odb]!;
    rows.push({
      year: Number(yearStr),
      specialty_code: meta.code,
      specialty_name_cs: meta.nameCs,
      specialty_name_en: meta.nameEn,
      distinct_procedure_codes: acc.codes.size,
      total_quantity: Math.round(acc.quantity),
      total_contacts: Math.round(acc.contacts),
      total_points: Math.round(acc.points),
      max_unique_patients_single_code: Math.round(acc.maxPatients),
      top_procedure_code: acc.topCode,
    });
  }

  assertNoSmallCells("t1d-procedures-by-specialty", rows, [
    "max_unique_patients_single_code",
    "total_contacts",
  ]);

  rows.sort((a, b) =>
    a.year !== b.year
      ? b.year - a.year
      : b.max_unique_patients_single_code - a.max_unique_patients_single_code ||
        a.specialty_code.localeCompare(b.specialty_code)
  );

  return { rowsScanned, e10RowsMatched, years, rows };
}
