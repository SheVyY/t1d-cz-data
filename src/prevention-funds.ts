// Hand-checked, dated overview of what each of the 7 Czech health insurers pays from its prevention
// fund to people with diabetes (#210). Why a hand-checked file and not a pipeline: the insurers
// publish these offers only as web pages that change every January, often mid-year as well, and
// paying depends on the fund's budget. The verifier re-reads each page monthly (legal-and-facts.json).
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";

/** The year the overview covers; the January revision bumps it with a new data file. */
export const PREVENTION_FUNDS_YEAR = 2026;
export const PREVENTION_FUNDS_VERIFIED_AT = "2026-12-09";

/** Insurer code to the hosts its pages may live on. Each program must cite its own insurer. */
export const INSURER_HOSTS: Readonly<Record<string, string>> = {
  "111": "www.vzp.cz",
  "201": "www.vozp.cz",
  "205": "www.cpzp.cz",
  "207": "www.ozp.cz",
  "209": "www.zpskoda.cz",
  "211": "www.zpmvcr.cz",
  "213": "www.rbp213.cz",
};

const CoverSchema = z.enum([
  "supplies",
  "podiatry",
  "education",
  "rehabilitation",
  "physical_activity",
  "spa",
  "diet",
]);

const HttpsUrlSchema = z.url({ protocol: /^https$/ });

export const PreventionProgramSchema = z.strictObject({
  /** The insurer's own name for the contribution, with an age suffix when we split one page. */
  program: z.string().min(3),
  /** False when the contribution is open to other conditions too and lists diabetes among them. */
  diabetes_specific: z.boolean(),
  covers: z.array(CoverSchema).min(1),
  /** Null when the amount depends on something else, for example OZP credits. */
  max_amount_czk: z.number().int().positive().nullable(),
  amount_note: z.string().min(3).nullable(),
  age_group: z.enum(["children", "adults", "all"]),
  /** The insurer's wording of the age limit, kept literally because the limits differ by a year. */
  age_text: z.string().min(3).nullable(),
  conditions: z.array(z.string().min(3)),
  source_url: HttpsUrlSchema,
});

export const PreventionInsurerSchema = z.strictObject({
  code: z.enum(["111", "201", "205", "207", "209", "211", "213"]),
  short: z.string().min(2),
  name: z.string().min(3),
  overview_url: HttpsUrlSchema,
  claim_window: z.string().min(3),
  /** Last day to claim, if the insurer names one. Null for claims all year round. */
  claim_deadline: z.iso.date().nullable(),
  note: z.string().min(3).nullable(),
  /** Empty when no 2026 contribution names diabetes; the note then says so. */
  programs: z.array(PreventionProgramSchema),
});

export const PreventionFundsSchema = z.strictObject({
  year: z.number().int().min(2026),
  verified_at: z.iso.date(),
  note: z.string().min(3),
  scope: z.string().min(3),
  insurers: z.array(PreventionInsurerSchema).length(7),
});

export type PreventionFunds = z.infer<typeof PreventionFundsSchema>;

/** Reads and validates `data/prevention-funds/<year>.json` from the repository root. */
export async function loadPreventionFunds(root: string, year: number): Promise<PreventionFunds> {
  const file = path.join(root, "data", "prevention-funds", `${year}.json`);
  return PreventionFundsSchema.parse(JSON.parse(await readFile(file, "utf8")));
}

/** Paths of every yearly overview relative to `data/`, so SHA256SUMS covers them like any other file. */
export async function listPreventionFundFiles(dataDir: string): Promise<string[]> {
  const names = await readdir(path.join(dataDir, "prevention-funds")).catch(() => []);
  return names
    .filter((name) => /^\d{4}\.json$/.test(name))
    .map((name) => `prevention-funds/${name}`);
}
