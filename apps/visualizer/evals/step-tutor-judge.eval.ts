// The LLM contradiction judge for the Step Tutor (docs/evals/step-tutor.md, "Judge").
//
//   Calibrate (paid, owner-approved; Haiku, a few cents):
//     pnpm -C apps/visualizer eval:judge:calibrate
//   Re-check calibration from the committed cache (free, no key):
//     pnpm -C apps/visualizer eval:judge:check
//   Grade all 100 published explanations (paid, owner-approved):
//     pnpm -C apps/visualizer eval:judge
//
// The judge sees the step's facts (what the model was given) and the explanation, never the
// owner's label. It must agree with people on judge-labels.jsonl (15 correct explanations and 15
// with a planted contradiction, three per kind) before eval-kit lets it gate anything.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineEval, fromExamples, judge, type JudgeClient } from "@shivumat/eval-kit";
import {
  AnthropicProvider,
  createBudgetLedger,
  createLlmClientFromEnv,
} from "@shivumat/llm-client";

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

interface Row {
  id: string;
  facts: Record<string, unknown>;
  explanation: string | null;
}

const rows: Row[] = readFileSync(here("../../../evals/step-tutor/labels.jsonl"), "utf8")
  .trim()
  .split("\n")
  .map((line) => JSON.parse(line) as Row)
  .filter((r) => r.explanation);
const byId = new Map(rows.map((r) => [r.id, r]));

export const RUBRIC = [
  "The output explains one step of an algorithm animation. The input is that step's facts: what happens, the variables and counters, the code line, and the previous step.",
  "Pass when every claim in the output is true for this step. Vague but true claims pass.",
  "Fail when any claim is false for this step: a value, index or count that differs from the facts; a different action from the one that happens; a false reason; the outcome of a later step stated as if it has already happened; or the wrong line of code.",
  "Judge only against the facts given. Do not reward or punish style.",
].join(" ");

// Made on first use, so a cache-only check never needs an API key. The ledger is a hard cap.
// LLM_TRANSPORT=gateway (with LLM_GATEWAY_URL and LLM_GATEWAY_KEY) sends the calls through
// llm-gateway instead of straight to Anthropic, which is how CI runs it (D51).
let client: ReturnType<typeof createLlmClientFromEnv> | undefined;
const lazyClient: JudgeClient = {
  complete: (request) =>
    (client ??= createLlmClientFromEnv({
      provider: () => new AnthropicProvider(),
      defaultModel: "claude-haiku-5-5",
      // A hard cap per run; JUDGE_BUDGET_USD raises it for the 100-step run.
      ledger: createBudgetLedger({ perRunUsd: Number(process.env["JUDGE_BUDGET_USD"] ?? 0.5) }),
    })).complete(request),
};

export default defineEval<Record<string, unknown>, string, never>({
  name: "step-tutor-judge",
  data: fromExamples(
    "step-tutor-published",
    rows.map((r) => ({ id: r.id, input: r.facts })),
  ),
  target: (_facts, { example }) => byId.get(example.id)?.explanation ?? "",
  scorers: [
    judge({
      name: "contradiction-judge",
      client: lazyClient,
      model: "claude-haiku-5-5",
      rubric: RUBRIC,
      showExpected: false,
      repeats: 3,
      // 1,000 (the default) cut off 7 of 100 answers on the first full run (stop: max_tokens), and
      // those decided nothing. Neither the fingerprint nor the cache key includes this, so the
      // calibration stays valid and only the cut-off calls are asked again.
      maxOutputTokens: 2000,
      // STEP_TUTOR_JUDGE_CACHE points the cache elsewhere; an empty folder makes every call real
      // (the CI re-measurement through the gateway).
      cache: process.env["STEP_TUTOR_JUDGE_CACHE"] ?? here("../../../evals/step-tutor/judge-cache"),
      calibration: here("../../../evals/step-tutor/judge-calibration.json"),
    }),
  ],
  threshold: 0.95,
});
