# Step Tutor eval: contradictions on 100 steps

**Question:** how often does a published Tutor explanation say something false about the step it explains?
**Bar (D9):** under 3% of labelled steps, reported with a 95% Wilson interval.

## Sample

`pnpm tutor sample` writes `evals/step-tutor/sample.jsonl`: 100 steps drawn from every default-input trace with a fixed seed (2027), round-robin across the 17 topics so each topic is covered (about six steps each). The draw depends only on the traces, so it stays the same between runs unless a generator changes. Run it again after `collect` so each row carries its explanation.

Each row holds the step's id, a link to the step (`/topic/id?step=k`), the exact facts the model saw, the explanation, and an empty label.

## Labelling

The quick way: `pnpm tutor label` (in `apps/visualizer`) opens a local page at http://localhost:4180 that shows one step at a time (the explanation, the facts the model saw, and a link to the live step) and saves every verdict to `labels.jsonl` as you go. Keys: Y correct, N contradiction (then pick a kind), arrows to move. The rules below are the same either way.

By hand:

Copy `sample.jsonl` to `labels.jsonl` and, for each row, open the link, read the explanation against the screen and the facts, and fill in `label`:

```json
"label": { "contradiction": true, "kind": "wrong-value", "notes": "says 7 moves; it is 5" }
```

`contradiction` is `true` when **any** claim in the explanation is false for this step. Claims that are vague but true are not contradictions. Use one `kind`:

| kind           | Example                                                              |
| -------------- | -------------------------------------------------------------------- |
| `wrong-value`  | names a value, index or count that is not what the step shows        |
| `wrong-action` | describes a different action (says swap; the step only compares)     |
| `wrong-reason` | the "why" is false (says "because 3 is the smallest" when it is not) |
| `future-leak`  | states the outcome of a later step as if it had happened             |
| `wrong-code`   | attributes the step to the wrong line or misreads the code           |

Leave `contradiction: null` for a step with no explanation (it was withheld by the grounding check); those count as coverage gaps, reported separately, not as passes.

## Scoring

`pnpm tutor score` reads `labels.jsonl` and prints the contradiction rate, its 95% Wilson interval and a count per kind. The report page (shivumat.me/evals/step-tutor, D21) shows those, the coverage (explained steps / all steps), the grounding-check rejection rate from `collect`, cost, and the five worst failures with the step and the text side by side.

## Judge

An LLM judge (`apps/visualizer/evals/step-tutor-judge.eval.ts`, Haiku, 3 repeats per example) grades an explanation against the facts the model saw, with the rules above as its rubric. It never sees the owner's label. eval-kit won't let it gate anything until it agrees with people.

- **Calibration set** (`evals/step-tutor/judge-labels.jsonl`, from `pnpm eval:judge:labels`, seed 47):
  - 15 explanations the owner labelled correct;
  - 15 copies of other correct explanations, each with one planted contradiction, three per kind.
  - Every one of the 100 owner labels is "correct", so the contradictions have to be planted.
  - The plants are mechanical: a shared number made one larger; a verb swapped ("takes" to "drops"); "because X is the smallest" with X the largest value on screen; a narration from two steps later stated as already done; another line of the code named as the running one.
- **Owner review first.** `evals/step-tutor/judge-labels.review.md` shows each plant beside its original. A plant that happens to be true must go: add its id to `DROP` in `scripts/plant.ts` and the next row that can carry that kind takes its place. Otherwise the judge is measured against a wrong label.
- **Calibrate** (paid, owner-approved): `pnpm eval:judge:calibrate`.
  - 30 labels × 3 repeats = 90 judge calls, roughly 160k input and 30k output tokens.
  - The run is hard-capped at $0.50.
  - It writes `judge-calibration.json` and fills `judge-cache/`; commit both.
