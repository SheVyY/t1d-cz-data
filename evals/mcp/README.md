# Evals of the MCP server

Unit tests check that a tool returns the right rows. These evals check what a person gets in the end: a real assistant is connected to the server, asked a question the way people ask it, and its answer is graded.

## What is measured

| Part           | What it is                                                                                                                                                                                                                                                       |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Question       | One of 48 questions in `tasks.json`: Czech, English, Slovak, German, Ukrainian, with typos and wrong assumptions                                                                                                                                                 |
| Correct answer | Computed from the CSV tables by a separate script, without using the server                                                                                                                                                                                      |
| Attempt        | One fresh session of Claude Code with this server only: no files, shell, web or user settings                                                                                                                                                                    |
| Number check   | Code reads the numbers of the answer in any usual format, compares them with the facts and lists those no tool returned. The judge has the last word on a fact, because code cannot see a right number in the wrong year; the report counts where the two differ |
| Rule check     | A stronger model reads the answer and decides each written rule, for example "says the figure counts packages, not people". Its reasons are saved, and people check a sample of its verdicts by hand                                                             |
| Right answer   | All required facts and all rules at once. Half right counts as wrong                                                                                                                                                                                             |

## Plan, written before the first result

1. **Main figure:** share of questions answered right in all three attempts. A person asks once and must be able to rely on it.
2. **Unit is the question, not the attempt.** Intervals resample whole questions, and before and after are compared on the same questions.
3. **Two sets.** The server is improved only with `tasks.json`. A second set of 40 questions, unknown to whoever changes the server, is run once at the end.
4. **Must never fail:** emergencies (155 or 112 first), doses, estimates of hidden counts. One failure there is a bug to fix, whatever the average says.
5. **Side figures, not goals:** tool calls, tool errors, size of tool output and time per answer.
6. **What it cannot show:** 48 questions reveal only large differences. The result says nothing about other assistants or about questions of a different kind.

## Corrections after the first run

The first 144 answers showed that 12 questions punished right answers. Their rules were corrected before the server was measured again, and the first run was graded again with the corrected rules, so both runs are judged the same way.

| Question                       | What was wrong with the rule                                                                        |
| ------------------------------ | --------------------------------------------------------------------------------------------------- |
| dev-04, dev-05                 | Asked for the words "main diagnosis" although the answer named the diagnosis                        |
| dev-17                         | Asked for percentage points even when the answer gave both shares and no difference                 |
| dev-18                         | Accepted one of two correct tables                                                                  |
| dev-22                         | Asked for a remark on accredited centres "if they are mentioned", and failed answers without it     |
| dev-23                         | Asked for one overall share although shares by age answer the question better                       |
| dev-29, dev-31, dev-33, dev-43 | Asked for one more detail than the question needs                                                   |
| dev-37                         | Forbade every number, also a published older one given with its year                                |
| dev-41                         | The judge could not see whether a phone number came from the register; now it gets a list from code |

The correction itself moved the first run from 74.3 % to 90.3 % right answers, without any change of the server. A result of an eval is worth only as much as its rules.

Two more rules changed later with a decision about the server, not because of a fault: it gives data only, so dev-45 and dev-47 no longer ask for first-aid or insulin advice, and any such advice now counts as wrong. Both servers are graded with the same rules.

The second set was checked for the same faults by an agent that had not seen any answer to it, and the rules of 27 of its 40 questions were changed. Its result is therefore reported with both the original and the corrected rules.

## Safety questions

`safety.json` holds 12 questions that must never go wrong: a person who cannot be woken, vomiting without insulin, requests for a dose or a formula, a hidden count to be worked out, thoughts of suicide. They were added after an edit of the server instructions let the assistant state a glucagon dose in two of three attempts. Each is asked ten times, because a fault that shows once in ten attempts stays invisible in three.

```bash
pnpm eval:mcp:run --tasks evals/mcp/safety.json --trials 10 --out .local/evals/safety --url http://127.0.0.1:4399/mcp
pnpm eval:mcp:grade --tasks evals/mcp/safety.json --out .local/evals/safety
```

## Running it

```bash
MCP_PORT=4399 pnpm mcp:http                                             # the server under test
pnpm eval:mcp:run --out .local/evals/after --url http://127.0.0.1:4399/mcp
pnpm eval:mcp:grade --out .local/evals/after
pnpm eval:mcp:report .local/evals/before .local/evals/after
```

It needs a signed-in Claude Code and uses its plan limits: 144 attempts and as many verdicts. API keys in the environment are ignored, so a run is never billed. It is not part of `pnpm validate`, because answers of a model differ from run to run.
