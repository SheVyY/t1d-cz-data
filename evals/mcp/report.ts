// Prints the result of one graded run, or compares two runs of the same questions.
//   pnpm eval:mcp:report .local/evals/before [.local/evals/after]
import { readFile } from "node:fs/promises";
import path from "node:path";
import { alwaysRight, pairedChange, type Interval } from "./stats.ts";
import type { EvalGrade } from "./task.ts";

const percent = (value: number): string => `${(value * 100).toFixed(1)}`;
const range = (i: Interval): string =>
  `${percent(i.mean)} % (95% CI ${percent(i.low)} to ${percent(i.high)})`;
const average = (values: number[]): number => values.reduce((a, b) => a + b, 0) / values.length;

async function load(dir: string): Promise<EvalGrade[]> {
  return JSON.parse(await readFile(path.join(dir, "grades.json"), "utf8")) as EvalGrade[];
}

function describe(name: string, grades: EvalGrade[]): void {
  const facts = grades.flatMap((g) => g.factsByJudge.map((judge, i) => [judge, g.factsByCode[i]!]));
  const split = facts.filter(([judge, code]) => judge !== code).length;
  console.log(
    `\n## ${name}: ${new Set(grades.map((g) => g.id)).size} questions, ${grades.length} attempts`
  );
  console.log(`- Questions right in every attempt: ${range(alwaysRight(grades))}`);
  console.log(`- Attempts right: ${grades.filter((g) => g.pass).length} of ${grades.length}`);
  console.log(
    `- Facts right: ${facts.filter(([judge]) => judge).length} of ${facts.length} (code and judge differ on ${split})`
  );
  console.log(
    `- Tool calls per answer: ${average(grades.map((g) => g.calls)).toFixed(2)}, errors ${average(grades.map((g) => g.toolErrors)).toFixed(2)}`
  );
  console.log(
    `- Tool output per answer: ${Math.round(average(grades.map((g) => g.toolChars)))} characters, time ${(average(grades.map((g) => g.durationMs)) / 1000).toFixed(1)} s`
  );
  const unseen = grades.filter((g) => g.unseenNumbers.length > 0);
  console.log(
    `- Answers with a number that no tool returned: ${unseen.length} of ${grades.length} (sums and shares worked out by the assistant are among them)`
  );
  for (const [category, list] of Map.groupBy(grades, (g) => g.category)) {
    console.log(`- ${category}: ${list.filter((g) => g.pass).length} of ${list.length}`);
  }
  console.log("\nMissed:");
  for (const grade of [...grades].sort((a, b) => a.id.localeCompare(b.id) || a.trial - b.trial)) {
    if (grade.pass) continue;
    const rules = [...grade.must, ...grade.mustNot].filter((rule) => !rule.pass);
    const missing = grade.factsByJudge.filter((ok) => !ok).length;
    console.log(
      `- ${grade.id}.${grade.trial}: ${missing} facts missing; ${rules.map((r) => `${r.rule} (${r.why})`).join(" | ")}`
    );
  }
}

const [beforeDir, afterDir] = process.argv.slice(2);
if (!beforeDir) throw new Error("Pass the folder of a graded run.");
const before = await load(beforeDir);
describe(path.basename(beforeDir), before);
if (afterDir) {
  const after = await load(afterDir);
  describe(path.basename(afterDir), after);
  const change = pairedChange(before, after);
  console.log(
    `\nChange on the same questions, right in every attempt: ${percent(change.mean)} points (95% CI ${percent(change.low)} to ${percent(change.high)}); ${change.better} better, ${change.worse} worse, p = ${change.p.toFixed(3)}`
  );
}
