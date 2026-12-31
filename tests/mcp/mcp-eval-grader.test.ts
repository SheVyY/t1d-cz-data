// The grader decides what counts as a right answer, so its number reading and statistics are tested too.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { readNumbers, statesFact, unseenNumbers } from "../../evals/mcp/numbers.ts";
import { EvalTasks, gradedInput } from "../../evals/mcp/task.ts";
import { alwaysRight, pairedChange, rateByTask, wilson } from "../../evals/mcp/stats.ts";

const fact = (value: number, tolerance = 0) => ({ value, tolerance });

test("a right number counts in every usual format", () => {
  const people = fact(5122);
  for (const text of ["5 122 dětí", "5\u00a0122", "5,122 children", "5.122 Kinder", "**5122**"])
    assert.ok(statesFact(text, people), text);
  for (const text of ["98,63 %", "98.6%", "98,6 %"]) assert.ok(statesFact(text, fact(98.63)), text);
  assert.ok(statesFact("asi 1,2 miliardy Kč", fact(1_204_000_000)));
});

test("a wrong or merely similar number does not count", () => {
  assert.ok(!statesFact("5 212 dětí", fact(5122)));
  assert.ok(!statesFact("v roce 2025 to bylo 97 %", fact(98.63)));
  assert.ok(!statesFact("51 220", fact(5122)));
  // "About 100" for 98.63 would hide the difference that the question is about.
  assert.ok(!statesFact("asi 90", fact(98.63)));
});

test("a number that no tool returned is reported", () => {
  const seen = '{"patients":5193,"with_any_sensor":5122,"pct":98.63,"year":2025}';
  assert.deepEqual(unseenNumbers("V roce 2025 nosilo senzor 5 122 z 5 193 (98,6 %).", seen), []);
  assert.deepEqual(unseenNumbers("Asi 4 321 dětí.", seen), ["4 321"]);
});

test("numbers are read together with the word for thousands or millions", () => {
  assert.ok(readNumbers("34 tis. lidí").some((n) => n.value === 34_000));
  assert.ok(readNumbers("2,5 milionu").some((n) => n.value === 2_500_000));
});

const attempts = (id: string, ...passes: boolean[]) => passes.map((pass) => ({ id, pass }));

test("the question is the unit, not the attempt", () => {
  const list = [...attempts("a", true, true, true), ...attempts("b", true, false, true)];
  assert.equal(rateByTask(list).get("b"), 2 / 3);
  assert.equal(alwaysRight(list).mean, 0.5);
});

const near = (value: number, expected: number) =>
  assert.ok(Math.abs(value - expected) < 0.0006, `${value} is not ${expected}`);

test("an interval of a small set stays wide, also when every question is right", () => {
  const most = wilson(36, 40);
  near(most.low, 0.7695);
  near(most.high, 0.9604);
  const all = wilson(14, 14);
  near(all.high, 1);
  assert.ok(all.low < 0.79);
  assert.throws(() => wilson(0, 0));
});

test("before and after are compared on the same questions only", () => {
  const before = [...attempts("a", false), ...attempts("b", true), ...attempts("old", true)];
  const after = [...attempts("a", true), ...attempts("b", true), ...attempts("new", false)];
  const change = pairedChange(before, after);
  assert.deepEqual([change.mean, change.better, change.worse], [0.5, 1, 0]);
  assert.throws(() => pairedChange(attempts("a", true), attempts("b", true)));
});

test("a few changed questions are not called an improvement", () => {
  const set = (wrong: number[]) =>
    Array.from({ length: 40 }, (_, i) => ({ id: `q${i}`, pass: !wrong.includes(i) }));
  const change = pairedChange(set([0, 1, 2, 3, 4]), set([5]));
  assert.deepEqual([change.better, change.worse], [5, 1]);
  near(change.p, 0.2188);
  assert.ok(change.low < 0 && change.high > 0);
  assert.equal(pairedChange(set([]), set([])).p, 1);
});

test("a saved verdict is void once the answer or a rule changes", async () => {
  const file = path.resolve(import.meta.dirname, "../../evals/mcp/tasks.json");
  const task = EvalTasks.parse(JSON.parse(await readFile(file, "utf8")))[0]!;
  const input = gradedInput(task, { answer: "5 122" });
  assert.equal(gradedInput({ ...task }, { answer: "5 122" }), input);
  assert.notEqual(gradedInput(task, { answer: "5 123" }), input);
  assert.notEqual(
    gradedInput({ ...task, must: [...task.must, "names the year"] }, { answer: "5 122" }),
    input
  );
});
