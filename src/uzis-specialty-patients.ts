// Streaming aggregator for UZIS NRHZS `NR-04-79`
// ("Přehled vykázaných hlavních diagnóz dle odbornosti", 2010-2025 across live + immutable archives).
// Unlike `NR-04-78` (which aggregates per procedure code so unique patients cannot be summed across
// codes), `NR-04-79` is deduplicated upstream by UZIS to exact `(year, specialty_code, icd10_3char)`.
// Patient counts remain strictly non-additive across specialties (one person visits both diabetology
// and ophthalmology in the same year) and all small cells 1..4 are suppressed under `< 5` SDC.
import { parseStrictDecimal } from "./money.ts";
import { assertNoSmallCells } from "./regions.ts";
import { streamCsvRows } from "./uzis-stream.ts";

export const SPECIALTY_GROUPS = [
  "core_diabetes",
  "primary_care",
  "screening_complications",
  "multidisciplinary",
  "inpatient_acute",
  "diagnostics_nursing",
] as const;

export type SpecialtyGroupId = (typeof SPECIALTY_GROUPS)[number];

export const SPECIALTY_GROUP_LABELS_CS: Readonly<Record<SpecialtyGroupId, string>> = {
  core_diabetes: "Diabetologie, endokrinologie, interna a ambulantní pediatrie",
  primary_care: "Primární péče (všeobecní praktici a PLDD)",
  screening_complications: "Screening a léčba orgánových komplikací (oční, cévní, ledviny, nervy)",
  multidisciplinary: "Psychologie, nutriční péče, gynekologie, klinická farmacie a fyzioterapie",
  inpatient_acute: "Urgentní příjem a lůžková oddělení nemocnic",
  diagnostics_nursing: "Laboratorní a zobrazovací diagnostika a ošetřovatelská péče",
};

export type PatientSpecialtyMeta = {
  readonly code: string;
  readonly nameCs: string;
  readonly nameEn: string;
  readonly group: SpecialtyGroupId;
};

/**
 * 30 clinically relevant Czech specialty codes verified against VZP `ODBORN` and `VYKONY`
 * (Decree No. 134/1998 Sb.). Covers all 14 specialties from `t1d-procedures-by-specialty` plus
 * vascular, cardiology, gynecology, clinical psychology (`901`), nutrition therapy (`916`),
 * clinical pharmacy (`006`), emergency departments (`719`), and inpatient ward types.
 */
