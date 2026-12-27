// Rules a single price row cannot show: who gets which yearly limit. Sources and row numbers of the
// act are in METHODOLOGY.md, "Sdružené kalendářní limity CGM/FGM" (Act No. 288/2025 Sb., Annex, Table 1).

type RuleRow = { category: string; reimbursement_group?: unknown };

/** Adds only the rules that concern the returned rows, so a needle search stays short. */
export function deviceRuleCaveats(rows: readonly RuleRow[]): string[] {
  const groups = new Set(rows.map((row) => String(row.reimbursement_group ?? "")));
  const has = (group: string): boolean => groups.has(group);
  const caveats: string[] = [];
  if (has("05.02.05.01")) {
    caveats.push(
      "TWO YEARLY CAPS FOR rtCGM (group 05.02.05.01): annual_uhs_limit_czk shows 53,144 CZK, which applies to type 1 diabetes at any age and after a pancreas, islet or kidney transplant or pancreatectomy. The lower cap 38,959.84 CZK applies to people moving up from basic CGM, to children and pregnant women without type 1 diabetes, and to adults with type 2 diabetes. State which one you mean."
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
