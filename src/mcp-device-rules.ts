// Rules a single price row cannot show: who gets which yearly limit. Sources and row numbers of the
// act are in METHODOLOGY.md, "Sdružené kalendářní limity CGM/FGM" (Act No. 288/2025 Sb., Annex, Table 1).

type RuleRow = {
  category: string;
  reimbursement_group?: unknown;
  prescription_limit?: unknown;
  prescription_limit_tier2?: unknown;
  reimbursement_tier2_czk?: unknown;
};

/** The same meanings as codelists.csv (vzp_prescription_limit); a test compares the two. */
export const PRESCRIBERS: Readonly<Record<string, string>> = {
  DIA: "diabetologist",
  INT: "internal medicine",
  PRL: "general practitioner for adults",
  J4: "paediatric endocrinology and diabetology, or a paediatrician with that qualification",
  ALG: "allergology and clinical immunology",
  HEM: "haematology",
  ONK: "clinical oncology",
  KAR: "cardiology",
};

/** Adds only the rules that concern the returned rows, so a needle search stays short. */
export function deviceRuleCaveats(rows: readonly RuleRow[]): string[] {
  const groups = new Set(rows.map((row) => String(row.reimbursement_group ?? "")));
  const has = (group: string): boolean => groups.has(group);
  const caveats: string[] = [];
  const codes = new Set(
    rows.flatMap((row) =>
      `${row.prescription_limit ?? ""},${row.prescription_limit_tier2 ?? ""}`.split(/[,\s]+/)
    )
  );
  const known = [...codes].filter((code) => Object.hasOwn(PRESCRIBERS, code));
  if (known.length > 0) {
    caveats.push(
      `WHO MAY PRESCRIBE (prescription_limit): ${known.map((code) => `${code} = ${PRESCRIBERS[code]}`).join("; ")}.`
    );
  }
  if (rows.some((row) => row.category === "insulin_pump" && row.reimbursement_tier2_czk)) {
    caveats.push(
      "PATCH PUMPS ARE PAID EVERY YEAR: reimbursement_czk is for the first year and reimbursement_tier2_czk for each of years 2 to 4. Give both."
    );
  }
  if (has("05.02.05.01")) {
    caveats.push(
      "TWO YEARLY CAPS FOR rtCGM (group 05.02.05.01): annual_uhs_limit_czk shows 53,144 CZK, which applies to type 1 diabetes at any age and after a pancreas, islet or kidney transplant or pancreatectomy. The lower cap 38,959.84 CZK applies to people moving up from basic CGM, to children and pregnant women without type 1 diabetes, and to adults with type 2 diabetes. State which one you mean. The lower cap is set by law (Act No. 288/2025 Sb.), so it is correct although no price row shows it. Basic CGM/FGM sensors (group 05.02.04.02) are a separate group with their own annual_uhs_limit_czk; that third amount does not contradict these two."
    );
  }
  if (has("05.02.04.02")) {
    caveats.push(
      "BASIC CGM/FGM (group 05.02.04.02) cannot be combined with rtCGM (05.02.05.01) and lowers the yearly limit of glucose strips in type 1 diabetes to 100 for adults (19+) and 300 for children up to 18."
    );
  }
  if (has("05.02.02.01")) {
    caveats.push(
      "STRIP LIMIT DEPENDS ON AGE: quantity_limit shows the highest limit, 2,500 strips per 12 months for children up to 18 with type 1 diabetes. Adults with type 1 diabetes have 1,500. Together with a basic CGM/FGM sensor (group 05.02.04.02) it is only 300 for children and 100 for adults; an rtCGM sensor (05.02.05.01) does not lower it in type 1 diabetes. Never quote 2,500 for an adult."
    );
  }
  if (["05.03.05.04", "05.03.05.05", "05.03.05.06", "05.03.05.07"].some(has)) {
    caveats.push(
      "COMPATIBILITY IS NOT IN THE DATA: the codebook does not reliably say which pump a set or reservoir fits. A pump named in the text comes from the maker; a missing name proves nothing. Send the user to the manufacturer or the diabetes nurse."
    );
  }
  return caveats;
}
