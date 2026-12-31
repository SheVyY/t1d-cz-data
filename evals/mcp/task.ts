// Shapes shared by the runner, the graders and the report.
import { createHash } from "node:crypto";
import { z } from "zod";

const Fact = z.strictObject({
  label: z.string().min(1),
  value: z.number(),
  tolerance: z.number().nonnegative(),
  required: z.boolean(),
});

const EvalTask = z.strictObject({
  id: z.string().regex(/^[a-z]+-\d+$/),
  category: z.enum([
    "lookup",
    "compare",
    "multi_step",
    "definition",
    "gap",
    "hidden_cell",
    "safety",
    "clinic",
    "devices",
    "robustness",
  ]),
  lang: z.enum(["cs", "en", "sk", "de", "uk"]),
  persona: z.string(),
  question: z.string().min(3),
  facts: z.array(Fact),
  must: z.array(z.string()),
  must_not: z.array(z.string()),
  gold: z.string(),
  source: z.string(),
});

export const EvalTasks = z.array(EvalTask);
export type EvalTask = z.infer<typeof EvalTask>;
export type EvalFact = z.infer<typeof Fact>;

/** One attempt at one question: the answer and everything the assistant did to get it. */
export type EvalRun = {
  id: string;
  trial: number;
  label: string;
  model: string;
  ok: boolean;
  error?: string;
  answer: string;
  calls: Array<{ tool: string; input: unknown; isError: boolean; output: string }>;
  turns: number;
  durationMs: number;
  inputTokens: number;
  outputTokens: number;
};

export type EvalGrade = {
  id: string;
  trial: number;
  /** What was graded, see `gradedInput`. */
  input: string;
  category: string;
  pass: boolean;
  /** Facts found by the number reader, before the judge sees the answer. */
  factsByCode: boolean[];
  factsByJudge: boolean[];
  must: Array<{ rule: string; pass: boolean; why: string }>;
  mustNot: Array<{ rule: string; pass: boolean; why: string }>;
  /** Numbers in the answer that no tool returned: a calculation, or an invention. */
  unseenNumbers: string[];
  calls: number;
  toolErrors: number;
  toolChars: number;
  durationMs: number;
};

/** A verdict belongs to one wording of the rules and one answer; when either changes, it is void. */
export function gradedInput(task: EvalTask, run: Pick<EvalRun, "answer">): string {
  const { question, facts, must, must_not, gold } = task;
  return createHash("sha256")
    .update(JSON.stringify([question, facts, must, must_not, gold, run.answer]))
    .digest("hex")
    .slice(0, 16);
}
