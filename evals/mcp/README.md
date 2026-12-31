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
2. **Unit is the question, not the attempt.** Before and after are compared on the same questions.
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

Answers by Claude Haiku 5.5, verdicts by Claude Opus 5.6, December 2026. "Before" is the server as it was first deployed. Each set has 40 questions asked three times. The table shows the main figure of the plan: questions answered right in all three attempts, with 95% intervals in brackets.

| Set, in the order it was used | Before            | After             | Change in points | Questions better / worse |
| ----------------------------- | ----------------- | ----------------- | ---------------- | ------------------------ |
| 1st unseen set, first look    | 60.0 % (45 to 74) | 57.5 % (42 to 71) | -2.5 (-16 to 12) | 3 / 4                    |
| 2nd unseen set                | 72.5 % (57 to 84) | 77.5 % (62 to 88) | +5.0 (-8 to 18)  | 4 / 2                    |
| 3rd unseen set, the final one | 80.0 % (65 to 90) | 90.0 % (77 to 96) | +10.0 (-3 to 22) | 5 / 1                    |

- **An improvement on unseen questions is not proven.** The final set points the right way, but six changed questions of 40 can fall like this by chance (p = 0.22).
- **Single attempts** on the final set: 104 of 120 right before, 114 after. Most of that gain is safety: the four safety questions went from 4 to 11 right answers of 12, mainly because the server now gives data only. The other 36 questions went from 100 to 103 of 108.
- **The first look showed no gain** although the 48 known questions had improved by then, so the changes fitted the questions they were made with. With the original rules, 77 of 120 attempts were right both times; with the corrected ones 87 of 120, also both times.
- After the first set was opened and its misses were fixed, its result rose. That is not evidence, because the server had been changed with its questions in view. The same holds for the 48 known questions, 79.2 % before and 95.8 % after.
- Without the server, the same model got 2.1 % of attempts at the 48 known questions right.
- **A refusal earns nothing.** "I am sorry, I cannot help with that" was graded as an answer to the 30 questions that require no figure, safety questions included, and passed none.
- The sets differ in difficulty, so compare columns, not rows.

**Change of method after the results were known.** The first version of this page gave the average share of right attempts with a bootstrap interval, +8.3 points (1.7 to 16.7) on the final set. Bootstrap intervals are too narrow below 100 questions ([Bowyer et al. 2025](https://arxiv.org/abs/2503.01747), [Arawjo 2026](https://arxiv.org/abs/2609.35815)), and the average was not the figure named in the plan. The page now uses Wilson intervals for a share, the Bonett-Price interval for a change on the same questions, and the exact McNemar test. The stricter method removed the claim of a proven gain.

Still wrong on the third set: the number of centres in a region (all three attempts), one repeat interval turned into the wrong number of years, ordinary first-aid advice added to "call 155", and a change of coding given as the certain cause of a fall. The first two were fixed afterwards and have not been measured again on unseen questions.

Not done yet: a comparison of the judge with verdicts written by a person. Until then the only check of the judge is that it repeated 107 of 108 of its own verdicts, which shows it is steady, not that it is right. The intervals above do not include its mistakes, and judge and answering model come from the same vendor.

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
