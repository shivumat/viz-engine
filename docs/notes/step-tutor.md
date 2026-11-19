# Step Tutor

The Tutor explains the current step in two sentences: what happens, and why the algorithm does it there. It is the launch's AI feature (D9, never cut), and it ships as static JSON (D15), so the public site makes no model calls and has no running cost.

## Problem

An explanation is only useful if it is true of the step on screen. A tutor that says "swap 7 and 3" while the bars show 5 and 1 teaches the wrong thing, and does it confidently. So the design goal is grounding: the model may only use facts from the exact step, and anything it says must be checkable against them.

## Approach

1. **Facts per step** (`packages/viz-tutor/src/prompt.ts`, `stepFacts`): the algorithm and its complexity, "step k of n", the running code line (number and text), the step's narration and the previous one, variables (and which changed), counters, highlights, and a compact summary of the screen (array values; a scene's description and labels; a chart's values at n). This JSON is the whole user message. The system prompt is fixed: two sentences, at most 45 words, only facts from the data, no predicting later steps.
2. **Precompute through Message Batches** (`apps/visualizer/scripts/tutor.ts`). `plan` counts steps and estimates cost without calling anything; `submit` sends one batch of every default-input step, capped at `--max-usd` (default $10); `collect` fetches results. Sonnet 5.5 at low effort: 986 steps for about $2.40 at batch prices.
3. **Deterministic check before publishing** (`check.ts`). Every answer must be two sentences, under 50 words and free of markdown, and every number in it must appear in the step's facts. An answer that fails is not published: that step shows "no explanation" rather than a possibly wrong one.
4. **Staleness guard.** Each file carries a fingerprint of the trace it was written for (step count plus an FNV-1a hash of every narration). If a generator changes, the panel says the explanations are being redone instead of showing answers for a different run, and `collect` refuses results for a trace that changed after submission.
5. **Panel** (`components/TutorPanel.tsx`): closed by default and fetched only when opened, so it costs nothing until asked and causes no layout shift. States: answer, step without an answer, not written yet, out of date, load error with retry, and custom input (it covers the preset input only).

## Measuring it

`docs/evals/step-tutor.md`: a fixed, stratified sample of 100 steps, labelled by hand for contradictions against the step data. The launch bar is under 3%, reported with a 95% interval.

## Trade-offs and rejected alternatives

- **Live calls for every step**: better coverage (custom inputs) but a running cost, rate limits and a public endpoint to protect. D15 allows a live path later only behind a daily dollar cap, Turnstile and per-IP limits.
- **Structured output with a schema**: unnecessary for two sentences of prose; the deterministic check validates the format instead, and plain text keeps the batch request simple.
- **Going through llm-client**: the plan routes model calls through `@shivumat/llm-client`, but it has no batch lane yet and is not published, so this one offline job uses the SDK directly (pinned to the same 1.10.0). Move it once llm-client gains batching.
- **Number check only**: it cannot catch a wrong reason ("because it is the smallest" when it is not). That is exactly what the labelled eval measures; an LLM judge calibrated on those labels can come later.