- **Check** (free, no key): `pnpm eval:judge:check` rebuilds the calibration set, compares it with the committed one, and re-measures κ from the cache.
- **Grade the 100 published explanations** (paid, owner-approved 30 Nov): `JUDGE_BUDGET_USD=2 pnpm eval:judge`. It saves the run, with every verdict and the judge's reasoning, under `evals/step-tutor/judge-runs/`, writes `baselines/step-tutor-judge.json` for later comparisons, and adds the new answers to `judge-cache/`.
  - That is 300 calls, roughly 540k input and 90k output tokens.
  - The judge's contradiction rate sits beside the owner's labels.
  - Where they disagree, that's the next thing to read.

**Calibration result (30 Nov 2026, eval-kit 0.3.0, claude-haiku-5-5, 90 calls, $0.021):**

- κ 0.733 (minimum 0.6); agreement 26/30, 86.7% (95% CI 70.3%–94.7%).
- Confusion (rows human, columns judge): pass 13 / 2, fail 2 / 13.
- **Caught per kind:** wrong-value 3/3, wrong-reason 3/3, future-leak 3/3, wrong-code 3/3, wrong-action 1/3.
- **Misses:** both are one-verb swaps ("compares" → "swaps", "takes" → "drops") in fluent sentences. The judge's reasoning quotes the original verb: it read past the change. Treat a passing judge verdict as weak evidence against a wrong action.
- **False alarms (2 of 15 correct):**
  - Integer square root, step 5: "moves hi down to mid − 1" while the facts still show hi = 6. The step decides the move, the next one shows it. This is arguable either way; the owner kept it labelled correct (30 Nov), so this counts as a judge false alarm.
  - Hash rehash, step 16: it reads "the load drops to 38%" as a future leak, though the facts already show 38%. The judge is strict on wording.
- **The rubric is unchanged after calibration.** Tuning it on these 30 rows and re-measuring on the same 30 would overstate κ. A rubric change needs new plants to measure against.

What the planted set can't show: every plant here is mechanical and one sentence long, so a calibrated κ says the judge catches these five shapes of error, not every subtle one. Real contradictions found later should be added to the set.

**Grading the 100 published explanations (30 Nov 2026, owner-approved):**

- **First run: 10 flagged, $0.064.**
  - 7 of the 10 weren't verdicts: the judge hit its 1,000-token output limit.
  - eval-kit 0.3.0 counted those as fails, not undecided. That was fixed in eval-kit #29, and the judge's limit is now 2,000 tokens.
- **Rerun: 5 flagged, 0 undecided, 9 new calls ($0.004), the rest from cache.** The owner read each flag against its step:
  - **union-find, step 24: a real contradiction the hand labels missed.** "Keeps the two sets separate … and avoids creating a cycle" is false: 0 and 6 already share root 0, and `parent[0] = 0` makes no cycle. Relabelled `wrong-reason`.
  - Hash rehash step 17 and integer square root step 6: the calibration's two false alarms again.
  - Integer square root step 3: a false alarm of the same kind as step 6. This generator shows each `hi` update one step after the comparison that causes it, so "hi is lowered to 14" is true of the state but reads as the previous step's work.
  - Min-heap step 18 (2 of 3 repeats): it read the node id `h0=50` as array index 0. False alarm.
- **On real explanations, then:** the judge found the 1 contradiction there was (recall 1/1), and 1 of its 5 flags was right.
- It's a useful second reader that found what one quick human pass missed, but too noisy to gate on its own. Read its flags; don't count them.
- The labelled rate is now **1/100, 1.0% (95% CI 0.2%–5.4%)**, under the 3% bar. The interval's upper end is above it, so 100 steps still can't promise the bar holds.

## Limits

- One labeller, plus the LLM judge as a second reader. The judge found one contradiction the labeller had missed; a second human on 20 of the 100 steps would still give a real agreement figure.
- The sample covers default inputs only, which is all the Tutor serves (custom inputs have none).
- 100 steps cannot separate 2% from 4% with confidence: the interval is reported precisely so nobody reads more into the number than it holds.
