// Streaming aggregator for UZIS reimbursed healthcare procedures by primary diagnosis
// (NR-04-77, 2021-2025), filtered to ICD-10 E10 with official Czech SZV / VZP procedure labels
// (Decree No. 134/1998 Sb. specialty 103 diabetology, specialty 911 nursing, VZP-specific codes
// 13111-13114 and 13117-13119, and routine top-20 laboratory/clinical codes).
import { parseStrictDecimal } from "./money.ts";
import { intAt, SMALL_CELL_THRESHOLD, strAt } from "./regions.ts";
import { DiabetesTypesProcAccumulator, type ProcTypeCounts } from "./uzis-diabetes-types.ts";
import { streamCsvRows } from "./uzis-stream.ts";

/**
 * 29 key diabetes procedure codes (`is_key_diabetology = true`) always retained per year:
 * - 19 diabetology specialty 103 codes (`13021`–`13083`, Decree No. 134/1998 Sb.),
 * - 3 diabetes nursing/podiatry specialty 911 codes (`06130`, `06131`, `06145`),
 * - 7 VZP-specific diabetes codes: HbA1c signal bands (`13111`–`13114`) and AI diabetic
 *   retinopathy screening (`13117`–`13119`; codes `13115`–`13116` do not belong to this set).
 */
export const KEY_DIABETOLOGY_PROCEDURES: Record<string, string> = {
  "13021": "Komplexní vyšetření diabetologem",
  "13022": "Cílené vyšetření diabetologem",
  "13023": "Kontrolní vyšetření diabetologem",
  "13024": "Vyšetření rizika syndromu diabetické nohy",
  "13025": "Transplantace Langerhansových ostrůvků",
  "13026": "Vyhodnocení glykemických profilů z glukometru pomocí počítače",
  "13051": "Cílená edukace diabetika",
  "13053": "Týmová strukturovaná skupinová edukace diabetiků",
  "13055": "Ošetření pacienta se syndromem diabetické nohy lékařem",
  "13065": "Měření transkutánního tlaku kyslíku (TcPO2, na jedné končetině)",
  "13067": "Ošetření a převaz rány s aplikací amniové membrány",
  "13073": "Zhotovení speciálních kontaktních fixací a dlah u syndromu diabetické nohy",
  "13075": "Profesionální kontinuální monitorace pomocí glukózového senzoru",
  "13077": "Opakované kontinuální monitorování glykémie pomocí senzoru",
  "13078": "Implantace podkožního glukózového senzoru",
  "13079": "Explantace podkožního glukózového senzoru",
  "13081": "Optimalizace nastavení inzulinové pumpy",
  "13082": "Vyšetření pacienta s rizikem poruchy rozpoznávání hypoglykémie",
  "13083": "Nastavení bolusového kalkulátoru pro flexibilní dávkování inzulínu",
  "06130": "Ošetření hyperkeratóz a preulcerativních lézí u diabetiků (odb. 911)",
  "06131": "Speciální ošetření diabetické ulcerace (odb. 911)",
  "06145": "Reedukace pacienta s diabetem mellitem a jemu blízkých osob (odb. 911)",
  "13111": "(VZP) Signální výkon pro hodnotu HbA1c nižší než 53 mmol/mol",
  "13112": "(VZP) Signální výkon pro hodnotu HbA1c od 53 do 56 mmol/mol",
  "13113": "(VZP) Signální výkon pro hodnotu HbA1c od 56 do 60 mmol/mol",
  "13114": "(VZP) Signální výkon pro hodnotu HbA1c od 60 mmol/mol",
  "13117": "(VZP) Vyšetření diabetické retinopatie pomocí AI analýzy snímků sítnice – pozitivní",
  "13118": "(VZP) Vyšetření diabetické retinopatie pomocí AI analýzy snímků sítnice – negativní",
  "13119":
    "(VZP) Vyšetření diabetické retinopatie pomocí AI analýzy snímků sítnice – nehodnotitelný",
};

// Official Czech SZV names for frequent routine laboratory/clinical codes appearing in top-20 E10.
// Kept separate from KEY_DIABETOLOGY_PROCEDURES so `is_key_diabetology` stays strictly true only
// for diabetology / diabetes nursing / VZP diabetes screening codes.
export const ROUTINE_PROCEDURE_LABELS: Record<string, string> = {
  "01445": "Stanovení glykovaného hemoglobinu (HbA1c) v ordinaci (POCT)",
  "09119": "Odběr krve ze žíly u dospělého nebo dítěte nad 10 let",
  "09511": "Minimální kontakt lékaře s pacientem",
  "09543": "Signální výkon klinického vyšetření",
  "81337": "ALT (alaninaminotransferáza v séru)",
  "81357": "AST (aspartátaminotransferáza v séru)",
  "81393": "Draslík (stanovení v séru / moči)",
  "81435": "GMT (gamaglutamyltransferáza v séru)",
  "81439": "Glukóza kvantitativní stanovení",
  "81449": "Glykovaný hemoglobin (HbA1c)",
  "81471": "Cholesterol celkový",
  "81473": "Cholesterol HDL",
  "81499": "Kreatinin (v séru nebo moči)",
  "81523": "Kyselina močová (v séru nebo moči)",
  "81527": "Cholesterol LDL",
  "81593": "Sodík (stanovení v séru / moči)",
  "81611": "Triacylglyceroly",
  "81621": "Urea (močovina v séru nebo moči)",
  "81675": "UACR (poměr albumin/kreatinin v moči)",
  "93195": "Tyreotropin (TSH)",
  "97111": "Separace séra nebo plazmy (laboratorní zpracování)",
};

