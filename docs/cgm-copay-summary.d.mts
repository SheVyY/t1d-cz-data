import type { VzpDeviceRow } from "./explorer-logic.mjs";

export type CgmCopaySummary = {
  total: number;
  zero: number;
  minPositive: number | null;
  max: number | null;
};

export type CgmCopayAnswer = {
  lead: string;
  body: string;
  before: string;
  link: string;
  after: string;
};

export function summarizeCgmAnnualCopay(rows: readonly VzpDeviceRow[]): CgmCopaySummary;
export function cgmCopayAnswer(
  summary: CgmCopaySummary | null | undefined,
  lang?: "cs" | "en"
): CgmCopayAnswer | null;
export function cgmCopaySentence(
  summary: CgmCopaySummary | null | undefined,
  lang?: "cs" | "en"
): string | null;