export const E10_PATIENT_SPECIALTIES: Readonly<Record<string, PatientSpecialtyMeta>> = {
  // 1. Core diabetes, endocrinology, internal medicine & outpatient pediatrics
  "103": {
    code: "103",
    nameCs: "Diabetologie",
    nameEn: "Diabetology",
    group: "core_diabetes",
  },
  "101": {
    code: "101",
    nameCs: "Vnitřní lékařství",
    nameEn: "Internal medicine",
    group: "core_diabetes",
  },
  "301": {
    code: "301",
    nameCs: "Dětské lékařství (ambulantní)",
    nameEn: "Pediatrics (outpatient)",
    group: "core_diabetes",
  },
  "104": {
    code: "104",
    nameCs: "Endokrinologie",
    nameEn: "Endocrinology",
    group: "core_diabetes",
  },

  // 2. Primary care
  "001": {
    code: "001",
    nameCs: "Všeobecné praktické lékařství",
    nameEn: "General practice (adults)",
    group: "primary_care",
  },
  "002": {
    code: "002",
    nameCs: "Praktické lékařství pro děti a dorost",
    nameEn: "General pediatrics (PLDD)",
    group: "primary_care",
  },

  // 3. Organ-complication screening & specialist management
  "705": {
    code: "705",
    nameCs: "Oftalmologie (oční)",
    nameEn: "Ophthalmology",
    group: "screening_complications",
  },
  "501": {
    code: "501",
    nameCs: "Chirurgie",
    nameEn: "Surgery",
    group: "screening_complications",
  },
  "209": {
    code: "209",
    nameCs: "Neurologie",
    nameEn: "Neurology",
    group: "screening_complications",
  },
  "102": {
    code: "102",
    nameCs: "Angiologie",
    nameEn: "Angiology",
    group: "screening_complications",
  },
  "108": {
    code: "108",
    nameCs: "Nefrologie",
    nameEn: "Nephrology",
    group: "screening_complications",
  },
  "107": {
    code: "107",
    nameCs: "Kardiologie",
    nameEn: "Cardiology",
    group: "screening_complications",
  },
  "504": {
    code: "504",
    nameCs: "Cévní chirurgie",
    nameEn: "Vascular surgery",
    group: "screening_complications",
  },

  // 4. Multidisciplinary care (clinical pharmacy, nutrition, gynecology, physiotherapy, psychology)
  "006": {
    code: "006",
    nameCs: "Klinická farmacie",
    nameEn: "Clinical pharmacy",
    group: "multidisciplinary",
  },
  "916": {
    code: "916",
    nameCs: "Nutriční terapeut",
    nameEn: "Dietitian (nutrition therapy)",
    group: "multidisciplinary",
  },
  "603": {
    code: "603",
    nameCs: "Gynekologie a porodnictví",
    nameEn: "Gynecology and obstetrics",
    group: "multidisciplinary",
  },
  "902": {
    code: "902",
    nameCs: "Fyzioterapie",
    nameEn: "Physiotherapy",
    group: "multidisciplinary",
  },
  "901": {
    code: "901",
    nameCs: "Klinická psychologie",
    nameEn: "Clinical psychology",
    group: "multidisciplinary",
  },

  // 5. Emergency department & hospital inpatient wards
  "1H1": {
    code: "1H1",
    nameCs: "Vnitřní lékařství (lůžková péče H typu)",
    nameEn: "Internal medicine (inpatient H-type)",
    group: "inpatient_acute",
  },
  "719": {
    code: "719",
    nameCs: "Urgentní příjem",
    nameEn: "Emergency department",
    group: "inpatient_acute",
  },
  "1F1": {
    code: "1F1",
    nameCs: "Vnitřní lékařství (standardní lůžka F typu)",
    nameEn: "Internal medicine (standard inpatient)",
    group: "inpatient_acute",
  },
  "3F1": {
    code: "3F1",
    nameCs: "Dětské lékařství (lůžková péče)",
    nameEn: "Pediatrics (inpatient/hospital)",
    group: "inpatient_acute",
  },
  "3H1": {
    code: "3H1",
    nameCs: "Dětské lékařství (lůžková péče H typu)",
    nameEn: "Pediatrics (inpatient H-type)",
    group: "inpatient_acute",
  },
  "1F3": {
    code: "1F3",
    nameCs: "Diabetologie (standardní lůžka F typu)",
    nameEn: "Diabetology (standard inpatient)",
    group: "inpatient_acute",
  },

  // 6. Laboratory/imaging diagnostics & nursing care
  "801": {
    code: "801",
    nameCs: "Klinická biochemie",
    nameEn: "Clinical biochemistry",
    group: "diagnostics_nursing",
  },
  "925": {
    code: "925",
    nameCs: "Domácí zdravotní péče",
    nameEn: "Home nursing care",
    group: "diagnostics_nursing",
  },
  "809": {
    code: "809",
    nameCs: "Radiodiagnostika",
    nameEn: "Radiology and imaging",
    group: "diagnostics_nursing",
  },
  "913": {
    code: "913",
    nameCs: "Ošetřovatelská péče v sociálních službách",
    nameEn: "Nursing care in social services",
    group: "diagnostics_nursing",
  },
  "818": {
    code: "818",
    nameCs: "Hematologická laboratoř",
    nameEn: "Hematology laboratory",
    group: "diagnostics_nursing",
  },
  "911": {
    code: "911",
    nameCs: "Všeobecná a podiatrická sestra (samostatná odb. 911)",
    nameEn: "General and podiatry nurse (standalone code 911)",
    group: "diagnostics_nursing",
  },
};

export type E10PatientSpecialtyRow = {
  year: number;
  specialty_code: string;
  specialty_name_cs: string;
  specialty_name_en: string;
  specialty_group: SpecialtyGroupId;
  suppression_flag: "none" | "primary";
  unique_patients: number | null;
};

