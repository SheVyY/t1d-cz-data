export const PAEDIATRIC_NOTE_ID: string;
// The Node tsconfig has no DOM lib, so the document and the returned node stay untyped here.
export function clinicsPaediatricNode(
  paediatric: number | null | undefined,
  locale?: "cs" | "en",
  doc?: any
): any;
