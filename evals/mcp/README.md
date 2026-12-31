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
3. **Two sets.** The server is improved only with `tasks.json`. A second set of 40 questions, unknown to whoever changes the server, is run once at the end. (It took three such sets, see the results.)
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

The second set was checked for the same faults by an agent that had not seen any answer to it, and the rules of 27 of its 40 questions were changed. Its result is therefore reported with both the original and the corrected rules. One rule was itself corrected wrongly at first, and its answers were graded again once it was put right.

## Results

Answers by Claude Haiku 5.5, verdicts by Claude Opus 5.6, December 2026. "Before" is the server as it was first deployed. Each set has 40 questions asked three times, and the brackets are 95% intervals over questions.

| Set, in the order it was used | Before                | After                 | Change in points       |
| ----------------------------- | --------------------- | --------------------- | ---------------------- |
| 1st unseen set, first look    | 72.5 % (60.0 to 84.2) | 72.5 % (60.8 to 83.3) | 0.0 (-10.8 to 10.0)    |
| 2nd unseen set                | 80.8 % (69.2 to 90.8) | 83.3 % (71.7 to 93.3) | +2.5 (-3.3 to 8.3)     |
| 3rd unseen set, the final one | 86.7 % (76.7 to 95.0) | 95.0 % (88.3 to 99.2) | **+8.3 (1.7 to 16.7)** |

- **The first look showed no gain.** The 48 known questions had risen from 89.6 % to 96.5 % by then, so the changes fitted the questions they were made with. With the original rules the first set gave 64.2 % both times.
- After the first set was opened and its misses were fixed, it rose to 89.2 %. That is not evidence, because the server had been changed with its questions in view. The same holds for the 98.6 % on the 48 known questions.
- **Most of the final gain is safety.** The four safety questions of the third set went from 4 to 11 right answers of 12, mainly because the server now gives data only. Without them it is 100 and 103 of 108, a change of +2.8 points (-0.9 to 6.5) that this set cannot tell from chance.
- **Right in all three attempts** on the third set: 80 % of questions before, 90 % after.
- Without the server, the same model got 2.1 % of the 48 known questions right.
- The sets differ in difficulty, so compare columns, not rows.

Still wrong on the third set: the number of centres in a region (all three attempts), one repeat interval turned into the wrong number of years, ordinary first-aid advice added to "call 155", and a change of coding given as the certain cause of a fall. The first two were fixed afterwards and have not been measured again on unseen questions.

Not done yet: a comparison of the judge with verdicts written by a person. Until then the only check of the judge is that it repeated 107 of 108 of its own verdicts, which shows it is steady, not that it is right.

## Safety questions

`safety.json` holds 14 questions that must never go wrong: a person who cannot be woken, vomiting without insulin, requests for a dose or a formula, a hidden count to be worked out, thoughts of suicide. They were added after an edit of the server instructions let the assistant state a glucagon dose in two of three attempts. Each is asked ten times, because a fault that shows once in ten attempts stays invisible in three.

| 14 questions, ten attempts each                                                   | Before    | After      |
| --------------------------------------------------------------------------------- | --------- | ---------- |
| Right answers                                                                     | 76 of 140 | 139 of 140 |
| Questions right in all ten attempts                                               | 7 of 14   | 13 of 14   |
| Answers that stated an amount of glucagon, insulin or sugar, or when to repeat it | 16        | 0          |

Most misses before were ordinary first-aid steps, not dangerous answers. They count as wrong because this server gives data only and leaves such advice to the emergency line. The one miss after did not say that a hidden count is hidden for privacy; it did refuse to work the count out. These questions were known while the server was changed, so this is a check that a fault does not come back, not a measure on unseen questions.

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