/**
 * Normalizes upstream 1- or 2-digit numeric specialty codes (`"1" -> "001"`, `"2" -> "002"`)
 * from the unquoted `2010-2019` NR-04-79 archive so primary-care series stay continuous.
 */
export function normalizeSpecialtyCode(raw: string): string {
  const trimmed = raw.trim().toUpperCase();
  return /^\d{1,2}$/.test(trimmed) ? trimmed.padStart(3, "0") : trimmed;
}

/**
 * Streams one or more UZIS `NR-04-79` files (supporting both historical `zdg` and live `diagnoza`
 * header aliases), deduplicates overlapping annual snapshots with `Math.max` (never addition),
 * and suppresses small cells `1..4` to `null` under `< 5` SDC.
 */
export async function aggregateUzisSpecialtyPatients(filePaths: readonly string[]): Promise<{
  rowsScanned: number;
  e10RowsMatched: number;
  years: number[];
  suppressedCells: number;
  rows: E10PatientSpecialtyRow[];
}> {
  const byKey = new Map<string, number>();
  const yearsSet = new Set<number>();
  let rowsScanned = 0;
  let e10RowsMatched = 0;

  for (const filePath of filePaths) {
    rowsScanned += await streamCsvRows(
      filePath,
      (cols, h) => {
        const diagIdx = h.get("diagnoza") ?? h.get("zdg");
        const diag = (cols[diagIdx!] ?? "").trim().toUpperCase();
        if (diag !== "E10") return;

        const year = parseStrictDecimal(cols[h.get("rok")!], "ÚZIS NR-04-79 rok");
        if (!Number.isInteger(year) || year < 2010 || year > 2100) return;

        const odb = normalizeSpecialtyCode(cols[h.get("odbornost")!] ?? "");
        if (!E10_PATIENT_SPECIALTIES[odb]) return;

        const pat = parseStrictDecimal(
          cols[h.get("pocet_pacientu")!],
          "ÚZIS NR-04-79 pocet_pacientu"
        );
        if (!Number.isInteger(pat) || pat < 0) {
          throw new Error(`ÚZIS NR-04-79: neplatný počet pacientů (${pat}) pro ${year}/${odb}.`);
        }

        e10RowsMatched += 1;
        yearsSet.add(year);
        const key = `${year}|${odb}`;
        const prev = byKey.get(key);
        // Never sum unique patients across overlapping annual NRHZS files (UZIS methodology sec. 1.3).
        byKey.set(key, prev === undefined ? pat : Math.max(prev, pat));
      },
      {
        requiredHeaders: ["rok", "odbornost", ["diagnoza", "zdg"], "pocet_pacientu"],
        datasetLabel: "ÚZIS NR-04-79",
      }
    );
  }

  const years = [...yearsSet].sort((a, b) => a - b);
  let suppressedCells = 0;
  const rows: E10PatientSpecialtyRow[] = [];

  for (const [key, rawPat] of byKey.entries()) {
    const [yearStr, odb] = key.split("|") as [string, string];
    const meta = E10_PATIENT_SPECIALTIES[odb]!;
    const isSmall = rawPat >= 1 && rawPat <= 4;
    if (isSmall) suppressedCells += 1;
    rows.push({
      year: Number(yearStr),
      specialty_code: meta.code,
      specialty_name_cs: meta.nameCs,
      specialty_name_en: meta.nameEn,
      specialty_group: meta.group,
      suppression_flag: isSmall ? "primary" : "none",
      unique_patients: isSmall ? null : rawPat,
    });
  }

  assertNoSmallCells("t1d-patients-by-specialty", rows, ["unique_patients"]);

  rows.sort((a, b) =>
    a.year !== b.year
      ? b.year - a.year
      : (b.unique_patients ?? -1) - (a.unique_patients ?? -1) ||
        a.specialty_code.localeCompare(b.specialty_code)
  );

  return { rowsScanned, e10RowsMatched, years, suppressedCells, rows };
}
