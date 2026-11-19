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

## Limits

- One labeller; a second labeller on 20 of the 100 steps would give agreement (κ) and is the next step.
- The sample covers default inputs only, which is all the Tutor serves (custom inputs have none).
- 100 steps cannot separate 2% from 4% with confidence: the interval is reported precisely so nobody reads more into the number than it holds.