export type ProcedureE10Row = {
  year: number;
  procedure_code: string;
  procedure_label: string;
  is_key_diabetology: boolean;
  suppression_flag: "none" | "primary";
  total_points: number | null;
  total_czk: number | null;
  quantity: number | null;
  unique_patients: number | null;
  contacts: number | null;
};

// Rare procedures (an islet transplant, an implanted sensor) reach 1-4 people a year, and such
// a count next to a news story can point at a person. ÚZIS publishes them, but this dataset
// hides every count of a row below the shared small-cell threshold: quantity, contacts and
// points would give the same number back.
export function suppressSmallProcedure(row: ProcedureE10Row): ProcedureE10Row {
  const n = row.unique_patients;
  if (n === null || n <= 0 || n >= SMALL_CELL_THRESHOLD) return row;
  return {
    ...row,
    suppression_flag: "primary",
    total_points: null,
    total_czk: null,
    quantity: null,
    unique_patients: null,
    contacts: null,
  };
}

/**
 * Streams UZIS NR-04-77 and builds `t1d-procedures-e10` under primary diagnosis `E10`.
 * Selection rule per year: keep every row matching (1) `KEY_DIABETOLOGY_PROCEDURES` (29 codes,
 * `is_key_diabetology = true`), (2) the top 20 procedures by `unique_patients` in that year
 * (key procedures count toward the top 20), or (3) `ALWAYS_RETAIN_ROUTINE_CODES` (`81675`,
 * `81449`, `09543`, `01445`; `is_key_diabetology = false`) for longitudinal continuity.
 */
export async function aggregateUzisProcedures(filePath: string): Promise<{
  rowsScanned: number;
  e10RowsMatched: number;
  years: number[];
  rows: ProcedureE10Row[];
  diabetesTypesMap: ReadonlyMap<string, ProcTypeCounts>;
  diabetesTypesYears: number[];
}> {
  const byYear = new Map<number, ProcedureE10Row[]>();
  const typesAcc = new DiabetesTypesProcAccumulator();
  let e10RowsMatched = 0;

  const rowsScanned = await streamCsvRows(
    filePath,
    (row, h) => {
      const diag = strAt(row, h.get("diagnoza")).toUpperCase();
      const year = intAt(row, h.get("rok"));
      const code = strAt(row, h.get("kod"));
      if (year < 2000 || !code) return;

      typesAcc.add(year, diag, code, intAt(row, h.get("pocet_pacientu")));
      if (diag !== "E10") return;

      e10RowsMatched += 1;
      const isKey = Object.prototype.hasOwnProperty.call(KEY_DIABETOLOGY_PROCEDURES, code);
      const rawKc = strAt(row, h.get("kc") ?? h.get("suma_kc"));
      // #233: strict parse, "12abc" must stop the build instead of reading as 12.
      const parsedKc = rawKc !== "" ? parseStrictDecimal(rawKc, "ÚZIS NR-04-77 kc") : Number.NaN;
      const entry: ProcedureE10Row = {
        year,
        procedure_code: code,
        procedure_label:
          KEY_DIABETOLOGY_PROCEDURES[code] ?? ROUTINE_PROCEDURE_LABELS[code] ?? `Výkon ${code}`,
        is_key_diabetology: isKey,
        suppression_flag: "none",
        total_points: Math.round(
          parseStrictDecimal(strAt(row, h.get("body") ?? h.get("suma_body")), "ÚZIS NR-04-77 body")
        ),
        total_czk: Number.isFinite(parsedKc) ? Math.round(parsedKc) : null,
        quantity: Math.round(
          parseStrictDecimal(strAt(row, h.get("mnozstvi")), "ÚZIS NR-04-77 mnozstvi")
        ),
        unique_patients: intAt(row, h.get("pocet_pacientu")),
        contacts: intAt(row, h.get("pocet_kontaktu")),
      };

      const list = byYear.get(year) ?? [];
      list.push(entry);
      byYear.set(year, list);
    },
    {
      requiredHeaders: [
        "rok",
        "kod",
        "diagnoza",
        ["body", "suma_body"],
        ["kc", "suma_kc"],
        "mnozstvi",
        "pocet_pacientu",
        "pocet_kontaktu",
      ],
      datasetLabel: "ÚZIS NR-04-77",
    }
  );

  // Always retain core longitudinal clinical screening codes even when they rank #21+ in a year
  // (e.g. UACR 81675 in 2021-2024), while preserving `is_key_diabetology: false`.
  const ALWAYS_RETAIN_ROUTINE_CODES = new Set(["81675", "81449", "09543", "01445"]);
  const kept: ProcedureE10Row[] = [];
  for (const [, list] of [...byYear.entries()].sort((a, b) => b[0] - a[0])) {
    const sorted = [...list].sort((a, b) => (b.unique_patients ?? 0) - (a.unique_patients ?? 0));
    const topCodes = new Set(sorted.slice(0, 20).map((r) => r.procedure_code));
    for (const r of sorted) {
      if (
        r.is_key_diabetology ||
        topCodes.has(r.procedure_code) ||
        ALWAYS_RETAIN_ROUTINE_CODES.has(r.procedure_code)
      ) {
        kept.push(suppressSmallProcedure(r));
      }
    }
  }

  return {
    rowsScanned,
    e10RowsMatched,
    years: [...byYear.keys()].sort((a, b) => a - b),
    rows: kept,
    diabetesTypesMap: typesAcc.getMap(),
    diabetesTypesYears: typesAcc.getYears(),
  };
}
